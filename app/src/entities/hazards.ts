import Phaser from 'phaser';
import { distancePointToSegment, Segment } from '../logic/geometry';

interface Telegraph {
  seg: Segment;
  untilMs: number;
  color: number;
  /** owner check: the line disappears as soon as its owner dies or its sprite is reused */
  alive?: () => boolean;
}

interface Beam {
  seg: Segment;
  halfWidth: number;
  fromMs: number;
  untilMs: number;
  color: number;
  hit: boolean;
}

const HAZARD_DEPTH = 5; // below the player (10) and the HUD (100)

/**
 * Telegraph lines and laser beams drawn with one Graphics object.
 * All times are game time (run.elapsedMs), so everything freezes while paused.
 */
export class HazardLayer {
  private readonly g: Phaser.GameObjects.Graphics;
  private telegraphs: Telegraph[] = [];
  private beams: Beam[] = [];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(HAZARD_DEPTH);
  }

  addTelegraph(seg: Segment, untilMs: number, alive?: () => boolean, color = 0xff1744): void {
    this.telegraphs.push({ seg, untilMs, color, alive });
  }

  addBeam(seg: Segment, halfWidth: number, fromMs: number, untilMs: number, color = 0xff5252): void {
    this.beams.push({ seg, halfWidth, fromMs, untilMs, color, hit: false });
  }

  update(nowMs: number, player: { x: number; y: number }, playerRadius: number, onPlayerHit: () => void): void {
    this.telegraphs = this.telegraphs.filter((t) => nowMs < t.untilMs && (t.alive?.() ?? true));
    this.beams = this.beams.filter((b) => nowMs < b.untilMs);

    for (const b of this.beams) {
      if (b.hit || nowMs < b.fromMs) continue;
      if (distancePointToSegment(player.x, player.y, b.seg) <= b.halfWidth + playerRadius) {
        b.hit = true; // at most one hit per beam; invincibility/shield are handled by the callback
        onPlayerHit();
      }
    }

    this.g.clear();
    const blink = Math.floor(nowMs / 80) % 2 === 1;
    for (const t of this.telegraphs) {
      this.g.lineStyle(2, t.color, blink ? 0.35 : 0.8);
      this.g.lineBetween(t.seg.x1, t.seg.y1, t.seg.x2, t.seg.y2);
    }
    for (const b of this.beams) {
      if (nowMs < b.fromMs) continue;
      this.g.lineStyle(b.halfWidth * 2, b.color, 0.85);
      this.g.lineBetween(b.seg.x1, b.seg.y1, b.seg.x2, b.seg.y2);
      this.g.lineStyle(Math.max(2, b.halfWidth), 0xffffff, 0.9);
      this.g.lineBetween(b.seg.x1, b.seg.y1, b.seg.x2, b.seg.y2);
    }
  }
}
