import * as THREE from "three";
import { SITES } from "../scenery/sites.js";
import { breathe } from "../pace.js";
import { Geo, edgeFrame, matrixOf, v3 } from "./geo.js";
import { createMaterials } from "./materials.js";
import { buildBumper, buildFeeder, buildTurnout, clipGeometry, collectStones, collectTies, extended, groundBed, joinerGeometry, RAIL, straightRails, tieGeometry } from "./permanent-way.js";
import { buildGirders, buildPier, buildTruss, buildViaduct, planPiers } from "./elevated.js";
import { buildMast, buildWires, planMasts } from "./catenary.js";
import { buildSignals, planSignals } from "./signals.js";

const CELL = 320;

// Builds every rail-system object for a compiled layout: rails, sleepers,
// roadbed, turnouts, bumpers, viaducts, bridges, piers, catenary and signals.
// Returns { group, update, dispose, signals, setSignal(edgeId, "red"|"yellow"|"green"),
// setCatenary(bool), piers, masts }.
export async function createTrack(ctx, network) {
  const group = new THREE.Group(); group.name = "track";
  const materials = await createMaterials(), site = SITES[ctx.sim?.layoutId];
  const out = {
    group, bed: new Geo({ aTie: 3 }), deck: new Geo({ aTie: 3 }), rail: new Geo({ aSide: 4 }), solid: new Geo(), silver: new Geo(),
    plastic: new Geo(), metal: new Geo(), mast: new Geo(), wire: new Geo({ aRun: 4 }),
  };
  const cells = new Map();
  const place = (kind, matrix, shade = 1) => {
    const e = matrix.elements, key = `${kind}:${Math.floor(e[12] / CELL)}:${Math.floor(e[14] / CELL)}`;
    if (!cells.has(key)) cells.set(key, { kind, items: [] });
    cells.get(key).items.push({ matrix, shade });
  };
  out.tie = (kind, matrix, shade) => place(kind, matrix, shade);
  const turnouts = [], lamps = [];
  for (const source of network.pieces) {
    await breathe();
    const { def } = source, piece = def.bumper ? extended(source) : source;
    if (def.kind === "turnout") { turnouts.push(buildTurnout(piece, out, materials)); collectStones(piece, place); continue; }
    for (const edge of piece.edges) straightRails(out.rail, edge, def.kind === "straight");
    collectTies(piece, place);
    if (def.deck === "ground") {
      const beds = def.kind === "crossing" ? piece.edges.map(edge => ({ ...piece, edges: [edge] })) : [def.kind === "crossover" ? { ...piece, edges: piece.edges.slice(0, 2) } : piece];
      for (const bed of beds) groundBed(out.bed, bed, piece.index * 131 + 17);
    }
    else if (def.deck === "truss") buildTruss(piece, out);
    else if (def.deck === "viaduct") buildViaduct(piece, out);
    else buildGirders(piece, out);
    if (def.deck === "ground" && def.kind !== "crossing") collectStones(piece, place);
    if (def.bumper) buildBumper(piece, out, lamps);
    if (def.feeder) buildFeeder(piece, out);
  }
  for (const edge of network.edges) for (const end of edge.ends) for (const link of end.links) {
    if (link.edge.id < edge.id) continue;
    const f = edgeFrame(edge, end.end ? edge.length : 0);
    for (const side of [-RAIL, RAIL]) place("joiner", matrixOf(f, side, 0), 1);
  }
  const { piers, skipped } = planPiers(network, site);
  for (const pier of piers) { await breathe(); buildPier(pier, out); }
  const masts = planMasts(network, site);
  for (const mast of masts.masts) { await breathe(); buildMast(mast, out); }
  buildWires(network, masts, out.wire);
  const signals = planSignals(network), lights = buildSignals(network, signals, out, materials.lamp);
  group.add(lights.mesh);

  const overhead = new THREE.Group(); group.add(overhead);
  for (const [name, material, cast, parent] of [["bed", materials.bed, false], ["deck", materials.deck, true], ["rail", materials.rail, false], ["solid", materials.solid, true], ["silver", materials.silver, true], ["plastic", materials.plastic, true], ["metal", materials.metal, true], ["mast", materials.metal, true, overhead], ["wire", materials.wire, false, overhead]]) {
    if (out[name].empty) continue;
    await breathe();
    const mesh = new THREE.Mesh(out[name].build(), material); mesh.name = `track-${name}`;
    mesh.castShadow = cast; mesh.receiveShadow = name !== "wire"; if (name === "wire") { mesh.renderOrder = 5; mesh.frustumCulled = false; }
    (parent ?? group).add(mesh); out[name] = null;
  }

  if (lamps.length) {
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16), materials.lamp, lamps.length);
    lamps.forEach(({ p, r, color, n }, i) => { mesh.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n), v3(r, r, r))); mesh.setColorAt(i, new THREE.Color(color).multiplyScalar(2.2)); });
    group.add(mesh);
  }

  const shapes = { joiner: [joinerGeometry()], timber: [tieGeometry("timber")], clip: [clipGeometry()], stone: [new THREE.IcosahedronGeometry(1, 0)] };
  const surface = { joiner: materials.plastic, stone: materials.stone };
  for (const kind of ["wood", "concrete", "slab"]) shapes[kind] = [tieGeometry(kind, true), tieGeometry(kind, false)];
  const chunks = [...cells.values()].map(({ kind, items }) => {
    const mesh = new THREE.InstancedMesh(shapes[kind][0], surface[kind] ?? materials.sleeper, items.length), tint = new THREE.Color();
    items.forEach(({ matrix, shade }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tint.setScalar(shade)); });
    mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.name = `track-${kind}`; group.add(mesh);
    return { mesh, kind, sphere: mesh.boundingSphere };
  });

  cells.clear();

  const size = new THREE.Vector2(), eye = new THREE.Vector3();
  const track = {
    group, signals, piers, skippedPiers: skipped, masts: masts.masts,
    setSignal: lights.set,
    setCatenary(on) { overhead.visible = Boolean(on); },
    update(dt, state) {
      ctx.renderer.getDrawingBufferSize(size); materials.uniforms.uHeight.value = size.y;
      // pixels per millimetre at one millimetre away, so zoom and resolution both count
      const scale = size.y / (2 * Math.tan(ctx.camera.fov * Math.PI / 360));
      ctx.camera.getWorldPosition(eye);
      for (const { mesh, kind, sphere } of chunks) {
        const px = scale / Math.max(20, eye.distanceTo(sphere.center) - sphere.radius);
        mesh.visible = px > ({ joiner: 2.2, clip: 2.6, stone: 3.6 }[kind] ?? 1.35);
        if (mesh.visible && shapes[kind].length > 1) mesh.geometry = shapes[kind][px > 3.2 ? 0 : 1];
      }
      for (const turnout of turnouts) turnout.update(dt, state?.switches);
    },
    dispose() { group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const list of Object.values(shapes)) for (const g of list) g.dispose(); materials.dispose(); },
  };
  track.update(0);
  return track;
}
