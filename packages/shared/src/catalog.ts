import type {
  ChassisDef,
  ChassisId,
  Loadout,
  PassiveDef,
  PassiveId,
  RadarDef,
  RadarId,
  SkillDef,
  SkillId,
  WeaponDef,
  WeaponId,
} from './types';

export const BUDGET = 16;

export const CHASSIS: Record<ChassisId, ChassisDef> = {
  SCOUT: { id: 'SCOUT', name: 'SCOUT', hp: 95, speed: 205, armor: 2, radius: 17, desc: '高机动 · 低生命' },
  TANK: { id: 'TANK', name: 'TANK', hp: 185, speed: 112, armor: 9, radius: 23, desc: '高生命 · 高装甲' },
  ASSAULT: { id: 'ASSAULT', name: 'ASSAULT', hp: 140, speed: 152, armor: 5, radius: 20, desc: '综合均衡' },
  ARTILLERY: { id: 'ARTILLERY', name: 'ARTILLERY', hp: 115, speed: 100, armor: 3, radius: 21, desc: '远程 · 移动缓慢' },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  laser: {
    id: 'laser', name: '激光炮', damage: 9, range: 330, cooldown: 0.85,
    projectileSpeed: 980, spread: 0, energy: 3, aoe: 0, cost: 4,
    desc: '高速直线激光，射程长、伤害稳定',
  },
  missile: {
    id: 'missile', name: '追踪导弹', damage: 17, range: 430, cooldown: 2.4,
    projectileSpeed: 260, spread: 0, energy: 11, aoe: 46, cost: 5,
    desc: '自动追踪，命中后小范围爆炸',
  },
  shotgun: {
    id: 'shotgun', name: '散射炮', damage: 5, range: 205, cooldown: 1.25,
    projectileSpeed: 700, spread: 0.34, energy: 9, aoe: 0, cost: 4,
    desc: '近距离五连散射，贴身伤害极高',
  },
  machinegun: {
    id: 'machinegun', name: '机枪', damage: 3.6, range: 265, cooldown: 0.17,
    projectileSpeed: 840, spread: 0.085, energy: 0.7, aoe: 0, cost: 3,
    desc: '高射速持续压制，单发伤害低',
  },
  emp: {
    id: 'emp', name: '电磁脉冲', damage: 6, range: 245, cooldown: 2.9,
    projectileSpeed: 620, spread: 0, energy: 14, aoe: 95, cost: 5,
    desc: '命中后电磁爆发，范围伤害并削弱能量',
  },
};

export const SKILLS: Record<SkillId, SkillDef> = {
  DASH: { id: 'DASH', name: 'DASH 突进', cooldown: 6, energy: 15, duration: 0.28, cost: 2, desc: '短距离高速突进' },
  SHIELD: { id: 'SHIELD', name: 'SHIELD 护盾', cooldown: 12, energy: 25, duration: 3.2, cost: 3, desc: '数秒内减伤 70%' },
  EMP: { id: 'EMP', name: 'EMP 冲击', cooldown: 14, energy: 30, duration: 2.5, cost: 4, desc: '范围伤害并沉默敌人' },
  SMOKE: { id: 'SMOKE', name: 'SMOKE 烟幕', cooldown: 12, energy: 20, duration: 3, cost: 2, desc: '闪避提升，投射物 55% 落空' },
  OVERDRIVE: { id: 'OVERDRIVE', name: 'OVERDRIVE 超载', cooldown: 16, energy: 35, duration: 4, cost: 3, desc: '伤害 1.6 倍、射速 1.4 倍' },
};

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  armor: { id: 'armor', name: '复合装甲', cost: 2, desc: '额外 +4 装甲' },
  speed: { id: 'speed', name: '强化引擎', cost: 2, desc: '移动速度 +12%' },
  recharge: { id: 'recharge', name: '能量回路', cost: 2, desc: '能量回复 +35%' },
  sensor: { id: 'sensor', name: '战术传感器', cost: 1, desc: '额外 +6 能量上限，探测 +60' },
};

export const RADARS: Record<RadarId, RadarDef> = {
  basic: { id: 'basic', name: '基础雷达', range: 460, cost: 0 },
  long: { id: 'long', name: '远程雷达', range: 620, cost: 1 },
  wide: { id: 'wide', name: '广域雷达', range: 540, cost: 1 },
};

export const DEFAULT_LOADOUTS: Record<ChassisId, Loadout> = {
  SCOUT: { primary: 'machinegun', secondary: 'shotgun', skill: 'DASH', passives: ['speed', 'sensor'], radar: 'basic' },
  TANK: { primary: 'shotgun', secondary: 'emp', skill: 'SHIELD', passives: ['armor', 'recharge'], radar: 'basic' },
  ASSAULT: { primary: 'laser', secondary: 'missile', skill: 'OVERDRIVE', passives: ['armor', 'sensor'], radar: 'wide' },
  ARTILLERY: { primary: 'missile', secondary: 'laser', skill: 'SMOKE', passives: ['recharge', 'sensor'], radar: 'long' },
};

export function loadoutCost(loadout: Loadout): number {
  const weaponCost = WEAPONS[loadout.primary].cost + WEAPONS[loadout.secondary].cost;
  const skillCost = SKILLS[loadout.skill].cost;
  const passiveCost = loadout.passives.reduce((sum, id) => sum + PASSIVES[id].cost, 0);
  const radarCost = RADARS[loadout.radar].cost;
  return weaponCost + skillCost + passiveCost + radarCost;
}

export function normalizeLoadout(input: Partial<Loadout> | null | undefined, chassis: ChassisId): Loadout {
  const base = DEFAULT_LOADOUTS[chassis];
  if (!input) return base;
  const loadout: Loadout = {
    primary: input.primary && WEAPONS[input.primary] ? input.primary : base.primary,
    secondary: input.secondary && WEAPONS[input.secondary] ? input.secondary : base.secondary,
    skill: input.skill && SKILLS[input.skill] ? input.skill : base.skill,
    passives: Array.isArray(input.passives) ? input.passives.filter((id): id is PassiveId => !!PASSIVES[id]).slice(0, 2) : base.passives,
    radar: input.radar && RADARS[input.radar] ? input.radar : base.radar,
  };
  while (loadout.passives.length < 2) loadout.passives.push('sensor');
  return loadout;
}

export const SKILL_COOLDOWNS: Record<SkillId, number> = {
  DASH: 6, SHIELD: 12, EMP: 14, SMOKE: 12, OVERDRIVE: 16,
};
