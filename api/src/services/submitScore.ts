import type { AuthenticatedUser } from '../auth/principal';
import { buildLeaderboard, isBetterScore } from '../domain/leaderboard';
import { calculateScore, GameResult } from '../domain/scoring';
import type { BestScoreRecord, SubmitScoreResponse } from '../domain/types';
import { BestScoreRepository, ConcurrencyConflictError } from '../storage/bestScoreRepository';

export const MAX_SUBMIT_ATTEMPTS = 3;

interface SaveOutcome {
  best: BestScoreRecord;
  isNewBest: boolean;
}

async function saveIfBetter(
  repo: BestScoreRepository,
  user: AuthenticatedUser,
  candidate: BestScoreRecord,
): Promise<SaveOutcome> {
  const existing = await repo.get(user.oid);

  if (!existing) {
    await repo.create(candidate);
    return { best: candidate, isNewBest: true };
  }

  if (isBetterScore(existing.record, candidate.score)) {
    await repo.replace(candidate, existing.etag);
    return { best: candidate, isNewBest: true };
  }

  if (existing.record.name !== user.name) {
    // keep score and achievedAt, only refresh the display name
    const renamed = { ...existing.record, name: user.name };
    await repo.replace(renamed, existing.etag);
    return { best: renamed, isNewBest: false };
  }

  return { best: existing.record, isNewBest: false };
}

/** `result` must already have passed isValidGameResult. */
export async function submitScore(
  repo: BestScoreRepository,
  user: AuthenticatedUser,
  result: GameResult,
  now: Date = new Date(),
): Promise<SubmitScoreResponse> {
  const score = calculateScore(result.kills, result.survivalMs, result.bossScore ?? 0);
  const candidate: BestScoreRecord = {
    oid: user.oid,
    name: user.name,
    score,
    kills: result.kills,
    survivalMs: result.survivalMs,
    achievedAt: now.toISOString(),
  };

  let outcome: SaveOutcome | undefined;
  for (let attempt = 1; attempt <= MAX_SUBMIT_ATTEMPTS && !outcome; attempt += 1) {
    try {
      outcome = await saveIfBetter(repo, user, candidate);
    } catch (err) {
      if (!(err instanceof ConcurrencyConflictError)) throw err;
      // another request modified the row: re-read and retry
    }
  }
  if (!outcome) throw new ConcurrencyConflictError('Exceeded submit retries');

  const records = await repo.listAll();
  const board = buildLeaderboard(records, user.oid);
  const rank = board.me?.rank ?? records.length + 1;

  return {
    score,
    best: { score: outcome.best.score, kills: outcome.best.kills, survivalMs: outcome.best.survivalMs },
    isNewBest: outcome.isNewBest,
    rank,
  };
}
