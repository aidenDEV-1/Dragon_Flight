// Snipers are laser-only: telegraph lock, beam hits once, immunity to player attacks, forced kill cancels telegraph, exit after 3 shots.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.start();
// isolate: stop spawns and auto fire
const setup = () => t.page.evaluate(() => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
  s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12;
  s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 1e12, shield: false };
  s.player.setPosition(240, 600);
});
const spawn = (mode, side) => t.page.evaluate(async ([mode, side]) => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const orig = Math.random;
  const seq = [0.5, { edge: 0.1, diagonal: 0.5, laser: 0.9 }[mode], { top: 0.1, left: 0.5, right: 0.9 }[side]];
  let i = 0; Math.random = () => (i < seq.length ? seq[i++] : orig());
  const mod = await import('/src/entities/enemies.ts');
  const e = mod.spawnShip(s.world, 'sniper');
  Math.random = orig;
  const st = e.getData('state');
  return { mode: st.sniper.mode, side: st.sniper.side };
}, [mode, side]);
const telegraphs = () => t.game((s) => s.hazards.telegraphs.length);
const beams = () => t.game((s) => s.hazards.beams.length);

// every roll gives a laser sniper (bullet snipers moved to the fortress drones)
const rolled = [];
for (const mode of ['edge', 'diagonal', 'laser']) {
  await setup();
  rolled.push((await spawn(mode, 'left')).mode);
}
t.check('regular snipers are laser-only', rolled.every((m) => m === 'laser'), rolled);

// laser: beam appears and damages once
await setup();
await t.game((s) => { s.run.health.invincibleUntilMs = 0; return 1; });
const m2 = await spawn('laser', 'top');
await t.sleep(900);
await t.page.screenshot({ path: `${OUT}/sniper-telegraph.png` });
await t.sleep(550);
const b = await beams();
await t.page.screenshot({ path: `${OUT}/sniper-laser.png` });
await t.sleep(400);
const hp = await t.game((s) => s.run.health.hp);
t.check('laser beam hits once', m2.mode === 'laser' && b === 1 && hp === 2, { m2, b, hp });

// killed during telegraph → telegraph removed, no shot
await setup();
const m3 = await spawn('diagonal', 'top');
await t.sleep(1000);
const before = await telegraphs();
await t.game((s) => { const e = s.enemies.getChildren().find((x) => x.active); s.killEnemy(e); return 1; });
await t.sleep(100);
const after = await telegraphs();
await t.sleep(600);
const shots = await beams();
t.check('dead sniper (forced) removes telegraph, no beam', m3.mode === 'laser' && before === 1 && after === 0 && shots === 0, { before, after, shots });

// 3 shots then leaves
await setup();
await spawn('diagonal', 'top');
await t.sleep(8800);
const gone = await t.game((s) => s.enemies.countActive(true));
t.check('fires 3 times and leaves', gone === 0, gone);
// immune: player bullets (bolt Lv5 and piercing crescent Lv9) pass through
for (const lv of [5, 9]) {
  await setup();
  await spawn('edge', 'top');
  await t.sleep(700); // entered
  const st0 = await t.game((s, lv) => { const e = s.enemies.getChildren().find((x) => x.active); const proto = Object.getPrototypeOf(s); s.__sparkCount = 0; s.hitSpark = (x, y, c) => { s.__sparkCount++; return proto.hitSpark.call(s, x, y, c); }; s.player.setPosition(e.x, e.y + 200); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return { hp: e.getData('state').hp, kills: s.run.kills }; }, lv);
  await t.sleep(1500);
  const st1 = await t.game((s) => { const e = s.enemies.getChildren().find((x) => x.active && x.getData('state').kind === 'sniper'); s.run.nextFireAtMs = 1e12; return { alive: !!e, hp: e?.getData('state').hp, kills: s.run.kills, sparks: s.__sparkCount }; });
  t.check(`sniper ignores player bullets, no sparks (Lv${lv})`, st1.alive && st1.hp === st0.hp && st1.kills === st0.kills && st1.sparks === 0, { st0, st1 });
}
// from the 2nd boss on: laser snipers enter from any edge and aim at the ship
const edges = {};
for (const [side, r] of [['top', 0.1], ['left', 0.3], ['right', 0.6], ['bottom', 0.9]]) {
  await setup();
  await t.page.evaluate(async (r) => {
    const s = window.__SKY_GAME__.scene.getScene('Game');
    s.run.bossesDefeated = 2;
    const orig = Math.random; const seq = [0.5, 0.9, r]; let i = 0;
    Math.random = () => (i < seq.length ? seq[i++] : orig());
    const mod = await import('/src/entities/enemies.ts');
    const e = mod.spawnShip(s.world, 'sniper');
    Math.random = orig;
    window.__sn = e;
    return 1;
  }, r);
  await t.sleep(1000);
  edges[side] = await t.game((s) => ({ mode: window.__sn.getData('state').sniper.mode, side: window.__sn.getData('state').sniper.side, x: Math.round(window.__sn.x), y: Math.round(window.__sn.y), tel: s.hazards.telegraphs.length }));
  if (side === 'bottom') await t.page.screenshot({ path: `${OUT}/sniper-bottom.png` });
}
await t.game((s) => { s.run.bossesDefeated = 0; return 1; });
// boss 1 down, boss 2 not here yet: top only, even with a 'bottom' roll
await setup();
await t.page.evaluate(async () => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.run.bossesDefeated = 1;
  const orig = Math.random; const seq = [0.5, 0.9, 0.9]; let i = 0;
  Math.random = () => (i < seq.length ? seq[i++] : orig());
  const mod = await import('/src/entities/enemies.ts');
  window.__sn = mod.spawnShip(s.world, 'sniper');
  Math.random = orig;
  return 1;
});
await t.sleep(1000);
const early = await t.game(() => ({ side: window.__sn.getData('state').sniper.side, y: Math.round(window.__sn.y) }));
await t.game((s) => { s.run.bossesDefeated = 0; return 1; });
t.check('before boss 2, laser snipers come from the top only', early.side === 'top' && early.y === 24, early);
t.check('from boss 2 on, laser snipers come from all four edges and telegraph at the ship',
  edges.top.side === 'top' && edges.top.y === 24
  && edges.left.side === 'left' && edges.left.x === 24
  && edges.right.side === 'right' && edges.right.x === 552
  && edges.bottom.side === 'bottom' && edges.bottom.y === 728
  && Object.values(edges).every((e) => e.mode === 'laser' && e.tel >= 1), edges);
// until the 2nd boss: at most 3 laser snipers on screen; after it the cap is gone
const capRun = (defeated) => t.page.evaluate(async (defeated) => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.run.bossesDefeated = defeated;
  const mod = await import('/src/entities/enemies.ts');
  for (let i = 0; i < 3; i++) mod.spawnShip(s.world, 'sniper');
  const ct = { cycle: 1, inCycleMs: 60000 }; // every kind unlocked
  for (let i = 0; i < 60; i++) s.spawnByKind(ct, { bossAlive: false });
  const n = s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length;
  s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
  s.run.bossesDefeated = 0;
  return n;
}, defeated);
await setup();
const capped0 = await capRun(0);
const capped1 = await capRun(1);
const free2 = await capRun(2);
t.check('laser snipers capped at 3 until the 2nd boss, free after', capped0 === 3 && capped1 === 3 && free2 > 3, { capped0, capped1, free2 });
await t.finish();
