# Task: T01 미커밋 변경 검증·커밋

## Status: done

## Goal
대화 중 구현과 e2e 검증까지 끝났지만 아직 커밋하지 않은 변경을 다시 검증한 뒤, 한 커밋으로 남긴다. 이후 브레스 작업(T02·T03)과 섞이지 않게 하기 위해서다.

## Decision Summary
- [결정 D01](../../../decisions/2026-12-08-sheet-breath.md).
- 새 구현은 없다. 아래 목록이 작업 트리의 변경과 일치하는지 확인하고, 검증한 뒤 커밋한다.
- 목록에 없는 변경이 있으면 커밋하지 말고 보고한다.

## Implementation

### I01. 커밋 대상 확인
- Related Files (모두 modify, 이미 작업 트리에 있음):
  - `app/src/logic/enemyStats.ts` :: `DEFENDER`, `createDefenderShield`
    - `toughPressure` 제거, `toughAfterBosses: 2` 추가
    - `chargeMs`·`shots` 제거
    - `createDefenderShield(bossesDefeated = 0)`: 2 이상이면 본체 2번
  - `app/src/entities/enemies.ts` :: `spawnShip`, `updateEnemy`
    - 방어형은 `createDefenderShield(world.bossesDefeated())`
    - `nextFireAtMs`는 Infinity로 둔다(방어막 중 사격 없음)
    - 방어막이 깨진 뒤에만 `rageChargeMs`(1.1초)마다 5갈래
  - `app/src/scenes/GameScene.ts`
    - `drawDefenderCharges`: 방어막 중에는 장전 구슬 없음
    - `spawnByKind`: `this.boss?.eyeLaserBusy(now)`면 저격형 제외
    - 탄 depth: 바깥 잎 0, 안쪽 잎 0.1, 캡슐 0.2. 펫 탄은 0으로 초기화
    - `LEAF_OFFSETS_PX` import
  - `app/src/entities/bossA.ts` :: `BOSS_A`, `updateBossA`
    - `bigRingCount: 8`, `bigRingSpeedMul: 0.6` 추가
    - `ring()` 헬퍼 추가
    - FINAL에 `ringMs`마다 작은 탄 원형 16발 + 큰 탄 원형 8발
  - `app/src/logic/boss.ts`
    - `BOSS_B_EYE_LASER = { firstDelayMs: 4000, everyMs: 11000, telegraphMs: 1000, sweepMs: 2400, halfWidth: 26, coverFrac: 2/3, edgePx: 24 }`
    - `eyeSweepX(fromLeft, t)`, `eyeLaserBusy(startedAtMs, nowMs)`
  - `app/src/entities/boss.ts`
    - `eyeLaserAtMs`, `eyeFromLeft` 필드
    - `eyeLaserBusy(nowMs)` 메서드
  - `app/src/entities/bossB.ts`
    - 좌우 이동 `driftMinX/MaxX = GAME_WIDTH / 2 ∓ 100`
    - 눈 레이저: 경고선 2개(시작·끝)가 따라 움직이고, 굵은 광선이 쓸고 지나감
    - 레이저 중에는 드론 웨이브가 기다리고, 다른 공격은 return으로 멈춤
  - `app/src/entities/hazards.ts`
    - `Telegraph.follow`, `Beam.follow` 옵션
    - `addTelegraph(..., color, follow?)`, `addBeam(..., color, alive, follow?)`
    - 움직이는 광선은 주인이 죽으면 쏘는 중에도 사라짐
  - `app/src/logic/weapon.ts` :: `LEAF_OFFSETS_PX = [7, 19]`(시트처럼 겹침)
  - `app/scripts/prepare-sprites.py` :: `leaf_from_odd_sheet`
    - 패널 2의 두 잎을 x=770에서 이어 붙여 말린 꼬리를 살림
    - 밝기 95 기준 부드러운 알파
  - `app/public/assets/sprites/breath-leaf.png`: 재생성
  - 테스트:
    - `app/test/logic/enemyStats.test.ts`
    - `app/test/logic/boss.test.ts`: `fortress eye laser` describe
    - `app/test/logic/weapon.test.ts`: 잎 offset `[-7, 7, -19, 19]`
  - e2e:
    - `app/e2e/enemies.mjs`: 2차 보스 뒤 방어형, 방어막 중 침묵, 격분 5발
    - `app/e2e/boss-gunship.mjs`: FINAL 큰 탄 ≥ 3
    - `app/e2e/boss-fortress.mjs`: 눈 레이저 check 3개
  - `README.md`: 방어형 설명, 포격함·요새 문장
- `git status --short`로 위 목록과 대조한다.
  - `.claude/`는 커밋하지 않는다.
  - `design-assets/`는 gitignore 대상이다.
  - `app/scripts/__pycache__/`가 있으면 지운다(`rm -rf app/scripts/__pycache__`).

## Acceptance Criteria
- [ ] 방어막이 있는 방어형은 쏘지 않고, 깨진 뒤 1.1초 장전 후 5갈래를 쏜다.
- [ ] 방어형 본체는 2차 보스 처치 전에는 1번, 처치 후에는 2번에 격추된다.
- [ ] 포격함 FINAL에서 큰 탄 원형이 작은 탄 원형과 함께 나온다.
- [ ] 요새가 11초마다 눈 레이저를 쓴다. 그동안 저격형 적과 모브가 나오지 않는다.
- [ ] Lv4~8 잎이 시트처럼 통통하고, 캡슐 뒤에서 겹친다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs enemies boss-gunship boss-fortress weapon-powerups combat` — `all suites passed`, FPS ≥ 55
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", "Lv1 shot count".

## Commit Message
```text
feat(enemies): quiet shielded defenders, gunship big ring, fortress eye laser

Plan: 2026-12-08-sheet-breath
Phase: P01-sheet-breath
Task: T01-pending-tweaks

- defenders hold fire behind the shield, then fire 5-way; 2 body hits after the 2nd boss
- gunship FINAL adds a ring of big bullets; fortress eye laser sweeps 2/3 of the field (no snipers meanwhile), drift centred on the 720 field
- Lv4-8 leaves re-cut whole from the sheet and overlapped behind the capsule
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
