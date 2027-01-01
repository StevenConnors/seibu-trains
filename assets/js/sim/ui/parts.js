import { el, t, pick, lang } from "./strings.js";

let catalogPromise = null;
const loadCatalog = () => catalogPromise ??= fetch("/assets/data/kato.json").then(response => response.ok ? response.json() : null, () => null);
// Another module owns core/bom.js; count pieces ourselves if it is missing.
const loadBom = () => import("../core/bom.js").then(module => module.billOfMaterials, () => null);

export async function partsFor(network) {
  const [catalog, billOfMaterials] = await Promise.all([loadCatalog(), loadBom()]);
  if (billOfMaterials && catalog) try { return await billOfMaterials(network.layout, catalog); } catch (error) { console.warn(error); }
  const counts = new Map();
  for (const piece of network.pieces) counts.set(piece.item, (counts.get(piece.item) ?? 0) + 1);
  return { rows: [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([item, needed]) => ({ item, name: "", category: "track", needed, packs: null, unitUSD: null, totalUSD: null })), totals: {}, notes: [], unpriced: true };
}

const money = value => value === null || value === undefined ? "—" : value.toLocaleString(lang === "ja" ? "ja-JP" : "en-US", { style: "currency", currency: "USD" });
const sourceURL = source => typeof source === "string" ? source : source?.url;

export function createPartsPanel(app) {
  const node = el("div.parts");
  let network = null;
  async function build() {
    const current = network = app.network;
    node.replaceChildren(el("p.sim-note", {}, t("loading")));
    const bill = await partsFor(current);
    if (current !== network) return;
    const name = pick(current.layout.name), groups = new Map();
    for (const row of bill.rows) { const key = pick(row.category) || ""; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); }
    const body = el("tbody");
    for (const [category, rows] of groups) {
      if (groups.size > 1) body.append(el("tr.parts-group", {}, el("th.mono", { colSpan: 5, scope: "colgroup" }, pick(bill.categories?.[category]) || categoryName(category))));
      for (const row of rows) {
        const link = (row.sources ?? []).map(sourceURL).find(Boolean);
        body.append(el("tr", {},
          el("td.parts-item.mono", {}, link ? el("a", { href: link, target: "_blank", rel: "noopener noreferrer", title: t("source") }, row.item) : row.item),
          el("td.parts-name", {}, pick(row.name) || "—", row.verified === false && el("small", {}, t("unverified"))),
          el("td.num", {}, String(row.needed)),
          el("td.num", {}, row.packs === null || row.packs === undefined ? "—" : row.packQty > 1 ? `${row.packs} × ${row.packQty}` : String(row.packs)),
          el("td.num", {}, money(row.totalUSD))));
      }
    }
    const usd = bill.totals?.usd;
    node.replaceChildren(...[
      el("p.parts-intro", {}, `${t("partsIntro")}${bill.unpriced ? ` ${t("unpriced")}` : ""}`),
      el("div.parts-actions", {},
        el("button.sim-button", { type: "button", onclick: () => download(bill, name) }, t("csv")),
        el("button.sim-button", { type: "button", onclick: () => window.print() }, t("print"))),
      el("div.parts-scroll", {}, el("table.parts-table", {},
        el("caption", {}, name),
        el("thead.mono", {}, el("tr", {}, ...["item", "name", "needed", "packs", "total"].map((key, i) => el(i > 1 ? "th.num" : "th", { scope: "col" }, t(key))))),
        body,
        usd !== undefined && el("tfoot", {}, el("tr", {}, el("th", { colSpan: 4, scope: "row" }, t("total")), el("td.num", {}, money(usd)))))),
      ...[bill.notes ?? []].flat().map(note => el("p.sim-note", {}, pick(note))),
    ]);
  }
  return { node, update() { if (network !== app.network) build(); } };
}

const CATEGORIES = { track: ["Track", "線路"], turnout: ["Turnouts", "ポイント"], turnouts: ["Turnouts", "ポイント"], viaduct: ["Viaduct", "高架線路"], bridge: ["Bridges", "鉄橋"], piers: ["Piers", "橋脚"], pier: ["Piers", "橋脚"], power: ["Power and control", "電源・制御"], structure: ["Structures", "ストラクチャー"], structures: ["Structures", "ストラクチャー"], station: ["Station", "駅"], scenery: ["Scenery", "情景"], trains: ["Trains", "車両"] };
function categoryName(key) { const entry = CATEGORIES[key.toLowerCase()]; return entry ? entry[lang === "ja" ? 1 : 0] : key.charAt(0).toUpperCase() + key.slice(1); }

function download(bill, name) {
  const quote = value => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const lines = [["item", "name_en", "name_ja", "category", "needed", "pack_qty", "packs", "unit_usd", "total_usd", "source"],
    ...bill.rows.map(row => [row.item, row.name?.en ?? row.name, row.name?.ja, pick(row.category), row.needed, row.packQty, row.packs, row.unitUSD, row.totalUSD, (row.sources ?? []).map(sourceURL).join(" ")])];
  // The byte-order mark makes Excel read the Japanese names correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.map(line => line.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  el("a", { href: url, download: `${name || "layout"}.csv`.replaceAll(" ", "-").toLowerCase() }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
