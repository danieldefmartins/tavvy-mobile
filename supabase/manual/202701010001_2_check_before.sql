-- READ ONLY. Run on the live database before 202701010001 and 202701010002. Changes nothing.
-- Every row must say ok. Anything else: stop, the live database differs from what was tested.
BEGIN TRANSACTION READ ONLY;
SELECT what,CASE WHEN fine THEN 'ok' ELSE 'STOP' END AS result FROM (
 SELECT 'table '||t AS what,to_regclass('public.'||t) IS NOT NULL AS fine FROM unnest(ARRAY['community_reports','community_hidden_content','blocked_users','pro_request_matches','project_requests','pro_providers','pro_messages','ecard_threads','ecard_messages','pro_cards','account_deletion_policy']) t
 UNION ALL SELECT 'function '||f,to_regprocedure('public.'||f) IS NOT NULL FROM unnest(ARRAY['report_content_v1(text,uuid,text)','block_content_author_v1(text,uuid)','resolve_safety_content(text,uuid)','admin_safety_content_snapshot(text,uuid)','community_content_visible(text,uuid)','content_author_is_blocked(uuid)','delete_own_account_data()']) f
 UNION ALL SELECT 'kind list of '||t,EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.'||t) AND contype='c' AND conname=t||'_content_kind_check') FROM unnest(ARRAY['community_reports','community_hidden_content']) t
 UNION ALL SELECT 'column '||c,EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.'||split_part(c,'.',1)) AND attname=split_part(c,'.',2) AND NOT attisdropped) FROM unnest(ARRAY['pro_request_matches.request_id','pro_request_matches.pro_id','project_requests.user_id','pro_providers.user_id','pro_messages.match_id','pro_messages.sender_id','pro_messages.sender_type','pro_messages.content','pro_messages.created_at','ecard_threads.sender_id','ecard_threads.card_owner_id','ecard_messages.thread_id','ecard_messages.sender_id','ecard_messages.content','ecard_messages.created_at','pro_cards.pro_id','pro_cards.is_published','pro_cards.company_name','pro_cards.tagline','pro_cards.about_text','pro_cards.profile_photo_url']) c
 UNION ALL SELECT 'not applied before: '||f,to_regprocedure('public.'||f) IS NULL FROM unnest(ARRAY['resolve_safety_content_public(text,uuid)','admin_safety_content_snapshot_public(text,uuid)','delete_own_account_leftovers()']) f
) checks ORDER BY result DESC,what;
COMMIT;
