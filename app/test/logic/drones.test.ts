import { describe, expect, it } from 'vitest';
import { DRONE, droneFirstShotAt, freeDroneSlot } from '../../src/logic/drones';

describe('drones', () => {
  it('fills the lowest free slot', () => {
    expect(freeDroneSlot([])).toBe(0);
    expect(freeDroneSlot([0])).toBe(1);
    expect(freeDroneSlot([1, 0, 2])).toBe(3);
    expect(freeDroneSlot([0, 1, 2, 3, 4, 5])).toBeNull();
  });

  it('staggers the first shot by slot', () => {
    expect(droneFirstShotAt(1000, 0)).toBe(2200);
    expect(droneFirstShotAt(1000, 3)).toBe(4201);
  });

  it('has one on-screen slot per drone', () => {
    expect(DRONE.slots.length).toBe(DRONE.maxCount);
    for (const s of DRONE.slots) {
      expect(140 + s.x).toBeGreaterThanOrEqual(0);
      expect(340 + s.x).toBeLessThanOrEqual(480);
    }
  });
});
