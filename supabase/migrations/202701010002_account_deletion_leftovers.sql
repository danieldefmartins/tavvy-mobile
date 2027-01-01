-- NOT APPLIED. What delete_own_account_data() leaves behind: these tables have no working link to auth.users
-- (schema audit 2026-09-08), so deleting the login neither removes nor detaches their rows, and two of them
-- (leads, user_strikes) would even stop the login from being deleted.
-- The delete-account function calls this first. Apply this migration BEFORE deploying that function.
BEGIN;
-- Empties a column: NULL where allowed, otherwise the empty value of its type ('' or '{}').
CREATE OR REPLACE FUNCTION public.account_deletion_clear(p_table text,p_who text,p_columns text[],p_uid uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE c record; parts text[]:='{}';
BEGIN
 IF to_regclass('public.'||p_table) IS NULL THEN RETURN; END IF;
 FOR c IN SELECT a.attname,a.attnotnull,t.typname FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid WHERE a.attrelid=to_regclass('public.'||p_table) AND a.attnum>0 AND NOT a.attisdropped AND a.attname=ANY(p_columns) LOOP
  IF NOT c.attnotnull THEN parts:=parts||format('%I=NULL',c.attname);
  ELSIF c.typname IN('text','varchar','bpchar') THEN parts:=parts||format('%I=%L',c.attname,'');
  ELSIF c.typname IN('json','jsonb') OR left(c.typname,1)='_' THEN parts:=parts||format('%I=%L',c.attname,'{}');
  ELSE RAISE EXCEPTION 'ACCOUNT_DELETION_CANNOT_CLEAR %.%',p_table,c.attname; END IF;
 END LOOP;
 IF cardinality(parts)>0 THEN EXECUTE format('UPDATE public.%I SET %s WHERE %I=$1',p_table,array_to_string(parts,','),p_who) USING p_uid; END IF;
END $$;
REVOKE ALL ON FUNCTION public.account_deletion_clear(text,text,text[],uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.delete_own_account_leftovers() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid:=auth.uid(); ok boolean; t text;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'ACCOUNT_DELETION_NO_CALLER' USING ERRCODE='28000'; END IF;
 SELECT approved INTO ok FROM public.account_deletion_policy WHERE id=true;
 IF NOT coalesce(ok,false) THEN RAISE EXCEPTION 'ACCOUNT_DELETION_NOT_APPROVED' USING ERRCODE='42501'; END IF;
 -- The person's own rows go.
 FOREACH t IN ARRAY ARRAY['saved_places','civic_question_upvotes','civic_reactions','civic_questions','place_story_views','verification_attempts','user_strikes'] LOOP
  IF to_regclass('public.'||t) IS NOT NULL THEN EXECUTE format('DELETE FROM public.%I WHERE user_id=$1',t) USING me; END IF;
 END LOOP;
 -- Messages the person wrote, and whole chats of or with their cards.
 IF to_regclass('public.pro_messages') IS NOT NULL THEN DELETE FROM public.pro_messages WHERE sender_id=me; END IF;
 IF to_regclass('public.ecard_threads') IS NOT NULL THEN
  DELETE FROM public.ecard_messages WHERE thread_id IN(SELECT id FROM public.ecard_threads WHERE sender_id=me OR card_owner_id=me);
  DELETE FROM public.ecard_threads WHERE sender_id=me OR card_owner_id=me;
 END IF;
 -- A request a pro already answered stays as an empty, nameless record.
 PERFORM public.account_deletion_clear('project_requests','user_id',ARRAY['user_id','customer_name','customer_email','customer_phone','description','dynamic_answers','complexity_data','photos'],me);
 PERFORM public.account_deletion_clear('leads','user_id',ARRAY['user_id','description','dynamic_answers','complexity_data','photos'],me);
 -- Public places and events stay, without who added them.
 PERFORM public.account_deletion_clear('moderation_queue','submitted_by',ARRAY['submitted_by'],me);
 FOREACH t IN ARRAY ARRAY['tavvy_places','tavvy_events','tavvy_rv_campgrounds'] LOOP PERFORM public.account_deletion_clear(t,'created_by',ARRAY['created_by'],me); END LOOP;
 RETURN jsonb_build_object('cleaned',true);
END $$;
REVOKE ALL ON FUNCTION public.delete_own_account_leftovers() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account_leftovers() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
