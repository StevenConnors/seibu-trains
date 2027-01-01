// Plan geometry. Units are millimetres on the baseboard: x right, y up the plan,
// headings in degrees anticlockwise. World space is (x, height, -y).
export const TRACK_PITCH = 33;
const RAD = Math.PI / 180;
const STEP = 4;

export const straight = length => ({ type: "line", length });
// A positive angle turns left.
export const arc = (radius, angle) => ({ type: "arc", radius, angle });
// Smooth lateral shift, used by double-track widening pieces.
export const shift = (length, dy) => ({ type: "shift", length, dy });

export function compose(pose, local) {
  const c = Math.cos(pose.h * RAD), s = Math.sin(pose.h * RAD);
  return { x: pose.x + c * local.x - s * local.y, y: pose.y + s * local.x + c * local.y, h: pose.h + local.h };
}

export function invert(pose) {
  const c = Math.cos(pose.h * RAD), s = Math.sin(pose.h * RAD);
  return { x: -c * pose.x - s * pose.y, y: s * pose.x - c * pose.y, h: -pose.h };
}

export const reverse = pose => ({ ...pose, h: pose.h + 180 });
export const headingGap = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

// Samples { x, y, h, s } along a route in its piece's local frame.
export function sampleRoute({ start = { x: 0, y: 0, h: 0 }, prims }) {
  let pose = { ...start }, s = 0;
  const points = [{ ...pose, s }];
  for (const prim of prims) {
    const length = prim.type === "arc" ? prim.radius * Math.abs(prim.angle) * RAD : prim.length;
    const count = Math.max(1, Math.ceil(length / STEP));
    let previous = { x: 0, y: 0 };
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      let local;
      if (prim.type === "line") local = { x: prim.length * t, y: 0, h: 0 };
      else if (prim.type === "arc") {
        const side = Math.sign(prim.angle), a = Math.abs(prim.angle) * t * RAD;
        local = { x: prim.radius * Math.sin(a), y: side * prim.radius * (1 - Math.cos(a)), h: prim.angle * t };
      } else {
        const y = prim.dy * (t * t * t * (t * (t * 6 - 15) + 10));
        const slope = prim.dy * 30 * t * t * (t - 1) * (t - 1) / prim.length;
        local = { x: prim.length * t, y, h: Math.atan(slope) / RAD };
      }
      s += prim.type === "shift" ? Math.hypot(local.x - previous.x, local.y - previous.y) : length / count;
      previous = local;
      points.push({ ...compose(pose, local), s });
    }
    pose = { ...points.at(-1) };
  }
  return points;
}
