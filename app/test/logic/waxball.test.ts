import { describe, expect, it } from 'vitest';
import {
  ballLaunch, ballStep, capsuleDrop, capsulePieces, capsulePulse, capsuleXs, crushScale, fanVelocity, pressSegments, pressSquash,
  squishAmount, WAXBALL, waxAttackAt, waxAttackMs, waxballScale, waxDriftBounds, waxFrameBlend, waxScale,
} from '../../src/logic/waxball';

describe('waxFrameBlend', () => {
  it('100% shows stage 1 alone, 0% stage 5 alone', () => {
    expect(waxFrameBlend(350, 350)).toEqual({ lo: 0, hi: 1, t: 0 });
    expect(waxFrameBlend(0, 350)).toEqual({ lo: 3, hi: 4, t: 1 });
  });
  it('steps at 75 / 50 / 25%, blends between', () => {
    const a = waxFrameBlend(262.5, 350);
    expect(a.lo).toBe(1);
    expect(a.t).toBeCloseTo(0);
    const b = waxFrameBlend(175, 350);
    expect(b.lo).toBe(2);
    expect(b.t).toBeCloseTo(0);
    const c = waxFrameBlend(43.75, 350);
    expect(c.lo).toBe(3);
    expect(c.t).toBeCloseTo(0.5);
  });
  it('clamps hp above max, max 0 reads as dead', () => {
    expect(waxFrameBlend(500, 350)).toEqual({ lo: 0, hi: 1, t: 0 });
    expect(waxFrameBlend(10, 0)).toEqual({ lo: 3, hi: 4, t: 1 });
  });
});

describe('squeeze and squash', () => {
  it('squishAmount is a 120ms bump', () => {
    expect(squishAmount(-1)).toBe(0);
    expect(squishAmount(0)).toBe(0);
    expect(squishAmount(60)).toBeCloseTo(1);
    expect(squishAmount(120)).toBe(0);
    expect(squishAmount(NaN)).toBe(0);
  });
  it('pressSquash peaks at 0.23 halfway', () => {
    expect(pressSquash(550)).toBeCloseTo(0.23);
    expect(pressSquash(0)).toBe(0);
    expect(pressSquash(1100)).toBe(0);
    expect(pressSquash(-5)).toBe(0);
  });
  it('waxScale flattens with lost hp, squeezes and presses', () => {
    expect(waxScale(350, 350, 0, 0)).toEqual({ sx: 1, sy: 1 });
    const dead = waxScale(0, 350, 0, 0);
    expect(dead.sx).toBeCloseTo(1.06);
    expect(dead.sy).toBeCloseTo(0.88);
    const hit = waxScale(350, 350, 1, 0);
    expect(hit.sx).toBeCloseTo(1.06);
    expect(hit.sy).toBeCloseTo(0.91);
    const press = waxScale(350, 350, 0, 0.23);
    expect(press.sx).toBeCloseTo(1.23);
    expect(press.sy).toBeCloseTo(0.77);
  });
  it('crushScale goes 1 -> 1.45 x 0.35 (ease-in)', () => {
    expect(crushScale(0)).toEqual({ sx: 1, sy: 1, k: 0 });
    const end = crushScale(450);
    expect(end.sx).toBeCloseTo(1.45);
    expect(end.sy).toBeCloseTo(0.35);
    expect(end.k).toBe(1);
    expect(crushScale(225).sx).toBeCloseTo(1 + 0.45 * 0.25);
    expect(crushScale(900).k).toBe(1);
  });
});

describe('attack order and timing', () => {
  it('rotates per phase', () => {
    expect([0, 1, 2, 3].map((i) => waxAttackAt('P1', i))).toEqual(['fan', 'capsule', 'fan', 'capsule']);
    expect(waxAttackAt('P2', 2)).toBe('press');
    expect(waxAttackAt('P2', 3)).toBe('ball');
    expect(waxAttackAt('FINAL', 1)).toBe('ball');
    expect(waxAttackAt('P1', -1)).toBe('capsule');
  });
  it('attack lengths', () => {
    expect(waxAttackMs('fan', 'P1')).toBe(1380);
    expect(waxAttackMs('fan', 'FINAL')).toBe(1910);
    expect(waxAttackMs('capsule', 'P2')).toBe(2150);
    expect(waxAttackMs('press', 'P2')).toBe(2650);
    expect(waxAttackMs('ball', 'FINAL')).toBe(300);
  });
});

describe('shell fan', () => {
  it('straight down at angle 0, the fan is symmetric', () => {
    const v0 = fanVelocity(0);
    expect(v0.vx).toBeCloseTo(0);
    expect(v0.vy).toBeCloseTo(235);
    const v = fanVelocity(0.29);
    expect(v.vx).toBeGreaterThan(0);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(235);
    const sum = WAXBALL.fan.angles.reduce<number>((s, a) => s + fanVelocity(a).vx, 0);
    expect(sum).toBeCloseTo(0);
  });
});

describe('wax capsule', () => {
  it('targets the player x, the partner 240px toward the centre, clamped', () => {
    expect(capsuleXs(100, 1)).toEqual([100]);
    expect(capsuleXs(10, 1)).toEqual([60]);
    expect(capsuleXs(100, 2)).toEqual([100, 340]);
    expect(capsuleXs(600, 2)).toEqual([600, 360]);
    expect(capsuleXs(700, 2)).toEqual([660, 420]);
  });
  it('drops with ease-out and stops', () => {
    expect(capsuleDrop(0, 100, 50, 270, 0)).toEqual({ x: 0, y: 100, done: false });
    expect(capsuleDrop(0, 100, 50, 270, 1250)).toEqual({ x: 50, y: 270, done: true });
    expect(capsuleDrop(0, 100, 0, 270, 625).y).toBeCloseTo(100 + 170 * 0.75);
  });
  it('blinks twice while hanging', () => {
    expect(capsulePulse(0)).toBeCloseTo(0);
    expect(capsulePulse(225)).toBeCloseTo(1);
    expect(capsulePulse(450)).toBeCloseTo(0);
    expect(capsulePulse(675)).toBeCloseTo(1);
    expect(capsulePulse(900)).toBeCloseTo(0);
  });
  it('splits evenly, the first piece straight down', () => {
    const six = capsulePieces(6);
    expect(six).toHaveLength(6);
    expect(six[0].vx).toBeCloseTo(0);
    expect(six[0].vy).toBeCloseTo(240);
    for (const p of six) expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(240);
    expect(capsulePieces(8)).toHaveLength(8);
  });
});

describe('two-sided press', () => {
  it('two pieces beside the gap, empty ones dropped', () => {
    expect(pressSegments(242, 75)).toEqual([[0, 167], [317, 720]]);
    expect(pressSegments(40, 75)).toEqual([[115, 720]]);
  });
});

describe('bouncing waxball', () => {
  it('launches 25 degrees below horizontal toward the player side', () => {
    const left = ballLaunch(360, 100);
    expect(left.vx).toBeLessThan(0);
    expect(left.vy).toBeGreaterThan(0);
    expect(Math.hypot(left.vx, left.vy)).toBeCloseTo(300);
    expect((Math.atan2(left.vy, Math.abs(left.vx)) * 180) / Math.PI).toBeCloseTo(25);
    expect(ballLaunch(360, 360).vx).toBeGreaterThan(0);
    expect(ballLaunch(360, 500).vx).toBeGreaterThan(0);
  });
  it('flies and grows a little', () => {
    const { ball, bounced } = ballStep({ x: 360, y: 200, vx: -300, vy: 100, r: 14 }, 100);
    expect(bounced).toBe(false);
    expect(ball.r).toBeCloseTo(14.4);
    expect(ball.x).toBeCloseTo(330);
    expect(ball.y).toBeCloseTo(210);
  });
  it('bounces off the left and right walls and grows', () => {
    const l = ballStep({ x: 16, y: 200, vx: -300, vy: 100, r: 14 }, 16);
    expect(l.bounced).toBe(true);
    expect(l.ball.vx).toBe(300);
    expect(l.ball.r).toBeCloseTo((14 + 4 * 0.016) * 1.25);
    expect(l.ball.x).toBeGreaterThanOrEqual(l.ball.r);
    expect(l.ball.y).toBeGreaterThan(200);
    const r = ballStep({ x: 704, y: 200, vx: 300, vy: 100, r: 14 }, 16);
    expect(r.bounced).toBe(true);
    expect(r.ball.vx).toBe(-300);
    expect(r.ball.x).toBeLessThanOrEqual(720 - r.ball.r);
  });
  it('stops growing at 44', () => {
    const { ball } = ballStep({ x: 44, y: 200, vx: -300, vy: 100, r: 43 }, 16);
    expect(ball.r).toBe(44);
  });
});

describe('sizes', () => {
  it('drift range and art scale', () => {
    expect(waxDriftBounds()).toEqual({ min: 220, max: 500 });
    expect(waxballScale()).toBeCloseTo(210 / 424);
  });
});
