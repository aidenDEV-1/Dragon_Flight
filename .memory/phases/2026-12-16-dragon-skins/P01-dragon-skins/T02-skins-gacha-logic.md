# Task: T02 스킨 저장 · 추첨 · 쉴드/궁극기 쌓기 · 스킨 색표

## Status: pending

## Goal
순수 로직(Phaser 없이 Vitest로 검증)이 생긴다: ① 스킨 보유·장착·뽑힌 횟수 저장, ② 500코인 추첨(꽝 57 / 쉴드 25 / 궁극기 15 / 용 3), ③ 쉴드·궁극기 보유 개수 제한 없음, ④ 스킨별 효과 색표. 상점 화면은 "1개까지" 문구를 보유 개수 표시로 바꾼다. 추첨·장착 화면은 만들지 않는다(상점 디자인 대기).

## Decision Summary
- [D02~D05, D08](../../../decisions/2026-12-16-dragon-skins.md). 확률·가격은 상수 한 곳(`GACHA`). 중복 용도 "그 용이 나옴"으로 처리하고 횟수만 센다(성급 재료). 코인 반환 없음.
- 기본 보라(`violet`)는 항상 보유, 저장값이 망가지면 보라로.

## Implementation

### I01. 스킨 저장 (`src/logic/skins.ts`, new)

- Related Files:
  - `app/src/logic/skins.ts` :: `SKIN_IDS`, `NEW_SKINS`, `SkinId`, `NewSkinId`, `DEFAULT_SKIN`, `SKINS_KEY`, `SkinState`, `loadSkins`, `isSkinOwned`, `addSkinPull`, `equipSkin` — new
  - `app/src/logic/localBest.ts` :: `defaultStorage`, `StorageLike` — read-only (import)

#### Details
```ts
// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** violet = the original dragon (always owned); the other five come from the gacha (2026-12-16-dragon-skins) */
export const SKIN_IDS = ['violet', 'jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
export const NEW_SKINS = ['jade', 'ice', 'ember', 'pearl', 'obsidian'] as const;
export type NewSkinId = (typeof NEW_SKINS)[number];
export const DEFAULT_SKIN: SkinId = 'violet';
export const SKINS_KEY = 'skyadventure.skins';

export interface SkinState {
  equipped: SkinId;
  /** times each skin came out of the gacha (> 0 = owned; duplicates feed the future star ranks) */
  pulls: Record<NewSkinId, number>;
}

const isSkinId = (v: unknown): v is SkinId => typeof v === 'string' && (SKIN_IDS as readonly string[]).includes(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);
const emptyPulls = (): Record<NewSkinId, number> => ({ jade: 0, ice: 0, ember: 0, pearl: 0, obsidian: 0 });

export function isSkinOwned(state: SkinState, id: SkinId): boolean {
  return id === 'violet' || state.pulls[id] > 0;
}

/** Saved skins; anything broken reads as violet with nothing pulled. An equipped skin that is not owned falls back to violet. */
export function loadSkins(storage: StorageLike | null = defaultStorage()): SkinState {
  try {
    const raw = storage?.getItem(SKINS_KEY);
    if (!raw) return { equipped: DEFAULT_SKIN, pulls: emptyPulls() };
    const v = JSON.parse(raw) as { equipped?: unknown; pulls?: Record<string, unknown> } | null;
    const pulls = emptyPulls();
    for (const id of NEW_SKINS) pulls[id] = count(v?.pulls?.[id]);
    const state: SkinState = { equipped: isSkinId(v?.equipped) ? v.equipped : DEFAULT_SKIN, pulls };
    if (!isSkinOwned(state, state.equipped)) state.equipped = DEFAULT_SKIN;
    return state;
  } catch {
    return { equipped: DEFAULT_SKIN, pulls: emptyPulls() };
  }
}

function saveSkins(state: SkinState, storage: StorageLike | null): boolean {
  try {
    storage?.setItem(SKINS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** One more copy of `id` from the gacha (the first one makes it owned). Returns the new state. */
export function addSkinPull(id: NewSkinId, storage: StorageLike | null = defaultStorage()): SkinState {
  const state = loadSkins(storage);
  const next: SkinState = { ...state, pulls: { ...state.pulls, [id]: state.pulls[id] + 1 } };
  saveSkins(next, storage);
  return next;
}

/** Equips an owned skin (takes effect from the next run). False when not owned or not saved. */
export function equipSkin(id: SkinId, storage: StorageLike | null = defaultStorage()): boolean {
  const state = loadSkins(storage);
  if (!isSkinOwned(state, id)) return false;
  return saveSkins({ ...state, equipped: id }, storage);
}
```

### I02. 쉴드·궁극기 쌓기 (`src/logic/shop.ts`)

- Related Files:
  - `app/src/logic/shop.ts` :: `SHOP_ITEMS`, `clampCount`, `loadInventory`, `BuyResult`, `buyItem`, `addItem` — modify
  - `app/src/scenes/ShopScene.ts` :: hint 문구, `buy`, `refresh` — modify

#### Details
- `SHOP_ITEMS`에서 `max` 필드를 지운다: `Record<ShopItem, { price: number; title: string; desc: string }>`. 주석 "price in coins; items stack (no limit, 2026-12-16)".
- 보관 상한(망가진 값 방어용): `export const SHOP_STACK_CAP = 9999;` `clampCount(v)`는 `Number.isSafeInteger(v) && v > 0 ? Math.min(v, SHOP_STACK_CAP) : 0` (두 번째 인자 제거). `loadInventory`에서 `clampCount(v?.shield)`, `clampCount(v?.ult)`.
- `BuyResult` 실패 사유는 `'coins'`만: `{ ok: false; reason: 'coins'; coins: number; inventory: ShopInventory }`.
- `buyItem`: `owned` 검사 줄 삭제. 나머지 그대로(코인 저장 실패 시 물건 안 줌).
- 새 함수(추첨이 씀):
  ```ts
  /** Adds one `item` (gacha prize). Returns the new inventory. */
  export function addItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): ShopInventory {
    const inventory = loadInventory(storage);
    const next = { ...inventory, [item]: Math.min(inventory[item] + 1, SHOP_STACK_CAP) };
    saveInventory(next, storage);
    return next;
  }
  ```
- ShopScene:
  - 힌트 `'카드를 클릭해서 구매 (각 1개까지)'` → `'카드를 클릭해서 구매 (여러 개 보관 가능)'`.
  - `buy()`: `else if (r.reason === 'owned') …` 줄 삭제 → `else this.showMessage('코인이 부족합니다', COLORS.danger);`.
  - `refresh()`: `const n = inv[item]; this.ownedTexts[item].setText(n > 0 ? \`보유 ${n}개\` : '미보유').setColor(n > 0 ? COLORS.accent : COLORS.muted);`
  - `SHOP_ITEMS[item].max` 참조가 남지 않게(tsc가 잡는다).

### I03. 추첨 (`src/logic/gacha.ts`, new)

- Related Files:
  - `app/src/logic/gacha.ts` :: `GACHA`, `GachaPrize`, `drawGacha`, `GachaResult`, `pullGacha` — new
  - `app/src/logic/coinBank.ts` :: `spendCoins`, `loadCoinBank` — read-only

#### Details
```ts
// Pure: must not import phaser.
import { spendCoins } from './coinBank';
import { defaultStorage, type StorageLike } from './localBest';
import { addItem } from './shop';
import { addSkinPull, NEW_SKINS, type NewSkinId } from './skins';

/** 500-coin draw (2026-12-16-dragon-skins D02): weights in percent, in draw order. A dragon is one of the five, evenly. */
export const GACHA = {
  price: 500,
  weights: { miss: 57, shield: 25, ult: 15, dragon: 3 },
} as const;

export type GachaPrize = { kind: 'miss' } | { kind: 'shield' } | { kind: 'ult' } | { kind: 'dragon'; skin: NewSkinId };

/** rand() in [0, 1): called once, and once more for which dragon. */
export function drawGacha(rand: () => number): GachaPrize {
  const w = GACHA.weights;
  const total = w.miss + w.shield + w.ult + w.dragon;
  let r = Math.min(Math.max(rand(), 0), 0.999999) * total;
  if ((r -= w.miss) < 0) return { kind: 'miss' };
  if ((r -= w.shield) < 0) return { kind: 'shield' };
  if ((r -= w.ult) < 0) return { kind: 'ult' };
  const i = Math.min(NEW_SKINS.length - 1, Math.floor(Math.min(Math.max(rand(), 0), 0.999999) * NEW_SKINS.length));
  return { kind: 'dragon', skin: NEW_SKINS[i] };
}

export type GachaResult = { ok: true; prize: GachaPrize; coins: number } | { ok: false; reason: 'coins'; coins: number };

/** Pays GACHA.price and hands out the prize (shield / ult into the inventory, a dragon pull into the skins). */
export function pullGacha(rand: () => number = Math.random, storage: StorageLike | null = defaultStorage()): GachaResult {
  const paid = spendCoins(GACHA.price, storage);
  if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total };
  const prize = drawGacha(rand);
  if (prize.kind === 'shield' || prize.kind === 'ult') addItem(prize.kind, storage);
  else if (prize.kind === 'dragon') addSkinPull(prize.skin, storage);
  return { ok: true, prize, coins: paid.total };
}
```
- 순환 import 없음(gacha → shop, skins; shop·skins는 gacha를 모른다).

### I04. 스킨 색표 (`src/config/skins.ts`, new)

- Related Files:
  - `app/src/config/skins.ts` :: `SkinPalette`, `SKIN_PALETTES` — new
  - `app/src/config/crescent.ts` :: `CRESCENT_STYLES`, `CrescentLook` — read-only (보라 값의 출처)
  - `app/src/config/constants.ts` :: `COLORS.playerBullet`(0x80d8ff), `COLORS.leaf`(0x86efac), `COLORS.pet`(0x80deea) — read-only

#### Details
- 값의 근거: 보라 색의 밝기·채도는 그대로 두고, 색상(hue)만 그 스킨의 같은 레벨 공격 그림의 평균 색상으로 바꿨다(계획 때 측정; 원 스크립트 scratchpad `palette.py`). playerBullet ← `breath-early-1`, leaf ← `breath-dragon-17`(잎 그림을 그 색상으로 다시 칠함, T01과 같은 값), pet(대시 잔상) ← `player-dragon-0`, crescent ← 레벨별 그림.
```ts
import { COLORS } from './constants';
import { CRESCENT_STYLES, type CrescentLook } from './crescent';
import type { SkinId } from '../logic/skins';

/** Effect colors that follow the equipped dragon: hit sparks / muzzle flash per level, early shots, the Lv4-8 leaf, the dash afterimage. */
export interface SkinPalette {
  playerBullet: number;
  leaf: number;
  pet: number;
  crescent: Record<CrescentLook, number>;
}

const violetCrescent = Object.fromEntries(Object.entries(CRESCENT_STYLES).map(([k, s]) => [k, s.color])) as Record<CrescentLook, number>;

export const SKIN_PALETTES: Record<SkinId, SkinPalette> = {
  violet: { playerBullet: COLORS.playerBullet, leaf: COLORS.leaf, pet: COLORS.pet, crescent: violetCrescent },
  jade: {
    playerBullet: 0x80fff8, leaf: 0x86ef8f, pet: 0x80ea91,
    crescent: { crescent: 0xd5ffe5, crescentAmber: 0xb4fed0, crescentOrange: 0x84fcb1, crescentEmber: 0x55f797, crescentBlaze: 0x33ea77, crescentInferno: 0x46ef81, dragon17: 0x79f984, dragon18: 0xabfcb3, dragon19: 0xb5fdbc, dragon20: 0x8bfa9b, dragon21: 0xd0feda },
  },
  ice: {
    playerBullet: 0x8095ff, leaf: 0x86dcef, pet: 0x80b5ea,
    crescent: { crescent: 0xd5f8ff, crescentAmber: 0xb4f2fe, crescentOrange: 0x84e9fc, crescentEmber: 0x55dcf7, crescentBlaze: 0x33cdea, crescentInferno: 0x46d5ef, dragon17: 0x79e2f9, dragon18: 0xabedfc, dragon19: 0xb5f0fd, dragon20: 0x8be4fa, dragon21: 0xd0f4fe },
  },
  ember: {
    playerBullet: 0xffe880, leaf: 0xef9486, pet: 0xea8080,
    crescent: { crescent: 0xffd5d7, crescentAmber: 0xfeb4b8, crescentOrange: 0xfc8490, crescentEmber: 0xf7555d, crescentBlaze: 0xea333f, crescentInferno: 0xef4650, dragon17: 0xf98b79, dragon18: 0xfcb6ab, dragon19: 0xfdc0b5, dragon20: 0xfa9f8b, dragon21: 0xfedad0 },
  },
  pearl: {
    playerBullet: 0xffdf80, leaf: 0xefce86, pet: 0xeab780,
    crescent: { crescent: 0xfff3d5, crescentAmber: 0xfee9b4, crescentOrange: 0xfcd984, crescentEmber: 0xf7c755, crescentBlaze: 0xeab333, crescentInferno: 0xefbc46, dragon17: 0xf9d179, dragon18: 0xfce3ab, dragon19: 0xfde7b5, dragon20: 0xfad88b, dragon21: 0xfef0d0 },
  },
  obsidian: {
    playerBullet: 0x80d9ff, leaf: 0x86efcc, pet: 0x80eae0,
    crescent: { crescent: 0xd5fff6, crescentAmber: 0xb4feef, crescentOrange: 0x84fce2, crescentEmber: 0x55f7d5, crescentBlaze: 0x33eabe, crescentInferno: 0x46efc5, dragon17: 0x79f9ce, dragon18: 0xabfcdf, dragon19: 0xb5fde5, dragon20: 0x8bfad7, dragon21: 0xd0fef2 },
  },
};
```
- `config/skins.ts`가 `logic/skins.ts`의 **타입만** import(`import type`) — logic은 config를 모르므로 순환 없음.

### I05. 유닛 테스트

- Related Files:
  - `app/test/logic/skins.test.ts` — new
  - `app/test/logic/gacha.test.ts` — new
  - `app/test/config/skins.test.ts` — new
  - `app/test/logic/shop.test.ts` — modify

#### Details
- 공통 `memStorage` 도우미는 shop.test.ts의 것을 각 파일에 복사(기존 관례).
- skins.test.ts:
  - 빈 저장 → `{ equipped: 'violet', pulls: 모두 0 }`; 망가진 JSON → 같음; `null` 저장소 → 같음.
  - `{"equipped":"jade","pulls":{"jade":0}}` → 보유 아님 → equipped `'violet'`.
  - `{"equipped":"jade","pulls":{"jade":2,"ice":-1,"ember":"3"}}` → equipped jade, pulls jade 2, ice 0, ember 0.
  - `equipSkin('ice')` 보유 전 false(저장 안 바뀜) → `addSkinPull('ice')` → pulls.ice 1 → `equipSkin('ice')` true → `loadSkins().equipped === 'ice'`. `addSkinPull('ice')` 한 번 더 → 2(중복은 횟수만).
  - `equipSkin('violet')`은 항상 true.
- gacha.test.ts:
  - `GACHA.price === 500`, 가중치 합 100, dragon 3.
  - `drawGacha(() => 0)` → miss; `0.569` → miss; `0.5701` → shield; `0.819` → shield; `0.8201` → ult; `0.969` → ult; `0.9701` 다음 0 → `{ dragon, skin: 'jade' }`; `0.9701` 다음 0.99 → obsidian; `1` 다음 1 → obsidian(범위 밖 값도 안전). 시퀀스는 `const seq = (...xs: number[]) => () => xs.shift() ?? 0`. 경계값 그대로(0.57 등)를 쓰지 말 것: `0.57 * 100 === 56.99999999999999`라 부동소수 오차로 꽝이 된다.
  - 시드 고정 의사난수(예: `let x = 1; () => (x = (x * 48271) % 2147483647) / 2147483647`)로 100 000회: 용 비율 0.03 ± 0.005, 꽝 0.57 ± 0.01, 5종이 각각 0.006 ± 0.002.
  - `pullGacha`: 코인 499 → `{ ok: false, reason: 'coins', coins: 499 }`, 아무것도 안 바뀜. 코인 1000 + shield 결과 → coins 500, inventory.shield 1; 다시 shield → 2(쌓임). dragon 결과 → skins.pulls 해당 +1, 코인 500 차감.
- config/skins.test.ts:
  - `SKIN_PALETTES.violet.crescent`가 `CRESCENT_STYLES`의 색과 같다.
  - 6개 스킨 모두 crescent 키 11개, 각 스킨 안에서 11색이 모두 다르다.
  - 다섯 새 스킨의 dragon21 색이 보라의 것과 다르다.
- shop.test.ts:
  - 첫 it: 가격 50/150, `max` 기대 2줄을 `SHOP_STACK_CAP === 9999`로 교체, 제목 'sells a shield for 50 and an ultimate for 150; items stack'.
  - `'{"shield":5,"ult":1}'` → `{ shield: 5, ult: 1 }`(이제 5 그대로). `'{"shield":99999}'` → 9999.
  - 'buys, then refuses a second one while held' → 'buys twice: items stack': 200코인 → shield 구매 2번 → `{ ok: true, coins: 100, inventory: { shield: 2, ult: 0 } }`.
  - `addItem('ult')` 두 번 → ult 2.

### I06. 상점 e2e 문구 맞춤 (`app/e2e/shop.mjs`)
- 시작 코인 `'200'` → `'400'`.
- 쉴드 구매 체크: `400 → 350, shield 1`. 두 번째 클릭: `'second shield stacks: 350 → 300, shield 2'` (`s2.coins === '300' && s2.shop.shield === 2`, 메시지 '구매 완료' 포함).
- 궁극기: `300 → 150, ult 1` (`s3.coins === '150' && s3.shop.ult === 1`).
- 코인 부족: `localStorage.setItem('skyadventure.coins', '100')` 뒤 궁극기 클릭 → `s4.coins === '100' && s4.shop.ult === 1`(그대로) && 메시지 '부족'. (기존처럼 shop을 덮어쓰지 않는다.)
- 명예의 전당 구매 수 `=== 3`.
- 보유 표시: 쉴드 두 번 산 뒤 `ownedTexts.shield.text === '보유 2개'` 체크 추가.
- 1행 주석 "max one each" → "items stack".
- 게임 안 부분(START 뒤 ULT ×1, Q 쉴드)은 T04에서 바꾼다 — 이 Task에서는 그대로 통과해야 한다(자동 궁극기 사용은 T04 전까지 유지).

## Acceptance Criteria
- [ ] `npx vitest run` 전부 통과(새 테스트 포함).
- [ ] 상점에서 쉴드를 여러 번 살 수 있고 "보유 N개"가 보인다.
- [ ] `pullGacha`로 받은 쉴드·궁극기는 상점 보유 개수에 더해지고, 용은 `skyadventure.skins`의 pulls에 쌓인다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.
- dev 서버(5180)에서 `node app/e2e/run-all.mjs shop hof` — 통과.

## Commit Message
```text
feat(skins): skin ownership, the 500-coin gacha and stacking items

Plan: 2026-12-16-dragon-skins
Phase: P01-dragon-skins
Task: T02-skins-gacha-logic

- skins.ts saves the equipped skin and how often each one was pulled
- gacha.ts draws miss 57 / shield 25 / ultimate 15 / dragon 3 for 500 coins
- Shields and ultimates stack; the shop shows how many are held
- Per-skin effect palettes measured from each skin's art
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
