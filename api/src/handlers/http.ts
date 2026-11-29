import type { HttpResponseInit } from '@azure/functions';
import type { ApiErrorCode } from '../domain/types';

export const CLIENT_PRINCIPAL_HEADER = 'x-ms-client-principal';

/** Leaderboard/personal data is per-user: never let proxies or browsers cache it. */
export function json(status: number, body: unknown): HttpResponseInit {
  return { status, jsonBody: body, headers: { 'Cache-Control': 'no-store' } };
}

export function errorResponse(status: 400 | 401 | 500, code: ApiErrorCode): HttpResponseInit {
  return json(status, { error: code });
}
