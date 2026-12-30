-- =========================================================================
-- 007_live_room_sync.sql
-- Makes sq_sync_room_snapshot perform an UPSERT into public.rooms so newly
-- created rooms are persisted immediately in Supabase, and ensures explicit
-- grants for anon/authenticated roles (RLS still enforces admin-only writes).
-- =========================================================================

grant select on public.rooms to anon, authenticated;
grant insert, update, delete on public.rooms to authenticated;

create or replace function public.sq_sync_room_snapshot(p_room_code text, p_snapshot jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only authorised administrators can sync room state.';
  end if;

  insert into public.rooms (
    code,
    title,
    host_user_id,
    stage,
    locked,
    reveal_upcoming_quests,
    scoring_settings,
    public_snapshot,
    updated_at
  )
  values (
    upper(trim(p_room_code)),
    coalesce(nullif(trim(p_snapshot->>'title'), ''), 'SIDEQUEST Live Event'),
    auth.uid(),
    case
      when p_snapshot->>'stage' in ('lobby', 'quest_intro', 'quest_active', 'quest_results', 'leaderboard', 'finale')
      then p_snapshot->>'stage'
      else 'lobby'
    end,
    coalesce((p_snapshot->>'locked')::boolean, false),
    coalesce((p_snapshot->>'revealUpcomingQuests')::boolean, false),
    coalesce(p_snapshot->'scoringSettings', '{"maxRankXp": 100, "minRankXp": 20}'::jsonb),
    p_snapshot,
    now()
  )
  on conflict (code) do update set
    title = coalesce(nullif(trim(excluded.title), ''), public.rooms.title),
    stage = excluded.stage,
    locked = excluded.locked,
    reveal_upcoming_quests = excluded.reveal_upcoming_quests,
    scoring_settings = excluded.scoring_settings,
    public_snapshot = excluded.public_snapshot,
    updated_at = now();
end;
$$;

grant execute on function public.sq_sync_room_snapshot(text, jsonb) to authenticated;

notify pgrst, 'reload schema';
