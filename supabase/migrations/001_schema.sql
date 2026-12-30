-- =========================================================================
-- SIDEQUEST Migration 001: Core Relational Schema
-- Run against a fresh Supabase PostgreSQL project (separate from UNHINGED).
-- =========================================================================

create extension if not exists "pgcrypto";

-- Authorised administrator allowlist linked to Supabase Auth user IDs
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

-- Game show rooms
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

-- Dynamic teams per room (no hardcoded team count)
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  name text not null,
  color text not null default '#D9ED9D',
  symbol text not null default '●',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Anonymous participants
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

-- Ordered quest lineup per room (supports modular future quests)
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

-- Reusable event templates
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

-- Live question banks & custom content (kept out of public client bundles)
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

-- Team-scoped private submissions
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

-- Atomic once-per-team Skip Card usage
create table if not exists public.skip_card_usage (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  used_by_participant_id uuid not null references public.participants (id) on delete cascade,
  used_at timestamptz not null default now(),
  unique (quest_lineup_id, team_id)
);

-- Anonymous voting with strict one-vote-per-player constraint
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quest_lineup_id uuid not null references public.quest_lineups (id) on delete cascade,
  voter_participant_id uuid not null references public.participants (id) on delete cascade,
  target_team_id uuid not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (quest_lineup_id, voter_participant_id)
);

-- Auditable XP transaction ledger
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

-- Prevent duplicate automatic XP awards for the same team + quest instance
create unique index if not exists idx_unique_quest_xp_award
  on public.xp_transactions (quest_lineup_id, team_id)
  where tx_type = 'quest_award' and reversed = false;

-- Helpful lookup indexes
create index if not exists idx_participants_room on public.participants (room_id);
create index if not exists idx_teams_room on public.teams (room_id);
create index if not exists idx_submissions_lineup on public.submissions (quest_lineup_id);
create index if not exists idx_votes_lineup on public.votes (quest_lineup_id);
create index if not exists idx_xp_room on public.xp_transactions (room_id);
