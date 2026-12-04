begin;

create table public.pt_ajou_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null check (email ~ '^[a-z0-9][a-z0-9._+%-]*@ajou[.]ac[.]kr$'),
  verified_at timestamptz not null default now()
);
create table public.pt_ajou_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  digest text not null,
  expires_at timestamptz not null,
  attempts int not null default 0
);
create table public.pt_ajou_mail_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  requested_at timestamptz not null
);
alter table public.pt_ajou_verifications enable row level security;
alter table public.pt_ajou_challenges enable row level security;
alter table public.pt_ajou_mail_log enable row level security;
revoke all on public.pt_ajou_verifications, public.pt_ajou_challenges, public.pt_ajou_mail_log
  from public, anon, authenticated;

create function public.pt_ajou_verification(p_user uuid, p_action text, p_email text, p_digest text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  stamp timestamptz;
  pending public.pt_ajou_challenges;
begin
  if p_user is null or not exists(select 1 from auth.users where id = p_user)
    or exists(select 1 from public.pt_account_deletions where user_id = p_user) then
    return 'sign_in';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ajou-user:' || p_user::text, 0));
  if exists(select 1 from public.pt_ajou_verifications where user_id = p_user) then
    return 'verified';
  end if;
  if p_action = 'status' then return 'unverified'; end if;

  if p_action = 'start' then
    if p_email is null or length(p_email) > 80 or p_email !~ '^[a-z0-9][a-z0-9._+%-]*@ajou[.]ac[.]kr$'
      or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return 'invalid_email'; end if;
    perform pg_advisory_xact_lock(hashtextextended('ajou-mail-log', 0));
    stamp := clock_timestamp();
    delete from public.pt_ajou_mail_log where requested_at <= stamp - interval '1 day';
    delete from public.pt_ajou_challenges where expires_at <= stamp;
    if exists(select 1 from public.pt_ajou_mail_log where user_id = p_user and requested_at > stamp - interval '1 minute')
      or (select count(*) from public.pt_ajou_mail_log where (user_id = p_user or email = p_email)
          and requested_at > stamp - interval '1 hour') >= 4
      or (select count(*) from public.pt_ajou_mail_log) >= 100 then return 'rate_limit'; end if;
    insert into public.pt_ajou_mail_log values (p_user, p_email, stamp);
    insert into public.pt_ajou_challenges(user_id, email, digest, expires_at)
      values (p_user, p_email, p_digest, stamp + interval '10 minutes')
      on conflict (user_id) do update
      set email = excluded.email, digest = excluded.digest, expires_at = excluded.expires_at, attempts = 0;
    return 'send';
  end if;
  if p_action <> 'confirm' or p_action is null then return 'invalid_request'; end if;
  select * into pending from public.pt_ajou_challenges where user_id = p_user for update;
  if not found or pending.expires_at <= clock_timestamp() then return 'expired'; end if;
  if pending.attempts >= 5 then return 'attempt_limit'; end if;
  if p_digest is distinct from pending.digest then
    update public.pt_ajou_challenges set attempts = attempts + 1 where user_id = p_user;
    return 'invalid_code';
  end if;
  insert into public.pt_ajou_verifications(user_id, email) values (p_user, pending.email)
    on conflict (email) do nothing;
  if not found then return 'already_linked'; end if;
  delete from public.pt_ajou_challenges where user_id = p_user;
  return 'verified';
end;
$$;
revoke all on function public.pt_ajou_verification(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.pt_ajou_verification(uuid,text,text,text) to service_role;

commit;
