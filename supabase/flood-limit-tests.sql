-- Posting, bug, notification, upload and report limits. Every fixture row is rolled back.
begin;
do $test$
declare
 owner_id uuid=gen_random_uuid();
 tester uuid=gen_random_uuid();
 operator uuid=gen_random_uuid();
 reporters uuid[]=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
 game_id text;
 bug_id text;
 result jsonb;
 i int;
 base jsonb=jsonb_build_object(
  'title','Flood QA','team','Fixture','platform','WebGL','genre','퍼즐',
  'teaser','A synthetic flood playtest','feedbackFocus','Check whether instructions are clear.',
  'build','v1','minutes',10,'slots',10,'vis','public',
  'deadline',((now() at time zone 'Asia/Seoul')::date+1)::text,
  'link','https://example.com/game','how','Open the test build.',
  'survey','[{"id":"goal","label":"Was it clear?","type":"scale","required":true}]'::jsonb,
  'media','[]'::jsonb);
 bug jsonb='{"title":"Flood bug","description":"Long enough text","steps":"Step one","device":"PC","severity":"minor","build":"v1","attachments":[]}';
begin
 insert into auth.users(id,aud,role)
 select x,'authenticated','authenticated' from unnest(reporters||owner_id||tester||operator) x;
 insert into pt_profiles(id,nickname) values(operator,'QA Moderator');
 insert into pt_admins(id) values(operator);
 if has_table_privilege('authenticated','public.pt_action_log','select')
    or has_table_privilege('anon','public.pt_action_log','select')
    or has_function_privilege('authenticated','public.pt_limit_action(text,text,int,int,text)','execute')
    or has_function_privilege('anon','public.pt_can_upload()','execute')
    or not has_function_privilege('authenticated','public.pt_can_upload()','execute')
    or not (select relrowsecurity from pg_class where oid='public.pt_action_log'::regclass) then
  raise exception 'FAIL limit objects have the wrong privileges';
 end if;

 -- Five new games per day. Editing is not limited; deleting a game does not reset the count.
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 for i in 1..5 loop
  result=pt_command('save_test',jsonb_build_object('data',base||jsonb_build_object('title','Flood QA '||i)));
 end loop;
 select t.id into game_id from pt_tests t where t.doc->>'title'='Flood QA 1' and t.created_at=now();
 for i in 1..6 loop
  perform pt_command('save_test',jsonb_build_object('testId',game_id,'data',base));
 end loop;
 delete from pt_tests t where t.doc->>'title'='Flood QA 5' and t.created_at=now();
 begin
  perform pt_command('save_test',jsonb_build_object('data',base));
  raise exception 'FAIL a sixth game in one day was accepted' using errcode='XX000';
 exception when sqlstate 'PT429' then null;
 end;
 update pt_action_log set created_at=now()-interval '25 hours' where user_id=owner_id;
 perform pt_command('save_test',jsonb_build_object('data',base||'{"title":"Flood QA next day"}'));

 -- Ten bugs per hour and thirty per day.
 perform set_config('request.jwt.claim.sub',tester::text,true);
 perform pt_command('apply',jsonb_build_object('testId',game_id,'agreed',true));
 for i in 1..10 loop perform pt_command('bug',jsonb_build_object('testId',game_id,'data',bug)); end loop;
 begin
  perform pt_command('bug',jsonb_build_object('testId',game_id,'data',bug));
  raise exception 'FAIL an eleventh bug in one hour was accepted' using errcode='XX000';
 exception when sqlstate 'PT429' then null;
 end;
 for i in 1..2 loop
  update pt_action_log set created_at=now()-interval '2 hours' where user_id=tester;
  for j in 1..10 loop perform pt_command('bug',jsonb_build_object('testId',game_id,'data',bug)); end loop;
 end loop;
 update pt_action_log set created_at=now()-interval '2 hours' where user_id=tester;
 begin
  perform pt_command('bug',jsonb_build_object('testId',game_id,'data',bug));
  raise exception 'FAIL more than thirty bugs in one day were accepted' using errcode='XX000';
 exception when sqlstate 'PT429' then null;
 end;

 -- Repeated updates of one bug leave a single, unread, up-to-date notification.
 select id into bug_id from pt_bugs b where b.tester_id=tester limit 1;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 perform pt_command('bug_status',jsonb_build_object('bugId',bug_id,'status','review'));
 insert into pt_reads(user_id,notification_id) select user_id,id from pt_notifications where user_id=tester;
 for i in 2..10 loop
  perform pt_command('bug_status',jsonb_build_object('bugId',bug_id,'status',case when i%2=0 then 'planned' else 'review' end));
 end loop;
 if (select count(*) from pt_notifications where user_id=tester)<>1
    or (select doc->>'status' from pt_notifications where user_id=tester)<>'planned'
    or exists(select 1 from pt_reads where user_id=tester) then
  raise exception 'FAIL bug notifications were not merged into the latest one';
 end if;
 begin
  perform pt_command('bug_status',jsonb_build_object('bugId',bug_id,'status','fixed'));
  raise exception 'FAIL one bug was updated eleven times in one hour' using errcode='XX000';
 exception when sqlstate 'PT429' then null;
 end;
 -- A different bug is unaffected. A notification read long ago is kept as history.
 select id into bug_id from pt_bugs b where b.tester_id=tester and b.id<>bug_id limit 1;
 perform pt_command('bug_status',jsonb_build_object('bugId',bug_id,'status','review'));
 if (select count(*) from pt_notifications where user_id=tester)<>2 then raise exception 'FAIL another bug lost its notification'; end if;
 insert into pt_reads(user_id,notification_id) select user_id,id from pt_notifications where user_id=tester and doc->>'bugId'=bug_id;
 update pt_notifications set created_at=now()-interval '2 hours' where user_id=tester and doc->>'bugId'=bug_id;
 perform pt_command('bug_status',jsonb_build_object('bugId',bug_id,'status','fixed'));
 if (select count(*) from pt_notifications where user_id=tester and doc->>'bugId'=bug_id)<>2 then
  raise exception 'FAIL an old, read notification was removed';
 end if;

 -- One report per member and game; the third member hides the game.
 for i in 1..2 loop
  perform set_config('request.jwt.claim.sub',reporters[i]::text,true);
  perform pt_command('report',jsonb_build_object('testId',game_id,'reason','홍보·스팸'));
  begin
   perform pt_command('report',jsonb_build_object('testId',game_id,'reason','홍보·스팸'));
   raise exception 'FAIL one member reported a game twice' using errcode='XX000';
  exception when sqlstate 'P0001' then
   if sqlerrm not like '이미 신고한 게임입니다.%' then raise; end if;
  end;
 end loop;
 if (select status from pt_tests where id=game_id)<>'open' then raise exception 'FAIL two reports hid the game'; end if;
 perform set_config('request.jwt.claim.sub',reporters[3]::text,true);
 perform pt_command('report',jsonb_build_object('testId',game_id,'reason','홍보·스팸'));
 if (select status from pt_tests where id=game_id)<>'hidden' then raise exception 'FAIL three reports did not hide the game'; end if;

 -- After an operator restores it, it takes three new reports to hide it again.
 perform set_config('request.jwt.claim.sub',operator::text,true);
 perform pt_command('restore',jsonb_build_object('testId',game_id));
 update pt_moderation set created_at=now()-interval '1 minute' where test_id=game_id and action='restore';
 update pt_reports set created_at=now()-interval '2 minutes' where test_id=game_id;
 for i in 4..5 loop
  perform set_config('request.jwt.claim.sub',reporters[i]::text,true);
  perform pt_command('report',jsonb_build_object('testId',game_id,'reason','홍보·스팸'));
 end loop;
 if (select status from pt_tests where id=game_id)<>'open' then raise exception 'FAIL old reports hid a restored game'; end if;
 perform set_config('request.jwt.claim.sub',reporters[6]::text,true);
 perform pt_command('report',jsonb_build_object('testId',game_id,'reason','홍보·스팸'));
 if (select status from pt_tests where id=game_id)<>'hidden' then raise exception 'FAIL three new reports did not hide the game'; end if;

 -- The upload rule is part of the storage policy, and a member with no files may upload.
 perform set_config('request.jwt.claim.sub',tester::text,true);
 if not pt_can_upload() then raise exception 'FAIL a member with no files cannot upload'; end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects'
   and policyname='pt_file_insert' and with_check like '%pt_can_upload()%') then
  raise exception 'FAIL the upload policy does not use the storage limit';
 end if;
 -- The limit only works if its owner can see every stored file.
 if not exists(select 1 from pg_proc p join pg_roles r on r.oid=p.proowner
   where p.oid='public.pt_can_upload()'::regprocedure and (r.rolbypassrls or r.rolsuper)) then
  raise exception 'FAIL the storage limit cannot see stored files';
 end if;
end $test$;
rollback;
select 'PASS: posting, bug, notification, upload and report limits' as result;
