begin;

create function public.pt_notify_game_hidden() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.pt_notifications(user_id,doc)
 values(new.owner_id,jsonb_build_object(
  'type','moderation_hide',
  'testId',new.id,
  'gameTitle',new.doc->>'title',
  'title','운영자가 게임을 숨겼습니다',
  'reason',new.reason,
  'date',now()
 ));
 return new;
end $$;
revoke execute on function public.pt_notify_game_hidden() from public,anon,authenticated;

create trigger pt_game_hidden_by_operator
after update of status, hidden_by, reason on public.pt_tests
for each row when (
 new.status='hidden' and new.hidden_by='admin' and new.reason is not null
 and not (new.doc ? 'deleting')
 and (old.status is distinct from new.status or old.hidden_by is distinct from new.hidden_by
   or old.reason is distinct from new.reason)
)
execute function public.pt_notify_game_hidden();

commit;
