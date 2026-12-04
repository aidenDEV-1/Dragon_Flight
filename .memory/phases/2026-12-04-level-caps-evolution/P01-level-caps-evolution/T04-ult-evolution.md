# Task: T04 궁극기 진화 · 안내 문구 · README · 통합 검증

## Status: done

## Goal
궁극기 진화(`run.evolution === 'ult'`)를 완성한다.

| 레벨 | 효과 |
| :--- | :--- |
| Lv22 (진화 선택 순간) | 사용권 +1, 충전 속도 ×1.5, 궁극기가 적 탄도 모두 제거 |
| Lv23 | 충전 ×2, 안내 문구 `궁극기 충전 X2` |
| Lv24 | 충전 ×2.5, 금빛 파동 5겹 + 금빛 섬광, 보스 피해 15%, 안내 문구 `궁극기 최종 진화` |

안내 문구는 화면 위쪽(적이 나오는 곳)에 1.5초 동안 은은하게 깜빡인다. README를 갱신하고, e2e 12개 스위트로 이 계획을 마무리한다.

## Decision Summary
- **D02:** 궁극기 진화의 배수는 게이지 충전 세 곳(초당 충전, 처치, 보스 명중)에 모두 곱한다. 사용권(`ultCharges`)은 아이템과 Lv22 보너스로만 늘어난다.
- **D04:** 안내 문구는 궁극기 진화일 때만 표시한다. y=110, 보라(`COLORS.ultCharge`) 15px 굵게, alpha 0.35↔0.75(250ms 간격), 1.5초 동안. 게임 시간 기준이다.
- **선행 조건:** T02(`run.evolution`, `chooseEvolution`, `EVOLUTION_LEVEL`), 2026-12-04-ult-charge-item(`ultCharges`, `pickUltSource`), 2026-12-04-ult-wave-coins-sniper(`ultWaveRings`, `ultWave` Graphics).

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/evolution.ts` :: `ultChargeMultiplier`, `ultClearsBullets`, `isUltFinal`, `ULT_FINAL_BOSS_RATIO`, `evolutionBanner`; modify (T02가 만든 파일)
  - `app/src/logic/effects.ts` :: `ULT_WAVE_FINAL`, `ultWaveRings`; modify
#### Details
- `evolution.ts`에 추가한다.
  ```ts
  const isUlt = (evo: Evolution | null, level: number, from: number) => evo === 'ult' && level >= from;

  /** Ultimate gauge gain multiplier: ×1.5 / ×2 / ×2.5 at Lv22 / 23 / 24 of the ult evolution. */
  export function ultChargeMultiplier(evo: Evolution | null, level: number): number {
    if (isUlt(evo, level, 24)) return 2.5;
    if (isUlt(evo, level, 23)) return 2;
    if (isUlt(evo, level, 22)) return 1.5;
    return 1;
  }

  export function ultClearsBullets(evo: Evolution | null, level: number): boolean {
    return isUlt(evo, level, 22);
  }

  /** Lv24 ult evolution: golden 5-ring wave, golden flash, bigger boss damage. */
  export function isUltFinal(evo: Evolution | null, level: number): boolean {
    return isUlt(evo, level, 24);
  }

  export const ULT_FINAL_BOSS_RATIO = 0.15;

  /** Top-of-screen notice when the ult evolution grows (ult evolution only). */
  export function evolutionBanner(evo: Evolution | null, level: number): string | null {
    if (evo !== 'ult') return null;
    if (level === 23) return '궁극기 충전 X2';
    if (level === 24) return '궁극기 최종 진화';
    return null;
  }
  ```
- `effects.ts`:
  ```ts
  export const ULT_WAVE_FINAL = {
    ringDelaysMs: [0, 80, 160, 240, 320],
    ringColors: [0xffffff, 0xffe082, 0xffd54f, 0xffca28, 0xffb300],
  } as const;
  ```
  - `ultWaveRings(sinceMs: number, final = false)`: `final`이면 `ULT_WAVE_FINAL.ringDelaysMs`와 `ringColors`를 쓰고, 나머지(지속 900ms, 반지름 950, 두께, alpha)는 `ULT_WAVE` 그대로다.
  - 반복 대상을 `const delays = final ? ULT_WAVE_FINAL.ringDelaysMs : ULT_WAVE.ringDelaysMs;`로 바꾼다. 색도 같은 방식이다.

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `ultWaveFinal`, `update`(초당 충전), `killEnemy`, `onBulletHitBoss`, `useUltimate`, `drawUltWave`, `chooseEvolution`, `onPlayerGetPowerup`; modify
  - `app/src/ui/Hud.ts` :: `bannerText`, `bannerUntilMs`, `banner()`, `update`; modify
#### Details
- **충전 배수:** `const ultRate = ultChargeMultiplier(this.run.evolution, this.run.powerLevel);`
  - `update()`: `this.run.ultGauge = chargeByTime(this.run.ultGauge, dt);` → `chargeByTime(this.run.ultGauge, dt * ultChargeMultiplier(this.run.evolution, this.run.powerLevel))`
  - `killEnemy`: `chargeUlt(this.run.ultGauge, ULT_PER_KILL)` → `chargeUlt(this.run.ultGauge, ULT_PER_KILL * ultChargeMultiplier(...))`
  - `onBulletHitBoss`: `ULT_PER_BOSS_HIT`에 같은 배수를 곱한다.
- **`useUltimate` 효과**(사용원 선택·처치 루프 다음):
  ```ts
  const evo = this.run.evolution;
  const lv = this.run.powerLevel;
  const final = isUltFinal(evo, lv);
  if (ultClearsBullets(evo, lv)) {
    for (const b of this.enemyBullets.getChildren() as Sprite[]) if (b.active) b.disableBody(true, true);
  }
  ```
  - 보스 피해: `this.boss.maxHp * ULT_BOSS_DAMAGE_RATIO` → `this.boss.health.maxHp * (final ? ULT_FINAL_BOSS_RATIO : ULT_BOSS_DAMAGE_RATIO)`(기존 표현식 형태를 유지하며 비율만 바꾼다)
  - 파동: `this.ultWaveFinal = final;`(필드 `private ultWaveFinal!: boolean;`, `create()`에서 `false`로 초기화)
  - 섬광: `this.cameras.main.flash(150, 255, 255, 255)` → `final ? this.cameras.main.flash(250, 255, 215, 64) : this.cameras.main.flash(150, 255, 255, 255)`
  - 적 유도 미사일도 `enemyBullets` 그룹이므로 함께 제거된다. 지뢰 경고(hazards)는 그대로 남긴다(기존 e2e `ultimate keeps mine warnings` 유지).
- `drawUltWave()`: `ultWaveRings(this.run.elapsedMs - this.ultWaveAtMs)` → `ultWaveRings(this.run.elapsedMs - this.ultWaveAtMs, this.ultWaveFinal)`
- **Lv22 보너스:** `chooseEvolution(id)`에서 `this.run.powerLevel = EVOLUTION_LEVEL;` 다음에 `if (id === 'ult') this.run.ultCharges += 1;`
- **안내 문구:** `onPlayerGetPowerup`에서 `this.run.powerLevel = result.powerLevel;` 직전에 이전 레벨을 저장한다(`const prevLevel = this.run.powerLevel;`). 반영 후 다음을 실행한다.
  ```ts
  const banner = result.powerLevel > prevLevel ? evolutionBanner(this.run.evolution, result.powerLevel) : null;
  if (banner) this.hud.banner(banner, this.run.elapsedMs);
  ```
- `Hud.ts`:
  - 필드: `private readonly bannerText: Phaser.GameObjects.Text;`, `private bannerUntilMs = -Infinity;`
  - 생성자(`ultChargeText` 다음):
    ```ts
    // evolution notice: top of the play field, faint and short so it never hides threats
    this.bannerText = make(GAME_WIDTH / 2, 110, '15px', COLORS.ultCharge, true).setOrigin(0.5, 0).setVisible(false);
    ```
  - 메서드:
    ```ts
    /** Blinks a short notice for 1.5s of game time. */
    banner(message: string, nowMs: number): void {
      this.bannerText.setText(message).setVisible(true);
      this.bannerUntilMs = nowMs + 1500;
    }
    ```
  - `update(run)` 끝에 추가한다.
    ```ts
    const showBanner = run.elapsedMs < this.bannerUntilMs;
    this.bannerText.setVisible(showBanner);
    if (showBanner) this.bannerText.setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.35 : 0.75);
    ```
  - 보스 체력 바가 있을 때 HUD 상단 글자는 `setTopOffset`으로 40px 내려간다. 배너 y=110은 그 아래(코인 텍스트 96까지)라 겹치지 않는다. 배너는 `topTexts`에 넣지 않는다.
- import: `isUltFinal, ultChargeMultiplier, ultClearsBullets, ULT_FINAL_BOSS_RATIO, evolutionBanner`(`../logic/evolution`)

### I03. 테스트 · e2e
- Related Files:
  - `app/test/logic/evolution.test.ts`; new
    - `ultChargeMultiplier(null, 24)=1`, `('pet',24)=1`, `('ult',21)=1`, `('ult',22)=1.5`, `('ult',23)=2`, `('ult',24)=2.5`
    - `ultClearsBullets('ult',22)=true`, `('beam',24)=false`
    - `isUltFinal('ult',23)=false`, `('ult',24)=true`
    - `evolutionBanner('ult',22)=null`, `('ult',23)='궁극기 충전 X2'`, `('ult',24)='궁극기 최종 진화'`, `('pet',23)=null`
    - `EVOLUTION_CARDS`의 id가 `['pet','beam','ult']` 순서다(카드 위치와 e2e 클릭 좌표의 근거).
  - `app/test/logic/effects.test.ts`; modify
    - `ultWaveRings(400, true)`가 5개 링을 반환하고, 마지막 링 색이 `0xffb300`이다.
    - `ultWaveRings(0, true)[0].color === 0xffffff`이다.
    - 기본(`final` 생략) 동작은 기존 테스트 그대로다.
  - `app/e2e/ultimate.mjs`; modify — 파일 끝 `await t.finish()` 앞에 추가한다.
    ```js
    // ult evolution: Lv22 bonus charge, faster gauge, bullet clear; Lv23/24 notices; Lv24 golden 5-ring wave
    await t.game((s) => { s.run.evolution = null; s.run.powerLevel = 21; s.run.ultCharges = 0; s.openEvolutionPicker(); s.chooseEvolution('ult'); return 1; });
    const e22 = await t.game((s) => ({ lv: s.run.powerLevel, charges: s.run.ultCharges, evo: s.run.evolution }));
    t.check('choosing the ult evolution gives one stored charge', e22.lv === 22 && e22.charges === 1 && e22.evo === 'ult', e22);
    await t.game((s) => { s.run.ultGauge = 0; return 1; });
    await t.sleep(2000);
    const g22 = await t.game((s) => s.run.ultGauge);
    t.check('ult evolution charges faster (~1.5%/s)', g22 > 2.4 && g22 < 4.5, g22);
    await t.game((s) => { for (let i = 0; i < 6; i++) s.fireEnemyBullet({ x: 100 + i * 50, y: 200, angleRad: Math.PI / 2, speed: 50, size: 'small' }); return 1; });
    const b0 = await t.game((s) => s.enemyBullets.countActive(true));
    await t.page.keyboard.press('r');
    await t.sleep(50);
    const b1 = await t.game((s) => s.enemyBullets.countActive(true));
    t.check('ult evolution clears enemy bullets', b0 >= 6 && b1 === 0, { b0, b1 });
    await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
    await t.sleep(400);
    const n23 = await t.game((s) => ({ lv: s.run.powerLevel, text: s.hud.bannerText.text, shown: s.hud.bannerText.visible }));
    t.check('Lv23 shows the faint charge notice', n23.lv === 23 && n23.shown && n23.text === '궁극기 충전 X2', n23);
    await t.game((s) => { const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = o; return 1; });
    await t.sleep(400);
    const n24 = await t.game((s) => ({ lv: s.run.powerLevel, text: s.hud.bannerText.text }));
    await t.game((s) => { s.run.ultCharges = 1; return 1; });
    await t.page.keyboard.press('r');
    await t.sleep(400);
    const w24 = await t.game((s) => ({ final: s.ultWaveFinal, visible: s.ultWave.visible }));
    await t.page.screenshot({ path: `${OUT}/ultimate-final-wave.png` });
    t.check('Lv24 notice and golden final wave', n24.lv === 24 && n24.text === '궁극기 최종 진화' && w24.final && w24.visible, { n24, w24 });
    await t.sleep(1700);
    const gone = await t.game((s) => s.hud.bannerText.visible);
    t.check('notice fades after ~1.5s', gone === false, gone);
    ```
    - `openEvolutionPicker`·`chooseEvolution`은 TS `private`이지만 런타임에는 호출할 수 있다(다른 e2e와 같은 방식).
    - `lib.start()`가 상한을 끄므로(`powerCapOn=false`) Lv22 → 23 → 24 픽업이 막히지 않는다.
    - `dropPowerup` 위치는 플레이어 바로 위(자석 범위 안)라 400ms 안에 먹힌다.
- `README.md`; modify
  - `## 게임 규칙`의 무기 줄:
    - `펫이 1초마다 유도탄 1~5발(17~21, 탄 피해 4.7~5.5)` → `펫이 1초마다 가장 가까운 적을 향해 직선 탄 1~5발(17~21, 탄 피해 4.7~5.5)`
    - 이어서 추가: ` → Lv22에 진화 3장 중 하나를 클릭해 선택(Lv22~24, 만렙 24): 펫 추가(반대편 펫 3→5발) / 무기 증강(광선 탄 2줄, 점점 굵게) / 궁극기 증강(사용권 +1, 충전 ×1.5→×2→×2.5, 적 탄 제거, Lv24 금빛 파동·보스 15%)`
  - 같은 줄의 `21단계에서 P를 또 먹으면 5초 연사 가속` → `24단계(만렙)에서 P를 또 먹으면 5초 연사 가속`
  - 새 줄(파워업 줄 다음):
    `- **레벨 상한**: 1차 보스 전 Lv8, 1차 보스전 중 Lv13, 1차 처치 후 Lv19, 2차 보스전부터 Lv24. 상한에 걸린 P는 코인 1개로 떨어집니다.`
  - 실제 문구는 `grep -n "유도탄\|21단계" README.md`로 찾아 맞춘다.

### I04. 통합 검증
- e2e 12개 스위트를 모두 돌린다. 이 계획은 무기, 펫, 아이템, 궁극기, HUD에 걸쳐 있다.
- 세션이 끊기면 개발 서버와 e2e가 함께 종료되는 일이 있었다(exit 137). 백그라운드 실행 + 로그 파일(`> scratchpad/e2e-all.log`)로 돌린다.
- 무작위 출현 때문에 가끔 실패하는 기존 체크 4건이 실패하면 해당 스위트만 다시 돌려 확인하고 보고한다.
  - combat "2 unlock schedule"
  - combat "7 ultimate"
  - mines "all ship kinds appear"
  - weapon-powerups "Lv1 shot count"

## Acceptance Criteria
- [ ] 궁극기 진화 Lv22에서 사용권 +1, 충전 ×1.5, 궁극기가 적 탄을 모두 지운다.
- [ ] Lv23에서 충전 ×2와 안내 문구 `궁극기 충전 X2`가 나온다.
- [ ] Lv24에서 충전 ×2.5, 금빛 5겹 파동·섬광, 보스 15%, `궁극기 최종 진화`가 나온다.
- [ ] 안내 문구는 화면 위쪽에 은은하게 1.5초만 깜빡이고, 다른 진화에서는 나오지 않는다.
- [ ] README가 레벨 상한·진화·펫 사격을 반영한다.
- [ ] e2e 12개 스위트 PASS(무작위 흔들림은 재실행 확인).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`
- 스크린샷 `ultimate-final-wave.png`, `evolution-cards.png` 육안 확인

## Commit Message
```text
feat(ultimate): ult evolution with faster charge, bullet clear and a golden final wave

Plan: 2026-12-04-level-caps-evolution
Phase: P01-level-caps-evolution
Task: T04-ult-evolution

- Lv22 +1 stored charge, charge x1.5 and bullet clear; Lv23 x2; Lv24 x2.5, golden 5-ring wave, 15% boss damage
- faint 1.5s top notices for the ult evolution; README documents caps, evolutions and aimed pets
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: dff6ada
