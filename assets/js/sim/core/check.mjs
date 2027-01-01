import { LAYOUTS } from "./layouts.js";
import { compileLayout, RailPath } from "./network.js";
let failed = false;
for (const [id, layout] of Object.entries(LAYOUTS)) {
  const net = compileLayout(layout);
  const xs = net.edges.flatMap(e => e.points.map(p => p.x)), ys = net.edges.flatMap(e => e.points.map(p => p.y));
  console.log(id, net.pieces.length, "pieces; worst gap", net.worstGap.toFixed(2), "mm; x", Math.min(...xs).toFixed(0), Math.max(...xs).toFixed(0), "y", Math.min(...ys).toFixed(0), Math.max(...ys).toFixed(0));
  for (const end of net.open) console.log("  OPEN", end.edge.piece.chain, end.edge.piece.item, end.edge.route, end.end, end.x.toFixed(1), end.y.toFixed(1));
  if (net.open.length) failed = true;
  for (const t of layout.trains) {
    const piece = net.chains[t.at.chain][t.at.piece];
    const path = new RailPath(net, piece.edges.find(e => e.route === t.at.route), 10, t.direction, new Map());
    let previous = null, jump = 0;
    for (let i = 0; i < 4000; i++) {
      path.move(3, 500);
      const p = path.at(250);
      if (previous) jump = Math.max(jump, Math.hypot(p.x - previous.x, p.y - previous.y));
      previous = p;
    }
    console.log("  ", t.id, "max step", jump.toFixed(2)); if (jump > 7) failed = true;
  }
}
process.exit(failed ? 1 : 0);
