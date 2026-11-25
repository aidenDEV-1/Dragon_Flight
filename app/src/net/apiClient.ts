import type { GameResult } from '@shared/scoring';
import type { LeaderboardResponse, SubmitScoreResponse } from '@shared/types';

export type ApiFailureReason = 'UNAUTHENTICATED' | 'NETWORK' | 'SERVER';
export type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: ApiFailureReason };

export const LOGIN_URL = '/.auth/login/aad?post_login_redirect_uri=/';

// Wrap instead of passing `fetch` itself: calling a detached fetch throws "Illegal invocation" in some browsers.
const defaultFetch: typeof fetch = (...args) => fetch(...args);

/**
 * With staticwebapp.config.json, an expired session is answered with a 302 to the login page.
 * `redirect: 'manual'` turns that into an `opaqueredirect` response (status 0), so status 0 means "log in again".
 * Real network failures make fetch throw instead (→ NETWORK).
 */
export function classifyResponse(res: Response): ApiFailureReason | null {
  if (res.type === 'opaqueredirect' || res.status === 0 || res.status === 401 || res.status === 302) {
    return 'UNAUTHENTICATED';
  }
  return res.ok ? null : 'SERVER';
}

async function request<T>(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      credentials: 'same-origin',
      redirect: 'manual',
      ...init,
      headers: { Accept: 'application/json', ...(init.headers as Record<string, string> | undefined) },
    });
  } catch {
    return { ok: false, reason: 'NETWORK' };
  }

  const failure = classifyResponse(res);
  if (failure) return { ok: false, reason: failure };

  // A login HTML page served with 200 (e.g. by the local emulator) also means the session is gone.
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
    return { ok: false, reason: 'UNAUTHENTICATED' };
  }
  try {
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, reason: 'UNAUTHENTICATED' };
  }
}

export function fetchLeaderboard(fetchFn: typeof fetch = defaultFetch): Promise<ApiResult<LeaderboardResponse>> {
  return request<LeaderboardResponse>(fetchFn, '/api/leaderboard', { method: 'GET' });
}

export function submitScore(
  result: GameResult,
  fetchFn: typeof fetch = defaultFetch,
): Promise<ApiResult<SubmitScoreResponse>> {
  // Only kills/survivalMs: identity comes from the SWA session on the server side.
  return request<SubmitScoreResponse>(fetchFn, '/api/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kills: result.kills, survivalMs: result.survivalMs }),
  });
}

export function redirectToLogin(): void {
  window.location.assign(LOGIN_URL);
}
