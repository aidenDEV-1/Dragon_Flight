import { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { describe, expect, it } from 'vitest';
import { createLeaderboardHandler } from '../../src/handlers/leaderboardHandler';
import { createSubmitScoreHandler } from '../../src/handlers/submitScoreHandler';
import { InMemoryBestScoreRepository } from '../../src/storage/bestScoreRepository';

const principal = (oid: string, name: string): string =>
  Buffer.from(
    JSON.stringify({
      identityProvider: 'aad',
      userId: 'swa-' + oid,
      userDetails: name + '@contoso.com',
      userRoles: ['anonymous', 'authenticated'],
      claims: [
        { typ: 'oid', val: oid },
        { typ: 'name', val: name },
      ],
    }),
  ).toString('base64');

const post = (body: string, headers: Record<string, string> = {}): HttpRequest =>
  new HttpRequest({ url: 'http://localhost/api/scores', method: 'POST', headers, body: { string: body } });

const get = (headers: Record<string, string> = {}): HttpRequest =>
  new HttpRequest({ url: 'http://localhost/api/leaderboard', method: 'GET', headers });

const ctx = (): InvocationContext => new InvocationContext({ functionName: 'test', invocationId: 'test' });

function setup() {
  const repo = new InMemoryBestScoreRepository();
  const submit = createSubmitScoreHandler(() => repo, () => new Date('2026-01-01T00:00:00.000Z'));
  const leaderboard = createLeaderboardHandler(() => repo);
  return { repo, submit, leaderboard };
}

function expectNoStore(res: HttpResponseInit): void {
  expect((res.headers as Record<string, string>)['Cache-Control']).toBe('no-store');
}

describe('submitScore handler', () => {
  it('returns 401 without principal header', async () => {
    const { submit, leaderboard } = setup();
    const r1 = await submit(post('{"kills":1,"survivalMs":0}'), ctx());
    const r2 = await leaderboard(get(), ctx());
    expect(r1.status).toBe(401);
    expect(r1.jsonBody).toEqual({ error: 'UNAUTHENTICATED' });
    expect(r2.status).toBe(401);
    expectNoStore(r1);
  });

  it('returns 400 INVALID_JSON for malformed body', async () => {
    const { submit } = setup();
    const res = await submit(post('not json', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(400);
    expect(res.jsonBody).toEqual({ error: 'INVALID_JSON' });
  });

  it('returns 400 INVALID_RESULT for invalid values', async () => {
    const { submit } = setup();
    const res = await submit(post('{"kills":-1,"survivalMs":0}', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(400);
    expect(res.jsonBody).toEqual({ error: 'INVALID_RESULT' });
  });

  it('stores a valid result and returns the computed score', async () => {
    const { submit } = setup();
    const res = await submit(post('{"kills":3,"survivalMs":12500}', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(200);
    expect(res.jsonBody).toMatchObject({ score: 123, isNewBest: true, rank: 1 });
    expectNoStore(res);
  });

  it('counts the boss score sent by the game', async () => {
    const { submit } = setup();
    const res = await submit(post('{"kills":3,"survivalMs":12500,"bossScore":5000}', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(200);
    expect((res.jsonBody as { score: number }).score).toBe(3 + 12 * 10 + 5000);
  });

  it('ignores a name sent in the body', async () => {
    const { submit, repo } = setup();
    await submit(post('{"kills":1,"survivalMs":0,"name":"해커"}', { 'x-ms-client-principal': principal('a', '진짜') }), ctx());
    expect((await repo.get('a'))!.record.name).toBe('진짜');
  });

  it('returns 500 without leaking details when the repository fails', async () => {
    const submit = createSubmitScoreHandler(() => {
      throw new Error('STORAGE_CONNECTION_STRING is not set');
    });
    const res = await submit(post('{"kills":1,"survivalMs":0}', { 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(500);
    expect(res.jsonBody).toEqual({ error: 'INTERNAL' });
  });
});

describe('leaderboard handler', () => {
  it('returns sorted top entries and my rank without oids', async () => {
    const { submit, leaderboard } = setup();
    await submit(post('{"kills":0,"survivalMs":5000}', { 'x-ms-client-principal': principal('oid-low', 'Low') }), ctx());
    await submit(post('{"kills":0,"survivalMs":9000}', { 'x-ms-client-principal': principal('oid-high', 'High') }), ctx());

    const res = await leaderboard(get({ 'x-ms-client-principal': principal('oid-low', 'Low') }), ctx());
    expect(res.status).toBe(200);
    expect(res.jsonBody).toEqual({
      top: [
        { rank: 1, name: 'High', score: 90, kills: 0, survivalMs: 9000 },
        { rank: 2, name: 'Low', score: 50, kills: 0, survivalMs: 5000 },
      ],
      me: { rank: 2, name: 'Low', score: 50, kills: 0, survivalMs: 5000 },
    });
    expect(JSON.stringify(res.jsonBody)).not.toContain('oid-');
    expectNoStore(res);
  });

  it('returns 500 when listing fails', async () => {
    const leaderboard = createLeaderboardHandler(() => ({
      get: async () => undefined,
      create: async () => undefined,
      replace: async () => undefined,
      listAll: async () => {
        throw new Error('down');
      },
    }));
    const res = await leaderboard(get({ 'x-ms-client-principal': principal('a', 'A') }), ctx());
    expect(res.status).toBe(500);
    expect(res.jsonBody).toEqual({ error: 'INTERNAL' });
  });
});
