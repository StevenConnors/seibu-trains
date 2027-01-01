// Winter day in Tokyo. Angles in degrees: el = altitude, az = swing towards the west (-z).
// Radiances are relative; `exposure` is what a photographer would dial in.
export const KEYS = [
  { h: 0, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.030, .044, .084], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 3.7 },
  { h: 5.6, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.030, .044, .084], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 3.7 },
  { h: 6.4, el: 5, az: -24, sun: [1, .5, .22], sunI: 0, sky: [.5, .66, 1.05], bounce: [1, .6, .3], bounceI: 0, shoji: [.16, .16, .2], lamp: .5, exposure: 1.9 },
  { h: 7.6, el: 11, az: -24, sun: [1, .70, .42], sunI: 7, sky: [3.0, 3.6, 4.6], bounce: [1, .72, .45], bounceI: .6, shoji: [.9, .84, .78], lamp: 0, exposure: 1.02 },
  { h: 9.5, el: 21, az: -20, sun: [1, .86, .68], sunI: 13, sky: [5.6, 6.3, 7.3], bounce: [1, .84, .64], bounceI: 1.2, shoji: [1.5, 1.42, 1.3], lamp: 0, exposure: .62 },
  { h: 12, el: 29, az: -4, sun: [1, .93, .82], sunI: 15, sky: [7.0, 7.6, 8.4], bounce: [1, .88, .72], bounceI: 1.5, shoji: [1.8, 1.75, 1.65], lamp: 0, exposure: .54 },
  { h: 14.5, el: 23, az: 14, sun: [1, .86, .66], sunI: 13, sky: [5.8, 6.3, 7.0], bounce: [1, .82, .6], bounceI: 1.3, shoji: [1.5, 1.38, 1.2], lamp: 0, exposure: .62 },
  { h: 16.2, el: 13, az: 20, sun: [1, .68, .38], sunI: 23, sky: [2.3, 2.7, 3.6], bounce: [1, .74, .52], bounceI: 1, shoji: [1.15, .94, .70], lamp: 0, exposure: .98 },
  { h: 16.75, el: 8, az: 22, sun: [1, .54, .24], sunI: 18, sky: [1.4, 1.65, 2.6], bounce: [1, .62, .38], bounceI: .7, shoji: [.8, .58, .42], lamp: .06, exposure: 1.3 },
  { h: 17.1, el: 4, az: 24, sun: [1, .32, .1], sunI: 0, sky: [.62, .66, 1.0], bounce: [1, .4, .2], bounceI: 0, shoji: [.2, .17, .2], lamp: .3, exposure: 1.9 },
  { h: 17.15, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.56, .64, 1.02], bounce: [1, .6, .3], bounceI: 0, shoji: [.19, .165, .2], lamp: .34, exposure: 1.95 },
  { h: 17.7, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.16, .24, .52], bounce: [1, .6, .3], bounceI: 0, shoji: [.09, .07, .06], lamp: .7, exposure: 3.0 },
  { h: 18.8, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.040, .060, .118], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 3.7 },
  { h: 24, el: 34, az: 0, sun: [1, .77, .54], sunI: 0, sky: [.030, .044, .084], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 3.7 },
];
// The one shadowed key light is the sun by day and the paper lantern after dusk; both are
// at zero while it changes over (17.10-17.15 and 5.6-6.4).
export const LAMP_KEY = .34;

export function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (KEYS[i + 1].h < h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h), out = { hour: h };
  for (const key of Object.keys(a)) {
    if (key === "h") continue;
    out[key] = Array.isArray(a[key]) ? a[key].map((v, k) => v + (b[key][k] - v) * t) : a[key] + (b[key] - a[key]) * t;
  }
  out.exposure = a.exposure * (b.exposure / a.exposure) ** t;
  out.isSun = h > 6 && h < 17.12;
  return out;
}
