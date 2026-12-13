import { describe, expect, it } from 'vitest';
import { Battle, runHeadless } from '../src/battle';
import type { Action, BattleSetup, ParticipantSetup } from '@arena/shared';

const p = (id: string, side: 'RED' | 'BLUE', chassis: ParticipantSetup['chassis'], primary: ParticipantSetup['loadout']['primary']): ParticipantSetup => ({
  id,
  name: id,
  side,
  chassis,
  loadout: {
    primary,
    secondary: 'emp',
    skill: 'OVERDRIVE',
    passives: ['armor', 'sensor'],
    radar: 'basic',
  },
});

const setup: BattleSetup = {
  seed: 42,
  map: 'TEST_FACILITY',
  participants: [p('a', 'RED', 'ASSAULT', 'laser'), p('b', 'BLUE', 'TANK', 'shotgun')],
};

describe('battle engine', () => {
  it('finishes a headless duel with real damage', () => {
    const battle = runHeadless(setup, (_id, obs) => {
      const self = obs.self as { x: number; y: number };
      const enemies = obs.enemies as Array<{ id: string; x: number; y: number; distance: number }>;
      const target = enemies[0];
      if (!target) return [{ t: 'stop' } as Action];
      const actions: Action[] = [{ t: 'move', x: target.x, y: target.y }, { t: 'attack', id: target.id }];
      if (Math.abs(self.x - target.x) + Math.abs(self.y - target.y) < 400) actions.push({ t: 'skill' });
      return actions;
    });
    expect(battle.over).toBe(true);
    expect(battle.outcome).not.toBeNull();
    const dealt = battle.robots.reduce((s, r) => s + r.damageDealt, 0);
    expect(dealt).toBeGreaterThan(0);
    expect(battle.tick).toBeLessThan(30 * 181);
  });

  it('is deterministic for the same seed', () => {
    const ai = (_id: string, obs: Record<string, unknown>): Action[] => {
      const enemies = obs.enemies as Array<{ id: string }>;
      return enemies[0] ? [{ t: 'attack', id: enemies[0].id }] : [{ t: 'stop' }];
    };
    const a = runHeadless(setup, ai);
    const b = runHeadless(setup, ai);
    expect(a.tick).toBe(b.tick);
    expect(a.robots.map((r) => Math.round(r.hp))).toEqual(b.robots.map((r) => Math.round(r.hp)));
  });

  it('ends on timeout with a decision', () => {
    const battle = new Battle({ ...setup, durationMs: 3000 });
    while (!battle.over) battle.step();
    expect(battle.outcome?.startsWith('TIMEOUT')).toBe(true);
  });
});
