// Shared API contract between the Functions API and the browser client (`@shared/types`).
// Keep pure TypeScript: no Node APIs, no @azure/* imports.

export interface BestScoreRecord {
  /** Entra object id (Table RowKey) */
  oid: string;
  /** display name, max 50 chars */
  name: string;
  score: number;
  kills: number;
  survivalMs: number;
  /** ISO-8601 UTC timestamp of when this best score was achieved */
  achievedAt: string;
}

export interface LeaderboardEntry {
  /** 1-based */
  rank: number;
  name: string;
  score: number;
  kills: number;
  survivalMs: number;
}

export type MyRank = LeaderboardEntry;

export interface LeaderboardResponse {
  /** at most LEADERBOARD_SIZE entries */
  top: LeaderboardEntry[];
  /** null when the requester has no record yet */
  me: MyRank | null;
}

export interface SubmitScoreResponse {
  /** score of this run, computed by the server */
  score: number;
  best: { score: number; kills: number; survivalMs: number };
  isNewBest: boolean;
  /** requester's rank after submission, 1-based */
  rank: number;
}

export type ApiErrorCode = 'UNAUTHENTICATED' | 'INVALID_JSON' | 'INVALID_RESULT' | 'INTERNAL';

export interface ApiErrorBody {
  error: ApiErrorCode;
}
