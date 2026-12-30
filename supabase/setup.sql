-- =========================================================================
-- SIDEQUEST Consolidated Supabase Setup SQL
-- Copy and paste this entire file into Supabase Dashboard -> SQL Editor -> Run.
-- After running:
--   1. Enable Anonymous Sign-Ins under Authentication -> Providers.
--   2. Create your admin user under Authentication -> Users.
--   3. Run:
--      INSERT INTO public.app_admins (user_id, email)
--      VALUES ('<YOUR_ADMIN_UID>', '<YOUR_EMAIL>');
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

create policy "admins_read_self" on public.app_admins for select using (user_id = auth.uid());
create policy "rooms_read_public" on public.rooms for select using (true);
create policy "rooms_admin_write" on public.rooms for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "teams_read_public" on public.teams for select using (true);
create policy "teams_admin_write" on public.teams for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "participants_read_room" on public.participants for select using (
  public.is_app_admin() or auth_user_id = auth.uid()
  or exists (select 1 from public.participants me where me.room_id = participants.room_id and me.auth_user_id = auth.uid())
);
create policy "participants_admin_write" on public.participants for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "lineups_select" on public.quest_lineups for select using (
  public.is_app_admin() or status in ('active', 'completed')
  or exists (select 1 from public.rooms r where r.id = quest_lineups.room_id and r.reveal_upcoming_quests = true)
);
create policy "lineups_admin_write" on public.quest_lineups for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "templates_admin_all" on public.event_templates for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "content_admin_only" on public.quest_content for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "submissions_select_self_or_admin" on public.submissions for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.id = submissions.participant_id and p.auth_user_id = auth.uid())
);
create policy "submissions_admin_write" on public.submissions for all using (public.is_app_admin()) with check (public.is_app_admin());
create policy "skip_read" on public.skip_card_usage for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.team_id = skip_card_usage.team_id and p.auth_user_id = auth.uid())
);
create policy "votes_select_own_or_admin" on public.votes for select using (
  public.is_app_admin()
  or exists (select 1 from public.participants p where p.id = votes.voter_participant_id and p.auth_user_id = auth.uid())
);
create policy "xp_read_public" on public.xp_transactions for select using (true);
create policy "xp_admin_write" on public.xp_transactions for all using (public.is_app_admin()) with check (public.is_app_admin());

create or replace function public.sq_sync_room_snapshot(p_room_code text, p_snapshot jsonb)
returns void language plpgsql security definer set search_path = public as $$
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

-- >>> 003_storage.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sidequest-drawings', 'sidequest-drawings', false, 524288, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "drawings_upload_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sidequest-drawings' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "drawings_read_admin_or_owner" on storage.objects
  for select to authenticated
  using (bucket_id = 'sidequest-drawings' and (public.is_app_admin() or (storage.foldername(name))[1] = auth.uid()::text));
