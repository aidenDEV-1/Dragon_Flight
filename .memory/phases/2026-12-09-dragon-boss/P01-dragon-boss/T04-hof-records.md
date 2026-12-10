# Task: T04 명예의 전당 기록(이 브라우저)

## Status: pending

## Goal
한 판이 끝날 때마다 그 판의 점수와 5가지 횟수(피격·체력 아이템·아이템 사용·궁극기·대시)가 localStorage `skyadventure.hof`에 반영된다. 상위 7판은 순위로 남고, 5가지는 "한 판 최다" 값만 남는다. 상점에서 살 때마다 누적 구매 횟수가 1 오른다. T05 화면이 이 데이터를 그대로 보여 준다. 이번 Task에는 화면이 없다.

## Decision Summary
- 결정 [D06](../../../decisions/2026-12-09-dragon-boss.md). 서버 없음. 나중에 서버 랭킹으로 바꿀 때 `HofRank`에 이름만 붙이면 되게 모양을 둔다.
- 항목 정의:
  - `hits` 피격 = `applyHit` 결과가 `damaged || shieldBroken`인 횟수(무적 중 무시된 충돌은 안 셈)
  - `heals` 체력 아이템 = 먹은 `heal` 파워업 수(체력이 가득이어도 셈)
  - `items` 아이템 사용 = 먹은 파워업 전부(P·쉴드·체력·궁극기, 레벨 상한으로 코인이 된 P 포함) + 상점 쉴드 Q 사용 + 상점 궁극기로 시작
  - `ults` 궁극기 = `useUltimate`가 실제로 발동한 횟수
  - `dashes` 대시 = `useDash`가 실제로 시작된 횟수
  - `shopBuys` 상점 = 누적 구매 성공 횟수(판과 무관)
- 기존 `skyadventure.localBest`(시작 화면 "내 최고 기록")는 그대로 둔다. 순위표는 별도 키에 따로 쌓는다(이전 판은 순위표에 없음 — 첫 판부터 쌓임).

## Implementation

### I01. 순수 모듈 `hallOfFame.ts`

- Related Files:
  - `app/src/logic/hallOfFame.ts` — new
  - `app/test/logic/hallOfFame.test.ts` — new
  - `app/src/logic/localBest.ts` :: `defaultStorage`, `StorageLike` — read-only(재사용)

#### Details
```ts
// Hall of fame kept in this browser (no server). Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

export const HOF_KEY = 'skyadventure.hof';
export const HOF_RANK_SIZE = 7;

/** counted during one run (RunState.counters) */
export interface RunCounters {
  hits: number;
  heals: number;
  items: number;
  ults: number;
  dashes: number;
}
export type CounterKey = keyof RunCounters;

export interface HofRank {
  score: number;
  kills: number;
  survivalMs: number;
  /** Date.now() when the run ended */
  atMs: number;
  cleared: boolean;
}

export interface HallOfFame {
  /** best runs first, at most HOF_RANK_SIZE */
  ranks: HofRank[];
  /** best single-run value per counter */
  best: RunCounters;
  /** shop purchases so far (all runs) */
  shopBuys: number;
}

export function createCounters(): RunCounters {
  return { hits: 0, heals: 0, items: 0, ults: 0, dashes: 0 };
}

export function emptyHallOfFame(): HallOfFame {
  return { ranks: [], best: createCounters(), shopBuys: 0 };
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);

function parseRank(v: unknown): HofRank | null {
  const r = v as Partial<HofRank> | null;
  if (!r || typeof r.score !== 'number' || typeof r.kills !== 'number' || typeof r.survivalMs !== 'number' || typeof r.atMs !== 'number') return null;
  return { score: r.score, kills: r.kills, survivalMs: r.survivalMs, atMs: r.atMs, cleared: r.cleared === true };
}

export function loadHallOfFame(storage: StorageLike | null = defaultStorage()): HallOfFame {
  try {
    const raw = storage?.getItem(HOF_KEY);
    if (!raw) return emptyHallOfFame();
    const v = JSON.parse(raw) as Partial<{ ranks: unknown[]; best: Partial<Record<CounterKey, unknown>>; shopBuys: unknown }>;
    const ranks = (Array.isArray(v.ranks) ? v.ranks : []).map(parseRank).filter((r): r is HofRank => r !== null);
    const b = v.best ?? {};
    return {
      ranks: sortRanks(ranks).slice(0, HOF_RANK_SIZE),
      best: { hits: count(b.hits), heals: count(b.heals), items: count(b.items), ults: count(b.ults), dashes: count(b.dashes) },
      shopBuys: count(v.shopBuys),
    };
  } catch {
    return emptyHallOfFame();
  }
}

function save(hof: HallOfFame, storage: StorageLike | null): void {
  try {
    storage?.setItem(HOF_KEY, JSON.stringify(hof));
  } catch {
    // ignore: the hall of fame simply isn't persisted
  }
}

/** higher score first; ties: the earlier run stays above */
export function sortRanks(ranks: HofRank[]): HofRank[] {
  return [...ranks].sort((a, b) => b.score - a.score || a.atMs - b.atMs);
}

/** Adds one finished run: ranks keep the top 7, best keeps each counter's max. Returns the new hall and the run's place (1..7, null = not ranked). */
export function addRun(hof: HallOfFame, rank: HofRank, counters: RunCounters): { hof: HallOfFame; place: number | null } {
  const ranks = sortRanks([...hof.ranks, rank]).slice(0, HOF_RANK_SIZE);
  const i = ranks.indexOf(rank);
  const best = { ...hof.best };
  for (const k of Object.keys(best) as CounterKey[]) best[k] = Math.max(best[k], count(counters[k]));
  return { hof: { ...hof, ranks, best }, place: i >= 0 ? i + 1 : null };
}

export function recordRun(rank: HofRank, counters: RunCounters, storage: StorageLike | null = defaultStorage()): { hof: HallOfFame; place: number | null } {
  const r = addRun(loadHallOfFame(storage), rank, counters);
  save(r.hof, storage);
  return r;
}

export function recordShopBuy(storage: StorageLike | null = defaultStorage()): HallOfFame {
  const hof = loadHallOfFame(storage);
  const next = { ...hof, shopBuys: hof.shopBuys + 1 };
  save(next, storage);
  return next;
}
```
- Test cases(`hallOfFame.test.ts`, 메모리 저장소 `const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };`):
  1. 빈 저장소 → `emptyHallOfFame()`과 같음. 깨진 JSON(`'{'`) → 빈 값.
  2. 점수 100·300·200 세 판 → ranks 점수 순서 [300, 200, 100], 각각 place 1·1·2.
  3. 8판(점수 10..80) 넣으면 7개만 남고 10점은 빠지며, 10점 판의 place는 null.
  4. 동점: 먼저 끝난 판(atMs 작음)이 위.
  5. best는 항목별 최댓값: {hits 3, dashes 1} 다음 {hits 1, dashes 5} → {hits 3, dashes 5}.
  6. `recordShopBuy` 두 번 → shopBuys 2, ranks·best 그대로.
  7. 음수·소수·문자열 카운터는 0으로 읽힘(`loadHallOfFame`에 `{"best":{"hits":-2,"heals":1.5,"ults":"9"}}`).

### I02. 한 판 동안 세기

- Related Files:
  - `app/src/logic/runState.ts` :: `RunState.counters`, `createRunState` — modify
  - `app/src/scenes/GameScene.ts` :: `damagePlayer`, `onPlayerGetPowerup`, `useUltimate`, `useDash`, `useShopShield`, `create`, `endRun` — modify

#### Details
- `RunState`에 필드 추가(`isOver` 위): `/** hall of fame counters for this run */ counters: RunCounters;` / `createRunState()`에 `counters: createCounters(),`. import `import { createCounters, type RunCounters } from './hallOfFame';`
- GameScene:
  - `damagePlayer`: `this.run.health = result.state;` 다음 줄에 `if (result.damaged || result.shieldBroken) this.run.counters.hits += 1;`
  - `onPlayerGetPowerup`: `powerup.disableBody(true, true);` 와 `const kind = ...` 다음, 레벨 상한 안전장치 `if (kind === 'power' && this.powerCapOn ...)` **앞**에:
    ```ts
    this.run.counters.items += 1;
    if (kind === 'heal') this.run.counters.heals += 1;
    ```
  - `useUltimate`: `if (source === 'gauge') ... else this.run.ultCharges -= 1;` 다음 줄에 `this.run.counters.ults += 1;`
  - `useDash`: `this.run.dash = next;` 다음 줄에 `this.run.counters.dashes += 1;`
  - `useShopShield`: `takeItem('shield');` 다음 줄에 `this.run.counters.items += 1;`
  - `create`: `if (takeItem('ult')) this.run.ultCharges += 1;` → `if (takeItem('ult')) { this.run.ultCharges += 1; this.run.counters.items += 1; }`
  - `endRun`의 `data`에 `counters: { ...this.run.counters },` 추가.

### I03. 판이 끝나면 저장, 상점 구매 세기

- Related Files:
  - `app/src/scenes/GameOverScene.ts` :: `GameOverData.counters`, `init`, `create` — modify
  - `app/src/scenes/ShopScene.ts` :: `buy` — modify

#### Details
- `GameOverData`에 `/** hall of fame counters (missing = zeros) */ counters?: RunCounters;`
- `init`: `this.data_ = { ..., counters: { ...createCounters(), ...(data.counters ?? {}) } };`(기존 필드 유지)
- `create`: `recordLocalBest(...)` 줄 바로 뒤에
  ```ts
  // hall of fame (this browser): top 7 runs + best counters; once per game-over screen like the coin deposit
  recordRun({ score: calculateScore(kills, survivalMs, bossScore), kills, survivalMs, atMs: Date.now(), cleared: cleared === true }, this.data_.counters!);
  ```
  (`this.data_` 타입에 counters를 필수로 두려면 `private data_!: GameOverData & { counters: RunCounters };`로 바꾸고 `!` 없이 쓴다.)
- `ShopScene.buy`: `if (r.ok) {` 블록에서 메시지 전에 `recordShopBuy();` 호출. import `import { recordShopBuy } from '../logic/hallOfFame';`

### I04. e2e

- Related Files:
  - `app/e2e/coins.mjs` 또는 새 `app/e2e/hof.mjs` — 새 스위트로 만든다: `app/e2e/hof.mjs` new, `app/e2e/run-all.mjs` 의 `suites` 배열 끝에 `'hof'` 추가

#### Details
```js
// Hall of fame records (this browser): counters during a run, saved on game over; shop purchases.
import { open } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.hof'));
await t.start();
// count: 1 dash, 1 ult, 1 heal pickup, 1 hit
const c = await t.game((s) => {
  s.run.dash = { ...s.run.dash, readyAtMs: 0 };
  s.run.ultCharges = 1;
  s.useUltimate();
  s.run.health = { ...s.run.health, invincibleUntilMs: 0 };
  s.damagePlayer();
  return { ...s.run.counters };
});
t.check('counters: ult and hit counted', c.ults === 1 && c.hits === 1, c);
await t.game((s) => { s.run.health = { ...s.run.health, hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer(); return 1; });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
await t.sleep(200);
const hof = await t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.hof')));
t.check('game over saves rank 1 and the best counters', hof.ranks.length === 1 && hof.best.ults === 1 && hof.best.hits === 2, hof);
await t.finish();
```
- `s.run.dash = ...readyAtMs` 줄은 대시를 세지 않으므로 지워도 된다(`DashState.readyAtMs` 확인됨).
- 상점 구매 세기는 T06이 고치는 `shop.mjs`에서 확인한다: 구매 성공 2번 뒤 `JSON.parse(localStorage.getItem('skyadventure.hof')).shopBuys === 2`.

## Acceptance Criteria
- [ ] 판이 끝나면 `skyadventure.hof`에 그 판이 점수 순위(최대 7)로 들어가고, 5개 카운터는 한 판 최다 값으로 갱신된다.
- [ ] 무적 중 충돌은 피격으로 세지 않는다. 쉴드가 막은 피격은 센다.
- [ ] 상점 구매 성공마다 `shopBuys`가 1 오르고 실패(보유 중·코인 부족)는 안 오른다.
- [ ] 저장소가 막히거나 깨져도 게임 오버 화면이 정상으로 뜬다.

## Validation
- `cd app && npx vitest run test/logic/hallOfFame.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(새 `hof` 스위트 포함)

## Commit Message
```text
feat(hof): record runs and per-run counters for the hall of fame

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T04-hof-records

- hallOfFame.ts keeps the top 7 runs, the best hits / heals / items / ults / dashes of
  a single run and the shop purchase count in localStorage
- GameScene counts them during a run; game over and shop purchases save them
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
