// Shop: title button → shop scene, buy shield (50) and ultimate (150), max one each, coin checks, back to title.
import { open, OUT } from './lib.mjs';
const t = await open();
const ls = () => t.page.evaluate(() => ({ coins: localStorage.getItem('skyadventure.coins'), shop: JSON.parse(localStorage.getItem('skyadventure.shop') ?? 'null') }));
const active = (key) => t.page.evaluate((k) => window.__SKY_GAME__.scene.isActive(k), key);

// 200 coins, empty inventory, redraw the title so it shows them
await t.page.evaluate(() => {
  localStorage.setItem('skyadventure.coins', '200');
  localStorage.removeItem('skyadventure.shop');
  window.__SKY_GAME__.scene.getScene('Title').scene.restart();
});
await t.sleep(300);
await t.page.mouse.click(288, 400); // 상점 button
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Shop'));
await t.sleep(200);
await t.page.screenshot({ path: `${OUT}/shop.png` });
t.check('title button opens the shop', await active('Shop'), '');

await t.page.mouse.click(158, 360); // shield card
await t.sleep(100);
const s1 = await ls();
t.check('buy shield: 200 → 150, shield 1', s1.coins === '150' && s1.shop?.shield === 1 && s1.shop?.ult === 0, s1);
await t.page.mouse.click(158, 360); // again: already held
await t.sleep(100);
const s2 = await ls();
const msg2 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
t.check('second shield refused (max 1), coins kept', s2.coins === '150' && s2.shop.shield === 1 && msg2.includes('이미'), { s2, msg2 });
await t.page.mouse.click(418, 360); // ultimate card
await t.sleep(100);
const s3 = await ls();
t.check('buy ultimate: 150 → 0, ult 1', s3.coins === '0' && s3.shop.ult === 1, s3);
// not enough coins: clear the ult, try again with 0 coins
await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 0 })));
await t.page.mouse.click(418, 360);
await t.sleep(100);
const s4 = await ls();
const msg4 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
t.check('short of coins: refused, nothing changes', s4.coins === '0' && s4.shop.ult === 0 && msg4.includes('부족'), { s4, msg4 });

await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', await active('Title'), '');
// (T03 appends the in-game checks here)
await t.finish();
