-- =========================================================================
-- SIDEQUEST Migration 002: Row Level Security & Secure RPC Functions
-- =========================================================================

create or replace function public.is_app_admin(p_uid uuid default auth.uid())
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.app_admins where user_id = p_uid
  );
$$;

-- Enable RLS everywhere
alter table public.app_admins enable row level security;
alter table public.rooms enable row level security;
alter table public.teams enable row level security;
alter table public.participants enable row level security;
alter table public.quest_lineups enable row level security;
alter table public.event_templates enable row level security;
alter table public.quest_content enable row level security;
alter table public.submissions enable row level security;
alter table public.skip_card_usage enable row level security;
alter table public.votes enable row level security;
alter table public.xp_transactions enable row level security;

-- app_admins: users can check ONLY their own row
create policy "admins_read_self" on public.app_admins
  for select using (user_id = auth.uid());

-- rooms: anyone can read public room info/snapshot; ONLY app_admins can create/update/delete
create policy "rooms_read_public" on public.rooms
  for select using (true);
create policy "rooms_admin_write" on public.rooms
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- teams: readable publicly; writable ONLY by host admin
create policy "teams_read_public" on public.teams
  for select using (true);
create policy "teams_admin_write" on public.teams
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- participants: readable by room members and admins; inserts handled via RPC
create policy "participants_read_room" on public.participants
  for select using (
    public.is_app_admin() or auth_user_id = auth.uid()
    or exists (select 1 from public.participants me where me.room_id = participants.room_id and me.auth_user_id = auth.uid())
  );
create policy "participants_admin_write" on public.participants
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- quest_lineups: host sees all; participants see lineup only if reveal_upcoming_quests or active/completed
create policy "lineups_select" on public.quest_lineups
  for select using (
    public.is_app_admin()
    or status in ('active', 'completed')
    or exists (select 1 from public.rooms r where r.id = quest_lineups.room_id and r.reveal_upcoming_quests = true)
  );
create policy "lineups_admin_write" on public.quest_lineups
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- event_templates: admin only
create policy "templates_admin_all" on public.event_templates
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- quest_content: admin only (players receive sanitized prompts via RPC!)
create policy "content_admin_only" on public.quest_content
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- submissions: players see ONLY their own submission; admins see all
create policy "submissions_select_self_or_admin" on public.submissions
  for select using (
    public.is_app_admin()
    or exists (select 1 from public.participants p where p.id = submissions.participant_id and p.auth_user_id = auth.uid())
  );
create policy "submissions_admin_write" on public.submissions
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- skip_card_usage: readable by same team or admin
create policy "skip_read" on public.skip_card_usage
  for select using (
    public.is_app_admin()
    or exists (select 1 from public.participants p where p.team_id = skip_card_usage.team_id and p.auth_user_id = auth.uid())
  );

-- votes: strictly admin count-only or voter sees own vote
create policy "votes_select_own_or_admin" on public.votes
  for select using (
    public.is_app_admin()
    or exists (select 1 from public.participants p where p.id = votes.voter_participant_id and p.auth_user_id = auth.uid())
  );

-- xp_transactions: publicly readable leaderboard ledger; writable ONLY by host admin
create policy "xp_read_public" on public.xp_transactions
  for select using (true);
create policy "xp_admin_write" on public.xp_transactions
  for all using (public.is_app_admin()) with check (public.is_app_admin());

-- =========================================================================
-- Secure RPC Functions
-- =========================================================================

-- Host-only snapshot sync for Realtime room broadcasts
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

  update public.rooms
    set public_snapshot = p_snapshot,
        stage = coalesce(p_snapshot->>'stage', stage),
        locked = coalesce((p_snapshot->>'locked')::boolean, locked),
        reveal_upcoming_quests = coalesce((p_snapshot->>'revealUpcomingQuests')::boolean, reveal_upcoming_quests),
        updated_at = now()
  where code = upper(p_room_code);
end;
$$;

-- Anonymous player join (auto-balances team size & respects room lock)
create or replace function public.sq_join_room(p_room_code text, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_existing public.participants%rowtype;
  v_team_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required (enable Anonymous Sign-Ins in Supabase).';
  end if;

  select * into v_room from public.rooms where code = upper(p_room_code);
  if not found then
    raise exception 'Room not found.';
  end if;

  select * into v_existing from public.participants where room_id = v_room.id and auth_user_id = v_uid;
  if found then
    update public.participants
      set display_name = left(trim(p_display_name), 32), connected = true, last_seen_at = now()
    where id = v_existing.id
    returning * into v_existing;
    return to_jsonb(v_existing);
  end if;

  if v_room.locked then
    raise exception 'Room is locked by the host.';
  end if;

  select t.id into v_team_id
  from public.teams t
  left join public.participants p on p.team_id = t.id
  where t.room_id = v_room.id
  group by t.id, t.sort_order
  order by count(p.id) asc, t.sort_order asc
  limit 1;

  insert into public.participants (room_id, auth_user_id, team_id, display_name)
  values (v_room.id, v_uid, v_team_id, left(trim(p_display_name), 32))
  returning * into v_existing;

  return to_jsonb(v_existing);
end;
$$;

-- Atomic once-per-team Skip Card consumption
create or replace function public.sq_use_skip_card(p_quest_lineup_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
begin
  select p.* into v_p
  from public.participants p
  join public.quest_lineups ql on ql.room_id = p.room_id
  where ql.id = p_quest_lineup_id and p.auth_user_id = auth.uid()
  limit 1;

  if not found or v_p.team_id is null then
    raise exception 'Participant or team not found.';
  end if;

  insert into public.skip_card_usage (room_id, quest_lineup_id, team_id, used_by_participant_id)
  values (v_p.room_id, p_quest_lineup_id, v_p.team_id, v_p.id);

  return true;
exception when unique_violation then
  return false;
end;
$$;

-- Anonymous vote preventing self-team voting & duplicate votes
create or replace function public.sq_cast_vote(p_quest_lineup_id uuid, p_target_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
begin
  select p.* into v_p
  from public.participants p
  join public.quest_lineups ql on ql.room_id = p.room_id
  where ql.id = p_quest_lineup_id and p.auth_user_id = auth.uid()
  limit 1;

  if not found then
    raise exception 'Participant not found.';
  end if;

  if v_p.team_id = p_target_team_id then
    raise exception 'You cannot vote for your own team.';
  end if;

  insert into public.votes (room_id, quest_lineup_id, voter_participant_id, target_team_id)
  values (v_p.room_id, p_quest_lineup_id, v_p.id, p_target_team_id);
end;
$$;

-- Enable Realtime publication on rooms table for live display/player updates
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;
