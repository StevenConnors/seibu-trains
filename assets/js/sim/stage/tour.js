// The film's cut list. Each shot: seconds, hour (or [from, to]), and a camera:
//   { path: [{ p, t, fov, focus, pupil }, ...] }  keyframed move; world mm [x, height, z]
//   { mode, ...options }                           any camera from cameras.js
// `p`, `t` may be functions of the scene helper `s` (s.train(id), s.piece(item), s.station()).
// `focus` is mm from the lens, or "target". `train` may list candidates; the first that
// exists is used. Train-relative shots look up the train when the shot begins, so the list
// keeps working when speeds and timetables change.
// Order matters: the cuts fall when trains reach these places on the three-tatami timetable.
export const TOUR = [
  { name: "the room", seconds: 8, hour: [8.0, 8.5], path: [
    { p: [1500, 1010, 2180], t: [-120, 40, -60], fov: 46, focus: "target", pupil: 7 },
    { p: [980, 760, 1760], t: [-40, 10, 60], fov: 40, focus: "target", pupil: 7 }] },
  { name: "over the town", seconds: 8, hour: [8.6, 9.2], path: [
    { p: [60, 330, 980], t: [900, 10, 40], fov: 34, focus: "target", pupil: 6 },
    { p: [330, 230, 840], t: [900, 20, -160], fov: 34, focus: "target", pupil: 6 }] },
  { name: "truss over the main line", seconds: 8, hour: 9.7, path: [
    { p: s => s.bridge(-330, 60, 250), t: s => s.bridge(0, 42, 0), fov: 30, focus: "target", pupil: 4.5 },
    { p: s => s.bridge(-250, 26, 330), t: s => s.bridge(10, 46, 0), fov: 30, focus: "target", pupil: 4.5 }] },
  { name: "rushing past", seconds: 7, hour: 10.6, mode: "trackside", train: ["t1", "t2"], lead: 430, low: true, hold: true },
  { name: "the yard", seconds: 6, hour: [12, 12.3], path: [
    { p: s => s.parked(230, 62, 190), t: s => s.parked(-60, 8, 0), fov: 28, focus: "target", pupil: 4 },
    { p: s => s.parked(60, 50, 215), t: s => s.parked(-190, 8, 0), fov: 28, focus: "target", pupil: 4 }] },
  { name: "station arrival", seconds: 9, hour: 14.2, mode: "station", train: ["t1", "t2"] },
  { name: "driver's eye", seconds: 9, hour: [14.8, 15.2], mode: "cab", train: ["t3", "t1"] },
  { name: "alongside, golden hour", seconds: 7, hour: [16.3, 16.7], mode: "follow", train: ["t4", "t3", "t2"], distance: 330, height: 85, yaw: .8 },
  { name: "dusk falls", seconds: 8, hour: [16.75, 18.9], path: [
    { p: [-760, 330, 1010], t: [-420, 10, -120], fov: 38, focus: "target", pupil: 5.5 },
    { p: [-330, 260, 860], t: [-360, 14, -200], fov: 38, focus: "target", pupil: 5.5 }] },
  { name: "pull back", seconds: 9, hour: [19, 20], path: [
    { p: [260, 260, 900], t: [60, 10, 250], fov: 32, focus: "target", pupil: 6 },
    { p: [-880, 860, 2200], t: [180, 30, -150], fov: 48, focus: "target", pupil: 7 }] },
];
