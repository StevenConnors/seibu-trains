import { assetUrl } from "../assets.js";
import { el, t, pick, lang } from "./strings.js";

let catalogPromise = null;
const loadCatalog = () => catalogPromise ??= fetch(assetUrl("/assets/data/kato.json")).then(response => response.ok ? response.json() : null, () => null);
// Another module owns core/bom.js; count pieces ourselves if it is missing.
const loadBom = () => import("../core/bom.js").then(module => module.billOfMaterials, () => null);

export async function partsFor(network) {
  const [catalog, billOfMaterials] = await Promise.all([loadCatalog(), loadBom()]);
  if (billOfMaterials && catalog) try {
    const rows = billOfMaterials(network.layout, catalog);
    return { rows: rows.map(row => ({ ...row, source: sourceOf(catalog.parts[row.item]) })), totals: rows.totals, sets: rows.sets };
  } catch (error) { console.warn(error); }
  const counts = new Map();
  for (const piece of network.pieces) counts.set(piece.item, (counts.get(piece.item) ?? 0) + 1);
  return { rows: [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([item, needed]) => ({ item, name: "", group: "track", needed, packs: null, lineJPY: null, lineUSD: null })), totals: null, sets: null };
}

const sourceOf = part => [part?.sources ?? part?.source ?? []].flat().map(source => typeof source === "string" ? source : source?.url).find(url => /^https?:/.test(url));
const money = (value, currency) => value === null || value === undefined ? "—" : value.toLocaleString(lang === "ja" ? "ja-JP" : "en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: currency === "JPY" ? 0 : 2 });
const unpriced = items => items?.length ? (lang === "ja" ? `${items.length}品目は価格不明のため含みません` : `${items.length} ${items.length === 1 ? "item has" : "items have"} no price and ${items.length === 1 ? "is" : "are"} left out`) : "";

export function createPartsPanel(app) {
  const node = el("div.parts");
  let network = null;
  async function build() {
    const current = network = app.network;
    node.replaceChildren(el("p.sim-note", {}, t("loading")));
    const bill = await partsFor(current);
    if (current !== network) return;
    const name = pick(current.layout.name), groups = new Map(), { totals } = bill;
    for (const row of bill.rows) { if (!groups.has(row.group)) groups.set(row.group, []); groups.get(row.group).push(row); }
    const body = el("tbody");
    for (const [group, rows] of groups) {
      body.append(el("tr.parts-group", {}, el("th.mono", { colSpan: 5, scope: "colgroup" }, groupName(group))));
      for (const row of rows) body.append(el("tr", {},
        el("td.parts-item.mono", {}, row.source ? el("a", { href: row.source, target: "_blank", rel: "noopener noreferrer", title: t("source") }, row.item) : row.item),
        el("td.parts-name", {}, pick(row.name) || "—"),
        el("td.num", {}, String(row.needed)),
        el("td.num", {}, row.packs === null ? "—" : row.packQty > 1 ? `${row.packs} × ${row.packQty}` : String(row.packs)),
        el("td.num", {}, money(row.lineJPY, "JPY"), row.lineUSD !== null && el("small", {}, money(row.lineUSD, "USD")))));
    }
    const sumRow = (kind, label, currency, value, items) => el(`tr.${kind}`, {}, el("th", { colSpan: 3, scope: "row" }, label, items?.length > 0 && el("small", {}, unpriced(items))), el("td.num", { colSpan: 2 }, money(value, currency)));
    const suggestions = bill.sets?.suggestions ?? [];
    node.replaceChildren(...[
      el("p.parts-intro", {}, `${t("partsIntro")}${totals ? "" : ` ${t("unpriced")}`}`),
      totals && el("p.parts-sum", {}, el("b", {}, money(totals.jpy, "JPY")), totals.unpricedJPY.length > 0 && el("small", {}, unpriced(totals.unpricedJPY))),
      totals?.groups && el("p.sim-note", {}, Object.entries(totals.groups).filter(([, sum]) => sum.jpy).map(([key, sum]) => `${groupName(key)} ${money(sum.jpy, "JPY")}`).join(" · ")),
      el("div.parts-actions", {},
        el("button.sim-button", { type: "button", onclick: () => download(bill, name) }, t("csv")),
        el("button.sim-button", { type: "button", onclick: () => window.print() }, t("print"))),
      el("div.parts-scroll", {}, el("table.parts-table", {},
        el("caption", {}, name),
        el("thead.mono", {}, el("tr", {}, ...["item", "name", "needed", "packs", "price"].map((key, i) => el(i > 1 ? "th.num" : "th", { scope: "col" }, t(key))))),
        body,
        totals && el("tfoot", {}, sumRow("sum-main", t("total"), "JPY", totals.jpy, totals.unpricedJPY), sumRow("sum-minor", lang === "ja" ? "米国価格" : "US list price", "USD", totals.usd, totals.unpricedUSD)))),
      suggestions.length > 0 && el("section.parts-sets", {}, el("h3", {}, lang === "ja" ? "セットで買うと安くなるもの" : "Cheaper as a set"),
        ...suggestions.map(set => el("p", {}, el("span.mono", {}, set.item), ` ${pick(set.name)} `, el("b", {}, lang === "ja" ? `${money(set.savingJPY, "JPY")} お得` : `saves ${money(set.savingJPY, "JPY")}`)))),
    ].filter(Boolean));
  }
  return { node, update() { if (network !== app.network) build(); } };
}

const GROUPS = { track: ["Track", "線路"], accessory: ["Piers, poles and power", "橋脚・架線柱・電源"], structure: ["Structures", "ストラクチャー"] };
const groupName = key => GROUPS[key]?.[lang === "ja" ? 1 : 0] ?? key;

function download(bill, name) {
  const quote = value => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const lines = [["item", "name_en", "name_ja", "group", "needed", "pack_qty", "packs", "unit_jpy", "line_jpy", "unit_usd", "line_usd", "source"],
    ...bill.rows.map(row => [row.item, row.name?.en, row.name?.ja, row.group, row.needed, row.packQty, row.packs, row.unitJPY, row.lineJPY, row.unitUSD, row.lineUSD, row.source])];
  // The byte-order mark makes Excel read the Japanese names correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.map(line => line.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  el("a", { href: url, download: `${name || "layout"}.csv`.replaceAll(" ", "-").toLowerCase() }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
