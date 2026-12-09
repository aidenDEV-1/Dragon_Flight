import { describe, expect, it } from 'vitest';
import { DRONE_WAVE, pointOnWave, polygonHitsWave, waveRadius } from '../../src/logic/droneWave';

const DOWN = Math.PI / 2;
const deg = (d: number) => (d * Math.PI) / 180;

describe('drone wifi wave', () => {
  it('the band is 8px thick around the radius', () => {
    expect(pointOnWave(0, 100, 0, 0, DOWN, 100)).toBe(true);
    expect(pointOnWave(0, 103, 0, 0, DOWN, 100)).toBe(true);
    expect(pointOnWave(0, 110, 0, 0, DOWN, 100)).toBe(false);
  });

  it('only the 50° fan below the drone', () => {
    expect(pointOnWave(100 * Math.cos(DOWN + deg(20)), 100 * Math.sin(DOWN + deg(20)), 0, 0, DOWN, 100)).toBe(true);
    expect(pointOnWave(100 * Math.cos(DOWN + deg(30)), 100 * Math.sin(DOWN + deg(30)), 0, 0, DOWN, 100)).toBe(false);
    expect(pointOnWave(0, -100, 0, 0, DOWN, 100)).toBe(false);
  });

  it('a hitbox crossing the band is hit even when no corner is on it', () => {
    const sq = (y: number) => [{ x: -10, y: y - 10 }, { x: 10, y: y - 10 }, { x: 10, y: y + 10 }, { x: -10, y: y + 10 }];
    expect(polygonHitsWave(sq(100), 0, 0, DOWN, 100)).toBe(true);
    expect(polygonHitsWave(sq(200), 0, 0, DOWN, 100)).toBe(false);
  });

  it('radius grows 220px/s from 10', () => {
    expect(waveRadius(1000, 2000)).toBe(230);
    expect(waveRadius(1000, 500)).toBe(10);
  });

  it('one attack lasts 0.8s from the glow to the last arc', () => {
    expect(DRONE_WAVE.chargeMs + (DRONE_WAVE.arcs - 1) * DRONE_WAVE.arcGapMs).toBe(800);
  });
});
