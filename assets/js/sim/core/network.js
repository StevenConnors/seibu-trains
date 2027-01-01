import { compose, headingGap, invert, reverse, sampleRoute } from "./geometry.js";
import { PIECES, mirrored } from "./pieces.js";

export const JOIN_TOLERANCE = 3;
const JOIN_ANGLE = 1.5;

// Compile a layout into placed pieces and a rail graph.
export function compileLayout(layout) {
  const placed = [], tags = new Map(), chains = {};
  for (const chain of layout.chains) {
    let cursor;
    if (chain.start.from) {
      const [tag, connector] = chain.start.from.split(".");
      const source = tags.get(tag);
      if (!source) throw new Error(`Chain ${chain.id} starts from unknown piece ${tag}`);
      cursor = compose(source.connectors[connector], { x: chain.start.dx ?? 0, y: chain.start.dy ?? 0, h: 0 });
      cursor.z = source.z;
    } else cursor = { z: 0, ...chain.start };
    chains[chain.id] = [];
    for (const raw of chain.pieces) {
      const entry = typeof raw === "string" ? { p: raw } : raw;
      const source = PIECES[entry.p];
      if (!source) throw new Error(`Unknown piece ${entry.p}`);
      const def = entry.mirror ? mirrored(source) : source;
      const at = entry.at ?? "in", exit = entry.exit ?? (at === "in" ? "out" : "in");
      const pose = compose(cursor, invert(reverse(def.connectors[at])));
      const connectors = Object.fromEntries(Object.entries(def.connectors).map(([key, value]) => [key, compose(pose, value)]));
      const piece = { index: placed.length, item: entry.p, def, pose, z: cursor.z, connectors, chain: chain.id, tag: entry.tag };
      piece.edges = def.routes.map(route => {
        const local = sampleRoute(route);
        const length = local.at(-1).s;
        const [c0, c1] = def.cant ?? [0, 0];
        return {
          piece, route: route.id, from: route.from, to: route.to, length,
          points: local.map(point => ({
            ...compose(pose, point), z: cursor.z, s: point.s,
            cant: (c0 + (c1 - c0) * point.s / length) * Math.sign(def.angle ?? 0),
          })),
        };
      });
      placed.push(piece);
      chains[chain.id].push(piece);
      if (entry.tag) tags.set(entry.tag, piece);
      if (!connectors[exit]) throw new Error(`${entry.p} has no connector ${exit}`);
      cursor = { ...connectors[exit], z: cursor.z };
    }
  }
  const edges = placed.flatMap(piece => piece.edges);
  edges.forEach((edge, id) => { edge.id = id; });
  const ends = edges.flatMap(edge => [0, 1].map(end => {
    const point = end ? edge.points.at(-1) : edge.points[0];
    return { edge, end, x: point.x, y: point.y, z: point.z, h: end ? point.h : point.h + 180, links: [] };
  }));
  edges.forEach((edge, i) => { edge.ends = [ends[i * 2], ends[i * 2 + 1]]; });
  let worstGap = 0;
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j];
    if (a.edge.piece === b.edge.piece || Math.abs(a.z - b.z) > 1) continue;
    const gap = Math.hypot(a.x - b.x, a.y - b.y);
    if (gap > JOIN_TOLERANCE || headingGap(a.h, b.h + 180) > JOIN_ANGLE) continue;
    a.links.push(b); b.links.push(a);
    worstGap = Math.max(worstGap, gap);
  }
  const open = ends.filter(end => !end.links.length && !end.edge.piece.def.bumper);
  return { layout, pieces: placed, edges, chains, tags, open, worstGap };
}

// Samples the pose at distance s along an edge.
export function poseOnEdge(edge, s) {
  const { points, length } = edge;
  const t = Math.min(Math.max(s, 0), length);
  let low = 0, high = points.length - 1;
  while (high - low > 1) {
    const middle = low + high >> 1;
    if (points[middle].s <= t) low = middle; else high = middle;
  }
  const a = points[low], b = points[high], f = (t - a.s) / (b.s - a.s || 1);
  const mix = key => a[key] + (b[key] - a[key]) * f;
  return { x: mix("x"), y: mix("y"), z: mix("z"), h: mix("h"), cant: mix("cant") };
}

// The stretch of railway under a train. The front advances by `move`; every
// axle is found by its distance behind the front, so cars bend through curves.
export class RailPath {
  constructor(network, edge, s, direction, switches) {
    this.switches = switches;
    this.steps = [{ edge, direction }];
    this.front = direction > 0 ? s : edge.length - s;
  }
  follow({ edge, direction }, forward) {
    const end = edge.ends[(direction > 0) === forward ? 1 : 0];
    const links = end.links;
    if (!links.length) return null;
    const link = links.length === 1 ? links[0]
      : links.find(({ edge: next }) => next.route === (this.switches.get(next.piece.index) ?? "through")) ?? links[0];
    return { edge: link.edge, direction: (link.end === 0) === forward ? 1 : -1 };
  }
  // Returns the distance actually moved; less than asked means end of track.
  move(distance, trainLength) {
    this.front += distance;
    let total = this.steps.reduce((sum, step) => sum + step.edge.length, 0);
    while (this.front > total) {
      const next = this.follow(this.steps.at(-1), true);
      if (!next) { distance -= this.front - total; this.front = total; break; }
      this.steps.push(next); total += next.edge.length;
    }
    while (this.front - trainLength < 0) {
      const next = this.follow(this.steps[0], false);
      if (!next) { const over = trainLength - this.front; this.front += over; distance += over; break; }
      this.steps.unshift(next); this.front += next.edge.length;
    }
    while (this.steps.length > 1 && this.front - trainLength > this.steps[0].edge.length) {
      this.front -= this.steps.shift().edge.length;
    }
    return distance;
  }
  // Pose at `behind` mm from the front, heading in the direction of travel.
  at(behind) {
    let s = this.front - behind;
    for (let i = 0; i < this.steps.length; i++) {
      const { edge, direction } = this.steps[i];
      if (s <= edge.length || i === this.steps.length - 1) {
        const pose = poseOnEdge(edge, direction > 0 ? s : edge.length - s);
        return direction > 0 ? pose : { ...pose, h: pose.h + 180, cant: -pose.cant };
      }
      s -= edge.length;
    }
  }
  occupies(edge) { return this.steps.some(step => step.edge === edge); }
}
