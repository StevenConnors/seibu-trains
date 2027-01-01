// Loading and failure screens; the markup is in templates/simulator.html.
const screen = document.getElementById("sim-loading");
const bar = screen?.querySelector("[data-bar]"), number = screen?.querySelector("[data-percent]");
let shown = 0;

export function progress(fraction) {
  shown = Math.max(shown, Math.min(1, fraction));
  if (bar) bar.style.transform = `scaleX(${shown})`;
  if (number) number.textContent = Math.round(shown * 100);
}
export function finish() {
  progress(1);
  if (new URLSearchParams(location.search).has("capture")) return screen?.remove();
  screen?.classList.add("is-done");
  setTimeout(() => screen?.remove(), 900);
}
export function fail(error) {
  console.error(error);
  if (!screen) return;
  screen.dataset.state = /webgl/i.test(error?.message ?? "") ? "webgl" : "error";
  screen.setAttribute("role", "alert");
}
