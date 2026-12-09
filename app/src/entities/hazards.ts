import Phaser from 'phaser';
import { isInsideCircle, Segment } from '../logic/geometry';
import { MINE } from '../logic/mines';
import { DRONE_WAVE, waveRadius } from '../logic/droneWave';

interface Telegraph {
  seg: Segment;
  untilMs: number;
  color: number;
  /** owner check: the line disappears as soon as its owner dies or its sprite is reused */
  alive?: () => boolean;
  /** moving line (fortress eye laser): recomputed every frame */
  follow?: (nowMs: number) => Segment;
}

interface Beam {
  seg: Segment;
  halfWidth: number;
  fromMs: number;
  untilMs: number;
  color: number;
  hit: boolean;
  /** cancels the beam if its owner dies before it fires (a moving beam stops even while firing) */
  alive?: () => boolean;
  /** moving beam (fortress eye laser): recomputed every frame */
  follow?: (nowMs: number) => Segment;
}

interface Mine {
  x: number;
  y: number;
  radius: number;
  explodeAtMs: number;
}

interface Flash {
  x: number;
  y: number;
  radius: number;
  untilMs: number;
}

/** fortress drone arc (wifi wave) */
interface Wave {
  x: number;
  y: number;
  angle: number;
  /** game time the arc leaves the drone; before that it is charging/queued and follows the owner */
  startMs: number;
  /** only the first arc of a volley draws the charge glow from this time (null = no glow) */
  glowFromMs: number | null;
  hit: boolean;
  /** owner check: a queued arc is cancelled if the drone dies first; a launched arc keeps going */
  alive?: () => boolean;
  /** owner position while queued */
  follow?: () => { x: number; y: number };
}

const HAZARD_DEPTH = 5; // below the player (10) and the HUD (100)

/**
 * Telegraph lines, laser beams, mine zones and drone arcs drawn with one Graphics object.
 * All times are game time (run.elapsedMs), so everything freezes while paused.
 */
export class HazardLayer {
  private readonly g: Phaser.GameObjects.Graphics;
  private telegraphs: Telegraph[] = [];
  private beams: Beam[] = [];
  private mines: Mine[] = [];
  private flashes: Flash[] = [];
  private waves: Wave[] = [];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(HAZARD_DEPTH);
  }

  addTelegraph(seg: Segment, untilMs: number, alive?: () => boolean, color = 0xff1744, follow?: (nowMs: number) => Segment): void {
    this.telegraphs.push({ seg, untilMs, color, alive, follow });
  }

  addBeam(seg: Segment, halfWidth: number, fromMs: number, untilMs: number, color = 0xff5252, alive?: () => boolean, follow?: (nowMs: number) => Segment): void {
    this.beams.push({ seg, halfWidth, fromMs, untilMs, color, hit: false, alive, follow });
  }

  addMine(x: number, y: number, radius: number, explodeAtMs: number): void {
    this.mines.push({ x, y, radius, explodeAtMs });
  }

  addWave(startMs: number, angle: number, alive?: () => boolean, follow?: () => { x: number; y: number }, glowFromMs: number | null = null): void {
    const p = follow?.() ?? { x: 0, y: 0 };
    this.waves.push({ x: p.x, y: p.y, angle, startMs, glowFromMs, hit: false, alive, follow });
  }

  update(
    nowMs: number,
    player: { x: number; y: number },
    beamHitsPlayer: (seg: Segment, halfWidth: number) => boolean,
    onPlayerHit: () => void,
    waveHitsPlayer?: (cx: number, cy: number, angle: number, radius: number) => boolean,
  ): void {
    this.telegraphs = this.telegraphs.filter((t) => nowMs < t.untilMs && (t.alive?.() ?? true));
    // a scheduled beam whose owner died is cancelled; a beam already firing finishes
    this.beams = this.beams.filter((b) => nowMs < b.untilMs && !((nowMs < b.fromMs || b.follow) && b.alive && !b.alive()));
    for (const t of this.telegraphs) if (t.follow) t.seg = t.follow(nowMs);
    for (const b of this.beams) if (b.follow && nowMs >= b.fromMs) b.seg = b.follow(nowMs);

    for (const b of this.beams) {
      if (b.hit || nowMs < b.fromMs) continue;
      if (beamHitsPlayer(b.seg, b.halfWidth)) {
        b.hit = true; // at most one hit per beam; invincibility/shield are handled by the callback
        onPlayerHit();
      }
    }

    // mines explode once; the player is hit only if its center is inside the zone at that moment
    const remaining: Mine[] = [];
    for (const m of this.mines) {
      if (nowMs < m.explodeAtMs) {
        remaining.push(m);
        continue;
      }
      if (isInsideCircle(player.x, player.y, m.x, m.y, m.radius)) onPlayerHit();
      this.flashes.push({ x: m.x, y: m.y, radius: m.radius, untilMs: nowMs + MINE.flashMs });
    }
    this.mines = remaining;
    this.flashes = this.flashes.filter((f) => nowMs < f.untilMs);

    this.waves = this.waves.filter((w) => (nowMs >= w.startMs || (w.alive?.() ?? true)) && waveRadius(w.startMs, nowMs) <= DRONE_WAVE.maxRadius);
    for (const w of this.waves) {
      if (nowMs < w.startMs) {
        if (w.follow) {
          const p = w.follow();
          w.x = p.x;
          w.y = p.y;
        }
        continue;
      }
      if (!w.hit && waveHitsPlayer?.(w.x, w.y, w.angle, waveRadius(w.startMs, nowMs))) {
        w.hit = true; // one hit per arc
        onPlayerHit();
      }
    }

    this.g.clear();
    const mineBlink = Math.floor(nowMs / 100) % 2 === 1;
    for (const m of this.mines) {
      const progress = 1 - Math.max(0, m.explodeAtMs - nowMs) / MINE.warnMs; // 0 → 1 as it arms
      this.g.fillStyle(0xff1744, mineBlink ? 0.15 : 0.32);
      this.g.fillCircle(m.x, m.y, m.radius);
      this.g.fillStyle(0xff1744, 0.45);
      this.g.fillCircle(m.x, m.y, m.radius * progress);
      this.g.lineStyle(2, 0xff1744, 0.9);
      this.g.strokeCircle(m.x, m.y, m.radius);
      this.g.lineBetween(m.x - 10, m.y, m.x + 10, m.y);
      this.g.lineBetween(m.x, m.y - 10, m.x, m.y + 10);
    }
    for (const f of this.flashes) {
      this.g.fillStyle(0xffab40, (f.untilMs - nowMs) / MINE.flashMs);
      this.g.fillCircle(f.x, f.y, f.radius);
    }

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
    for (const w of this.waves) {
      if (nowMs < w.startMs) {
        if (w.glowFromMs === null || nowMs < w.glowFromMs) continue;
        const p = (nowMs - w.glowFromMs) / Math.max(1, w.startMs - w.glowFromMs); // 0 → 1
        this.g.fillStyle(DRONE_WAVE.color, 0.25 + 0.5 * p);
        this.g.fillCircle(w.x, w.y, 6 + 8 * p);
        continue;
      }
      const r = waveRadius(w.startMs, nowMs);
      const a0 = w.angle - DRONE_WAVE.halfSpreadRad;
      const a1 = w.angle + DRONE_WAVE.halfSpreadRad;
      this.g.lineStyle(DRONE_WAVE.halfThickness * 2, DRONE_WAVE.color, 0.85);
      this.g.beginPath();
      this.g.arc(w.x, w.y, r, a0, a1);
      this.g.strokePath();
      this.g.lineStyle(2, 0xffffff, 0.9);
      this.g.beginPath();
      this.g.arc(w.x, w.y, r, a0, a1);
      this.g.strokePath();
    }
  }
}
