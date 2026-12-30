-- =========================================================================
-- SIDEQUEST Migration 005: The Last Bell (Incremental & Non-Destructive)
-- Replaces Quest 5 with The Last Bell escape room while preserving all
-- existing tables, historical Plot Twist & Lost in Transmission records,
-- and existing RLS policies.
-- Safe to run on an existing SIDEQUEST Supabase project.
-- =========================================================================

-- 1. Per-team escape room progress table (no private clues/answers exposed)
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

-- Public progress (locks/escaped/time only — zero clues or answer keys)
drop policy if exists "lb_state_read_public" on public.last_bell_team_state;
create policy "lb_state_read_public" on public.last_bell_team_state
  for select
  using (true);

drop policy if exists "lb_state_admin_write" on public.last_bell_team_state;
create policy "lb_state_admin_write" on public.last_bell_team_state
  for all
  using (public.is_app_admin())
  with check (public.is_app_admin());

-- 2. Private per-participant clue/evidence assignments (strictly self or admin!)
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
  for select
  using (
    public.is_app_admin()
    or exists (
      select 1 from public.participants p
      where p.id = last_bell_assignments.participant_id
        and p.auth_user_id = auth.uid()
    )
  );

drop policy if exists "lb_assign_admin_write" on public.last_bell_assignments;
create policy "lb_assign_admin_write" on public.last_bell_assignments
  for all
  using (public.is_app_admin())
  with check (public.is_app_admin());

-- 3. Atomic Hint Card consumption (once per team, prevents simultaneous double-use)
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
  where id = p_quest_lineup_id
    and quest_id = 'the-last-bell'
    and status = 'active'
  limit 1;

  if not found then
    raise exception 'Active Last Bell quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id
    and auth_user_id = auth.uid()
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
  where quest_lineup_id = v_lineup.id
    and team_id = v_p.team_id
    and hint_used = false;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

-- 4. Atomic Lock 2 mini-challenge completion (no duplicate awards)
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
  where id = p_quest_lineup_id
    and quest_id = 'the-last-bell'
    and status = 'active'
  limit 1;

  if not found then
    raise exception 'Active Last Bell quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id
    and auth_user_id = auth.uid()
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

-- 5. Atomic lock completion / retry cooldown / escape completion RPC (host/server-validated)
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
  where id = p_quest_lineup_id
    and quest_id = 'the-last-bell'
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

-- Enable Realtime on public team progress table for live auditorium displays
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'last_bell_team_state'
  ) then
    alter publication supabase_realtime add table public.last_bell_team_state;
  end if;
end $$;
