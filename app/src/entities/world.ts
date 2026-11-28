import Phaser from 'phaser';
import type { DifficultyParams } from '../logic/difficulty';
import type { DefenderShield, ShipKind } from '../logic/enemyStats';

export type Sprite = Phaser.Physics.Arcade.Sprite;

export interface EnemyBulletSpec {
  x: number;
  y: number;
  angleRad: number;
  speed: number;
  size: 'small' | 'large';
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
}

export interface EnemyState {
  kind: ShipKind;
  hp: number;
  /** Infinity = never fires */
  nextFireAtMs: number;
  /** radians (charger) */
  heading: number;
  /** px/s, current charger speed */
  speed: number;
  shield: DefenderShield | null;
}

export function getEnemyState(enemy: Sprite): EnemyState {
  return enemy.getData('state') as EnemyState;
}

export function angleTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}
