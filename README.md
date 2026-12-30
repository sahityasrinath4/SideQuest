# SIDEQUEST

> **Life isn’t on the syllabus.** · *Think. Play. Level up.*

SIDEQUEST is a modular, real-time multiplayer college game show web application designed for auditoriums, college fests, and team days. Built with React, TypeScript, Vite, Tailwind CSS, and Supabase (with an instant browser-local **Practice Mode**).

## Included First-Edition Quests (Modular Registry)

1. **Find Your Fit** (Peach) — 15 categories × 10 challenges, unique team category locking, shared atomic Skip Card, creative host approval queue, percentage-based scoring.
2. **Colour Chaos** (Powder Blue) — 30 challenge templates, accessible colour + symbol tokens, sequence/reverse/simultaneous/except-one/memory/pattern tasks, forgiving task-only resets.
3. **Bad Ideas Inc.** (Butter Yellow) — 30 absurd product prompts, 30 live pitch plot twists, 60s stage timer, normalized anonymous voting (no self-team voting).
4. **Picture Perfect** (Lavender) — 20 sets of 4 look-alike images (80 distinct static assets), rotating Communicator, independently shuffled A–D Guesser views validated by image ID, single 16:9 reveal display, accuracy % scoring with fastest-time tie-breaker.
5. **The Last Bell** (Lime Green) — 3-lock team escape room finale (The Missing Pieces, Divide and Conquer, The Final Decision) with 5 verified puzzle packs, dynamic clue distribution for teams of 3+, atomic shared Hint Card & cooldowns, majority door voting, single-screen 16:9 display, and custom pack editor.

See [`ADDING_NEW_GAMES.md`](./ADDING_NEW_GAMES.md) to add new quest modules without modifying core room logic.

## Three Synchronised Interfaces

- **Host Console (`#/host/:CODE`)**: Room & team builder (enforces minimum 3 players per team before starting), drag-and-drop Custom Event Lineup, reusable Event Templates, Quest Library & custom content manager, live moderation, auditable XP ledger, CSV export.
- **Common Display (`#/display/:CODE`)**: Projector-ready full-screen UI with offline QR code, countdowns, live progress, Skill Unlocked reveals, animated leaderboard, and Quest Masters confetti finale.
- **Player Interface (`#/play/:CODE`)**: Mobile-first, no-account joining with session reconnection and phase-scoped privacy.

## Free Browser-Only Deployment (GitHub Pages + Supabase)

1. Create a **separate free Supabase project** at supabase.com (do not modify any UNHINGED project).
2. Open **SQL Editor** in Supabase and run [`supabase/setup.sql`](./supabase/setup.sql). For existing deployments upgrading to **Picture Perfect** and **The Last Bell**, run only the incremental [`supabase/migrations/004_picture_perfect.sql`](./supabase/migrations/004_picture_perfect.sql) and [`supabase/migrations/005_the_last_bell.sql`](./supabase/migrations/005_the_last_bell.sql) (preserves all historical data).
3. Enable **Anonymous Sign-Ins** under **Authentication → Providers**.
4. Create an admin user under **Authentication → Users** and copy the User UID.
5. Authorize the admin in SQL Editor:
   ```sql
   INSERT INTO public.app_admins (user_id, email)
   VALUES ('<YOUR_ADMIN_UID>', 'you@example.com');
   ```
6. Push this repository to GitHub (never commit real `.env` secrets).
7. Add GitHub Actions **Repository Variables** under **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_BASE_PATH` (e.g. `/SIDEQUEST/` — must match exact repo name and case)
8. Under **Settings → Pages**, set Source to **GitHub Actions**.

## Practice Mode vs. Live Mode

- **Practice Mode** uses `localStorage` + `BroadcastChannel` for instant same-browser multi-tab sync (Host Console + Common Display + Player Tab) and includes a 40-player / 5-team pilot simulator. It is strictly for local testing and demos.
- **Live Mode** requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and enforces `app_admins`, RLS policies, and RPC validation server-side.

## Security Notes

- Never expose Supabase `service_role` or secret keys in frontend code or GitHub repositories.
- Public GitHub Pages bundles can be inspected by users; live question banks, answer keys, drawings, and future scenario twists belong in Supabase tables protected by RLS.

## Verification Scripts

```bash
npm run lint          # TypeScript check
npm run build         # Production Vite build
npx tsx src/engine/__tests__/engine.test.ts   # Engine & scenario unit tests
```
