# Task: T02 왁뿌볼 순수 로직 + 유닛 테스트

## Status: pending

## Goal
`app/src/logic/waxball.ts`(phaser 없음)에 다음을 한 곳에 모은다. T03~T05는 이 숫자와 함수만 쓴다.
- 상수: 크기, 판정, 눌림, 왁스 조각, 압축 후 펑, 공격 4종의 시간·각도·속도
- 계산: HP에 따른 그림 섞기, 찌그러짐 배율, 공격 순서·지속시간, 부채탄 속도, 방울 위치·반짝임·분열, 파도 구간, 공 발사·튕김, 압축 배율

이 Task는 게임 화면을 바꾸지 않는다. 기존 동작도 그대로다(새 파일과 테스트만 추가).

## Decision Summary
- [D03, D04, D05](../../../decisions/2026-12-20-waxball-boss.md).
- 시간 값은 `design-assets/waxball-boss-skills/preview.html`의 시간 값을 ms로 옮겼다:
  - 부채탄: 예고 0.85s, 파편 간격 0.53s, 속도 235
  - 방울: 낙하 1.25s, 반짝임 0.9s, 분열 속도 240
  - 압착파: 납작 1.1s, 시작 1.1s, 간격 1.55s, 예고 0.95s, 속도 220, 틈 x 242·478, 반폭 75, 두께 66
- `BossPhase`는 `logic/boss.ts`의 타입을 import한다(type only). `BossKind`는 아직 바꾸지 않는다(T03).

## Implementation

### I01. `app/src/logic/waxball.ts` (new)

- Related Files:
  - `app/src/logic/waxball.ts` — new
  - `app/src/logic/boss.ts` :: `BossPhase` — read-only
  - `app/src/config/constants.ts` :: `GAME_WIDTH`(720) — read-only

#### Details
```ts
// Waxball boss (2026-12-20-waxball-boss): numbers and pure rules. Pure: must not import phaser.
import { GAME_WIDTH } from '../config/constants';
import type { BossPhase } from './boss';

export type WaxAttack = 'fan' | 'capsule' | 'press' | 'ball';

export const WAXBALL = {
  /** waxball-1..5.png are square, texture px (2x); app/scripts/prepare-sprites.py WAX_TEX */
  textureSize: 424,
  /** on-screen width of the ball art, world px */
  displayWidth: 210,
  /** hit circle around the sprite centre, world px (bullets and touching the player) */
  hitRadius: 92,
  /** world px below the centre where every attack starts (the chin) */
  mouthOffsetY: 40,
  /** slow drift around the screen centre */
  drift: { halfRange: 140, speed: 40 },
  /** extra flattening at 0% hp (scales with the lost hp ratio) */
  squash: { x: 0.06, y: 0.12 },
  /** a hit squeezes the ball for `ms` (sin bump); at most one new squeeze every `everyMs` */
  squish: { ms: 120, x: 0.06, y: 0.09, everyMs: 70 },
  /** wax chips (no blood): tiny and short so they never read as an attack */
  chips: {
    hit: 6, stage: 24, pop: 90,
    speedMin: 80, speedMax: 180, lifeMinMs: 140, lifeMaxMs: 240,
    burstSpeedMax: 520, burstLifeMs: 520, burstGravityY: 300,
  },
  /** pink, yellow, sky blue (the shell colours) */
  colors: [0xf28aa8, 0xf6c453, 0x8ec5e8],
  /** death: crushed flat for crushMs, then the pop */
  pop: {
    crushMs: 450, crushX: 1.45, crushY: 0.35, tremblePx: 3, blinkFrom: 0.6, blinkMs: 40,
    flashMs: 220, ringMs: 380, ringR: 150, pieceSpeedMul: 1.6, shakeMs: 300, shakeIntensity: 0.012,
  },
  /** the first attack after spawn / a phase change */
  firstAttackMs: 1000,
  /** pause after each attack (shrinks in later cycles: bossIntervalFactor) */
  gapMs: { P1: 1400, P2: 1000, FINAL: 700 } as Record<BossPhase, number>,
  /** attacks in turn per phase */
  rotation: {
    P1: ['fan', 'capsule'],
    P2: ['fan', 'capsule', 'press', 'ball'],
    FINAL: ['fan', 'ball', 'capsule', 'press'],
  } as Record<BossPhase, readonly WaxAttack[]>,
  /** shell fan: 5 pink lines, then volleys of 5 spinning shards (angles from straight down, + = right) */
  fan: {
    telegraphMs: 850, angles: [-0.58, -0.29, 0, 0.29, 0.58], volleys: { P1: 2, P2: 2, FINAL: 3 } as Record<BossPhase, number>,
    volleyGapMs: 530, speed: 235, spinRadPerS: 3.1, radius: 12, lineLen: 650, color: 0xee94b2,
  },
  /** wax capsule: drops dropPx below the mouth toward the player's x, hangs and blinks twice, splits */
  capsule: {
    dropPx: 170, dropMs: 1250, holdMs: 900,
    count: { P1: 1, P2: 2, FINAL: 2 } as Record<BossPhase, number>,
    pieces: { P1: 6, P2: 6, FINAL: 8 } as Record<BossPhase, number>,
    pieceSpeed: 240, radius: 18, minX: 60, maxX: GAME_WIDTH - 60, pairGap: 240,
  },
  /** two-sided press: the boss flattens, two wax waves come down, gap first on the left then on the right */
  press: {
    squashMs: 1100, squashAmt: 0.23, firstAtMs: 1100, waveGapMs: 1550, warnMs: 950,
    gaps: [242, 478], gapHalf: { P1: 75, P2: 75, FINAL: 65 } as Record<BossPhase, number>,
    speed: { P1: 220, P2: 220, FINAL: 260 } as Record<BossPhase, number>,
    height: 66, startDy: 50, warnColor: 0xffbfd3, warnAlpha: 0.1,
  },
  /** bouncing waxball: one diagonal shot toward the player's side, bounces off the side walls and grows */
  ball: {
    angleDeg: 25, speed: 300, radius0: 14, growPerS: 4, growPerBounce: 1.25, radiusMax: 44, spinRadPerS: 1.5,
    maxAlive: { P1: 0, P2: 1, FINAL: 2 } as Record<BossPhase, number>,
  },
} as const;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** sprite scale of the ball art */
export function waxballScale(): number {
  return WAXBALL.displayWidth / WAXBALL.textureSize;
}

/** drift edges (sprite x) */
export function waxDriftBounds(): { min: number; max: number } {
  return { min: GAME_WIDTH / 2 - WAXBALL.drift.halfRange, max: GAME_WIDTH / 2 + WAXBALL.drift.halfRange };
}

/**
 * The 5 stage images (0..4 = waxball-1..5) for an hp ratio: `lo` at full alpha, `hi` on top at alpha `t`.
 * 100% -> lo 0, t 0 (stage 1 alone); 75% -> lo 1, t 0; 0% -> lo 3, hi 4, t 1 (stage 5 alone).
 */
export function waxFrameBlend(hp: number, maxHp: number): { lo: 0 | 1 | 2 | 3; hi: 1 | 2 | 3 | 4; t: number } {
  const f = maxHp > 0 ? clamp01(hp / maxHp) : 0;
  const x = (1 - f) * 4;
  const lo = Math.min(3, Math.floor(x)) as 0 | 1 | 2 | 3;
  return { lo, hi: (lo + 1) as 1 | 2 | 3 | 4, t: x - lo };
}

/** hit squeeze 0 -> 1 -> 0 over squish.ms (sin bump); 0 before the hit and after */
export function squishAmount(sinceHitMs: number): number {
  const { ms } = WAXBALL.squish;
  if (!(sinceHitMs >= 0) || sinceHitMs >= ms) return 0;
  return Math.sin(Math.PI * (sinceHitMs / ms));
}

/** press attack: 0 -> squashAmt -> 0 over squashMs (sin^2); 0 outside */
export function pressSquash(sincePressMs: number): number {
  const { squashMs, squashAmt } = WAXBALL.press;
  if (!(sincePressMs >= 0) || sincePressMs >= squashMs) return 0;
  return squashAmt * Math.sin(Math.PI * (sincePressMs / squashMs)) ** 2;
}

/** scale multipliers for the drawn ball: flatter with lost hp, a hit squeeze, the press squash */
export function waxScale(hp: number, maxHp: number, squish: number, press: number): { sx: number; sy: number } {
  const d = 1 - (maxHp > 0 ? clamp01(hp / maxHp) : 0);
  const S = WAXBALL.squash;
  const Q = WAXBALL.squish;
  return {
    sx: (1 + S.x * d) * (1 + Q.x * squish) * (1 + press),
    sy: (1 - S.y * d) * (1 - Q.y * squish) * (1 - press),
  };
}

/** death crush: k = sinceMs / crushMs (Quad.easeIn); 1, 1 at the start -> crushX, crushY at the pop */
export function crushScale(sinceMs: number): { sx: number; sy: number; k: number } {
  const P = WAXBALL.pop;
  const k = clamp01(sinceMs / P.crushMs);
  const e = k * k;
  return { sx: 1 + (P.crushX - 1) * e, sy: 1 - (1 - P.crushY) * e, k };
}

/** the n-th attack of a phase (the list repeats) */
export function waxAttackAt(phase: BossPhase, index: number): WaxAttack {
  const list = WAXBALL.rotation[phase];
  const n = list.length;
  return list[((Math.trunc(index) % n) + n) % n];
}

/** how long an attack keeps the boss busy (the next one waits this + gapMs) */
export function waxAttackMs(kind: WaxAttack, phase: BossPhase): number {
  const W = WAXBALL;
  switch (kind) {
    case 'fan':
      return W.fan.telegraphMs + (W.fan.volleys[phase] - 1) * W.fan.volleyGapMs;
    case 'capsule':
      return W.capsule.dropMs + W.capsule.holdMs;
    case 'press':
      return W.press.firstAtMs + W.press.waveGapMs;
    case 'ball':
      return 300;
  }
}

/** shard velocity for a fan angle (radians from straight down, + = right) */
export function fanVelocity(angle: number, speed: number = WAXBALL.fan.speed): { vx: number; vy: number } {
  return { vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed };
}

/** capsule targets: the player's x, and for two a partner pairGap toward the centre (both clamped to the field) */
export function capsuleXs(playerX: number, count: number): number[] {
  const { minX, maxX, pairGap } = WAXBALL.capsule;
  const c = (x: number) => Math.min(maxX, Math.max(minX, x));
  const a = c(playerX);
  if (count <= 1) return [a];
  return [a, c(a < GAME_WIDTH / 2 ? a + pairGap : a - pairGap)];
}

/** capsule position while it drops (ease-out quad); done once it hangs */
export function capsuleDrop(fromX: number, fromY: number, toX: number, toY: number, sinceMs: number): { x: number; y: number; done: boolean } {
  const k = clamp01(sinceMs / WAXBALL.capsule.dropMs);
  const e = 1 - (1 - k) * (1 - k);
  return { x: fromX + (toX - fromX) * e, y: fromY + (toY - fromY) * e, done: k >= 1 };
}

/** two blinks while it hangs: sin^2(2*pi*k), 0 at the start and the end */
export function capsulePulse(sinceHoldMs: number): number {
  const k = clamp01(sinceHoldMs / WAXBALL.capsule.holdMs);
  return Math.sin(2 * Math.PI * k) ** 2;
}

/** split pieces: n evenly spaced directions, the first straight down */
export function capsulePieces(n: number, speed: number = WAXBALL.capsule.pieceSpeed): { vx: number; vy: number; angle: number }[] {
  return Array.from({ length: n }, (_, j) => {
    const angle = (j * 2 * Math.PI) / n;
    return { vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, angle };
  });
}

/** the two wave pieces beside the gap, [left, right] x ranges (empty ranges dropped) */
export function pressSegments(gapX: number, gapHalf: number): [number, number][] {
  const segs: [number, number][] = [
    [0, gapX - gapHalf],
    [gapX + gapHalf, GAME_WIDTH],
  ];
  return segs.filter(([l, r]) => r - l > 0);
}

/** the bouncing ball's first shot: angleDeg below horizontal, toward the player's side (right when equal) */
export function ballLaunch(fromX: number, playerX: number): { vx: number; vy: number } {
  const { angleDeg, speed } = WAXBALL.ball;
  const a = (angleDeg * Math.PI) / 180;
  const dir = playerX < fromX ? -1 : 1;
  return { vx: dir * Math.cos(a) * speed, vy: Math.sin(a) * speed };
}

export interface WaxBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

/** one step: move, grow, bounce off the left / right wall only (grows x growPerBounce); never leaves the side walls */
export function ballStep(b: WaxBall, dtMs: number, width: number = GAME_WIDTH): { ball: WaxBall; bounced: boolean } {
  const B = WAXBALL.ball;
  const dt = Math.max(0, dtMs) / 1000;
  let x = b.x + b.vx * dt;
  const y = b.y + b.vy * dt;
  let vx = b.vx;
  let r = Math.min(B.radiusMax, b.r + B.growPerS * dt);
  let bounced = false;
  if (x - r <= 0 && vx < 0) bounced = true;
  else if (x + r >= width && vx > 0) bounced = true;
  if (bounced) {
    vx = -vx;
    r = Math.min(B.radiusMax, r * B.growPerBounce);
  }
  x = Math.min(width - r, Math.max(r, x));
  return { ball: { x, y, vx, vy: b.vy, r }, bounced };
}
```

#### 함정
- `as const` 안의 `as Record<BossPhase, …>`: 페이즈 키로 읽을 때 타입이 넓어진다(그래서 붙였다). `rotation`의 배열은 `readonly WaxAttack[]`다.
- `waxFrameBlend`는 0%에서 `lo 3, hi 4, t 1`이다. `lo 4`가 아니다. 겹친 그림 두 장으로 언제나 그린다.
- `ballStep`은 튕긴 뒤 커진 반지름으로 x를 다시 벽 안에 넣는다. 그러지 않으면 다음 프레임에 벽에 또 닿아 두 번 튕긴다.

### I02. 유닛 테스트 `app/test/logic/waxball.test.ts` (new)
- Related Files: `app/test/logic/waxball.test.ts` — new
- 경우(`describe`별):
  - **waxFrameBlend**:
    - (350,350) → `{lo:0,hi:1,t:0}`
    - (262.5,350) → lo 1, t≈0
    - (175,350) → lo 2, t≈0
    - (43.75,350) → lo 3, t≈0.5
    - (0,350) → `{lo:3,hi:4,t:1}`
    - hp > max는 100%로 친다. max 0 → `{lo:3,hi:4,t:1}`
  - **squishAmount**:
    - −1 → 0
    - 0 → 0
    - 60 → ≈1
    - 120 → 0
    - NaN → 0
  - **pressSquash**:
    - 550 → ≈0.23
    - 0 → 0, 1100 → 0, −5 → 0
  - **waxScale**:
    - 100% hp, 0, 0 → `{sx:1, sy:1}`
    - 0% → sx 1.06, sy 0.88
    - squish 1 → sx 1.06, sy 0.91
    - press 0.23 → sx 1.23, sy 0.77(모두 100% hp)
  - **crushScale**:
    - 0 → (1, 1, k 0)
    - 450 → (1.45, 0.35, k 1)
    - 225 → sx = 1 + 0.45·0.25
    - 900 → k 1
  - **waxAttackAt**:
    - P1 [0..3] → fan, capsule, fan, capsule
    - P2 index 2 → 'press', index 3 → 'ball'
    - FINAL index 1 → 'ball'
    - 음수 index −1 → P1 'capsule'
  - **waxAttackMs**:
    - fan P1 1380, fan FINAL 1910
    - capsule 2150
    - press 2650
    - ball 300
  - **fanVelocity**:
    - 0 → (0, 235)
    - 0.29 → vx > 0, `hypot` = 235
    - 5개 각도는 좌우 대칭(vx 합 ≈ 0)
  - **capsuleXs**:
    - (100,1) → [100]
    - (10,1) → [60]
    - (100,2) → [100, 340]
    - (600,2) → [600, 360]
    - (700,2) → [660, 420]
  - **capsuleDrop**:
    - 0 → 시작점, done false
    - 1250 → 끝점, done true
    - 625 → y가 75%(ease-out: 1 − 0.25)
  - **capsulePulse**:
    - 0 → 0, 225 → ≈1, 450 → ≈0, 675 → ≈1, 900 → ≈0
  - **capsulePieces**:
    - n 6 → 6개, 첫 번째 (0, 240), 속력 모두 240
    - n 8 → 8개
  - **pressSegments**:
    - (242,75) → [[0,167],[317,720]]
    - (40,75) → [[115,720]](왼쪽 빈 구간 제거)
  - **ballLaunch**:
    - player 왼쪽 → vx < 0
    - 같거나 오른쪽 → vx > 0
    - vy > 0, 속력 300, `atan2(vy,|vx|)` = 25°
  - **ballStep**:
    - 가운데에서 100ms → r 14.4, 이동, bounced false
    - x=16, vx −300, r 14 → bounced true, vx +300, r = min(44, (14+0.4·…)·1.25), x ≥ r
    - 오른쪽 벽도 같다
    - r 43에서 튕김 → 44(상한)
    - vy와 y는 튕김과 상관없이 계속 내려간다
  - **waxDriftBounds** → {220, 500}
  - **waxballScale** → 210/424

## Acceptance Criteria
- [ ] `logic/waxball.ts`가 phaser를 import하지 않는다(`grep -n phaser app/src/logic/waxball.ts` 없음).
- [ ] 새 테스트를 포함해 vitest 전부 통과, tsc 통과.
- [ ] 게임 동작 변화 없음(어디서도 아직 import하지 않음 → `noUnusedLocals`와 무관, 모듈 export만).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.

## Commit Message
```text
feat(boss): waxball boss numbers and pure rules

Plan: 2026-12-20-waxball-boss
Phase: P01-waxball-boss
Task: T02-waxball-logic

- Stage blend over the 5 HP images, flattening, hit squeeze, death crush
- Attack order per phase and timings for the shell fan, wax capsule,
  two-sided press and the bouncing, growing waxball (with unit tests)
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
