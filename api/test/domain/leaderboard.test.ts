import { describe, expect, it } from 'vitest';
import { buildLeaderboard, compareRecords, isBetterScore, LEADERBOARD_SIZE } from '../../src/domain/leaderboard';
import type { BestScoreRecord } from '../../src/domain/types';

function record(oid: string, score: number, achievedAt = '2026-01-01T00:00:00.000Z'): BestScoreRecord {
  return { oid, name: `user-${oid}`, score, kills: score % 7, survivalMs: score * 100, achievedAt };
}

describe('buildLeaderboard', () => {
  it('returns empty board for no records', () => {
    expect(buildLeaderboard([], 'me')).toEqual({ top: [], me: null });
  });

  it('returns top 10 sorted by score desc with ranks 1..10', () => {
    const scores = [50, 300, 10, 999, 120, 75, 640, 5, 410, 88, 230, 1];
    const records = scores.map((s, i) => record(`u${i}`, s));
    const board = buildLeaderboard(records, 'nobody');

    expect(board.top).toHaveLength(LEADERBOARD_SIZE);
    expect(board.top.map((e) => e.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const topScores = board.top.map((e) => e.score);
    expect(topScores).toEqual([...topScores].sort((a, b) => b - a));
    expect(topScores[0]).toBe(999);
  });

  it('ranks earlier achievement higher on equal scores', () => {
    const later = record('later', 100, '2026-01-02T00:00:00.000Z');
    const earlier = record('earlier', 100, '2026-01-01T00:00:00.000Z');
    const board = buildLeaderboard([later, earlier], 'later');
    expect(board.top[0].name).toBe('user-earlier');
    expect(board.me?.rank).toBe(2);
  });

  it('reports my rank even when outside the top 10', () => {
    const records = Array.from({ length: 11 }, (_, i) => record(`u${i}`, 1000 - i));
    const board = buildLeaderboard(records, 'u10');
    expect(board.top.find((e) => e.name === 'user-u10')).toBeUndefined();
    expect(board.me?.rank).toBe(11);
  });

  it('returns me = null when requester has no record', () => {
    expect(buildLeaderboard([record('a', 1)], 'b').me).toBeNull();
  });

  it('never exposes oid or achievedAt', () => {
    const board = buildLeaderboard([record('secret-oid', 1)], 'secret-oid');
    expect(board.top[0]).not.toHaveProperty('oid');
    expect(board.top[0]).not.toHaveProperty('achievedAt');
    expect(board.me).not.toHaveProperty('oid');
    // fixture name is "user-secret-oid", so look for the exact quoted oid value
    expect(JSON.stringify(board)).not.toContain('"secret-oid"');
  });

  it('does not mutate the input array', () => {
    const records = [record('a', 1), record('b', 3), record('c', 2)];
    const snapshot = structuredClone(records);
    buildLeaderboard(records, 'a');
    expect(records).toEqual(snapshot);
  });
});

describe('compareRecords', () => {
  it('falls back to oid for full ties', () => {
    expect(compareRecords(record('a', 1), record('b', 1))).toBeLessThan(0);
  });
});

describe('isBetterScore', () => {
  it('treats a missing record as better', () => {
    expect(isBetterScore(undefined, 0)).toBe(true);
  });

  it('only accepts strictly higher scores', () => {
    const existing = record('a', 100);
    expect(isBetterScore(existing, 100)).toBe(false);
    expect(isBetterScore(existing, 101)).toBe(true);
    expect(isBetterScore(existing, 99)).toBe(false);
  });
});
