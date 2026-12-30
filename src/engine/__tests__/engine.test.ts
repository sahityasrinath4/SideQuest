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
import { DEFAULT_SCENARIOS, validateScenario } from '../../data/plotTwistContent';
import { DEFAULT_FIT_CHALLENGES, FIT_CATEGORIES } from '../../data/fitContent';
import { DEFAULT_CHAOS_TASKS } from '../../data/chaosContent';
import { DEFAULT_BAD_IDEAS, DEFAULT_PITCH_TWISTS } from '../../data/badIdeasContent';
import { DEFAULT_TRANSMISSION_PROMPTS } from '../../data/transmissionContent';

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
assert.ok(DEFAULT_TRANSMISSION_PROMPTS.length >= 30, 'Need at least 30 Transmission prompts');
assert.ok(DEFAULT_SCENARIOS.length >= 3, 'Need at least 3 Plot Twist scenarios');

// 6. All scenarios pass validation
for (const scn of DEFAULT_SCENARIOS) {
  const errs = validateScenario(scn);
  assert.deepEqual(errs, [], `Scenario ${scn.id} failed validation: ${errs.join(', ')}`);
}

// 7. Central Quest Registry & modular extensibility
registerAllQuests();
assert.equal(getAllQuests().length, 5);
assert.ok(getQuestsByCategory('Communication').length >= 3);
assert.ok(getQuestsByCategory('Leadership').length >= 2);
registerQuest({
  ...getAllQuests()[0],
  id: 'custom-demo-quest',
  name: 'Custom Plug-in Quest',
});
assert.equal(getAllQuests().length, 6);

console.log('ALL SIDEQUEST ENGINE & CONTENT TESTS PASSED ✓');
