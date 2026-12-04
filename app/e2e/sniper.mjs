// Sniper modes (edge/diagonal/laser), telegraph lock, immunity to player attacks, forced kill cancels telegraph, exit after 3 shots.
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

// edge-left: aligns to player row, fires horizontally
await setup();
const m1 = await spawn('edge', 'left');
await t.sleep(1000);
const tel = await telegraphs();
const pos = await t.game((s) => { const e = s.enemies.getChildren().find((x) => x.active); return { x: Math.round(e.x), y: Math.round(e.y) }; });
await t.page.screenshot({ path: `${OUT}/sniper-telegraph.png` });
await t.game((s) => { s.player.setPosition(240, 400); return 1; }); // step out of the locked line
await t.sleep(600);
const shot = await t.game((s) => s.enemyBullets.getChildren().filter((b) => b.active).map((b) => ({ vx: Math.round(b.body.velocity.x), vy: Math.round(b.body.velocity.y), y: Math.round(b.y) })));
t.check('edge-left telegraph then horizontal shot on player row', m1.mode === 'edge' && m1.side === 'left' && tel === 1 && Math.abs(pos.y - 600) < 30 && shot.some((b) => b.vx > 800 && Math.abs(b.vy) < 5 && Math.abs(b.y - pos.y) < 5), { m1, tel, pos, shot });

// laser: beam appears and damages once
await setup();
await t.game((s) => { s.run.health.invincibleUntilMs = 0; return 1; });
const m2 = await spawn('laser', 'top');
await t.sleep(1450);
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
const shots = await t.game((s) => s.enemyBullets.countActive(true));
t.check('dead sniper (forced) removes telegraph, no shot', m3.mode === 'diagonal' && before === 1 && after === 0 && shots === 0, { before, after, shots });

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
await t.finish();
