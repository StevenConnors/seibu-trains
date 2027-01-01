// Winter day in Tokyo. Angles in degrees: el = altitude, az = swing towards the west (-z).
// Radiances are relative; `exposure` is what a photographer would dial in.
export const KEYS = [
  { h: 0, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.010, .016, .034], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 2.5 },
  { h: 5.6, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.010, .016, .034], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 2.5 },
  { h: 6.4, el: 5, az: -24, sun: [1, .5, .22], sunI: 0, sky: [.5, .66, 1.05], bounce: [1, .6, .3], bounceI: 0, shoji: [.16, .16, .2], lamp: .5, exposure: 1.9 },
  { h: 7.6, el: 11, az: -24, sun: [1, .70, .42], sunI: 7, sky: [3.0, 3.6, 4.6], bounce: [1, .72, .45], bounceI: .6, shoji: [.9, .84, .78], lamp: 0, exposure: 1.02 },
  { h: 9.5, el: 21, az: -20, sun: [1, .86, .68], sunI: 13, sky: [5.6, 6.3, 7.3], bounce: [1, .84, .64], bounceI: 1.2, shoji: [1.5, 1.42, 1.3], lamp: 0, exposure: .62 },
  { h: 12, el: 29, az: -4, sun: [1, .93, .82], sunI: 15, sky: [7.0, 7.6, 8.4], bounce: [1, .88, .72], bounceI: 1.5, shoji: [1.8, 1.75, 1.65], lamp: 0, exposure: .54 },
  { h: 14.5, el: 23, az: 14, sun: [1, .86, .66], sunI: 13, sky: [5.8, 6.3, 7.0], bounce: [1, .82, .6], bounceI: 1.3, shoji: [1.5, 1.38, 1.2], lamp: 0, exposure: .62 },
  { h: 16.2, el: 12, az: 20, sun: [1, .60, .28], sunI: 9.5, sky: [3.4, 3.1, 3.0], bounce: [1, .62, .34], bounceI: 1, shoji: [1.1, .8, .5], lamp: 0, exposure: .88 },
  { h: 16.75, el: 7, az: 22, sun: [1, .44, .15], sunI: 6, sky: [2.0, 1.55, 1.5], bounce: [1, .5, .22], bounceI: .6, shoji: [.7, .44, .26], lamp: .1, exposure: 1.15 },
  { h: 17.1, el: 4, az: 24, sun: [1, .32, .1], sunI: 0, sky: [.62, .66, 1.0], bounce: [1, .4, .2], bounceI: 0, shoji: [.2, .17, .2], lamp: .3, exposure: 1.9 },
  { h: 17.15, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.56, .64, 1.02], bounce: [1, .6, .3], bounceI: 0, shoji: [.19, .165, .2], lamp: .34, exposure: 1.95 },
  { h: 17.7, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.16, .24, .52], bounce: [1, .6, .3], bounceI: 0, shoji: [.09, .07, .06], lamp: .7, exposure: 2.3 },
  { h: 18.8, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.016, .025, .058], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 2.5 },
  { h: 24, el: 34, az: 0, sun: [1, .62, .32], sunI: 0, sky: [.010, .016, .034], bounce: [1, .6, .3], bounceI: 0, shoji: [.05, .03, .016], lamp: 1, exposure: 2.5 },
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
