import Phaser from 'phaser';
import { CHASSIS, MAPS, WEAPONS } from '@arena/shared';
import type { BattleEvent, ChassisId, WeaponId } from '@arena/shared';
import type { Playback } from './playback';

const W = 960;
const H = 600;

const WEAPON_COLOR: Record<WeaponId, number> = {
  laser: 0xf2f1ee,
  missile: 0xe0413a,
  shotgun: 0xe08a3a,
  machinegun: 0xd8c34a,
  emp: 0x5aa7ff,
};

interface Ring {
  x: number;
  y: number;
  born: number;
  color: number;
  max: number;
  width: number;
  kind?: string;
}

const SKILL_COLOR: Record<string, number> = {
  DASH: 0xf2f1ee,
  SHIELD: 0x9fd3ff,
  EMP: 0x5aa7ff,
  SMOKE: 0x9a988f,
  OVERDRIVE: 0xff6a3d,
};

const THEME: Record<string, { bg: string; grid: number; obstacle: number; edge: number; inner: number }> = {
  INDUSTRIAL: { bg: '#08080a', grid: 0x131418, obstacle: 0x14151a, edge: 0x2e2f34, inner: 0x1f2025 },
  WASTELAND: { bg: '#0a0907', grid: 0x161310, obstacle: 0x181410, edge: 0x36301f, inner: 0x262116 },
  NEON_CITY: { bg: '#07080c', grid: 0x111422, obstacle: 0x12141c, edge: 0x262b3a, inner: 0x1a1f2c },
  TEST_FACILITY: { bg: '#070809', grid: 0x121417, obstacle: 0x131519, edge: 0x2a2d33, inner: 0x1b1e23 },
};

export class ArenaScene extends Phaser.Scene {
  private playback: Playback;
  private gfx!: Phaser.GameObjects.Graphics;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private dmgPool: Phaser.GameObjects.Text[] = [];
  private dmgIndex = 0;
  private rings: Ring[] = [];
  private chassisOf = new Map<string, ChassisId>();
  private weaponOf = new Map<string, WeaponId>();
  private skillOf = new Map<string, string>();

  constructor(playback: Playback) {
    super({ key: 'arena' });
    this.playback = playback;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#08080a');
    this.bgGfx = this.add.graphics().setDepth(-20);
    this.gfx = this.add.graphics().setDepth(0);
    this.paintStatic();

    for (const f of this.playback.replay.fighters) {
      this.chassisOf.set(f.robotId, f.chassis);
      this.weaponOf.set(f.robotId, f.loadout.primary);
      this.skillOf.set(f.robotId, f.loadout.skill);
    }
    for (const r of this.playback.battle.robots) {
      const label = this.add
        .text(r.x, r.y - 46, r.name, {
          fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
          fontSize: '11px',
          color: r.side === 'RED' ? '#e5675e' : '#93a1b5',
        })
        .setOrigin(0.5, 1)
        .setDepth(20);
      this.labels.set(r.id, label);
    }
    for (let i = 0; i < 28; i++) {
      const t = this.add
        .text(0, 0, '', {
          fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
          fontSize: '13px',
          color: '#f2f1ee',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(30)
        .setVisible(false);
      this.dmgPool.push(t);
    }

    this.scale.on('resize', () => {
      this.paintStatic();
      this.render();
    });
  }

  update(_time: number, delta: number): void {
    this.playback.step(delta);
    this.playback.flushEvents();
    this.render();
  }

  resetVisuals(): void {
    this.rings = [];
    for (const t of this.dmgPool) t.setVisible(false);
  }

  handleEvent(e: BattleEvent): void {
    if (e.kind === 'damage' && e.amount && e.x !== undefined && e.y !== undefined) {
      this.spawnDamage(e.x, e.y, e.amount, e.robot);
    } else if ((e.kind === 'explosion' || e.kind === 'skill' || e.kind === 'death') && e.x !== undefined && e.y !== undefined) {
      const skill = e.robot ? this.skillOf.get(e.robot) : undefined;
      const color = e.kind === 'death' ? 0xd8342a : e.kind === 'skill' ? (SKILL_COLOR[skill ?? ''] ?? 0xff9a4d) : 0xe0413a;
      this.rings.push({
        x: e.x,
        y: e.y,
        born: this.time.now,
        color,
        max: e.kind === 'death' ? 92 : skill === 'EMP' ? 120 : 58,
        width: e.kind === 'death' ? 3 : 2,
        kind: e.kind === 'skill' ? skill : e.kind,
      });
    }
  }

  private spawnDamage(x: number, y: number, amount: number, robotId?: string): void {
    const t = this.dmgPool[this.dmgIndex % this.dmgPool.length] as Phaser.GameObjects.Text;
    this.dmgIndex += 1;
    const isRed = this.playback.battle.robots.find((r) => r.id === robotId)?.side === 'RED';
    t.setColor(isRed ? '#ff8e84' : '#c9d4e4');
    t.setText(`-${Math.round(amount)}`);
    t.setPosition(x + (Math.random() - 0.5) * 14, y - 12);
    t.setAlpha(1);
    t.setVisible(true);
    this.tweens.add({ targets: t, y: y - 54, alpha: 0, duration: 620, ease: 'Cubic.easeOut', onComplete: () => t.setVisible(false) });
  }

  private paintStatic(): void {
    const g = this.bgGfx;
    if (!g) return;
    const map = MAPS[this.playback.replay.map];
    const theme = THEME[this.playback.replay.map] ?? THEME.INDUSTRIAL;
    g.clear();

    g.lineStyle(1, theme.grid, 1);
    for (let x = 0; x <= W; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.strokePath();
    }
    for (let y = 0; y <= H; y += 48) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.strokePath();
    }

    for (const o of map.obstacles) {
      g.fillStyle(theme.obstacle, 1);
      g.fillRect(o.x, o.y, o.w, o.h);
      g.lineStyle(1, theme.edge, 1);
      g.strokeRect(o.x, o.y, o.w, o.h);
      g.lineStyle(1, theme.inner, 1);
      g.beginPath();
      g.moveTo(o.x + 8, o.y + o.h - 8);
      g.lineTo(o.x + o.w - 8, o.y + o.h - 8);
      g.strokePath();
    }
  }

  private render(): void {
    const g = this.gfx;
    this.cameras.main.setBackgroundColor(THEME[this.playback.replay.map]?.bg ?? THEME.INDUSTRIAL.bg);
    g.clear();

    const snap = this.playback.battle.snapshot();

    for (const p of snap.projectiles) {
      const color = WEAPON_COLOR[p.kind] ?? 0xffffff;
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / speed;
      const uy = p.vy / speed;
      const len = p.kind === 'laser' ? 22 : 12;
      const tail = p.kind === 'laser' ? 62 : 30;

      g.lineStyle(p.kind === 'laser' ? 1.5 : 2.5, color, 0.22);
      g.beginPath();
      g.moveTo(p.x - ux * tail, p.y - uy * tail);
      g.lineTo(p.x, p.y);
      g.strokePath();

      g.lineStyle(p.kind === 'laser' ? 2.5 : 4, color, 0.95);
      g.beginPath();
      g.moveTo(p.x - ux * len, p.y - uy * len);
      g.lineTo(p.x + ux * len * 0.4, p.y + uy * len * 0.4);
      g.strokePath();

      if (p.kind === 'missile') {
        g.fillStyle(0xe0413a, 0.95);
        g.fillCircle(p.x, p.y, 4);
      } else if (p.kind === 'emp') {
        g.fillStyle(0x5aa7ff, 0.55);
        g.fillCircle(p.x, p.y, 7);
      } else if (p.kind === 'shotgun') {
        g.fillStyle(0xe08a3a, 0.6);
        g.fillCircle(p.x, p.y, 2.5);
      }
    }

    for (const r of snap.robots) {
      this.drawRobot(g, r.id, r.x, r.y, r.side, r.face, r.hp / r.maxHp, r.alive, r.shield, r.overdrive, r.slow, r.hp, r.maxHp);
    }

    const now = this.time.now;
    this.rings = this.rings.filter((ring) => now - ring.born < 520);
    for (const ring of this.rings) {
      const t = (now - ring.born) / 520;
      const alpha = (1 - t) * 0.85;
      if (ring.kind === 'SHIELD') {
        g.lineStyle(2, ring.color, alpha * 0.8);
        for (let i = 0; i < 6; i++) {
          const a1 = (Math.PI / 3) * i;
          const a2 = (Math.PI / 3) * (i + 1);
          const rr = 26 + ring.max * t * 0.5;
          g.beginPath();
          g.moveTo(ring.x + Math.cos(a1) * rr, ring.y + Math.sin(a1) * rr);
          g.lineTo(ring.x + Math.cos(a2) * rr, ring.y + Math.sin(a2) * rr);
          g.strokePath();
        }
      } else if (ring.kind === 'SMOKE') {
        g.fillStyle(ring.color, alpha * 0.18);
        g.fillCircle(ring.x, ring.y, 24 + ring.max * t);
      } else if (ring.kind === 'EMP') {
        g.lineStyle(2, ring.color, alpha);
        g.strokeCircle(ring.x, ring.y, 10 + ring.max * t);
        g.lineStyle(1, ring.color, alpha * 0.5);
        g.strokeCircle(ring.x, ring.y, 4 + ring.max * t * 0.55);
      } else if (ring.kind === 'DASH') {
        g.lineStyle(2, ring.color, alpha * 0.6);
        g.beginPath();
        g.moveTo(ring.x - 22 * (1 - t), ring.y);
        g.lineTo(ring.x + 22 * (1 - t), ring.y);
        g.strokePath();
      } else {
        g.lineStyle(ring.width, ring.color, alpha);
        g.strokeCircle(ring.x, ring.y, 8 + ring.max * t);
      }
    }

    for (const [id, label] of this.labels) {
      const r = snap.robots.find((x) => x.id === id);
      if (!r) continue;
      label.setPosition(r.x, r.y - CHASSIS[this.chassisOf.get(id) ?? 'ASSAULT'].radius * 1.2 - 18);
      label.setAlpha(r.alive ? 1 : 0.32);
    }
  }

  private drawRobot(
    g: Phaser.GameObjects.Graphics,
    id: string,
    x: number,
    y: number,
    side: string,
    face: number,
    hpRatio: number,
    alive: boolean,
    shield: number,
    overdrive: number,
    slow: number,
    hp: number,
    maxHp: number,
  ): void {
    const chassis = this.chassisOf.get(id) ?? 'ASSAULT';
    const def = CHASSIS[chassis];
    const radius = def.radius * 1.2;
    const color = side === 'RED' ? 0xd8342a : 0x7f8b9e;
    const weapon = this.weaponOf.get(id) ?? 'laser';

    if (!alive) {
      g.lineStyle(2, 0x4a4a50, 0.9);
      g.beginPath();
      g.moveTo(x - radius * 0.6, y - radius * 0.6);
      g.lineTo(x + radius * 0.6, y + radius * 0.6);
      g.moveTo(x + radius * 0.6, y - radius * 0.6);
      g.lineTo(x - radius * 0.6, y + radius * 0.6);
      g.strokePath();
      return;
    }

    if (shield > 0) {
      g.lineStyle(1.5, 0xd8d6d0, 0.5);
      g.strokeCircle(x, y, radius + 8);
    }
    if (overdrive > 0) {
      g.lineStyle(1.5, 0xff6a3d, 0.55);
      g.strokeCircle(x, y, radius + 5);
    }
    if (slow > 0) {
      g.lineStyle(1, 0x5aa7ff, 0.5);
      g.strokeCircle(x, y, radius + 3);
    }

    g.fillStyle(0x121317, 1);
    g.lineStyle(2, color, 1);

    if (chassis === 'SCOUT') {
      const a = radius + 3;
      g.beginPath();
      g.moveTo(x + Math.cos(face) * a, y + Math.sin(face) * a);
      g.lineTo(x + Math.cos(face + 2.5) * a * 0.82, y + Math.sin(face + 2.5) * a * 0.82);
      g.lineTo(x + Math.cos(face - 2.5) * a * 0.82, y + Math.sin(face - 2.5) * a * 0.82);
      g.closePath();
      g.fillPath();
      g.strokePath();
    } else if (chassis === 'TANK') {
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      g.strokeRect(x - radius, y - radius, radius * 2, radius * 2);
      g.lineStyle(1, 0x3a3b40, 1);
      g.strokeRect(x - radius * 0.55, y - radius * 0.55, radius * 1.1, radius * 1.1);
    } else if (chassis === 'ARTILLERY') {
      g.fillCircle(x, y, radius);
      g.strokeCircle(x, y, radius);
      g.lineStyle(3, color, 0.85);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(face) * (radius + 10), y + Math.sin(face) * (radius + 10));
      g.strokePath();
    } else {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i + Math.PI / 6;
        pts.push([x + Math.cos(ang) * radius, y + Math.sin(ang) * radius]);
      }
      g.beginPath();
      g.moveTo(pts[0]?.[0] ?? x, pts[0]?.[1] ?? y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]?.[0] ?? x, pts[i]?.[1] ?? y);
      g.closePath();
      g.fillPath();
      g.strokePath();
    }

    g.lineStyle(2, WEAPON_COLOR[weapon], 0.9);
    g.beginPath();
    g.moveTo(x + Math.cos(face) * (radius * 0.2), y + Math.sin(face) * (radius * 0.2));
    g.lineTo(x + Math.cos(face) * (radius + 7), y + Math.sin(face) * (radius + 7));
    g.strokePath();

    const bw = 40;
    const by = y - radius - 12;
    g.fillStyle(0x000000, 0.6);
    g.fillRect(x - bw / 2, by, bw, 4);
    g.fillStyle(color, 1);
    g.fillRect(x - bw / 2, by, bw * Math.max(0, hpRatio), 4);
    if (hpRatio < 1) {
      g.fillStyle(0xffffff, 0.12);
      g.fillRect(x - bw / 2 + bw * Math.max(0, hpRatio), by, bw * (1 - Math.max(0, hpRatio)), 4);
    }
    if (hp <= 0) {
      g.lineStyle(1, 0x3a3b40, 1);
      g.strokeRect(x - bw / 2, by, bw, 4);
    }
    void maxHp;
  }
}
