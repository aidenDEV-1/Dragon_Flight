# Task: T01 레벨 상한 6/11/17/22/27/32, 만렙 32

## Status: done

## Goal
P 레벨 상한을 보스 단계별 6 / 11 / 17 / 22 / 27 / 32로 바꾸고, 만렙을 24에서 32로 올린다. Lv25~32는 임시 규칙으로 Lv24 무기에 피해만 레벨당 +4%를 더한다. 3차 보스전까지 성장 구간을 늘리기 위해서다.

## Decision Summary
- [결정 D01·D02·D03](../../../decisions/2026-12-08-finale-caps.md).
- 선행: `2026-12-08-sheet-breath` T01~T04 완료 상태의 코드에서 시작한다. `buildEvolvedSpec`의 펫 줄은 `{ ...base, petShots: PET_EVOLUTION_LEFT_SHOTS, pet2Shots: lv - 19 }` 형태이고, `round1`은 없다.
- 만렙에서 P를 먹으면 5초 연사 가속 규칙은 이 Task에서 그대로 둔다(T02에서 다이아로 바뀜).

## Implementation

### I01. 상한 규칙
- Related Files:
  - `app/src/logic/levelCap.ts` :: `LEVEL_CAPS`, `powerLevelCap`; modify

#### Details
```ts
/** Highest weapon level reachable through P items in each boss stage. */
export const LEVEL_CAPS = { beforeBoss1: 6, boss1Fight: 11, beforeBoss2: 17, boss2Fight: 22, beforeBoss3: 27, boss3Fight: 32 } as const;

/** Stage cap from boss progress: the next cap opens as soon as a boss appears. */
export function powerLevelCap(bossesDefeated: number, bossAlive: boolean): number {
  if (bossesDefeated <= 0) return bossAlive ? LEVEL_CAPS.boss1Fight : LEVEL_CAPS.beforeBoss1;
  if (bossesDefeated === 1) return bossAlive ? LEVEL_CAPS.boss2Fight : LEVEL_CAPS.beforeBoss2;
  if (bossesDefeated === 2) return bossAlive ? LEVEL_CAPS.boss3Fight : LEVEL_CAPS.beforeBoss3;
  return LEVEL_CAPS.boss3Fight;
}
```
- `allowPowerDrop`은 그대로 둔다.
- `boss2Onward` 키가 사라진다. 먼저 `grep -rn "boss2Onward\|LEVEL_CAPS" app/src app/test app/e2e`로 levelCap.ts 밖의 사용처가 없는지 확인한다(조사 시점에는 없음).

### I02. 만렙 32와 Lv25~32 임시 무기
- Related Files:
  - `app/src/logic/weapon.ts` :: `Evolution` 주석, `MAX_POWER_LEVEL`, `LATE_BASE_LEVEL`(new), `LATE_DAMAGE_STEP`(new), `buildEvolvedSpec`; modify

#### Details
- `/** Lv22-24 branch, ... */` → `/** Lv22+ branch, chosen once per run when the weapon first reaches EVOLUTION_LEVEL. */`
- `export const MAX_POWER_LEVEL = 24;` → `32`. 바로 아래에 추가한다.
  ```ts
  /**
   * Lv25-32 (provisional until the Lv22-32 direction is decided): the chosen evolution's Lv24 weapon,
   * damage +4% per level (Lv32 = x1.32).
   */
  export const LATE_BASE_LEVEL = 24;
  export const LATE_DAMAGE_STEP = 0.04;
  ```
- `buildEvolvedSpec(lv, evolution)` 맨 앞에 추가한다.
  ```ts
  if (lv > LATE_BASE_LEVEL) {
    const top = buildEvolvedSpec(LATE_BASE_LEVEL, evolution);
    return { ...top, damage: Math.round(top.damage * (1 + LATE_DAMAGE_STEP * (lv - LATE_BASE_LEVEL)) * 100) / 100 };
  }
  ```
  - `BEAMS[lv]`·`pet2Shots: lv - 19`는 22~24에서만 쓰이게 된다. 이 분기가 없으면 Lv25 광선이 `BEAMS[25]`(undefined)를 펼쳐 look·damage가 사라지므로 반드시 맨 앞에 둔다.
- `getWeaponSpec`·`clampLevel`·`nextPowerLevel`은 `MAX_POWER_LEVEL`을 쓰므로 수정하지 않는다.
- `evolution.ts`의 `isUlt(evo, level, 24)`(`>=` 비교)는 Lv25~32에서도 참이라 궁극기 최종 진화가 유지된다. 수정하지 않는다.

### I03. 단위 테스트
- Related Files:
  - `app/test/logic/levelCap.test.ts`; modify
  - `app/test/logic/weapon.test.ts`; modify
  - `app/test/logic/powerups.test.ts`; modify

#### Details
- levelCap.test의 `it.each` 표:
  ```ts
  [0, false, 6], [0, true, 11], [1, false, 17], [1, true, 22], [2, false, 27], [2, true, 32], [3, false, 32], [5, true, 32],
  ```
- weapon.test
  - `expect(getWeaponSpec(99)).toBe(getWeaponSpec(24));` → `getWeaponSpec(32)`
  - `it('increments up to 24'` → `'increments up to 32'`. `expect(nextPowerLevel(24)).toBe(24);` → `expect(nextPowerLevel(24)).toBe(25); expect(nextPowerLevel(32)).toBe(32);`
  - import에 `LATE_DAMAGE_STEP` 추가 후 새 테스트:
  ```ts
  it('Lv25-32 keep the Lv24 weapon of each evolution with +4% damage per level (provisional)', () => {
    expect(MAX_POWER_LEVEL).toBe(32);
    expect(LATE_DAMAGE_STEP).toBe(0.04);
    for (const evo of ['pet', 'beam', 'ult'] as const) {
      const top = getWeaponSpec(24, evo);
      for (let lv = 25; lv <= 32; lv += 1) {
        const s = getWeaponSpec(lv, evo);
        expect(s.shots).toEqual(top.shots);
        expect(s.look).toBe(top.look);
        expect(s.petShots).toBe(top.petShots);
        expect(s.pet2Shots).toBe(top.pet2Shots);
        expect(s.speed).toBe(top.speed);
        expect(s.damage).toBeCloseTo(top.damage * (1 + 0.04 * (lv - 24)), 2);
      }
    }
  });
  ```
  - 기존 `'never loses firepower'`·간격 감소 루프는 32까지 돌며 그대로 통과해야 한다.
- powerups.test: `'starts rapid fire at max level ...'`의 `target(24)` → `target(MAX_POWER_LEVEL)`, `import { MAX_POWER_LEVEL } from '../../src/logic/weapon';` 추가.

### I04. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify
  - `app/e2e/combat.mjs`; modify

#### Details
- weapon-powerups.mjs
  - `s.run.powerLevel = 24; s.run.spawnAccumulatorMs = 0; return 1; }); // back to max for the pickup checks` → `s.run.powerLevel = 32;`
  - P 상한 블록(주석 `// P level caps: Lv8 before the first boss; ...`):
    - 주석 → `// P level caps: Lv6 before the first boss; falling P count toward the cap; the extra P becomes one coin`
    - `s.run.powerLevel = 7;` → `s.run.powerLevel = 5;`
    - `// stage cap 19: Lv7 + 1 falling is fine` → `// stage cap 17: Lv5 + 1 falling is fine`
    - 기대값(power 1, coins 1, after 2)은 그대로다.
- combat.mjs check 8: `s.run.powerLevel = 24;` → `32`, 이름의 `(Lv24)` → `(Lv32)`.
- `grep -rn "powerLevel = 24\|Lv24\|Lv MAX" app/e2e`로 남은 곳을 확인한다. ultimate.mjs의 Lv23·24 배너 검사는 진화 단계 검사라 그대로 둔다.

### I05. README
- Related Files: `README.md` :: `- **레벨 상한**`, `- **무기**`; modify

#### Details
- 레벨 상한 줄 → `- **레벨 상한**: 1차 보스 전 Lv6, 1차 보스전 중 Lv11, 1차 처치 후 Lv17, 2차 보스전 Lv22, 2차 처치 후 Lv27, 3차 보스전 Lv32. 상한에 걸린 P는 코인 1개로 떨어집니다.`
- 무기 줄: `P 로 1→24단계` → `P 로 1→32단계`, `(Lv22~24, 만렙 24)` → `(Lv22~24)`, 진화 설명 뒤에 `. Lv25~32는 고른 진화의 Lv24 무기에 피해 레벨당 +4%(임시, 만렙 32)` 추가, `24단계(만렙)에서` → `32단계(만렙)에서`.

## Acceptance Criteria
- [ ] 상한이 보스 단계별 6/11/17/22/27/32로 적용된다.
- [ ] Lv32에서 HUD가 `Lv MAX`를 표시하고, P를 더 먹으면 연사 가속이 된다.
- [ ] Lv25~32 무기는 Lv24와 모양이 같고 피해만 4%씩 오른다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups combat ultimate` — `all suites passed`

## Commit Message
```text
feat(levels): caps 6/11/17/22/27/32, max level 32

Plan: 2026-12-08-finale-caps
Phase: P01-finale-caps
Task: T01-caps-max-32

- one cap per boss stage up to the 3rd boss fight (Lv32)
- Lv25-32 keep the Lv24 evolution weapon, +4% damage per level (provisional)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 33766ca
