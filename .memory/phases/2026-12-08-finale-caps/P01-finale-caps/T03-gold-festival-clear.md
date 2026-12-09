# Task: T03 3차 보스 처치 → 5초 골드 축제 → CLEAR 화면

## Status: done

## Goal
3차 보스를 잡으면 4차 보스 없이 게임을 끝낸다.
- 먼저 5초 동안 화면 위에서 코인이 빠르게 쏟아진다. 축제 코인은 자석 없이 기체에 직접 닿아야 먹는다.
- 그 뒤 `CLEAR!` 화면에 점수·시간·코인을 보여 주고 최고 기록에 남긴다.

## Decision Summary
- [결정 D05](../../../decisions/2026-12-08-finale-caps.md). T02 완료 상태에서 시작한다. `dropCoins`에 `value` 인자가 있고, 텍스처·value를 다시 설정하는 상태다.
- 축제 동안:
  - 적·적 탄을 지우고, 스폰·보너스 아이템·ULT 보장·보스 등장을 멈춘다.
  - 기체는 피해를 받지 않는다(`damagePlayer` 가드). 남은 지뢰·레이저 경고는 그대로 두되 피해가 없다.
- 끝나는 시점: 처치 후 5초 + 꼬리 1.5초 = 6.5초에 `endRun(true)`. 이어서 `GAME_OVER_DELAY_MS`(0.7초) 뒤 화면이 바뀐다.
- e2e 스위치 `finaleOn`: lib.mjs에서 false로 둔다. 보스를 여러 번 잡는 기존 e2e가 축제로 끊기지 않게 하기 위해서다. 새 `finale.mjs`만 켠다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/finale.ts`; new
  - `app/test/logic/finale.test.ts`; new

#### Details
```ts
// Pure rules: must not import phaser.

/** The run ends with this boss: its kill starts the gold festival, then CLEAR. */
export const FINAL_BOSS_COUNT = 3;

export const GOLD_FESTIVAL = {
  durationMs: 5000, // coins rain this long
  intervalMs: 50, // one coin every 50ms → 100 coins
  fallSpeed: 520, // px/s, no magnet
  edgeMarginPx: 24,
  tailMs: 1500, // the last coins fall off the screen before CLEAR
} as const;

export function isFinalBossKill(bossesDefeated: number): boolean {
  return bossesDefeated >= FINAL_BOSS_COUNT;
}

/** Festival coins that should have fallen by `sinceStartMs` (the first one at 0). */
export function festivalCoinsDue(sinceStartMs: number): number {
  if (sinceStartMs < 0) return 0;
  const total = Math.round(GOLD_FESTIVAL.durationMs / GOLD_FESTIVAL.intervalMs);
  return Math.min(total, Math.floor(sinceStartMs / GOLD_FESTIVAL.intervalMs) + 1);
}

export function festivalOver(sinceStartMs: number): boolean {
  return sinceStartMs >= GOLD_FESTIVAL.durationMs + GOLD_FESTIVAL.tailMs;
}
```
- 테스트:
  - `festivalCoinsDue`: (-1)=0, (0)=1, (49)=1, (50)=2, (4999)=100, (9999)=100
  - `festivalOver`: (6499)=false, (6500)=true
  - `isFinalBossKill`: (2)=false, (3)=true

### I02. GameScene 축제
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드, `create`, `update`, `onBossDefeated`, `dropCoins`, `updateMagnet`, `damagePlayer`, `endRun`, `startFestival`(new), `updateFestival`(new), `dropFestivalCoin`(new); modify

#### Details
- import: `import { festivalCoinsDue, festivalOver, GOLD_FESTIVAL, isFinalBossKill } from '../logic/finale';`
- 필드(`ultGuaranteeOn` 옆):
  ```ts
  /** e2e switch: the final boss kill starts the festival and ends the run */
  private finaleOn!: boolean;
  /** game time the gold festival started (null = not running) */
  private festivalStartMs!: number | null;
  private festivalSpawned!: number;
  ```
- `create`: `this.ultGuaranteeOn = true;` 뒤에 `this.finaleOn = true; this.festivalStartMs = null; this.festivalSpawned = 0;`
- 코인 풀 `maxSize: 80` → `160`. 보스 코인 30개와 화면 위 축제 코인 약 30개가 겹쳐도 모자라지 않게 하기 위해서다.
- `update`:
  - `if (shouldSpawnBoss(...)) this.spawnBoss(ct.cycle);` → `if (this.festivalStartMs === null && shouldSpawnBoss(this.prevCycleTime, ct, this.boss !== null)) this.spawnBoss(ct.cycle);`
  - 스폰 누적(`this.run.spawnAccumulatorMs += dt; ...`)부터 ULT 보장 드롭 `if`까지 세 블록을 아래처럼 감싼다.
    ```ts
    if (this.festivalStartMs !== null) {
      if (this.updateFestival(now)) return; // CLEAR: the run just ended
    } else {
      // 기존 스폰 / 보너스 / ULT 보장 블록 그대로
    }
    ```
- 새 메서드(`onBossDefeated` 아래):
  ```ts
  /** Final boss down: clear the field and start the gold festival (no spawns, no damage). */
  private startFestival(): void {
    this.festivalStartMs = this.run.elapsedMs;
    this.festivalSpawned = 0;
    // no kill credit, no coins
    for (const e of this.enemies.getChildren() as Sprite[]) if (e.active) e.disableBody(true, true);
    for (const b of this.enemyBullets.getChildren() as Sprite[]) if (b.active) b.disableBody(true, true);
    this.hud.banner('GOLD FESTIVAL!', this.run.elapsedMs);
  }

  /** Fast coins from the top, no magnet; true once the festival is over and the run ended (CLEAR). */
  private updateFestival(now: number): boolean {
    const since = now - this.festivalStartMs!;
    const due = festivalCoinsDue(since);
    while (this.festivalSpawned < due) {
      this.festivalSpawned += 1;
      this.dropFestivalCoin();
    }
    if (!festivalOver(since)) return false;
    this.endRun(true);
    return true;
  }

  /** One festival coin at a random x above the screen (y=-20 is inside the recycle margin). */
  private dropFestivalCoin(): Sprite | null {
    const coin = this.coins.get() as Sprite | null;
    if (!coin) return null;
    const m = GOLD_FESTIVAL.edgeMarginPx;
    coin.enableBody(true, Phaser.Math.Between(m, GAME_WIDTH - m), -20, true, true);
    coin.setTexture(TextureKeys.Coin).setScale(ENEMY_SPRITE_SCALE).setData('value', 1);
    (coin.body as Phaser.Physics.Arcade.Body).setGravityY(0);
    coin.setAngularVelocity(0).setData('magnet', false).setData('noMagnet', true).setData('autoCollectAtMs', Infinity);
    coin.setVelocity(0, GOLD_FESTIVAL.fallSpeed);
    return coin;
  }
  ```
- `dropCoins`: `coin.setAngularVelocity(0).setData('magnet', false);` → `.setData('magnet', false).setData('noMagnet', false);`. 풀에서 꺼낸 축제 코인이 일반 코인이 됐을 때 자석이 다시 켜지게 하기 위해서다.
- `updateMagnet`: `if (!item.active) continue;` → `if (!item.active || item.getData('noMagnet') === true) continue; // festival coins: touch only`
- `onBossDefeated`:
  - `const reward = ...` 앞, `this.run.lastBossKillAtMs = ...` 뒤에 `const finale = this.finaleOn && isFinalBossKill(this.run.bossesDefeated);`
  - `this.cycleClock = restartCycleAfterBoss(...)`·`this.prevCycleTime = ...` 두 줄을 `if (!finale) { ... }`로 감싼다.
  - 메서드 끝(`this.hud.flash(...)` 뒤)에 `if (finale) this.startFestival();`
- `damagePlayer`: `if (this.run.isOver) return;` → `if (this.run.isOver || this.festivalStartMs !== null) return; // the festival is safe`
- `endRun(cleared = false)`:
  - `this.player.setTint(0xff0000).setAlpha(1);` → `if (!cleared) this.player.setTint(0xff0000); this.player.setAlpha(1);`
  - `data`에 `cleared,` 추가.
- 축제 코인 획득은 기존 `onPlayerGetCoin` overlap(기체 몸체 19.6×36.4 판정 상자)을 그대로 쓴다.

### I03. CLEAR 화면
- Related Files:
  - `app/src/scenes/GameOverScene.ts` :: `GameOverData`, `init`, `create`; modify

#### Details
- `GameOverData`에 `/** the final boss fell and the gold festival ended */ cleared?: boolean;`
- `init`: `this.data_ = { ..., cleared: data.cleared === true };`
- `create`: 구조분해에 `cleared` 추가. `text(80, 'GAME OVER', 44, COLORS.danger, true);` → `text(80, cleared ? 'CLEAR!' : 'GAME OVER', 44, cleared ? COLORS.accent : COLORS.danger, true);`
- 나머지(점수, `recordLocalBest`, `depositCoins`, 키 안내)는 그대로다.

### I04. e2e
- Related Files:
  - `app/e2e/lib.mjs` :: `start()`; modify
  - `app/e2e/finale.mjs`; new
  - `app/e2e/run-all.mjs` :: `suites`; modify

#### Details
- lib.mjs `start()`의 evaluate 안에 `s.finaleOn = false;`를 추가하고, 주석에 `// finale off too: several suites kill bosses repeatedly`를 덧붙인다.
- run-all.mjs: `suites`에서 `'coins'` 뒤에 `'finale'`을 넣는다.
- finale.mjs:
```js
// Final (3rd) boss kill → 5s gold festival (fast coins, no magnet, no damage) → CLEAR screen, run recorded.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.localBest'));
await t.start();
await t.game((s) => { s.finaleOn = true; s.run.bossesDefeated = 2; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; s.player.setPosition(360, 700); return 1; });
await setTime(t, 74900, 74800); // the 3rd boss comes at its 75s mark
await t.sleep(3500); // entering
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  mod.spawnShip(s.world, 'normal', { x: 100, y: 200 });
  s.boss.health = { ...s.boss.health, hp: 1, invulnUntilMs: 0 };
  s.onBossDamaged(s.boss.hit(5, s.run.elapsedMs));
  return 1;
});
await t.sleep(100);
const f0 = await t.game((s) => ({ boss: s.boss, fest: s.festivalStartMs !== null, enemies: s.enemies.countActive(true), bullets: s.enemyBullets.countActive(true), banner: s.hud.bannerText.text }));
t.check('3rd boss kill starts the gold festival and clears the field', f0.boss === null && f0.fest && f0.enemies === 0 && f0.bullets === 0 && f0.banner === 'GOLD FESTIVAL!', f0);
// touch only: a coin straight above is taken, one 48px to the side passes by (inside the old 60px magnet)
await t.game((s) => {
  const mk = (dx) => { const c = s.dropFestivalCoin(); c.setPosition(s.player.x + dx, s.player.y - 100); return c; };
  s.__touch = mk(0); s.__side = mk(48);
  return 1;
});
await t.sleep(350);
const probe = await t.game((s) => ({ touch: s.__touch.active, side: s.__side.active, dx: Math.round(s.__side.x - s.player.x), magnet: s.__side.getData('magnet') }));
t.check('festival coins need real contact (no magnet)', !probe.touch && probe.side && probe.dx === 48 && probe.magnet === false, probe);
await t.sleep(800);
const f1 = await t.game((s) => {
  const fc = s.coins.getChildren().filter((c) => c.active && c.getData('noMagnet') === true);
  return { n: fc.length, fast: fc.every((c) => Math.round(c.body.velocity.y) === 520 && c.body.velocity.x === 0), enemies: s.enemies.countActive(true), boss: s.boss };
});
await t.page.screenshot({ path: `${OUT}/finale-festival.png` });
t.check('coins rain fast from the top; no enemies, no boss', f1.n >= 15 && f1.fast && f1.enemies === 0 && f1.boss === null, f1);
const safe = await t.game((s) => { s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }; const hp = s.run.health.hp; s.damagePlayer(); return { before: hp, after: s.run.health.hp }; });
t.check('no damage during the festival', safe.after === safe.before, safe);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'), null, { timeout: 10000 });
await t.sleep(200);
const end = await t.page.evaluate(() => {
  const g = window.__SKY_GAME__.scene.getScene('Game');
  const texts = window.__SKY_GAME__.scene.getScene('GameOver').children.list.filter((o) => o.type === 'Text').map((o) => o.text);
  return { festMs: Math.round(g.run.elapsedMs - g.festivalStartMs), texts, best: localStorage.getItem('skyadventure.localBest') !== null };
});
await t.page.screenshot({ path: `${OUT}/finale-clear.png` });
t.check('CLEAR screen after the festival (≥6.5s), run recorded', end.festMs >= 6500 && end.texts.includes('CLEAR!') && end.texts.some((x) => x.startsWith('코인 +')) && end.best, end);
await t.finish();
```
- `Hud.bannerText`는 TS private이지만 런타임에서는 읽을 수 있다(다른 e2e도 `hud.flashText`를 읽는다).
- 지뢰·레이저가 남아도 `damagePlayer` 가드로 안전하다. `safe` 검사가 이를 확인한다.

### I05. README
- Related Files: `README.md` :: `- **보스 2종**` 항목 끝, `- **코인**`; modify

#### Details
- 보스 항목 끝에 추가: `3차 보스가 마지막입니다. 잡으면 적이 사라지고 5초간 골드 축제(위에서 코인 100개가 빠르게 떨어짐, 자석 없이 직접 닿아야 획득, 피해 없음)가 열린 뒤 CLEAR 화면(점수·시간·코인, 최고 기록 저장)으로 끝납니다.`
- 코인 줄에 `골드 축제 코인은 자석이 없음.` 추가.

## Acceptance Criteria
- [ ] 3차 보스를 잡으면 적·적 탄이 사라지고 `GOLD FESTIVAL!`이 뜬다. 4차 보스와 새 적은 나오지 않는다.
- [ ] 5초 동안 코인 100개가 520px/s로 떨어지고, 닿아야만 먹힌다.
- [ ] 축제 중에는 피해를 받지 않는다.
- [ ] 처치 6.5초 뒤 `CLEAR!` 화면이 나오고, 최고 기록·코인이 저장된다.
- [ ] 1·2차 보스 처치와 게임오버는 지금과 같다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs` — `all suites passed`, FPS ≥ 55
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다.
- 육안 확인: `app/e2e/out/finale-festival.png`, `app/e2e/out/finale-clear.png`

## Commit Message
```text
feat(finale): gold festival after the 3rd boss, then a CLEAR screen

Plan: 2026-12-08-finale-caps
Phase: P01-finale-caps
Task: T03-gold-festival-clear

- the 3rd boss is the last: field cleared, 5s of fast no-magnet coins, no damage
- CLEAR! screen with score, time and coins; recorded like a game over
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: bcc9bc8
- 메모: finale.mjs 접촉 검사에서 먹힌 코인이 풀로 돌아가 곧바로 축제 코인으로 재사용되어 `active`가 true로 보였다. 검사하는 동안만 비를 멈추고(`festivalSpawned = 1e9`) 끝나면 되돌리도록 e2e를 고쳤다.
