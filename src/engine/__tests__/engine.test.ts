import assert from 'node:assert/strict';
import {
  assignStandardisedXp,
  computeCompetitionRanks,
  computeLeaderboard,
  exportResultsToCsv,
  getRankXpTable,
} from '../scoring';
import { getAllQuests, getQuestsByCategory, registerQuest } from '../registry';
import { registerAllQuests } from '../../quests';
import {
  buildTeamLock2Challenges,
  DEFAULT_LAST_BELL_PACKS,
  distributeItemsDynamically,
  isChallengeAnswerCorrect,
  validateEscapeRoomPack,
} from '../../data/lastBellContent';
import {
  computeLastBellResults,
  lastBellModule,
  manuallyUnlockTeamLock,
  reassignDisconnectedClues,
  type LastBellState,
} from '../../quests/the-last-bell';
import { colourChaosModule, computeChaosResults } from '../../quests/colour-chaos';
import { MIN_TEAM_SIZE, validateTeamsForQuest } from '../../services/gameStore';
import { DEFAULT_FIT_CHALLENGES, FIT_CATEGORIES } from '../../data/fitContent';
import { DEFAULT_CHAOS_TASKS, generateUniqueTeamTargetGrid, gridSignature } from '../../data/chaosContent';
import { DEFAULT_BAD_IDEAS, DEFAULT_PITCH_TWISTS } from '../../data/badIdeasContent';
import { DEFAULT_PICTURE_PERFECT_SETS } from '../../data/picturePerfectContent';
import { parseWordList, scrambleWord } from '../../data/wordFolders';
import type { RoomState } from '../types';

// 1. Dynamic XP scaling
assert.deepEqual(getRankXpTable(5), [100, 80, 60, 40, 20]);
assert.deepEqual(getRankXpTable(3), [100, 60, 20]);
assert.deepEqual(getRankXpTable(1), [100]);

// 2. Competition ranking with tie breaker (faster wins)
const ranked = computeCompetitionRanks([
  { teamId: 't1', rawScore: 80, rawLabel: '80%', tieBreakerMs: 50000 },
  { teamId: 't2', rawScore: 80, rawLabel: '80%', tieBreakerMs: 40000 },
  { teamId: 't3', rawScore: 60, rawLabel: '60%', tieBreakerMs: 30000 },
]);
assert.equal(ranked[0].teamId, 't2');
assert.equal(ranked[0].rank, 1);
assert.equal(ranked[1].teamId, 't1');
assert.equal(ranked[1].rank, 2);
assert.equal(ranked[2].rank, 3);

// 3. Tie XP averaging (two teams tied for 1st in 4-team game => avg(100, 73) = 86.5)
const tiedResults = assignStandardisedXp(
  [
    { teamId: 'a', rank: 1, rawScore: 100, rawLabel: '100' },
    { teamId: 'b', rank: 1, rawScore: 100, rawLabel: '100' },
    { teamId: 'c', rank: 3, rawScore: 50, rawLabel: '50' },
    { teamId: 'd', rank: 4, rawScore: 20, rawLabel: '20' },
  ],
  4
);
assert.equal(tiedResults[0].awardedXp, tiedResults[1].awardedXp);
assert.equal(tiedResults[0].awardedXp, 86.5);

// 4. Leaderboard & reversal ledger integrity
const teams = [
  { id: 't1', name: 'Alpha', color: '#D9ED9D', symbol: '▲', order: 0 },
  { id: 't2', name: 'Beta', color: '#DCEAF9', symbol: '●', order: 1 },
];
const board = computeLeaderboard(teams, [
  { id: 'tx1', teamId: 't1', questInstanceId: 'q1', questId: 'find-your-fit', amount: 100, reason: 'Win', type: 'quest_award', createdAt: 1 },
  { id: 'tx2', teamId: 't2', questInstanceId: 'q1', questId: 'find-your-fit', amount: 80, reason: '2nd', type: 'quest_award', createdAt: 1, reversed: true },
]);
assert.equal(board[0].totalXp, 100);
assert.equal(board[1].totalXp, 0);
assert.ok(exportResultsToCsv(teams, [], 'TEST01').includes('SIDEQUEST Room TEST01'));

// 5. All default content minimums satisfied
assert.ok(FIT_CATEGORIES.length >= 15, 'Need at least 15 Find Your Fit categories');
for (const cat of FIT_CATEGORIES) {
  const count = DEFAULT_FIT_CHALLENGES.filter((c) => c.category === cat).length;
  assert.ok(count >= 10, `Category ${cat} has only ${count} challenges`);
}
assert.ok(DEFAULT_CHAOS_TASKS.length >= 30, 'Need at least 30 Colour Chaos tasks');
assert.ok(DEFAULT_BAD_IDEAS.length >= 30, 'Need at least 30 Bad Ideas products');
assert.ok(DEFAULT_PITCH_TWISTS.length >= 30, 'Need at least 30 Pitch Plot Twists');
assert.ok(DEFAULT_PICTURE_PERFECT_SETS.length >= 20, 'Need at least 20 Picture Perfect image sets');
const ppSetIds = new Set<string>();
for (const ppSet of DEFAULT_PICTURE_PERFECT_SETS) {
  assert.ok(!ppSetIds.has(ppSet.id), `Duplicate Picture Perfect set ID: ${ppSet.id}`);
  ppSetIds.add(ppSet.id);
  assert.equal(ppSet.options.length, 4, `Set ${ppSet.id} must have exactly 4 images`);
  const optIds = new Set(ppSet.options.map((o) => o.id));
  const optUrls = new Set(ppSet.options.map((o) => o.imageUrl));
  assert.equal(optIds.size, 4, `Set ${ppSet.id} has duplicate image IDs`);
  assert.equal(optUrls.size, 4, `Set ${ppSet.id} has duplicate image URLs`);
}
assert.ok(DEFAULT_LAST_BELL_PACKS.length >= 5, 'Need at least 5 Last Bell escape room packs');

// 6. All Last Bell puzzle packs pass validation + verify dynamic distribution (3, 4, 5, 8, 10 players)
for (const pack of DEFAULT_LAST_BELL_PACKS) {
  const errs = validateEscapeRoomPack(pack);
  assert.deepEqual(errs, [], `Pack ${pack.id} failed validation: ${errs.join(', ')}`);
  for (const ch of pack.lock2.challenges) {
    assert.ok(isChallengeAnswerCorrect(ch, ch.answer.toLowerCase()), `Case-insensitive check failed for ${ch.id}`);
  }
}

const sampleClues = DEFAULT_LAST_BELL_PACKS[0].lock1.clues; // 8 clues
const dist3 = distributeItemsDynamically(sampleClues, ['p1', 'p2', 'p3'], 0);
assert.deepEqual([dist3.p1.length, dist3.p2.length, dist3.p3.length], [3, 3, 2], 'Team of 3 must get [3, 3, 2]');
assert.equal(new Set([...dist3.p1, ...dist3.p2, ...dist3.p3]).size, 8, 'All 8 clues preserved for team of 3');

const dist5 = distributeItemsDynamically(sampleClues, ['p1', 'p2', 'p3', 'p4', 'p5'], 0);
assert.deepEqual(Object.values(dist5).map((a) => a.length), [2, 2, 2, 1, 1], 'Team of 5 must get [2, 2, 2, 1, 1]');

const dist8 = distributeItemsDynamically(sampleClues, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], 0);
assert.ok(Object.values(dist8).every((a) => a.length === 1), 'Team of 8 gets 1 clue each');

const dist10 = distributeItemsDynamically(sampleClues, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10'], 0);
assert.ok(Object.values(dist10).every((a) => a.length === 1), 'Team of 10 all receive supporting clue packets');

// 6b. Minimum 3-member team guard + Last Bell unequal/disconnected/escape ranking tests
const mkPlayers = (teamId: string, count: number, prefix: string, offlineLast = false) =>
  Array.from({ length: count }, (_, i) => ({
    id: `${prefix}_${i}`,
    name: `${prefix} ${i}`,
    teamId,
    connected: offlineLast && i === count - 1 ? false : true,
    ready: true,
    joinedAt: 1,
    lastSeenAt: 1,
  }));

const testRoom: RoomState = {
  id: 'r1',
  code: 'TEST99',
  title: 'Test Room',
  mode: 'live',
  hostUserId: 'h1',
  stage: 'quest_active',
  locked: false,
  revealUpcomingQuests: false,
  teams: [
    { id: 'tA', name: 'Team 1', color: '#D9ED9D', symbol: '▲', order: 0 },
    { id: 'tB', name: 'Team 2', color: '#DCEAF9', symbol: '●', order: 1 },
    { id: 'tC', name: 'Team 3', color: '#FAF0B8', symbol: '★', order: 2 },
  ],
  players: [
    ...mkPlayers('tA', 3, 'a', true), // 3 players (1 disconnected)
    ...mkPlayers('tB', 5, 'b'),       // 5 players
    ...mkPlayers('tC', 8, 'c'),       // 8 players (unequal team sizes!)
  ],
  lineup: [],
  activeQuestInstanceId: 'qi1',
  activeQuestState: null,
  scoringSettings: { maxRankXp: 100, minRankXp: 20 },
  transactions: [],
  completedQuests: [],
  finaleRevealStep: 0,
  customContent: {},
  disabledQuestIds: [],
  createdAt: 1,
  updatedAt: 1,
};

assert.equal(MIN_TEAM_SIZE, 3);
assert.equal(validateTeamsForQuest(testRoom, 3).ok, true);
assert.equal(
  validateTeamsForQuest({ ...testRoom, players: [...mkPlayers('tA', 2, 'a'), ...mkPlayers('tB', 5, 'b'), ...mkPlayers('tC', 4, 'c')] }, 3).ok,
  false,
  'Must block start when any team has < 3 members'
);

const initialLb = lastBellModule.createInitialState(testRoom, {
  instanceId: 'qi1',
  questId: 'the-last-bell',
  order: 0,
  status: 'active',
  rounds: 3,
  config: lastBellModule.defaultConfig,
  scoringWeights: lastBellModule.defaultScoringWeights,
}) as unknown as LastBellState;

// Verify 3-member team receives ALL 8 clues
const tAClues = new Set(Object.values(initialLb.teamProgress.tA.lock1ClueAssignments).flat());
assert.equal(tAClues.size, 8, 'Team of 3 must receive every single clue');

// Reassign disconnected player's clues onto active players
const reassigned = reassignDisconnectedClues(initialLb, testRoom, 'tA');
assert.equal(reassigned.teamProgress.tA.lock1ClueAssignments.a_2, undefined, 'Offline player should not hold unique clues');
const activeCluesAfter = new Set(Object.values(reassigned.teamProgress.tA.lock1ClueAssignments).flat());
assert.equal(activeCluesAfter.size, 8, 'Active teammates must still hold all 8 clues');

// Manual unlock increments locks with audit history and escapes at Lock 3
let progState = manuallyUnlockTeamLock(reassigned, testRoom, 'tA');
progState = manuallyUnlockTeamLock(progState, testRoom, 'tA');
progState = manuallyUnlockTeamLock(progState, testRoom, 'tA');
assert.equal(progState.teamProgress.tA.escaped, true);
assert.equal(progState.teamProgress.tA.auditLog.length, 4);

// Ranking: Escaped team beats unfinished teams; unfinished rank by locks then mini-challenges
progState.teamProgress.tB.completedLocks = 1;
progState.teamProgress.tB.lock2SolvedChallengeIds = ['p1-logic', 'p1-visual'];
progState.teamProgress.tC.completedLocks = 1;
progState.teamProgress.tC.lock2SolvedChallengeIds = ['p1-logic'];
const lbRank = computeLastBellResults(progState, testRoom);
assert.equal(lbRank[0].teamId, 'tA');
assert.equal(lbRank[1].teamId, 'tB');
assert.equal(lbRank[2].teamId, 'tC');

// 7. Central Quest Registry & modular extensibility
registerAllQuests();
assert.equal(getAllQuests().length, 5);
assert.ok(getAllQuests().some((q) => q.id === 'picture-perfect'), 'Picture Perfect must be registered');
assert.ok(!getAllQuests().some((q) => q.id === 'lost-in-transmission'), 'Lost in Transmission must be replaced');
assert.ok(getAllQuests().some((q) => q.id === 'the-last-bell'), 'The Last Bell must be registered');
assert.ok(!getAllQuests().some((q) => q.id === 'the-plot-twist'), 'The Plot Twist must be replaced');
assert.ok(getQuestsByCategory('Communication').length >= 3);
assert.ok(getQuestsByCategory('Leadership').length >= 2);
registerQuest({
  ...getAllQuests()[0],
  id: 'custom-demo-quest',
  name: 'Custom Plug-in Quest',
});
assert.equal(getAllQuests().length, 6);

// 8. Negative Bad Ideas twists sanity check
for (const tw of DEFAULT_PITCH_TWISTS) {
  const lower = tw.text.toLowerCase();
  assert.ok(!lower.includes('too cool'), `Twist must not say "too cool": ${tw.text}`);
  assert.ok(!lower.includes('limited edition'), `Twist must not assign limited-edition task: ${tw.text}`);
  assert.ok(!lower.includes('double the price'), `Twist must not assign pricing task: ${tw.text}`);
}

// 9. Explicit XP override honors 0 XP
const explicitScored = assignStandardisedXp(
  [
    { teamId: 'fast', rank: 1, rawScore: 10000, rawLabel: 'Done', explicitXp: 100 },
    { teamId: 'slow', rank: 2, rawScore: 10000, rawLabel: 'Done', explicitXp: 0 },
    { teamId: 'dnf', rank: 3, rawScore: 10, rawLabel: 'Incomplete', explicitXp: 0 },
  ],
  3
);
assert.equal(explicitScored[0].awardedXp, 100);
assert.equal(explicitScored[1].awardedXp, 0);
assert.equal(explicitScored[2].awardedXp, 0);

// 10. Colour Chaos unique target grids + x-1 colours + speed scoring (slowest & incomplete = 0 XP)
const seenSigs = new Set<string>();
const g1 = generateUniqueTeamTargetGrid(2, seenSigs);
seenSigs.add(gridSignature(g1));
const g2 = generateUniqueTeamTargetGrid(2, seenSigs);
assert.notEqual(gridSignature(g1), gridSignature(g2), 'Teams must receive unique target grids');
assert.ok(Object.values(g1).includes(0) && Object.values(g1).includes(1), 'Grid must use both builder colours');

const chaosInit = colourChaosModule.createInitialState(testRoom, {
  instanceId: 'cc1',
  questId: 'colour-chaos',
  order: 0,
  status: 'active',
  rounds: 1,
  config: colourChaosModule.defaultConfig,
  scoringWeights: colourChaosModule.defaultScoringWeights,
}) as {
  startedAt: number;
  teamProgress: Record<string, { captainId: string | null; builderIds: string[]; targetGrid: Record<string, number>; grid: Record<string, number>; finishedAt: number | null }>;
};
assert.equal(chaosInit.teamProgress.tA.builderIds.length, 2, 'Team of 3 has 1 captain + 2 builders');
assert.equal(new Set(Object.values(chaosInit.teamProgress.tA.targetGrid)).size, 2, 'Team of 3 uses x-1 = 2 colours');
assert.equal(chaosInit.teamProgress.tB.builderIds.length, 4, 'Team of 5 has 1 captain + 4 builders');
assert.equal(new Set(Object.values(chaosInit.teamProgress.tB.targetGrid)).size, 4, 'Team of 5 uses x-1 = 4 colours');
assert.equal(chaosInit.teamProgress.tC.builderIds.length, 7, 'Team of 8 has 1 captain + 7 builders');
assert.equal(new Set(Object.values(chaosInit.teamProgress.tC.targetGrid)).size, 7, 'Team of 8 uses x-1 = 7 colours');
// Simulate tA finishing fastest, tB finishing slowest, tC incomplete
chaosInit.teamProgress.tA.finishedAt = chaosInit.startedAt + 10000;
chaosInit.teamProgress.tB.finishedAt = chaosInit.startedAt + 40000;
chaosInit.teamProgress.tC.finishedAt = null;
const chaosRes = computeChaosResults(chaosInit as never, testRoom);
assert.equal(chaosRes.find((r) => r.teamId === 'tA')?.explicitXp, 100, 'Fastest gets max XP');
assert.equal(chaosRes.find((r) => r.teamId === 'tB')?.explicitXp, 0, 'Slowest finisher gets 0 XP');
assert.equal(chaosRes.find((r) => r.teamId === 'tC')?.explicitXp, 0, 'Incomplete team gets 0 XP');

// 11. Last Bell Lock 2 exact task count per team size + custom word folder weaving
assert.equal(initialLb.teamProgress.tA.lock2Challenges?.length, 3, 'Team of 3 gets EXACTLY 3 Lock 2 tasks');
assert.equal(initialLb.teamProgress.tA.lock2Code?.length, 3, 'Team of 3 Lock 2 code length matches 3');
assert.equal(initialLb.teamProgress.tB.lock2Challenges?.length, 5, 'Team of 5 gets EXACTLY 5 Lock 2 tasks');
assert.equal(initialLb.teamProgress.tC.lock2Challenges?.length, 8, 'Team of 8 gets EXACTLY 8 Lock 2 tasks');
const customLock2 = buildTeamLock2Challenges(DEFAULT_LAST_BELL_PACKS[0], 5, ['HOLOGRAM', 'CAMPUS'], 1);
assert.equal(customLock2.challenges.length, 5);
assert.equal(customLock2.code, customLock2.challenges.map((c) => c.rewardDigit).join(''));
assert.ok(customLock2.challenges.some((c) => c.answer === 'HOLOGRAM' || c.answer === 'CAMPUS'));

// 12. Word Folder helpers
assert.deepEqual(parseWordList('Apple, banana\nApple;  cherry\n'), ['Apple', 'banana', 'cherry']);
const scr = scrambleWord('PLANET', 2);
assert.notEqual(scr.replace(/[^A-Z]/g, ''), 'PLANET');

console.log('ALL SIDEQUEST ENGINE & CONTENT TESTS PASSED ✓');
