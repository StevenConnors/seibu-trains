// Shared site plan (plan coordinates, mm). Ground level is height -7 (the underside
// of Unitrack roadbed). Roads are centrelines; zones are [x0, y0, x1, y1].
export const GROUND = -7;
export const SITES = {
  "three-tatami": {
    roads: [
      { id: "front", width: 44, points: [[-1365, -650], [1365, -650]] },
      { id: "crossing", width: 44, points: [[620, -910], [620, -120]], levelCrossing: [620, -397.5] },
      { id: "inner", width: 40, points: [[-960, -120], [620, -120]] },
      { id: "west", width: 40, points: [[-640, -910], [-640, -650]] },
      { id: "back", width: 40, points: [[-1365, 560], [1365, 560]] },
    ],
    zones: {
      plaza: { owner: "structures", rect: [-330, -625, 60, -450] },
      shopping: { owner: "structures", rect: [-1340, -890, 400, -680] },
      frontRow: { owner: "structures", rect: [-1000, -620, -340, -450] },
      innerTown: { owner: "structures", rect: [-900, -335, 400, 190] },
      depot: { owner: "structures", rect: [-700, 130, 120, 200] },
      hill: { owner: "landscape", rect: [-1365, 585, 1365, 910] },
      backStrip: { owner: "landscape", rect: [-1365, 430, 380, 535] },
      east: { owner: "landscape", rect: [860, -910, 1365, 910] },
      viaductPark: { owner: "landscape", rect: [530, -90, 730, 330] },
      west: { owner: "landscape", rect: [-1365, -600, -1250, 535] },
    },
  },
  "one-tatami": {
    roads: [{ id: "main", width: 40, points: [[-600, 0], [600, 0]] }],
    zones: {
      town: { owner: "structures", rect: [-600, -235, 600, 235] },
      corners: { owner: "landscape", rect: [-910, -455, 910, 455] },
    },
  },
};
