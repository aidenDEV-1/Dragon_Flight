// Dragon skins: the equipped skin replaces the 23 dragon textures when a run starts, effect colors follow it, a failed file keeps the old skin.
import { open, OUT } from './lib.mjs';
const t = await open();
const setSkins = (v) => t.page.evaluate((x) => localStorage.setItem('skyadventure.skins', JSON.stringify(x)), v);
const restart = async () => {
  await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Game').scene.restart({})); // {}: a restart without data would reuse the last run's data
  await t.sleep(600); // the swap loads 23 small images
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game') && !!window.__SKY_GAME__.scene.getScene('Game').player);
  await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.run.nextBonusAtMs = Infinity; return 1; });
};
// Phaser loads images as blob: URLs, so each texture is compared pixel by pixel with the file it should hold
const KEYS = { player: 'player-dragon-0.png', 'player-f1': 'player-dragon-1.png', 'player-f2': 'player-dragon-2.png', 'player-f3': 'player-dragon-3.png', 'ult-dragon-flame': 'ult-dragon-flame.png', 'bullet-player': 'breath-early-1.png', 'bullet-leaf': 'breath-leaf.png', 'bullet-crescent': 'breath-evo-3.png', 'bullet-dragon-21': 'breath-dragon-21.png', 'bullet-wing-r': 'breath-wing-r.png' };
const look = (id, stage = 1) => t.page.evaluate(async ({ id, stage, keys }) => {
  const s = window.__SKY_GAME__.scene.getScene('Game');
  const FLIGHT = ['player', 'player-f1', 'player-f2', 'player-f3'];
  const dirFor = (key) => (stage > 1 && FLIGHT.includes(key) ? `/assets/skins/${id}/stage-${stage}/` : id === 'violet' ? '/assets/sprites/' : `/assets/skins/${id}/`);
  const pixels = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const match = {};
  for (const [key, file] of Object.entries(keys)) {
    const want = pixels(await createImageBitmap(await (await fetch(dirFor(key) + file)).blob()));
    match[key] = same(pixels(s.textures.get(key).getSourceImage()), want);
  }
  const anim = s.anims.get('dragon-fly').frames.map((f, i) => same(pixels(f.frame.source.image), pixels(s.textures.get(['player', 'player-f1', 'player-f2', 'player-f3'][i]).getSourceImage())) && f.frame.texture.key === ['player', 'player-f1', 'player-f2', 'player-f3'][i] && !!s.textures.list[f.frame.texture.key] && s.textures.list[f.frame.texture.key] === f.frame.texture);
  return { skin: s.skin, stage: s.stage, all: Object.values(match).every(Boolean), match, anim: anim.every(Boolean), temps: s.textures.getTextureKeys().filter((k) => k.includes('@')).length };
}, { id, stage, keys: KEYS });
await t.page.evaluate(() => localStorage.removeItem('skyadventure.skins'));
await t.start();
const v = await look('violet');
t.check('default: violet from assets/sprites', v.skin === 'violet' && v.all && v.anim, v);

await setSkins({ equipped: 'jade', pulls: { jade: 1 } });
await restart();
const j = await look('jade');
t.check('equipped jade: all dragon textures and the flight animation come from skins/jade, no temp keys left', j.skin === 'jade' && j.all && j.anim && j.temps === 0, j);
// Lv21 fire: muzzle flash and the spark emitter use the jade palette (dragon21 0xd0feda)
await t.game((s) => { s.run.powerLevel = 21; s.run.nextFireAtMs = 0; return 1; });
await t.sleep(300);
const c = await t.game((s) => ({ tint: s.muzzleFlash.tintTopLeft, sparks: [...s.sparkEmitters.keys()] }));
t.check('jade palette: muzzle flash and sparks', c.tint === 0xd0feda && c.sparks.includes(0xd0feda) && !c.sparks.includes(0xf5d0fe), c);
await t.page.screenshot({ path: `${OUT}/skin-jade.png` });

// a skin that is not owned falls back to violet
await setSkins({ equipped: 'ice', pulls: { jade: 1 } });
await restart();
const u = await look('violet');
t.check('unowned equip reads as violet', u.skin === 'violet' && u.all, u);

// a missing file keeps the loaded skin (violet now), no temp keys left
await t.page.route('**/assets/skins/ember/breath-wing-r.png', (r) => r.abort());
await setSkins({ equipped: 'ember', pulls: { jade: 1, ember: 1 } });
await restart();
const e = await look('violet');
t.check('a failed file keeps the old skin', e.skin === 'violet' && e.all && e.anim && e.temps === 0, e);
await t.page.unroute('**/assets/skins/ember/breath-wing-r.png');

// stage II / III: the flight frames come from skins/<skin>/stage-<n>/, the shots stay the skin's
await setSkins({ equipped: 'jade', pulls: { jade: 8 }, stage: { jade: 2 } });
await restart();
const j2 = await look('jade', 2);
t.check('jade stage II: flight frames from skins/jade/stage-2, shots from skins/jade', j2.skin === 'jade' && j2.stage === 2 && j2.all && j2.anim && j2.temps === 0, j2);
await t.page.screenshot({ path: `${OUT}/skin-jade-2.png` });
await setSkins({ equipped: 'violet', pulls: { violet: 7 }, stage: { violet: 3 } });
await restart();
const v3 = await look('violet', 3);
t.check('violet stage III (1 free + 7 pulled): flight frames from skins/violet/stage-3', v3.skin === 'violet' && v3.stage === 3 && v3.all && v3.anim, v3);
await t.page.screenshot({ path: `${OUT}/skin-violet-3.png` });
// a stage the copies do not open reads as the highest open one
await setSkins({ equipped: 'ice', pulls: { ice: 3 }, stage: { ice: 3 } });
await restart();
const i2 = await look('ice', 2);
t.check('ice stage III with 3 copies plays stage II', i2.skin === 'ice' && i2.stage === 2 && i2.all, i2);

// every skin loads and shows (screenshots for the result sheet), then back to violet
for (const id of ['ice', 'ember', 'pearl', 'obsidian', 'violet']) {
  await setSkins({ equipped: id, pulls: { jade: 1, ice: 1, ember: 1, pearl: 1, obsidian: 1 } });
  await restart();
  await t.game((s) => { s.run.powerLevel = 21; s.run.nextFireAtMs = 0; return 1; });
  await t.sleep(400);
  const l = await look(id);
  t.check(`skin ${id} loads`, l.skin === id && l.all && l.anim && l.temps === 0, l);
  await t.page.screenshot({ path: `${OUT}/skin-${id}.png` });
}
await t.page.evaluate(() => localStorage.removeItem('skyadventure.skins'));
await t.finish();
