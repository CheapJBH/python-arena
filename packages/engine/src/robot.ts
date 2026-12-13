import { CHASSIS, RADARS } from '@arena/shared';
import type { BuffState, Loadout, MapDef, ParticipantSetup, Side, Vec } from '@arena/shared';
import { spawnPoint } from '@arena/shared';

export interface RobotRuntime {
  id: string;
  name: string;
  side: Side;
  team: string;
  chassis: ParticipantSetup['chassis'];
  loadout: Loadout;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  radius: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  armor: number;
  speed: number;
  energyRegen: number;
  radarRange: number;
  alive: boolean;
  kills: number;
  deaths: number;
  damageDealt: number;
  cooldowns: { primary: number; secondary: number; skill: number };
  buffs: BuffState;
  hitStun: number;
  intent: { type: 'move'; x: number; y: number } | { type: 'follow'; id: string } | null;
  stuckTimer: number;
  escapeTimer: number;
  escapeX: number;
  escapeY: number;
  colorIndex: number;
  lastDecision: number;
  crashed: boolean;
}

export function makeRobot(p: ParticipantSetup, map: MapDef, index: number, total: number, colorIndex: number): RobotRuntime {
  const chassis = CHASSIS[p.chassis];
  const passive = new Set(p.loadout.passives);
  const spawn = spawnPoint(map, p.side, index, total);
  return {
    id: p.id,
    name: p.name,
    side: p.side,
    team: (p as ParticipantSetup & { team?: string }).team ?? p.side,
    chassis: p.chassis,
    loadout: p.loadout,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    face: p.side === 'RED' ? 0 : Math.PI,
    radius: chassis.radius,
    hp: chassis.hp,
    maxHp: chassis.hp,
    energy: 100,
    maxEnergy: 100 + (passive.has('sensor') ? 6 : 0),
    armor: chassis.armor + (passive.has('armor') ? 4 : 0),
    speed: chassis.speed * (passive.has('speed') ? 1.12 : 1),
    energyRegen: 7 * (passive.has('recharge') ? 1.35 : 1),
    radarRange: RADARS[p.loadout.radar].range + (passive.has('sensor') ? 60 : 0),
    alive: true,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    cooldowns: { primary: 0, secondary: 0, skill: 0 },
    buffs: { shield: 0, smoke: 0, overdrive: 0, dash: 0, slow: 0, silence: 0 },
    hitStun: 0,
    intent: null,
    stuckTimer: 0,
    escapeTimer: 0,
    escapeX: 0,
    escapeY: 0,
    colorIndex,
    lastDecision: 0,
    crashed: false,
  };
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalize(x: number, y: number): Vec {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function segmentHitsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, radius: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  return Math.hypot(cx - px, cy - py) <= radius;
}

export function clampToMap(r: RobotRuntime, map: MapDef): void {
  const pad = r.radius + 2;
  r.x = Math.min(map.width - pad, Math.max(pad, r.x));
  r.y = Math.min(map.height - pad, Math.max(pad, r.y));
}
