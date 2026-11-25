import { describe, expect, it, vi } from 'vitest';
import { fetchLeaderboard, submitScore } from '../../src/net/apiClient';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const stub = (res: Response | Error) =>
  vi.fn<typeof fetch>().mockImplementation(async () => {
    if (res instanceof Error) throw res;
    return res;
  });

describe('apiClient', () => {
  it('returns data on 200 JSON', async () => {
    const data = { top: [], me: null };
    expect(await fetchLeaderboard(stub(jsonResponse(data)))).toEqual({ ok: true, data });
  });

  it('maps 401 to UNAUTHENTICATED', async () => {
    expect(await fetchLeaderboard(stub(jsonResponse({ error: 'UNAUTHENTICATED' }, 401)))).toEqual({
      ok: false,
      reason: 'UNAUTHENTICATED',
    });
  });

  it.each([400, 500])('maps %i to SERVER', async (status) => {
    expect(await fetchLeaderboard(stub(jsonResponse({ error: 'X' }, status)))).toEqual({ ok: false, reason: 'SERVER' });
  });

  it('treats status 0 (opaque redirect to login under redirect: manual) as UNAUTHENTICATED', async () => {
    expect(await fetchLeaderboard(stub(Response.error()))).toEqual({ ok: false, reason: 'UNAUTHENTICATED' });
  });

  it('treats a 200 HTML login page as UNAUTHENTICATED', async () => {
    const html = new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    expect(await fetchLeaderboard(stub(html))).toEqual({ ok: false, reason: 'UNAUTHENTICATED' });
  });

  it('maps a thrown fetch to NETWORK', async () => {
    expect(await fetchLeaderboard(stub(new TypeError('Failed to fetch')))).toEqual({ ok: false, reason: 'NETWORK' });
  });

  it('posts only kills and survivalMs with manual redirects', async () => {
    const fetchFn = stub(jsonResponse({ score: 15, best: { score: 15, kills: 3, survivalMs: 1200 }, isNewBest: true, rank: 1 }));
    await submitScore({ kills: 3, survivalMs: 1200, name: 'hacker' } as never, fetchFn);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('/api/scores');
    expect(init?.method).toBe('POST');
    expect(init?.redirect).toBe('manual');
    expect(init?.credentials).toBe('same-origin');
    expect(init?.body).toBe('{"kills":3,"survivalMs":1200}');
  });
});
