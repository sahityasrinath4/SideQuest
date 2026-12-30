import type { QuestResultRow, ScoringSettings, Team, XpTransaction } from './types';

export const DEFAULT_SCORING_SETTINGS: ScoringSettings = {
  maxRankXp: 100,
  minRankXp: 20,
};

/**
 * Computes standardised rank XP for any number of teams.
 * For 5 teams with default (100..20): [100, 80, 60, 40, 20].
 * For other team counts, linearly scales between maxRankXp and minRankXp.
 */
export function getRankXpTable(teamCount: number, settings: ScoringSettings = DEFAULT_SCORING_SETTINGS): number[] {
  if (teamCount <= 0) return [];
  if (settings.customRankXp && settings.customRankXp.length >= teamCount) {
    return settings.customRankXp.slice(0, teamCount);
  }
  if (teamCount === 1) return [settings.maxRankXp];
  const step = (settings.maxRankXp - settings.minRankXp) / (teamCount - 1);
  return Array.from({ length: teamCount }, (_, i) => Math.round(settings.maxRankXp - i * step));
}

/**
 * Converts ranked raw results into awarded XP, averaging positions for ties.
 * Input rows must have `rank` (1-based competition ranking, e.g. 1, 1, 3, 4, 5).
 */
export function assignStandardisedXp(
  rawResults: Omit<QuestResultRow, 'awardedXp'>[],
  totalTeams: number,
  settings: ScoringSettings = DEFAULT_SCORING_SETTINGS
): QuestResultRow[] {
  const sorted = [...rawResults].sort((a, b) => a.rank - b.rank);
  const xpTable = getRankXpTable(Math.max(totalTeams, sorted.length), settings);

  // Group by rank to handle ties with average XP of occupied positions
  const results: QuestResultRow[] = [];
  let cursor = 0;
  while (cursor < sorted.length) {
    const currentRank = sorted[cursor].rank;
    const tied: Omit<QuestResultRow, 'awardedXp'>[] = [];
    while (cursor < sorted.length && sorted[cursor].rank === currentRank) {
      tied.push(sorted[cursor]);
      cursor++;
    }
    const startIdx = cursor - tied.length;
    let sumXp = 0;
    for (let i = startIdx; i < cursor; i++) {
      sumXp += xpTable[i] ?? settings.minRankXp;
    }
    const avgXp = Math.round((sumXp / tied.length) * 10) / 10;
    for (const row of tied) {
      results.push({ ...row, awardedXp: typeof row.explicitXp === 'number' ? row.explicitXp : avgXp });
    }
  }
  return results;
}

/**
 * Ranks teams by descending score, then ascending tieBreakerMs (faster wins).
 */
export function computeCompetitionRanks<
  T extends { teamId: string; rawScore: number; rawLabel: string; tieBreakerMs?: number | null; breakdown?: Record<string, string | number> }
>(entries: T[]): Array<T & { rank: number }> {
  const sorted = [...entries].sort((a, b) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    const at = a.tieBreakerMs ?? Number.MAX_SAFE_INTEGER;
    const bt = b.tieBreakerMs ?? Number.MAX_SAFE_INTEGER;
    return at - bt;
  });

  const ranked: Array<T & { rank: number }> = [];
  for (let i = 0; i < sorted.length; i++) {
    const prev = ranked[i - 1];
    const curr = sorted[i];
    const sameAsPrev =
      prev &&
      prev.rawScore === curr.rawScore &&
      (prev.tieBreakerMs ?? null) === (curr.tieBreakerMs ?? null);
    ranked.push({ ...curr, rank: sameAsPrev ? prev.rank : i + 1 });
  }
  return ranked;
}

export interface LeaderboardRow {
  team: Team;
  totalXp: number;
  rank: number;
  txCount: number;
  tiedWithCount: number;
}

export function computeLeaderboard(teams: Team[], transactions: XpTransaction[]): LeaderboardRow[] {
  const totals = new Map<string, { xp: number; count: number }>();
  for (const t of teams) totals.set(t.id, { xp: 0, count: 0 });

  for (const tx of transactions) {
    if (tx.reversed) continue;
    const entry = totals.get(tx.teamId);
    if (entry) {
      entry.xp = Math.round((entry.xp + tx.amount) * 10) / 10;
      entry.count += 1;
    }
  }

  const sorted = [...teams]
    .map((team) => ({
      team,
      totalXp: totals.get(team.id)?.xp ?? 0,
      txCount: totals.get(team.id)?.count ?? 0,
    }))
    .sort((a, b) => b.totalXp - a.totalXp || a.team.order - b.team.order);

  const rows: LeaderboardRow[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const prev = rows[i - 1];
    const rank = prev && prev.totalXp === sorted[i].totalXp ? prev.rank : i + 1;
    rows.push({ ...sorted[i], rank, tiedWithCount: 1 });
  }

  // Fill tie counts
  const rankFreq = new Map<number, number>();
  for (const r of rows) rankFreq.set(r.rank, (rankFreq.get(r.rank) ?? 0) + 1);
  return rows.map((r) => ({ ...r, tiedWithCount: rankFreq.get(r.rank) ?? 1 }));
}

export function exportResultsToCsv(teams: Team[], transactions: XpTransaction[], roomCode: string): string {
  const board = computeLeaderboard(teams, transactions);
  const lines = [
    'Rank,Team,Total XP,Transactions',
    ...board.map((r) => `${r.rank},"${r.team.name.replace(/"/g, '""')}",${r.totalXp},${r.txCount}`),
    '',
    'Timestamp,Team,Type,Quest,Amount,Reason,Reversed',
    ...transactions.map((tx) => {
      const tName = teams.find((t) => t.id === tx.teamId)?.name ?? tx.teamId;
      return `${new Date(tx.createdAt).toISOString()},"${tName.replace(/"/g, '""')}",${tx.type},${tx.questId ?? ''},${tx.amount},"${tx.reason.replace(/"/g, '""')}",${tx.reversed ? 'yes' : 'no'}`;
    }),
  ];
  return `# SIDEQUEST Room ${roomCode} Results\n` + lines.join('\n');
}
