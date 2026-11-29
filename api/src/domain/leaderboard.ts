// Pure ranking rules shared with the browser client. No Node / @azure imports.
import type { BestScoreRecord, LeaderboardEntry, LeaderboardResponse } from './types';

export const LEADERBOARD_SIZE = 10;

/** score desc → earlier achievedAt first → oid asc (deterministic) */
export function compareRecords(a: BestScoreRecord, b: BestScoreRecord): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.achievedAt !== b.achievedAt) return a.achievedAt < b.achievedAt ? -1 : 1;
  return a.oid.localeCompare(b.oid);
}

function toEntry(record: BestScoreRecord, rank: number): LeaderboardEntry {
  return {
    rank,
    name: record.name,
    score: record.score,
    kills: record.kills,
    survivalMs: record.survivalMs,
  };
}

export function buildLeaderboard(
  records: readonly BestScoreRecord[],
  myOid: string,
  limit: number = LEADERBOARD_SIZE,
): LeaderboardResponse {
  const sorted = [...records].sort(compareRecords);
  const top = sorted.slice(0, limit).map((record, index) => toEntry(record, index + 1));
  const myIndex = sorted.findIndex((record) => record.oid === myOid);
  const me = myIndex >= 0 ? toEntry(sorted[myIndex], myIndex + 1) : null;
  return { top, me };
}

/** Equal scores are NOT better, so the earlier achievement is kept. */
export function isBetterScore(existing: BestScoreRecord | undefined, newScore: number): boolean {
  return existing === undefined || newScore > existing.score;
}
