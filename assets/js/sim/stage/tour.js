// The film's cut list. Each shot: seconds, hour (or [from, to]), and a camera:
//   { path: [{ p, t, fov, focus, pupil }, ...] }  keyframed move; world mm [x, height, z]
//   { mode, ...options }                           any camera from cameras.js
// `p`, `t` may be functions of the scene helper `s` (s.train(id), s.piece(item), s.station()).
// `focus` is mm from the lens, or "target". `train` may list candidates; the first that
// exists is used. Train-relative shots look up the train when the shot begins, so the list
// keeps working when speeds and timetables change.
// Order matters: the cuts fall when trains reach these places on the three-tatami timetable.
// Shots are timed to where each train is when the tour starts on a freshly loaded layout.
export const TOUR = [
  { name: "the room", seconds: 9, hour: [8, 8.5], path: [
    { p: [1500, 1010, 2180], t: [-120, 40, -60], fov: 46, focus: "target", pupil: 7 },
    { p: [820, 640, 1560], t: [-60, 10, 120], fov: 40, focus: "target", pupil: 7 }] },
  { name: "departure", seconds: 8, hour: [9, 9.2], path: [
    { p: [300, 34, 316], t: [126, 11, 350], fov: 34, focus: "target", pupil: .9 },
    { p: [284, 27, 320], t: [150, 13, 350], fov: 38, focus: "target", pupil: .9 }] },
  { name: "under and over the truss", seconds: 10, hour: 10.5, path: [
    { p: s => s.bridge(-330, 60, 250), t: s => s.bridge(0, 36, 0), fov: 32, focus: "target", pupil: 3 },
    { p: s => s.bridge(-250, 30, 330), t: s => s.bridge(10, 42, 0), fov: 32, focus: "target", pupil: 3 }] },
  { name: "driver's eye", seconds: 9, hour: [13, 13.4], mode: "cab", train: ["t3", "t1"] },
  { name: "past the yard", seconds: 10, hour: [14.2, 14.6], mode: "trackside", train: ["t1"], spot: [-330, 78, -212], fov: 34, hold: true },
  { name: "along the viaduct", seconds: 8, hour: [15.6, 15.9], mode: "follow", train: ["t4", "t3", "t2"], distance: 300, height: 85, yaw: .8 },
  { name: "the whole railway", seconds: 8, hour: [16, 16.4], path: [
    { p: [-1150, 760, 1480], t: [60, 0, 40], fov: 40, focus: "target", pupil: 4 },
    { p: [-560, 800, 1560], t: [120, 0, 40], fov: 40, focus: "target", pupil: 4 }] },
  { name: "level crossing", seconds: 8, hour: [16.5, 16.7], path: [
    { p: [545, 58, 520], t: [650, 10, 400], fov: 40, focus: "target", pupil: 1.2 },
    { p: [565, 48, 500], t: [640, 11, 400], fov: 40, focus: "target", pupil: 1.2 }] },
  { name: "dusk falls", seconds: 7, hour: [17, 18.5], path: [
    { p: [-760, 330, 1010], t: [-420, 10, -120], fov: 38, focus: "target", pupil: 5 },
    { p: [-430, 250, 890], t: [-250, 14, 100], fov: 38, focus: "target", pupil: 5 }] },
  { name: "evening departure", seconds: 8, hour: 18.7, path: [
    { p: [300, 48, 418], t: [60, 12, 370], fov: 36, focus: "target", pupil: 1 },
    { p: [286, 56, 408], t: [70, 12, 366], fov: 36, focus: "target", pupil: 1 }] },
  { name: "pull back", seconds: 9, hour: [18.8, 19.2], path: [
    { p: [-180, 210, 860], t: [0, 10, 300], fov: 34, focus: "target", pupil: 5 },
    { p: [-880, 860, 2200], t: [120, 30, -100], fov: 46, focus: "target", pupil: 7 }] },
];
