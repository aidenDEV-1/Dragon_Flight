# Task: T01 방어형 내구도(일제 사격 기준 6+2) · 링 흐려짐 · 회색 몸체

## Status: done

## Goal
방어형을 다음과 같이 바꾼다.
- **방어막:** 공격 **6번**을 완전히 막는다(피해 0).
- **본체:** 방어막이 깨진 뒤 **2번** 맞으면 죽는다.
- **"1번"의 기준:** 기체(또는 펫 한 마리)의 **일제 사격 1회**다. 무기 레벨·탄 줄 수·관통 여부·주기와 무관하다.
- **방어막 표시:** 맞을 때마다 회색 링이 흐려지고, 깨지면 사라진다.
- **외형:** 강철 회색 몸체 + 빨강 코어로 바꾼다.

지금은 방어막이 "맞은 탄 수"로 깨진다. 그래서 후반 다줄 무기 앞에서는 0.3초 만에 녹는다.

## Decision Summary
- **D01:** 일제 사격마다 `volleyId`를 붙인다. 방어형은 같은 `volleyId`를 한 번만 센다. 체력(`hp`)과 압박에 따른 방어막 증가는 방어형에 쓰지 않는다.
- **D03:** 몸체 `#607d8b`, 코어 `#ff1744`, 방어막 링 `#90a4ae`, 크기 40×34 유지.
- **D05:** 링 alpha = `0.25 + 0.65 × 남은/6`이다. 남은 횟수별 텍스처를 바꿔 끼운다(크기가 같아 판정 유지).
- 궁극기 즉시 처치와 코인 2개는 그대로다(`killEnemy` 경로 불변).

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `DEFENDER`, `DefenderShield`, `createDefenderShield`, `defenderHit` → `defenderVolleyHit`, `defenderRingAlpha`(신규); modify
#### Details
- `DEFENDER`를 교체한다. T02가 쓸 공격 상수도 여기에 함께 둔다.
  ```ts
  export const DEFENDER = {
    shieldHits: 6,
    bodyHits: 2,
    /** attack (T02): charge time before each volley; shorter once the shield is gone */
    chargeMs: 1800,
    rageChargeMs: 1100,
    shots: 3,
    rageShots: 5,
    spreadDeg: 20,
    bulletSpeedMul: 1.1,
  } as const;
  ```
- 상태와 함수:
  ```ts
  export interface DefenderShield {
    up: boolean;
    /** shield blocks left (6 → 0) */
    hitsLeft: number;
    /** body hits left once the shield is gone (2 → 0) */
    bodyHitsLeft: number;
    /** last counted volley; hits from the same volley count once */
    lastVolleyId: number | null;
  }

  export function createDefenderShield(): DefenderShield {
    return { up: true, hitsLeft: DEFENDER.shieldHits, bodyHitsLeft: DEFENDER.bodyHits, lastVolleyId: null };
  }

  export interface DefenderHitResult {
    shield: DefenderShield;
    /** false when this volley was already counted */
    counted: boolean;
    shieldBroke: boolean;
    dead: boolean;
  }

  /**
   * One volley = one hit, whatever the weapon (lines, piercing, beams). volleyId undefined = always a new volley
   * (direct calls in tests). The shield blocks fully; afterwards the body dies on its 2nd hit.
   */
  export function defenderVolleyHit(shield: DefenderShield, volleyId?: number): DefenderHitResult {
    if (volleyId !== undefined && shield.lastVolleyId === volleyId) return { shield, counted: false, shieldBroke: false, dead: false };
    const lastVolleyId = volleyId ?? null;
    if (shield.up) {
      const hitsLeft = shield.hitsLeft - 1;
      const up = hitsLeft > 0;
      return { shield: { ...shield, up, hitsLeft, lastVolleyId }, counted: true, shieldBroke: !up, dead: false };
    }
    const bodyHitsLeft = shield.bodyHitsLeft - 1;
    return { shield: { ...shield, bodyHitsLeft, lastVolleyId }, counted: true, shieldBroke: false, dead: bodyHitsLeft <= 0 };
  }

  /** Ring opacity for the remaining shield blocks: 6 → 0.9 … 1 → ~0.36; 0 = no ring. */
  export function defenderRingAlpha(hitsLeft: number): number {
    if (hitsLeft <= 0) return 0;
    return 0.25 + (0.65 * Math.min(hitsLeft, DEFENDER.shieldHits)) / DEFENDER.shieldHits;
  }
  ```
  - 기존 `defenderHit`과 `shieldDamageFactor` / `exposedDamageFactor` / `baseShieldHits` / `fireIntervalMul` 상수는 삭제한다. `grep -rn "defenderHit\|DEFENDER\.\(baseShieldHits\|shieldDamageFactor\|exposedDamageFactor\|fireIntervalMul\)" app/src app/test`로 모든 사용처를 정리한다.
  - `enemies.ts`의 `DEFENDER.fireIntervalMul` 사용처(공격)는 T02에서 교체한다. 이 Task에서는 빌드가 깨지지 않도록 임시로 `DEFENDER.chargeMs`로 바꾼다(아래 I03).

### I02. 텍스처 · 색
- Related Files:
  - `app/src/config/constants.ts` :: `COLORS`; modify
    - `defender: 0xab47bc` → `defender: 0x607d8b`
    - `defenderCore: 0xff1744,`, `defenderShield: 0x90a4ae,`를 추가한다.
    - `COLORS.shield`(하늘색, 방패 아이템·플레이어 방어막)는 **바꾸지 않는다**.
  - `app/src/config/keys.ts` :: `TextureKeys`; modify
    - `EnemyDefender: 'enemy-defender'`(남은 6)는 유지한다.
    - 추가: `EnemyDefenderS5: 'enemy-defender-s5'`, `EnemyDefenderS4`, `EnemyDefenderS3`, `EnemyDefenderS2`, `EnemyDefenderS1`(값은 `enemy-defender-s4` 등)
    - `EnemyDefenderBroken: 'enemy-defender-broken'`은 유지한다.
  - `app/src/scenes/BootScene.ts` :: `defenderTexture`(신규), `TEXTURES`의 `EnemyDefender`·`EnemyDefenderBroken` 항목; modify
#### Details
- ```ts
  /** Defender: steel body with a red core; the grey shield ring fades as blocks are used (ringAlpha 0 = broken). */
  function defenderTexture(key: string, ringAlpha: number): TextureSpec {
    return {
      key,
      width: 40,
      height: 34,
      draw: (g) => {
        g.fillStyle(COLORS.defender);
        g.fillRect(8, 8, 24, 18);
        g.fillStyle(COLORS.defenderCore);
        g.fillRect(16, 12, 8, 10);
        if (ringAlpha > 0) {
          g.lineStyle(3, COLORS.defenderShield, ringAlpha);
          g.strokeEllipse(20, 17, 36, 30);
        }
      },
    };
  }
  ```
- `TEXTURES`에서 기존 `EnemyDefender`, `EnemyDefenderBroken` 객체 두 개를 다음으로 교체한다.
  ```ts
  defenderTexture(TextureKeys.EnemyDefender, defenderRingAlpha(6)),
  defenderTexture(TextureKeys.EnemyDefenderS5, defenderRingAlpha(5)),
  defenderTexture(TextureKeys.EnemyDefenderS4, defenderRingAlpha(4)),
  defenderTexture(TextureKeys.EnemyDefenderS3, defenderRingAlpha(3)),
  defenderTexture(TextureKeys.EnemyDefenderS2, defenderRingAlpha(2)),
  defenderTexture(TextureKeys.EnemyDefenderS1, defenderRingAlpha(1)),
  defenderTexture(TextureKeys.EnemyDefenderBroken, 0), // same size: swapping keeps the body
  ```
  - import: `defenderRingAlpha`(`../logic/enemyStats`)

### I03. 적 처리 · 일제 사격 번호
- Related Files:
  - `app/src/entities/enemies.ts` :: `DEFENDER_TEXTURES`(신규), `spawnShip`, `updateEnemy`(defender), `onEnemyBulletHit`; modify
  - `app/src/scenes/GameScene.ts` :: `ShotData.volleyId`, 필드 `volleyCounter`, `create`, `fireWeapon`, `firePetVolley`, `onBulletHitEnemy`; modify
#### Details
- `enemies.ts`:
  - 상단 상수(남은 방어막 수 → 텍스처):
    ```ts
    /** index = shield blocks left (0 = broken) */
    const DEFENDER_TEXTURES = [
      TextureKeys.EnemyDefenderBroken, TextureKeys.EnemyDefenderS1, TextureKeys.EnemyDefenderS2,
      TextureKeys.EnemyDefenderS3, TextureKeys.EnemyDefenderS4, TextureKeys.EnemyDefenderS5, TextureKeys.EnemyDefender,
    ] as const;
    ```
  - `spawnShip` defender 분기(마지막 `else`): `state.shield = createDefenderShield(d.pressure);` → `state.shield = createDefenderShield();`
    - `state.nextFireAtMs = now + Phaser.Math.Between(600, Math.round(d.enemyFireIntervalMs * DEFENDER.fireIntervalMul));` → `state.nextFireAtMs = now + DEFENDER.chargeMs;`(T02가 장전 로직으로 다시 다룬다)
  - `updateEnemy`의 defender case: `st.nextFireAtMs = now + Math.round(d.enemyFireIntervalMs * DEFENDER.fireIntervalMul);` → `st.nextFireAtMs = now + DEFENDER.chargeMs;`(T02 전까지 임시 동작: 1.8초마다 기존 큰 탄 1발)
  - `onEnemyBulletHit` 시그니처를 `onEnemyBulletHit(world: World, enemy: Sprite, baseDamage = 1, volleyId?: number): boolean`으로 바꾼다. 맨 앞 방어막 분기를 교체한다.
    ```ts
    const st = getEnemyState(enemy);
    if (st.shield) {
      // defender: volley-counted blocks, then body hits; hp is not used
      const r = defenderVolleyHit(st.shield, volleyId);
      if (!r.counted) return false;
      st.shield = r.shield;
      enemy.setTexture(DEFENDER_TEXTURES[st.shield.hitsLeft]); // ring fades per block; same size keeps the body
      if (r.shieldBroke) st.nextFireAtMs = Math.min(st.nextFireAtMs, world.now() + DEFENDER.rageChargeMs); // T02 rage
      if (r.dead) return true;
      enemy.setTintFill(0xffffff);
      world.scene.time.delayedCall(50, () => {
        if (enemy.active) enemy.clearTint();
      });
      return false;
    }
    let damage = baseDamage;
    st.hp -= damage;
    ```
    - 기존 `let damage = baseDamage; if (st.shield) {...}` 블록 전체를 위 코드로 바꾼다. 방어막이 없는 적의 경로(`st.hp -= damage` 이후 흰색 깜빡임)는 그대로다.
    - `DEFENDER_TEXTURES[hitsLeft]` 인덱스는 0~6이다(`hitsLeft`는 0 미만으로 내려가지 않는다).
  - import: `defenderHit` 대신 `defenderVolleyHit`, `createDefenderShield`, `DEFENDER`
- `GameScene.ts`:
  - `ShotData`에 필드를 추가한다: `/** one id per volley (all bullets of one trigger share it): defenders count a volley once */ volleyId: number;`
  - 필드: `private volleyCounter!: number;`. `create()`에서 `this.volleyCounter = 0;`
  - `fireWeapon()`: 루프 **앞**에 `const volleyId = ++this.volleyCounter;`를 두고, `const data: ShotData = { ..., color }`에 `volleyId`를 추가한다.
  - `firePetVolley(pet, n, now)`: 루프 앞에 `const volleyId = ++this.volleyCounter;`를 두고 `shot`에 추가한다. 펫마다 별도 호출이라 펫 2마리는 각각 1번이다.
  - `onBulletHitEnemy`: `onEnemyBulletHit(this.world, enemy, shot.damage)` → `onEnemyBulletHit(this.world, enemy, shot.damage, shot.volleyId)`
    - 비관통 탄은 이미 `disableBody`로 사라지고, 관통 탄은 `hitIds`로 같은 적을 한 번만 때린다. 같은 일제 사격의 다른 줄 탄은 `counted=false`로 무시된다.
    - 스파크(`hitSpark`)는 지금처럼 매 탄 표시한다(시각 피드백).

### I04. 테스트 · e2e
- Related Files:
  - `app/test/logic/enemyStats.test.ts`; modify — `describe('defender shield')`를 교체한다(import도 `defenderVolleyHit, defenderRingAlpha`로 바꾼다).
    - `createDefenderShield()` → `{ up: true, hitsLeft: 6, bodyHitsLeft: 2, lastVolleyId: null }`
    - 서로 다른 volleyId 6번이면 `up=false, hitsLeft=0`이고, 6번째에 `shieldBroke=true`다. 모든 결과가 `dead=false`다.
    - 같은 volleyId를 연속 두 번 넣으면 두 번째는 `counted=false`이고 `hitsLeft`가 그대로다.
    - volleyId 생략 호출은 매번 센다.
    - 깨진 뒤 2번째 본체 타격에서 `dead=true`, 1번째는 `false`다.
    - `defenderRingAlpha(6)=0.9`, `(1)≈0.358`(`toBeCloseTo(0.358, 3)`), `(0)=0`. 값이 6→1로 단조 감소한다.
    - 기존 `enemyHp('defender', 2)` 테스트는 `ENEMY_STATS`가 그대로라 유지한다.
  - `app/e2e/enemies.mjs`; modify — `// defender shield` 블록(23~37행)을 교체한다.
    ```js
    // defender: the shield blocks 6 volleys (ring fades), then the body dies on its 2nd hit; one volley counts once
    const def = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      const mod = await import('/src/entities/enemies.ts');
      s.run.health.invincibleUntilMs = 1e12;
      const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
      e.setVelocity(0, 0);
      const st = e.getData('state');
      const texes = [e.texture.key];
      const same = [mod.onEnemyBulletHit(s.world, e, 99, 1), mod.onEnemyBulletHit(s.world, e, 99, 1)]; // same volley twice
      const afterSame = st.shield.hitsLeft;
      for (let v = 2; v <= 6; v++) { mod.onEnemyBulletHit(s.world, e, 99, v); texes.push(e.texture.key); }
      const broken = { up: st.shield.up, tex: e.texture.key };
      const body1 = mod.onEnemyBulletHit(s.world, e, 1, 7);
      const body2 = mod.onEnemyBulletHit(s.world, e, 1, 8);
      e.disableBody(true, true);
      return { texes, same, afterSame, broken, body1, body2 };
    });
    t.check('defender: 6 volleys on the shield (ring fades), then dies on the 2nd body hit', def.afterSame === 5 && def.same.every((x) => x === false)
      && def.texes.join() === 'enemy-defender,enemy-defender-s4,enemy-defender-s3,enemy-defender-s2,enemy-defender-s1,enemy-defender-broken'
      && !def.broken.up && def.body1 === false && def.body2 === true, def);
    ```
    - `texes`의 첫 값은 스폰 직후(6)이고, 같은 volley 2회 후 5가 된다(첫 호출만 집계). 루프 v=2..6이 5번 집계되어 4,3,2,1,0이 된다. 그래서 텍스처 순서는 `enemy-defender`(6) → s4 → s3 → s2 → s1 → broken이다. **s5는 같은 volley 테스트 중에 지나가므로 목록에 없다.** 이 순서를 바꾸면 기대 문자열도 함께 바꾼다.
    - 피해값 99를 넣어도 방어막 중에는 죽지 않는다(피해 무시)는 점도 함께 확인된다.
  - 실제 무기로 확인(같은 파일, 위 블록 다음):
    ```js
    // real weapon: Lv13 five piercing crescents per volley still need 6 + 2 volleys
    const real = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
      s.run.spawnAccumulatorMs = -1e12;
      const mod = await import('/src/entities/enemies.ts');
      const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 300 });
      e.setVelocity(0, 0);
      s.player.setPosition(240, 700);
      s.run.powerLevel = 13; s.run.nextFireAtMs = 0;
      window.__def = e;
      return 1;
    });
    await t.sleep(700);
    const mid = await t.game(() => ({ alive: window.__def.active, left: window.__def.getData('state').shield.hitsLeft }));
    await t.sleep(1500);
    const end = await t.game(() => ({ alive: window.__def.active }));
    t.check('Lv13 needs several volleys (alive at 0.7s, dead by 2.2s)', mid.alive && mid.left > 0 && end.alive === false, { mid, end });
    await t.game((s) => { s.run.nextFireAtMs = 1e12; s.run.spawnAccumulatorMs = 0; return 1; });
    ```
    - Lv13 연사 간격은 약 184ms다. 탄이 400px를 600px/s로 날아가는 0.67초를 더하면, 0.7초 시점에는 많아야 1~2회 집계라 살아 있다. 8회(6+2)는 약 0.67 + 8×0.184 ≈ 2.1초에 끝난다.
  - `app/e2e/boss-fortress.mjs`의 P2 방어형 소환 체크(`defenders >= 1`)는 개수만 보므로 그대로 통과해야 한다.

## Acceptance Criteria
- [ ] 방어형은 무기와 상관없이 일제 사격 6번을 방어막으로 막고, 그 뒤 2번째 타격에 죽는다.
- [ ] 같은 일제 사격의 여러 탄(부채꼴 5줄, 광선 2줄, 관통)은 1번으로만 센다. 펫 사격도 1회 = 1번이다.
- [ ] 링이 막을 때마다 흐려지고 깨지면 사라진다. 몸체는 강철 회색 + 빨강 코어다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 소스 수정 후 몇 초 대기) `node app/e2e/run-all.mjs enemies boss-fortress weapon-powerups` — PASS

## Commit Message
```text
feat(enemies): defenders block 6 volleys and die on the 2nd body hit, with a fading shield ring

Plan: 2026-12-05-defender-upgrade
Phase: P01-defender-upgrade
Task: T01-volley-durability

- every player/pet volley carries a volleyId; a defender counts each volley once, whatever the weapon
- steel body with a red core; the grey ring fades 0.9 -> 0.36 over six blocks and vanishes when broken
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
