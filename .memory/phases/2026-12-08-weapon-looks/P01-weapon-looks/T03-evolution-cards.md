# Task: T03 Lv22 진화 카드 조정

## Status: done

## Goal
Lv22에 뜨는 진화 카드 3장을 더 읽기 쉽고 고르기 쉽게 바꾼다.
- 카드를 키운다.
- 레벨별(Lv22/23/24) 효과를 한 줄씩 보여 준다.
- 번호 배지를 달고, 키보드 1·2·3으로도 고를 수 있게 한다.

사용자는 "22레벨 3개 선택지 나오는 것도 조정해야 할 것 같다"고 요청했다.

## Decision Summary
- [결정 D04](../../../decisions/2026-12-08-weapon-looks.md): 화면과 조작만 바꾼다. 진화 효과 수치(`weapon.ts` `buildEvolvedSpec`, `evolution.ts`의 배수)는 건드리지 않는다.
- 가운데 카드 중심 (288, 400)은 유지한다. 기존 e2e가 `mouse.click(288, 400)`으로 광선을 고른다.

## Implementation

### I01. 카드 데이터
- Related Files:
  - `app/src/logic/evolution.ts` :: `EVOLUTION_CARDS`; modify
  - `app/test/logic/evolution.test.ts`; modify

#### Details
- `desc`를 `summary`(한 줄 요약)와 `levels`(Lv22/23/24 세 줄)로 바꾼다.
  ```ts
  export interface EvolutionCard {
    id: Evolution;
    title: string;
    /** one-line summary under the title */
    summary: string;
    /** what Lv22 / 23 / 24 give, one line each */
    levels: readonly [string, string, string];
    color: number;
  }

  export const EVOLUTION_CARDS: ReadonlyArray<EvolutionCard> = [
    { id: 'pet', title: '펫 추가', summary: '펫이 하나 더 생겨 함께 사격', levels: ['Lv22  펫 2마리 · 3발', 'Lv23  4발', 'Lv24  5발'], color: 0x80deea },
    { id: 'beam', title: '무기 증강', summary: '관통 광선 2줄로 바뀜', levels: ['Lv22  광선 2줄', 'Lv23  더 굵고 강하게', 'Lv24  최대 굵기'], color: 0x40c4ff },
    { id: 'ult', title: '궁극기 증강', summary: '적 탄까지 지우는 궁극기', levels: ['Lv22  +1회 · 충전 ×1.5', 'Lv23  충전 ×2', 'Lv24  ×2.5 · 금빛 파동'], color: 0xb388ff },
  ];
  ```
- 값의 근거(기존 코드와 일치해야 한다):
  - 펫 `pet2Shots = lv - 19` → 3/4/5발.
  - 광선 beam8/11/14.
  - `ultChargeMultiplier` 1.5/2/2.5, `chooseEvolution`의 `ultCharges += 1`, `isUltFinal` Lv24.
- `evolution.test.ts`의 `EVOLUTION_CARDS` 테스트 옆에 추가한다.
  ```ts
  it('describes Lv22, 23 and 24 on every card', () => {
    for (const card of EVOLUTION_CARDS) {
      expect(card.levels.map((l) => l.slice(0, 4))).toEqual(['Lv22', 'Lv23', 'Lv24']);
      expect(card.summary.length).toBeGreaterThan(0);
    }
  });
  ```

### I02. 카드 화면
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`의 진화 카드 블록(`this.evolutionPicking = false;` ~ `this.evoLayer = ...`); modify

#### Details
- 제목·안내 문구:
  - 제목 `'진화 선택'`의 y를 230에서 215로 옮긴다.
  - 안내 문구를 `'클릭 또는 1 · 2 · 3 키로 고르세요'`로 바꾸고 y를 268에서 252로 옮긴다.
- 카드마다 다음과 같이 배치한다(카드 160×240, 위 280 ~ 아래 520).

  | 요소 | 위치·스타일 |
  | --- | --- |
  | `x` | `GAME_WIDTH / 2 + (i - 1) * 175` → 113 / 288 / 463. 좌우 끝 33~543으로 화면(576) 안 |
  | box | `this.add.rectangle(x, 400, 160, 240, 0x1a2340, 0.95)`. 스트로크·hover·pointerdown은 지금 그대로 |
  | 번호 배지 | `this.add.circle(x - 62, 298, 13, card.color, 0.9)`와 `this.add.text(x - 62, 298, String(i + 1), { fontFamily: FONT_FAMILY, fontSize: '16px', color: '#0b1020', fontStyle: 'bold' }).setOrigin(0.5)` |
  | 아이콘 | y 340. 텍스처·스케일은 지금 그대로(펫 ×2, 나머지 ×1.5) |
  | 제목 | y 388, 20px 굵게 흰색 |
  | 요약 | `card.summary`, y 414, 12px, 색 `'#90a4ae'`, `setOrigin(0.5)` |
  | 레벨 줄 | y 446·468·490(`446 + j * 22`). 13px, 색 `'#cfd8dc'`, `setOrigin(0.5)`. 첫 줄(Lv22)만 `card.color`를 `'#' + card.color.toString(16).padStart(6, '0')`로 바꾼 색 |
- `evoItems.push(...)`에 모든 요소를 넣는다. 배지 원·글자는 box **뒤에** push해야 box 위에 그려진다.
- 레벨 줄의 가장 긴 문자열(`'Lv22  +1회 · 충전 ×1.5'`)이 13px에서 약 140px로 카드 폭(160) 안에 들어온다. 실행 후 스크린샷으로 넘치지 않는지 확인하고, 넘치면 레벨 줄만 12px로 줄인다.

### I03. 1·2·3 키 선택
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`의 키 등록부(`kb.on('keydown-SHIFT', ...)` 근처); modify

#### Details
- `keydown-SHIFT` 등록 바로 다음에 추가한다.
  ```ts
  // evolution cards: 1 / 2 / 3 pick the left / middle / right card (ignored unless the cards are shown)
  (['ONE', 'TWO', 'THREE'] as const).forEach((name, i) => {
    kb.on(`keydown-${name}`, () => { if (this.evolutionPicking) this.chooseEvolution(EVOLUTION_CARDS[i].id); });
  });
  ```
- `chooseEvolution` 첫 줄 `if (!this.evolutionPicking) return;`가 중복 선택을 막는다. 고치지 않는다.
- 일시정지 중(ESC)에는 장면 입력이 멈추므로 따로 막지 않는다.
- 상점 계획의 Q 쉴드 키와 겹치지 않는다.

### I04. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs` — 키보드 선택 확인; modify

#### Details
- `await t.page.screenshot({ path: \`${OUT}/evolution-beam.png\` });` 다음, `await t.game((s) => { s.run.evolution = 'pet'; return 1; });` **앞**에 추가한다.
  ```js
  // keyboard: Lv21 + P opens the cards again; pressing 3 picks the right card (ult)
  await t.game((s) => {
    s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
    s.run.evolution = null; s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
    const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
    return 1;
  });
  await t.sleep(400);
  const kbPick0 = await t.game((s) => s.evolutionPicking);
  await t.page.keyboard.press('Digit3');
  await t.sleep(150);
  const kbPick1 = await t.game((s) => ({ picking: s.evolutionPicking, lv: s.run.powerLevel, evo: s.run.evolution, charges: s.run.ultCharges }));
  t.check('key 3 picks the ult evolution', kbPick0 && !kbPick1.picking && kbPick1.lv === 22 && kbPick1.evo === 'ult' && kbPick1.charges === 1, { kbPick0, kbPick1 });
  ```
  - `Math.random = () => 0.1`로 떨어지는 아이템이 P가 되는 방식은 바로 위 기존 카드 테스트와 같다.
- `evolution-cards.png` 스크린샷(기존)을 Read로 열어 확인한다.
  - 카드 3장이 겹치지 않는다.
  - 번호 배지 1·2·3이 보인다.
  - 레벨 줄이 카드 밖으로 넘치지 않는다.

### I05. README
- Related Files:
  - `README.md` :: `**무기**` 항목의 `Lv22에 진화 3장 중 하나를 클릭해 선택`; modify

#### Details
- `Lv22에 진화 3장 중 하나를 클릭해 선택`을 `Lv22에 진화 3장 중 하나를 클릭하거나 1·2·3 키로 선택(카드에 Lv22~24 효과 표시)`으로 바꾼다.

## Acceptance Criteria
- [ ] Lv22 카드가 160×240으로 커지고, 번호 배지와 Lv22/23/24 효과 세 줄이 보인다.
- [ ] 클릭(기존)과 1·2·3 키로 모두 고를 수 있다. 카드가 없을 때 1·2·3은 아무 일도 하지 않는다.
- [ ] 진화 효과 수치는 바뀌지 않는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs` (백그라운드) — PASS
  - 알려진 간헐 실패는 해당 묶음만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count".
- `evolution-cards.png` 육안 확인.

## Commit Message
```text
feat(evolution): bigger Lv22 cards with per-level effects and 1/2/3 keys

Plan: 2026-12-08-weapon-looks
Phase: P01-weapon-looks
Task: T03-evolution-cards

- cards 160x240 with a number badge, summary and Lv22/23/24 lines
- keys 1/2/3 pick a card while the picker is open
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
