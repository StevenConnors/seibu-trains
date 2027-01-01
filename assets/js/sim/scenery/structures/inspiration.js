// Kato N-scale products each model is proportioned after (original geometry, no
// Kato tooling or artwork). `size` is the published length x depth [x height] in mm,
// null where Kato gives none; those follow full-size practice / 150 and the product
// photos. Item numbers and names are in content/kato.json.
export const INSPIRATION = [
  { model: "platform", items: ["23-170", "23-171", "23-172"], size: [896, 42], note: "canopy 49 mm wide as on 23-171; length follows the layout (740), so one platform end is left over" },
  { model: "station", items: ["23-122"], size: [248, 149], note: "concourse narrowed to 120 along the track; stairs to both sides and a lift tower added" },
  { model: "workshop", items: ["23-300"], size: [187, 96], note: "depth cut to 60 so it stands beside the yard; roller doors in the long side" },
  { model: "signalTower", items: ["23-315"], size: [61.5, 40] },
  { model: "crewOffice", items: ["23-315"], size: [58, 28], note: "station office, lengthened to 150" },
  { model: "fashion", items: ["23-437C"], size: null },
  { model: "tenant", items: ["23-436C"], size: null },
  { model: "shopping", items: ["23-433A"], size: null, note: "square corner instead of the chamfered one" },
  { model: "office", items: ["23-431A"], size: null },
  { model: "business", items: ["23-435A"], size: null, note: "six storeys in the kit; two-storey blocks make three to eight" },
  { model: "shops", items: ["23-408A", "23-408B"], size: [124, 53], note: "four-shop terrace; the konbini is the two-unit convenience type" },
  { model: "restaurant", items: ["23-406"], size: [186, 124, 65] },
  { model: "postOffice", items: ["23-454"], size: null },
  { model: "apartment", items: ["23-402A", "23-402D"], size: [120, 70, 55] },
  { model: "house", items: ["23-403A", "23-403D", "23-404A"], size: [110, 80, 55], note: "gardens trimmed to 76-80 wide" },
  { model: "family", items: ["23-405A", "23-405D"], size: [100, 80, 65] },
  { model: "mansion", items: [], size: null, note: "scratch-built: full-size 1990s block / 150" },
  { model: "old", items: [], size: null, note: "scratch-built: tiled timber house / 150" },
  { model: "koban, parking, bikes", items: [], size: null, note: "scratch-built" },
];
