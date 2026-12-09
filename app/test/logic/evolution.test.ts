import { describe, expect, it } from 'vitest';
import {
  EVOLUTION_FLASH, evolutionBanner, isUltFinal, MOVE_SPEED_BOOST, moveSpeedMultiplier, reachedEvolution, ultChargeMultiplier, ultClearsBullets,
} from '../../src/logic/evolution';

describe('ult evolution (automatic from Lv22)', () => {
  it('multiplies the gauge gain x1.5 / x2 / x2.5 from Lv22 / 23 / 24, kept after', () => {
    expect(ultChargeMultiplier(21)).toBe(1);
    expect(ultChargeMultiplier(22)).toBe(1.5);
    expect(ultChargeMultiplier(23)).toBe(2);
    expect(ultChargeMultiplier(24)).toBe(2.5);
    expect(ultChargeMultiplier(32)).toBe(2.5);
  });

  it('clears bullets from Lv22 and goes final from Lv24', () => {
    expect(ultClearsBullets(21)).toBe(false);
    expect(ultClearsBullets(22)).toBe(true);
    expect(isUltFinal(23)).toBe(false);
    expect(isUltFinal(24)).toBe(true);
    expect(isUltFinal(32)).toBe(true);
  });

  it('raises move speed once at Lv22 and keeps it', () => {
    expect(MOVE_SPEED_BOOST).toBe(1.2);
    expect(moveSpeedMultiplier(21)).toBe(1);
    for (const lv of [22, 24, 25, 32]) expect(moveSpeedMultiplier(lv)).toBe(1.2);
  });

  it('detects crossing into Lv22 only', () => {
    expect(reachedEvolution(21, 22)).toBe(true);
    expect(reachedEvolution(22, 23)).toBe(false);
    expect(reachedEvolution(20, 21)).toBe(false);
    expect(EVOLUTION_FLASH).toBe('궁극기 증강!');
  });

  it('shows notices at Lv23/24 only', () => {
    expect(evolutionBanner(22)).toBeNull();
    expect(evolutionBanner(23)).toBe('궁극기 충전 X2');
    expect(evolutionBanner(24)).toBe('궁극기 최종 진화');
    expect(evolutionBanner(25)).toBeNull();
  });
});
