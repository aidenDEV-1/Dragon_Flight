# Task: T01 진화 3택 삭제 — Lv22 궁극기 증강 자동 적용, 이동 속도 ×1.2

## Status: done

## Goal
P로 Lv21에서 Lv22가 되면 진화 카드 창 없이 바로 Lv22가 된다. 이때 세 가지가 일어난다.
- 궁극기 증강이 적용된다. 사용권 +1, 충전 ×1.5, 적 탄 제거, Lv23 ×2, Lv24 ×2.5와 금빛 파동이 붙는다.
- 이동 속도가 ×1.2가 되고 이후 그대로 유지된다.
- `궁극기 증강!` 팝업이 뜬다.

펫·광선 진화와 관련 코드는 모두 지운다. 사용자 요청: "22~24는 궁극기 증강, 이동속도 증가(이때 한번 증가 후 그 속도 유지)으로 대체".

## Decision Summary
- [결정 D01·D02·D03](../../../decisions/2026-12-09-late-levels.md).
- 선행 상태: sheet-breath T01~T04, finale-caps T01~T03이 끝난 코드에서 시작한다.
  - `weapon.ts`에는 다음이 있다.
    - `Evolution` 타입, `BEAMS`
    - `buildEvolvedSpec(lv, evolution)`: 맨 앞에 `LATE_BASE_LEVEL`(24) 분기가 있고, 펫 줄은 `petShots: PET_EVOLUTION_LEFT_SHOTS, pet2Shots: lv - 19` 형태다.
    - `PET_EVOLUTION_LEFT_SHOTS`, `MAX_POWER_LEVEL = 32`
  - `e2e/lib.mjs` start에는 `s.run.evolution = 'pet'`과 `s.finaleOn = false`가 있다.
- Lv25~32는 finale-caps의 임시 규칙(Lv24 무기 + 피해 4%/레벨)을 그대로 둔다. T03에서 날개 브레스로 바꾼다.
- `COLORS.pet`은 대시 잔상 색(`spawnDashGhost`)으로 계속 쓰므로 지우지 않는다.

## Implementation

### I01. 무기 규칙에서 진화 분기 제거
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `Evolution`(삭제), `WeaponSpec`, `BEAM_SPEED`(삭제), `PET_EVOLUTION_LEFT_SHOTS`(삭제), `BEAMS`(삭제), `buildSpec`, `buildEvolvedSpec` → `buildLateSpec`, `getWeaponSpec`; modify

#### Details
- `BulletLook`에서 `| 'beam8' | 'beam11' | 'beam14'`을 지운다.
- `/** Lv22+ branch ... */ export type Evolution = ...` 두 줄을 지운다.
- `WeaponSpec`
  - `petShots`, `pet2Shots` 필드와 주석을 지운다.
  - `speed` 주석: `/** bullet speed px/s (PLAYER_BULLET_SPEED unless the beam evolution) */` → `/** bullet speed px/s */`
- 삭제할 상수: `export const BEAM_SPEED = 900; // px/s`, `PET_EVOLUTION_LEFT_SHOTS`(주석 포함), `const BEAMS ...` 블록.
- `EVOLUTION_LEVEL` 위에 주석을 단다.
  ```ts
  /** Lv22: the ult evolution starts (ult boost + move speed, app/src/logic/evolution.ts); Lv22-24 keep the Lv21 weapon */
  export const EVOLUTION_LEVEL = 22;
  ```
- `buildSpec`
  - `const base = { intervalMs, petShots: 0, speed: PLAYER_BULLET_SPEED, pet2Shots: 0 };` → `const base = { intervalMs, speed: PLAYER_BULLET_SPEED };`
  - Lv17~21 return에서 `petShots: 0, // no pet ...`와 `pet2Shots: 0,` 줄을 지운다.
- `buildEvolvedSpec` 함수 전체를 아래로 바꾼다. `LATE_BASE_LEVEL`·`LATE_DAMAGE_STEP` 상수와 그 주석은 그대로 둔다.
  ```ts
  /** Lv22-24 keep the Lv21 weapon (the ult evolution grows instead); Lv25-32 provisional: damage +4% per level over Lv24. */
  function buildLateSpec(lv: number): WeaponSpec {
    const base = buildSpec(21);
    if (lv <= LATE_BASE_LEVEL) return base;
    return { ...base, damage: Math.round(base.damage * (1 + LATE_DAMAGE_STEP * (lv - LATE_BASE_LEVEL)) * 100) / 100 };
  }

  const cache = new Map<number, WeaponSpec>();

  /** Memoized per level so firing does not allocate. */
  export function getWeaponSpec(level: number): WeaponSpec {
    const lv = clampLevel(level);
    let spec = cache.get(lv);
    if (!spec) {
      spec = lv <= 21 ? buildSpec(lv) : buildLateSpec(lv);
      cache.set(lv, spec);
    }
    return spec;
  }
  ```
  - 기존 `const cache = new Map<string, WeaponSpec>();`와 기존 `getWeaponSpec`은 위 코드로 대체된다.
- `fireIntervalMs`·`nextPowerLevel`은 그대로 둔다.
- 마지막 확인:
  ```bash
  grep -n "evolution\|Evolution\|petShots\|pet2Shots\|BEAM\|beam" app/src/logic/weapon.ts
  ```
  `EVOLUTION_LEVEL`과 그 주석 말고는 남지 않아야 한다.

### I02. 궁극기 증강 규칙(레벨만으로)과 이동 속도
- Related Files:
  - `app/src/logic/evolution.ts`: 파일 전체 교체; modify

#### Details
파일 전체를 아래로 바꾼다. `EvolutionCard`와 `EVOLUTION_CARDS`는 사라진다.
```ts
// Pure rules: must not import phaser.
import { EVOLUTION_LEVEL } from './weapon';

/**
 * Lv22+: the ult evolution is applied on its own (no choice). Lv22 / 23 / 24 are its steps;
 * Lv25-32 keep the Lv24 step.
 */
export const ULT_FINAL_LEVEL = 24;
export const ULT_FINAL_BOSS_RATIO = 0.15;
/** Lv22+: move speed x1.2, raised once and kept (dash speed unchanged) */
export const MOVE_SPEED_BOOST = 1.2;
/** popup when Lv22 is reached */
export const EVOLUTION_FLASH = '궁극기 증강!';

/** Ultimate gauge gain multiplier: x1.5 / x2 / x2.5 from Lv22 / 23 / 24. */
export function ultChargeMultiplier(level: number): number {
  if (level >= ULT_FINAL_LEVEL) return 2.5;
  if (level >= EVOLUTION_LEVEL + 1) return 2;
  if (level >= EVOLUTION_LEVEL) return 1.5;
  return 1;
}

export function ultClearsBullets(level: number): boolean {
  return level >= EVOLUTION_LEVEL;
}

/** Lv24+: golden 5-ring wave, golden flash, bigger boss damage. */
export function isUltFinal(level: number): boolean {
  return level >= ULT_FINAL_LEVEL;
}

export function moveSpeedMultiplier(level: number): number {
  return level >= EVOLUTION_LEVEL ? MOVE_SPEED_BOOST : 1;
}

/** true when a pickup takes the weapon from below Lv22 to Lv22+ */
export function reachedEvolution(prevLevel: number, nextLevel: number): boolean {
  return prevLevel < EVOLUTION_LEVEL && nextLevel >= EVOLUTION_LEVEL;
}

/** Top-of-screen notice when the ult evolution grows. */
export function evolutionBanner(level: number): string | null {
  if (level === EVOLUTION_LEVEL + 1) return '궁극기 충전 X2';
  if (level === ULT_FINAL_LEVEL) return '궁극기 최종 진화';
  return null;
}
```
- NaN 레벨이면 `>=` 비교가 모두 false라 배율 1, 효과 없음이 된다. 따로 처리하지 않는다.
- `weapon.ts`는 `evolution.ts`를 import하지 않으므로 순환 import가 생기지 않는다.

### I03. 실행 상태
- Related Files:
  - `app/src/logic/runState.ts` :: `RunState.evolution`(삭제), `createRunState`, import; modify

#### Details
- `/** Lv22-24 branch chosen this run (null until the picker) */ evolution: Evolution | null;` 두 줄을 지운다.
- `createRunState`의 `evolution: null,`을 지운다.
- import `import { type Evolution, MIN_POWER_LEVEL } from './weapon';` → `import { MIN_POWER_LEVEL } from './weapon';`

### I04. 펫·광선 텍스처와 키 삭제
- Related Files:
  - `app/src/logic/pet.ts`: 삭제(delete)
  - `app/test/logic/pet.test.ts`: 삭제(delete)
  - `app/src/config/keys.ts` :: `Beam8`, `Beam11`, `Beam14`, `Pet`, `PetShot`; modify
  - `app/src/scenes/BootScene.ts` :: `beamTexture`(삭제), `TEXTURES`의 beam 3개·Pet·PetShot 항목; modify
  - `app/src/config/constants.ts` :: `COLORS.beam`; modify

#### Details
- `git rm app/src/logic/pet.ts app/test/logic/pet.test.ts`
- keys.ts에서 5줄을 지운다.
  - `Beam8: 'bullet-beam-8',`, `Beam11: 'bullet-beam-11',`, `Beam14: 'bullet-beam-14',`
  - `Pet: 'pet',`, `PetShot: 'bullet-pet-shot',`
- BootScene.ts에서 지울 것:
  - `/** Rectangular light beam (beam evolution) ... */ function beamTexture(...) {...}` 함수 전체
  - `TEXTURES`의 `beamTexture(TextureKeys.Beam8, 8),` 등 3줄
  - `key: TextureKeys.Pet` 항목 `{ ... }` 전체
  - `// pet shot: slim cyan bolt ...` 주석이 붙은 `key: TextureKeys.PetShot` 항목 전체
- constants.ts: `beam: 0x40c4ff,`를 지운다. 먼저 `grep -rn "COLORS.beam" app/src app/test`로 GameScene 두 곳(아래 I05에서 지움) 말고 사용처가 없는지 확인한다. `pet: 0x80deea`는 남긴다(대시 잔상).

### I05. GameScene: 진화 창·펫 제거, 레벨 기반 궁극기, 이동 속도
- Related Files:
  - `app/src/scenes/GameScene.ts`: 아래 심볼들; modify

#### Details
- **import**
  - weapon import에서 `type Evolution`과 `EVOLUTION_LEVEL`을 뺀다. 남은 import 예: `type BulletLook, CRESCENT_SPACING_PX, fireIntervalMs, getWeaponSpec, LEAF_OFFSETS_PX, MAX_POWER_LEVEL`. 다른 곳에서 `EVOLUTION_LEVEL`을 쓰면 남긴다. tsc 미사용 경고 기준으로 판단한다.
  - evolution import를 바꾼다.
    ```ts
    import { EVOLUTION_FLASH, evolutionBanner, isUltFinal, moveSpeedMultiplier, reachedEvolution, ULT_FINAL_BOSS_RATIO, ultChargeMultiplier, ultClearsBullets } from '../logic/evolution';
    ```
  - `import { PET, petFollow, petLineOffsets } from '../logic/pet';` 줄을 지운다.
- **상수**
  - `const PLAYER_BULLET_POOL = 300; // Lv21: 5 lines + pet missiles` → `const PLAYER_BULLET_POOL = 300; // Lv25+: 5 lines + 2 wings, rapid fire included`
  - `BULLET_TEXTURES`에서 `beam8`, `beam11`, `beam14` 3줄을 지운다.
  - `SPARK_COLORS`: `[COLORS.playerBullet, COLORS.pet, COLORS.beam, COLORS.leaf, ...]` → `[COLORS.playerBullet, COLORS.leaf, ...]`
    - 주석 `(bolts, pet missiles, each crescent level)` → `(bolts, leaves, each breath level)`
- **필드**: `pet`, `nextPetVolleyAtMs`, `pet2`, `nextPet2VolleyAtMs`, `evolutionPicking`, `evoLayer`를 주석과 함께 지운다.
- **create()**
  - `this.pet = this.add.image(...)`부터 `this.nextPet2VolleyAtMs = 0;`까지 4줄을 지운다.
  - `this.evolutionPicking = false;`부터 `this.evoLayer = this.add.container(...)...;`까지 진화 카드 블록 전체를 지운다.
  - `// evolution cards: 1 / 2 / 3 pick ...` 주석과 `(['ONE', 'TWO', 'THREE'] as const).forEach(...)` 블록을 지운다.
  - 지운 뒤 `RENDER_SCALE`, `TextureKeys.PowerupUlt` 등이 미사용이 되는지 tsc로 확인한다(다른 곳에서 쓰면 남는다).
- **`evolutionPicking` 가드 제거**: `grep -n evolutionPicking app/src/scenes/GameScene.ts`가 0건이 될 때까지 아래를 고친다.
  - `useUltimate`, `useShopShield`, `useDash`: `|| this.evolutionPicking` 조각을 지운다.
  - `update()`: `if (this.evolutionPicking) return; // world frozen while choosing` 줄을 지운다.
  - `onPlayerGetPowerup`: `if (!powerup.active || this.evolutionPicking) return;` → `if (!powerup.active) return;`
  - `endRun`: `this.evolutionPicking = false;`와 `this.evoLayer.setVisible(false);`를 지운다.
- **useUltimate**: 아래 부분을 바꾼다.
  ```ts
  const evo = this.run.evolution;
  const lv = this.run.powerLevel;
  const final = isUltFinal(evo, lv);
  if (ultClearsBullets(evo, lv)) {
  ```
  →
  ```ts
  const lv = this.run.powerLevel;
  const final = isUltFinal(lv);
  if (ultClearsBullets(lv)) {
  ```
- **`ultChargeMultiplier(this.run.evolution, this.run.powerLevel)` 3곳**(update의 시간 충전, 보스 명중, 처치): 모두 `ultChargeMultiplier(this.run.powerLevel)`로 바꾼다.
- **update()**: `this.updatePet(dt);` 줄을 지운다.
- **updateMovement()** 마지막 줄을 바꾼다.
  ```ts
  const k = moveSpeedMultiplier(this.run.powerLevel); // Lv22+: x1.2, kept
  this.player.setVelocity(x * PLAYER_SPEED_X * k, y * PLAYER_SPEED_Y * k);
  ```
  - 대시 분기(`DASH_SPEED_X`)는 건드리지 않는다.
- **fireWeapon()**
  - `getWeaponSpec(this.run.powerLevel, this.run.evolution)` → `getWeaponSpec(this.run.powerLevel)`
  - color 줄을 바꾼다.
    ```ts
    const color = isCrescentLook(spec.look) ? CRESCENT_STYLES[spec.look].color : COLORS.playerBullet;
    ```
  - hitbox 주석 `(and clears isCircle from pooled pet shots)` → `(and clears any old circle body)`
  - else 분기 주석 `// beams` → `// fallback: whole sprite`
  - `bullet.setData('pet', false);` 줄을 지운다.
- **삭제할 메서드**: `updatePet`, `updateOnePet`, `firePetVolley`(주석 포함).
- **onPlayerGetPowerup**: `applyPowerup(...)` 호출 뒤부터 함수 끝까지를 아래로 바꾼다. 앞의 상한 안전망(`capped`) 분기와 `applyPowerup` 호출은 그대로 둔다.
  ```ts
    this.run.rapidFireUntilMs = result.rapidFireUntilMs;
    this.run.health = result.health;
    this.run.ultCharges = result.ultCharges;
    const prevLevel = this.run.powerLevel;
    this.run.powerLevel = result.powerLevel;
    if (reachedEvolution(prevLevel, result.powerLevel)) {
      this.run.ultCharges += 1; // ult evolution: one stored use right away
      this.hud.flash(EVOLUTION_FLASH);
      return;
    }
    this.hud.flash(result.message);
    const banner = result.powerLevel > prevLevel ? evolutionBanner(result.powerLevel) : null;
    if (banner) this.hud.banner(banner, this.run.elapsedMs);
  }
  ```
  - 기존 `needsChoice` 계산과 `openEvolutionPicker()` 분기는 없어진다.
- **삭제할 메서드**: `openEvolutionPicker`, `chooseEvolution`(주석 포함).
- 최종 확인:
  ```bash
  grep -n "evolution\b\|Evolution(\|evoLayer\|pet\b\|pet2\|Pet\|beam8\|Beam" app/src/scenes/GameScene.ts
  ```
  남아도 되는 것은 `COLORS.pet`(대시 잔상), `evolutionBanner`, `EVOLUTION_FLASH`, `reachedEvolution`, 보스·저격 레이저의 `beam`(hazards)뿐이다.

### I06. 단위 테스트
- Related Files:
  - `app/test/logic/evolution.test.ts`: 전체 교체; modify
  - `app/test/logic/weapon.test.ts`; modify

#### Details
- `evolution.test.ts` 전체:
  ```ts
  import { describe, expect, it } from 'vitest';
  import {
    EVOLUTION_FLASH, evolutionBanner, isUltFinal, MOVE_SPEED_BOOST, moveSpeedMultiplier, reachedEvolution, ultChargeMultiplier, ultClearsBullets,
  } from '../../src/logic/evolution';

  describe('ult evolution (automatic from Lv22)', () => {
    it('multiplies the gauge gain x1.5 / x2 / x2.5 from Lv22 / 23 / 24, kept after', () => {
      expect(ultChargeMultiplier(21)).toBe(1);
      expect(ultChargeMultiplier(22)).toBe(1.5);
      expect(ultChargeMultiplier(23)).toBe(2);
      expect(ultChargeMultiplier(24)).toBe(2.5);
      expect(ultChargeMultiplier(32)).toBe(2.5);
    });

    it('clears bullets from Lv22 and goes final from Lv24', () => {
      expect(ultClearsBullets(21)).toBe(false);
      expect(ultClearsBullets(22)).toBe(true);
      expect(isUltFinal(23)).toBe(false);
      expect(isUltFinal(24)).toBe(true);
      expect(isUltFinal(32)).toBe(true);
    });

    it('raises move speed once at Lv22 and keeps it', () => {
      expect(MOVE_SPEED_BOOST).toBe(1.2);
      expect(moveSpeedMultiplier(21)).toBe(1);
      for (const lv of [22, 24, 25, 32]) expect(moveSpeedMultiplier(lv)).toBe(1.2);
    });

    it('detects crossing into Lv22 only', () => {
      expect(reachedEvolution(21, 22)).toBe(true);
      expect(reachedEvolution(22, 23)).toBe(false);
      expect(reachedEvolution(20, 21)).toBe(false);
      expect(EVOLUTION_FLASH).toBe('궁극기 증강!');
    });

    it('shows notices at Lv23/24 only', () => {
      expect(evolutionBanner(22)).toBeNull();
      expect(evolutionBanner(23)).toBe('궁극기 충전 X2');
      expect(evolutionBanner(24)).toBe('궁극기 최종 진화');
      expect(evolutionBanner(25)).toBeNull();
    });
  });
  ```
- `weapon.test.ts`
  - 모든 `getWeaponSpec(x, '<evo>')` 호출에서 두 번째 인자를 지우거나, 그 테스트를 지운다.
    - 확인: `grep -n "'pet'\|'beam'\|'ult'\|petShots\|pet2Shots\|BEAM" app/test/logic/weapon.test.ts`
  - 오프셋 테스트의 `getWeaponSpec(22, 'pet').shots...toEqual([-44, -22, 0, 22, 44])`(sheet-breath T03이 바꾼 줄) → `getWeaponSpec(22).shots.map((s) => s.offsetX)`
  - 지울 것:
    - `it('has no pet before the Lv22 pet evolution', ...)`(sheet-breath T04)
    - `describe('Lv22-24 evolutions', ...)` 블록 전체(beam·pet·cache·beam firepower 테스트)
  - 그 자리에 추가한다.
    ```ts
    describe('Lv22-24 (ult evolution)', () => {
      it('keep the Lv21 weapon: the ult evolution grows instead', () => {
        for (const lv of [22, 23, 24]) expect(getWeaponSpec(lv)).toEqual(getWeaponSpec(21));
      });
      it('caches one spec per level', () => {
        expect(getWeaponSpec(23)).toBe(getWeaponSpec(23));
      });
    });
    ```
  - finale-caps T01이 넣은 `it('Lv25-32 keep the Lv24 weapon of each evolution with +4% damage per level (provisional)', ...)`를 바꾼다.
    - 이름: `'Lv25-32 keep the Lv24 weapon with +4% damage per level (provisional)'`
    - `for (const evo of ['pet', 'beam', 'ult'] as const) { ... }` 루프를 벗기고 본문을 한 번만 돈다.
    - `getWeaponSpec(24, evo)` → `getWeaponSpec(24)`, `getWeaponSpec(lv, evo)` → `getWeaponSpec(lv)`
    - `petShots`·`pet2Shots` 비교 두 줄을 지운다.

### I07. e2e
- Related Files:
  - `app/e2e/lib.mjs`, `app/e2e/weapon-powerups.mjs`, `app/e2e/ultimate.mjs`, `app/e2e/combat.mjs`; modify

#### Details
- **lib.mjs** `start()`의 evaluate에서 `s.run.evolution = 'pet';`을 지운다.
- **weapon-powerups.mjs**
  - (a) sheet-breath T04가 넣은 펫 블록을 지운다.
    - 범위: `// no pet before the pet evolution (the Lv17-21 pet was removed)`부터 `t.check('pet shots fly straight up even with an enemy to the side', ...)`까지
    - 지운 자리에 아래 이동 속도 검사를 넣는다.
    ```js
    // Lv22+: move speed x1.2 (horizontal 450 -> 540), kept after
    const speedAt = async (lv) => {
      await t.game((s) => { s.run.powerLevel = lv; s.player.setPosition(200, 650); return 1; });
      await t.page.keyboard.down('ArrowRight');
      await t.sleep(120);
      const vx = await t.game((s) => Math.round(s.player.body.velocity.x));
      await t.page.keyboard.up('ArrowRight');
      return vx;
    };
    const v21 = await speedAt(21);
    const v22 = await speedAt(22);
    const v32 = await speedAt(32);
    t.check('move speed x1.2 from Lv22 and kept (450 -> 540)', v21 === 450 && v22 === 540 && v32 === 540, { v21, v22, v32 });
    ```
  - (b) 진화 카드 블록 두 개를 하나로 바꾼다.
    - 범위: `// evolution picker: Lv21 + P opens three cards; ...`부터 `await t.game((s) => { s.run.evolution = 'pet'; return 1; });`까지(마우스 클릭·키 3 검사 포함)
    ```js
    // Lv21 + P: straight to Lv22 with the ult evolution (no cards): +1 stored ult, '궁극기 증강!' popup, game keeps running
    await t.game((s) => {
      s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
      s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
      const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
      return 1;
    });
    await t.sleep(400);
    const evo0 = await t.game((s) => ({ lv: s.run.powerLevel, charges: s.run.ultCharges, flash: s.hud.flashText.text, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
    await t.sleep(200);
    const evoMs = await t.game((s) => s.run.elapsedMs);
    t.check('Lv22: ult evolution applied at once (+1 ult, popup, no freeze)', evo0.lv === 22 && evo0.charges === 1 && evo0.flash === '궁극기 증강!' && !evo0.paused && evoMs > evo0.ms, { evo0, evoMs });
    ```
    - `evolution-cards.png`, `evolution-beam.png` 스크린샷은 없어진다.
  - (c) 레벨 루프의 `s.playerBullets.getChildren().filter((b) => b.active && !b.getData('pet'))` → `s.playerBullets.getChildren().filter((b) => b.active)`
  - (d) 남은 곳 확인: `grep -n "evolution\|pet\|beam\|evoLayer" app/e2e/weapon-powerups.mjs`. 주석 1행 등에 남은 진화 카드·펫 설명도 지운다.
- **ultimate.mjs**
  - `s.openEvolutionPicker(); s.chooseEvolution('ult');`가 있는 줄과 다음 검사 두 줄을 바꾼다.
    ```js
    await t.game((s) => { s.run.powerLevel = 21; s.run.ultCharges = 0; const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
    await t.sleep(400);
    const e22 = await t.game((s) => ({ lv: s.run.powerLevel, charges: s.run.ultCharges }));
    t.check('reaching Lv22 applies the ult evolution with one stored charge', e22.lv === 22 && e22.charges === 1, e22);
    ```
  - 위쪽 주석 `// ult evolution: Lv22 bonus charge, ...`는 그대로 둔다.
  - 그 뒤 Lv23·24 검사는 같은 방식(P 드롭)이라 수정하지 않는다.
- **combat.mjs**
  - `s.playerBullets.getChildren().filter((b) => b.active && !b.getData('pet')).length` → `s.playerBullets.countActive(true)`
  - check 10 줄 두 개를 바꾼다.
    ```js
    const stress = await t.game((s) => ({ boss: s.boss?.kind, bullets: s.playerBullets.countActive(true) }));
    t.check('10 FPS under max level + FINAL + dashes (avg ≥ 55, min ≥ 50)', avg >= 55 && Math.min(...fps) >= 50, { avg: avg.toFixed(1), min: Math.min(...fps), ...stress });
    ```
- 전체 확인: `grep -rn "evolution\b\|chooseEvolution\|openEvolutionPicker\|getData('pet')\|s\.pet\b\|pet2\|bullet-beam" app/e2e` → 0건

### I08. README
- Related Files:
  - `README.md` :: `- **화면**`, `- **무기**`, `- **궁극기**`; modify

#### Details
- 화면 줄: `드래곤·펫·플레이어 탄은 1.4배` → `드래곤·플레이어 탄은 1.4배`
- 무기 줄의 진화 설명을 바꾼다. 앞선 계획들이 이미 고친 문장 형태를 기준으로 한다.
  - 바꿀 범위: `→ Lv22에 진화 3장 중 하나를 ...`부터 `... Lv24 금빛 파동·보스 15%)`까지
  - 변경: `→ Lv22부터 궁극기 증강(카드 없이 자동, 무기는 Lv21 그대로): 사용권 +1·충전 ×1.5·적 탄 제거 → Lv23 충전 ×2 → Lv24 ×2.5·금빛 파동·보스 15%, Lv22부터 이동 속도 +20%(유지)`
  - Lv25~32 임시 문구(finale-caps T01)는 그대로 둔다.
- 궁극기 줄 끝에 `Lv22부터 적 탄도 지웁니다(궁극기 증강).`을 덧붙인다.

## Acceptance Criteria
- [ ] Lv21에서 P를 먹으면 창 없이 Lv22가 되고, 궁극기 사용권 +1과 `궁극기 증강!` 팝업이 뜬다.
- [ ] Lv22~24에서 궁극기 충전 ×1.5/×2/×2.5, 적 탄 제거, Lv24 금빛 파동이 기존 궁극기 진화와 같게 동작한다.
- [ ] Lv22부터 가로 이동 속도가 540px/s다. 대시는 그대로다.
- [ ] 펫과 광선이 어디에도 나오지 않는다. 진화 카드와 1·2·3 키가 없다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS(tsc 미사용 경고 없음)
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`
  - 알려진 간헐 실패는 그 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count".

## Commit Message
```text
feat(evolution): Lv22 ult evolution is automatic, +20% move speed; pet and beam removed

Plan: 2026-12-09-late-levels
Phase: P01-late-levels
Task: T01-ult-only-evolution

- reaching Lv22 applies the ult evolution at once (+1 ult, charge x1.5/x2/x2.5, bullet clear, golden wave)
- move speed x1.2 from Lv22, kept
- evolution cards, pets, beam evolution and their textures / tests removed
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: deb1456
