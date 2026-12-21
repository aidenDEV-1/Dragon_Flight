import { describe, expect, it } from 'vitest';
import { type FetchLike, fetchLeaderboard, RANKING_API, shortName, submitRun } from '../../src/logic/rankingApi';

const reply = (status: number, body: unknown, type = 'application/json'): FetchLike =>
  async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });

const entry = (rank: number, name: string, score: number) => ({ rank, name, score, kills: 3, survivalMs: 12500 });
const board = { top: [entry(1, '김용용', 182340), entry(2, '테스트', 5123)], me: entry(2, '테스트', 5123) };

describe('fetchLeaderboard', () => {
  it('returns the parsed board', async () => {
    expect(await fetchLeaderboard(reply(200, board))).toEqual(board);
    expect(await fetchLeaderboard(reply(200, { top: [], me: null }))).toEqual({ top: [], me: null });
  });
  it('local Vite answers index.html: null', async () => {
    expect(await fetchLeaderboard(reply(200, '<!doctype html>', 'text/html'))).toBeNull();
  });
  it('401 / 500: null', async () => {
    expect(await fetchLeaderboard(reply(401, { error: 'UNAUTHENTICATED' }))).toBeNull();
    expect(await fetchLeaderboard(reply(500, { error: 'INTERNAL' }))).toBeNull();
  });
  it('network error: null', async () => {
    expect(await fetchLeaderboard(async () => { throw new TypeError('offline'); })).toBeNull();
  });
  it('wrong shape: null', async () => {
    expect(await fetchLeaderboard(reply(200, { top: [{ rank: 1 }], me: null }))).toBeNull();
    expect(await fetchLeaderboard(reply(200, { top: [] }))).toBeNull();
  });
});

describe('submitRun', () => {
  it('posts the run as JSON and returns the rank', async () => {
    let seen: { url: string; init?: RequestInit } | null = null;
    const f: FetchLike = async (url, init) => {
      seen = { url, init };
      return reply(200, { score: 5123, best: { score: 5123, kills: 3, survivalMs: 12500 }, isNewBest: true, rank: 2 })(url, init);
    };
    const res = await submitRun({ kills: 3, survivalMs: 12500, bossScore: 5000 }, f);
    expect(res?.rank).toBe(2);
    expect(seen!.url).toBe(RANKING_API.scores);
    expect(seen!.init?.method).toBe('POST');
    expect(JSON.parse(String(seen!.init?.body))).toEqual({ kills: 3, survivalMs: 12500, bossScore: 5000 });
  });
  it('sends bossScore 0 when missing', async () => {
    let body = '';
    const f: FetchLike = async (url, init) => { body = String(init?.body); return reply(500, {})(url, init); };
    expect(await submitRun({ kills: 1, survivalMs: 0 }, f)).toBeNull();
    expect(JSON.parse(body)).toEqual({ kills: 1, survivalMs: 0, bossScore: 0 });
  });
  it('a reply without the fields: null', async () => {
    expect(await submitRun({ kills: 1, survivalMs: 0 }, reply(200, { ok: true }))).toBeNull();
  });
});

describe('shortName', () => {
  it('keeps short names, cuts long ones by code point', () => {
    expect(shortName('김용')).toBe('김용');
    expect(shortName('가나다라마바사아자', 8)).toBe('가나다라마바사…');
    expect(shortName('가나다라마바사아', 8)).toBe('가나다라마바사아');
  });
});
