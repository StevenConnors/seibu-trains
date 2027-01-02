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
  "six-tatami": {
    roads: [
      { id: "front", width: 44, points: [[-1440, -1152.5], [1440, -1152.5]] },
      { id: "crossing", width: 44, points: [[760, -1152.5], [760, -622]], levelCrossing: [760, -900] },
      { id: "inner", width: 40, points: [[-1180, -622], [1180, -622]] },
      { id: "town", width: 40, points: [[-1080, -190], [1080, -190]] },
      { id: "country", width: 40, points: [[-1080, 400], [1080, 400]] },
    ],
    zones: {
      plaza: { owner: "structures", rect: [-206, -1127.5, 184, -945] },
      northPlaza: { owner: "structures", rect: [-90, -834, 98, -642] },
      frontRow: { owner: "structures", rect: [-1250, -1122, -230, -945] },
      frontRowEast: { owner: "structures", rect: [200, -1122, 1200, -945] },
      shopping: { owner: "structures", rect: [-1400, -1275, 1400, -1178] },
      inner: { owner: "structures", rect: [-1120, -815, 1120, -648] },
      town: { owner: "structures", rect: [-1060, -460, 1060, 95] },
      depot: { owner: "structures", rect: [-420, 735, 620, 800] },
      farm: { owner: "structures", rect: [-1060, 430, -640, 510] },
      countryside: { owner: "landscape", rect: [-1300, 190, 1300, 620] },
      hill: { owner: "landscape", rect: [640, 700, 1740, 1230] },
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
