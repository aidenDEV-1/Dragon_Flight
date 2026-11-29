import { describe, expect, it } from 'vitest';
import { calculateScore } from '@shared/scoring';
import { LOCAL_BEST_KEY, loadLocalBest, recordLocalBest } from '../../src/logic/localBest';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('localBest', () => {
  it('returns null when nothing stored or data is broken', () => {
    const s = memoryStorage();
    expect(loadLocalBest(s)).toBeNull();
    s.setItem(LOCAL_BEST_KEY, '{oops');
    expect(loadLocalBest(s)).toBeNull();
  });

  it('records first run as new best and keeps the higher score', () => {
    const s = memoryStorage();
    const first = recordLocalBest({ kills: 10, survivalMs: 60_000 }, s);
    expect(first.isNewBest).toBe(true);
    expect(first.best.score).toBe(calculateScore(10, 60_000));

    const worse = recordLocalBest({ kills: 1, survivalMs: 1_000 }, s);
    expect(worse.isNewBest).toBe(false);
    expect(worse.best).toEqual(first.best);

    const better = recordLocalBest({ kills: 50, survivalMs: 120_000 }, s);
    expect(better.isNewBest).toBe(true);
    expect(loadLocalBest(s)).toEqual(better.best);
  });

  it('works without storage', () => {
    expect(recordLocalBest({ kills: 3, survivalMs: 5_000 }, null).isNewBest).toBe(true);
  });
});
