import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

/** reference palette (reference/sky_adventure_shop_source/shop.template.html :root and classes) */
export const SHOP_ART = {
  gold: 0xf6c66c, goldHi: 0xfff2bd, goldMid: 0xa77537, goldDark: 0x53341e, outline: 0x2a170c,
  gemRed: 0xe0384f, gemDark: 0x6b071e, gemHi: 0xffc2c9,
  crimsonTop: 0x691b34, crimsonBottom: 0x2a1022,
  panelTop: 0x152141, panelBottom: 0x090e22,
  plateTop: 0x193354, plateBottom: 0x0b142a,
  cardTop: 0x34405c, cardBottom: 0x10182e, cardBorder: 0x8b7049,
  lockedTop: 0x343d51, lockedBottom: 0x0d1427, lockedBorder: 0x746249,
  selectedTop: 0x655436, selectedBottom: 0x141d33, selectedBorder: 0xffda80,
  hoverBorder: 0xe6bf7d,
  tabOnTop: 0x80253c, tabOnBottom: 0x46152b, tabOnBorder: 0xf8d18c,
  tabOffTop: 0x303c56, tabOffBottom: 0x161e34, tabOffBorder: 0x947042,
  buttonTop: 0xffe27a, buttonBottom: 0xd48a29, buttonHoverTop: 0xfff1a9, buttonEdge: 0xffebac, buttonInner: 0xbb791d, buttonShadow: 0x6e3d19,
  greyTop: 0x6b7080, greyBottom: 0x3a3e4a, greyEdge: 0x9aa0ad,
  itemTop: 0x27405a, itemBottom: 0x11182d, itemBorder: 0xce9f59,
  divider: 0xb1854d,
} as const;

/** top-to-bottom gradient in a rounded box (WebGL Graphics only shades rects: the rounded ends are solid) */
export function gradientBox(g: G, cx: number, cy: number, w: number, h: number, top: number, bottom: number, alpha = 1, r = 8): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.fillStyle(top, alpha).fillRoundedRect(x, y, w, Math.min(h, r * 2 + 1), { tl: r, tr: r, bl: 0, br: 0 });
  g.fillStyle(bottom, alpha).fillRoundedRect(x, y + h - Math.min(h, r * 2 + 1), w, Math.min(h, r * 2 + 1), { tl: 0, tr: 0, bl: r, br: r });
  g.fillGradientStyle(top, top, bottom, bottom, alpha).fillRect(x, y + r, w, h - 2 * r);
}

/** reference .goldframe: dark outline, gold line, dark-gold inner line, bronze hairline */
export function goldFrame(g: G, cx: number, cy: number, w: number, h: number, r = 8, gold: number = SHOP_ART.gold, width = 2): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.lineStyle(width + 3, SHOP_ART.outline, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(width, gold, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(2, SHOP_ART.goldDark, 1).strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, Math.max(r - 3, 2));
  g.lineStyle(1, SHOP_ART.goldMid, 1).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(r - 5, 2));
}

/** red gem in a gold diamond (reference .goldframe:before) */
export function gem(g: G, x: number, y: number, size: number): void {
  const d = (s: number) => [new Phaser.Math.Vector2(x, y - s), new Phaser.Math.Vector2(x + s, y), new Phaser.Math.Vector2(x, y + s), new Phaser.Math.Vector2(x - s, y)];
  g.fillStyle(SHOP_ART.outline, 1).fillPoints(d(size + 4), true);
  g.fillStyle(SHOP_ART.gold, 1).fillPoints(d(size + 2), true);
  g.fillStyle(SHOP_ART.gemDark, 1).fillPoints(d(size), true);
  g.fillStyle(SHOP_ART.gemRed, 1).fillTriangle(x - size, y, x, y - size, x + size, y);
  g.fillStyle(SHOP_ART.gemHi, 0.9).fillTriangle(x - size * 0.45, y - size * 0.1, x, y - size * 0.6, x + size * 0.1, y - size * 0.2);
}

/** reference .primary: gold gradient, light edge, bronze inner line, shadow under; grey when off */
export function goldButton(g: G, cx: number, cy: number, w: number, h: number, on: boolean, hover = false): void {
  const top = on ? (hover ? SHOP_ART.buttonHoverTop : SHOP_ART.buttonTop) : SHOP_ART.greyTop;
  const bottom = on ? SHOP_ART.buttonBottom : SHOP_ART.greyBottom;
  g.fillStyle(SHOP_ART.buttonShadow, on ? 1 : 0.6).fillRoundedRect(cx - w / 2, cy - h / 2 + 3, w, h, 7);
  gradientBox(g, cx, cy, w, h, top, bottom, 1, 7);
  g.lineStyle(2, on ? SHOP_ART.buttonEdge : SHOP_ART.greyEdge, 1).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 7);
  g.lineStyle(2, on ? SHOP_ART.buttonInner : SHOP_ART.greyBottom, 1).strokeRoundedRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 5);
}

export function coinIcon(g: G, x: number, y: number, r: number): void {
  g.fillStyle(0x7a4510, 1).fillCircle(x, y + 1, r);
  g.fillStyle(0xc77c20, 1).fillCircle(x, y, r);
  g.fillStyle(0xffc84d, 1).fillCircle(x, y, r * 0.78);
  g.fillStyle(0xfff4a1, 1).fillCircle(x - r * 0.28, y - r * 0.3, r * 0.3);
  g.lineStyle(1, 0xfff0ab, 1).strokeCircle(x, y, r);
}

/** padlock over a locked card (reference .lock) */
export function lockIcon(g: G, x: number, y: number): void {
  g.lineStyle(5, 0x1b2030, 1).beginPath().arc(x, y - 6, 6, Math.PI, 0).strokePath();
  g.lineStyle(3, 0xc5cddd, 1).beginPath().arc(x, y - 6, 6, Math.PI, 0).strokePath();
  g.fillStyle(0x1b2030, 1).fillRoundedRect(x - 12, y - 6, 24, 19, 4);
  gradientBox(g, x, y + 3.5, 22, 17, 0xd5dbe7, 0x818d9f, 1, 3);
  g.fillStyle(0x3b465d, 1).fillCircle(x, y + 1, 2.5).fillRect(x - 1, y + 1, 2, 6);
}

/** gold check in a dark circle (reference .check-mark) */
export function checkBadge(g: G, x: number, y: number): void {
  g.fillStyle(0x3d2818, 1).fillCircle(x, y, 9);
  g.lineStyle(1, 0xcd9b48, 1).strokeCircle(x, y, 9);
  g.lineStyle(2, 0xffe49a, 1).beginPath().moveTo(x - 4, y).lineTo(x - 1, y + 3).lineTo(x + 4, y - 3).strokePath();
}
