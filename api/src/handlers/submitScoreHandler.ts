import type { HttpHandler, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { parseClientPrincipal } from '../auth/principal';
import { isValidGameResult } from '../domain/scoring';
import { submitScore } from '../services/submitScore';
import type { BestScoreRepository } from '../storage/bestScoreRepository';
import { CLIENT_PRINCIPAL_HEADER, errorResponse, json } from './http';

export function createSubmitScoreHandler(
  getRepo: () => BestScoreRepository,
  now: () => Date = () => new Date(),
): HttpHandler {
  return async (request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    const user = parseClientPrincipal(request.headers.get(CLIENT_PRINCIPAL_HEADER));
    if (!user) return errorResponse(401, 'UNAUTHENTICATED');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON');
    }

    if (!isValidGameResult(body)) return errorResponse(400, 'INVALID_RESULT');

    try {
      // Only the game numbers are forwarded; any name/id in the body is ignored.
      const result = await submitScore(
        getRepo(), user,
        { kills: body.kills, survivalMs: body.survivalMs, ...(body.bossScore !== undefined ? { bossScore: body.bossScore } : {}) },
        now(),
      );
      context.log(`score submitted oid=${user.oid} score=${result.score}`);
      return json(200, result);
    } catch (err) {
      context.error('submitScore failed', err);
      return errorResponse(500, 'INTERNAL');
    }
  };
}
