# Task: T01 상점 규칙 · 보관함 저장 (순수 로직)

## Status: done

## Goal
상점 규칙을 phaser 없이 테스트할 수 있는 순수 모듈로 만든다. 화면(T02)과 게임(T03)은 이 모듈만 부른다.
- 쉴드 50코인, 궁극기 150코인. 각각 최대 1개를 보관하고, 브라우저에 저장한다.
- 구매하면 코인이 줄고 보관함 +1, 사용하면 보관함 −1이다.

## Decision Summary
- **D02·D03·D04·D05([결정 문서](../../../decisions/2026-12-07-shop.md)).**
- 저장 방식은 기존 `coinBank.ts`·`localBest.ts`와 같다.
  - `StorageLike`와 `defaultStorage()`를 쓴다.
  - 저장소가 깨졌거나 막혀 있어도 예외 없이 기본값으로 동작한다.

## Implementation

### I01. 코인 차감
- Related Files:
  - `app/src/logic/coinBank.ts` :: `spendCoins`(new); modify
#### Details
- `depositCoins` 아래에 추가한다.
  ```ts
  /** Takes `amount` coins if the bank holds enough. Returns whether it did and the (new) total. */
  export function spendCoins(amount: number, storage: StorageLike | null = defaultStorage()): { ok: boolean; total: number } {
    const current = loadCoinBank(storage);
    if (!isCount(amount) || amount > current) return { ok: false, total: current };
    const total = current - amount;
    try {
      storage?.setItem(COIN_BANK_KEY, JSON.stringify(total));
    } catch {
      return { ok: false, total: current }; // could not save: do not hand out the item
    }
    return { ok: true, total };
  }
  ```
  - 저장에 실패하면 구매도 실패로 본다. 코인은 그대로인데 아이템만 생기는 일을 막기 위해서다.
  - `amount === 0`이면 `ok: true`(가격 0인 상품은 없지만 일관성 유지).

### I02. 상점 모듈
- Related Files:
  - `app/src/logic/shop.ts`; new
#### Details
- ```ts
  // Pure: must not import phaser.
  import { loadCoinBank, spendCoins } from './coinBank';
  import { defaultStorage, type StorageLike } from './localBest';

  export type ShopItem = 'shield' | 'ult';

  /** price in coins; each item can be held at most `max` at a time */
  export const SHOP_ITEMS: Record<ShopItem, { price: number; max: number; title: string; desc: string }> = {
    shield: { price: 50, max: 1, title: '쉴드', desc: '게임 중 Q로 사용\n피격 1회 무효' },
    ult: { price: 150, max: 1, title: '궁극기', desc: '다음 판을\nULT ×1로 시작' },
  };

  export const SHOP_KEY = 'skyadventure.shop';

  export interface ShopInventory {
    shield: number;
    ult: number;
  }

  const clampCount = (v: unknown, max: number): number =>
    typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? Math.min(v, max) : 0;

  export function loadInventory(storage: StorageLike | null = defaultStorage()): ShopInventory {
    try {
      const raw = storage?.getItem(SHOP_KEY);
      if (!raw) return { shield: 0, ult: 0 };
      const v = JSON.parse(raw) as Partial<Record<ShopItem, unknown>>;
      return { shield: clampCount(v?.shield, SHOP_ITEMS.shield.max), ult: clampCount(v?.ult, SHOP_ITEMS.ult.max) };
    } catch {
      return { shield: 0, ult: 0 };
    }
  }

  function saveInventory(inv: ShopInventory, storage: StorageLike | null): boolean {
    try {
      storage?.setItem(SHOP_KEY, JSON.stringify(inv));
      return true;
    } catch {
      return false;
    }
  }

  export type BuyResult =
    | { ok: true; coins: number; inventory: ShopInventory }
    | { ok: false; reason: 'owned' | 'coins'; coins: number; inventory: ShopInventory };

  /** Buys one `item`: fails when already holding the max ('owned') or short of coins ('coins'). */
  export function buyItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): BuyResult {
    const inventory = loadInventory(storage);
    const coins = loadCoinBank(storage);
    if (inventory[item] >= SHOP_ITEMS[item].max) return { ok: false, reason: 'owned', coins, inventory };
    const paid = spendCoins(SHOP_ITEMS[item].price, storage);
    if (!paid.ok) return { ok: false, reason: 'coins', coins: paid.total, inventory };
    const next = { ...inventory, [item]: inventory[item] + 1 };
    saveInventory(next, storage);
    return { ok: true, coins: paid.total, inventory: next };
  }

  /** Uses up one held `item` (run start for ult, Q press for shield). Returns false when none is held. */
  export function takeItem(item: ShopItem, storage: StorageLike | null = defaultStorage()): boolean {
    const inventory = loadInventory(storage);
    if (inventory[item] <= 0) return false;
    saveInventory({ ...inventory, [item]: inventory[item] - 1 }, storage);
    return true;
  }
  ```
  - 저장소가 `null`이면(브라우저 저장 불가) `loadInventory`는 0, `buyItem`은 코인 0이라 `'coins'`로 실패한다.
  - `takeItem`은 저장에 실패해도 `true`를 돌려준다. 아이템은 이미 쓰였고, 다음에 다시 쓰일 수 있는 정도의 손해는 허용한다.

### I03. 단위 테스트
- Related Files:
  - `app/test/logic/shop.test.ts`; new
  - `app/test/logic/coins.test.ts` :: `describe('coin bank')`; modify — `spendCoins` 테스트 추가
#### Details
- `coins.test.ts`: import에 `spendCoins` 추가. `describe('coin bank')` 안에 추가한다.
  ```ts
  it('spends only when the bank holds enough', () => {
    const s = memStorage({ [COIN_BANK_KEY]: '60' });
    expect(spendCoins(50, s)).toEqual({ ok: true, total: 10 });
    expect(spendCoins(50, s)).toEqual({ ok: false, total: 10 });
    expect(spendCoins(-1, s)).toEqual({ ok: false, total: 10 });
    expect(s.m.get(COIN_BANK_KEY)).toBe('10');
  });
  ```
- `shop.test.ts`: 파일 안에 같은 `memStorage` 헬퍼를 둔다(`coins.test.ts` 34~37행과 같은 코드).
  - 가격·상한: `SHOP_ITEMS.shield.price === 50`, `SHOP_ITEMS.ult.price === 150`, 두 `max === 1`
  - 빈 저장소 → `loadInventory` = `{ shield: 0, ult: 0 }`
  - 깨진 값: `'{oops'`, `'{"shield":-1,"ult":"1"}'` → 0/0. `'{"shield":5,"ult":1}'` → `{ shield: 1, ult: 1 }`(상한으로 자름)
  - 구매 성공: 코인 200 → `buyItem('shield')` → `{ ok: true, coins: 150, inventory: { shield: 1, ult: 0 } }`. 저장소의 `SHOP_KEY`와 `COIN_BANK_KEY`('150')를 확인한다.
  - 보유 중: 이어서 `buyItem('shield')` → `{ ok: false, reason: 'owned', coins: 150 }`, 코인 그대로
  - 코인 부족: 코인 100 → `buyItem('ult')` → `{ ok: false, reason: 'coins', coins: 100 }`, 보관함 그대로
  - 궁극기 구매: 코인 150 → `buyItem('ult')` → `ok: true, coins: 0`
  - 소모: 보관 1 → `takeItem('shield')` → true, 보관함 0. 다시 → false.
  - 저장 실패: `setItem`이 예외를 던지는 저장소(코인 200) → `buyItem('shield')`가 `{ ok: false, reason: 'coins' }`(코인 저장 실패로 지급 안 함)

## Acceptance Criteria
- [ ] 쉴드 50·궁극기 150으로 살 수 있고, 각각 1개를 넘으면 살 수 없다.
- [ ] 코인이 모자라면 살 수 없고, 코인과 보관함은 그대로다.
- [ ] 보관함은 브라우저에 저장되며, 깨진 값은 0으로 읽는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS

## Commit Message
```text
feat(shop): shop rules and a saved inventory (shield 50, ultimate 150, one each)

Plan: 2026-12-07-shop
Phase: P01-shop
Task: T01-shop-rules

- logic/shop.ts: prices, browser-saved inventory, buyItem (max 1 each), takeItem
- coinBank.spendCoins: takes coins only when the bank holds enough and the total is saved
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 84b3307
