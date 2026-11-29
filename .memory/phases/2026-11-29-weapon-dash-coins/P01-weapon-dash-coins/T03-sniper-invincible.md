# Task: T03 저격형 본체 무적

## Status: pending

## Goal
저격형(sniper) 본체가 플레이어의 어떤 공격(일반 탄·초승달 탄·펫 유도탄·Space 궁극기)으로도 피해를 입거나 제거되지 않게 한다. 탄은 저격형에 소모되지 않고 통과한다. 저격형은 기존 타임라인대로 3발 후 스스로 퇴장한다.

## Decision Summary
- D01: 본체 무적, 탄 통과, 궁극기 제외, 처치 수·코인·드롭 없음.
- 플레이어가 저격형과 몸으로 부딪히면 플레이어만 피해를 입고 저격형은 남는다(무적의 일관성). 피격 무적 1.5s 가 연속 피해를 막는다.

## Implementation

### I01. 판정 상수
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `isInvulnerableKind`; modify
#### Details
- ```ts
  /** Kinds the player can never damage (D01 2026-11-29: snipers are dodge-only). */
  export function isInvulnerableKind(kind: ShipKind): boolean { return kind === 'sniper'; }
  ```
- 이 함수 하나로 모든 분기를 통일한다(문자열 'sniper' 비교를 여러 곳에 흩뿌리지 않음). T02 의 `updatePlayerHoming` 필터도 이 함수로 교체.

### I02. GameScene 분기
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `onBulletHitEnemy`, `useUltimate`, `onPlayerHitEnemy`, `updatePlayerHoming`; modify
  - `app/src/scenes/BootScene.ts` / `app/src/entities/sniper.ts`; read-only
#### Details
- 충돌 콜백이 호출조차 되지 않게 **processCallback** 을 쓴다(탄이 통과하고 hitIds 에도 안 들어감):
  ```ts
  this.physics.add.overlap(this.playerBullets, this.enemies, this.onBulletHitEnemy,
    (_b, e) => !isInvulnerableKind(getEnemyState(e as Sprite).kind), this);
  ```
- `useUltimate` 루프: `if (isInvulnerableKind(getEnemyState(enemy).kind)) continue;` (on-screen 체크 앞).
- `onPlayerHitEnemy`:
  ```ts
  if (!enemy.active) return;
  if (!isInvulnerableKind(getEnemyState(enemy).kind)) enemy.disableBody(true, true); // ramming does not count as a kill
  this.damagePlayer();
  ```
- `killEnemy` 자체에는 가드를 넣지 않는다(e2e 가 직접 호출해 '죽은 저격형의 조준선 제거' 경로를 검증하므로; 게임 내 호출 경로는 위 세 곳에서 모두 차단됨).
- 시각 힌트: 저격형 피격 플래시(`setTintFill`)는 `onEnemyBulletHit` 에서만 일어나므로 자동으로 없어짐 — 탄이 통과하는 것으로 무적이 드러난다.

### I03. 테스트
- Related Files:
  - `app/test/logic/enemyStats.test.ts`; modify — `isInvulnerableKind('sniper')===true`, normal/charger/defender false
  - `app/e2e/sniper.mjs`; modify
  - `app/e2e/ultimate.mjs`, `app/e2e/combat.mjs`; modify
#### Details
- sniper.mjs: 새 체크 `'sniper ignores player bullets'` — setup 에서 `nextFireAtMs = 0` 으로 자동 발사를 켜고 `powerLevel = 9`(관통 초승달) 및 `5`(일반) 두 경우, 플레이어를 저격형 바로 아래(x 동일, y+200)에 두고 1.5초 후 저격형 `active===true`, `state.hp` 불변, 그 사이 `s.run.kills` 불변. 기존 'killing sniper removes telegraph' 체크는 이름을 `'dead sniper (forced) removes telegraph, no shot'` 으로 바꿔 유지(killEnemy 직접 호출).
- ultimate.mjs / combat.mjs 의 `onScreen` 카운트 필터에 `&& e.getData('state').kind !== 'sniper'` 추가(저격형이 화면에 남아 있어도 궁극기 체크가 실패하지 않게). ultimate.mjs 에 체크 1개 추가: 저격형 1기 스폰 후 궁극기 → 저격형 active 유지.

## Acceptance Criteria
- [ ] 일반 탄·초승달 탄·펫 유도탄이 저격형을 통과하고 저격형 HP 불변
- [ ] 궁극기 후에도 저격형이 남고 처치 수가 오르지 않음
- [ ] 저격형과 충돌 시 플레이어만 피해, 저격형은 계속 타임라인 진행 후 퇴장
- [ ] 기존 sniper e2e(모드·조준선·레이저·퇴장) 전부 PASS

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — PASS
- `npm --prefix app run build` — 성공
- (dev 서버) `npm --prefix app run e2e -- sniper ultimate combat` — PASS

## Commit Message
```text
feat(enemies): make snipers immune to every player attack

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T03-sniper-invincible

- player bullets pass through snipers via an overlap process callback
- the ultimate and ramming leave snipers alive; ramming still hurts the player
- e2e covers pass-through and ultimate immunity
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
