import { describe, expect, it } from 'vitest';
import { applyHit, createHealth, INVINCIBLE_MS, isInvincible } from '../../src/logic/playerHealth';

describe('applyHit', () => {
  it('kills the player after three spaced hits', () => {
    let state = createHealth();
    let last = applyHit(state, 0);
    state = last.state;
    last = applyHit(state, 2000);
    state = last.state;
    last = applyHit(state, 4000);

    expect(last.state.hp).toBe(0);
    expect(last.dead).toBe(true);
  });

  it('ignores hits while invincible', () => {
    const first = applyHit(createHealth(), 0);
    const second = applyHit(first.state, 1000);
    expect(second.damaged).toBe(false);
    expect(second.state.hp).toBe(2);
  });

  it('ends invincibility exactly at INVINCIBLE_MS', () => {
    const { state } = applyHit(createHealth(), 0);
    expect(isInvincible(state, INVINCIBLE_MS - 1)).toBe(true);
    expect(isInvincible(state, INVINCIBLE_MS)).toBe(false);
  });

  it('does not damage a dead player again', () => {
    const res = applyHit({ hp: 0, invincibleUntilMs: 0, shield: false }, 10_000);
    expect(res.damaged).toBe(false);
    expect(res.dead).toBe(true);
  });

  it('does not mutate the input', () => {
    const state = createHealth();
    applyHit(state, 0);
    expect(state).toEqual(createHealth());
  });
});

describe('shield', () => {
  it('absorbs one hit and grants 1s invincibility', () => {
    const shielded = { ...createHealth(), shield: true };
    const r = applyHit(shielded, 1000);
    expect(r.state.hp).toBe(3);
    expect(r.state.shield).toBe(false);
    expect(r.shieldBroken).toBe(true);
    expect(r.damaged).toBe(false);
    expect(r.state.invincibleUntilMs).toBe(2000);

    expect(applyHit(r.state, 1500).state.hp).toBe(3); // still invincible
    expect(applyHit(r.state, 2000).state.hp).toBe(2);
  });
});
