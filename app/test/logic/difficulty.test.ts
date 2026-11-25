import { describe, expect, it } from 'vitest';
import { DIFFICULTY_LIMITS, getDifficulty } from '../../src/logic/difficulty';

describe('getDifficulty', () => {
  it('starts at base values', () => {
    expect(getDifficulty(0)).toEqual({
      spawnIntervalMs: 1200,
      enemyHp: 1,
      enemySpeed: 120,
      enemyBulletSpeed: 180,
      enemyFireIntervalMs: 2500,
    });
  });

  it('scales at 10 seconds', () => {
    expect(getDifficulty(10_000)).toEqual({
      spawnIntervalMs: 1050,
      enemyHp: 1,
      enemySpeed: 140,
      enemyBulletSpeed: 210,
      enemyFireIntervalMs: 2300,
    });
  });

  it('raises enemy hp every 20 seconds', () => {
    expect(getDifficulty(40_000).enemyHp).toBe(3);
  });

  it('caps every value', () => {
    expect(getDifficulty(1_000_000)).toEqual({
      spawnIntervalMs: DIFFICULTY_LIMITS.minSpawnIntervalMs,
      enemyHp: DIFFICULTY_LIMITS.maxEnemyHp,
      enemySpeed: DIFFICULTY_LIMITS.maxEnemySpeed,
      enemyBulletSpeed: DIFFICULTY_LIMITS.maxEnemyBulletSpeed,
      enemyFireIntervalMs: DIFFICULTY_LIMITS.minEnemyFireIntervalMs,
    });
  });

  it('treats negative elapsed time as zero', () => {
    expect(getDifficulty(-5000)).toEqual(getDifficulty(0));
  });

  it('is monotonic over the first 5 minutes', () => {
    let prev = getDifficulty(0);
    for (let s = 1; s <= 300; s += 1) {
      const cur = getDifficulty(s * 1000);
      expect(cur.spawnIntervalMs).toBeLessThanOrEqual(prev.spawnIntervalMs);
      expect(cur.enemyFireIntervalMs).toBeLessThanOrEqual(prev.enemyFireIntervalMs);
      expect(cur.enemyHp).toBeGreaterThanOrEqual(prev.enemyHp);
      expect(cur.enemySpeed).toBeGreaterThanOrEqual(prev.enemySpeed);
      expect(cur.enemyBulletSpeed).toBeGreaterThanOrEqual(prev.enemyBulletSpeed);
      prev = cur;
    }
  });
});
