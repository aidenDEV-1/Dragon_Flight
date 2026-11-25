import type { HttpHandler, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { parseClientPrincipal } from '../auth/principal';
import { buildLeaderboard } from '../domain/leaderboard';
import type { BestScoreRepository } from '../storage/bestScoreRepository';
import { CLIENT_PRINCIPAL_HEADER, errorResponse, json } from './http';

export function createLeaderboardHandler(getRepo: () => BestScoreRepository): HttpHandler {
  return async (request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    const user = parseClientPrincipal(request.headers.get(CLIENT_PRINCIPAL_HEADER));
    if (!user) return errorResponse(401, 'UNAUTHENTICATED');

    try {
      const records = await getRepo().listAll();
      return json(200, buildLeaderboard(records, user.oid));
    } catch (err) {
      context.error('leaderboard failed', err);
      return errorResponse(500, 'INTERNAL');
    }
  };
}
