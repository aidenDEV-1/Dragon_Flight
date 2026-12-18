// Pure: must not import phaser.
import type { Vec } from './playerHitbox';

/** summon reveal timeline (ms from the click) and motion (2026-12-18-dragon-shop D07) */
export const SUMMON_FX = {
  appearMs: 350, // egg scales 0.5 -> 1 and fades in
  slowSwings: 4, slowSwingMs: 200, slowDeg: 6, // 350 -> 1150
  fastSwings: 6, fastSwingMs: 100, fastDeg: 10, // 1150 -> 1750
  trembleMs: 40, tremblePx: 2, // 1750 -> break: tiny x jitter
  crackAtMs: [1250, 1450, 1650] as const, // the cracks grow in three steps, after the shaking speeds up (1150)
  crackShare: [0.3, 0.65, 1] as const, // share of the crack segments shown after each step
  glowFromMs: 1500, // a white ADD copy of the egg ramps 0 -> 0.85 until the break
  breakAtMs: 1950,
  shardMs: 900,
  gravity: 900, // world px / s^2
  flashMs: 380,
  raysMs: 750,
  particles: 44,
  revealAtMs: 2100,
  revealMs: 650,
  doneAtMs: 2850, // texts and buttons
  grid: { cols: 4, rows: 5, jitter: 0.28, bend: 0.12, seed: 7 },
} as const;

export interface EggShard {
  /** polygon in egg texture px (0..w, 0..h), clockwise */
  points: Vec[];
  centroid: Vec;
}

export interface EggBreak {
  shards: EggShard[];
  /** crack segments in texture px, nearest the crack origin first; every one is an edge shared by two shards */
  cracks: [Vec, Vec][];
}

/** deterministic 0..1 sequence (mulberry32) */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function polygonArea(points: Vec[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/**
 * Splits a w x h egg texture into a jittered grid of shards whose edges bend like cracks.
 * Interior grid corners move by up to `jitter` of a cell; every interior edge gets two bend points (up to `bend` of its length, sideways).
 * The same edge is shared by both neighbours, so the cracks drawn on the egg are exactly where the shards split.
 */
export function buildEggBreak(w: number, h: number, opts: { cols: number; rows: number; jitter: number; bend: number; seed: number } = SUMMON_FX.grid): EggBreak {
  const { cols, rows, jitter, bend, seed } = opts;
  const rand = seeded(seed);
  const cw = w / cols;
  const ch = h / rows;
  const corner: Vec[][] = [];
  for (let j = 0; j <= rows; j++) {
    corner[j] = [];
    for (let i = 0; i <= cols; i++) {
      const inner = i > 0 && i < cols && j > 0 && j < rows;
      corner[j][i] = {
        x: i * cw + (inner ? (rand() * 2 - 1) * jitter * cw : 0),
        y: j * ch + (inner ? (rand() * 2 - 1) * jitter * ch : 0),
      };
    }
  }
  // an edge between two corners: the outline keeps it straight, inside it bends twice
  const edges = new Map<string, Vec[]>(); // key "a|b" (a < b) -> points from a to b, both ends excluded
  const edgeKey = (a: [number, number], b: [number, number]) => `${a[0]},${a[1]}|${b[0]},${b[1]}`;
  const between = (a: [number, number], b: [number, number]): Vec[] => {
    const [lo, hi] = a[0] * 1000 + a[1] < b[0] * 1000 + b[1] ? [a, b] : [b, a];
    const key = edgeKey(lo, hi);
    let mid = edges.get(key);
    if (!mid) {
      const p = corner[lo[1]][lo[0]];
      const q = corner[hi[1]][hi[0]];
      const outline = (lo[0] === hi[0] && (lo[0] === 0 || lo[0] === cols)) || (lo[1] === hi[1] && (lo[1] === 0 || lo[1] === rows));
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const nx = -(q.y - p.y) / len;
      const ny = (q.x - p.x) / len;
      mid = outline ? [] : [1 / 3, 2 / 3].map((t) => {
        const off = (rand() * 2 - 1) * bend * len;
        return { x: p.x + (q.x - p.x) * t + nx * off, y: p.y + (q.y - p.y) * t + ny * off };
      });
      edges.set(key, mid);
    }
    return lo === a ? mid : [...mid].reverse();
  };
  const shards: EggShard[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const c: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const points: Vec[] = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k];
        const b = c[(k + 1) % 4];
        points.push(corner[a[1]][a[0]], ...between(a, b));
      }
      const centroid = points.reduce((s, p) => ({ x: s.x + p.x / points.length, y: s.y + p.y / points.length }), { x: 0, y: 0 });
      shards.push({ points, centroid });
    }
  }
  // cracks: interior edges cut into their 3 pieces, nearest the origin (a little above the middle) first
  const origin = { x: w * 0.55, y: h * 0.38 };
  const cracks: [Vec, Vec][] = [];
  for (const [key, mid] of edges) {
    if (mid.length === 0) continue;
    const [a, b] = key.split('|').map((s) => s.split(',').map(Number) as [number, number]);
    const line = [corner[a[1]][a[0]], ...mid, corner[b[1]][b[0]]];
    for (let k = 0; k < line.length - 1; k++) cracks.push([line[k], line[k + 1]]);
  }
  const dist = (s: [Vec, Vec]) => Math.hypot((s[0].x + s[1].x) / 2 - origin.x, (s[0].y + s[1].y) / 2 - origin.y);
  cracks.sort((p, q) => dist(p) - dist(q));
  return { shards, cracks };
}

export interface ShardLaunch {
  vx: number; // world px / s
  vy: number;
  spin: number; // deg / s
}

/** Flies away from the egg middle (texture px; `scale` = texture px -> world px), a little upward first. */
export function shardLaunch(shard: EggShard, w: number, h: number, scale: number, i: number): ShardLaunch {
  const rand = seeded(1000 + i);
  const dx = shard.centroid.x - w / 2;
  const dy = shard.centroid.y - h * 0.55;
  const len = Math.hypot(dx, dy) || 1;
  const speed = (170 + rand() * 150) * Math.max(scale, 0.3) / 0.6;
  return { vx: (dx / len) * speed, vy: (dy / len) * speed - 160, spin: (rand() < 0.5 ? -1 : 1) * (200 + rand() * 400) };
}

/** offset from the shard's start, angle and alpha `ms` after the break */
export function shardPose(l: ShardLaunch, ms: number): { dx: number; dy: number; angle: number; alpha: number } {
  const t = ms / 1000;
  const life = SUMMON_FX.shardMs / 1000;
  return {
    dx: l.vx * t,
    dy: l.vy * t + 0.5 * SUMMON_FX.gravity * t * t,
    angle: l.spin * t,
    alpha: t >= life ? 0 : t < life * 0.55 ? 1 : Math.max(0, 1 - (t - life * 0.55) / (life * 0.45)),
  };
}
