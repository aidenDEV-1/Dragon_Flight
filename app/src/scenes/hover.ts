import Phaser from 'phaser';
import { RENDER_SCALE } from '../logic/artScale';

/** menu hover: the button grows and brightens, gold arrows point at it from both sides */
export const HOVER = {
  scale: 1.06,
  shine: 0.25, // alpha of the ADD copy of the button art (about 1.25x brightness)
  fadeMs: 120,
  arrow: { gap: 12, w: 11, h: 18, color: 0xffd54f, outline: 0x1a0608, bobPx: 4, bobMs: 380 },
  feather: 8, // world px: the lifted art piece fades out over this band around its reach
  artDepth: -0.5, // above the screen art (-1), under the texts (0)
  arrowDepth: 5, // under the title guide (10)
} as const;

export type HoverBox = { x: number; y: number; w: number; h: number };
type Movable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

export type HoverOptions = {
  /** texture key of the screen art the button is painted in: its piece is lifted, scaled and brightened */
  art?: string;
  /** objects that grow with the button (texts, drawn boxes): scaled and pushed out from the box centre */
  grow?: Movable[];
  /** asked on pointerover; false keeps the hover off */
  enabled?: () => boolean;
  /** half extents of the painted plate with its ornaments (gems stick out of the click box); default half the box */
  reach?: { x: number; y: number };
  /** no art to lift (drawn boxes): a white additive box over `b` brightens it instead */
  shineBox?: boolean;
  /** space between the plate edge and each arrow (default HOVER.arrow.gap; negative puts the arrows over the frame) */
  arrowGap?: number;
};

export type Hover = {
  /** 0 = off, 1 = fully on (e2e reads it) */
  readonly amount: number;
  /** turn off at once (no fade) */
  off(): void;
  arrows: [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics];
  art?: Phaser.GameObjects.Image;
};

/** `zone` must already be interactive. Everything made here is cleaned up with the scene. */
export function addHover(scene: Phaser.Scene, zone: Phaser.GameObjects.GameObject, b: HoverBox, opts: HoverOptions = {}): Hover {
  const R = RENDER_SCALE;
  const A = HOVER.arrow;

  // the button's piece of the screen art (the screen image is drawn at 1/R from the origin: world x R = texture px)
  let art: Phaser.GameObjects.Image | undefined;
  let shine: Phaser.GameObjects.Image | undefined;
  const reach = opts.reach ?? { x: b.w / 2, y: b.h / 2 };
  if (opts.art) {
    const key = liftPiece(scene, opts.art, b.x, b.y, reach);
    art = scene.add.image(b.x, b.y, key).setScale(1 / R).setDepth(HOVER.artDepth).setVisible(false);
    shine = scene.add.image(b.x, b.y, key).setScale(1 / R).setDepth(HOVER.artDepth)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
  }

  // arrows: each drawn around its own (0, 0) so it can move along x
  const arrow = (dir: 1 | -1) => { // 1 = points right (the left arrow)
    const g = scene.add.graphics().setDepth(HOVER.arrowDepth).setAlpha(0).setVisible(false);
    const pts = [
      new Phaser.Math.Vector2((-dir * A.w) / 2, -A.h / 2),
      new Phaser.Math.Vector2((dir * A.w) / 2, 0),
      new Phaser.Math.Vector2((-dir * A.w) / 2, A.h / 2),
    ];
    g.fillStyle(A.color, 1).fillPoints(pts, true);
    g.lineStyle(2, A.outline, 1).strokePoints(pts, true);
    return g;
  };
  const half = reach.x * HOVER.scale + (opts.arrowGap ?? A.gap) + A.w / 2;
  const box = opts.shineBox
    ? scene.add.rectangle(b.x, b.y, b.w, b.h, 0xffffff, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(HOVER.arrowDepth - 1).setAlpha(0).setVisible(false)
    : undefined;
  const left = arrow(1).setPosition(b.x - half, b.y);
  const right = arrow(-1).setPosition(b.x + half, b.y);
  scene.tweens.addCounter({
    from: 0, to: A.bobPx, duration: A.bobMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    onUpdate: (tw) => {
      const d = tw.getValue() ?? 0;
      left.x = b.x - half + d;
      right.x = b.x + half - d;
    },
  });

  const grow = (opts.grow ?? []).map((o) => ({ o, x: o.x, y: o.y, sx: o.scaleX, sy: o.scaleY }));
  let amount = 0;
  const apply = (p: number) => {
    amount = p;
    const k = 1 + (HOVER.scale - 1) * p;
    const on = p > 0;
    art?.setVisible(on).setScale(k / R);
    shine?.setVisible(on).setScale(k / R).setAlpha(HOVER.shine * p);
    box?.setVisible(on).setScale(k).setAlpha(0.18 * p);
    for (const g of [left, right]) g.setVisible(on).setAlpha(p);
    for (const s of grow) s.o.setPosition(b.x + (s.x - b.x) * k, b.y + (s.y - b.y) * k).setScale(s.sx * k, s.sy * k);
  };

  // fades from the current amount (not killTweensOf: grown objects may carry tweens of their own)
  let fade: Phaser.Tweens.Tween | undefined;
  const to = (target: number) => {
    fade?.stop();
    fade = scene.tweens.addCounter({ from: amount, to: target, duration: HOVER.fadeMs, onUpdate: (tw) => apply(tw.getValue() ?? target) });
  };
  zone.on('pointerover', () => {
    if (opts.enabled?.() ?? true) to(1);
  });
  zone.on('pointerout', () => to(0));

  return {
    get amount() {
      return amount;
    },
    off: () => {
      fade?.stop();
      apply(0);
    },
    arrows: [left, right],
    art,
  };
}

/**
 * Copies the plate (reach + feather around x, y) out of the screen art into its own canvas texture with
 * feathered edges, so the scaled copy blends into the sky instead of showing a hard rectangle.
 * Not a frame of the screen texture: Texture.add would make the first added frame that texture's default.
 */
function liftPiece(scene: Phaser.Scene, artKey: string, x: number, y: number, reach: { x: number; y: number }): string {
  const R = RENDER_SCALE;
  const F = HOVER.feather;
  const key = `${artKey}-hover-${x}-${y}-${reach.x}-${reach.y}`;
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(artKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = Math.round((reach.x + F) * 2 * R);
  const h = Math.round((reach.y + F) * 2 * R);
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  const ctx = tex.context;
  ctx.drawImage(src, Math.round((x - reach.x - F) * R), Math.round((y - reach.y - F) * R), w, h, 0, 0, w, h);
  // mask: the reach box, blurred by its shadow (drawn off-canvas so only the soft shadow lands on it)
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const m = mask.getContext('2d')!;
  const off = w + h + 100;
  m.shadowColor = '#000';
  m.shadowBlur = F * R;
  m.shadowOffsetX = off;
  m.fillRect(F * R - off, F * R, w - 2 * F * R, h - 2 * F * R);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  tex.refresh();
  return key;
}
