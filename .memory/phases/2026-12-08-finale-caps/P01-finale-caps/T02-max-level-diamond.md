# Task: T02 만렙 드롭 비중 변경, P 대신 다이아

## Status: done

## Goal
Lv32(만렙)에서는 아이템 비중을 P 35 · 보호막 23 · 회복 37 · ULT 5로 바꾸고, P가 뽑히면 P 대신 코인 5개 값의 다이아(코인 크기)가 떨어지게 한다. 만렙 뒤 쓸모없어지는 P를 보상으로 바꾸기 위해서다.

## Decision Summary
- [결정 D04](../../../decisions/2026-12-08-finale-caps.md). T01 완료 상태(`MAX_POWER_LEVEL = 32`)에서 시작한다.
- 다이아는 코인 그룹(`this.coins`)에 넣고 `data.value = 5`로 구분한다. 자석·화면 밖 회수를 코인과 공유한다.
- 코인 풀은 재사용된다. 일반 코인을 꺼낼 때도 텍스처와 value를 매번 다시 설정해야 한다(안 하면 다이아였던 스프라이트가 5코인짜리로 재사용된다).

## Implementation

### I01. 드롭 규칙
- Related Files:
  - `app/src/logic/powerups.ts` :: `MAX_LEVEL_WEIGHTS`(new), `pickPowerupKind`; modify
  - `app/src/logic/coins.ts` :: `COIN.diamondValue`(new); modify

#### Details
```ts
/** at max level (Lv32): fewer P rolls (they become diamonds); shield / heal / ult keep their 15:25:3 ratio */
export const MAX_LEVEL_WEIGHTS = { power: 35, shield: 23, heal: 37, ult: 5 } as const;

/** random ∈ [0, 1): power → shield → heal → ult (normal 60/15/25/3, max level 35/23/37/5) */
export function pickPowerupKind(random: number, atMaxLevel = false): PowerupKind {
  const w = atMaxLevel ? MAX_LEVEL_WEIGHTS : POWERUP_WEIGHTS;
  const t = random * (w.power + w.shield + w.heal + w.ult);
  if (t < w.power) return 'power';
  if (t < w.power + w.shield) return 'shield';
  if (t < w.power + w.shield + w.heal) return 'heal';
  return 'ult';
}
```
- coins.ts `COIN`에 `/** max-level P roll: one diamond worth this many coins */ diamondValue: 5,` 추가.

### I02. 다이아 그림
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.Diamond`(new) = `'diamond'`; modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES` 배열, Coin 항목 바로 뒤; modify

#### Details
```ts
{
  // diamond (max-level P roll, worth COIN.diamondValue): brilliant cut, coin-sized
  key: TextureKeys.Diamond,
  density: RENDER_SCALE,
  width: 18,
  height: 18,
  draw: (g) => {
    const L = { x: 1, y: 7 }, R = { x: 17, y: 7 }, TL = { x: 5, y: 2 }, TR = { x: 13, y: 2 };
    const CL = { x: 6.5, y: 7 }, CR = { x: 11.5, y: 7 }, B = { x: 9, y: 17 };
    g.fillStyle(0x81d4fa); g.fillPoints([TL, CL, L], true); // left crown
    g.fillStyle(0xe1f5fe); g.fillPoints([TL, TR, CR, CL], true); // table
    g.fillStyle(0x4fc3f7); g.fillPoints([TR, R, CR], true); // right crown
    g.fillStyle(0x4fc3f7); g.fillPoints([L, CL, B], true); // left pavilion
    g.fillStyle(0xb3e5fc); g.fillPoints([CL, CR, B], true); // center pavilion
    g.fillStyle(0x0288d1); g.fillPoints([CR, R, B], true); // right pavilion (shade)
    g.lineStyle(1, 0x01579b, 1); g.strokePoints([TL, TR, R, B, L], true, true); // outline
    g.lineStyle(0.6, 0xffffff, 0.7); g.lineBetween(L.x, L.y, R.x, R.y); // girdle
    g.fillStyle(0xffffff, 1); g.fillPoints(burstPoints(6.5, 4, 2.4, 0.6, 4), true); // sparkle
  },
},
```
- `burstPoints(cx, cy, outer, inner, n)`는 BootScene에 이미 있다(ULT 아이콘에서 사용).
- 육안 확인에서 다이아로 안 보이면 색·좌표만 조정하고 크기(18×18)는 유지한다.

### I03. 드롭·획득
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `dropPowerup`, `dropCoins`, `onPlayerGetCoin`; modify

#### Details
- `dropPowerup` 앞부분:
  ```ts
  const atMax = this.run.powerLevel >= MAX_POWER_LEVEL;
  const kind = forced ?? pickPowerupKind(Math.random(), atMax);
  if (kind === 'power' && atMax) {
    this.dropCoins(x, y, 1, false, COIN.diamondValue); // max level: a diamond instead of P
    return;
  }
  ```
  - 이어지는 상한 분기(`capped P becomes one coin`)는 그대로 둔다. `powerCapOn`과 상관없이 만렙이면 다이아다.
- `dropCoins(x, y, n, scatter, value = 1)`로 시그니처를 바꾸고, `coin.setScale(ENEMY_SPRITE_SCALE);` 줄을 바꾼다.
  ```ts
  // pooled: texture and value are reset every time (a diamond sprite may come back as a coin)
  coin.setTexture(value > 1 ? TextureKeys.Diamond : TextureKeys.Coin).setScale(ENEMY_SPRITE_SCALE).setData('value', value);
  ```
- `onPlayerGetCoin`:
  ```ts
  const value = (coin.getData('value') as number | undefined) ?? 1;
  this.run.coins += value;
  if (value > 1) this.hud.flash(`DIAMOND +${value}`);
  ```
- `applyPowerup`의 만렙 연사 가속은 지우지 않는다(만렙 직전 낙하 P의 안전망).

### I04. 단위 테스트
- Related Files: `app/test/logic/powerups.test.ts`; modify

#### Details
- import에 `MAX_LEVEL_WEIGHTS` 추가.
```ts
it.each<[number, PowerupKind]>([
  [0.345, 'power'], [0.355, 'shield'], [0.575, 'shield'], [0.585, 'heal'], [0.945, 'heal'], [0.955, 'ult'],
])('at max level pickPowerupKind(%d) = %s', (r, kind) => {
  expect(pickPowerupKind(r, true)).toBe(kind);
});

it('max level: P is 35%, the rest keep roughly the 15:25:3 ratio', () => {
  const w = MAX_LEVEL_WEIGHTS;
  expect(w.power + w.shield + w.heal + w.ult).toBe(100);
  expect(w.power).toBe(35);
  expect(w.heal / w.shield).toBeCloseTo(25 / 15, 0);
  expect(w.ult).toBeGreaterThan(POWERUP_WEIGHTS.ult);
});
```
- 경계값(0.35, 0.58)은 부동소수 오차로 흔들리므로 쓰지 않는다.

### I05. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify
  - `app/e2e/combat.mjs`; modify

#### Details
- weapon-powerups.mjs
  - T01에서 32로 바꾼 `// back to max for the pickup checks` 줄을 `s.run.powerLevel = 31;`로, 주석을 `// one below max: P icons and normal weights (the diamond check sets Lv32)`로 바꾼다. 아이콘·자석·픽업 검사의 Math.random 값(0.1/0.7/0.9/0.99)이 일반 비중 기준이기 때문이다.
  - 픽업 루프의 power 기대값: `st.rapid > 4000 && st.flash === 'RAPID FIRE!' && st.power === 'Lv MAX ⚡'` → `st.flash === 'POWER UP!' && st.power === 'Lv MAX'` (31 → 32).
  - `t.check('shield absorbs hit', ...)` 바로 뒤에 추가:
  ```js
  // max level (Lv32): a P roll drops a coin-sized diamond worth 5 coins instead of P
  const dia = await t.game((s) => {
    s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true));
    s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
    s.run.powerLevel = 32;
    const c0 = s.run.coins;
    const orig = Math.random; Math.random = () => 0.1;
    s.dropPowerup(120, 200); // far away: stays for the screenshot
    s.dropPowerup(s.player.x, s.player.y - 30);
    Math.random = orig;
    const far = s.coins.getChildren().find((c) => c.active && Math.abs(c.x - 120) < 10);
    return { c0, key: far?.texture.key, w: far?.width, h: far?.height, value: far?.getData('value'), p: s.powerups.countActive(true) };
  });
  await t.page.screenshot({ path: `${OUT}/items-diamond.png` });
  await t.sleep(500);
  const dia2 = await t.game((s) => ({ coins: s.run.coins, flash: s.hud.flashText.text }));
  t.check('Lv32 P roll drops a coin-sized diamond worth 5', dia.key === 'diamond' && dia.w === 36 && dia.h === 36 && dia.value === 5 && dia.p === 0 && dia2.coins - dia.c0 === 5 && dia2.flash === 'DIAMOND +5', { ...dia, ...dia2 });
  await t.game((s) => { s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true)); return 1; });
  ```
- combat.mjs check 8:
  ```js
  const c0 = await t.game((s) => { s.run.powerLevel = 32; s.run.rapidFireUntilMs = 0; const c = s.run.coins; const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 20); Math.random = o; return c; });
  await t.sleep(400);
  const dia = await t.game((s) => ({ coins: s.run.coins, rapid: s.run.rapidFireUntilMs > s.run.elapsedMs }));
  t.check('8 Lv21 fires 5 per shot, P roll at max (Lv32) → diamond +5 coins', shots > 0 && shots % 5 === 0 && dia.coins - c0 >= 5 && !dia.rapid, { shots, c0, ...dia });
  ```
  - `>= 5`인 이유: 같은 시간에 다른 코인을 먹을 수 있다.

### I06. README
- Related Files: `README.md` :: `- **파워업**`, `- **무기**`, `- **코인**`; modify

#### Details
- 파워업 줄 끝에 `. 만렙(Lv32)에서는 비중이 공격 35% · 회복 37% · 보호막 23% · 궁극기 5%로 바뀌고, 공격 대신 다이아(코인 5개)가 떨어집니다` 추가.
- 무기 줄의 `32단계(만렙)에서 P 를 또 먹으면 5초 연사 가속` → `만렙(32)에서는 P 대신 다이아가 떨어집니다`.
- 코인 줄 `보스 30개.` 뒤에 `다이아(만렙 드롭)는 코인 5개.` 추가.

## Acceptance Criteria
- [ ] Lv31 이하의 드롭 비중은 그대로다.
- [ ] Lv32에서 'power'가 뽑히면 코인 크기 다이아가 떨어지고, 먹으면 코인 +5와 `DIAMOND +5`가 뜬다.
- [ ] 다이아가 코인처럼 60px 안에서 끌려온다.
- [ ] 다이아가 누가 봐도 다이아로 보인다(육안).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups combat coins` — `all suites passed`
- 육안 확인: `app/e2e/out/items-diamond.png`

## Commit Message
```text
feat(drops): max-level drops favour items, diamonds worth 5 coins replace P

Plan: 2026-12-08-finale-caps
Phase: P01-finale-caps
Task: T02-max-level-diamond

- at Lv32 the item weights become P 35 / shield 23 / heal 37 / ult 5
- a P roll at Lv32 drops a coin-sized brilliant-cut diamond (+5 coins)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
