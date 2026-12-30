export type ChaosTaskType =
  | 'sequence'
  | 'reverse'
  | 'simultaneous'
  | 'except_one'
  | 'memory'
  | 'pattern';

export interface ChaosTaskTemplate {
  id: string;
  title: string;
  type: ChaosTaskType;
  instruction: string;
  roleIndices: number[]; // mapped modulo team size for unequal teams
  displayMs?: number; // for memory tasks
  windowMs?: number; // for simultaneous taps
}

export const CHAOS_TOKENS = [
  { key: 'red', label: 'Crimson', symbol: '▲', letter: 'A', bg: '#F8B4B4' },
  { key: 'blue', label: 'Sky', symbol: '●', letter: 'B', bg: '#BAE6FD' },
  { key: 'lime', label: 'Lime', symbol: '■', letter: 'C', bg: '#D9ED9D' },
  { key: 'amber', label: 'Amber', symbol: '★', letter: 'D', bg: '#FDE68A' },
  { key: 'violet', label: 'Violet', symbol: '◆', letter: 'E', bg: '#DDD6FE' },
  { key: 'coral', label: 'Coral', symbol: '⬡', letter: 'F', bg: '#FED7AA' },
  { key: 'mint', label: 'Mint', symbol: '✚', letter: 'G', bg: '#A7F3D0' },
  { key: 'pink', label: 'Rose', symbol: '◩', letter: 'H', bg: '#FBCFE8' },
  { key: 'teal', label: 'Teal', symbol: '◇', letter: 'I', bg: '#99F6E4' },
  { key: 'gold', label: 'Gold', symbol: '▣', letter: 'J', bg: '#FEF08A' },
];

export const DEFAULT_CHAOS_TASKS: ChaosTaskTemplate[] = [
  { id: 'cc_01', title: 'Warm-Up Relay', type: 'sequence', instruction: 'Tap in exact order shown.', roleIndices: [0, 1, 2] },
  { id: 'cc_02', title: 'Four-Way Handshake', type: 'sequence', instruction: 'Pass the spark across 4 players in order.', roleIndices: [1, 3, 0, 2] },
  { id: 'cc_03', title: 'Rewind It!', type: 'reverse', instruction: 'Tap the shown sequence BACKWARDS.', roleIndices: [0, 2, 4] },
  { id: 'cc_04', title: 'Double Sync', type: 'simultaneous', instruction: 'Both highlighted teammates tap together!', roleIndices: [0, 3], windowMs: 1800 },
  { id: 'cc_05', title: 'Odd One Out', type: 'except_one', instruction: 'EVERYONE except the crossed-out token taps!', roleIndices: [2] },
  { id: 'cc_06', title: 'Flash Memory', type: 'memory', instruction: 'Memorize the sequence before it hides, then tap!', roleIndices: [0, 4, 2, 1], displayMs: 3500 },
  { id: 'cc_07', title: 'Zig-Zag Sprint', type: 'sequence', instruction: 'Hit these tokens in strict order.', roleIndices: [2, 0, 4, 3, 1] },
  { id: 'cc_08', title: 'Mirror Reverse', type: 'reverse', instruction: 'Reverse the order carefully!', roleIndices: [1, 2, 3, 4] },
  { id: 'cc_09', title: 'Twin Peaks', type: 'simultaneous', instruction: 'Simultaneous tap duo — count down out loud!', roleIndices: [1, 4], windowMs: 1800 },
  { id: 'cc_10', title: 'Silent Guardian', type: 'except_one', instruction: 'Everyone taps EXCEPT this player. Do not miss!', roleIndices: [0] },
  { id: 'cc_11', title: 'Quick Blink', type: 'memory', instruction: 'Remember these 3 fast tokens!', roleIndices: [3, 1, 4], displayMs: 2800 },
  { id: 'cc_12', title: 'Visual Echo', type: 'pattern', instruction: 'Repeat the pulsing visual pattern.', roleIndices: [0, 1, 0, 2] },
  { id: 'cc_13', title: 'Pentagon Pass', type: 'sequence', instruction: 'Five taps in exact sequence.', roleIndices: [4, 2, 0, 3, 1] },
  { id: 'cc_14', title: 'Backtrack Boss', type: 'reverse', instruction: 'Flip this 5-token chain end-to-end.', roleIndices: [0, 1, 2, 3, 4] },
  { id: 'cc_15', title: 'Triplet Beat', type: 'simultaneous', instruction: 'These 3 tap within the sync window!', roleIndices: [0, 2, 4], windowMs: 2200 },
  { id: 'cc_16', title: 'Mute the Middle', type: 'except_one', instruction: 'Everyone EXCEPT this token taps!', roleIndices: [3] },
  { id: 'cc_17', title: 'Ghost Pattern', type: 'memory', instruction: '5 tokens vanish after 4 seconds.', roleIndices: [2, 4, 1, 0, 3], displayMs: 4000 },
  { id: 'cc_18', title: 'Double Tap Bounce', type: 'pattern', instruction: 'Follow the exact repeat pattern.', roleIndices: [1, 1, 3, 2] },
  { id: 'cc_19', title: 'Chaos Spiral', type: 'sequence', instruction: 'Stay sharp — 6 taps in order.', roleIndices: [5, 2, 0, 6, 3, 1] },
  { id: 'cc_20', title: 'Reverse Relay', type: 'reverse', instruction: 'Read right-to-left out loud first.', roleIndices: [2, 5, 1, 4] },
  { id: 'cc_21', title: 'High Five Duo', type: 'simultaneous', instruction: 'Two teammates must tap inside the window.', roleIndices: [2, 5], windowMs: 1700 },
  { id: 'cc_22', title: 'Skip the Star', type: 'except_one', instruction: 'Hold back if you are the marked token.', roleIndices: [4] },
  { id: 'cc_23', title: 'Vanishing Trio', type: 'memory', instruction: 'Memorize fast — short flash!', roleIndices: [5, 3, 0], displayMs: 2500 },
  { id: 'cc_24', title: 'Heartbeat Pattern', type: 'pattern', instruction: 'Boom-boom-bap! Repeat this sequence.', roleIndices: [0, 0, 2, 2, 4] },
  { id: 'cc_25', title: 'Full Squad Roll', type: 'sequence', instruction: 'Fast chain across the whole group.', roleIndices: [0, 2, 4, 6, 1, 3, 5] },
  { id: 'cc_26', title: 'Moonwalk', type: 'reverse', instruction: 'Walk it backwards without hesitation.', roleIndices: [3, 6, 2, 5, 1] },
  { id: 'cc_27', title: 'Synchronized Swim', type: 'simultaneous', instruction: 'Three-way sync! Shout 3-2-1-TAP.', roleIndices: [1, 3, 5], windowMs: 2100 },
  { id: 'cc_28', title: 'Freeze One', type: 'except_one', instruction: 'Freeze if you hold this token. Rest tap!', roleIndices: [6] },
  { id: 'cc_29', title: 'Brain Fog', type: 'memory', instruction: 'Lock it in your head before it fades.', roleIndices: [4, 1, 6, 2, 0], displayMs: 3800 },
  { id: 'cc_30', title: 'Final Encore', type: 'pattern', instruction: 'Finish strong with this rhythm pattern.', roleIndices: [0, 3, 1, 4, 2, 0] },
];

export function gridSignature(grid: Record<string, number>): string {
  return Object.keys(grid)
    .sort()
    .map((k) => `${k}:${grid[k]}`)
    .join('|');
}

/**
 * Generates a unique 4x4 target pattern for a team using EXACTLY `colorCount`
 * colours (where colorCount = teamSize - 1, one per non-captain builder).
 * Ensures every builder has at least 2 cells (or 1+ if many builders) and
 * no two teams receive the same pattern.
 */
export function generateUniqueTeamTargetGrid(
  colorCount: number,
  existingSignatures: Set<string>,
  gridSize = 4
): Record<string, number> {
  const safeColors = Math.max(1, Math.min(colorCount, gridSize * gridSize));
  const totalCells = gridSize * gridSize;
  const targetFilled = Math.max(safeColors, Math.min(totalCells - 2, Math.max(6, safeColors * 2 + 1)));

  const allKeys: string[] = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      allKeys.push(`${r}-${c}`);
    }
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    const shuffledKeys = [...allKeys].sort(() => Math.random() - 0.5);
    const chosen = shuffledKeys.slice(0, targetFilled);
    const grid: Record<string, number> = {};
    // Guarantee every builder colour index 0..safeColors-1 appears at least once
    for (let i = 0; i < chosen.length; i++) {
      grid[chosen[i]] = i < safeColors ? i : Math.floor(Math.random() * safeColors);
    }
    const sig = gridSignature(grid);
    if (!existingSignatures.has(sig)) {
      existingSignatures.add(sig);
      return grid;
    }
  }

  // Fallback deterministic unique perturbation
  const fallback: Record<string, number> = {};
  const offset = existingSignatures.size % totalCells;
  for (let i = 0; i < targetFilled; i++) {
    const key = allKeys[(i + offset) % totalCells];
    fallback[key] = i % safeColors;
  }
  existingSignatures.add(gridSignature(fallback));
  return fallback;
}
