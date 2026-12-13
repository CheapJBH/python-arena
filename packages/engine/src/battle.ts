import { MAPS, SKILLS, WEAPONS, circleRect } from '@arena/shared';
import type {
  Action, BattleEvent, BattleSetup, MapDef, Outcome, ProjectileSnapshot, RobotSnapshot, Vec,
} from '@arena/shared';
import { mulberry32 } from './rng';
import { clampToMap, dist, makeRobot, normalize, segmentHitsCircle, type RobotRuntime } from './robot';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const DECISION_RATE = 10;
export const ENGINE_VERSION = '1.0.0';

interface Projectile {
  id: number;
  owner: string;
  team: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  kind: string;
  radius: number;
  life: number;
  speed: number;
  targetId: string | null;
  aoe: number;
  color: string;
}

const MAX_TICKS = 30 * 60 * 4;
const MAX_PROJECTILES = 160;

export class Battle {
  readonly map: MapDef;
  readonly durationMs: number;
  readonly robots: RobotRuntime[];
  projectiles: Projectile[] = [];
  events: BattleEvent[] = [];
  tick = 0;
  elapsed = 0;
  over = false;
  winnerTeam: string | null = null;
  outcome: Outcome | null = null;
  seed: number;
  private rng: () => number;
  private seq = 1;

  constructor(setup: BattleSetup) {
    this.map = MAPS[setup.map];
    this.durationMs = setup.durationMs ?? 180000;
    this.seed = setup.seed;
    this.rng = mulberry32(setup.seed);
    const total = setup.participants.length;
    this.robots = setup.participants.map((p, i) => makeRobot(p, this.map, i, total, i));
  }

  applyActions(robotId: string, actions: Action[]): void {
    if (this.over) return;
    const r = this.robots.find((x) => x.id === robotId);
    if (!r || !r.alive) return;
    for (const a of actions) {
      if (!a || typeof a !== 'object') continue;
      if (a.t === 'move') {
        const x = Number(a.x), y = Number(a.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        r.intent = { type: 'move', x: Math.max(0, Math.min(this.map.width, x)), y: Math.max(0, Math.min(this.map.height, y)) };
      } else if (a.t === 'follow') {
        r.intent = { type: 'follow', id: String(a.id) };
      } else if (a.t === 'stop') {
        r.intent = null;
      } else if (a.t === 'attack') {
        this.fire(r, String(a.id), a.slot === 'secondary' ? 'secondary' : 'primary');
      } else if (a.t === 'skill') {
        this.castSkill(r);
      }
    }
  }

  private fire(r: RobotRuntime, targetId: string, slot: 'primary' | 'secondary'): void {
    const w = WEAPONS[r.loadout[slot]];
    if (!w || r.cooldowns[slot] > 0 || r.energy < w.energy || r.buffs.silence > 0) return;
    const target = this.robots.find((x) => x.id === targetId && x.alive && x.team !== r.team);
    if (!target) return;
    const d = dist(r, target);
    if (d > w.range + target.radius) return;
    r.energy -= w.energy;
    r.cooldowns[slot] = w.cooldown * (r.buffs.overdrive > 0 ? 0.72 : 1);
    const baseAngle = Math.atan2(target.y - r.y, target.x - r.x);
    r.face = baseAngle;
    const shots = w.id === 'shotgun' ? 5 : 1;
    if (this.projectiles.length > MAX_PROJECTILES) return;
    for (let i = 0; i < shots; i++) {
      const angle = baseAngle + (this.rng() - 0.5) * w.spread * 2;
      const speed = w.projectileSpeed;
      const ox = r.x + Math.cos(angle) * (r.radius + 4);
      const oy = r.y + Math.sin(angle) * (r.radius + 4);
      this.projectiles.push({
        id: this.seq++,
        owner: r.id,
        team: r.team,
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        damage: w.damage,
        kind: w.id,
        radius: w.id === 'missile' ? 7 : 4,
        life: w.range / Math.max(speed, 1) + 0.35,
        speed,
        targetId: w.id === 'missile' ? target.id : null,
        aoe: w.aoe,
        color: '#e8e8e8',
      });
    }
    this.events.push({ tick: this.tick, kind: 'shoot', robot: r.id, text: w.id });
  }

  private castSkill(r: RobotRuntime): void {
    const def = SKILLS[r.loadout.skill];
    if (!def || r.cooldowns.skill > 0 || r.energy < def.energy || r.buffs.silence > 0) return;
    r.energy -= def.energy;
    r.cooldowns.skill = def.cooldown;
    this.events.push({ tick: this.tick, kind: 'skill', robot: r.id, text: def.id, x: r.x, y: r.y });
    if (def.id === 'DASH') {
      r.buffs.dash = def.duration;
      const dir = normalize(Math.cos(r.face), Math.sin(r.face));
      r.x += dir.x * 26;
      r.y += dir.y * 26;
      clampToMap(r, this.map);
    } else if (def.id === 'SHIELD') {
      r.buffs.shield = def.duration;
    } else if (def.id === 'SMOKE') {
      r.buffs.smoke = def.duration;
    } else if (def.id === 'OVERDRIVE') {
      r.buffs.overdrive = def.duration;
    } else if (def.id === 'EMP') {
      this.damageArea(r, r.x, r.y, 150, 24, 'skill');
      for (const e of this.robots) {
        if (e.alive && e.team !== r.team && e.buffs.smoke <= 0 && dist(e, r) <= 160) {
          e.buffs.silence = Math.max(e.buffs.silence, 2.5);
          e.buffs.slow = Math.max(e.buffs.slow, 2.5);
          e.energy = Math.max(0, e.energy - 25);
        }
      }
    }
  }

  step(): void {
    if (this.over) return;
    this.tick++;
    this.elapsed += DT;
    if (this.tick > MAX_TICKS) {
      this.finishTimeout();
      return;
    }
    const bonus = this.elapsed > 120000 ? 1 + Math.min(0.6, ((this.elapsed - 120000) / 180000) * 0.6) : 1;
    for (const r of this.robots) {
      if (!r.alive) continue;
      r.buffs.shield = Math.max(0, r.buffs.shield - DT);
      r.buffs.smoke = Math.max(0, r.buffs.smoke - DT);
      r.buffs.overdrive = Math.max(0, r.buffs.overdrive - DT);
      r.buffs.dash = Math.max(0, r.buffs.dash - DT);
      r.buffs.slow = Math.max(0, r.buffs.slow - DT);
      r.buffs.silence = Math.max(0, r.buffs.silence - DT);
      r.hitStun = Math.max(0, r.hitStun - DT);
      r.cooldowns.primary = Math.max(0, r.cooldowns.primary - DT);
      r.cooldowns.secondary = Math.max(0, r.cooldowns.secondary - DT);
      r.cooldowns.skill = Math.max(0, r.cooldowns.skill - DT);
      r.energy = Math.min(r.maxEnergy, r.energy + r.energyRegen * DT);
      this.move(r);
    }
    this.separate();
    this.advanceProjectiles(bonus);
    this.checkEnd();
  }

  private move(r: RobotRuntime): void {
    let tx = r.x, ty = r.y;
    if (r.intent?.type === 'move') {
      tx = r.intent.x;
      ty = r.intent.y;
    } else if (r.intent?.type === 'follow') {
      const target = this.robots.find((x) => x.id === (r.intent as { id: string }).id && x.alive);
      if (target) {
        const d = dist(r, target);
        const w = WEAPONS[r.loadout.primary];
        const keep = Math.min(140, w.range * 0.6);
        if (d > keep) {
          tx = target.x;
          ty = target.y;
          r.face = Math.atan2(target.y - r.y, target.x - r.x);
        }
      }
    }
    const dx = tx - r.x, dy = ty - r.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) {
      r.stuckTimer = 0;
      return;
    }
    let dir = normalize(dx, dy);
    const escaping = r.escapeTimer > 0;
    if (escaping) dir = { x: r.escapeX, y: r.escapeY };
    const speed = r.speed * (r.buffs.dash > 0 ? 2.6 : 1) * (r.buffs.slow > 0 ? 0.55 : 1) * (r.hitStun > 0 ? 0.3 : 1);
    const step = Math.min(speed * DT, d);
    if (!escaping && r.intent?.type === 'move') r.face = Math.atan2(dy, dx);
    const beforeX = r.x, beforeY = r.y;
    const nx = r.x + dir.x * step;
    const ny = r.y + dir.y * step;
    if (!this.blocked(nx, r.y, r.radius)) r.x = nx;
    if (!this.blocked(r.x, ny, r.radius)) r.y = ny;
    clampToMap(r, this.map);

    if (escaping) {
      r.escapeTimer = Math.max(0, r.escapeTimer - DT);
      return;
    }
    const movedDist = Math.hypot(r.x - beforeX, r.y - beforeY);
    if (movedDist < step * 0.2 && d > 40) {
      r.stuckTimer += DT;
      if (r.stuckTimer > 0.5) {
        const probe = r.radius * 2 + 12;
        const px = -dir.y, py = dir.x;
        const sideOk = !this.blocked(r.x + px * probe, r.y + py * probe, r.radius);
        r.escapeX = sideOk ? px : -px;
        r.escapeY = sideOk ? py : -py;
        r.escapeTimer = 0.9;
        r.stuckTimer = 0;
      }
    } else {
      r.stuckTimer = 0;
    }
  }

  private blocked(x: number, y: number, radius: number): boolean {
    return this.map.obstacles.some((o) => circleRect(x, y, radius, o));
  }

  private separate(): void {
    const list = this.robots.filter((r) => r.alive);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (!a || !b) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const min = a.radius + b.radius;
        if (d < min) {
          const push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          if (!this.blocked(a.x - nx * push, a.y - ny * push, a.radius)) {
            a.x -= nx * push; a.y -= ny * push;
          }
          if (!this.blocked(b.x + nx * push, b.y + ny * push, b.radius)) {
            b.x += nx * push; b.y += ny * push;
          }
        }
      }
    }
  }

  private advanceProjectiles(bonus: number): void {
    for (const p of this.projectiles) {
      if (p.life <= 0) continue;
      if (p.targetId) {
        const t = this.robots.find((r) => r.id === p.targetId && r.alive);
        if (t) {
          const ang = Math.atan2(t.y - p.y, t.x - p.x);
          p.vx = Math.cos(ang) * p.speed;
          p.vy = Math.sin(ang) * p.speed;
        }
      }
      const prevX = p.x;
      const prevY = p.y;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      p.life -= DT;
      if (p.x < -20 || p.y < -20 || p.x > this.map.width + 20 || p.y > this.map.height + 20) {
        p.life = 0;
        continue;
      }
      if (this.blocked(p.x, p.y, 2)) {
        this.explode(p, null, bonus);
        continue;
      }
      for (const r of this.robots) {
        if (!r.alive || r.team === p.team) continue;
        if (segmentHitsCircle(prevX, prevY, p.x, p.y, r.x, r.y, r.radius + p.radius)) {
          this.explode(p, r, bonus);
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  private explode(p: Projectile, direct: RobotRuntime | null, bonus: number): void {
    p.life = 0;
    const owner = this.robots.find((r) => r.id === p.owner) ?? null;
    if (direct) {
      if (direct.buffs.smoke > 0 && p.kind !== 'emp' && this.rng() < 0.55) {
        this.events.push({ tick: this.tick, kind: 'miss', robot: direct.id, x: p.x, y: p.y });
      } else {
        this.damage(direct, owner, p.damage * bonus, p.kind, p.x, p.y);
      }
    }
    if (p.aoe > 0) {
      this.events.push({ tick: this.tick, kind: 'explosion', x: p.x, y: p.y, text: p.kind });
      this.damageArea(owner, p.x, p.y, p.aoe, p.damage * 0.55 * bonus, p.kind, direct?.id);
    }
  }

  private damageArea(owner: RobotRuntime | null, x: number, y: number, radius: number, amount: number, kind: string, exceptId?: string): void {
    for (const r of this.robots) {
      if (!r.alive) continue;
      if (owner && r.team === owner.team) continue;
      if (r.id === exceptId) continue;
      if (Math.hypot(r.x - x, r.y - y) <= radius + r.radius) {
        this.damage(r, owner, amount, kind, r.x, r.y);
      }
    }
  }

  damage(target: RobotRuntime, owner: RobotRuntime | null, raw: number, kind: string, x: number, y: number): void {
    if (!target.alive) return;
    let dmg = raw * (1 - target.armor / (target.armor + 28));
    if (target.buffs.shield > 0) dmg *= 0.3;
    dmg = Math.max(1, dmg);
    target.hp -= dmg;
    target.hitStun = Math.max(target.hitStun, 0.12);
    if (owner) owner.damageDealt += dmg;
    this.events.push({ tick: this.tick, kind: 'damage', robot: target.id, target: owner?.id, amount: Math.round(dmg), x, y, text: kind });
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.deaths = 1;
      target.intent = null;
      if (owner) owner.kills += 1;
      this.events.push({ tick: this.tick, kind: 'death', robot: target.id, target: owner?.id, x: target.x, y: target.y });
    }
  }

  eliminate(robotId: string, reason = 'crash'): void {
    const r = this.robots.find((x) => x.id === robotId);
    if (!r || !r.alive) return;
    r.hp = 0;
    r.alive = false;
    r.deaths = 1;
    r.intent = null;
    this.events.push({ tick: this.tick, kind: 'death', robot: r.id, text: reason });
    this.checkEnd();
  }

  private checkEnd(): void {
    const aliveTeams = new Set(this.robots.filter((r) => r.alive).map((r) => r.team));
    if (aliveTeams.size <= 1) {
      const alive = this.robots.filter((r) => r.alive);
      const winner = alive.sort((a, b) => b.hp - a.hp)[0] ?? null;
      this.over = true;
      this.winnerTeam = winner ? winner.team : null;
      this.outcome = winner ? (winner.side as Outcome) : 'DRAW';
      return;
    }
    if (this.elapsed * 1000 >= this.durationMs) this.finishTimeout();
  }

  private finishTimeout(): void {
    const scores = new Map<string, number>();
    const damage = new Map<string, number>();
    for (const r of this.robots) {
      scores.set(r.team, (scores.get(r.team) ?? 0) + (r.alive ? r.hp : 0));
      damage.set(r.team, (damage.get(r.team) ?? 0) + r.damageDealt);
    }
    const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted[0], second = sorted[1];
    this.over = true;
    if (!top) {
      this.outcome = 'TIMEOUT_DRAW';
      return;
    }
    if (second && Math.abs(top[1] - second[1]) < 0.5) {
      const dmgTop = damage.get(top[0]) ?? 0;
      const dmgSecond = damage.get(second[0]) ?? 0;
      if (Math.abs(dmgTop - dmgSecond) >= 1) {
        const better = dmgTop > dmgSecond ? top : second;
        this.winnerTeam = better[0];
        const winner = this.robots.filter((r) => r.team === better[0]).sort((a, b) => b.hp - a.hp)[0];
        this.outcome = winner ? (winner.side === 'RED' ? 'TIMEOUT_RED' : 'TIMEOUT_BLUE') : 'TIMEOUT_DRAW';
        return;
      }
      this.outcome = 'TIMEOUT_DRAW';
      this.winnerTeam = null;
      return;
    }
    this.winnerTeam = top[0];
    const winner = this.robots.filter((r) => r.team === top[0]).sort((a, b) => b.hp - a.hp)[0];
    this.outcome = winner ? (winner.side === 'RED' ? 'TIMEOUT_RED' : 'TIMEOUT_BLUE') : 'TIMEOUT_DRAW';
  }

  snapshot(): { tick: number; elapsed: number; over: boolean; outcome: Outcome | null; winnerTeam: string | null; robots: RobotSnapshot[]; projectiles: ProjectileSnapshot[] } {
    return {
      tick: this.tick,
      elapsed: this.elapsed,
      over: this.over,
      outcome: this.outcome,
      winnerTeam: this.winnerTeam,
      robots: this.robots.map((r) => ({
        id: r.id, side: r.side, name: r.name, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10,
        face: Math.round(r.face * 100) / 100,
        hp: Math.round(r.hp * 10) / 10, maxHp: r.maxHp, energy: Math.round(r.energy),
        maxEnergy: r.maxEnergy, alive: r.alive, shield: Math.round(r.buffs.shield * 10) / 10,
        overdrive: Math.round(r.buffs.overdrive * 10) / 10, slow: Math.round(r.buffs.slow * 10) / 10,
        silence: Math.round(r.buffs.silence * 10) / 10,
        primaryReady: Math.round(r.cooldowns.primary * 100) / 100,
        secondaryReady: Math.round(r.cooldowns.secondary * 100) / 100,
        skillReady: Math.round(r.cooldowns.skill * 100) / 100,
      })),
      projectiles: this.projectiles.map((p) => ({ id: p.id, owner: p.owner, side: p.team === 'RED' ? 'RED' : 'BLUE', x: Math.round(p.x), y: Math.round(p.y), vx: Math.round(p.vx), vy: Math.round(p.vy), kind: p.kind as ProjectileSnapshot['kind'] })),
    };
  }

  observe(robotId: string): Record<string, unknown> {
    const self = this.robots.find((r) => r.id === robotId);
    if (!self) return {};
    const w = WEAPONS[self.loadout.primary];
    const enemies = this.robots
      .filter((r) => r.alive && r.team !== self.team)
      .map((r) => {
        const d = Math.hypot(r.x - self.x, r.y - self.y);
        return {
          id: r.id, name: r.name, x: r.x, y: r.y, hp: r.hp, max_hp: r.maxHp,
          distance: d, visible: d <= self.radarRange, alive: r.alive,
          armor: r.armor,
        };
      })
      .sort((a, b) => a.distance - b.distance);
    const allies = this.robots
      .filter((r) => r.alive && r.team === self.team && r.id !== self.id)
      .map((r) => ({ id: r.id, name: r.name, x: r.x, y: r.y, hp: r.hp, distance: Math.hypot(r.x - self.x, r.y - self.y) }));
    return {
      tick: this.tick,
      time_left: Math.max(0, this.durationMs / 1000 - this.elapsed),
      map: { width: this.map.width, height: this.map.height, obstacles: this.map.obstacles },
      self: {
        id: self.id, name: self.name, x: self.x, y: self.y, hp: self.hp, max_hp: self.maxHp,
        energy: self.energy, max_energy: self.maxEnergy, armor: self.armor, speed: self.speed,
        radius: self.radius, alive: self.alive, weapon: w, skill: self.loadout.skill,
        cooldowns: { ...self.cooldowns }, buffs: { ...self.buffs },
        radar_range: self.radarRange,
      },
      enemies,
      allies,
    };
  }
}

export function runHeadless(setup: BattleSetup, ai: (id: string, obs: Record<string, unknown>) => Action[], maxSteps = 100000): Battle {
  const battle = new Battle(setup);
  let step = 0;
  while (!battle.over && step < maxSteps) {
    battle.step();
    if (battle.tick % (TICK_RATE / DECISION_RATE) === 0) {
      for (const r of battle.robots) {
        if (!r.alive) continue;
        battle.applyActions(r.id, ai(r.id, battle.observe(r.id)));
      }
    }
    step++;
  }
  return battle;
}
