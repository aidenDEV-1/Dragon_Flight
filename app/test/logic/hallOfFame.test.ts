import { describe, expect, it } from 'vitest';
import { addRun, createCounters, emptyHallOfFame, HOF_KEY, loadHallOfFame, recordRun, recordShopBuy, type HofRank } from '../../src/logic/hallOfFame';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const run = (score: number, atMs = score): HofRank => ({ score, kills: 1, survivalMs: 1000, atMs, cleared: false });

describe('hallOfFame', () => {
  it('loads empty for no / broken data', () => {
    expect(loadHallOfFame(mem())).toEqual(emptyHallOfFame());
    const s = mem();
    s.setItem(HOF_KEY, '{');
    expect(loadHallOfFame(s)).toEqual(emptyHallOfFame());
  });

  it('ranks by score and reports the place', () => {
    const s = mem();
    expect(recordRun(run(100), createCounters(), s).place).toBe(1);
    expect(recordRun(run(300), createCounters(), s).place).toBe(1);
    expect(recordRun(run(200), createCounters(), s).place).toBe(2);
    expect(loadHallOfFame(s).ranks.map((r) => r.score)).toEqual([300, 200, 100]);
  });

  it('keeps the top 7 only', () => {
    let hof = emptyHallOfFame();
    for (let i = 8; i >= 2; i -= 1) hof = addRun(hof, run(i * 10), createCounters()).hof;
    const r = addRun(hof, run(10), createCounters());
    expect(r.hof.ranks).toHaveLength(7);
    expect(r.place).toBeNull();
    expect(r.hof.ranks.map((x) => x.score)).not.toContain(10);
  });

  it('puts the earlier run above on a tie', () => {
    let hof = addRun(emptyHallOfFame(), run(50, 2), createCounters()).hof;
    const r = addRun(hof, run(50, 1), createCounters());
    hof = r.hof;
    expect(hof.ranks.map((x) => x.atMs)).toEqual([1, 2]);
    expect(r.place).toBe(1);
  });

  it('keeps the best value per counter', () => {
    let hof = addRun(emptyHallOfFame(), run(1), { ...createCounters(), hits: 3, dashes: 1 }).hof;
    hof = addRun(hof, run(2), { ...createCounters(), hits: 1, dashes: 5 }).hof;
    expect(hof.best).toEqual({ ...createCounters(), hits: 3, dashes: 5 });
  });

  it('counts shop purchases without touching the rest', () => {
    const s = mem();
    recordRun(run(10), { ...createCounters(), ults: 2 }, s);
    recordShopBuy(s);
    const hof = recordShopBuy(s);
    expect(hof.shopBuys).toBe(2);
    expect(hof.ranks).toHaveLength(1);
    expect(hof.best.ults).toBe(2);
  });

  it('reads bad counters as 0', () => {
    const s = mem();
    s.setItem(HOF_KEY, '{"best":{"hits":-2,"heals":1.5,"ults":"9"}}');
    expect(loadHallOfFame(s).best).toEqual(createCounters());
  });
});
