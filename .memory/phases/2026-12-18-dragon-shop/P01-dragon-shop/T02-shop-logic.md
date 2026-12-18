# Task: T02 저장·추첨·진화 로직과 알 깨기 계산

## Status: done

## Goal
Phaser 없이 Vitest로 검증되는 순수 로직이 준비된다.
1. 스킨 저장이 보라를 포함해 용마다 보유 수와 고른 단계를 기억한다. 3마리면 2단계, 8마리면 3단계가 열린다.
2. 추첨 확률이 꽝 30 / 쉴드 35 / 궁극기 20 / 용 15가 되고, 용은 6종 균등이다. 결과에 보유 수, 열린 단계, 진화 여부, 새 용 여부가 담긴다.
3. 용 이름·설명표가 생긴다.
4. 알 깨기의 시간표, 균열선, 조각 다각형, 조각 궤적을 계산하는 순수 함수가 생긴다(T05가 그대로 쓴다).

## Decision Summary
- [D02, D03, D04, D07](../../../decisions/2026-12-18-dragon-shop.md). 저장 키 `skyadventure.skins`는 그대로 두고 필드를 넓힌다. 옛 저장값(`pulls`에 violet 없음, `stage` 없음)은 그대로 읽힌다.
- `SkinState.equipped`는 그대로 둔다(GameScene·LoadoutScene·e2e가 씀). 단계는 `stage[equipped]`.

## Implementation

### I01. `app/src/logic/skins.ts` (전체 교체)

- Related Files:
  - `app/src/logic/skins.ts` — modify (전체 교체)
  - `app/src/logic/localBest.ts` :: `defaultStorage`, `StorageLike` — read-only

```ts
// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** violet = the original dragon (one copy owned from the start); all six come from the gacha (2026-12-18-dragon-shop) */
export const SKIN_IDS = ['violet', 'jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
/** the five that start locked */
export const NEW_SKINS = ['jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type NewSkinId = (typeof NEW_SKINS)[number];
export const DEFAULT_SKIN: SkinId = 'violet';
export const SKINS_KEY = 'skyadventure.skins';

export type DragonStage = 1 | 2 | 3;
export const DRAGON_STAGES: readonly DragonStage[] = [1, 2, 3];
/** copies of one dragon that open each stage (D04): 3 -> stage II, 8 -> stage III */
export const STAGE_COPIES: Record<DragonStage, number> = { 1: 1, 2: 3, 3: 8 };

export interface SkinState {
  equipped: SkinId;
  /** times each dragon came out of the gacha (violet's free copy is not in here) */
  pulls: Record<SkinId, number>;
  /** the stage each dragon is shown at: chosen in the shop, never above what its copies open */
  stage: Record<SkinId, DragonStage>;
}

/** what the player flies: the skin and its chosen stage */
export interface SkinLook {
  skin: SkinId;
  stage: DragonStage;
}

const isSkinId = (v: unknown): v is SkinId => typeof v === 'string' && (SKIN_IDS as readonly string[]).includes(v);
const isStage = (v: unknown): v is DragonStage => v === 1 || v === 2 || v === 3;
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);
const perSkin = <T>(value: T): Record<SkinId, T> => ({ violet: value, jade: value, ice: value, ember: value, pearl: value, obsidian: value });
const emptyState = (): SkinState => ({ equipped: DEFAULT_SKIN, pulls: perSkin(0), stage: perSkin<DragonStage>(1) });

/** copies held: violet counts its free one */
export function skinCopies(state: SkinState, id: SkinId): number {
  return (id === 'violet' ? 1 : 0) + state.pulls[id];
}

/** highest stage `copies` opens (0 = not owned) */
export function stageForCopies(copies: number): DragonStage | 0 {
  if (copies >= STAGE_COPIES[3]) return 3;
  if (copies >= STAGE_COPIES[2]) return 2;
  return copies >= STAGE_COPIES[1] ? 1 : 0;
}

export function maxStage(state: SkinState, id: SkinId): DragonStage | 0 {
  return stageForCopies(skinCopies(state, id));
}

export function isSkinOwned(state: SkinState, id: SkinId): boolean {
  return skinCopies(state, id) > 0;
}

/** the next stage to open and the total copies it needs; null at stage III */
export function nextStage(state: SkinState, id: SkinId): { stage: DragonStage; copies: number } | null {
  const max = maxStage(state, id);
  if (max >= 3) return null;
  const stage = (max + 1) as DragonStage;
  return { stage, copies: STAGE_COPIES[stage] };
}

export function equippedLook(state: SkinState): SkinLook {
  return { skin: state.equipped, stage: state.stage[state.equipped] };
}

/** Saved skins; anything broken reads as violet stage I with nothing pulled. Unowned equips fall back to violet, stages above what the copies open fall back to the highest open one. */
export function loadSkins(storage: StorageLike | null = defaultStorage()): SkinState {
  try {
    const raw = storage?.getItem(SKINS_KEY);
    if (!raw) return emptyState();
    const v = JSON.parse(raw) as { equipped?: unknown; pulls?: Record<string, unknown>; stage?: Record<string, unknown> } | null;
    const state = emptyState();
    for (const id of SKIN_IDS) state.pulls[id] = count(v?.pulls?.[id]);
    for (const id of SKIN_IDS) {
      const max = maxStage(state, id);
      const want = v?.stage?.[id];
      state.stage[id] = isStage(want) ? (Math.min(want, Math.max(max, 1)) as DragonStage) : 1;
    }
    state.equipped = isSkinId(v?.equipped) && isSkinOwned(state, v.equipped) ? v.equipped : DEFAULT_SKIN;
    return state;
  } catch {
    return emptyState();
  }
}

function saveSkins(state: SkinState, storage: StorageLike | null): boolean {
  try {
    storage?.setItem(SKINS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** One more copy of `id` from the gacha (the first one makes a locked dragon owned). The chosen stage is kept. Returns the new state. */
export function addSkinPull(id: SkinId, storage: StorageLike | null = defaultStorage()): SkinState {
  const state = loadSkins(storage);
  const next: SkinState = { ...state, pulls: { ...state.pulls, [id]: state.pulls[id] + 1 } };
  saveSkins(next, storage);
  return next;
}

/** Equips an owned dragon at `look.stage` (default: its saved stage); takes effect from the next run. False when not owned, the stage is not open yet, or it could not be saved. */
export function equipSkin(look: { skin: SkinId; stage?: DragonStage }, storage: StorageLike | null = defaultStorage()): boolean {
  const state = loadSkins(storage);
  if (!isSkinOwned(state, look.skin)) return false;
  const stage = look.stage ?? state.stage[look.skin];
  if (stage > maxStage(state, look.skin)) return false;
  return saveSkins({ ...state, equipped: look.skin, stage: { ...state.stage, [look.skin]: stage } }, storage);
}
```

#### 함정
- `equipSkin(id, storage)` 시그니처가 `equipSkin({ skin, stage? }, storage)`로 바뀐다. 호출처는 테스트뿐이다(계획 때 grep: `src`에 호출 없음).
- `addSkinPull`이 이제 `SkinId`(보라 포함)를 받는다. `NEW_SKINS`·`NewSkinId`는 `test/config/skins.test.ts`가 계속 쓰므로 남긴다.
- 옛 저장값 `{"equipped":"jade","pulls":{"jade":1}}`은 jade 1단계·보라 1단계로 읽혀야 한다(e2e `skins.mjs`가 이 모양을 쓴다).

### I02. `app/src/logic/gacha.ts` (전체 교체)

```ts
// Pure: must not import phaser.
import { spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';
import { addItem } from './shop';
import { addSkinPull, loadSkins, maxStage, SKIN_IDS, skinCopies, type DragonStage, type SkinId } from './skins';

/** 500-coin summon (2026-12-18-dragon-shop D03): weights in percent, in draw order. A dragon is one of the six (violet too), evenly. */
export const GACHA = {
  price: 500,
  weights: { miss: 30, shield: 35, ult: 20, dragon: 15 },
} as const;

export type GachaPrize = { kind: 'miss' } | { kind: 'shield' } | { kind: 'ult' } | { kind: 'dragon'; skin: SkinId };

/** what a dragon prize did to the collection */
export interface DragonGain {
  copies: number;
  /** highest open stage after this pull */
  stage: DragonStage;
  /** the pull opened a new stage (II or III) */
  evolved: boolean;
  /** the first copy of a locked dragon */
  isNew: boolean;
}

const unit = (rand: () => number) => Math.min(Math.max(rand(), 0), 0.999999);

/** rand() in [0, 1): called once, and once more for which dragon. */
export function drawGacha(rand: () => number): GachaPrize {
  const w = GACHA.weights;
  const total = w.miss + w.shield + w.ult + w.dragon;
  let r = unit(rand) * total;
  if ((r -= w.miss) < 0) return { kind: 'miss' };
  if ((r -= w.shield) < 0) return { kind: 'shield' };
  if ((r -= w.ult) < 0) return { kind: 'ult' };
  const i = Math.min(SKIN_IDS.length - 1, Math.floor(unit(rand) * SKIN_IDS.length));
  return { kind: 'dragon', skin: SKIN_IDS[i] };
}

export type GachaResult =
  | { ok: true; prize: GachaPrize; coins: number; dragon: DragonGain | null }
  | { ok: false; reason: 'coins'; coins: number };

/** Pays GACHA.price and hands out the prize at once (shield / ult into the inventory, a dragon copy into the skins). */
export function pullGacha(rand: () => number = Math.random, storage: StorageLike | null = defaultStorage()): GachaResult {
  const paid = spendCoins(GACHA.price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total };
  const prize = drawGacha(rand);
  let dragon: DragonGain | null = null;
  if (prize.kind === 'shield' || prize.kind === 'ult') addItem(prize.kind, storage);
  else if (prize.kind === 'dragon') {
    const before = loadSkins(storage);
    const after = addSkinPull(prize.skin, storage);
    const was = maxStage(before, prize.skin);
    const now = maxStage(after, prize.skin) as DragonStage; // >= 1 after a pull
    dragon = { copies: skinCopies(after, prize.skin), stage: now, evolved: was > 0 && now > was, isNew: was === 0 };
  }
  return { ok: true, prize, coins: paid.total, dragon };
}
```

### I03. 용 이름표 (`app/src/config/dragons.ts`, new)

```ts
import type { DragonStage, SkinId } from '../logic/skins';

/** shop names (2026-12-18-dragon-shop D02); color = the name tint on the reveal window */
export const DRAGON_INFO: Record<SkinId, { name: string; desc: string; color: string }> = {
  violet: { name: '자수정의 용', desc: '모든 모험의 시작을 함께하는 용', color: '#d6b0ff' },
  jade: { name: '비취의 용', desc: '푸른 숲의 생명력을 품은 용', color: '#8fe08a' },
  ice: { name: '빙결의 용', desc: '차가운 서리의 마력을 지닌 용', color: '#8fdcff' },
  ember: { name: '화염의 용', desc: '타오르는 불꽃을 다루는 용', color: '#ff9a6a' },
  pearl: { name: '진주의 용', desc: '새벽빛 진주의 기운을 두른 용', color: '#fff1d0' },
  obsidian: { name: '흑요석의 용', desc: '어둠 속 청록빛 마력을 품은 용', color: '#6fe8d6' },
};

export const STAGE_LABEL: Record<DragonStage, string> = { 1: 'Ⅰ', 2: 'Ⅱ', 3: 'Ⅲ' };
```

### I04. 궁극기 설명 (`app/src/logic/shop.ts`)
- `SHOP_ITEMS.ult.desc`: `'다음 판을\nULT ×1로 시작'` → `'입장할 때 선택\nULT ×1로 시작'`. 가격·제목·쉴드는 그대로.

### I05. 알 깨기 계산 (`app/src/logic/summonFx.ts`, new)

- Related Files:
  - `app/src/logic/summonFx.ts` :: `SUMMON_FX`, `EggShard`, `EggBreak`, `buildEggBreak`, `ShardLaunch`, `shardLaunch`, `shardPose`, `polygonArea` — new
  - `app/src/logic/playerHitbox.ts` :: `Vec` — read-only (`{ x: number; y: number }` 타입 재사용)

```ts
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
    alpha: t < life * 0.55 ? 1 : Math.max(0, 1 - (t - life * 0.55) / (life * 0.45)),
  };
}
```

#### 함정
- `buildEggBreak`의 `edges` 맵 키 순서는 넣은 순서다. 같은 입력이면 결과가 항상 같아야 한다(테스트가 두 번 불러 비교). `Math.random`을 쓰지 말 것.
- 다각형은 바깥 테두리(직선)가 텍스처 경계라 조각의 투명한 모서리가 생긴다. 정상이다(알 모양 밖은 alpha 0).

### I06. 유닛 테스트

- Related Files:
  - `app/test/logic/skins.test.ts` — modify (전체 갱신)
  - `app/test/logic/gacha.test.ts` — modify
  - `app/test/logic/summonFx.test.ts` — new
  - `app/test/logic/shop.test.ts` — read-only (desc는 검사 안 함)
  - `app/test/config/dragons.test.ts` — new

#### Details
- 공통 `memStorage`는 기존 파일의 것을 그대로 쓴다. `const ones = { violet: 1, jade: 1, ice: 1, ember: 1, pearl: 1, obsidian: 1 }` 같은 도우미 가능.
- skins.test.ts:
  - 빈 저장·망가진 JSON·`null` → `{ equipped: 'violet', pulls: 모두 0, stage: 모두 1 }`.
  - 옛 모양 `{"equipped":"jade","pulls":{"jade":1}}` → equipped jade, pulls.jade 1, pulls.violet 0, stage 모두 1.
  - `{"equipped":"jade","pulls":{"jade":0}}` → equipped violet.
  - 망가진 값: `pulls: {"jade":2,"ice":-1,"ember":"3"}` → jade 2, ice 0, ember 0.
  - 단계 제한: `{"equipped":"jade","pulls":{"jade":3},"stage":{"jade":3,"ice":2,"violet":"2"}}` → stage.jade 2(3마리라 Ⅲ 불가 → 열린 최고 Ⅱ), stage.ice 1(미보유), stage.violet 1(문자열).
  - `skinCopies`: violet 기본 1, violet pulls 2 → 3. `stageForCopies`: 0→0, 1→1, 2→1, 3→2, 7→2, 8→3, 99→3.
  - `nextStage`: 1마리 → `{ stage: 2, copies: 3 }`, 3마리 → `{ stage: 3, copies: 8 }`, 8마리 → null.
  - 장착: `equipSkin({ skin: 'ice' })` 미보유 → false, 저장 안 됨. `addSkinPull('ice')` → `equipSkin({ skin: 'ice' })` true, `equippedLook` → `{ skin: 'ice', stage: 1 }`. `equipSkin({ skin: 'ice', stage: 2 })` → false(1마리). pull 2번 더(3마리) → `equipSkin({ skin: 'ice', stage: 2 })` true → `equippedLook` `{ice, 2}`. 다시 `equipSkin({ skin: 'ice', stage: 1 })` true(낮은 단계 선택 가능).
  - 보라: `addSkinPull('violet')` 2번 → copies 3, `maxStage` 2, `equipSkin({ skin: 'violet', stage: 2 })` true.
  - `addSkinPull`은 고른 단계를 바꾸지 않는다: ice 2단계 장착 상태에서 pull 5번(8마리) → stage.ice 여전히 2.
- gacha.test.ts:
  - `GACHA.price === 500`, weights `{ miss: 30, shield: 35, ult: 20, dragon: 15 }`, 합 100.
  - 띠 경계(경계값 그대로 쓰지 말 것: `0.3 * 100 === 30.000000000000004` 같은 오차):
    - `0` → miss, `0.2999` → miss
    - `0.3001` → shield, `0.6499` → shield
    - `0.6501` → ult, `0.8499` → ult
    - `0.8501` 다음 `0` → violet, 다음 `0.2` → jade(`floor(0.2*6)=1`), 다음 `0.99` → obsidian
    - `1` 다음 `1` → obsidian
  - 시드 고정 의사난수 100 000회(기존 테스트의 `x * 48271 % 2147483647`):
    - 꽝 0.30 ± 0.01, 쉴드 0.35 ± 0.01, 궁극기 0.20 ± 0.01, 용 합계 0.15 ± 0.01
    - 6종 각각 0.025 ± 0.004
  - `pullGacha`:
    - 499코인 → `{ ok: false, reason: 'coins', coins: 499 }`, 아무것도 안 바뀜.
    - 1000코인 + `seq(0.5)` → shield, coins 500, `dragon: null`, shield 1. 한 번 더 → shield 2.
    - 새 용: 1000코인 + `seq(0.9, 0.5)` → `{ prize: { kind: 'dragon', skin: 'ember' }, dragon: { copies: 1, stage: 1, evolved: false, isNew: true } }` (`floor(0.5*6)=3` → ember). 코인 500.
    - 진화: 저장 `{"pulls":{"jade":2}}` + 코인 500 + `seq(0.9, 0.2)` → `dragon: { copies: 3, stage: 2, evolved: true, isNew: false }`.
    - 보라: `seq(0.9, 0)` → `dragon: { copies: 2, stage: 1, evolved: false, isNew: false }`.
- summonFx.test.ts:
  - `const egg = buildEggBreak(296, 332)`:
    - 조각 20개(4×5).
    - 넓이 합 = 296 × 332(오차 1e-6).
    - 두 번 부르면 `toEqual`.
  - 균열 선분: `cracks.length === 31 * 3`. 안쪽 모서리 = 가로 4×4 + 세로 3×5 = 31개이고 각각 3조각이다. 모든 선분의 두 끝점이 서로 다른 두 조각의 꼭짓점 목록에 함께 들어 있다(공유 모서리).
  - 균열 정렬: 첫 선분 중점이 원점(162.8, 126.16)에 마지막 선분보다 가깝다.
  - `shardLaunch` 20개 모두 `(vx, vy + 160)`이 `(centroid - (148, 182.6))`과 같은 방향(내적 > 0). 다시 불러도 같다.
  - `shardPose`:
    - 0ms → `{ dx: 0, dy: 0, angle: 0, alpha: 1 }`
    - `SUMMON_FX.shardMs` → alpha 0
    - 중간(400ms) → alpha 1
  - 시간표 순서: `appearMs < crackAtMs[0] < crackAtMs[1] < crackAtMs[2] < breakAtMs < revealAtMs < doneAtMs`, 그리고 균열은 가속 뒤: `crackAtMs[0] >= appearMs + slowSwings * slowSwingMs`(요청 순서 "흔들림 → 가속 → 균열").
  - `appearMs + slowSwings*slowSwingMs + fastSwings*fastSwingMs <= breakAtMs`, `fastSwingMs < slowSwingMs`, `fastDeg > slowDeg`.
- dragons.test.ts: `SKIN_IDS` 6종 모두 이름·설명이 비어 있지 않고 이름이 서로 다르다. `STAGE_LABEL`은 Ⅰ/Ⅱ/Ⅲ.

### I07. 다른 테스트·화면 영향 확인
- `test/config/skins.test.ts`는 `NEW_SKINS`·`SKIN_IDS`만 써서 그대로 통과해야 한다.
- 지금 `ShopScene`은 이 Task에서 손대지 않는다(T04가 교체). tsc가 통과해야 한다.
- e2e `shop.mjs`·`skins.mjs`는 이 Task로 깨지지 않는다(저장 모양 호환). T02에서는 e2e를 돌리지 않아도 되지만, 돌리면 통과해야 한다.

## Acceptance Criteria
- [x] `npx tsc --noEmit`, `npx vitest run` 모두 통과(새 테스트 포함).
- [x] 옛 저장값이 그대로 읽힌다(jade 1마리 → jade Ⅰ).
- [x] 추첨 비율이 30/35/20/15, 용 6종 균등.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.

## Commit Message
```text
feat(shop): dragon stages, new summon odds and the egg-break math

Plan: 2026-12-18-dragon-shop
Phase: P01-dragon-shop
Task: T02-shop-logic

- skins.ts counts copies of all six dragons (violet starts with one) and
  remembers the chosen stage: 3 copies open stage II, 8 open stage III
- The summon draws miss 30 / shield 35 / ultimate 20 / dragon 15, the six
  dragons evenly, and reports new dragons and evolutions
- summonFx.ts plans the egg timeline, cracks, shards and their flight
- Dragon names for the shop; the ultimate card says it is chosen at entry
```

## 실행 중 바뀐 점
- `shardPose`의 alpha: 수명 끝(`t >= life`)에서 정확히 0을 돌려주게 함(부동소수 오차 1e-16 방지). 테스트의 0ms 비교는 `-0`(왼쪽으로 나는 조각) 때문에 근사 비교.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
