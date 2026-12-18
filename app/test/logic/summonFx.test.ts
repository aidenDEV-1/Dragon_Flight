import { describe, expect, it } from 'vitest';
import { buildEggBreak, polygonArea, shardLaunch, shardPose, SUMMON_FX } from '../../src/logic/summonFx';

const W = 296;
const H = 332;

describe('summon egg', () => {
  const egg = buildEggBreak(W, H);

  it('splits the egg into 20 shards that cover it exactly, the same every time', () => {
    expect(egg.shards).toHaveLength(20);
    const area = egg.shards.reduce((a, s) => a + polygonArea(s.points), 0);
    expect(Math.abs(area - W * H)).toBeLessThan(1e-6);
    expect(buildEggBreak(W, H)).toEqual(egg);
  });

  it('every crack piece is an edge shared by two shards', () => {
    expect(egg.cracks).toHaveLength(31 * 3);
    const has = (pts: { x: number; y: number }[], p: { x: number; y: number }) => pts.some((q) => q.x === p.x && q.y === p.y);
    for (const [a, b] of egg.cracks) {
      expect(egg.shards.filter((s) => has(s.points, a) && has(s.points, b)).length).toBe(2);
    }
  });

  it('cracks spread from the origin', () => {
    const o = { x: W * 0.55, y: H * 0.38 };
    const d = (s: (typeof egg.cracks)[number]) => Math.hypot((s[0].x + s[1].x) / 2 - o.x, (s[0].y + s[1].y) / 2 - o.y);
    expect(d(egg.cracks[0])).toBeLessThan(d(egg.cracks[egg.cracks.length - 1]));
  });

  it('shards fly away from the middle', () => {
    egg.shards.forEach((s, i) => {
      const l = shardLaunch(s, W, H, 0.62, i);
      const dot = l.vx * (s.centroid.x - W / 2) + (l.vy + 160) * (s.centroid.y - H * 0.55);
      expect(dot).toBeGreaterThan(0);
      expect(shardLaunch(s, W, H, 0.62, i)).toEqual(l);
    });
  });

  it('a shard starts in place and fades out by the end', () => {
    const l = shardLaunch(egg.shards[0], W, H, 0.62, 0);
    const p0 = shardPose(l, 0);
    expect([p0.dx, p0.dy, p0.angle].every((v) => Math.abs(v) < 1e-9)).toBe(true); // -0 for shards flying left
    expect(p0.alpha).toBe(1);
    expect(shardPose(l, 400).alpha).toBe(1);
    expect(shardPose(l, SUMMON_FX.shardMs).alpha).toBe(0);
  });

  it('timeline: appear, shake, faster, cracks, break, reveal, done', () => {
    const F = SUMMON_FX;
    const order = [F.appearMs, ...F.crackAtMs, F.breakAtMs, F.revealAtMs, F.doneAtMs];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
    expect(F.crackAtMs[0]).toBeGreaterThanOrEqual(F.appearMs + F.slowSwings * F.slowSwingMs);
    expect(F.appearMs + F.slowSwings * F.slowSwingMs + F.fastSwings * F.fastSwingMs).toBeLessThanOrEqual(F.breakAtMs);
    expect(F.fastSwingMs).toBeLessThan(F.slowSwingMs);
    expect(F.fastDeg).toBeGreaterThan(F.slowDeg);
  });
});
