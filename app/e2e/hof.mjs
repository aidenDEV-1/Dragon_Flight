// Hall of fame records (this browser): counters during a run, saved on game over; shop purchases.
import { open, OUT } from './lib.mjs';
const t = await open();
await t.page.evaluate(() => localStorage.removeItem('skyadventure.hof'));
await t.start();
// count: 1 dash, 1 ult, 1 heal pickup, 1 hit
const c = await t.game((s) => {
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
// hall of fame screen: rank tab first, click the 기록 tab, ESC back to the title
await t.page.evaluate(() => { const m = window.__SKY_GAME__.scene; m.stop('GameOver'); m.start('HallOfFame'); });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
await t.sleep(200);
const h1 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, texts: [...s.children.list, ...s.pages.rank.list].filter((o) => o.type === 'Text').map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-rank.png` });
t.check('hall of fame opens on the rank tab with the saved run', h1.tab === 'rank' && h1.bg === 'screen-hof-rank' && h1.texts.includes('명예의 전당') && h1.texts.some((x) => x.endsWith('점')), h1);
await t.page.mouse.click(410, 652); // 기록 tab
await t.sleep(150);
const h2 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, ultRow: s.pages.records.list.map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-records.png` });
t.check('clicking 기록 shows the record sheet (ult best 1회)', h2.tab === 'records' && h2.bg === 'screen-hof-records' && h2.ultRow.includes('1회'), h2);
await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', true, '');
await t.finish();
