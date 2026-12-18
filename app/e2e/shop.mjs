// Shop (reference design) + loadout window: dragon cards and stages, summon, battle items, back; then held items in the loadout window and the run.
import { open, OUT } from './lib.mjs';
const t = await open();
const ls = () => t.page.evaluate(() => ({ coins: localStorage.getItem('skyadventure.coins'), shop: JSON.parse(localStorage.getItem('skyadventure.shop') ?? 'null') }));
const active = (key) => t.page.evaluate((k) => window.__SKY_GAME__.scene.isActive(k), key);

const shop = (fn) => t.page.evaluate((src) => { const s = window.__SKY_GAME__.scene.getScene('Shop'); return new Function('s', `return (${src})(s)`)(s); }, fn.toString());
const skinsLs = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.skins') ?? 'null'));
const hof = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.hof') ?? '{}'));
const click = async (x, y, ms = 120) => { await t.page.mouse.click(x, y); await t.sleep(ms); };
const toast = () => shop((s) => s.toastText.text);
const clearToast = () => shop((s) => { s.toastText.setText(''); return 1; });
const setCoins = (c) => t.page.evaluate((v) => localStorage.setItem('skyadventure.coins', v), c);

// 1. 400 coins, empty inventory, no dragons pulled; the title redraws so it shows them
await t.page.evaluate(() => {
  localStorage.setItem('skyadventure.coins', '400');
  localStorage.removeItem('skyadventure.shop');
  localStorage.removeItem('skyadventure.hof');
  localStorage.removeItem('skyadventure.skins');
  window.__SKY_GAME__.scene.getScene('Title').scene.restart();
});
await t.sleep(300);
await t.page.mouse.click(360, 432); // 상점 button
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Shop'));
await t.sleep(300);
const o1 = await shop((s) => ({ tab: s.tab, cards: s.cardsInfo(), count: s.countText.text, key: s.stageImage.texture.key, coins: s.coinText.text }));
const [violet, ...rest] = o1.cards;
t.check('shop opens on the dragon tab: violet owned and selected, five locked in silhouette',
  o1.tab === 'dragons' && violet.skin === 'violet' && violet.owned && violet.selected && !violet.tint
  && rest.length === 5 && rest.every((c) => !c.owned && c.tint && c.status === '미해금')
  && o1.count === '해금 1 / 6' && o1.key === 'shop-dragon-violet-1' && o1.coins === '400', o1);
await t.page.screenshot({ path: `${OUT}/shop.png` });

// 2. idle float
const y0 = await shop((s) => s.stageImage.y);
await t.sleep(800);
const y1 = await shop((s) => s.stageImage.y);
t.check('the stage dragon floats (idle tween)', y0 !== y1, { y0, y1 });

// 3. a locked card
await click(543, 300); // jade
const m3 = await toast();
t.check('a locked card only tells how to get it', m3.includes('해금') && (await skinsLs()) === null, m3);

// 4. items tab; the hidden dragon cards take no clicks
await click(621, 140);
const o4 = await shop((s) => ({ tab: s.tab, shield: s.itemStock.shield.text, ult: s.itemStock.ult.text }));
t.check('items tab shows shield and ultimate with prices', o4.tab === 'items' && o4.shield === '보유 0개' && o4.ult === '보유 0개', o4);
await t.page.screenshot({ path: `${OUT}/shop-items.png` });
await clearToast();
await click(543, 300); // where the jade card was
const m4 = await toast();
t.check('the hidden dragon tab takes no clicks', (await skinsLs()) === null && !m4.includes('해금'), m4);

// 5. buying items
await click(463, 538);
await click(463, 538);
const s2 = await ls();
const st2 = await shop((s) => ({ coins: s.coinText.text, stock: s.itemStock.shield.text }));
t.check('buys stack: 400 → 350 → 300, 보유 2개', s2.coins === '300' && s2.shop?.shield === 2 && st2.stock === '보유 2개' && st2.coins === '300', { s2, st2 });
await click(623, 538);
const s3 = await ls();
t.check('ultimate: 300 → 150', s3.coins === '150' && s3.shop.ult === 1, s3);
await setCoins('100');
await click(623, 538);
const s4 = await ls();
const m5 = await toast();
t.check('short of coins: refused', s4.coins === '100' && s4.shop.ult === 1 && m5.includes('부족'), { s4, m5 });

// 6.
t.check('hall of fame counts shop purchases', (await hof()).shopBuys === 3, await hof());

// 7. summon: dragon slot, then the 2nd of 6 skins (jade)
await click(465, 140);
await setCoins('1000');
await shop((s) => { const xs = [0.9, 0.2]; s.rand = () => xs.shift() ?? 0; return 1; });
await click(543, 650, 300);
const o7 = await shop((s) => ({ pull: s.lastPull, coins: s.coinText.text, jade: s.cardsInfo().find((c) => c.skin === 'jade'), count: s.countText.text, toast: s.toastText.text }));
t.check('summon: 500 paid, jade unlocked (new)',
  o7.pull?.prize?.kind === 'dragon' && o7.pull.prize.skin === 'jade' && o7.pull.dragon?.isNew
  && (await ls()).coins === '500' && o7.coins === '500' && o7.jade.owned && !o7.jade.tint
  && o7.count === '해금 2 / 6' && o7.toast.includes('비취의 용') && (await hof()).shopBuys === 4, o7);

// 8. equip jade
await click(543, 300);
const o8 = await shop((s) => ({ key: s.stageImage.texture.key, name: s.nameText.text, cards: s.cardsInfo() }));
const sk8 = await skinsLs();
t.check('an owned card equips it: stage shows jade',
  sk8?.equipped === 'jade' && o8.key === 'shop-dragon-jade-1' && o8.name === '비취의 용'
  && o8.cards.find((c) => c.skin === 'jade').selected && !o8.cards.find((c) => c.skin === 'violet').selected, { sk8, o8 });

// 9. stage II is closed with one copy
await click(216, 600);
const m9 = await toast();
t.check('stage II needs 3 copies', m9.includes('3마리') && (await skinsLs()).stage.jade === 1, { m9, s: await skinsLs() });

// 10. three copies open stage II; a lower stage stays selectable
await t.page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('skyadventure.skins'));
  s.pulls.jade = 3;
  localStorage.setItem('skyadventure.skins', JSON.stringify(s));
  window.__SKY_GAME__.scene.getScene('Shop').scene.restart();
});
await t.sleep(300);
await click(216, 600);
const o10 = await shop((s) => ({ key: s.stageImage.texture.key, jade: s.cardsInfo().find((c) => c.skin === 'jade') }));
t.check('stage II opens at 3 copies and is chosen', (await skinsLs()).stage.jade === 2 && o10.key === 'shop-dragon-jade-2' && o10.jade.status.includes('Ⅱ'), o10);
await t.page.screenshot({ path: `${OUT}/shop-stage2.png` });
await click(160, 600);
t.check('a lower stage can still be chosen', (await skinsLs()).stage.jade === 1, await skinsLs());

// 11. summon without 500 coins
await setCoins('400');
await clearToast();
await click(543, 650, 300);
const m11 = await toast();
t.check('summon refused without 500 coins', (await ls()).coins === '400' && m11.includes('부족') && (await hof()).shopBuys === 4, { m11, h: await hof() });

// 12. back button and ESC
await click(84, 48);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('back button returns to the title', await active('Title'), '');
await t.sleep(300);
await t.page.mouse.click(360, 432);
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Shop'));
await t.sleep(300);
await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', await active('Title'), '');
// 13. the game part below flies the default violet I
await t.page.evaluate(() => localStorage.removeItem('skyadventure.skins'));
// in game: held items → loadout window after START (both on by default); ult off keeps it, shield waits for Q
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 1 })));
await t.page.screenshot({ path: `${OUT}/title.png` });
await t.page.mouse.click(360, 526); // START ADVENTURE button
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Title').state === 'guide');
await t.sleep(200);
await t.page.mouse.click(360, 384); // anywhere on the guide
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Loadout'));
await t.sleep(200);
const lo = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Loadout').choice);
await t.page.screenshot({ path: `${OUT}/loadout.png` });
t.check('loadout opens with held items, both on', lo.shield && lo.ult, lo);
await t.page.keyboard.press('2');
await t.sleep(50);
const lo2 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Loadout').choice);
t.check('2 turns the ultimate off', lo2.shield && !lo2.ult, lo2);
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
t.check('Enter starts the game', await active('Game'), '');
await t.sleep(200);
const g0 = await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return { ult: s.run.ultCharges, stock: s.run.shopShield, shield: s.run.health.shield, hud: s.hud.shopShieldText.visible }; });
const i0 = await ls();
t.check('ult off: the run starts without ULT, the ult stays held', g0.ult === 0 && i0.shop.ult === 1, { g0, i0 });
t.check('shield on: waits for Q (HUD shows Q 쉴드)', g0.stock === 1 && !g0.shield && g0.hud && i0.shop.shield === 1, { g0, i0 });
await t.page.keyboard.press('q');
await t.sleep(50);
const g1 = await t.game((s) => ({ stock: s.run.shopShield, shield: s.run.health.shield, hud: s.hud.shopShieldText.visible }));
const i1 = await ls();
t.check('Q turns the shield on and spends the item', g1.shield && g1.stock === 0 && !g1.hud && i1.shop.shield === 0, { g1, i1 });
// a shield is already on: Q keeps the item
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 0 })));
await t.game((s) => { s.run.shopShield = 1; s.run.health = { ...s.run.health, shield: true }; return 1; });
await t.page.keyboard.press('q');
await t.sleep(50);
const g2 = await t.game((s) => ({ stock: s.run.shopShield, shield: s.run.health.shield }));
const i2 = await ls();
t.check('Q with a shield already on keeps the item', g2.shield && g2.stock === 1 && i2.shop.shield === 1, { g2, i2 });
// game over → Enter goes through the window again; ult on this time
const gameOver = async () => {
  await t.game((s) => { s.run.health = { ...s.run.health, hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer(); return 1; });
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('GameOver'));
  await t.sleep(200);
};
await gameOver();
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 0, ult: 1 })));
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Loadout'));
await t.sleep(200);
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
await t.sleep(200);
const g3 = await t.game((s) => ({ ult: s.run.ultCharges, stock: s.run.shopShield }));
const i3 = await ls();
t.check('restart goes through the window; ult on: ULT x1, ult spent', g3.ult === 1 && g3.stock === 0 && i3.shop.ult === 0, { g3, i3 });
await gameOver();
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 0, ult: 0 })));
await t.page.keyboard.press('Enter');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
await t.sleep(100);
t.check('no held items: no window, straight into the run', (await active('Game')) && !(await active('Loadout')), '');
await t.finish();
