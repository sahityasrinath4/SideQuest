-- =========================================================================
-- SIDEQUEST Consolidated Supabase Setup SQL (001 through 006)
-- Copy and paste this entire file into Supabase Dashboard -> SQL Editor -> Run.
-- Safe to re-run (idempotent) — preserves existing tables and historical data.
--
-- Also make sure in Supabase Dashboard:
--   1. Enable Anonymous Sign-Ins under Authentication -> Providers.
--   2. Confirm your admin user (UID 7dc16394-6ece-4a05-a161-d1bc8ba172f8) exists
--      under Authentication -> Users.
-- =========================================================================

-- >>> 001_schema.sql
create extension if not exists "pgcrypto";

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 4 and 10),
  title text not null default 'SIDEQUEST Live Event',
  host_user_id uuid not null references auth.users (id),
  stage text not null default 'lobby' check (stage in ('lobby', 'quest_intro', 'quest_active', 'quest_results', 'leaderboard', 'finale')),
  locked boolean not null default false,
  reveal_upcoming_quests boolean not null default false,
  scoring_settings jsonb not null default '{"maxRankXp": 100, "minRankXp": 20}'::jsonb,
  public_snapshot jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  name text not null,
  color text not null default '#D9ED9D',
  symbol text not null default '●',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 32),
  connected boolean not null default true,
  last_seen_at timestamptz not null default now(),
  unique (room_id, auth_user_id)
);

create table if not exists public.quest_lineups (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_id text not null,
  sort_order int not null default 0,
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'completed', 'skipped')),
  rounds int not null default 1,
  config jsonb not null default '{}'::jsonb,
  scoring_weights jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.event_templates (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  lineup jsonb not null default '[]'::jsonb,
  scoring_settings jsonb not null default '{"maxRankXp": 100, "minRankXp": 20}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quest_content (
  id uuid primary key default gen_random_uuid(),
  quest_id text not null,
  content_type text not null,
  category text,
  prompt_payload jsonb not null,
  answer_key jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  participant_id uuid references public.participants (id) on delete cascade,
  step_index int not null default 0,
  payload jsonb not null default '{}'::jsonb,
  is_correct boolean,
  submitted_at timestamptz not null default now(),
  unique (quest_lineup_id, participant_id, step_index)
);

create table if not exists public.skip_card_usage (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  used_by_participant_id uuid not null references public.participants (id) on delete cascade,
  used_at timestamptz not null default now(),
  unique (quest_lineup_id, team_id)
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  voter_participant_id uuid not null references public.participants (id) on delete cascade,
  target_team_id uuid not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (quest_lineup_id, voter_participant_id)
);

create table if not exists public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  quest_lineup_id uuid references public.quest_lineups (id) on delete set null,
  amount numeric(8, 2) not null,
  tx_type text not null check (tx_type in ('quest_award', 'manual_adjustment', 'power_up', 'reversal')),
  reason text not null default '',
  reverses_tx_id uuid references public.xp_transactions (id) on delete set null,
  reversed boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_unique_quest_xp_award
  on public.xp_transactions (quest_lineup_id, team_id)
  where tx_type = 'quest_award' and reversed = false;

create index if not exists idx_participants_room on public.participants (room_id);
create index if not exists idx_teams_room on public.teams (room_id);
create index if not exists idx_submissions_lineup on public.submissions (quest_lineup_id);
create index if not exists idx_votes_lineup on public.votes (quest_lineup_id);
create index if not exists idx_xp_room on public.xp_transactions (room_id);

-- >>> 002_rls_and_rpcs.sql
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

grant select on public.app_admins to authenticated;
grant execute on function public.is_app_admin(uuid) to authenticated;

drop policy if exists "admins_read_self" on public.app_admins;
create policy "admins_read_self" on public.app_admins for select to authenticated using (user_id = auth.uid());

drop policy if exists "rooms_read_public" on public.rooms;
create policy "rooms_read_public" on public.rooms for select using (true);
drop policy if exists "rooms_admin_write" on public.rooms;
create policy "rooms_admin_write" on public.rooms for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "teams_read_public" on public.teams;
create policy "teams_read_public" on public.teams for select using (true);
drop policy if exists "teams_admin_write" on public.teams;
create policy "teams_admin_write" on public.teams for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "participants_read_room" on public.participants;
create policy "participants_read_room" on public.participants for select using (
  public.is_app_admin() or auth_user_id = auth.uid()
  or exists (select 1 from public.participants me where me.room_id = participants.room_id and me.auth_user_id = auth.uid())
);
drop policy if exists "participants_admin_write" on public.participants;
create policy "participants_admin_write" on public.participants for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "lineups_select" on public.quest_lineups;
create policy "lineups_select" on public.quest_lineups for select using (
  public.is_app_admin() or status in ('active', 'completed')
  or exists (select 1 from public.rooms r where r.id = quest_lineups.room_id and r.reveal_upcoming_quests = true)
);
drop policy if exists "lineups_admin_write" on public.quest_lineups;
create policy "lineups_admin_write" on public.quest_lineups for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "templates_admin_all" on public.event_templates;
create policy "templates_admin_all" on public.event_templates for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "content_admin_only" on public.quest_content;
create policy "content_admin_only" on public.quest_content for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "submissions_select_self_or_admin" on public.submissions;
create policy "submissions_select_self_or_admin" on public.submissions for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.id = submissions.participant_id and p.auth_user_id = auth.uid())
);
drop policy if exists "submissions_admin_write" on public.submissions;
create policy "submissions_admin_write" on public.submissions for all using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "skip_read" on public.skip_card_usage;
create policy "skip_read" on public.skip_card_usage for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.team_id = skip_card_usage.team_id and p.auth_user_id = auth.uid())
);

drop policy if exists "votes_select_own_or_admin" on public.votes;
create policy "votes_select_own_or_admin" on public.votes for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.id = votes.voter_participant_id and p.auth_user_id = auth.uid())
);

drop policy if exists "xp_read_public" on public.xp_transactions;
create policy "xp_read_public" on public.xp_transactions for select using (true);
drop policy if exists "xp_admin_write" on public.xp_transactions;
create policy "xp_admin_write" on public.xp_transactions for all using (public.is_app_admin()) with check (public.is_app_admin());

grant select on public.rooms to anon, authenticated;
grant insert, update, delete on public.rooms to authenticated;

create or replace function public.sq_sync_room_snapshot(p_room_code text, p_snapshot jsonb)
returns void language plpgsql security definer set search_path = public as $$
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

create or replace function public.sq_join_room(p_room_code text, p_display_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_room public.rooms%rowtype;
  v_existing public.participants%rowtype;
  v_team_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.';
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

create or replace function public.sq_use_skip_card(p_quest_lineup_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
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

create or replace function public.sq_cast_vote(p_quest_lineup_id uuid, p_target_team_id uuid)
returns void language plpgsql security definer set search_path = public as $$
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

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;

-- >>> 003_storage.sql (Legacy drawings bucket preserved)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sidequest-drawings', 'sidequest-drawings', false, 524288, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "drawings_upload_own" on storage.objects;
create policy "drawings_upload_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sidequest-drawings' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "drawings_read_admin_or_owner" on storage.objects;
create policy "drawings_read_admin_or_owner" on storage.objects
  for select to authenticated
  using (bucket_id = 'sidequest-drawings' and (public.is_app_admin() or (storage.foldername(name))[1] = auth.uid()::text));

-- >>> 004_picture_perfect.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sidequest-picture-perfect',
  'sidequest-picture-perfect',
  true,
  524288,
  array['image/jpeg', 'image/webp', 'image/png']
)
on conflict (id) do nothing;

drop policy if exists "pp_images_read_public" on storage.objects;
create policy "pp_images_read_public" on storage.objects
  for select
  using (bucket_id = 'sidequest-picture-perfect');

drop policy if exists "pp_images_admin_insert" on storage.objects;
create policy "pp_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sidequest-picture-perfect' and public.is_app_admin());

drop policy if exists "pp_images_admin_update" on storage.objects;
create policy "pp_images_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'sidequest-picture-perfect' and public.is_app_admin())
  with check (bucket_id = 'sidequest-picture-perfect' and public.is_app_admin());

drop policy if exists "pp_images_admin_delete" on storage.objects;
create policy "pp_images_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'sidequest-picture-perfect' and public.is_app_admin());

create or replace function public.sq_submit_picture_perfect_guess(
  p_quest_lineup_id uuid,
  p_step_index int,
  p_image_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
  v_lineup public.quest_lineups%rowtype;
  v_clean_image_id text := trim(coalesce(p_image_id, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  if p_step_index is null or p_step_index < 0 then
    raise exception 'Invalid round index.';
  end if;
  if char_length(v_clean_image_id) < 1 or char_length(v_clean_image_id) > 128 then
    raise exception 'Invalid image identifier.';
  end if;

  select * into v_lineup
  from public.quest_lineups
  where id = p_quest_lineup_id and quest_id = 'picture-perfect' and status = 'active'
  limit 1;
  if not found then
    raise exception 'Active Picture Perfect quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id and auth_user_id = auth.uid()
  limit 1;
  if not found or v_p.team_id is null then
    raise exception 'Participant or team not found for this room.';
  end if;

  insert into public.submissions (
    room_id, quest_lineup_id, team_id, participant_id, step_index, payload, submitted_at
  )
  values (
    v_p.room_id, v_lineup.id, v_p.team_id, v_p.id, p_step_index,
    jsonb_build_object('imageId', v_clean_image_id), now()
  )
  on conflict (quest_lineup_id, participant_id, step_index)
  do update set payload = excluded.payload, submitted_at = now();
end;
$$;

-- >>> 005_the_last_bell.sql
create table if not exists public.last_bell_team_state (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  current_lock int not null default 1 check (current_lock between 1 and 3),
  completed_locks int not null default 0 check (completed_locks between 0 and 3),
  escaped boolean not null default false,
  completion_ms int,
  last_progress_ms int,
  solved_challenge_ids text[] not null default '{}',
  hint_used boolean not null default false,
  hint_used_by uuid references public.participants (id) on delete set null,
  cooldown_until timestamptz,
  cooldown_reason text,
  audit_log jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (quest_lineup_id, team_id)
);

alter table public.last_bell_team_state enable row level security;

drop policy if exists "lb_state_read_public" on public.last_bell_team_state;
create policy "lb_state_read_public" on public.last_bell_team_state
  for select using (true);

drop policy if exists "lb_state_admin_write" on public.last_bell_team_state;
create policy "lb_state_admin_write" on public.last_bell_team_state
  for all using (public.is_app_admin()) with check (public.is_app_admin());

create table if not exists public.last_bell_assignments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  lock_number int not null check (lock_number in (1, 3)),
  payload jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (quest_lineup_id, participant_id, lock_number)
);

alter table public.last_bell_assignments enable row level security;

drop policy if exists "lb_assign_read_self_or_admin" on public.last_bell_assignments;
create policy "lb_assign_read_self_or_admin" on public.last_bell_assignments
  for select using (
    public.is_app_admin()
    or exists (
      select 1 from public.participants p
      where p.id = last_bell_assignments.participant_id and p.auth_user_id = auth.uid()
    )
  );

drop policy if exists "lb_assign_admin_write" on public.last_bell_assignments;
create policy "lb_assign_admin_write" on public.last_bell_assignments
  for all using (public.is_app_admin()) with check (public.is_app_admin());

create or replace function public.sq_lb_use_hint(
  p_quest_lineup_id uuid,
  p_cooldown_sec int default 20
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
  v_lineup public.quest_lineups%rowtype;
  v_updated int;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_lineup
  from public.quest_lineups
  where id = p_quest_lineup_id and quest_id = 'the-last-bell' and status = 'active'
  limit 1;
  if not found then
    raise exception 'Active Last Bell quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id and auth_user_id = auth.uid()
  limit 1;
  if not found or v_p.team_id is null then
    raise exception 'Participant or team not found.';
  end if;

  insert into public.last_bell_team_state (room_id, quest_lineup_id, team_id)
  values (v_p.room_id, v_lineup.id, v_p.team_id)
  on conflict (quest_lineup_id, team_id) do nothing;

  update public.last_bell_team_state
  set hint_used = true,
      hint_used_by = v_p.id,
      cooldown_until = case when greatest(0, coalesce(p_cooldown_sec, 0)) > 0
                            then now() + make_interval(secs => greatest(0, p_cooldown_sec))
                            else cooldown_until end,
      cooldown_reason = case when greatest(0, coalesce(p_cooldown_sec, 0)) > 0
                             then 'Hint cooldown'
                             else cooldown_reason end,
      updated_at = now()
  where quest_lineup_id = v_lineup.id and team_id = v_p.team_id and hint_used = false;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

create or replace function public.sq_lb_mark_challenge_solved(
  p_quest_lineup_id uuid,
  p_challenge_id text,
  p_elapsed_ms int
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
  v_lineup public.quest_lineups%rowtype;
  v_clean_id text := trim(coalesce(p_challenge_id, ''));
  v_updated int;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  if char_length(v_clean_id) < 1 or char_length(v_clean_id) > 128 then
    raise exception 'Invalid challenge identifier.';
  end if;

  select * into v_lineup
  from public.quest_lineups
  where id = p_quest_lineup_id and quest_id = 'the-last-bell' and status = 'active'
  limit 1;
  if not found then
    raise exception 'Active Last Bell quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id and auth_user_id = auth.uid()
  limit 1;
  if not found or v_p.team_id is null then
    raise exception 'Participant or team not found.';
  end if;

  insert into public.last_bell_team_state (room_id, quest_lineup_id, team_id)
  values (v_p.room_id, v_lineup.id, v_p.team_id)
  on conflict (quest_lineup_id, team_id) do nothing;

  update public.last_bell_team_state
  set solved_challenge_ids = array_append(solved_challenge_ids, v_clean_id),
      last_progress_ms = greatest(0, coalesce(p_elapsed_ms, 0)),
      updated_at = now()
  where quest_lineup_id = v_lineup.id
    and team_id = v_p.team_id
    and not (v_clean_id = any(solved_challenge_ids));

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

create or replace function public.sq_lb_record_lock_progress(
  p_quest_lineup_id uuid,
  p_team_id uuid,
  p_completed_locks int,
  p_escaped boolean,
  p_elapsed_ms int,
  p_cooldown_sec int default 0,
  p_cooldown_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lineup public.quest_lineups%rowtype;
begin
  if not public.is_app_admin() then
    raise exception 'Only authorised administrators can record verified lock progress.';
  end if;
  if p_completed_locks < 0 or p_completed_locks > 3 then
    raise exception 'Invalid lock count.';
  end if;

  select * into v_lineup
  from public.quest_lineups
  where id = p_quest_lineup_id and quest_id = 'the-last-bell'
  limit 1;
  if not found then
    raise exception 'Last Bell quest lineup not found.';
  end if;

  insert into public.last_bell_team_state (
    room_id, quest_lineup_id, team_id, current_lock, completed_locks,
    escaped, completion_ms, last_progress_ms, cooldown_until, cooldown_reason, updated_at
  )
  values (
    v_lineup.room_id,
    v_lineup.id,
    p_team_id,
    least(3, p_completed_locks + 1),
    p_completed_locks,
    coalesce(p_escaped, false),
    case when coalesce(p_escaped, false) then greatest(0, coalesce(p_elapsed_ms, 0)) else null end,
    greatest(0, coalesce(p_elapsed_ms, 0)),
    case when greatest(0, coalesce(p_cooldown_sec, 0)) > 0
         then now() + make_interval(secs => greatest(0, p_cooldown_sec))
         else null end,
    p_cooldown_reason,
    now()
  )
  on conflict (quest_lineup_id, team_id)
  do update set
    current_lock = least(3, greatest(last_bell_team_state.completed_locks, p_completed_locks) + 1),
    completed_locks = greatest(last_bell_team_state.completed_locks, p_completed_locks),
    escaped = last_bell_team_state.escaped or coalesce(p_escaped, false),
    completion_ms = coalesce(
      last_bell_team_state.completion_ms,
      case when coalesce(p_escaped, false) then greatest(0, coalesce(p_elapsed_ms, 0)) else null end
    ),
    last_progress_ms = greatest(0, coalesce(p_elapsed_ms, 0)),
    cooldown_until = case when greatest(0, coalesce(p_cooldown_sec, 0)) > 0
                          then now() + make_interval(secs => greatest(0, p_cooldown_sec))
                          else null end,
    cooldown_reason = p_cooldown_reason,
    updated_at = now();
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'last_bell_team_state'
  ) then
    alter publication supabase_realtime add table public.last_bell_team_state;
  end if;
end $$;

-- >>> 006_authorize_host_admin.sql
do $$
declare
  v_email text;
begin
  select email into v_email
  from auth.users
  where id = '7dc16394-6ece-4a05-a161-d1bc8ba172f8'::uuid;

  if v_email is null then
    raise notice 'User UID 7dc16394-6ece-4a05-a161-d1bc8ba172f8 was not found in auth.users. Create that user under Authentication -> Users first, then re-run the bottom block.';
  else
    insert into public.app_admins (user_id, email)
    values ('7dc16394-6ece-4a05-a161-d1bc8ba172f8'::uuid, v_email)
    on conflict (user_id) do update
      set email = excluded.email;
    raise notice 'Authorized host admin % (7dc16394-6ece-4a05-a161-d1bc8ba172f8) in public.app_admins.', v_email;
  end if;
end $$;
