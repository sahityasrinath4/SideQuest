import type { CustomWordFolder, RoomState } from '../engine/types';

/**
 * Parses comma- or newline-separated words into a clean deduplicated list.
 */
export function parseWordList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/**
 * Returns the folders currently selected for this room/event.
 */
export function getActiveWordFolders(room: Pick<RoomState, 'wordFolders' | 'activeWordFolderIds'>): CustomWordFolder[] {
  const folders = room.wordFolders ?? [];
  const activeIds = new Set(room.activeWordFolderIds ?? []);
  if (activeIds.size === 0) return [];
  return folders.filter((f) => activeIds.has(f.id) && f.words.length > 0);
}

/**
 * Returns all unique custom words across the room's selected word folders.
 */
export function getActiveEventWords(room: Pick<RoomState, 'wordFolders' | 'activeWordFolderIds'>): string[] {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const folder of getActiveWordFolders(room)) {
    for (const w of folder.words) {
      const cleaned = w.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      words.push(cleaned);
    }
  }
  return words;
}

/**
 * Deterministically scrambles a word (guarantees it differs from the original if possible).
 */
export function scrambleWord(word: string, seed = 0): string {
  const upper = word.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.length <= 1) return upper;
  const chars = upper.split('');
  for (let i = chars.length - 1; i > 0; i--) {
    const j = (i * 7 + seed * 3 + 5) % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  if (chars.join('') === upper) {
    chars.push(chars.shift()!);
  }
  return chars.join(' · ');
}
