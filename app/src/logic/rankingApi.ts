// Talks to the ranking API (Azure Static Web Apps managed functions). Pure: must not import phaser.
// Any failure (no API in local Vite = index.html, 401, 5xx, network, timeout) comes back as null.
import type { GameResult } from '@shared/scoring';
import type { LeaderboardEntry, LeaderboardResponse, SubmitScoreResponse } from '@shared/types';

export const RANKING_API = { leaderboard: '/api/leaderboard', scores: '/api/scores' } as const;
export const RANKING_TIMEOUT_MS = 8000;
/** rows on the hall of fame rank sheet */
export const RANKING_ROWS = 7;

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
const browserFetch: FetchLike = (url, init) => fetch(url, init);

async function requestJson(f: FetchLike, url: string, init: RequestInit = {}): Promise<unknown | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RANKING_TIMEOUT_MS);
  try {
    const res = await f(url, {
      ...init,
      signal: ctl.signal,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (!res.ok) return null;
    if (!(res.headers.get('content-type') ?? '').includes('application/json')) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function isLeaderboardEntry(v: unknown): v is LeaderboardEntry {
  const e = v as Partial<LeaderboardEntry> | null;
  return !!e && isNum(e.rank) && typeof e.name === 'string' && isNum(e.score) && isNum(e.kills) && isNum(e.survivalMs);
}

export function isLeaderboardResponse(v: unknown): v is LeaderboardResponse {
  const b = v as Partial<LeaderboardResponse> | null;
  return !!b && Array.isArray(b.top) && b.top.every(isLeaderboardEntry) && (b.me === null || isLeaderboardEntry(b.me));
}

/** company top list + my rank; null when the API is not there or failed */
export async function fetchLeaderboard(f: FetchLike = browserFetch): Promise<LeaderboardResponse | null> {
  const v = await requestJson(f, RANKING_API.leaderboard);
  return isLeaderboardResponse(v) ? v : null;
}

/** sends one finished run; the server recomputes the score. null on any failure */
export async function submitRun(result: GameResult, f: FetchLike = browserFetch): Promise<SubmitScoreResponse | null> {
  const body = JSON.stringify({ kills: result.kills, survivalMs: result.survivalMs, bossScore: result.bossScore ?? 0 });
  const v = (await requestJson(f, RANKING_API.scores, { method: 'POST', body })) as Partial<SubmitScoreResponse> | null;
  return v && isNum(v.score) && isNum(v.rank) && typeof v.isNewBest === 'boolean' ? (v as SubmitScoreResponse) : null;
}

/** at most `max` code points, with an ellipsis when cut (Korean / emoji safe) */
export function shortName(name: string, max = 8): string {
  const cps = Array.from(name);
  return cps.length <= max ? name : `${cps.slice(0, max - 1).join('')}…`;
}
