import { describe, expect, it } from 'vitest';
import { BUDGET, CHASSIS, DEFAULT_LOADOUTS, MAPS, loadoutCost, normalizeLoadout } from '../src';

describe('catalog', () => {
  it('every default loadout fits the budget', () => {
    for (const chassis of Object.keys(CHASSIS) as Array<keyof typeof CHASSIS>) {
      const cost = loadoutCost(DEFAULT_LOADOUTS[chassis]);
      expect(cost).toBeLessThanOrEqual(BUDGET);
    }
  });

  it('normalizes broken loadouts back to valid ones', () => {
    const loadout = normalizeLoadout({ primary: 'nope' as never, passives: ['speed'] }, 'SCOUT');
    expect(loadoutCost(loadout)).toBeLessThanOrEqual(BUDGET);
    expect(loadout.passives.length).toBe(2);
  });

  it('keeps all maps with usable obstacles', () => {
    for (const map of Object.values(MAPS)) {
      expect(map.width).toBeGreaterThan(400);
      expect(map.obstacles.length).toBeGreaterThan(0);
    }
  });
});
