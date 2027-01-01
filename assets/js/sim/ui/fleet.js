import * as trainModule from "../trains/index.js";
import { pick } from "./strings.js";

// Used until trains/index.js exports MODELS, and to fill any gaps in it.
const FALLBACK = {
  "001": { name: { en: "001 Laview", ja: "001系 Laview" }, color: "#aeb9bd", cars: [4, 8] },
  "101": { name: { en: "101", ja: "101系" }, color: "#d8a24a", cars: [2, 4, 8] },
  "2000": { name: { en: "2000", ja: "2000系" }, color: "#e3b505", cars: [2, 4, 6, 8] },
  "4000": { name: { en: "4000", ja: "4000系" }, color: "#e6e4dc", cars: [4, 8] },
  "6000": { name: { en: "6000", ja: "6000系" }, color: "#3c77b4", cars: [4, 10] },
  "9000": { name: { en: "9000", ja: "9000系" }, color: "#e3b505", cars: [4, 10] },
  "10000": { name: { en: "10000 New Red Arrow", ja: "10000系 ニューレッドアロー" }, color: "#a8464b", cars: [4, 7] },
  "20000": { name: { en: "20000", ja: "20000系" }, color: "#4b86c4", cars: [4, 8, 10] },
  "30000": { name: { en: "30000 Smile Train", ja: "30000系 スマイルトレイン" }, color: "#5cae9a", cars: [2, 4, 8, 10] },
  "40000": { name: { en: "40000", ja: "40000系" }, color: "#2f6db3", cars: [4, 10] },
};

export function fleet() {
  const source = trainModule.MODELS;
  const entries = !source ? Object.entries(FALLBACK) : Array.isArray(source) ? source.map(item => [String(item.id ?? item.model), item]) : source instanceof Map ? [...source] : Object.entries(source);
  return entries.map(([id, item]) => ({
    id, name: pick(item.name ?? item.title ?? FALLBACK[id]?.name) || id,
    color: item.color ?? FALLBACK[id]?.color ?? "#8f948f",
    liveries: (Array.isArray(item.liveries) ? item.liveries : Object.entries(item.liveries ?? {}).map(([key, value]) => ({ id: key, ...value }))).map(livery => typeof livery === "string" ? { id: livery, name: livery } : { ...livery, name: pick(livery.name) || livery.id }),
  })).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}
export const modelInfo = id => fleet().find(item => item.id === id) ?? { id, name: id, color: "#8f948f", liveries: [] };
