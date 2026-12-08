// Coins: kill drops (Math.random order: powerup roll, then coin roll), magnet pickup, HUD, boss scatter, game over + bank.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.coins'));
await t.start();
const isolate = () => t.game((s) => {
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.coins.getChildren().forEach((c) => c.active && c.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12;
  if ('nextBonusAtMs' in s.run) s.run.nextBonusAtMs = Infinity;
  s.run.health = { ...s.run.health, invincibleUntilMs: 1e12 };
  s.player.setPosition(240, 700);
  return 1;
});
const killNormalWith = (seq) => t.page.evaluate(async (seq) => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'normal', { x: 240, y: 300 });
  const orig = Math.random; let i = 0;
  Math.random = () => (i < seq.length ? seq[i++] : orig());
  s.killEnemy(e);
  Math.random = orig;
  return s.coins.countActive(true);
}, seq);

// 1. coin roll (second random) decides the drop
await isolate();
const none = await killNormalWith([0.99, 0.99]);
const one = await killNormalWith([0.99, 0.1]);
t.check('normal kill: 30% coin roll after the powerup roll', none === 0 && one === 1, { none, one });

// 2. magnet: coin falls toward the ship inside 60px and is collected
await t.game((s) => { const c = s.coins.getChildren().find((x) => x.active); s.player.setPosition(c.x, c.y + 70); return 1; });
await t.sleep(600);
const got = await t.game((s) => ({ coins: s.run.coins, active: s.coins.countActive(true), hud: s.hud.coinText.text }));
t.check('magnet pickup updates run and HUD', got.coins === 1 && got.active === 0 && got.hud === '● 1', got);
// bigger coin: 18px texture and body
await isolate();
await killNormalWith([0.99, 0.1]);
const coinSize = await t.game((s) => { const c = s.coins.getChildren().find((x) => x.active); return { w: c.width, h: c.height, bw: c.body.width, bh: c.body.height }; });
t.check('coin is 18px art drawn 1.3x (36px HD texture, 23.4px body)', coinSize.w === 36 && coinSize.h === 36 && Math.abs(coinSize.bw - 23.4) < 0.01 && Math.abs(coinSize.bh - 23.4) < 0.01, coinSize);

// 3. elites drop two
await isolate();
const elite = await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'charger', { x: 240, y: 200 });
  const orig = Math.random; Math.random = () => 0.99;
  s.killEnemy(e);
  Math.random = orig;
  return s.coins.countActive(true);
});
t.check('charger drops 2 coins', elite === 2, elite);

// 4. boss scatters 30
await isolate();
await setTime(t, 74900, 74800);
await t.sleep(3500); // entering
await t.game((s) => { s.player.setPosition(60, 760); s.boss.health = { ...s.boss.health, hp: 1, invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(5, s.run.elapsedMs)); return 1; });
await t.sleep(150);
const scatter = await t.game((s) => ({ boss: s.boss, coins: s.coins.countActive(true) }));
await t.page.screenshot({ path: `${OUT}/coins-boss.png` });
t.check('boss scatters ~30 coins', scatter.boss === null && scatter.coins >= 25, scatter);
// scattered boss coins fly in by themselves after 0.9s; the ship does not move
const c0 = await t.game((s) => s.run.coins);
await t.sleep(400); // ~550ms after the kill: still scattering, nothing pulled in yet
const early = await t.game((s) => s.coins.getChildren().filter((c) => c.active && c.getData('magnet') === true).length);
await t.sleep(2600);
const late = await t.game((s) => ({ coins: s.run.coins, active: s.coins.countActive(true) }));
t.check('boss coins scatter first, then are all pulled in', early === 0 && late.active === 0 && late.coins - c0 >= 25, { early, c0, late });

// 5. game over shows run + bank; bank persists in localStorage
const runCoins = await t.game((s) => { s.run.coins = 7; return s.run.coins; });
const expectScore = await t.game((s) => s.run.kills + Math.floor(Math.floor(s.run.elapsedMs) / 1000) * 10 + s.run.bossScore);
await t.game((s) => { s.endRun(); return 1; });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
await t.sleep(200);
const over = await t.page.evaluate(() => ({
  texts: window.__SKY_GAME__.scene.getScene('GameOver').children.list.filter((o) => o.type === 'Text').map((o) => o.text),
  bank: localStorage.getItem('skyadventure.coins'),
}));
await t.page.screenshot({ path: `${OUT}/coins-gameover.png` });
t.check('score ignores coins', over.texts.includes(`점수 ${expectScore}`), { expectScore });
t.check('game over shows coins and banks them', over.texts.some((x) => x.startsWith(`코인 +${runCoins}`) && x.includes('보유 7')) && over.bank === '7', over);
await t.finish();
