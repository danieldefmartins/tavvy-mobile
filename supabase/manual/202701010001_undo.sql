-- Takes 202701010001 back: chats and Wallet cards work as before. Reports already made are kept, so the
-- longer list of kinds stays too; the app then says a chat or card report is not available.
BEGIN;
SET LOCAL lock_timeout='2s';
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.ecard_threads;
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.ecard_messages;
DROP TRIGGER IF EXISTS refuse_closed_chat ON public.pro_messages;
DROP FUNCTION IF EXISTS public.refuse_closed_chat();
DROP POLICY IF EXISTS safe_pro_cards ON public.pro_cards;
DO $back$
BEGIN
 IF to_regprocedure('public.resolve_safety_content_public(text,uuid)') IS NOT NULL THEN DROP FUNCTION public.resolve_safety_content(text,uuid); ALTER FUNCTION public.resolve_safety_content_public(text,uuid) RENAME TO resolve_safety_content; END IF;
 IF to_regprocedure('public.admin_safety_content_snapshot_public(text,uuid)') IS NOT NULL THEN DROP FUNCTION public.admin_safety_content_snapshot(text,uuid); ALTER FUNCTION public.admin_safety_content_snapshot_public(text,uuid) RENAME TO admin_safety_content_snapshot; END IF;
END $back$;
NOTIFY pgrst,'reload schema';
COMMIT;
