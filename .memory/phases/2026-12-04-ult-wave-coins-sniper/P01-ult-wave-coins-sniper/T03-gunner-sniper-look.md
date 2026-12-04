# Task: T03 저격형은 레이저만 남기기

## Status: done

## Goal
일반 저격형(조준선을 긋고 쏘는 무적 적)은 **레이저 모드만** 나오게 한다. 가장자리 직선(`edge`)과 대각선(`diagonal`)으로 총알을 쏘는 모드는 더 이상 나오지 않는다. 총알 저격은 2차 보스(요새)의 저격 모브(T06)가 맡는다.

> 이 파일은 원래 "총알형 저격수 외형 분리" Task였다. 사용자 결정(D08)으로 총알형 자체를 없애게 되어 내용을 교체했다. 파일 이름은 링크 유지를 위해 그대로 둔다.

## Decision Summary
- D08: `pickSniperMode`가 항상 `'laser'`를 반환한다.
  - `Math.random()` 호출 횟수와 순서는 유지한다. `initSniper`는 지금처럼 모드용 난수를 1번 소비한다. 이렇게 해야 e2e의 난수 스텁 순서(`[위치, 모드, 방향]`)가 깨지지 않는다.
  - `pickEdgeSide`는 `mode === 'edge'`일 때만 불리므로 자연히 불리지 않는다.
- `edge`/`diagonal` 코드 경로(`entities/sniper.ts`의 분기, `SniperMode`, `EdgeSide` 타입)는 이번에 삭제하지 않는다. 도달할 수 없는 코드가 되지만, 다시 켜고 싶을 때 `pickSniperMode` 한 곳만 바꾸면 된다. 정리 여부는 보고서의 "기존 부채"로 사용자에게 넘긴다.
- 레이저 텍스처(`enemy-sniper`, 청록 원)와 타이밍(조준선 0.5초 → 빔 0.3초, 2초 간격 3회 → 퇴장)은 그대로다.

## Implementation

### I01. 모드 선택
- Related Files:
  - `app/src/logic/sniper.ts` :: `pickSniperMode`; modify
#### Details
- 현재:
  ```ts
  export function pickSniperMode(random: number): SniperMode {
    if (random < 1 / 3) return 'edge';
    if (random < 2 / 3) return 'diagonal';
    return 'laser';
  }
  ```
- 교체:
  ```ts
  /**
   * Regular snipers are laser-only (bullet sniping moved to the fortress drones).
   * The random value is still consumed by the caller so stubbed random sequences keep their order;
   * edge/diagonal code paths are kept but unreachable — re-enable them here if needed.
   */
  export function pickSniperMode(_random: number): SniperMode {
    return 'laser';
  }
  ```
- `app/src/entities/sniper.ts`의 `initSniper`는 바꾸지 않는다. `pickSniperMode(Math.random())` 호출이 그대로 난수를 소비한다.

### I02. 단위 테스트
- Related Files:
  - `app/test/logic/sniper.test.ts` :: `describe('random picks')`; modify
#### Details
- 현재 표는 `[0,'edge','top']`, `[0.3333,'edge','top']`, `[0.34,'diagonal','left']`, `[0.6666,'diagonal','left']`, `[0.67,'laser','right']`, `[0.999,'laser','right']`이고, `pickSniperMode`와 `pickEdgeSide`를 함께 검사한다.
- 다음으로 바꾼다.
  - `pickEdgeSide` 검사는 기대값 그대로 유지한다(top/top/left/left/right/right).
  - `pickSniperMode`는 모든 행에서 `'laser'`다. 표의 두 번째 열을 모두 `'laser'`로 바꾸고, 테스트 이름을 `'%d → laser / %s'`로 정리한다.
  - 새 케이스: `it('only ever picks the laser', () => { for (const r of [0, 0.2, 0.5, 0.8, 0.999]) expect(pickSniperMode(r)).toBe('laser'); });`

### I03. e2e
- Related Files:
  - `app/e2e/sniper.mjs`; modify
#### Details
- `spawn(mode, side)` 헬퍼는 난수 스텁 `[0.5, {edge:0.1, diagonal:0.5, laser:0.9}[mode], ...]`을 그대로 둔다. 이제 어떤 `mode` 인자를 넘겨도 실제 모드는 `laser`다.
- 1행 주석 → `// Snipers are laser-only: telegraph lock, beam hits once, immunity to player attacks, forced kill cancels telegraph, exit after 3 shots.`
- 블록별 변경:
  1. `// edge-left: aligns to player row, fires horizontally` 블록(28~38행) **전체를 교체**한다.
     ```js
     // every roll gives a laser sniper (bullet snipers moved to the fortress drones)
     const rolled = [];
     for (const mode of ['edge', 'diagonal', 'laser']) {
       await setup();
       rolled.push((await spawn(mode, 'left')).mode);
     }
     t.check('regular snipers are laser-only', rolled.every((m) => m === 'laser'), rolled);
     ```
     - 기존 `sniper-telegraph.png` 스크린샷은 아래 레이저 블록에서 대신 찍는다. 레이저 블록의 `await t.sleep(1450);` 앞에 `await t.sleep(900); await t.page.screenshot({ path: \`${OUT}/sniper-telegraph.png\` });`를 넣고, 뒤의 sleep을 `550`으로 줄인다(합계 1450ms 유지).
  2. `// laser: beam appears and damages once` 블록은 그대로 둔다(`m2.mode === 'laser'`).
  3. `// killed during telegraph` 블록:
     - `spawn('diagonal', 'top')`은 그대로 둬도 레이저가 나온다.
     - 체크 조건의 `m3.mode === 'diagonal'` → `m3.mode === 'laser'`
     - "no shot" 판정은 총알 수(`enemyBullets.countActive`) 대신 빔 수로 바꾼다. `const shots = ...` 줄 → `const shots = await beams();`. 체크 이름은 `'dead sniper (forced) removes telegraph, no beam'`이다.
  4. `// 3 shots then leaves`: 그대로 둔다(레이저도 3회 후 퇴장).
  5. 파일 끝 면역 루프(`for (const lv of [5, 9])`)의 `spawn('edge', 'top')`도 레이저가 되며 그대로 동작한다. 레이저형은 기체 위쪽에 머물므로 `s.player.setPosition(e.x, e.y + 200)` 이후 탄이 통과하는지 보는 로직은 같다.
- 다른 스위트(`ultimate.mjs`의 `spawnShip(s.world, 'sniper')` 등)는 모드를 가정하지 않으므로 수정할 필요가 없다.

### I04. 문서
- Related Files:
  - `README.md` :: `## 게임 규칙`의 저격형 줄(51행 부근); modify
    - `조준선 0.5초 예고 후 가장자리 직선 / 대각선 / 레이저 중 하나로 저격, 3회 후 퇴장` → `조준선 0.5초 예고 후 레이저로 저격(2초 간격), 3회 후 퇴장`

## Acceptance Criteria
- [ ] 자연 생성이든 강제 생성이든 일반 저격형은 항상 레이저(청록 원)다.
- [ ] 레이저 타이밍, 무적, 조준선 취소, 3회 후 퇴장이 그대로 PASS한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs sniper ultimate enemies` — PASS

## Commit Message
```text
feat(sniper): make regular snipers laser-only

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T03-gunner-sniper-look

- pickSniperMode always returns laser; random consumption order unchanged
- bullet sniping moves to the fortress drones (T06); e2e and README updated
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
