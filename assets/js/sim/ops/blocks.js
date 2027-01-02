// Fixed blocks. Every turnout is a block of its own; plain track is divided at
// piece joints into sections of about SECTION mm, with each platform one block.
const SECTION = 480;
const isTurnout = edge => edge.piece.def.kind === "turnout";

export function buildBlocks(network, platformEdges) {
  const blocks = [], of = new Map();
  const create = (edges, piece = null) => {
    const block = { id: blocks.length, edges, piece, length: edges.reduce((sum, edge) => sum + edge.length, 0), holder: null, noStop: Boolean(piece), platform: platformEdges.has(edges[0]) };
    for (const edge of edges) of.set(edge, block);
    blocks.push(block);
    return block;
  };
  for (const piece of network.pieces) if (piece.def.kind === "turnout") create(piece.edges, piece);
  for (const seed of network.edges) {
    if (of.has(seed) || isTurnout(seed)) continue;
    // Rewind to the start of this run of plain track (or once round a loop).
    let start = { edge: seed, direction: 1 };
    for (const seen = new Set([seed]); ;) {
      const end = start.edge.ends[start.direction > 0 ? 0 : 1], link = end.links[0];
      if (!link || isTurnout(link.edge) || seen.has(link.edge)) break;
      start = { edge: link.edge, direction: link.end === 1 ? 1 : -1 };
      seen.add(start.edge);
    }
    const line = [];
    for (let step = start; step && !line.includes(step.edge);) {
      line.push(step.edge);
      const link = step.edge.ends[step.direction > 0 ? 1 : 0].links[0];
      step = !link || isTurnout(link.edge) ? null : { edge: link.edge, direction: link.end === 0 ? 1 : -1 };
    }
    // A siding holds one train, so it is never divided.
    const siding = line.some(edge => edge.piece.def.bumper);
    let run = [], length = 0;
    for (const edge of line) {
      const boundary = platformEdges.has(edge) !== platformEdges.has(run.at(-1));
      if (run.length && !siding && (boundary || (length >= SECTION && !platformEdges.has(edge)))) { create(run); run = []; length = 0; }
      run.push(edge); length += edge.length;
    }
    if (run.length) create(run);
  }
  // A short link between two turnouts cannot hold a train, so nothing may stop on it.
  for (const block of blocks) {
    if (block.piece || block.length > 300) continue;
    const outside = block.edges.flatMap(edge => edge.ends.flatMap(end => end.links.map(link => link.edge))).filter(edge => !block.edges.includes(edge));
    if (outside.length > 1 && outside.every(isTurnout)) block.noStop = true;
  }
  return { blocks, of };
}

// The next step along the line. Returns { edge, direction, route, facing };
// `route` is what the turnout must be set to before a train may use it.
export function nextStep({ edge, direction }, switches, plan) {
  const { links } = edge.ends[direction > 0 ? 1 : 0];
  if (!links.length) return null;
  const facing = links.length > 1;
  let link = links[0];
  if (facing) {
    const index = link.edge.piece.index;
    const route = plan?.get(index) ?? switches.get(index) ?? "through";
    link = links.find(item => item.edge.route === route) ?? link;
  }
  const next = link.edge;
  return { edge: next, direction: link.end === 0 ? 1 : -1, facing, route: isTurnout(next) ? next.route : null };
}

// Finds every buffer stop and the moves that lead to it from the main line.
export function findSidings(network) {
  const sidings = [];
  for (const edge of network.edges) {
    if (!edge.piece.def.bumper) continue;
    const blind = edge.ends.findIndex(end => !end.links.length);
    if (blind < 0) continue;
    let step = { edge, direction: blind === 1 ? -1 : 1 };
    const steps = [{ edge, direction: -step.direction }], plan = new Map(), seen = new Set([edge]);
    let throat = null;
    while ((step = nextStep(step, new Map())) && !seen.has(step.edge)) {
      seen.add(step.edge);
      if (step.route) {
        if (step.facing) break;
        plan.set(step.edge.piece.index, step.route);
        throat = step.edge.piece;
      }
      steps.unshift({ edge: step.edge, direction: -step.direction });
      if (throat && step.route === "diverge" && !leadsToBuffer(step)) break;
    }
    if (throat) sidings.push({ id: `${edge.piece.chain}`, edge, throat, plan, steps: steps.slice(steps.findIndex(item => item.edge.piece === throat)) });
  }
  return sidings;

  // True while the line out of this turnout's heel is still yard, i.e. it is
  // itself reached through the diverging leg of another turnout. A ladder may put
  // any number of turnouts end to end, so only plain track counts as distance.
  function leadsToBuffer(from) {
    const seen = new Set();
    for (let step = from, plain = 0; plain < 4 && (step = nextStep(step, new Map())) && !seen.has(step.edge); seen.add(step.edge)) {
      if (!step.route) plain++;
      else if (!step.facing && step.route === "diverge") return true;
    }
    return false;
  }
}

// Turns a path round in place: the old tail becomes the front.
export function reversePath(path, trainLength) {
  const total = path.steps.reduce((sum, step) => sum + step.edge.length, 0);
  path.steps = path.steps.map(({ edge, direction }) => ({ edge, direction: -direction })).reverse();
  path.front = total - path.front + trainLength;
}
