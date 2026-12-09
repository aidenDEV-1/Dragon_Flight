// Builds enemy UFO textures from the prepared sprites (DOM canvas, no Phaser). Design space 100x100.
import { UFO_DESIGN } from '../logic/ufoArt';

type Ctx = CanvasRenderingContext2D;

/** face window in design space (UFO_FACE[kind]) */
export interface FaceWindow {
  cx: number;
  cy: number;
  r: number;
}

/** Paints a replacement face (design space, already clipped to the window). Photo faces use this. */
export type FaceDrawer = (ctx: Ctx, win: FaceWindow) => void;

function circle(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
}

/** Glass reflections over a replaced face (the sprite's own glass is covered by it); scaled to the window. */
function glassOver(ctx: Ctx, w: FaceWindow): void {
  const k = w.r / 26;
  ctx.save();
  circle(ctx, w.cx, w.cy, w.r);
  ctx.clip();
  const g = ctx.createLinearGradient(0, w.cy - w.r, 0, w.cy + w.r);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,30,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(w.cx - w.r, w.cy - w.r, w.r * 2, w.r * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3 * k;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(w.cx, w.cy, 21.5 * k, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  circle(ctx, w.cx + 16 * k, w.cy - 12 * k, 2 * k);
  ctx.fill();
}

/**
 * One enemy UFO texture in a px x px canvas:
 * 1. base sprite
 * 2. optional shield sprite on top at `shieldOpacity` (defender stages; same face window as the base)
 * 3. optional replacement face clipped to the window, then glass reflections
 */
export function composeUfo(
  ctx: Ctx,
  px: number,
  win: FaceWindow,
  base: CanvasImageSource,
  shield?: CanvasImageSource,
  shieldOpacity = 0,
  face?: FaceDrawer,
): void {
  ctx.drawImage(base, 0, 0, px, px);
  if (shield && shieldOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, shieldOpacity);
    ctx.drawImage(shield, 0, 0, px, px);
    ctx.restore();
  }
  if (!face) return;
  ctx.save();
  ctx.scale(px / UFO_DESIGN, px / UFO_DESIGN);
  ctx.save();
  circle(ctx, win.cx, win.cy, win.r);
  ctx.clip();
  face(ctx, win);
  ctx.restore();
  glassOver(ctx, win);
  ctx.restore();
}
