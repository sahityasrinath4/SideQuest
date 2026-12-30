# Adding New Quests to SIDEQUEST

SIDEQUEST is built around a **central Game Registry** (`src/engine/registry.ts`) and a standardized `QuestModule` contract (`src/engine/types.ts`). You never need to edit room management logic, timers, the XP ledger, or the landing page to introduce a new game!

## Step 1: Create Your Quest Folder

Create a new directory inside `src/quests/`:

```
src/quests/
  your-quest-id/
    index.tsx
```

## Step 2: Implement the `QuestModule` Interface

Your module defines:

- **Metadata**: `id`, `name`, `shortTagline`, `description`, `instructions[]`, `categories[]` (multi-category supported!), `skillsUnlocked`, `estimatedDurationMin`, `minParticipants`, `maxParticipants`, `teamSizeRequirement`
- **Visual identity**: `pastelBg`, `accentColor`, `borderColor`, `iconName`, `badgeLabel`
- **Defaults**: `defaultEnabled`, `defaultRounds`, `defaultConfig` (`timeLimits` etc.), `defaultScoringWeights`, `phases[]`
- **Initial state factory**: `createInitialState(room, lineupItem)`
- **Three synced UI views**:
  - `HostView` (laptop controls, moderation, simulation helper for Practice Mode, `completeQuest(...)`)
  - `PlayerView` (minimal mobile interface using `currentPlayer`, `updateQuestData(...)`)
  - `DisplayView` (projector view — never leak secret player info!)

## Step 3: Reuse Shared Services

Instead of re-implementing infrastructure, import shared building blocks:

- `computeCompetitionRanks` & `assignStandardisedXp` (`src/engine/scoring.ts`)
- `CountdownTimer`, `ProgressBar`, `DrawingCanvas`, `ConfettiBurst`, `QrCodeDisplay` (`src/components/SharedUI.tsx`)
- `sound` (`src/engine/sound.ts`)
- Room state, teams, reconnection, pause/resume, and XP ledger transactions are automatically provided via `QuestContextProps`!

## Step 4: Register Your Module

Open `src/quests/index.ts`, import your module, and add one line:

```ts
import { yourQuestModule } from './your-quest-id';

registerQuest(yourQuestModule);
```

Your quest immediately appears in:
- The **Quest Library** (filterable by category, enable/disable toggle, instructions preview)
- The **Custom Event Lineup** drag-and-drop builder
- **Reusable Event Templates**
- The **Landing Page** quest showcase

## Step 5: Backwards Compatibility Checklist

- Keep existing quest `id` strings unchanged so saved `EventTemplate` entries and historical `xp_transactions` continue resolving cleanly.
- Provide sensible defaults in `defaultConfig` so older rooms or templates without new keys remain safe.
- Store live production prompts in `public.quest_content` on Supabase with RLS enabled so frontend bundles never leak live answer keys.
