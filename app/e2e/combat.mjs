// Integrated combat scenario (12 checks) incl. 30s FPS under Lv21 + FINAL barrage.
import { open, OUT, setTime } from './lib.mjs';
const t = await open();
const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
const setT = async (ms) => { await setTime(t, ms); await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return 1; }); };
const pressure = async (ms) => { await setT(ms); await t.sleep(60); return t.game((s) => s.diff.pressure); };
await t.start();

// 1. curve (no boss: prevElapsed=ms so the boss mark is not crossed)
const pts = [[0, 0.4], [30000, 1.0], [60000, 1.6], [100000, 2.2], [135000, 1.8], [180000, 3.8]];
const got = [];
for (const [ms] of pts) got.push(await pressure(ms));
t.check('1 curve values', pts.every(([, p], i) => near(got[i], p)), got.map((v) => v.toFixed(2)).join(' '));

// 2. unlocks
// watch is game time (wall time runs ahead of it under load); `enough` ends the watch early once the wanted kind showed up
const seenAt = async (ms, watch, noBoss = false, enough = () => false) => {
  await setT(ms);
  if (noBoss) await t.game((s) => { s.__origSpawnBoss = s.spawnBoss; s.spawnBoss = () => {}; return 1; });
  // record every spawn (sampling the screen misses short-lived enemies)
  await t.game((s) => {
    s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
    window.__seen = [];
    if (!s.__origSpawnByKind) s.__origSpawnByKind = s.spawnByKind;
    s.spawnByKind = (ct, ctx) => {
      const before = new Set(s.enemies.getChildren().filter((e) => e.active));
      s.__origSpawnByKind.call(s, ct, ctx);
      const added = s.enemies.getChildren().find((e) => e.active && !before.has(e));
      if (added) window.__seen.push(added.getData('state').kind);
    };
    return 1;
  });
  let mines = 0;
  let kinds = [];
  const start = await t.game((s) => s.run.elapsedMs);
  const wallEnd = Date.now() + watch * 3;
  for (;;) {
    await t.sleep(250);
    const now = await t.game((s) => ({ ms: s.run.elapsedMs, mines: s.hazards.mines.length }));
    mines = Math.max(mines, now.mines);
    kinds = await t.page.evaluate(() => [...new Set(window.__seen)].sort());
    if (now.ms - start >= watch || enough(kinds, mines) || Date.now() > wallEnd) break;
  }
  await t.game((s) => { s.spawnByKind = s.__origSpawnByKind; if (s.__origSpawnBoss) { s.spawnBoss = s.__origSpawnBoss; delete s.__origSpawnBoss; } return 1; });
  return { kinds, mines };
};
const u20 = await seenAt(20000, 4000);
const u40 = await seenAt(32000, 16000, false, (k) => k.includes('charger')); /* 32–48s: before the 50s sniper unlock */
const u60 = await seenAt(52000, 20000, true, (k) => k.includes('sniper')); /* 52–72s: sniper unlocked, boss spawning held off */
const u125 = await seenAt(125000, 25000, false, (_k, m) => m > 0);
t.check('2 unlock schedule', u20.kinds.join() === 'normal' && u40.kinds.includes('charger') && u60.kinds.includes('sniper') && u125.mines > 0,
  { u20: u20.kinds, u40: u40.kinds, u60: u60.kinds, mines125: u125.mines });

// 3. boss at 55s
await setTime(t, 54500, 54000);
await t.game((s) => { s.run.powerLevel = 6; return 1; });
await t.sleep(900);
const b3 = await t.game((s) => ({ boss: !!s.boss, kind: s.boss?.kind, bar: s.bossBar.g.visible, hpY: s.hud.hpText.y }));
t.check('3 boss appears at 55s', b3.boss && b3.kind === 'A' && b3.bar && b3.hpY >= 40, b3);

// 4. first boss: pressure ramps to the 110s level, then holds
await t.game((s) => { s.run.elapsedMs = 100000; return 1; }); await t.sleep(60);
const g1 = await t.game((s) => s.diff.pressure);
await t.game((s) => { s.run.elapsedMs = 112000; return 1; }); await t.sleep(60);
const g2 = await t.game((s) => s.diff.pressure);
t.check('4 first boss ramps (2.15 at 100s) then holds 2.4 at 112s', near(g1, 2.145) && near(g2, 2.4), { g1, g2 });

// 5. phases (with invulnerability right after a transition)
await t.sleep(2000);
await t.game((s) => { s.run.nextFireAtMs = 1e12; s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.6 + 0.5, invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(1, s.run.elapsedMs)); return 1; });
const ph = await t.game((s) => { const hp = s.boss.health.hp; s.onBossDamaged(s.boss.hit(5, s.run.elapsedMs)); return { phase: s.boss.health.phase, unchanged: s.boss.health.hp === hp }; });
await t.game((s) => { s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.25 + 0.5, invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(1, s.run.elapsedMs)); return 1; });
const ph2 = await t.game((s) => s.boss.health.phase);
t.check('5 P2/FINAL transitions with 1s invulnerability', ph.phase === 'P2' && ph.unchanged && ph2 === 'FINAL', { ...ph, ph2 });

// 7. ultimate (before killing the boss): screen enemies cleared, boss -10%
await t.sleep(1200);
const u0 = await t.game((s) => ({ hp: s.boss.health.hp, max: s.boss.health.maxHp, kills: s.run.kills }));
// no new spawns around the ultimate: one arriving right after it would count as "not cleared"
await t.game((s) => { s.run.ultGauge = 100; s.run.health.invincibleUntilMs = 0; s.run.spawnAccumulatorMs = -1e12; return 1; });
await t.page.keyboard.press('Space');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Game').run.ultGauge < 1);
const u1 = await t.game((s) => ({ hp: s.boss?.health.hp ?? 0, gauge: s.run.ultGauge, inv: s.run.health.invincibleUntilMs - s.run.elapsedMs,
  onScreen: s.enemies.getChildren().filter((e) => e.active && e.y > -20 && e.y < 820 && e.getData('state').kind !== 'sniper').length }));
t.check('7 ultimate: enemies cleared, boss -10%, invincible', u1.onScreen === 0 && u1.gauge < 1 && u1.inv > 1300 && near(u0.hp - u1.hp, u0.max * 0.1, 0.01), { u0, u1 });
await t.game((s) => { s.run.spawnAccumulatorMs = 0; return 1; });

// 6. defeat reward
const k0 = await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.boss.health = { ...s.boss.health, hp: 1, invulnUntilMs: 0 }; s.run.nextFireAtMs = 0; s.player.x = s.boss.sprite.x; return s.run.kills; }); // under the boss: it patrols 80–640 on the wider field
await t.sleep(1200);
const d = await t.game((s) => ({ boss: s.boss ? { x: Math.round(s.boss.sprite.x), hp: s.boss.health.hp } : null, kills: s.run.kills, bossScore: s.run.bossScore, bar: s.bossBar.g.visible }));
t.check('6 defeat: boss score +5000, bar hidden', d.boss === null && d.bossScore >= 5000 && d.kills < k0 + 100 && !d.bar, { k0, ...d });

// 8. weapon Lv21 + rapid fire
await t.game((s) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = 21; s.run.nextFireAtMs = 0; return 1; });
await t.sleep(40);
const shots = await t.game((s) => s.playerBullets.countActive(true));
const c0 = await t.game((s) => { s.run.powerLevel = 32; s.run.rapidFireUntilMs = 0; const c = s.run.coins; const o = Math.random; Math.random = () => 0.1; s.dropPowerup(s.player.x, s.player.y - 20); Math.random = o; return c; });
await t.sleep(400);
const dia = await t.game((s) => ({ coins: s.run.coins, rapid: s.run.rapidFireUntilMs > s.run.elapsedMs }));
t.check('8 Lv21 fires 5 per shot, P roll at max (Lv32) → diamond +5 coins', shots > 0 && shots % 5 === 0 && dia.coins - c0 >= 5 && !dia.rapid, { shots, c0, ...dia });

// 9. fortress: the 3rd boss (cycle 2; cycle 1 is the waxball)
await setTime(t, 434500, 434000);
await t.game((s) => { s.run.nextFireAtMs = 1e12; return 1; });
await t.sleep(3600);
const f = await t.game((s) => ({ kind: s.boss?.kind, tel: s.hazards.telegraphs.length, beams: s.hazards.beams.length }));
t.check('9 3rd-boss fortress with telegraph → beams', f.kind === 'B' && f.beams >= 2, f);

// 10. FPS: Lv21 + gunship FINAL for 30s
await t.game((s) => { s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true)); s.run.nextFireAtMs = 0; return 1; });
await setTime(t, 614500, 614000); // cycle 3: the gunship again
await t.sleep(2600);
const fps = [];
for (let i = 0; i < 30; i++) {
  await t.game((s) => { if (s.boss) s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.2, phase: 'FINAL', invulnUntilMs: 0 }; return 1; });
  // dash every ~4s during the stress run (afterimages + edge bumps under load)
  if (i % 4 === 0) { await t.page.keyboard.down(i % 8 ? 'ArrowLeft' : 'ArrowRight'); await t.page.keyboard.press('Shift'); await t.sleep(120); await t.page.keyboard.up(i % 8 ? 'ArrowLeft' : 'ArrowRight'); }
  await t.sleep(1000);
  fps.push(await t.page.evaluate(() => Math.round(window.__SKY_GAME__.loop.actualFps)));
}
await t.page.screenshot({ path: `${OUT}/combat-stress.png` });
const avg = fps.reduce((a, b) => a + b, 0) / fps.length;
const stress = await t.game((s) => ({ boss: s.boss?.kind, bullets: s.playerBullets.countActive(true) }));
t.check('10 FPS under max level + FINAL + dashes (avg ≥ 55, min ≥ 50)', avg >= 55 && Math.min(...fps) >= 50, { avg: avg.toFixed(1), min: Math.min(...fps), ...stress });

// 11. regression: pause freezes boss timers; restart clears everything
const before = await t.game((s) => ({ e: s.run.elapsedMs, timers: JSON.stringify(s.boss?.timers ?? {}) }));
await t.page.keyboard.press('Escape'); await t.sleep(1500);
const during = await t.game((s) => ({ e: s.run.elapsedMs, timers: JSON.stringify(s.boss?.timers ?? {}) }));
await t.page.keyboard.press('Escape'); await t.sleep(300);
const resumed = await t.game((s) => s.run.elapsedMs);
await t.game((s) => { s.run.health = { hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer(); return 1; });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
await t.sleep(300);
const fresh = await t.game((s) => ({ boss: s.boss, lv: s.run.powerLevel, ult: Math.floor(s.run.ultGauge), mines: s.hazards.mines.length }));
t.check('11 pause freezes time/boss timers; restart resets', Math.abs(during.e - before.e) < 50 && during.timers === before.timers && resumed > during.e
  && fresh.boss === null && fresh.lv === 1 && fresh.ult === 0 && fresh.mines === 0, { before: before.e, during: during.e, resumed, fresh });
// 12. bonus drops: timer drops a powerup from the top, boss spawn pulls the timer to <= 12s
await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); s.run.nextBonusAtMs = s.run.elapsedMs + 50; return 1; });
await t.sleep(300);
const bonus = await t.game((s) => ({ xs: s.powerups.getChildren().filter((p) => p.active).map((p) => Math.round(p.x)), next: Math.round(s.run.nextBonusAtMs - s.run.elapsedMs) }));
await t.game((s) => { s.run.nextBonusAtMs = s.run.elapsedMs + 60000; s.run.health.invincibleUntilMs = 1e12; return 1; });
await setTime(t, 54900, 54800);
await t.sleep(300);
const bossBonus = await t.game((s) => ({ boss: !!s.boss, next: Math.round(s.run.nextBonusAtMs - s.run.elapsedMs) }));
t.check('12 bonus drop from the top; boss pulls the timer closer', bonus.xs.length === 1 && bonus.xs[0] >= 40 && bonus.xs[0] <= 680 && bonus.next >= 14000 && bossBonus.boss && bossBonus.next <= 12000, { bonus, bossBonus });
await t.finish();
