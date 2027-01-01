// The apartment room in world millimetres. The window wall (x0) faces south, west is -z.
export const GROUND = -7;
export const ROOM = { x0: -2150, x1: 2250, z0: -1650, z1: 2450, floor: -430, ceiling: 1990 };
export const WINDOW = { z0: -1400, z1: 2200, y0: -330, y1: 1830, panes: 4, mullion: 24, rail: 1430, railHalf: 20 };
export const LANTERN = { x: 1960, y: 330, z: -1340, r: 185 };
export const DESK_LAMP = { x: 2010, y: 190, z: 320 };
export const TABLE_TOP = -27.6;
export const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
export function random(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
