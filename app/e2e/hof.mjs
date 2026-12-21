// Hall of fame records (this browser): counters during a run, saved on game over; shop purchases.
import { open, OUT } from './lib.mjs';
const t = await open();
// the ranking API (Azure) is mocked: ok first, 500 later
let posted = null;
let boardStatus = 200;
const board = {
  top: [
    { rank: 1, name: '김용용', score: 182340, kills: 900, survivalMs: 420000 },
    { rank: 2, name: '테스트', score: 5123, kills: 3, survivalMs: 12500 },
  ],
  me: { rank: 2, name: '테스트', score: 5123, kills: 3, survivalMs: 12500 },
};
await t.page.route('**/api/leaderboard', (r) => boardStatus === 200 ? r.fulfill({ json: board }) : r.fulfill({ status: boardStatus, body: 'x' }));
await t.page.route('**/api/scores', (r) => {
  posted = JSON.parse(r.request().postData() ?? 'null');
  return r.fulfill({ json: { score: 5123, best: { score: 5123, kills: 3, survivalMs: 12500 }, isNewBest: true, rank: 2 } });
});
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
await t.sleep(300);
const go = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('GameOver').rankText.text);
t.check('game over sends the run (integers) and shows the company rank',
  posted && Number.isInteger(posted.kills) && Number.isInteger(posted.survivalMs) && Number.isInteger(posted.bossScore) && go.startsWith('사내 순위 2위'), { posted, go });
// hall of fame screen: rank tab first, click the 기록 tab, ESC back to the title
await t.page.evaluate(() => { const m = window.__SKY_GAME__.scene; m.stop('GameOver'); m.start('HallOfFame'); });
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('HallOfFame').rankState !== 'loading');
await t.sleep(200);
const h1 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, state: s.rankState, texts: [...s.children.list, ...s.pages.rank.list].filter((o) => o.type === 'Text').map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-rank.png` });
t.check('hall of fame rank tab shows the company top 7 and my rank',
  h1.tab === 'rank' && h1.bg === 'screen-hof-rank' && h1.texts.includes('명예의 전당') && h1.state === 'ready'
    && h1.texts.includes('1  김용용') && h1.texts.includes('182340') && h1.texts.includes('내 순위 2위 · 5123점')
    && h1.texts.filter((x) => x === '—').length === 5, h1);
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
boardStatus = 500;
await t.page.mouse.click(359, 246);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
t.check('title 2nd panel opens the hall of fame', true, '');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('HallOfFame').rankState !== 'loading');
const err = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { state: s.rankState, texts: s.pages.rank.list.map((o) => o.text) }; });
t.check('API down: the rank tab says it cannot load', err.state === 'error' && err.texts.includes('랭킹을 불러올 수 없습니다'), err);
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
