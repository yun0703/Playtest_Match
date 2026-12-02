begin;

create table public.pt_site_feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('bug', 'suggestion', 'other')),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  created_at timestamptz not null default now()
);

create table public.pt_site_feedback_limits (
  client_key bytea not null,
  submitted_at timestamptz not null
);
create index pt_site_feedback_limits_time_idx
  on public.pt_site_feedback_limits (submitted_at);

alter table public.pt_site_feedback enable row level security;
alter table public.pt_site_feedback_limits enable row level security;
revoke all on public.pt_site_feedback, public.pt_site_feedback_limits from public, anon, authenticated;

create function public.pt_submit_site_feedback(p_category text, p_message text)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  stamp timestamptz := clock_timestamp();
  visitor_key bytea;
begin
  p_message := btrim(coalesce(p_message, ''), E' \t\n\r');
  if p_category is null or p_category not in ('bug', 'suggestion', 'other')
    or char_length(p_message) not between 10 and 2000 then
    raise exception '문의 유형과 내용을 확인해 주세요.' using errcode = '22023';
  end if;

  visitor_key := coalesce(
    public.pt_guest_client_key('site-feedback'),
    sha256(convert_to('site-feedback|' || coalesce(auth.uid()::text, 'anonymous'), 'UTF8'))
  );
  perform pg_advisory_xact_lock(hashtextextended('pt_site_feedback', 0));
  delete from public.pt_site_feedback_limits where submitted_at <= stamp - interval '1 hour';
  if (select count(*) from public.pt_site_feedback_limits where client_key = visitor_key) >= 5
    or (select count(*) from public.pt_site_feedback_limits) >= 60 then
    raise exception '잠시 후 다시 보내 주세요.' using errcode = 'PT429';
  end if;

  insert into public.pt_site_feedback (category, message) values (p_category, p_message);
  insert into public.pt_site_feedback_limits values (visitor_key, stamp);
end;
$$;

create function public.pt_read_site_feedback()
returns table (id uuid, category text, message text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if not public.pt_is_admin() then
    raise exception '운영자 권한이 필요합니다.' using errcode = '42501';
  end if;
  return query select f.id, f.category, f.message, f.created_at
  from public.pt_site_feedback f order by f.created_at desc, f.id desc;
end;
$$;

revoke all on function public.pt_submit_site_feedback(text, text) from public, anon, authenticated;
revoke all on function public.pt_read_site_feedback() from public, anon, authenticated;
grant execute on function public.pt_submit_site_feedback(text, text) to anon, authenticated;
grant execute on function public.pt_read_site_feedback() to authenticated;

commit;
