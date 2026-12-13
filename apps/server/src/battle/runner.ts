import { Battle, DECISION_RATE, TICK_RATE } from '@arena/engine';
import type { Action, BattleSetup } from '@arena/shared';
import { PythonWorker } from './worker';

export interface ActionRecord {
  tick: number;
  robot: string;
  actions: Action[];
}

export interface RunResult {
  battle: Battle;
  actions: ActionRecord[];
  failures: Record<string, string[]>;
}

const DECISION_EVERY = TICK_RATE / DECISION_RATE;
const GUARD_TICKS = TICK_RATE * 400;

export async function runBattle(setup: BattleSetup, codes: Record<string, string>, durationMs: number): Promise<RunResult> {
  const battle = new Battle({ ...setup, durationMs });
  const workers = new Map<string, PythonWorker>();
  const fails = new Map<string, number>();
  const failures: Record<string, string[]> = {};
  const actions: ActionRecord[] = [];
  const mark = (id: string, reason: string) => {
    if (!failures[id]) failures[id] = [];
    failures[id].push(reason.slice(0, 160));
  };

  try {
    await Promise.all(
      setup.participants.map(async (p) => {
        const worker = new PythonWorker(p.id);
        workers.set(p.id, worker);
        const res = await worker.init(codes[p.id] ?? 'def think(state):\n    return\n');
        if (!res.ok) {
          mark(p.id, `init: ${res.error ?? 'unknown'}`);
          battle.eliminate(p.id, 'AI init failed');
          worker.kill();
        }
      }),
    );

    let guard = 0;
    while (!battle.over && guard++ < GUARD_TICKS) {
      battle.step();
      if (battle.tick % DECISION_EVERY !== 0) continue;
      const alive = battle.robots.filter((r) => r.alive && workers.has(r.id));
      const results = await Promise.all(
        alive.map(async (r) => {
          const worker = workers.get(r.id) as PythonWorker;
          const res = await worker.decide(battle.observe(r.id));
          return { robot: r, res };
        }),
      );
      for (const { robot, res } of results) {
        if (!res.ok) {
          const count = (fails.get(robot.id) ?? 0) + 1;
          fails.set(robot.id, count);
          mark(robot.id, `${res.error ?? 'decision failed'}`);
          if (count >= 3) {
            battle.eliminate(robot.id, 'AI crashed');
            workers.get(robot.id)?.kill();
          }
          continue;
        }
        fails.set(robot.id, 0);
        const acts = Array.isArray(res.actions) ? (res.actions as Action[]).slice(0, 24) : [];
        battle.applyActions(robot.id, acts);
        actions.push({ tick: battle.tick, robot: robot.id, actions: acts });
      }
    }
  } finally {
    for (const worker of workers.values()) worker.kill();
  }

  return { battle, actions, failures };
}
