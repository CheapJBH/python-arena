import type { MapDef, MapId, Rect, Side } from './types';

export const MAPS: Record<MapId, MapDef> = {
  INDUSTRIAL: {
    id: 'INDUSTRIAL',
    name: '工业区',
    width: 960,
    height: 600,
    desc: '装箱与管道交错，掩体密集，近身缠斗多',
    obstacles: [
      { x: 400, y: 90, w: 150, h: 150 },
      { x: 400, y: 360, w: 150, h: 150 },
      { x: 200, y: 260, w: 70, h: 90 },
      { x: 690, y: 260, w: 70, h: 90 },
      { x: 60, y: 40, w: 60, h: 60 },
      { x: 840, y: 500, w: 60, h: 60 },
    ],
  },
  WASTELAND: {
    id: 'WASTELAND',
    name: '荒原',
    width: 960,
    height: 600,
    desc: '开阔地形，射界良好，远程单位占优',
    obstacles: [
      { x: 440, y: 250, w: 80, h: 80 },
      { x: 240, y: 120, w: 90, h: 40 },
      { x: 630, y: 440, w: 90, h: 40 },
      { x: 250, y: 450, w: 70, h: 70 },
      { x: 640, y: 80, w: 70, h: 70 },
    ],
  },
  NEON_CITY: {
    id: 'NEON_CITY',
    name: '霓虹城',
    width: 960,
    height: 600,
    desc: '楼体分割出窄巷，转角遭遇战频繁',
    obstacles: [
      { x: 300, y: 0, w: 90, h: 220 },
      { x: 570, y: 380, w: 90, h: 220 },
      { x: 300, y: 420, w: 90, h: 180 },
      { x: 570, y: 0, w: 90, h: 180 },
      { x: 440, y: 270, w: 80, h: 60 },
    ],
  },
  TEST_FACILITY: {
    id: 'TEST_FACILITY',
    name: '测试场',
    width: 960,
    height: 600,
    desc: '完全对称的测试场地，变量最少',
    obstacles: [
      { x: 430, y: 60, w: 100, h: 100 },
      { x: 430, y: 440, w: 100, h: 100 },
      { x: 180, y: 240, w: 110, h: 120 },
      { x: 670, y: 240, w: 110, h: 120 },
    ],
  },
};

export const MAP_IDS: MapId[] = ['INDUSTRIAL', 'WASTELAND', 'NEON_CITY', 'TEST_FACILITY'];

export function spawnPoint(map: MapDef, side: Side, index: number, total: number): { x: number; y: number } {
  const rows = Math.max(total, 1);
  const y = (map.height * (index + 1)) / (rows + 1);
  const x = side === 'RED' ? 80 : map.width - 80;
  return { x, y };
}

export function pointInRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

export function circleRect(x: number, y: number, radius: number, r: Rect): boolean {
  const cx = Math.max(r.x, Math.min(x, r.x + r.w));
  const cy = Math.max(r.y, Math.min(y, r.y + r.h));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < radius * radius;
}
