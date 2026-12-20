import Phaser from 'phaser';
import { TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { capsuleDrop, capsulePieces, capsulePulse, WAXBALL } from '../logic/waxball';
import type { Sprite } from './world';

export type WaxShotKind = 'shard' | 'capsule' | 'wave' | 'ball';

export interface WaxShotData {
  kind: WaxShotKind;
  /** rad/s */
  spin: number;
  /** capsule: drop from -> to, starting at startMs; splits into `pieces` after the hold */
  capsule?: { fromX: number; fromY: number; toX: number; toY: number; startMs: number; pieces: number };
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

/** The waxball's shots: shards, capsules (T04), waves, balls (T05), and attack steps booked on game time. */
export class WaxShots {
  readonly group: Phaser.Physics.Arcade.Group;
  private pending: Pending[] = [];

  constructor(scene: Phaser.Scene) {
    this.group = scene.physics.add.group({ maxSize: WAX_POOL });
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

  /** everything goes: shots and booked steps */
  clear(): void {
    this.pending = [];
    for (const s of this.group.getChildren() as Sprite[]) if (s.active) s.disableBody(true, true);
  }
}
