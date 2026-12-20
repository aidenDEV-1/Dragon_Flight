import Phaser from 'phaser';
import type { DifficultyParams } from '../logic/difficulty';
import type { DefenderShield, ShipKind } from '../logic/enemyStats';
import type { Segment } from '../logic/geometry';
import type { EdgeSide, SniperMode, SniperPhase } from '../logic/sniper';
import type { HazardLayer } from './hazards';
import type { WaxShots } from './waxShots';

export type Sprite = Phaser.Physics.Arcade.Sprite;

export interface EnemyBulletSpec {
  x: number;
  y: number;
  angleRad: number;
  speed: number;
  size: 'small' | 'large' | 'meteor';
}

/**
 * What entity code may use from GameScene. GameScene builds this as an object literal
 * (Phaser.Scene already owns a `scene` property, so the scene class cannot implement it directly).
 */
export interface World {
  readonly scene: Phaser.Scene;
  readonly player: Sprite;
  readonly enemies: Phaser.Physics.Arcade.Group;
  /** run.elapsedMs: game time, stops while paused */
  now(): number;
  /** this frame's difficulty params */
  difficulty(): DifficultyParams;
  fireEnemyBullet(spec: EnemyBulletSpec): Sprite | null;
  readonly hazards: HazardLayer;
  /** the waxball's shots and booked attack steps */
  readonly wax: WaxShots;
  /** bosses killed this run (stage-dependent enemy behaviour) */
  bossesDefeated(): number;
  /** a boss is on screen (this.boss !== null) */
  bossAlive(): boolean;
  /** ms since the last boss kill (Infinity before the first kill) */
  sinceBossKillMs(): number;
}

export interface DroneState {
  slot: number;
  /** the fortress sprite; inactive after the boss is destroyed */
  anchor: { readonly x: number; readonly y: number; readonly active: boolean };
}

export interface SniperState {
  mode: SniperMode;
  side: EdgeSide;
  spawnedAtMs: number;
  /** entry destination */
  target: { x: number; y: number };
  lastPhase: SniperPhase;
  firedShots: number;
  aimAngle: number | null;
  aimSeg: Segment | null;
}

export interface EnemyState {
  kind: ShipKind;
  /** unique per spawn: pooled sprites are reused, so owner checks compare this */
  spawnId: number;
  hp: number;
  /** Infinity = never fires */
  nextFireAtMs: number;
  /** radians (charger) */
  heading: number;
  /** px/s, current charger speed */
  speed: number;
  shield: DefenderShield | null;
  sniper: SniperState | null;
  drone: DroneState | null;
  /** photo face index (0 = alien), picked at spawn */
  face: number;
}

export function getEnemyState(enemy: Sprite): EnemyState {
  return enemy.getData('state') as EnemyState;
}

export function angleTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}
