begin;

create table public.pt_login_ids (
  login_id text primary key check (login_id ~ '^[a-z0-9][a-z0-9_]{3,19}$'),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  window_started_at timestamptz,
  attempts smallint not null default 0
);
alter table public.pt_login_ids enable row level security;
revoke all on public.pt_login_ids from public, anon, authenticated;

create function public.pt_register_login_id() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  handle text := lower(new.raw_user_meta_data->>'indietest_login_id');
begin
  if handle is not null and new.raw_app_meta_data->>'provider' = 'email' then
    insert into public.pt_login_ids (login_id, user_id) values (handle, new.id);
  end if;
  return new;
end;
$$;
revoke all on function public.pt_register_login_id() from public, anon, authenticated;
create trigger pt_register_login_id
  after insert on auth.users for each row execute function public.pt_register_login_id();

create function public.pt_resolve_login_id(p_login_id text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  stamp timestamptz := clock_timestamp();
  account_email text;
begin
  update public.pt_login_ids i
    set attempts = case when i.window_started_at > stamp - interval '5 minutes'
      then i.attempts + 1 else 1 end,
      window_started_at = case when i.window_started_at > stamp - interval '5 minutes'
        then i.window_started_at else stamp end
    from auth.users u
    where i.login_id = p_login_id
      and u.id = i.user_id and u.email_confirmed_at is not null
      and (i.attempts < 12 or i.window_started_at <= stamp - interval '5 minutes')
    returning u.email into account_email;
  return account_email;
end;
$$;
revoke all on function public.pt_resolve_login_id(text) from public, anon, authenticated;
grant execute on function public.pt_resolve_login_id(text) to service_role;

commit;
