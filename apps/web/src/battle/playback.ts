import { Battle, TICK_RATE } from '@arena/engine';
import type { Action, BattleEvent, BattleSetup, ChassisId, Loadout, MapId, Side } from '@arena/shared';

export interface ReplayFighter {
  robotId: string;
  name: string;
  side: Side;
  chassis: ChassisId;
  loadout: Loadout;
  authorName: string;
  isSystem: boolean;
  versionText: string;
}

export interface ActionRecord {
  tick: number;
  robot: string;
  actions: Action[];
}

export interface Replay {
  engineVersion: string;
  seed: number;
  map: MapId;
  durationMs: number;
  fighters: ReplayFighter[];
  actions: ActionRecord[];
}

export class Playback {
  battle: Battle;
  readonly replay: Replay;
  readonly setup: BattleSetup;
  readonly totalMs: number;
  private actions: ActionRecord[];
  private index = 0;
  private accum = 0;
  speed = 1;
  paused = false;
  private consumed = 0;
  onEvent: ((event: BattleEvent) => void) | null = null;

  constructor(replay: Replay) {
    this.replay = replay;
    const setup: BattleSetup = {
      seed: replay.seed,
      map: replay.map,
      durationMs: replay.durationMs,
      participants: replay.fighters.map((f) => ({
        id: f.robotId,
        name: f.name,
        side: f.side,
        chassis: f.chassis,
        loadout: f.loadout,
        team: f.side,
      })),
    };
    this.setup = setup;
    this.battle = new Battle(setup);
    this.actions = replay.actions;
    this.totalMs = replay.durationMs;
  }

  step(deltaMs: number): void {
    if (this.paused || this.battle.over) return;
    this.accum += deltaMs * this.speed;
    const stepMs = 1000 / TICK_RATE;
    let guard = 0;
    while (this.accum >= stepMs && !this.battle.over && guard < 400) {
      this.battle.step();
      this.accum -= stepMs;
      guard += 1;
      while (this.index < this.actions.length) {
        const rec = this.actions[this.index] as ActionRecord;
        if (rec.tick > this.battle.tick) break;
        this.battle.applyActions(rec.robot, rec.actions);
        this.index += 1;
      }
    }
  }

  flushEvents(): BattleEvent[] {
    if (this.consumed >= this.battle.events.length) return [];
    const out = this.battle.events.slice(this.consumed);
    this.consumed = this.battle.events.length;
    if (this.onEvent) for (const e of out) this.onEvent(e);
    return out;
  }

  seek(ratio: number): void {
    const clamped = Math.max(0, Math.min(1, ratio));
    const target = Math.floor(((this.totalMs * clamped) / 1000) * TICK_RATE);
    this.battle = new Battle(this.setup);
    this.index = 0;
    this.accum = 0;
    let guard = 0;
    while (this.battle.tick < target && !this.battle.over && guard < 40000) {
      this.battle.step();
      guard += 1;
      while (this.index < this.actions.length) {
        const rec = this.actions[this.index] as ActionRecord;
        if (rec.tick > this.battle.tick) break;
        this.battle.applyActions(rec.robot, rec.actions);
        this.index += 1;
      }
    }
    this.consumed = this.battle.events.length;
  }

  get progress(): number {
    return Math.min(1, this.battle.elapsed * 1000 / Math.max(1, this.totalMs));
  }

  get done(): boolean {
    return this.battle.over;
  }
}
