import * as THREE from "three";
import { RailPath, poseOnEdge } from "../core/network.js";
import { at, edgeFrame, frameAt, rgb, v3 } from "./geo.js";

// Follows each running train round its route to learn the usual direction of every
// edge, then places a signal at the entry to straight blocks about 600 mm apart.
export function planSignals(network) {
  const signals = [], seen = new Set();
  for (const spec of network.layout.trains) {
    if (spec.parked) continue;
    const piece = network.chains[spec.at.chain][spec.at.piece], first = piece.edges.find(e => e.route === spec.at.route);
    const path = new RailPath(network, first, 1, spec.direction, new Map());
    let step = { edge: first, direction: spec.direction }, run = 1e3;
    while (step && !seen.has(step.edge)) {
      const { edge, direction } = step; seen.add(edge);
      if (run > 620 && edge.piece.def.kind === "straight" && edge.piece.def.deck !== "truss" && edge.length > 100) {
        const s = direction > 0 ? 12 : edge.length - 12, pose = poseOnEdge(edge, s);
        const under = edge.piece.z < 20 && network.edges.some(e => e.piece.z > 20 && e.points.some(p => Math.hypot(p.x - pose.x, p.y - pose.y) < 60));
        if (!under) { signals.push({ edgeId: edge.id, direction, s, x: pose.x, y: pose.y, z: pose.z, h: pose.h + (direction > 0 ? 0 : 180), aspect: "green" }); run = 0; }
      }
      run += edge.length; step = path.follow(step, true);
    }
  }
  return signals;
}

export function buildSignals(network, signals, out, material) {
  const lampPlaces = [], { plastic, metal } = out;
  for (const signal of signals) {
    const edge = network.edges[signal.edgeId], f = frameAt({ x: signal.x, y: signal.y, z: signal.z, h: signal.h });
    const tracks = edge.piece.edges, other = tracks.find(e => e !== edge);
    let side = -1; if (other) side = poseToSide(f, poseOnEdge(other, signal.s)) > 0 ? -1 : 1;
    else { const near = network.edges.filter(e => e.piece !== edge.piece && Math.abs(e.piece.z - signal.z) < 2).flatMap(e => e.points).map(p => poseToSide(f, p)).filter(d => d !== null && Math.abs(d) < 90); if (near.length) side = near.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a) > 0 ? -1 : 1; }
    const lat = side * 14.3, foot = signal.z > 20 ? -5.3 : -7;
    metal.color = rgb(0x8f9496); metal.tube([at(f, lat, foot), at(f, lat, 29)], .55, 8); metal.box(f, [0, foot + .9, lat], [3, 1.8, 3]);
    for (const q of [-.5, .5]) metal.beam(at(f, lat + q, foot + 1.5, 1.4), at(f, lat + q, 20, 1.4), .16, .16);
    for (let y = foot + 3; y < 20; y += 2.1) metal.beam(at(f, lat - .5, y, 1.4), at(f, lat + .5, y, 1.4), .14, .14);
    metal.beam(at(f, lat - 2, 19.6, 1), at(f, lat + 2, 19.6, 1), 2.6, .25);
    // rounded black target with hooded lenses, facing the approaching train
    plastic.color = rgb(0x141515);
    plastic.box(f, [-.9, 25, lat], [.5, 9, 4.2]);
    for (const end of [20.5, 29.5]) plastic.tube([at(f, lat, end, -1.15), at(f, lat, end, -.65)], 2.1, 16);
    plastic.box(f, [-.1, 25, lat], [1.5, 8.4, 2.5]);
    for (const [i, y] of [28.2, 25, 21.8].entries()) {
      const rim = (k, r, along) => { const a = -.25 + k / 8 * (Math.PI + .5); return at(f, lat + Math.cos(a) * r, y + Math.sin(a) * r, along); };
      for (let k = 0; k < 8; k++) { const reach = -2 + Math.abs(k - 3.5) * .17; for (const r of [1.02, 1.14]) plastic.quad(rim(k, r, -.84), rim(k + 1, r, -.84), rim(k + 1, r, reach), rim(k, r, reach), rim(k + .5, 1, 0).sub(at(f, lat, y, 0)).multiplyScalar(r > 1.1 ? 1 : -1).normalize()); plastic.quad(rim(k, 1.02, reach), rim(k + 1, 1.02, reach), rim(k + 1, 1.14, reach), rim(k, 1.14, reach), f.t.clone().negate()); }
      lampPlaces.push({ signal, aspect: ["green", "yellow", "red"][i], p: at(f, lat, y, -.9), n: f.t.clone().negate() });
    }
    signal.lat = lat;
  }
  const disc = new THREE.CircleGeometry(.86, 14), mesh = new THREE.InstancedMesh(disc, material, Math.max(1, lampPlaces.length));
  mesh.count = lampPlaces.length;
  const colors = { green: new THREE.Color(.1, 2.6, 1.5), yellow: new THREE.Color(3.2, 1.7, .12), red: new THREE.Color(3.4, .12, .06) }, off = { green: new THREE.Color(.012, .04, .03), yellow: new THREE.Color(.045, .03, .008), red: new THREE.Color(.05, .01, .008) };
  lampPlaces.forEach(({ p, n }, i) => mesh.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n), v3(1, 1, 1))));
  const refresh = () => { lampPlaces.forEach(({ signal, aspect }, i) => mesh.setColorAt(i, (signal.aspect === aspect ? colors : off)[aspect])); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
  refresh();
  return { mesh, set(edgeId, aspect) { let hit = false; for (const s of signals) if (s.edgeId === edgeId && s.aspect !== aspect) { s.aspect = aspect; hit = true; } if (hit) refresh(); } };
}
function poseToSide(f, p) { const d = v3(p.x, f.p.y, -p.y).sub(f.p); return Math.abs(d.dot(f.t)) > 8 ? null : d.dot(f.l); }
