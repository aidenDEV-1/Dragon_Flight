import { describe, expect, it } from 'vitest';
import { EVOLUTION_CARDS, evolutionBanner, isUltFinal, ultChargeMultiplier, ultClearsBullets } from '../../src/logic/evolution';

describe('ult evolution', () => {
  it('multiplies the gauge gain only for the ult branch', () => {
    expect(ultChargeMultiplier(null, 24)).toBe(1);
    expect(ultChargeMultiplier('pet', 24)).toBe(1);
    expect(ultChargeMultiplier('ult', 21)).toBe(1);
    expect(ultChargeMultiplier('ult', 22)).toBe(1.5);
    expect(ultChargeMultiplier('ult', 23)).toBe(2);
    expect(ultChargeMultiplier('ult', 24)).toBe(2.5);
  });

  it('clears bullets from Lv22 and goes final at Lv24', () => {
    expect(ultClearsBullets('ult', 22)).toBe(true);
    expect(ultClearsBullets('beam', 24)).toBe(false);
    expect(isUltFinal('ult', 23)).toBe(false);
    expect(isUltFinal('ult', 24)).toBe(true);
  });

  it('shows notices only for the ult branch at Lv23/24', () => {
    expect(evolutionBanner('ult', 22)).toBeNull();
    expect(evolutionBanner('ult', 23)).toBe('궁극기 충전 X2');
    expect(evolutionBanner('ult', 24)).toBe('궁극기 최종 진화');
    expect(evolutionBanner('pet', 23)).toBeNull();
  });

  it('orders the cards pet / beam / ult (card positions and e2e clicks rely on it)', () => {
    expect(EVOLUTION_CARDS.map((c) => c.id)).toEqual(['pet', 'beam', 'ult']);
  });

  it('describes Lv22, 23 and 24 on every card', () => {
    for (const card of EVOLUTION_CARDS) {
      expect(card.levels.map((l) => l.slice(0, 4))).toEqual(['Lv22', 'Lv23', 'Lv24']);
      expect(card.summary.length).toBeGreaterThan(0);
    }
  });
});
