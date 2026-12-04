-- Synthetic users and game. All records are rolled back.
begin;
do $test$
declare
 developer uuid := gen_random_uuid();
 operator uuid := gen_random_uuid();
 tester uuid := gen_random_uuid();
 game_id text := gen_random_uuid()::text;
 reason text := '빌드 설명을 보완해 주세요.';
 payload jsonb := jsonb_build_object('testId',game_id,'note',reason);
begin
 insert into auth.users(id,aud,role)
 values(developer,'authenticated','authenticated'),(operator,'authenticated','authenticated'),(tester,'authenticated','authenticated');
 insert into pt_admins(id) values(operator);
 insert into pt_tests(id,owner_id,doc,slots,visibility,deadline)
 values(game_id,developer,'{"title":"Moderation QA","media":[]}',2,'public',current_date+2);
 insert into pt_secrets(test_id,link,how,survey) values(game_id,'https://example.test/build','QA','[]');
 insert into pt_applications(test_id,tester_id,status) values(game_id,tester,'applied');

 perform set_config('request.jwt.claim.sub',developer::text,true);
 begin
  perform pt_command('hide',payload);
  raise exception 'Non-operator could hide the game';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',operator::text,true);
 perform pt_command('hide',payload);
 perform pt_command('hide',payload);
 if not exists(select 1 from pt_tests where id=game_id and status='hidden' and pt_tests.reason=payload->>'note') then
  raise exception 'Unreported game was not hidden';
 end if;
 if (select count(*) from pt_notifications where user_id=developer and doc->>'testId'=game_id
       and doc->>'type'='moderation_hide' and doc->>'reason'=payload->>'note')<>1 then
  raise exception 'Expected one developer notification containing the reason';
 end if;
 perform set_config('request.jwt.claim.sub',tester::text,true);
 if exists(select 1 from jsonb_array_elements(pt_snapshot()->'notifications') n where n->>'testId'=game_id)
    or exists(select 1 from jsonb_array_elements(pt_snapshot()->'tests') t
              where t->>'id'=game_id and (t->>'reason'<>'' or t->>'link'<>'')) then
  raise exception 'Moderation reason or hidden build leaked to the tester';
 end if;
 perform set_config('request.jwt.claim.sub',developer::text,true);
 if not exists(select 1 from jsonb_array_elements(pt_snapshot()->'notifications') n
               where n->>'testId'=game_id and n->>'reason'=payload->>'note') then
  raise exception 'Developer could not read the notification';
 end if;
 perform set_config('request.jwt.claim.sub',operator::text,true);
 perform pt_command('restore',payload);
 if not exists(select 1 from pt_tests where id=game_id and status='open') then
  raise exception 'Original status was not restored';
 end if;
end $test$;
rollback;
select 'PASS: operator authorization, direct hide, developer notification, privacy and restoration' as result;
