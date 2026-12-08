# Task: T03 적 쪽 ×1.3 (적·보스·적 탄·아이템·코인)

## Status: done

## Goal
아래를 1.3배 크게, 2배 픽셀로 선명하게 보이게 한다.
- 적 5종과 드론(요새 모브), 보스 2종
- 적 탄 4종(작은 탄·큰 탄·미사일·드론 탄)
- 아이템 4종, 코인

판정, 보스의 발사·소환 위치, 드론 자리, 방어형 장전 구슬도 ×1.3으로 맞춘다.

## Decision Summary
- [결정 D03·D04](../../../decisions/2026-12-08-hd-bigger-art.md). T02와 같은 규칙에 배율만 1.3이다.
  - 텍스처: 밀도 2.
  - 스프라이트: `setScale(ENEMY_SPRITE_SCALE)` = 0.65.
  - 바디 수치: 텍스처 픽셀(옛 수치 × 2).
  - 월드 오프셋: 옛 값 × 1.3.
- 범위 밖(그대로): 별 배경(Starfield), 불꽃 입자(Spark), 지뢰 경고 원·저격 조준선·레이저 굵기(판정 영역), HUD.

## Implementation

### I01. 배율 상수
- Related Files:
  - `app/src/logic/artScale.ts`; modify

#### Details
- 추가한다.
  ```ts
  /** enemies, bosses, enemy bullets, items, coins: drawn this much bigger than the original 1x art (hitboxes too) */
  export const ENEMY_ART_SCALE = 1.3;
  /** sprite scale for an HD (density RENDER_SCALE) enemy-side texture */
  export const ENEMY_SPRITE_SCALE = ENEMY_ART_SCALE / RENDER_SCALE;
  ```

### I02. 생성 텍스처 밀도 2
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`, `defenderTexture`; modify

#### Details
- T02가 만든 `density` 필드에 `density: RENDER_SCALE`를 추가한다.
  - **추가할 텍스처 18개:**
    - 적: `Enemy`, `EnemyCharger`, `EnemySniper`, `EnemyDrone`
    - 방어형 4종: `defenderTexture`가 반환하는 객체에 추가(`EnemyDefender`, `S2`, `S1`, `Broken`)
    - 적 탄: `EnemyBulletDrone`, `EnemyBulletLarge`, `EnemyMissile`, `EnemyBullet`
    - 코인: `Coin`
    - 아이템: `Powerup`, `PowerupShield`, `PowerupHeal`, `PowerupUlt`
    - 보스: `BossA`, `BossB`
  - **건드리지 않는 것:** `Spark`, `Starfield`, 그리고 T02에서 이미 처리한 것.
- `spec.width/height`는 1배 단위 그대로다. 생성 루프가 ×2 텍스처를 만든다.

### I03. 스프라이트 scale
- Related Files:
  - `app/src/entities/enemies.ts` :: `spawnShip`; modify
  - `app/src/entities/boss.ts` :: constructor; modify
  - `app/src/scenes/GameScene.ts` :: `fireEnemyBullet`, 코인 드롭, `dropPowerup`, 진화 카드 아이콘; modify

#### Details
- **`spawnShip`:**
  - `enemy.setTexture(TEXTURES[kind]);` 다음 줄에 `enemy.setScale(ENEMY_SPRITE_SCALE);`를 넣는다.
  - `setBodySize(enemy.width, enemy.height, true)`는 그대로 둔다. 텍스처 전체에 scale이 곱해져 월드 ×1.3이 된다.
  - 방어형 텍스처 교체(148행)는 크기가 같아 바디가 유지된다.
- **보스:** `this.sprite.setDepth(9);` → `this.sprite.setDepth(9).setScale(ENEMY_SPRITE_SCALE);`.
  - 이어지는 `setBodySize(this.sprite.width * 0.8, this.sprite.height * 0.7, true)`는 텍스처 단위라 그대로 둔다(월드 ×1.3).
- **`fireEnemyBullet`:** 각 분기의 `setTexture(...).setRotation(...)` 뒤에 `.setScale(ENEMY_SPRITE_SCALE)`를 잇는다. 원 판정은 텍스처 단위 ×2로 바꾼다.

  | 크기 | 지금 | 변경 | 월드 반지름 |
  | --- | --- | --- | --- |
  | large | `setCircle(6, 1, 1)` | `setCircle(12, 2, 2)` | 7.8 |
  | missile | `setCircle(5, 0, 4)` | `setCircle(10, 0, 8)` | 6.5 |
  | drone | `setCircle(5, 1, 1)` | `setCircle(10, 2, 2)` | 6.5 |
  | small | `setCircle(4, 1, 1)` | `setCircle(8, 2, 2)` | 5.2 |
- **코인 드롭(`const coin = this.coins.get()` 블록):** `coin.enableBody(...)` 다음에 `coin.setScale(ENEMY_SPRITE_SCALE);`를 추가한다.
  - 코인 바디는 생성 시 텍스처(36×36) 기준이라, scale을 곱한 월드 크기는 23.4다.
- **`dropPowerup`:** `powerup.setTexture(POWERUP_TEXTURES[kind]);` → `powerup.setTexture(POWERUP_TEXTURES[kind]).setScale(ENEMY_SPRITE_SCALE);`
- **진화 카드 아이콘:** T02의 `const iconDensity = card.id === 'ult' ? 1 : RENDER_SCALE;`를 `const iconDensity = RENDER_SCALE;`로 바꾼다. 주석도 지운다. 이제 모든 아이콘 텍스처가 HD다.
- import: 각 파일에 `import { ENEMY_ART_SCALE, ENEMY_SPRITE_SCALE } from '../logic/artScale';`를 추가한다(필요한 것만).

### I04. 월드 오프셋 ×1.3
- Related Files:
  - `app/src/entities/bossA.ts`; modify
  - `app/src/entities/bossB.ts`; modify
  - `app/src/entities/enemies.ts`; modify
  - `app/src/entities/drones.ts`; modify
  - `app/src/scenes/GameScene.ts` :: `drawDefenderCharges`; modify

#### Details
- **`bossA.ts` `BOSS_A`:**
  - `summonOffsetX: 50` → `65`
  - `muzzleY: 24` → `31`
  - 소환 위치 `s.y + 30`(62·63·79·80행) → `s.y + 39`
- **`bossB.ts`:**
  - `spawnShip(world, 'defender', { x: s.x, y: s.y + 40 })` → `s.y + 52`
  - 미사일 `const from = { x: s.x, y: s.y + 30 }` → `s.y + 39`
- **`enemies.ts`:**
  - 일반형 발사 `enemy.y + 14` → `enemy.y + 18`
  - 방어형 발사 `enemy.y + 20` → `enemy.y + 26`
- **`drones.ts`:** 슬롯 상수는 그대로 두고, 쓰는 곳에서 곱한다. `drones.test.ts`가 슬롯 상수의 화면 안 범위를 검사하기 때문이다.
  - `spawnDrones`: `{ x: boss.sprite.x + off.x * ENEMY_ART_SCALE, y: boss.sprite.y + off.y * ENEMY_ART_SCALE }`
  - `updateDrone`: `d.anchor.x + off.x * ENEMY_ART_SCALE - enemy.x`, `d.anchor.y + off.y * ENEMY_ART_SCALE - enemy.y`
- **방어형 장전 구슬(`drawDefenderCharges`):**
  - `g.fillCircle(e.x, e.y + 20, 3 + 4 * p);` → `g.fillCircle(e.x, e.y + 26, (3 + 4 * p) * ENEMY_ART_SCALE);`
  - `g.fillCircle(e.x, e.y + 20, 1.5 + 1.5 * p);` → `g.fillCircle(e.x, e.y + 26, (1.5 + 1.5 * p) * ENEMY_ART_SCALE);`
- 저격형 레이저·지뢰·보스 레이저 기둥은 판정 영역이라 바꾸지 않는다.

### I05. e2e 기대값
- Related Files:
  - `app/e2e/coins.mjs`, `app/e2e/weapon-powerups.mjs`, `app/e2e/enemies.mjs`; modify

#### Details
- `coins.mjs` 42행 check:
  - 이름: `'coin is 18px art drawn 1.3x (36px HD texture, 23.4px body)'`
  - 조건: `coinSize.w === 36 && coinSize.h === 36 && Math.abs(coinSize.bw - 23.4) < 0.01 && Math.abs(coinSize.bh - 23.4) < 0.01`
- `weapon-powerups.mjs` 아이템 아이콘 check(66행):
  - 이름: `'item icons (incl. ULT) are upright 28px boxes drawn 1.3x'`
  - 조건의 `i.w === 28 && i.h === 28 && i.bw === 28 && i.bh === 28` → `i.w === 56 && i.h === 56 && Math.abs(i.bw - 36.4) < 0.01 && Math.abs(i.bh - 36.4) < 0.01`
- `enemies.mjs` 118행:
  - 이름: `'defender charges 1.8s, then fires 3 red 14px shots'` → `'... 3 red big shots (28px HD)'`
  - 조건 `calm.w === 14` → `calm.w === 28`
- 그 밖에 크기·거리 기대값 때문에 실패하는 check는 같은 규칙(텍스처 ×2, 월드 ×1.3)으로 고친다. 고친 목록을 Progress에 남긴다. 규칙으로 설명되지 않는 실패(판정이 커져 생기는 타이밍 문제 등)는 원인을 적어 보고한다.
  - 예: 적과의 충돌·피격 거리를 고정 px로 잡은 check.

### I06. README
- Related Files:
  - `README.md` :: `**화면**` 항목; modify

#### Details
- T02가 덧붙인 문장 `드래곤·펫·플레이어 탄은 1.4배 크기(판정 포함)`를 `드래곤·펫·플레이어 탄은 1.4배, 적·보스·적 탄·아이템·코인은 1.3배 크기(판정 포함)`로 바꾼다.
- `### 밸런스 조정 위치` 표에 한 줄 추가: `| 그림·판정 배율(플레이어 1.4 / 적 쪽 1.3)·렌더 배율 | \`app/src/logic/artScale.ts\` |`

## Acceptance Criteria
- [ ] 적·보스·적 탄·아이템·코인이 1.3배로 선명하게 보이고, 판정도 1.3배다.
- [ ] 보스 탄·소환이 보스 몸 가장자리에서 나오고, 드론이 커진 요새와 겹치지 않는다(스크린샷).
- [ ] 진화 카드·상점 화면의 아이콘 크기는 전과 같다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1` (백그라운드) — `all suites passed`, 모든 FPS ≥ 55
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count".
- 스크린샷 육안 확인: `boss-fortress`·`boss-gunship` 스크린샷, `items-icons.png`, `evolution-cards.png`, enemies 스위트 스크린샷.
  - 드론이 화면 밖으로 나가는지, 아이템 글자 "ULT"가 또렷한지 본다.

## Commit Message
```text
feat(display): HD enemy-side art drawn 1.3x bigger, hitboxes included

Plan: 2026-12-08-hd-bigger-art
Phase: P01-hd-bigger-art
Task: T03-enemy-art

- enemies, bosses, enemy bullets, items and coins generated at density 2 and shown at scale 0.65 (=1.3x)
- bullet circles, boss muzzles/summons, drone slots and defender charge orbs x1.3
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
- e2e 추가 갱신: weapon-powerups 아이템 판정은 한 물리 단계 뒤에 읽는다(Arcade가 scale 반영을 다음 step에 함). 같은 tick에 읽으면 56으로 나옴.
