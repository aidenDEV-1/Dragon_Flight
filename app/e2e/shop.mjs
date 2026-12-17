// Shop: title button → shop scene, buy shield (50) and ultimate (150), items stack, coin checks, back to title.
import { open, OUT } from './lib.mjs';
const t = await open();
const ls = () => t.page.evaluate(() => ({ coins: localStorage.getItem('skyadventure.coins'), shop: JSON.parse(localStorage.getItem('skyadventure.shop') ?? 'null') }));
const active = (key) => t.page.evaluate((k) => window.__SKY_GAME__.scene.isActive(k), key);

// 400 coins, empty inventory, redraw the title so it shows them
await t.page.evaluate(() => {
  localStorage.setItem('skyadventure.coins', '400');
  localStorage.removeItem('skyadventure.shop');
  localStorage.removeItem('skyadventure.hof');
  window.__SKY_GAME__.scene.getScene('Title').scene.restart();
});
await t.sleep(300);
await t.page.mouse.click(360, 432); // 상점 button
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Shop'));
await t.sleep(200);
await t.page.screenshot({ path: `${OUT}/shop.png` });
t.check('title button opens the shop', await active('Shop'), '');
const sh = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('Shop').hovers; return { shield: h.shield.amount, ult: h.ult.amount, back: h.back.amount }; });
await t.page.mouse.move(500, 402); await t.sleep(250);
const sh1 = await sh();
await t.page.screenshot({ path: `${OUT}/shop-hover.png` });
await t.page.mouse.move(360, 633); await t.sleep(250);
const sh2 = await sh();
await t.page.screenshot({ path: `${OUT}/shop-hover-back.png` });
t.check('shop hover: the ult card, then back, react alone', sh1.ult === 1 && sh1.shield === 0 && sh2.back === 1 && sh2.ult === 0, { sh1, sh2 });

await t.page.mouse.click(219, 402); // shield card
await t.sleep(100);
const s1 = await ls();
t.check('buy shield: 400 → 350, shield 1', s1.coins === '350' && s1.shop?.shield === 1 && s1.shop?.ult === 0, s1);
await t.page.mouse.click(219, 402); // again: items stack
await t.sleep(100);
const s2 = await ls();
const msg2 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
t.check('second shield stacks: 350 → 300, shield 2', s2.coins === '300' && s2.shop.shield === 2 && msg2.includes('구매 완료'), { s2, msg2 });
const owned2 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').ownedTexts.shield.text);
t.check('the shield card shows 보유 2개', owned2 === '보유 2개', owned2);
await t.page.mouse.click(500, 402); // ultimate card
await t.sleep(100);
const s3 = await ls();
t.check('buy ultimate: 300 → 150, ult 1', s3.coins === '150' && s3.shop.ult === 1, s3);
// not enough coins: 100 coins, try the ult again
await t.page.evaluate(() => localStorage.setItem('skyadventure.coins', '100'));
await t.page.mouse.click(500, 402);
await t.sleep(100);
const s4 = await ls();
const msg4 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
t.check('short of coins: refused, nothing changes', s4.coins === '100' && s4.shop.ult === 1 && msg4.includes('부족'), { s4, msg4 });
const hofBuys = await t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.hof') ?? '{}').shopBuys);
t.check('hall of fame counts shop purchases', hofBuys === 3, hofBuys);

await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', await active('Title'), '');
// in game: bought ultimate → ULT ×1 at start, bought shield → Q
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 1 })));
await t.page.screenshot({ path: `${OUT}/title.png` });
await t.page.mouse.click(360, 526); // START ADVENTURE button
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Title').state === 'guide');
await t.sleep(200);
await t.page.mouse.click(360, 384); // anywhere on the guide
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
t.check('START click opens the guide, a click starts the game', await active('Game'), '');
await t.sleep(200);
const g0 = await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return { ult: s.run.ultCharges, stock: s.run.shopShield, shield: s.run.health.shield, hud: s.hud.shopShieldText.visible }; });
const i0 = await ls();
t.check('bought ultimate: the run starts with ULT x1 and the shop copy is spent', g0.ult === 1 && i0.shop.ult === 0, { g0, i0 });
t.check('bought shield waits for Q (HUD shows Q 쉴드)', g0.stock === 1 && !g0.shield && g0.hud && i0.shop.shield === 1, { g0, i0 });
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
await t.finish();
