# Task: T04 드론 와이파이 파동(수직 아래)·드론 탄 삭제

## Status: done

## Goal
요새 드론의 공격을 "4초마다 예고 없이 기체를 향해 빠른 탄 1발"에서 "4초마다 0.5초 빛나며 모은 뒤, 자기 위치에서 수직 아래로 와이파이 모양 호 3겹(0.15초 간격)"으로 바꾼다. 드론이 너무 작고 공격이 드물어 존재를 몰랐다는 피드백을 해결한다. 쓰이지 않게 되는 드론 탄(텍스처·크기 분기·속도 상수)은 지운다.

## Decision Summary
- 결정 [D04](../../../decisions/2026-12-09-ufo-enemies.md), [D05](../../../decisions/2026-12-09-ufo-enemies.md). T01과 독립(이 Task는 공격만 바꾼다). 드론이 기체 쪽으로 회전하는 것은 그대로 둔다(결정 D03).
- 파동은 탄(스프라이트)이 아니라 **HazardLayer의 새 위험 요소 `Wave`**로 만든다(레이저·지뢰와 같은 층, 같은 게임 시간). 판정은 플레이어 사다리꼴 히트박스의 변을 촘촘히 찍어 "호 띠"에 들어가는지 본다. 호 하나당 최대 1번 피격(무적·대시·실드 처리는 기존 `damagePlayer`가 함).
- 궁극기는 적 탄만 지우므로 파동은 레이저처럼 지워지지 않는다.

## Implementation

### I01. 순수 모듈 `droneWave.ts`

- Related Files:
  - `app/src/logic/droneWave.ts` :: `DRONE_WAVE`, `waveRadius`, `pointOnWave`, `polygonHitsWave` — new
  - `app/test/logic/droneWave.test.ts` — new

#### Details
```ts
// Pure rules: must not import phaser.
import type { Vec } from './playerHitbox';

/** Fortress drone attack: charge, then wifi-like arcs straight down from the drone. */
export const DRONE_WAVE = {
  chargeMs: 500, // the drone glows this long before the first arc
  arcs: 3,
  arcGapMs: 150,
  speed: 220, // px/s, radius growth
  halfSpreadRad: (25 * Math.PI) / 180, // 50° fan
  halfThickness: 4, // 8px line
  startRadius: 10,
  maxRadius: 900, // gone once past the bottom of the 768px field
  originOffsetY: 10, // arcs start just under the drone's centre
  color: 0x76ff03,
} as const;

/** Radius of an arc that started at startMs (startRadius before that). */
export function waveRadius(startMs: number, nowMs: number): number {
  return DRONE_WAVE.startRadius + (DRONE_WAVE.speed * Math.max(0, nowMs - startMs)) / 1000;
}

/** Is (px, py) on the arc band: |distance − radius| ≤ halfThickness and within ±halfSpread of `angle`. */
export function pointOnWave(px: number, py: number, cx: number, cy: number, angle: number, radius: number): boolean {
  const dist = Math.hypot(px - cx, py - cy);
  if (Math.abs(dist - radius) > DRONE_WAVE.halfThickness) return false;
  let d = Math.atan2(py - cy, px - cx) - angle;
  d = Math.atan2(Math.sin(d), Math.cos(d)); // wrap to [-π, π]
  return Math.abs(d) <= DRONE_WAVE.halfSpreadRad;
}

/** Polygon (player hitbox) touches the arc: samples 8 points per edge (the band is thinner than the hitbox). */
export function polygonHitsWave(poly: readonly Vec[], cx: number, cy: number, angle: number, radius: number): boolean {
  const SAMPLES = 8;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    for (let s = 0; s < SAMPLES; s += 1) {
      const t = s / SAMPLES;
      if (pointOnWave(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, cx, cy, angle, radius)) return true;
    }
  }
  return false;
}
```
- 참고: 플레이어 히트박스 변 길이는 최대 약 37px(세로 26×1.4)이므로 8등분 간격 ≤ 4.6px < 띠 두께 8px → 띠를 건너뛰지 않는다.
- Test cases (`droneWave.test.ts`, 중심 (0,0), angle = π/2(아래), radius 100):
  1. `pointOnWave(0, 100, …)` true, `pointOnWave(0, 103, …)` true, `pointOnWave(0, 110, …)` false.
  2. 호 각도: 반지름 100, 아래에서 20° 벗어난 점 `(100*Math.cos(π/2+20°), 100*Math.sin(π/2+20°))` true, 30° 벗어난 점 false, 위쪽 `(0, -100)` false.
  3. `polygonHitsWave` 정사각형 `[(-10,90),(10,90),(10,110),(-10,110)]` → true(꼭짓점은 모두 띠 밖, 변 위 점이 띠 안). `[(-10,190),(10,190),(10,210),(-10,210)]` → false.
  4. `waveRadius(1000, 2000) === 230`, `waveRadius(1000, 500) === 10`.
  5. 한 번 공격의 길이: `DRONE_WAVE.chargeMs + (DRONE_WAVE.arcs - 1) * DRONE_WAVE.arcGapMs === 800`.

### I02. HazardLayer에 `Wave` 추가

- Related Files:
  - `app/src/entities/hazards.ts` :: `Wave`, `HazardLayer.waves`, `addWave`, `update` — modify

#### Details
- 타입·필드:
  ```ts
  interface Wave {
    x: number;
    y: number;
    angle: number;
    /** game time the arc leaves the drone; before that it is charging/queued and follows the owner */
    startMs: number;
    /** only the first arc of a volley draws the charge glow from this time (null = no glow) */
    glowFromMs: number | null;
    hit: boolean;
    /** owner check: a queued arc is cancelled if the drone dies first; a launched arc keeps going */
    alive?: () => boolean;
    /** owner position while queued */
    follow?: () => { x: number; y: number };
  }
  private waves: Wave[] = [];

  addWave(startMs: number, angle: number, alive?: () => boolean, follow?: () => { x: number; y: number }, glowFromMs: number | null = null): void {
    const p = follow?.() ?? { x: 0, y: 0 };
    this.waves.push({ x: p.x, y: p.y, angle, startMs, glowFromMs, hit: false, alive, follow });
  }
  ```
- `update` 시그니처에 5번째 인자를 **선택 인자**로 추가(기존 호출 순서 유지):
  ```ts
  update(nowMs, player, beamHitsPlayer, onPlayerHit, waveHitsPlayer?: (cx: number, cy: number, angle: number, radius: number) => boolean): void
  ```
- `update` 처리(지뢰 처리 뒤, `this.g.clear()` 앞):
  ```ts
  this.waves = this.waves.filter((w) => (nowMs >= w.startMs || (w.alive?.() ?? true)) && waveRadius(w.startMs, nowMs) <= DRONE_WAVE.maxRadius);
  for (const w of this.waves) {
    if (nowMs < w.startMs) {
      if (w.follow) { const p = w.follow(); w.x = p.x; w.y = p.y; }
      continue;
    }
    if (!w.hit && waveHitsPlayer?.(w.x, w.y, w.angle, waveRadius(w.startMs, nowMs))) {
      w.hit = true; // one hit per arc
      onPlayerHit();
    }
  }
  ```
- 그리기(빔 그리기 뒤):
  ```ts
  for (const w of this.waves) {
    if (nowMs < w.startMs) {
      if (w.glowFromMs === null || nowMs < w.glowFromMs) continue;
      const p = (nowMs - w.glowFromMs) / Math.max(1, w.startMs - w.glowFromMs); // 0 → 1
      this.g.fillStyle(DRONE_WAVE.color, 0.25 + 0.5 * p);
      this.g.fillCircle(w.x, w.y, 6 + 8 * p);
      continue;
    }
    const r = waveRadius(w.startMs, nowMs);
    const a0 = w.angle - DRONE_WAVE.halfSpreadRad;
    const a1 = w.angle + DRONE_WAVE.halfSpreadRad;
    this.g.lineStyle(DRONE_WAVE.halfThickness * 2, DRONE_WAVE.color, 0.85);
    this.g.beginPath(); this.g.arc(w.x, w.y, r, a0, a1); this.g.strokePath();
    this.g.lineStyle(2, 0xffffff, 0.9);
    this.g.beginPath(); this.g.arc(w.x, w.y, r, a0, a1); this.g.strokePath();
  }
  ```
- import: `import { DRONE_WAVE, waveRadius } from '../logic/droneWave';`

### I03. 드론이 파동을 쏘게 바꾸기

- Related Files:
  - `app/src/entities/drones.ts` :: `updateDrone` — modify
  - `app/src/logic/drones.ts` :: `DRONE.bulletSpeed` 삭제 — modify
  - `app/src/scenes/GameScene.ts` :: `hazards.update(...)` 호출(현재 약 541행) — modify

#### Details
- `updateDrone` 발사 부분을 교체:
  ```ts
  const now = world.now();
  if (now >= st.nextFireAtMs) {
    // charge, then 3 wifi arcs straight down from where the drone is when each arc leaves
    const id = st.spawnId;
    const alive = () => enemy.active && getEnemyState(enemy).spawnId === id;
    const follow = () => ({ x: enemy.x, y: enemy.y + DRONE_WAVE.originOffsetY });
    for (let i = 0; i < DRONE_WAVE.arcs; i += 1) {
      world.hazards.addWave(now + DRONE_WAVE.chargeMs + i * DRONE_WAVE.arcGapMs, Math.PI / 2, alive, follow, i === 0 ? now : null);
    }
    st.nextFireAtMs = now + DRONE.fireIntervalMs;
  }
  ```
  - `const aim = angleTo(enemy, world.player);`와 `enemy.setRotation(aim - Math.PI / 2);`는 **남긴다**(드론은 계속 기체 쪽을 바라봄). 지우는 것은 `world.fireEnemyBullet(...)` 줄뿐이다.
  - 함수 주석: "Follows its slot beside the fortress and turns toward the ship; every 4s it glows 0.5s, then sends 3 wifi arcs straight down."
  - 첫 발 시차(`droneFirstShotAt`, `staggerMs`)와 `fireIntervalMs: 4000`은 그대로.
- `DRONE.bulletSpeed: 330` 줄 삭제.
- GameScene `hazards.update` 호출에 5번째 인자 추가:
  ```ts
  this.hazards.update(now, this.player, (seg, hw) => polygonHitsBeam(this.playerHitbox(), seg, hw), () => this.damagePlayer(),
    (cx, cy, a, r) => polygonHitsWave(this.playerHitbox(), cx, cy, a, r));
  ```
  import: `import { polygonHitsWave } from '../logic/droneWave';`

### I04. 드론 탄 삭제

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `fireEnemyBullet`의 `else if (spec.size === 'drone') { … }` 분기 — 삭제; modify
  - `app/src/entities/world.ts` :: `EnemyBulletSpec.size` — `'small' | 'large' | 'meteor'`로; modify
  - `app/src/config/keys.ts` :: `EnemyBulletDrone: 'bullet-enemy-drone'` — 삭제; modify
  - `app/src/scenes/BootScene.ts` :: `TextureKeys.EnemyBulletDrone` 텍스처 항목(주석 "drone shot: slightly larger lime orb…") — 삭제; modify
- 삭제 후 `grep -rn "EnemyBulletDrone\|bullet-enemy-drone\|size: 'drone'\|bulletSpeed" src test e2e`로 남은 참조가 없는지 확인(`DRONE.bulletSpeed` 외 다른 `bulletSpeed`는 무관하면 둔다).

### I05. e2e·README

- Related Files:
  - `app/e2e/boss-fortress.mjs` — modify
  - `README.md`(루트) — modify

#### Details
- `boss-fortress.mjs` 1행 주석의 "sniper drones" → "wifi-wave drones".
- 드론 탄 확인 블록(현재 `let ds = []; for (let i = 0; i < 30 && ds.length === 0; i++) { … 'bullet-enemy-drone' … }`부터 `t.check('drones fire single magenta shots, straight', …)`까지)을 다음으로 교체:
  ```js
  // drones: glow, then wifi arcs straight down from the drone; a ship right below is hit
  await t.game((s) => {
    const d = s.enemies.getChildren().find((e) => e.active && e.getData('state').kind === 'drone');
    s.player.setPosition(d.x, Math.min(700, d.y + 160));
    d.getData('state').nextFireAtMs = s.run.elapsedMs; // fire now
    return 1;
  });
  await t.sleep(250);
  const w0 = await t.game((s) => s.hazards.waves.map((w) => ({ started: s.run.elapsedMs >= w.startMs, glow: w.glowFromMs !== null, angle: Math.round(w.angle * 100) / 100 })));
  await t.sleep(1300);
  const w1 = await t.game((s) => ({ hit: s.hazards.waves.some((w) => w.hit), launched: s.hazards.waves.filter((w) => s.run.elapsedMs >= w.startMs).length, bullets: s.enemyBullets.countActive(true) }));
  t.check('drones charge, then send 3 wifi arcs straight down that hit a ship below',
    w0.length >= 3 && w0.some((w) => w.glow) && w0.every((w) => w.angle === 1.57) && w0.filter((w) => !w.started).length >= 3
    && w1.hit && w1.bullets === 0, { w0, w1 });
  ```
  - 이 스위트는 시작 때 `invincibleUntilMs = 1e12`라 피격은 `w.hit`(판정)으로만 확인한다. 다른 드론도 4초 주기로 쏘므로 `w0.length >= 3`으로 본다. `bullets === 0`: 드론이 더는 탄을 쏘지 않는다(이 구간엔 다른 탄 소스가 없음: 자연 스폰 꺼짐, 요새 P1은 레이저만). 이 가정이 깨지면 `bullets` 조건을 빼고 `!s.enemyBullets.getChildren().some((b) => b.active && b.texture.key === 'bullet-enemy-drone')`로 바꾼다.
- README 요새 설명의 "모브는 라임색 총알을 조준선 없이 일직선으로 쏩니다." → "모브(라임색 꼬마 UFO)는 4초마다 0.5초 빛난 뒤 자기 아래로 와이파이 모양 호 3겹을 내보냅니다(부채꼴 50°, 초당 220px, 닿으면 피격)."

## Acceptance Criteria
- [ ] 요새 드론이 4초마다(드론별 시차 유지) 0.5초 라임색으로 빛난 뒤, 아래로 퍼지는 호 3겹을 0.15초 간격으로 내보낸다.
- [ ] 호에 닿으면 피격(호 하나당 1번), 호 옆(부채꼴 밖)이나 아직 안 닿은 위치는 안전하다.
- [ ] 모으는 중에 드론이나 요새가 죽으면 그 공격은 취소되고, 이미 나간 호는 화면 밖까지 퍼진다.
- [ ] 드론 탄 텍스처·크기 분기·`DRONE.bulletSpeed`가 코드에 남아 있지 않다.

## Validation
- `cd app && npx vitest run test/logic/droneWave.test.ts test/logic/drones.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(특히 boss-fortress의 새 드론 체크와 "boss death cancels pending telegraphs/beams and removes drones"), FPS ≥ 55
- 육안: `app/e2e/out/boss-fortress-drones.png` 또는 직접 플레이로 2차 보스에서 호가 와이파이처럼 보이는지.

## Commit Message
```text
feat(fortress): drones send wifi arcs straight down instead of aimed shots

Plan: 2026-12-09-ufo-enemies
Phase: P01-ufo-enemies
Task: T04-drone-wifi-wave

- Every 4s a drone glows 0.5s, then sends 3 arcs (50° fan, 220px/s) straight down
- HazardLayer.addWave: queued arcs follow and die with their drone, launched arcs
  keep going; one hit per arc against the exact player hitbox
- Remove the drone bullet texture, its size branch and DRONE.bulletSpeed
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 11fa3a0
