import { el, t, pick, store } from "./strings.js";
import { compileLayout } from "../core/network.js";

// One card per layout: a plan drawn from its own track, and what is on it.
export function createMaps(app, ui) {
  const node = el("div.maps");
  let drawn = "";
  const card = (id, layout) => {
    const { width, depth } = layout.board, { edges, pieces } = compileLayout(layout), current = id === app.layoutId;
    const lines = high => edges.filter(edge => edge.piece.z > 12 === high).map(edge => edge.points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(0)} ${(-p.y).toFixed(0)}`).join("")).join("");
    const sidings = pieces.filter(piece => piece.def.bumper).length;
    return el("button.map-card", { type: "button", "aria-pressed": String(current), onclick: () => id !== app.layoutId && ui.changeLayout(id) },
      el("svg", { viewBox: `${-width / 2} ${-depth / 2} ${width} ${depth}`, "aria-hidden": "true" }, el("path", { d: lines(false) }), el("path.is-raised", { d: lines(true) })),
      el("span.map-name", {}, pick(layout.name)),
      el("span.map-facts", {}, [`${width} × ${depth} mm`, `${layout.trains?.length ?? 0} ${t("trainsCount")}`, `${pieces.length} ${t("trackPieces")}`, sidings && `${sidings} ${t("sidings")}`].filter(Boolean).join(" · ")),
      el("span.map-state.mono", {}, t(current ? "current" : "openMap")));
  };
  function update() {
    const saved = !app.layouts.custom && store.get("build", "");
    const key = `${app.layoutId}|${Object.keys(app.layouts)}|${Boolean(saved)}`;
    if (key === drawn && node.custom === app.layouts.custom) return;
    drawn = key; node.custom = app.layouts.custom;
    node.replaceChildren(...Object.entries(app.layouts).map(([id, layout]) => card(id, layout)),
      ...(saved ? [el("button.map-card", { type: "button", onclick: () => ui.startCustom() }, el("span.map-name", {}, t("custom")), el("span.map-state.mono", {}, t("openMap")))] : []));
  }
  return { node, update };
}
