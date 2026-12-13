export type ChassisId = 'SCOUT' | 'TANK' | 'ASSAULT' | 'ARTILLERY';
export type WeaponId = 'laser' | 'missile' | 'shotgun' | 'machinegun' | 'emp';
export type SkillId = 'DASH' | 'SHIELD' | 'EMP' | 'SMOKE' | 'OVERDRIVE';
export type PassiveId = 'armor' | 'speed' | 'recharge' | 'sensor';
export type RadarId = 'basic' | 'long' | 'wide';
export type Side = 'RED' | 'BLUE';
export type Role = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type MapId = 'INDUSTRIAL' | 'WASTELAND' | 'NEON_CITY' | 'TEST_FACILITY';
export type Outcome = 'RED' | 'BLUE' | 'DRAW' | 'TIMEOUT_RED' | 'TIMEOUT_BLUE' | 'TIMEOUT_DRAW';

export interface Loadout {
  primary: WeaponId;
  secondary: WeaponId;
  skill: SkillId;
  passives: PassiveId[];
  radar: RadarId;
}

export interface ChassisDef {
  id: ChassisId;
  name: string;
  hp: number;
  speed: number;
  armor: number;
  radius: number;
  desc: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  range: number;
  cooldown: number;
  projectileSpeed: number;
  spread: number;
  energy: number;
  aoe: number;
  cost: number;
  desc: string;
}

export interface SkillDef {
  id: SkillId;
  name: string;
  cooldown: number;
  energy: number;
  duration: number;
  cost: number;
  desc: string;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  cost: number;
  desc: string;
}

export interface RadarDef {
  id: RadarId;
  name: string;
  range: number;
  cost: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  width: number;
  height: number;
  obstacles: Rect[];
  desc: string;
}

export interface ActionMove {
  t: 'move';
  x: number;
  y: number;
}
export interface ActionFollow {
  t: 'follow';
  id: string;
}
export interface ActionAttack {
  t: 'attack';
  id: string;
  slot?: 'primary' | 'secondary';
}
export interface ActionSkill {
  t: 'skill';
}
export interface ActionStop {
  t: 'stop';
}
export type Action = ActionMove | ActionFollow | ActionAttack | ActionSkill | ActionStop;

export interface BuffState {
  shield: number;
  smoke: number;
  overdrive: number;
  dash: number;
  slow: number;
  silence: number;
}

export interface RobotSnapshot {
  id: string;
  side: Side;
  name: string;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  alive: boolean;
  shield: number;
  overdrive: number;
  slow: number;
  silence: number;
  primaryReady: number;
  secondaryReady: number;
  skillReady: number;
}

export interface ProjectileSnapshot {
  id: number;
  owner: string;
  side: Side;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: WeaponId;
}

export interface Vec {
  x: number;
  y: number;
}

export interface BattleEvent {
  tick: number;
  kind: string;
  robot?: string;
  target?: string;
  amount?: number;
  text?: string;
  x?: number;
  y?: number;
}

export interface ParticipantSetup {
  id: string;
  name: string;
  side: Side;
  chassis: ChassisId;
  loadout: Loadout;
  team?: string;
  code?: string;
}

export interface BattleSetup {
  seed: number;
  map: MapId;
  participants: ParticipantSetup[];
  durationMs?: number;
}
