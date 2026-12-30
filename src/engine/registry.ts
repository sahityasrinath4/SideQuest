import type { QuestCategory, QuestModule } from './types';

// Central Game Registry — adding a new quest only requires creating its module
// folder and calling registerQuest(module) in src/quests/index.ts.

const registry = new Map<string, QuestModule>();

export function registerQuest(mod: QuestModule): void {
  if (!mod.id || !mod.name) {
    throw new Error('Quest module must have a valid id and name.');
  }
  registry.set(mod.id, mod);
}

export function getQuestModule(id: string): QuestModule | undefined {
  return registry.get(id);
}

export function getAllQuests(): QuestModule[] {
  return Array.from(registry.values());
}

export function getQuestsByCategory(category: QuestCategory | 'All'): QuestModule[] {
  const all = getAllQuests();
  if (category === 'All') return all;
  return all.filter((q) => q.categories.includes(category));
}

export function getRegisteredQuestIds(): string[] {
  return Array.from(registry.keys());
}
