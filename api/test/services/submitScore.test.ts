import { describe, expect, it, vi } from 'vitest';
import type { BestScoreRecord } from '../../src/domain/types';
import { MAX_SUBMIT_ATTEMPTS, submitScore } from '../../src/services/submitScore';
import {
  BestScoreRepository,
  ConcurrencyConflictError,
  InMemoryBestScoreRepository,
} from '../../src/storage/bestScoreRepository';

const T1 = new Date('2026-01-01T00:00:00.000Z');
const T2 = new Date('2026-01-02T00:00:00.000Z');
const me = { oid: 'me', name: '나' };

describe('submitScore', () => {
  it('creates a record on first submission', async () => {
    const repo = new InMemoryBestScoreRepository();
    const res = await submitScore(repo, me, { kills: 3, survivalMs: 12_500 }, T1);

    expect(res).toEqual({ score: 123, best: { score: 123, kills: 3, survivalMs: 12_500 }, isNewBest: true, rank: 1 });
    expect(await repo.listAll()).toHaveLength(1);
  });

  it('replaces the record with a higher score', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, me, { kills: 1, survivalMs: 1000 }, T1);
    const res = await submitScore(repo, me, { kills: 5, survivalMs: 5000 }, T2);

    expect(res.isNewBest).toBe(true);
    const stored = (await repo.get('me'))!.record;
    expect(stored.score).toBe(55);
    expect(stored.achievedAt).toBe(T2.toISOString());
  });

  it('keeps the earlier achievement on an equal score', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, me, { kills: 1, survivalMs: 1000 }, T1);
    const res = await submitScore(repo, me, { kills: 1, survivalMs: 1000 }, T2);

    expect(res.isNewBest).toBe(false);
    expect((await repo.get('me'))!.record.achievedAt).toBe(T1.toISOString());
  });

  it('does not overwrite with a lower score', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, me, { kills: 9, survivalMs: 9000 }, T1);
    const res = await submitScore(repo, me, { kills: 0, survivalMs: 0 }, T2);

    expect(res.score).toBe(0);
    expect(res.isNewBest).toBe(false);
    expect(res.best).toEqual({ score: 99, kills: 9, survivalMs: 9000 });
    expect((await repo.get('me'))!.record.score).toBe(99);
  });

  it('refreshes only the name on a lower score', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, me, { kills: 9, survivalMs: 9000 }, T1);
    await submitScore(repo, { oid: 'me', name: '새이름' }, { kills: 0, survivalMs: 0 }, T2);

    const stored = (await repo.get('me'))!.record;
    expect(stored.name).toBe('새이름');
    expect(stored.score).toBe(99);
    expect(stored.achievedAt).toBe(T1.toISOString());
  });

  it('returns my rank among other users', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, { oid: 'a', name: 'A' }, { kills: 0, survivalMs: 50_000 }, T1); // 500
    await submitScore(repo, { oid: 'b', name: 'B' }, { kills: 0, survivalMs: 10_000 }, T1); // 100
    await submitScore(repo, { oid: 'c', name: 'C' }, { kills: 0, survivalMs: 30_000 }, T1); // 300
    const res = await submitScore(repo, me, { kills: 0, survivalMs: 20_000 }, T2); // 200

    expect(res.rank).toBe(3);
  });

  it('retries after a concurrent higher write and keeps the higher score', async () => {
    const repo = new InMemoryBestScoreRepository();
    await submitScore(repo, me, { kills: 0, survivalMs: 1000 }, T1); // 10

    const higher: BestScoreRecord = { oid: 'me', name: '나', score: 999, kills: 999, survivalMs: 0, achievedAt: T1.toISOString() };
    repo.onBeforeWrite = () => repo.forceWrite(higher);

    const res = await submitScore(repo, me, { kills: 0, survivalMs: 50_000 }, T2); // 500

    expect(res.isNewBest).toBe(false);
    expect(res.best.score).toBe(999);
    expect((await repo.get('me'))!.record.score).toBe(999);
  });

  it('gives up after MAX_SUBMIT_ATTEMPTS conflicts', async () => {
    const existing = { record: { oid: 'me', name: '나', score: 0, kills: 0, survivalMs: 0, achievedAt: T1.toISOString() }, etag: 'x' };
    const replace = vi.fn().mockRejectedValue(new ConcurrencyConflictError());
    const repo: BestScoreRepository = {
      get: vi.fn().mockResolvedValue(existing),
      create: vi.fn(),
      replace,
      listAll: vi.fn().mockResolvedValue([]),
    };

    await expect(submitScore(repo, me, { kills: 5, survivalMs: 0 }, T2)).rejects.toBeInstanceOf(ConcurrencyConflictError);
    expect(replace).toHaveBeenCalledTimes(MAX_SUBMIT_ATTEMPTS);
  });

  it('does not retry on generic errors', async () => {
    const get = vi.fn().mockRejectedValue(new Error('boom'));
    const repo: BestScoreRepository = { get, create: vi.fn(), replace: vi.fn(), listAll: vi.fn() };

    await expect(submitScore(repo, me, { kills: 1, survivalMs: 0 }, T1)).rejects.toThrow('boom');
    expect(get).toHaveBeenCalledTimes(1);
  });
});
