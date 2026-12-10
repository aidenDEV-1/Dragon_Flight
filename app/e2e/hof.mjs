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
const hh = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('HallOfFame').hovers; return { rank: h.rank.amount, records: h.records.amount, back: h.back.amount }; });
await t.page.mouse.move(430, 676); await t.sleep(250);
const hh1 = await hh();
await t.page.screenshot({ path: `${OUT}/hof-hover.png` });
await t.page.mouse.move(360, 722); await t.sleep(250);
const hh2 = await hh();
t.check('hall of fame hover: 기록 tab, then back, react alone', hh1.records === 1 && hh1.rank === 0 && hh2.back === 1 && hh2.records === 0, { hh1, hh2 });
await t.page.mouse.click(430, 676); // 기록 tab
await t.sleep(150);
const h2 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, ultRow: s.pages.records.list.map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-records.png` });
t.check('clicking 기록 shows the record sheet (ult best 1회)', h2.tab === 'records' && h2.bg === 'screen-hof-records' && h2.ultRow.includes('1회'), h2);
await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', true, '');
// title: the 2nd panel is the hall of fame entrance; Space opens the guide, Space again starts
await t.page.mouse.click(359, 246);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
t.check('title 2nd panel opens the hall of fame', true, '');
await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
await t.sleep(150);
// the screen art keeps its full frame after the hover pieces were cut (second visit to the title)
const bgW = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Title').children.list.find((o) => o.texture?.key === 'screen-title' && o.depth === -1).displayWidth);
t.check('title background is whole on a second visit (hover frames do not replace it)', bgW === 720, bgW);
const hv = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('Title').hovers; return { hof: h.hof.amount, shop: h.shop.amount, start: h.start.amount, arrow: h.hof.arrows[0].visible, art: Math.round(h.hof.art.scaleX * 1000) / 1000 }; });
await t.page.mouse.move(359, 246); await t.sleep(250);
const hv1 = await hv();
await t.page.screenshot({ path: `${OUT}/title-hover-hof.png` });
await t.page.mouse.move(359, 526); await t.sleep(250);
const hv2 = await hv();
await t.page.screenshot({ path: `${OUT}/title-hover-start.png` });
await t.page.mouse.move(40, 740); await t.sleep(250);
const hv3 = await hv();
t.check('title hover: the button grows (1.06) with arrows, follows the pointer, off outside',
  hv1.hof === 1 && hv1.arrow && hv1.art === 0.53 && hv1.shop === 0 && hv2.start === 1 && hv2.hof === 0 && hv3.hof + hv3.shop + hv3.start === 0, { hv1, hv2, hv3 });
await t.page.screenshot({ path: `${OUT}/title.png` });
const tf = await t.page.evaluate(() => {
  const s = window.__SKY_GAME__.scene.getScene('Title');
  const find = (f) => s.children.list.find((o) => o.type === 'Text' && f(o.text));
  const label = find((x) => x === 'START ADVENTURE');
  const best = find((x) => x.startsWith('내 최고 기록') || x === '아직 기록이 없습니다');
  const title = find((x) => x === 'SKY ADVENTURE');
  const hof = find((x) => x === '명예의 전당');
  return { family: label.style.fontFamily, title: title.style.fontFamily, hof: hof.style.fontFamily,
    loaded: document.fonts.check('900 30px "Cinzel"', 'START') && document.fonts.check('800 24px "Nanum Myeongjo"', '명예의 전당'),
    bestY: best.y, bestSize: best.style.fontSize };
});
t.check('title: SKY/START in Cinzel, 명예의 전당 in Nanum Myeongjo (loaded), best score above the gem',
  tf.family.includes('Cinzel') && tf.title.includes('Cinzel') && tf.hof.includes('Nanum Myeongjo') && tf.loaded && tf.bestY === 329 && tf.bestSize === '17px', tf);
await t.page.keyboard.press('Space');
await t.sleep(100);
const g = await t.page.evaluate(() => ({ state: window.__SKY_GAME__.scene.getScene('Title').state, game: window.__SKY_GAME__.scene.isActive('Game') }));
await t.page.screenshot({ path: `${OUT}/title-guide.png` });
t.check('Space opens the how-to guide (game not started yet)', g.state === 'guide' && !g.game, g);
await t.page.mouse.move(359, 246); await t.sleep(250);
const hv4 = await hv();
t.check('no hover while the guide is open', hv4.hof === 0 && hv4.start === 0, hv4);
await t.sleep(150);
await t.page.keyboard.press('Space');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
t.check('Space on the guide starts the game', true, '');
await t.finish();
