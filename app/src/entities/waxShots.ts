import Phaser from 'phaser';
import { GAME_HEIGHT } from '../config/constants';
import { TextureKeys, WAX_FRAME_KEYS } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { ballStep, capsuleDrop, capsulePieces, capsulePulse, WAXBALL, type WaxBall } from '../logic/waxball';
import type { Sprite } from './world';

export type WaxShotKind = 'shard' | 'capsule' | 'wave' | 'ball';

export interface WaxShotData {
  kind: WaxShotKind;
  /** rad/s */
  spin: number;
  /** capsule: drop from -> to, starting at startMs; splits into `pieces` after the hold */
  capsule?: { fromX: number; fromY: number; toX: number; toY: number; startMs: number; pieces: number };
  ball?: WaxBall;
}

interface Pending {
  atMs: number;
  run: () => void;
  /** skipped when it turns false (the boss died) */
  alive?: () => boolean;
}

const WAX_DEPTH = 8; // under the boss (9) and the player (10)
const WAX_POOL = 160;
const SPRITE_SCALE = 1 / RENDER_SCALE; // textures are 2x
const SHARD_R = WAXBALL.fan.radius / SPRITE_SCALE; // texture px
const CAPSULE_R = WAXBALL.capsule.radius / SPRITE_SCALE;
const WAVE_TEX = { w: 600, h: 132 }; // wax-wave.png
const BALL_TEX_HALF = WAXBALL.textureSize / 2; // waxball-1 / boss-w are 424x424

/** The waxball's shots: shards, capsules (T04), waves, balls (T05), and attack steps booked on game time. */
export class WaxShots {
  readonly group: Phaser.Physics.Arcade.Group;
  private pending: Pending[] = [];
  private warns: { segs: [number, number][]; fromY: number; fromMs: number; untilMs: number; alive?: () => boolean }[] = [];
  private readonly warnG: Phaser.GameObjects.Graphics;
  private readonly ballKey: string;

  constructor(scene: Phaser.Scene) {
    this.group = scene.physics.add.group({ maxSize: WAX_POOL });
    this.warnG = scene.add.graphics().setDepth(WAX_DEPTH - 1);
    this.ballKey = scene.textures.exists(WAX_FRAME_KEYS[0]) ? WAX_FRAME_KEYS[0] : TextureKeys.BossW;
  }

  /** runs `run` once game time reaches atMs, unless alive() is false by then */
  at(atMs: number, run: () => void, alive?: () => boolean): void {
    this.pending.push({ atMs, run, alive });
  }

  /** a pooled sprite, reset (pooled sprites keep the last shot's tint / scale / data) */
  protected take(x: number, y: number, key: string, data: WaxShotData): Sprite | null {
    const s = this.group.get(x, y, key) as Sprite | null;
    if (!s) return null;
    s.enableBody(true, x, y, true, true);
    s.setTexture(key).setDepth(WAX_DEPTH).setRotation(0).setAlpha(1).clearTint().setScale(SPRITE_SCALE).setVelocity(0, 0);
    s.setData('wax', data);
    return s;
  }

  fireShard(x: number, y: number, vx: number, vy: number): Sprite | null {
    const s = this.take(x, y, TextureKeys.WaxShard, { kind: 'shard', spin: WAXBALL.fan.spinRadPerS * (vx < 0 ? -1 : 1) });
    if (!s) return null;
    s.setCircle(SHARD_R, s.width / 2 - SHARD_R, s.height / 2 - SHARD_R);
    s.setVelocity(vx, vy);
    return s;
  }

  dropCapsule(fromX: number, fromY: number, toX: number, toY: number, nowMs: number, pieces: number): Sprite | null {
    const s = this.take(fromX, fromY, TextureKeys.WaxCapsule, { kind: 'capsule', spin: 0, capsule: { fromX, fromY, toX, toY, startMs: nowMs, pieces } });
    if (!s) return null;
    s.setCircle(CAPSULE_R, s.width / 2 - CAPSULE_R, s.height / 2 - CAPSULE_R);
    return s;
  }

  /** pink danger boxes from fromY down, shown from fromMs until untilMs (the wave comes at untilMs) */
  warnPress(segs: [number, number][], fromY: number, fromMs: number, untilMs: number, alive?: () => boolean): void {
    this.warns.push({ segs, fromY, fromMs, untilMs, alive });
  }

  /** e2e: danger boxes on screen now */
  warnCount(nowMs: number): number {
    return this.warns.filter((w) => nowMs >= w.fromMs && nowMs < w.untilMs).length;
  }

  /** one wax wave: a piece per segment, coming down; it does not stop at the player */
  sendWave(segs: [number, number][], y: number, speed: number): void {
    const P = WAXBALL.press;
    for (const [l, r] of segs) {
      const s = this.take((l + r) / 2, y, TextureKeys.WaxWave, { kind: 'wave', spin: 0 });
      if (!s) continue;
      s.setDisplaySize(r - l, P.height);
      s.body!.setSize(WAVE_TEX.w, WAVE_TEX.h * 0.6, true); // texture px: the middle 60% of its height
      s.setVelocity(0, speed);
    }
  }

  /** the bouncing waxball: starts small, grows in flight and at each wall */
  launchBall(x: number, y: number, vx: number, vy: number, r: number): Sprite | null {
    const s = this.take(x, y, this.ballKey, { kind: 'ball', spin: WAXBALL.ball.spinRadPerS * (vx < 0 ? -1 : 1), ball: { x, y, vx, vy, r } });
    if (!s) return null;
    s.setScale(r / BALL_TEX_HALF);
    s.setCircle(BALL_TEX_HALF, 0, 0);
    return s;
  }

  /** active shots (of one kind) */
  count(kind?: WaxShotKind): number {
    return (this.group.getChildren() as Sprite[]).filter((s) => s.active && (!kind || (s.getData('wax') as WaxShotData).kind === kind)).length;
  }

  update(nowMs: number, dtMs: number): void {
    const due = this.pending.filter((p) => nowMs >= p.atMs);
    if (due.length) {
      this.pending = this.pending.filter((p) => nowMs < p.atMs);
      for (const p of due) if (p.alive?.() ?? true) p.run();
    }
    const dt = dtMs / 1000;
    for (const s of this.group.getChildren() as Sprite[]) {
      if (!s.active) continue;
      const d = s.getData('wax') as WaxShotData;
      if (d.kind === 'shard') s.rotation += d.spin * dt;
      else if (d.kind === 'capsule') this.updateCapsule(s, d, nowMs);
      else if (d.kind === 'ball') this.updateBall(s, d, dtMs);
    }
    this.warns = this.warns.filter((w) => nowMs < w.untilMs && (w.alive?.() ?? true));
    this.warnG.clear();
    for (const w of this.warns) {
      if (nowMs < w.fromMs) continue;
      this.warnG.fillStyle(WAXBALL.press.warnColor, WAXBALL.press.warnAlpha);
      for (const [l, r] of w.segs) this.warnG.fillRect(l, w.fromY, r - l, GAME_HEIGHT - w.fromY);
    }
  }

  private updateCapsule(s: Sprite, d: WaxShotData, nowMs: number): void {
    const c = d.capsule!;
    const C = WAXBALL.capsule;
    const since = nowMs - c.startMs;
    if (since < C.dropMs) {
      const p = capsuleDrop(c.fromX, c.fromY, c.toX, c.toY, since);
      s.setPosition(p.x, p.y);
      return;
    }
    s.setPosition(c.toX, c.toY);
    const hold = since - C.dropMs;
    const pulse = capsulePulse(hold);
    s.setScale(SPRITE_SCALE * (1 + 0.1 * pulse), SPRITE_SCALE * (1 - 0.08 * pulse));
    if (pulse > 0.6) s.setTintFill(0xfff1b8);
    else s.clearTint();
    if (hold < C.holdMs) return;
    s.disableBody(true, true);
    for (const v of capsulePieces(c.pieces)) this.fireShard(c.toX, c.toY, v.vx, v.vy);
  }

  private updateBall(s: Sprite, d: WaxShotData, dtMs: number): void {
    const { ball } = ballStep(d.ball!, dtMs);
    d.ball = ball;
    s.setPosition(ball.x, ball.y).setScale(ball.r / BALL_TEX_HALF);
    s.rotation += d.spin * (dtMs / 1000);
    if (ball.y - ball.r > GAME_HEIGHT) s.disableBody(true, true);
  }

  /** everything goes: shots, booked steps and danger boxes */
  clear(): void {
    this.pending = [];
    this.warns = [];
    this.warnG.clear();
    for (const s of this.group.getChildren() as Sprite[]) if (s.active) s.disableBody(true, true);
  }
}
