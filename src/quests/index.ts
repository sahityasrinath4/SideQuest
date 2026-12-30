import { registerQuest } from '../engine/registry';
import { findYourFitModule } from './find-your-fit';
import { colourChaosModule } from './colour-chaos';
import { badIdeasModule } from './bad-ideas-inc';
import { picturePerfectModule } from './picture-perfect';
import { lastBellModule } from './the-last-bell';

// Register all built-in quest modules into the central Game Registry.
// To add a future quest, create src/quests/<your-quest>/index.tsx and register it below.
let initialized = false;

export function registerAllQuests(): void {
  if (initialized) return;
  initialized = true;
  registerQuest(findYourFitModule);
  registerQuest(colourChaosModule);
  registerQuest(badIdeasModule);
  registerQuest(picturePerfectModule);
  registerQuest(lastBellModule);
}
