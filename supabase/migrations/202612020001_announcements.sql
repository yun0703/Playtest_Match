begin;

create table public.pt_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  published_at timestamptz not null default now()
);

alter table public.pt_announcements enable row level security;
revoke all on public.pt_announcements from public, anon, authenticated;
create index pt_announcements_publication_idx
  on public.pt_announcements (published_at desc, id desc);

create function public.pt_public_announcements()
returns table (id uuid, title text, body text, published_at timestamptz)
language sql stable security definer set search_path = public, pg_temp
as $$
  select a.id, a.title, a.body, a.published_at
  from public.pt_announcements a
  order by a.published_at desc, a.id desc;
$$;

create function public.pt_publish_announcement(p_title text, p_body text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  announcement public.pt_announcements;
begin
  if not public.pt_is_admin() then
    raise exception '운영자 권한이 필요합니다.' using errcode = '42501';
  end if;
  p_title := btrim(coalesce(p_title, ''), E' \t\n\r');
  p_body := btrim(coalesce(p_body, ''), E' \t\n\r');
  if char_length(p_title) not between 1 and 100
    or char_length(p_body) not between 1 and 3000 then
    raise exception '공지 제목과 본문의 길이를 확인해 주세요.' using errcode = '22023';
  end if;
  insert into public.pt_announcements (title, body)
    values (p_title, p_body) returning * into announcement;
  return to_jsonb(announcement);
end;
$$;

revoke all on function public.pt_public_announcements() from public;
revoke all on function public.pt_publish_announcement(text, text) from public, anon, authenticated;
grant execute on function public.pt_public_announcements() to anon, authenticated;
grant execute on function public.pt_publish_announcement(text, text) to authenticated;

commit;
