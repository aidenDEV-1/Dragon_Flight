# Task: T05 소환 연출: 알이 실제로 깨지는 창

## Status: done

## Goal
소환 버튼을 누르면 결과가 먼저 저장되고, 상점 위에 소환 창이 뜬다. 연출 순서는 다음과 같다(약 2.85초):
1. 알 등장
2. 좌우 흔들림
3. 흔들림 가속
4. 표면 균열(3번에 걸쳐 커짐)
5. 알 파편 분리: 균열선을 따라 잘린 실제 조각 20개가 회전하며 튀어 떨어짐
6. 섬광·광선·파티클
7. 결과 등장(용 / 쉴드 / 궁극기 / 꽝)

용이면 "확인 / 이 용 선택하기", 그 밖에는 "확인"을 누른다. 연출 중에는 상점 입력이 전부 막힌다.

## Decision Summary
- [D03, D04, D07](../../../decisions/2026-12-18-dragon-shop.md). 결과는 `pullGacha`가 연출 **전에** 저장한다(창을 닫거나 새로고침해도 상품이 사라지지 않음).
- 균열·조각·궤적은 T02의 `logic/summonFx.ts`(`SUMMON_FX`, `buildEggBreak`, `shardLaunch`, `shardPose`)를 그대로 쓴다. 조각 텍스처는 알 그림을 다각형으로 잘라(Canvas clip) 처음 한 번 만든다. 알을 그냥 사라지게 하지 않는다.
- 이 Task는 ShopScene만 바꾼다(+ e2e).

## Implementation

### I01. 상수·필드 (`app/src/scenes/ShopScene.ts`)
- import 추가:
  - `import { buildEggBreak, shardLaunch, shardPose, SUMMON_FX, type EggBreak } from '../logic/summonFx';`
  - `import { STAGE_LABEL } from …` (이미 있음)
- `SHOP_LAYOUT`에 추가:
  ```ts
  summonFx: {
    window: { x: 360, y: 384, w: 440, h: 500 },
    titleY: 168,
    egg: { x: 360, y: 352, scale: 0.62 }, // egg.png 296x332 -> about 184x206 world
    circleR: 132,
    floor: { y: 452, w: 300, h: 70 },
    prizeBox: 230, itemBox: 150,
    textY: 520,
    buttons: { y: 590, h: 42, confirm: { x: 290, w: 120 }, equip: { x: 440, w: 170 }, single: { x: 360, w: 140 } },
  },
  ```
- 필드(e2e가 읽는 것은 public):
  ```ts
  /** idle | appear | shake | shakeFast | crack1 | crack2 | crack3 | break | reveal | done */
  fxPhase = 'idle';
  /** phases in the order they ran, for the e2e */
  fxLog: string[] = [];
  /** crack segments drawn now (e2e) */
  fxCrackCount = 0;
  fxShards: Phaser.GameObjects.Image[] = [];
  private overlay!: Phaser.GameObjects.Container;
  private eggBox!: Phaser.GameObjects.Container;
  private egg!: Phaser.GameObjects.Image;
  private eggGlow!: Phaser.GameObjects.Image;
  private crackG!: Phaser.GameObjects.Graphics;
  private fxTitle!: Phaser.GameObjects.Text;
  private fxText!: Phaser.GameObjects.Text;
  private fxButtons!: Phaser.GameObjects.Container;
  private fxTemp: Phaser.GameObjects.GameObject[] = []; // shards, prize, flash, rays, particles: destroyed on close
  private fxEvents: Phaser.Time.TimerEvent[] = [];
  /** the tiny jitter loop between the fast shake and the break (stopped by breakEgg) */
  private tremble?: Phaser.Time.TimerEvent;
  private eggBreak!: EggBreak & { visible: [Phaser.Math.Vector2, Phaser.Math.Vector2][] };
  private revealPull: Extract<GachaResult, { ok: true }> | null = null;
  ```
- `create()` 앞부분 초기화에 `this.fxPhase = 'idle'; this.fxLog = []; this.fxCrackCount = 0; this.fxShards = []; this.fxTemp = []; this.fxEvents = []; this.revealPull = null;` 추가. `buildToast()` 다음에 `this.buildSummonFx();`.

### I02. 텍스처 준비 (`ensureFxTextures`, buildSummonFx 첫 줄에서 호출)
```ts
private static readonly SHARD_KEY = (i: number) => `shop-egg-shard-${i}`;

private ensureFxTextures(): void {
  if (!this.textures.exists(TextureKeys.ShopGlow)) {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    for (let r = 8; r >= 1; r--) g.fillStyle(0xffffff, 0.14 + (8 - r) * 0.1).fillCircle(8, 8, r);
    g.generateTexture(TextureKeys.ShopGlow, 16, 16);
    g.destroy();
  }
  const src = this.textures.get(TextureKeys.ShopEgg).getSourceImage() as HTMLImageElement;
  const w = src.width;
  const h = src.height;
  const egg = buildEggBreak(w, h);
  // only cracks over the egg's pixels are drawn (the grid also covers the transparent corners)
  const solid = (p: { x: number; y: number }) => (this.textures.getPixelAlpha(Math.round(p.x), Math.round(p.y), TextureKeys.ShopEgg) ?? 0) >= 200;
  const visible = egg.cracks
    .filter(([a, b]) => solid({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }))
    .map(([a, b]) => [new Phaser.Math.Vector2(a.x, a.y), new Phaser.Math.Vector2(b.x, b.y)] as [Phaser.Math.Vector2, Phaser.Math.Vector2]);
  this.eggBreak = { ...egg, visible };
  egg.shards.forEach((s, i) => {
    const key = ShopScene.SHARD_KEY(i);
    if (this.textures.exists(key)) return;
    const xs = s.points.map((p) => p.x);
    const ys = s.points.map((p) => p.y);
    const bx = Math.floor(Math.min(...xs));
    const by = Math.floor(Math.min(...ys));
    const bw = Math.max(1, Math.ceil(Math.max(...xs)) - bx);
    const bh = Math.max(1, Math.ceil(Math.max(...ys)) - by);
    const tex = this.textures.createCanvas(key, bw, bh);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.beginPath();
    s.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x - bx, p.y - by) : ctx.lineTo(p.x - bx, p.y - by)));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(src, -bx, -by);
    tex.refresh();
  });
}
```
- 조각 i의 텍스처 상자(bx, by, bw, bh)는 스폰 위치 계산에 다시 필요하다. `shardBoxes: { bx: number; by: number; bw: number; bh: number }[]`로 함께 저장한다(텍스처가 이미 있어도 상자는 다시 계산한다. 순수 계산이라 같은 값이 나온다).

### I03. 창 만들기 (`buildSummonFx`)
- `this.overlay = this.add.container(0, 0).setDepth(100).setVisible(false)`. 안에 넣는 것(위에서 아래로):
  1. 막이: `this.add.rectangle(360, 384, 720, 768, 0x050815, 0.82).setInteractive()`. 아래 상점 zone으로 클릭이 가지 않는다(입력은 기본 topOnly).
  2. 보라 빛: Graphics. 가운데에 동심원 6개(반지름 340→60, 색 0x341f57, alpha 0.06씩 겹침).
  3. 창 상자: `gradientBox(window, 0x1d3055→0x17112c, alpha 0.97, r 14)`, `goldFrame(r 14)`, 위 가운데 `gem(360, 134, 8)`.
  4. `this.fxTitle`: 24px bold `#ffdfa0`, y 168.
  5. 마법진 Container (egg x, y):
     - Graphics: 점선 고리(반지름 circleR, 24조각 `arc` 각 7°, `lineStyle(2, 0xfed98a, 0.65)`).
     - 색 호 4개: 18°~25° 금 `0xf4c965`, 108°~118° 하늘 `0x7ad8ff`, 205°~216° 금, 295°~306° 하늘, 굵기 4, alpha 0.7.
     - 안쪽 원: r 0.8, `0xe4bafa` alpha 0.25.
     - `tweens.add({ targets: circle, angle: 360, duration: 3000, repeat: -1 })`.
  6. 바닥 빛: `ellipse(egg.x, floor.y, floor.w, floor.h, 0xa1ebff, 0.35)` ADD.
  7. `this.eggBox`: Container (egg.x, egg.y).
     - `this.egg`: `image(0, 0, ShopEgg).setScale(egg.scale)`
     - `this.eggGlow`: `image(0, 0, ShopEgg).setScale(egg.scale).setTintFill(0xfff6d8).setBlendMode(ADD).setAlpha(0)`
     - `this.crackG`: graphics
  8. `this.fxText`: 15px `#dce3fa`, y textY, wordWrap 400.
  9. `this.fxButtons`: Container, 내용은 `showFxButtons`가 만든다.

### I04. 시간표 실행 (`summon`, `playSummon`)
- T04의 `summon()`을 바꾼다:
  ```ts
  private summon(): void {
    if (this.busy) return;
    const r = pullGacha(this.rand);
    this.lastPull = r;
    if (!r.ok) { this.toast('소환에 필요한 코인이 부족합니다.'); return; }
    this.busy = true; // first: a second click (same frame or later) is ignored by zone()
    recordShopBuy();
    this.skins = loadSkins();
    this.refresh(); // coins drop now; the overlay hides the panel
    this.playSummon(r);
  }
  ```
- `playSummon(r)`:
  ```ts
  private playSummon(r: Extract<GachaResult, { ok: true }>): void {
    const F = SUMMON_FX;
    const E = SHOP_LAYOUT.summonFx.egg;
    this.revealPull = r;
    this.fxLog = [];
    this.fxCrackCount = 0;
    this.crackG.clear();
    this.fxButtons.removeAll(true);
    this.fxText.setText('고대의 알에 마력이 모이고 있습니다...');
    this.fxTitle.setText('용을 소환하는 중');
    this.overlay.setVisible(true);
    this.eggBox.setVisible(true).setPosition(E.x, E.y).setAngle(0);
    this.eggGlow.setAlpha(0);
    const phase = (name: string) => { this.fxPhase = name; this.fxLog.push(name); };
    const at = (ms: number, fn: () => void) => this.fxEvents.push(this.time.delayedCall(ms, fn));

    phase('appear');
    this.egg.setScale(E.scale * 0.5).setAlpha(0);
    this.tweens.add({ targets: this.egg, scale: E.scale, alpha: 1, duration: F.appearMs, ease: 'Back.easeOut' });

    const swing = (swings: number, swingMs: number, deg: number) =>
      this.tweens.addCounter({
        from: 0, to: 1, duration: swings * swingMs,
        onUpdate: (tw) => {
          const a = deg * Math.sin(Math.PI * swings * tw.getValue());
          this.eggBox.setAngle(a).setX(E.x + a * 0.6);
        },
      });
    const slowEnd = F.appearMs + F.slowSwings * F.slowSwingMs;
    const fastEnd = slowEnd + F.fastSwings * F.fastSwingMs;
    at(F.appearMs, () => { phase('shake'); swing(F.slowSwings, F.slowSwingMs, F.slowDeg); });
    at(slowEnd, () => { phase('shakeFast'); swing(F.fastSwings, F.fastSwingMs, F.fastDeg); });
    F.crackAtMs.forEach((ms, k) => at(ms, () => {
      phase(`crack${k + 1}`);
      this.drawCracks(F.crackShare[k]);
      this.tweens.add({ targets: this.eggGlow, alpha: { from: 0.45, to: this.eggGlow.alpha }, duration: 160 }); // a blink on each crack
      this.cameras.main.shake(80, 0.002);
    }));
    at(fastEnd, () => {
      this.tremble = this.time.addEvent({ delay: F.trembleMs, loop: true, callback: () => this.eggBox.setAngle(0).setX(E.x + Phaser.Math.Between(-F.tremblePx, F.tremblePx)) });
    });
    at(F.glowFromMs, () => this.tweens.add({ targets: this.eggGlow, alpha: 0.85, duration: F.breakAtMs - F.glowFromMs, ease: 'Quad.easeIn' }));
    at(F.breakAtMs, () => { phase('break'); this.breakEgg(r); });
    at(F.revealAtMs, () => { phase('reveal'); this.revealPrize(r); });
    at(F.doneAtMs, () => { phase('done'); this.finishReveal(r); });
  }
  ```

### I05. 균열 (`drawCracks`)
```ts
private drawCracks(share: number): void {
  const s = SHOP_LAYOUT.summonFx.egg.scale;
  const src = this.textures.get(TextureKeys.ShopEgg).getSourceImage() as HTMLImageElement;
  const ox = src.width / 2;
  const oy = src.height / 2;
  const segs = this.eggBreak.visible.slice(0, Math.ceil(this.eggBreak.visible.length * share));
  this.crackG.clear();
  for (const [width, color, alpha] of [[5, 0xffe08a, 0.35], [2, 0x2a0e04, 1]] as const) {
    this.crackG.lineStyle(width, color, alpha);
    for (const [a, b] of segs) this.crackG.lineBetween((a.x - ox) * s, (a.y - oy) * s, (b.x - ox) * s, (b.y - oy) * s);
  }
  this.fxCrackCount = segs.length;
}
```
- `visible`은 원점(알 위쪽 가운데)에 가까운 순으로 정렬되어 있다. 그래서 균열이 한 점에서 퍼져 나간다.

### I06. 깨짐 (`breakEgg`)
```ts
private breakEgg(r: Extract<GachaResult, { ok: true }>): void {
  const F = SUMMON_FX;
  const E = SHOP_LAYOUT.summonFx.egg;
  this.tremble?.remove(false); // the reveal / done calls booked in playSummon stay
  this.tremble = undefined;
  this.eggBox.setVisible(false).setAngle(0).setX(E.x);
  const src = this.textures.get(TextureKeys.ShopEgg).getSourceImage() as HTMLImageElement;
  this.fxShards = this.eggBreak.shards.map((shard, i) => {
    const b = this.shardBoxes[i];
    const sx = E.x + (b.bx + b.bw / 2 - src.width / 2) * E.scale;
    const sy = E.y + (b.by + b.bh / 2 - src.height / 2) * E.scale;
    const img = this.add.image(sx, sy, ShopScene.SHARD_KEY(i)).setScale(E.scale).setDepth(101);
    const launch = shardLaunch(shard, src.width, src.height, E.scale, i);
    this.tweens.addCounter({
      from: 0, to: F.shardMs, duration: F.shardMs,
      onUpdate: (tw) => { const p = shardPose(launch, tw.getValue()); img.setPosition(sx + p.dx, sy + p.dy).setAngle(p.angle).setAlpha(p.alpha); },
    });
    this.fxTemp.push(img);
    return img;
  });
  // light: flash, rays, sparks
  const flash = this.add.circle(E.x, E.y, 60, 0xffffff, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(102);
  this.tweens.add({ targets: flash, scale: 4, alpha: 0, duration: F.flashMs, ease: 'Quad.easeOut' });
  const rays = this.add.graphics({ x: E.x, y: E.y }).setBlendMode(Phaser.BlendModes.ADD).setDepth(101);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const d = Phaser.Math.DegToRad(4);
    rays.fillStyle(0xfff3c4, 0.5).fillTriangle(0, 0, Math.cos(a - d) * 260, Math.sin(a - d) * 260, Math.cos(a + d) * 260, Math.sin(a + d) * 260);
  }
  this.tweens.add({ targets: rays, angle: 40, alpha: { from: 0.9, to: 0 }, duration: F.raysMs, ease: 'Sine.easeOut' });
  const tint = r.prize.kind === 'dragon' ? Phaser.Display.Color.HexStringToColor(DRAGON_INFO[r.prize.skin].color).color : r.prize.kind === 'miss' ? 0x9aa0ad : 0x9fe8ff;
  const sparks = this.add.particles(E.x, E.y, TextureKeys.ShopGlow, {
    speed: { min: 120, max: 340 }, angle: { min: 0, max: 360 }, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 },
    lifespan: { min: 600, max: 1100 }, gravityY: 160, tint: [0xfff0aa, 0xffd360, 0x9fe8ff, tint], blendMode: 'ADD', emitting: false,
  }).setDepth(103);
  sparks.explode(r.prize.kind === 'miss' ? Math.round(F.particles / 3) : F.particles);
  this.cameras.main.shake(140, 0.004);
  this.fxTemp.push(flash, rays, sparks);
}
```
- `playSummon`이 예약한 reveal·done 호출은 그대로 둔다. breakEgg는 tremble 반복만 멈춘다(예약을 두 번 걸지 말 것).

### I07. 결과 (`revealPrize`, `finishReveal`, `showFxButtons`, `closeReveal`)
- `revealPrize(r)`:
  - 용: `const key = this.portraitKey(r.prize.skin, r.dragon!.stage)`. 이미지를 egg 위치에 만들고 `fitImage(prizeBox, prizeBox)` 뒤 목표 scale을 기억한다.
  - 쉴드: `ShopShield` 그림을 `fitImage(itemBox, itemBox)`. 궁극기는 `ShopUlt`로 같은 방법.
  - 등장: scale ×0.2, alpha 0, `setTintFill(0xffffff)`에서 시작한다.
    - tween 1: `revealMs × 0.65` 동안 scale ×1.1, alpha 1, `Back.easeOut`.
    - tween 2: 나머지 시간 동안 ×1.0.
    - 120ms 뒤 `clearTint()`.
    - 그 뒤 위아래 4px 떠 있기(1400ms yoyo, repeat −1).
  - 꽝: 이미지 없음. 회색 연기 원 10개(`0x8a8fa0` alpha 0.6, 반지름 10~18)를 egg 주변에서 바깥으로 40~90px 퍼지며 사라지게(500ms).
  - 만든 것은 모두 `fxTemp`에 넣는다(depth 102).
- `finishReveal(r)`:
  - `fxTitle`:
    - 용: 새 용 `'새로운 용 해금!'`, 진화 `'진화!'`, 그 밖 `'용 소환 성공'`
    - 쉴드·궁극기: `'아이템 획득!'`
    - 꽝: `'꽝…'`
  - `fxText`: `this.describePull(r)`. 용이면 색 `DRAGON_INFO[skin].color`, 그 밖 `#dce3fa`.
  - 용이면 이어서 반짝이 emitter(frequency 70, lifespan 900, speed 20~60, quantity 1)를 그림 둘레 반지름 110 원 위에서 1.2초 동안 낸다(`emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, 110), quantity: 24 }`).
  - `showFxButtons(r)`.
- `showFxButtons(r)`:
  - 용: '확인'과 '이 용 선택하기' 두 개.
    - '확인': `gradientBox(0x27304b, 0x161b2c)` + `lineStyle(1, 0xcbac6d)`, 글자 `#f8dfad`.
    - '이 용 선택하기': `goldButton(on)`.
  - 그 밖: '확인' 하나(single).
  - 버튼 zone은 **`this.zone()`을 쓰지 않는다**(그 도우미는 busy에서 클릭을 버림). `this.add.zone(...).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.closeReveal(equip))`로 만든다. 모두 `fxButtons`에 넣는다. depth는 overlay 안이라 100.
  - 키:
    - ESC·Enter·Space는 `closeReveal(false)`.
    - create의 ESC 리스너를 이렇게 바꾼다: `if (this.fxPhase === 'done') this.closeReveal(false); else if (!this.busy) this.scene.start(SceneKeys.Title);`
    - Enter·Space 리스너도 create에서 한 번 건다: `if (this.fxPhase === 'done') this.closeReveal(false);`
- `closeReveal(equip)`:
  ```ts
  private closeReveal(equip: boolean): void {
    const r = this.revealPull;
    if (this.fxPhase !== 'done' || !r) return;
    if (equip && r.prize.kind === 'dragon') {
      equipSkin({ skin: r.prize.skin, stage: r.dragon!.stage });
      this.toast(`${DRAGON_INFO[r.prize.skin].name} ${STAGE_LABEL[r.dragon!.stage]}단계 선택 완료`);
    }
    for (const o of this.fxTemp) o.destroy();
    this.fxTemp = [];
    this.fxShards = [];
    this.tremble?.remove(false);
    for (const e of this.fxEvents) e.remove(false);
    this.fxEvents = [];
    this.fxButtons.removeAll(true);
    this.overlay.setVisible(false);
    this.revealPull = null;
    this.fxPhase = 'idle';
    this.busy = false;
    this.skins = loadSkins();
    this.refresh();
  }
  ```

#### 함정
- **busy는 맨 먼저 켠다:** `pullGacha`가 성공한 직후, 다른 어떤 일보다 먼저다. 연출 시작 뒤에 켜면 같은 프레임의 두 번째 클릭이 또 결제된다. `zone()`이 busy에서 클릭을 버리므로 소환·탭·카드·구매·돌아가기·단계가 모두 막힌다. ESC도 막힌다(I07).
- **결과 창 버튼:** busy 중에도 눌려야 한다. `zone()` 도우미를 쓰면 영원히 안 눌린다.
- **조각 위치:** 텍스처 px 기준이다(알 그림 296×332). world 위치는 `E.scale`을 곱한다. 조각의 회전 중심은 조각 상자의 가운데다(이미지 기본 origin 0.5).
- **조각 텍스처:** `createCanvas`는 키가 있으면 null을 돌려준다. 두 번째 방문에서는 `exists`로 건너뛰고, 상자(`shardBoxes`)만 다시 계산한다.
- **균열 표시 범위:** 알 밖(투명한 네 모서리)의 균열은 `getPixelAlpha`로 걸러야 허공에 금이 보이지 않는다.
- **연출 중 Scene을 나가는 경우:** 입력이 막혀 있으므로 생기지 않는다. 만약 shutdown되면 Phaser가 tween과 timer를 정리한다. 결과는 이미 저장되어 있다.
- **카메라 흔들기:** 상점 전체가 흔들린다(의도). 다른 Scene과는 무관하다.

### I08. e2e (`app/e2e/shop.mjs`)
- T04 흐름의 7단계(소환 → 토스트)를 아래로 바꾸고, 꽝·진화 경우를 더한다.
- 도우미:
  ```js
  const fx = () => shop((s) => ({ phase: s.fxPhase, log: s.fxLog, busy: s.busy, cracks: s.fxCrackCount, shards: s.fxShards.length, overlay: s.overlay.visible, title: s.fxTitle.text, text: s.fxText.text, buttons: s.fxButtons.length }));
  const waitPhase = (p) => t.page.waitForFunction((ph) => window.__SKY_GAME__.scene.getScene('Shop').fxPhase === ph, p, { timeout: 6000 });
  ```
- 7a. 첫 소환 (jade, 새 용):
  - 준비: coins `'1000'`, `s.rand = seq(0.9, 0.2)`.
  - 소환을 클릭하고 50ms 뒤 한 번 더 클릭.
  - 체크 'summon: paid once even on a double click, the window opens':
    - coins `'500'`, busy true, overlay true
    - phase는 'appear' 또는 'shake'
    - lastPull.prize jade
  - (435, 478) ember 자리를 클릭하고 ESC를 누른다.
  - 체크 'inputs are locked during the summon': Shop 활성, skins.equipped 그대로(저장 equipped가 jade로 바뀌지 않음), tab 'dragons'.
  - 프레임 스크린샷:
    - 클릭 기준 250 / 1000 / 1500 / 1800ms(`summon-1..4.png`)
    - `waitPhase('break')` 뒤 60ms(`summon-5.png`), 300ms(`summon-6.png`)
    - `waitPhase('done')` 뒤 200ms(`summon-7.png`)
  - 1350ms와 1800ms에 `cracks`를 읽는다. 체크 'cracks spread in steps before the break': 0 < c1350 < c1800.
  - break 뒤 60ms에 체크 'the egg breaks into real shards that fly apart':
    - shards 20
    - 300ms 뒤 조각 중 10개 이상이 처음 자리에서 20px 넘게 이동
    - eggBox 숨김
  - done에서 체크 'the order: appear → shake → faster → cracks → break → light/prize → done':
    - log가 `['appear','shake','shakeFast','crack1','crack2','crack3','break','reveal','done']`
    - title '새로운 용 해금!'
    - text에 '비취의 용'
    - buttons > 0
  - '이 용 선택하기' (440, 590) 클릭 → 체크 'equip from the reveal: jade on the platform, inputs back':
    - overlay false, busy false
    - skins.equipped 'jade'
    - stageImage 'shop-dragon-jade-1'
- 7b. 꽝:
  - coins `'500'`, `s.rand = seq(0.1)`, 소환 → `waitPhase('done')`.
  - 체크 'a miss still cracks the egg open, then says 꽝': title에 '꽝', text에 '꽝', 확인 버튼만.
  - (360, 590) 클릭 → 체크 'confirm closes it; no coins left → the summon button refuses': overlay false. 소환을 다시 클릭하면 toast에 '부족', coins `'0'`.
- 7c. 진화:
  - 저장 skins `{ equipped: 'jade', pulls: { jade: 2 }, stage: { jade: 1 } }`, coins `'500'`, `getScene('Shop').scene.restart()` 후 300ms.
  - `s.rand = seq(0.9, 0.2)`, 소환 → done.
  - 체크 'a third jade evolves it to stage II': title '진화!', text에 'Ⅱ단계 진화', lastPull.dragon `{ copies: 3, stage: 2, evolved: true }`.
  - Enter를 눌러 닫는다 → 체크 'Enter closes the reveal without equipping a new stage': overlay false, skins.stage.jade 1.
- 그 뒤 T04 흐름의 8단계(jade 카드 클릭)부터 이어진다. 저장값이 위 단계로 바뀌어 있으니 체크 기대값(보유 수·단계)을 실제 흐름에 맞게 다시 계산해 둔다. 예: 8단계는 이미 jade 장착 상태이고, 10단계의 'pulls.jade = 3'은 이미 3이므로 restart만.
- hof.shopBuys 기대값: 구매 3 + 소환 성공 횟수(7a 1 + 7b 1 + 7c 1 = 3)이 더해진다. 마지막에 `=== 6` 같은 체크로 확인.

## Acceptance Criteria
- [x] 소환하면 알이 나타나 흔들리고, 흔들림이 빨라지고, 균열이 퍼진 뒤 균열선을 따라 실제 조각으로 깨져 날아간다. 섬광·광선·파티클 뒤 결과가 튀어나온다(스크린샷 7장으로 확인).
- [x] 더블 클릭해도 한 번만 결제된다. 연출 중에는 카드·탭·구매·ESC가 먹지 않는다.
- [x] 용 결과에서 "이 용 선택하기"로 바로 장착되고, 단상이 바뀐다. 진화 결과에서는 열린 단계로 장착된다.
- [x] 꽝·쉴드·궁극기 결과도 같은 연출로 깨지고 "확인"만 있다.
- [x] 다른 Scene 동작과 다른 e2e는 그대로 통과한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- `node app/e2e/run-all.mjs shop hof` → 통과, 그다음 전체 `node app/e2e/run-all.mjs`(무작위 의존 체크는 단독 재실행으로 확인).
- 결과 이미지:
  - `app/e2e/out/summon-1..7.png`에서 창 부분(world x 140~580, y 134~634)을 잘라 7칸 한 줄로 붙인 `design-assets/summon-t05.png`. 칸 아래에 단계 이름(등장 / 흔들림 / 가속·균열 / 균열 확대 / 파편 분리 / 빛·파티클 / 결과)을 적는다.
  - 결과 창 전체 화면 `summon-7.png`를 `design-assets/summon-result-t05.png`로 복사한다.
  - 둘 다 `open`.

## Commit Message
```text
feat(shop): the summon egg shakes, cracks and breaks into shards

Plan: 2026-12-18-dragon-shop
Phase: P01-dragon-shop
Task: T05-summon-egg

- The prize is saved first; the summon window shows the egg appearing,
  shaking, shaking faster, cracking in three steps and breaking along the
  cracks into 20 shards cut from the egg art
- Flash, light rays and particles, then the dragon / item / miss pops out
- Every shop input is locked until the reveal is confirmed; a dragon can be
  equipped from the reveal at its highest open stage
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending

## 실행 중 바뀐 점
- e2e 7a 뒤 jade가 이미 3마리라 T04의 9단계 체크를 'Ⅲ단계는 8마리 필요'로 바꿨다. 마지막 hof.shopBuys 기대값은 6이다.
- 결과 창 버튼은 done 직후 같은 프레임에 누르면 클릭이 잡히지 않는다. 그래서 e2e는 150ms 기다린 뒤 누른다(사람 손으로는 생기지 않는 간격이다).
- 막이 사각형(fxBlocker)의 input은 창을 열고 닫을 때 함께 켜고 끈다. 숨은 상태로도 클릭을 먹기 때문이다.
