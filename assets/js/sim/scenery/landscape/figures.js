import * as THREE from "three";
import { GLASS, GLOSS, LAMP, MATTE, METAL, PAINT, RUBBER } from "./util.js";
import { SIGN, signCell } from "./textures.js";

// 1:150 figures and vehicles, drawn into a Kit at its current pose, facing +x.
const SKIN = [0xd9ab86, 0xc99670, 0xe2b896], HAIR = [0x17120f, 0x241a14, 0x3a2a1e, 0x8b8a88], TOPS = [0x1f2a3d, 0x2f3133, 0xe5e2d9, 0x7c2b2b, 0x55694a, 0xb8a98a, 0x3f5f86, 0xc98a3a, 0x8b6f8f, 0xd8d8dc, 0x2a4a44, 0xb54d4d], LEGS = [0x1b1d22, 0x2b3550, 0x3b3a38, 0x8a7a62, 0x22242a, 0x4a5568];
export function addPerson(kit, rng, pose = "stand") {
  const child = rng() < .09, k = (child ? .68 : 1) * rng.range(.93, 1.05), skin = rng.pick(SKIN), hair = rng.pick(HAIR), top = rng.pick(TOPS), legs = rng.pick(LEGS), skirt = pose !== "sit" && rng() < .24, phase = pose === "walk" ? rng.range(.9, 1.5) * (rng() < .5 ? -1 : 1) : .12;
  const P = (x, y, z) => [x * k, y * k, z * k], limb = (a, b, r0, r1, tint, sides = 4) => kit.tube(P(...a), P(...b), r0 * k, r1 * k, tint, MATTE, sides, true);
  const sit = pose === "sit", hip = sit ? 3 : 5.5, lean = pose === "bend" ? 2.7 : pose === "walk" ? .25 : 0, shoulder = [lean, hip + (pose === "bend" ? 2.5 : 3.7), 0];
  for (const s of [-1, 1]) {
    const z = s * .52, x = s * phase;
    if (sit) { limb([0, hip, z], [2.5, hip - .1, z], .58, .46, legs); limb([2.5, hip - .1, z], [2.6, .4, z], .44, .34, legs); kit.box(3 * k, .25 * k, z * k, 1.4 * k, .5 * k, .6 * k, 0x1a1816, PAINT); }
    else { const knee = [x * .55 + .15, 2.8, z]; limb([0, hip, z * .85], knee, .6, .45, skirt ? skin : legs); limb(knee, [x, .4, z], .44, .3, skirt ? skin : legs); kit.box((x + .28) * k, .24 * k, z * k, 1.35 * k, .46 * k, .56 * k, rng() < .5 ? 0x1a1816 : 0xd6d3cc, PAINT); }
    const swing = -x * .9, elbow = [shoulder[0] + swing * .5 - .1, shoulder[1] - 1.7, s * 1.28], phone = pose === "stand" && s > 0 && rng() < .4, hand = phone ? [elbow[0] + 1.5, elbow[1] + .55, .35] : [shoulder[0] + swing + .25, shoulder[1] - 3.3, s * 1.2];
    limb([shoulder[0], shoulder[1] - .25, s * 1.02], elbow, .42, .34, top, 4); limb(elbow, hand, .33, .24, rng() < .7 ? top : skin, 4); kit.ball(hand[0] * k, hand[1] * k, hand[2] * k, .28 * k, .3 * k, .25 * k, skin, MATTE, 2, 4);
    if (s < 0 && rng() < .35) { kit.box(hand[0] * k, (hand[1] - 1.1) * k, hand[2] * k, 1.5 * k, 1.3 * k, .55 * k, rng.pick([0x2a211b, 0x7d5a38, 0xc8c2b4]), PAINT); }
  }
  if (skirt) limb([.05, 3.1, 0], [0, hip + .2, 0], 1.2, .74, rng.pick(LEGS.concat(TOPS)), 8);
  // Torso: an oval taper, wider at the shoulders.
  const waist = [0, hip - .1, 0], m = new THREE.Matrix4().makeScale(.72, 1, 1); kit.within(m, () => { kit.tube(P(waist[0] / .72, waist[1], 0), P(shoulder[0] * .6 / .72, (waist[1] + shoulder[1]) / 2, 0), .92 * k, 1.02 * k, top, MATTE, 8); kit.tube(P(shoulder[0] * .6 / .72, (waist[1] + shoulder[1]) / 2, 0), P(shoulder[0] / .72, shoulder[1], 0), 1.02 * k, .8 * k, top, MATTE, 8, true); });
  const head = [shoulder[0] + (pose === "bend" ? .8 : .12), shoulder[1] + 1.35, 0]; limb([shoulder[0], shoulder[1] - .1, 0], head, .34, .32, skin, 5);
  kit.ball(head[0] * k, head[1] * k, 0, .74 * k, .9 * k, .66 * k, skin, MATTE, 4, 6); kit.ball((head[0] - .14) * k, (head[1] + .14) * k, 0, .78 * k, .94 * k, .74 * k, rng() < .14 ? rng.pick(TOPS) : hair, [.6, 0, 0], 3, 6, .46);
  if (!sit && rng() < .28) kit.box((shoulder[0] - 1.05) * k, (shoulder[1] - 1.25) * k, 0, .9 * k, 2.3 * k, 1.6 * k, rng.pick([0x1d2024, 0x4b3a2c, 0x6d2d33]), MATTE, .86);
  return { k, top, legs, hair };
}

export function addBicycle(kit, rng) {
  const tint = rng.pick([0xb8bcc0, 0x24282c, 0x8c2430, 0x2f5a86, 0xd6d2c6, 0x3d6a4c]), wheel = x => { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, b = (i + 1) / 10 * 6.283, r = 2.1; kit.tube([x + Math.cos(a) * r, 2.1 + Math.sin(a) * r, 0], [x + Math.cos(b) * r, 2.1 + Math.sin(b) * r, 0], .17, .17, 0x1a1a1a, RUBBER, 3); } for (let i = 0; i < 4; i++) { const a = i * .785; kit.tube([x - Math.cos(a) * 2, 2.1 - Math.sin(a) * 2, 0], [x + Math.cos(a) * 2, 2.1 + Math.sin(a) * 2, 0], .05, .05, 0xaaaaaa, METAL, 3); } };
  wheel(-3.6); wheel(3.6); const t = (a, b, r = .2, c = tint, s = PAINT) => kit.tube([...a, 0], [...b, 0], r, r, c, s, 4);
  t([-3.6, 2.1], [-.6, 2]); t([-3.6, 2.1], [-1.3, 5.1]); t([-.6, 2], [-1.5, 6]); t([-.6, 2], [2.7, 4.6]); t([-1.2, 4.6], [2.6, 5]); t([3.6, 2.1], [2.5, 6.8]);
  kit.box(-1.6, 6.2, 0, 1.8, .5, 1, 0x1c1a19, RUBBER); kit.tube([2.3, 7, -1.9], [2.3, 7, 1.9], .18, .18, 0x999999, METAL, 4); if (rng() < .75) { kit.box(4, 5.9, 0, 2, 1.7, 2.3, 0x8f8a80, GALV, 1.15); } kit.box(-3.8, 4.5, 0, 2.5, .2, 1.1, 0x444444, PAINT);
}
const GALV = [.5, .6, 0];

const CAR = [0xe9eaea, 0xd9dbdc, 0x9ea3a6, 0x17181a, 0x22252b, 0x24405f, 0x7e1d20, 0x5f6a62, 0xb7a98d], KEI = [0xe9eaea, 0xcfd9d4, 0x8fb0b8, 0xd5b9a2, 0x3c4a52, 0xb9c37e, 0x8a5a4a];
// Stations along the body: [x, half width, sill, belt, roof, roof half width, glazed]. Glass fills
// belt to roof between glazed stations; a windscreen appears where the roof height changes.
function shell(kit, stations, tint) {
  const ring = ([x, w, sill, belt, roof, rw]) => { const open = roof > belt + .2, r = open ? roof : belt + .02, q = open ? rw : w * .9; return [[sill, w * .94], [sill + .7, w], [(sill + belt) / 2 + .4, w * 1.01], [belt - .35, w * .99], [belt, w * .955], [r - .45, q * 1.03], [r - .12, q * .93], [r, q * .6]].map(([y, z]) => [x, y, z]); };
  for (let i = 1; i < stations.length; i++) {
    const A = stations[i - 1], B = stations[i], a = ring(A), b = ring(B), cabin = A[4] > A[3] + .2 && B[4] > B[3] + .2, screen = !cabin && (A[4] > A[3] + .2 || B[4] > B[3] + .2);
    for (let k = 0; k < 7; k++) {
      const glass = k === 4 && (cabin ? A[6] && B[6] : screen) || screen && k > 3;
      for (const s of [1, -1]) { const p = [a[k], b[k], b[k + 1], a[k + 1]].map(([x, y, z]) => [x, y, z * s]); if (s < 0) p.reverse(); kit.quad(...p, glass ? 0x10161a : tint, glass ? GLASS : GLOSS); }
    }
    const p = [a[7], b[7], b[7], a[7]].map(([x, y, z], n) => [x, y, n < 2 ? z : -z]); kit.quad(...p, screen ? 0x10161a : tint, screen ? GLASS : GLOSS);
  }
  for (const [s, dir] of [[stations[0], -1], [stations.at(-1), 1]]) { const r = ring(s); for (let k = 0; k < 7; k++) { const q = [[...r[k]], [r[k][0], r[k][1], -r[k][2]], [r[k + 1][0], r[k + 1][1], -r[k + 1][2]], [...r[k + 1]]]; if (dir < 0) q.reverse(); const glass = k === 4 && s[4] > s[3] + .2; kit.quad(...q, glass ? 0x10161a : tint, glass ? GLASS : GLOSS); } }
}
const wheel = (kit, x, z, r, w = 1.3) => { const s = Math.sign(z); kit.tube([x, r, z - s * w], [x, r, z], r, r, 0x161616, RUBBER, 14, true); kit.tube([x, r, z], [x, r, z + s * .06], r * .66, r * .6, 0xa9adb0, METAL, 10, true); kit.tube([x, r, z + s * .06], [x, r, z + s * .1], r * .22, r * .2, 0x55585a, METAL, 6, true); };

export const VEHICLE_LENGTH = { sedan: 30, taxi: 30, wagon: 29, van: 31, kei: 22.6, keitruck: 22.6, truck: 40, bus: 70, post: 22.6 };
export function addVehicle(kit, type, rng, paint) {
  const lamp = (x, y, z, w, h, front) => kit.box(x, y, z, .5, h, w, front ? 0xfdf6e0 : 0xb01818, [.15, 0, front ? LAMP.head : LAMP.tail]), plate = (x, y, dir, yellow) => { const c = signCell(SIGN.plate); dir > 0 ? kit.quad([x, y - .55, 1.1], [x, y - .55, -1.1], [x, y + .55, -1.1], [x, y + .55, 1.1], yellow ? 0xf2c832 : 0xffffff, PAINT, c) : kit.quad([x, y - .55, -1.1], [x, y - .55, 1.1], [x, y + .55, 1.1], [x, y + .55, -1.1], yellow ? 0xf2c832 : 0xffffff, PAINT, c); };
  const trim = (L, w, front = 2.2) => { for (const s of [-1, 1]) { lamp(L / 2 - .35, front + 1.9, s * (w - 1.3), 1.9, .95, true); lamp(-L / 2 + .3, front + 2.1, s * (w - .9), 1.3, 1.3, false); } kit.box(L / 2 - .05, front + .2, 0, .25, 1.1, w * 1.1, 0x191b1d, PAINT); kit.box(L / 2 - .1, front + 1.9, 0, .25, .6, w * .9, 0x2a2d30, METAL); plate(L / 2 + .12, front - .2, 1); plate(-L / 2 - .1, front + 1, -1); kit.box(0, 1.5, 0, L * .9, 1, w * 1.7, 0x141414, RUBBER); };
  const mirrors = (x, y, w, tint) => { for (const s of [-1, 1]) kit.box(x, y, s * (w + .7), .7, .9, 1, tint, GLOSS, .8); };
  const wheels = (a, b, w, r = 2.15) => { for (const x of [a, b]) for (const s of [-1, 1]) wheel(kit, x, s * (w + .03), r); };
  if (type === "sedan" || type === "taxi" || type === "wagon") {
    const c = paint ?? (type === "taxi" ? 0x14161b : rng.pick(CAR)), w = 5.75, r = 9.7, long = type === "wagon";
    shell(kit, [[-15, 4.9, 2.4, 6.2, 6.2, 4, 0], [-14.2, 5.5, 1.7, 6.5, 6.5, 4, 0], long ? [-13.2, 5.7, 1.6, 6.6, 6.6, 4, 0] : [-10.8, 5.7, 1.6, 6.6, 6.6, 4, 0], long ? [-11.4, w, 1.6, 6.5, r - .3, 4.3, 1] : [-6.4, w, 1.6, 6.5, r - .2, 4.3, 1], [-1.2, w, 1.6, 6.4, r, 4.45, 1], [-.6, w, 1.6, 6.4, r, 4.45, 0], [.1, w, 1.6, 6.4, r, 4.45, 1], [3.4, w, 1.6, 6.3, r - .35, 4.3, 1], [8.4, 5.7, 1.6, 6.1, 6.1, 4, 0], [13.3, 5.4, 1.7, 5.2, 5.2, 4, 0], [15, 4.6, 2.4, 4.5, 4.5, 4, 0]], c);
    wheels(-9, 9.2, w); trim(30, 5.4); mirrors(5, 6.6, w, c); if (type === "taxi") { kit.box(.5, r + .7, 0, 1.3, 1.4, 4, 0xf0f4ff, [.3, 0, LAMP.glow]); const t = signCell(SIGN.taxi); kit.quad([1.2, r + .1, 1.9], [1.2, r + .1, -1.9], [1.2, r + 1.4, -1.9], [1.2, r + 1.4, 1.9], 0xffffff, [.3, 0, LAMP.glow], t); for (const s of [-1, 1]) kit.box(-1, 4.6, s * 5.83, 20, .7, .08, 0xe0a020, PAINT); }
  } else if (type === "van" || type === "kei" || type === "post") {
    const kei = type !== "van", L = kei ? 22.4 : 31.2, w = kei ? 4.8 : 5.9, r = kei ? 11.4 : 12.8, c = paint ?? (type === "post" ? 0xc22a1e : rng.pick(kei ? KEI : CAR)), h = L / 2, belt = kei ? 6.6 : 7.2;
    shell(kit, [[-h, w * .93, 2, belt, r - .7, w * .76, 0], [-h + .8, w, 1.6, belt, r - .1, w * .8, 1], [-h * .36, w, 1.6, belt, r, w * .82, 1], [-h * .36 + .6, w, 1.6, belt, r, w * .82, 0], [-h * .3 + .7, w, 1.6, belt, r, w * .82, 1], [h * .22, w, 1.6, belt, r, w * .8, 1], [h * .22 + .6, w, 1.6, belt, r - .05, w * .8, 0], [h * .26 + .6, w, 1.6, belt - .1, r - .1, w * .79, 1], [h * .48, w, 1.6, belt - .2, r - .5, w * .76, 1], [h * .8, w * .97, 1.6, belt - .8, belt - .8, 4, 0], [h - .5, w * .92, 1.9, 5, 5, 4, 0], [h, w * .82, 2.4, 4.3, 4.3, 3.5, 0]], c);
    wheels(-h * .6, h * .62, w, kei ? 1.9 : 2.2); trim(L, w * .95); mirrors(h * .5, belt + .3, w, c); if (!kei && rng() < .6) { for (const s of [-1, 1]) kit.box(-5, 9.6, s * 5.55, 12, 1.4, .1, 0x2b7a4b, PAINT); }
  } else if (type === "keitruck" || type === "truck") {
    const big = type === "truck", L = big ? 40 : 22.4, h = L / 2, w = big ? 6.8 : 4.8, cab = big ? 11.5 : 7.6, r = big ? 14.5 : 11.3, c = paint ?? 0xe9eaea, y0 = big ? 5 : 3.6;
    shell(kit, [[h - cab, w, 2, r * .58, r - .2, w * .88, 0], [h - cab + .8, w, 2, r * .58, r, w * .88, 1], [h - 3, w, 2, r * .56, r - .1, w * .86, 1], [h - .7, w * .98, 1.9, r * .52, r * .52, 4, 0], [h, w * .9, 2.2, r * .47, r * .47, 4, 0]], c); trim(L, w * .95); mirrors(h - 2, r * .68, w + .4, 0x222222);
    const bed = L - cab - .6, bx = -h + bed / 2; kit.box(bx, y0 - .8, 0, bed, 1, w * 1.5, 0x26292b, PAINT);
    if (big) { kit.box(bx, 12.2, 0, bed, 14.4, w * 2 + .6, 0xe6e7e3, PAINT, .992); for (const s of [-1, 1]) { kit.box(bx, 11, s * (w + .33), bed * .7, 2.6, .08, 0x2a5f9e, PAINT); } kit.box(-h - .05, 12.2, 0, .15, 13, .2, 0x777777, METAL); }
    else { kit.box(bx, y0, 0, bed, .5, w * 2, c, PAINT); for (const s of [-1, 1]) kit.box(bx, y0 + 1.2, s * (w - .15), bed, 2, .3, c, PAINT); for (const x of [-h + .15, h - cab - .8]) kit.box(x, y0 + 1.2, 0, .3, 2, w * 2, c, PAINT); for (let i = 0; i < 6; i++) kit.box(-h + 2.4 + i % 3 * 3.6, y0 + 1.5 + .2 * (i % 2), i < 3 ? -2.1 : 2.1, 3, 2.3, 3.6, [0x9b7b4b, 0x4a7a4a, 0x8a8f94][i % 3], MATTE); }
    wheels(-h * .55, h * .62, w, big ? 2.7 : 1.9);
  } else if (type === "bus") {
    const L = 70, h = 35, w = 8.3, r = 19.6, c = 0xe8e6da, s0 = [];
    for (let x = -h + 1; x < h - 1; x += 7.4) s0.push([x, w, 2, 8.4, r, w * .94, 1], [x + 6.6, w, 2, 8.4, r, w * .94, 1]); shell(kit, [[-h, w * .97, 2.4, 8.4, r - .7, w * .9, 0], ...s0.flatMap((s, i) => i % 2 ? [s, [s[0] + .02, ...s.slice(1, 6), 0]] : [[s[0] - .02, ...s.slice(1, 6), 0], s]), [h - .6, w, 2.2, 7.4, r - .1, w * .93, 1], [h, w * .97, 2.4, 7.2, r - .6, w * .9, 0]], c);
    for (const s of [-1, 1]) { kit.box(0, 4.2, s * (w + .06), L - 1, 2, .14, 0x2b6fb3, PAINT); kit.box(0, 6.4, s * (w + .06), L - 1, .6, .14, 0xd0402c, PAINT); lamp(h + .05, 4.3, s * 6.4, 2, 1.4, true); lamp(-h - .05, 5.4, s * 7, 1.2, 2.2, false); kit.box(h - .5, 14, s * (w + 1.5), .7, 3, 1.4, 0x1c1e20, PAINT); }
    for (const x of [-9, 21]) { kit.box(x, 10, -(w + .04), 7.4, 15.6, .18, 0x11171b, GLASS); kit.box(x, 10, -(w + .1), .3, 15.6, .14, 0xbfc3c2, METAL); } kit.box(h + .05, 17.6, 0, .2, 2.4, 11, 0xffa63a, [.3, 0, LAMP.glow]); kit.box(-8, r + .8, 0, 20, 1.6, 10, 0xd6d6cf, PAINT, .9); plate(h + .15, 2.9, 1); plate(-h - .15, 3.6, -1); kit.box(0, 1.7, 0, L * .94, 1, 15, 0x141414, RUBBER); wheels(-20, 15, w, 3.3);
  }
}
