-- NOT APPLIED. Report and block for private chats and for business cards kept in the Wallet.
-- Depends on 202609220003 and 202609220004. New kinds:
--   pro_chat   pro_request_matches.id   customer <-> pro
--   ecard_chat ecard_threads.id         visitor <-> card owner
--   pro_card   pro_cards.id             business card in the Wallet
-- Reports land in community_reports, next to the others (admin portal > Moderation > Community reports).
-- The live functions are kept under another name and called for every older kind, so kinds added
-- elsewhere (pro_review) are not lost.
BEGIN;
SET LOCAL lock_timeout='2s';

DO $kinds$
DECLARE t text; d text; k text[];
BEGIN
 FOREACH t IN ARRAY ARRAY['community_reports','community_hidden_content'] LOOP
  SELECT pg_get_constraintdef(oid) INTO d FROM pg_constraint WHERE conrelid=('public.'||t)::regclass AND contype='c' AND conname=t||'_content_kind_check';
  IF d IS NULL THEN RAISE EXCEPTION 'Kind list of % not found', t; END IF;
  SELECT array_agg(DISTINCT x) INTO k FROM (SELECT m[1] AS x FROM regexp_matches(d,'''([a-z_]+)''','g') m UNION SELECT unnest(ARRAY['pro_chat','ecard_chat','pro_card'])) q;
  EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',t,t||'_content_kind_check');
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK(content_kind IN(%s))',t,t||'_content_kind_check',(SELECT string_agg(quote_literal(x),',' ORDER BY x) FROM unnest(k) x));
 END LOOP;
END $kinds$;

DO $keep$
BEGIN
 IF to_regprocedure('public.resolve_safety_content_public(text,uuid)') IS NULL THEN ALTER FUNCTION public.resolve_safety_content(text,uuid) RENAME TO resolve_safety_content_public; END IF;
 IF to_regprocedure('public.admin_safety_content_snapshot_public(text,uuid)') IS NULL THEN ALTER FUNCTION public.admin_safety_content_snapshot(text,uuid) RENAME TO admin_safety_content_snapshot_public; END IF;
END $keep$;

-- Only somebody in the chat can report or block there; the author is always the other person.
CREATE OR REPLACE FUNCTION public.resolve_safety_content(p_kind text,p_content_id uuid)
RETURNS TABLE(author_id uuid,place_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid:=auth.uid();
BEGIN
 IF p_kind='pro_chat' THEN
  RETURN QUERY SELECT CASE WHEN r.user_id=me THEN p.user_id ELSE r.user_id END,NULL::uuid FROM public.pro_request_matches m JOIN public.project_requests r ON r.id=m.request_id JOIN public.pro_providers p ON p.id=m.pro_id WHERE m.id=p_content_id AND (r.user_id=me OR p.user_id=me);
 ELSIF p_kind='ecard_chat' THEN
  RETURN QUERY SELECT CASE WHEN t.sender_id=me THEN t.card_owner_id ELSE t.sender_id END,NULL::uuid FROM public.ecard_threads t WHERE t.id=p_content_id AND (t.sender_id=me OR t.card_owner_id=me);
 ELSIF p_kind='pro_card' THEN
  RETURN QUERY SELECT c.pro_id,NULL::uuid FROM public.pro_cards c WHERE c.id=p_content_id AND c.is_published AND public.community_content_visible('pro_card',c.id);
 ELSE RETURN QUERY SELECT b.author_id,b.place_id FROM public.resolve_safety_content_public(p_kind,p_content_id) b;
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_safety_content(text,uuid) FROM PUBLIC,anon,authenticated;

-- Staff see the last 20 messages of a reported chat, and only of a reported one. Nothing is copied.
CREATE OR REPLACE FUNCTION public.admin_safety_content_snapshot(p_kind text,p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item jsonb; who uuid; first_side uuid; words text;
BEGIN
 IF p_kind NOT IN('pro_chat','ecard_chat','pro_card') THEN RETURN public.admin_safety_content_snapshot_public(p_kind,p_id); END IF;
 SELECT reporter_id INTO who FROM public.community_reports WHERE content_kind=p_kind AND content_id=p_id ORDER BY created_at DESC,id LIMIT 1;
 IF who IS NULL THEN RETURN jsonb_build_object('exists',false); END IF;
 IF p_kind='pro_chat' THEN
  SELECT r.user_id INTO first_side FROM public.pro_request_matches m JOIN public.project_requests r ON r.id=m.request_id WHERE m.id=p_id;
  IF FOUND THEN
   SELECT string_agg(CASE q.sender_type WHEN 'pro' THEN 'Pro: ' ELSE 'Customer: ' END||coalesce(q.content,''),E'\n' ORDER BY q.created_at,q.id) INTO words FROM(SELECT * FROM public.pro_messages WHERE match_id=p_id ORDER BY created_at DESC,id DESC LIMIT 20) q;
   item:=jsonb_build_object('text',words,'context','Private chat with a pro, last 20 messages. Reported by the '||CASE WHEN who=first_side THEN 'customer' ELSE 'pro' END||'. Hiding closes the chat for new messages.');
  END IF;
 ELSIF p_kind='ecard_chat' THEN
  SELECT t.sender_id INTO first_side FROM public.ecard_threads t WHERE t.id=p_id;
  IF FOUND THEN
   SELECT string_agg(CASE WHEN q.sender_id=first_side THEN 'Visitor: ' ELSE 'Card owner: ' END||coalesce(q.content,''),E'\n' ORDER BY q.created_at,q.id) INTO words FROM(SELECT * FROM public.ecard_messages WHERE thread_id=p_id ORDER BY created_at DESC,id DESC LIMIT 20) q;
   item:=jsonb_build_object('text',words,'context','Private eCard chat, last 20 messages. Reported by the '||CASE WHEN who=first_side THEN 'visitor' ELSE 'card owner' END||'. Hiding closes the chat for new messages.');
  END IF;
 ELSE
  SELECT jsonb_build_object('text',concat_ws(E'\n',c.company_name,c.tagline,c.about_text),'mediaUrl',c.profile_photo_url,'context','Business card in the Wallet') INTO item FROM public.pro_cards c WHERE c.id=p_id;
 END IF;
 RETURN coalesce(item||jsonb_build_object('exists',true),jsonb_build_object('exists',false));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_safety_content_snapshot(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_safety_content_snapshot(text,uuid) TO service_role;

-- One gate for the app, the website and the server: a blocked pair or a closed chat gets no new message.
CREATE OR REPLACE FUNCTION public.refuse_closed_chat() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a uuid; b uuid; closed boolean:=false;
BEGIN
 IF TG_TABLE_NAME='ecard_threads' THEN a:=NEW.sender_id; b:=NEW.card_owner_id;
 ELSIF TG_TABLE_NAME='ecard_messages' THEN
  SELECT t.sender_id,t.card_owner_id INTO a,b FROM public.ecard_threads t WHERE t.id=NEW.thread_id;
  closed:=NOT public.community_content_visible('ecard_chat',NEW.thread_id);
 ELSE
  SELECT r.user_id,p.user_id INTO a,b FROM public.pro_request_matches m JOIN public.project_requests r ON r.id=m.request_id JOIN public.pro_providers p ON p.id=m.pro_id WHERE m.id=NEW.match_id;
  closed:=NOT public.community_content_visible('pro_chat',NEW.match_id);
 END IF;
 IF closed OR EXISTS(SELECT 1 FROM public.blocked_users x WHERE (x.blocker_id=a AND x.blocked_id=b) OR (x.blocker_id=b AND x.blocked_id=a)) THEN RAISE EXCEPTION 'CHAT_CLOSED' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.refuse_closed_chat() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.ecard_threads;
CREATE TRIGGER refuse_closed_chat BEFORE INSERT ON public.ecard_threads FOR EACH ROW EXECUTE FUNCTION public.refuse_closed_chat();
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.ecard_messages;
CREATE TRIGGER refuse_closed_chat BEFORE INSERT ON public.ecard_messages FOR EACH ROW EXECUTE FUNCTION public.refuse_closed_chat();
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.pro_messages;
CREATE TRIGGER refuse_closed_chat BEFORE INSERT ON public.pro_messages FOR EACH ROW EXECUTE FUNCTION public.refuse_closed_chat();

DROP POLICY IF EXISTS safe_pro_cards ON public.pro_cards;
CREATE POLICY safe_pro_cards ON public.pro_cards AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(pro_id=auth.uid() OR (public.community_content_visible('pro_card',id) AND NOT public.content_author_is_blocked(pro_id)));

NOTIFY pgrst,'reload schema';
COMMIT;
