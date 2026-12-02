-- Synthetic announcements and users are rolled back.
begin;
do $test$
declare
  operator_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  notice_id uuid;
begin
  if not has_function_privilege('anon', 'public.pt_public_announcements()', 'execute')
    or has_function_privilege('anon', 'public.pt_publish_announcement(text,text)', 'execute')
    or has_table_privilege('authenticated', 'public.pt_announcements', 'insert') then
    raise exception 'Unexpected announcement grants';
  end if;

  insert into auth.users (id, aud, role) values
    (operator_id, 'authenticated', 'authenticated'),
    (member_id, 'authenticated', 'authenticated');
  insert into public.pt_admins (id) values (operator_id);
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  begin
    perform public.pt_publish_announcement('Unauthorized', 'Test');
    raise exception 'A regular member was allowed to publish';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', operator_id::text, true);
  begin
    perform public.pt_publish_announcement(repeat('x', 101), 'Test');
    raise exception 'An oversized title was accepted';
  exception when invalid_parameter_value then null;
  end;
  notice_id := (public.pt_publish_announcement(' QA announcement ', E'First\nSecond')->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', '', true);
  if not exists (
    select 1 from public.pt_public_announcements()
    where id=notice_id and title='QA announcement' and body=E'First\nSecond'
  ) then
    raise exception 'Announcement was not readable without a user';
  end if;
end;
$test$;
rollback;
select 'PASS: public read, operator-only publication and validation' as result;
