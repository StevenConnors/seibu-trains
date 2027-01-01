// Kato N-scale products each model is proportioned after (original geometry, no
// Kato tooling or artwork). Sizes are mm: length x depth [x height]. Where Kato
// publishes no size, `size` is null and the model follows full-size practice / 150.
export const INSPIRATION = [
  { model: "platform", item: "23-171", name: "Island platform A (canopy, kiosk)", size: [248, 42], note: "canopy 49 mm wide; formerly 23-100" },
  { model: "platform", item: "23-172", name: "Island platform B (stairs, skylight)", size: [248, 42], note: "formerly 23-101" },
  { model: "platform", item: "23-173", name: "Island platform C (open)", size: [248, 42], note: "two per pack" },
  { model: "station", item: "23-200", name: "Overhead station", size: [338, 137] },
  { model: "office", item: "23-432A", name: "Business building 1", size: null, note: "six storeys, narrow front" },
  { model: "zakkyo", item: "23-435A", name: "Business building 2", size: null, note: "six storeys, narrow front" },
  { model: "shops", item: "23-408A", name: "Town shops 1", size: [124, 53], note: "four-shop and two-shop terraces" },
  { model: "konbini", item: "23-408B", name: "Town shops 1 (convenience type)", size: [124, 53] },
  { model: "restaurant", item: "23-406", name: "Family restaurant A (piloti)", size: [186, 124, 65] },
  { model: "house", item: "23-402", name: "DioTown house", size: [120, 70, 55] },
  { model: "house", item: "23-405", name: "DioTown house", size: [100, 80, 65] },
  { model: "lots", item: "23-411", name: "Station-front road set", size: [248, 220], note: "81 mm and 52 mm deep building plots" },
  { model: "mansion", item: null, name: "Full-size 1990s apartment block / 150", size: null },
  { model: "koban", item: null, name: "Full-size police box / 150", size: null },
  { model: "depot", item: null, name: "Full-size crew office and workshop / 150", size: null },
];
