begin;

-- 1) Remember limited actions per member. Rows outlive the game they refer to, so
--    deleting and re-creating a game does not reset its owner's daily count.
create table public.pt_action_log (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null,
 target text not null default '',
 created_at timestamptz not null default now()
);
alter table public.pt_action_log enable row level security;
revoke all on public.pt_action_log from public, anon, authenticated;
create index pt_action_log_user on public.pt_action_log(user_id, kind, target, created_at);

-- Counts and records one action for the signed-in member. The lock keeps parallel
-- requests from passing the check together. An action that later fails rolls back its row.
create function public.pt_limit_action(limit_kind text, limit_target text, per_hour int, per_day int, message text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare member uuid=auth.uid(); stamp timestamptz;
begin
 perform pg_advisory_xact_lock(hashtextextended(member::text||'|'||limit_kind,0));
 stamp=clock_timestamp();
 delete from pt_action_log l where l.user_id=member and l.created_at<=stamp-interval '1 day';
 if (select count(*) from pt_action_log l where l.user_id=member and l.kind=limit_kind
      and l.target=limit_target)>=per_day
    or (select count(*) from pt_action_log l where l.user_id=member and l.kind=limit_kind
      and l.target=limit_target and l.created_at>stamp-interval '1 hour')>=per_hour then
  raise exception '%',message using errcode='PT429';
 end if;
 insert into pt_action_log(user_id,kind,target,created_at) values(member,limit_kind,limit_target,stamp);
end $$;
revoke all on function public.pt_limit_action(text,text,int,int,text) from public, anon, authenticated;

-- 2) Storage per member: no new upload once 100 files or 300 MB are stored.
--    The last accepted file may go past 300 MB, by at most the 50 MB file limit.
create function public.pt_can_upload() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select count(*)<100 and coalesce(sum((o.metadata->>'size')::bigint),0)<314572800
 from storage.objects o
 where o.bucket_id='playtest-media' and split_part(o.name,'/',2)=auth.uid()::text
$$;
revoke all on function public.pt_can_upload() from public, anon, authenticated;
grant execute on function public.pt_can_upload() to authenticated;

drop policy pt_file_insert on storage.objects;
create policy pt_file_insert on storage.objects for insert to authenticated with check (
 bucket_id='playtest-media'
 and public.pt_active_member()
 and (storage.foldername(name))=array[split_part(name,'/',1),auth.uid()::text]
 and split_part(name,'/',1) in ('game','bug')
 and storage.filename(name) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 and public.pt_can_upload()
);

do $migration$
declare
 command_sql text=replace(pg_get_functiondef('public.pt_command(text,jsonb)'::regprocedure),chr(13)||chr(10),chr(10));
 old_game text=$old$  if tid is null then insert into pt_tests(owner_id,doc,slots,visibility,deadline)$old$;
 old_bug text=$old$  insert into pt_bugs(test_id,tester_id,doc,history)$old$;
 old_status text=$old$  if b.status<>st or b.developer_note<>note then$old$;
 old_notice text=$old$   insert into pt_notifications(user_id,doc) values(b.tester_id,$old$;
 old_report text=$old$  insert into pt_reports(test_id,reporter_id,reason,detail)$old$;
 old_hide text=$old$  if (select count(*) from pt_reports where test_id=tid and status='open')>=3 then$old$;
 anchor text;
begin
 foreach anchor in array array[old_game,old_bug,old_status,old_notice,old_report,old_hide] loop
  if (length(command_sql)-length(replace(command_sql,anchor,'')))/length(anchor)<>1 then
   raise exception 'Expected command logic was not found exactly once: %',anchor;
  end if;
 end loop;

 command_sql=replace(command_sql,old_game,$new$  if tid is null then perform pt_limit_action('game','',5,5,'게임을 너무 많이 등록했습니다. 하루에 5개까지 등록할 수 있습니다.');end if;
$new$||old_game);
 command_sql=replace(command_sql,old_bug,$new$  perform pt_limit_action('bug','',10,30,'버그를 너무 많이 제보했습니다. 1시간에 10건, 하루에 30건까지 제보할 수 있습니다.');
$new$||old_bug);
 command_sql=replace(command_sql,old_status,old_status||$new$
   perform pt_limit_action('bug_status',b.id,10,30,'이 버그의 처리 내용을 너무 자주 바꿨습니다. 1시간에 10번, 하루에 30번까지 바꿀 수 있습니다.');$new$);
 -- One notification per bug: a new update replaces earlier ones that are unread
 -- or less than an hour old, so the tester only sees the latest state.
 command_sql=replace(command_sql,old_notice,$new$   with replaced as (
    delete from pt_notifications n where n.user_id=b.tester_id and n.doc->>'type'='bug' and n.doc->>'bugId'=b.id
     and (n.created_at>stamp-interval '1 hour'
      or not exists(select 1 from pt_reads r where r.user_id=n.user_id and r.notification_id=n.id))
    returning n.id
   ) delete from pt_reads r using replaced where r.user_id=b.tester_id and r.notification_id=replaced.id;
$new$||old_notice);

 -- 3) Reports: one per member and game. The unique key already enforces this; now
 --    it has a clear message. Three open reports hide the game temporarily. Reports
 --    made before an operator restored the game no longer count toward three.
 command_sql=replace(command_sql,old_report,$new$  if exists(select 1 from pt_reports r where r.test_id=tid and r.reporter_id=u) then
   raise exception '이미 신고한 게임입니다. 한 계정으로 게임마다 한 번만 신고할 수 있습니다.';
  end if;
$new$||old_report);
 command_sql=replace(command_sql,old_hide,$new$  if (select count(*) from pt_reports r where r.test_id=tid and r.status='open'
      and r.created_at>coalesce((select max(m.created_at) from pt_moderation m
       where m.test_id=tid and m.action='restore'),'-infinity'::timestamptz))>=3 then$new$);
 execute command_sql;
end $migration$;

commit;
