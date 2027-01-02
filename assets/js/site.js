const root = document.documentElement;
const themeButton = document.querySelector(".theme-button");

function applyTheme(night) {
  root.dataset.theme = night ? "night" : "morning";
  if (themeButton) {
    const label = night ? themeButton.dataset.night : themeButton.dataset.morning;
    themeButton.textContent = `[ ${label} ]`;
  }
  try {
    localStorage.setItem("seibu-theme", night ? "night" : "morning");
  } catch {}
  window.dispatchEvent(new CustomEvent("seibu:theme", { detail: { night } }));
}

const requestedTheme = new URLSearchParams(window.location.search).get("theme");
try {
  applyTheme(requestedTheme === "night" || (requestedTheme !== "morning" && localStorage.getItem("seibu-theme") === "night"));
} catch {
  applyTheme(false);
}

themeButton?.addEventListener("click", () => {
  applyTheme(root.dataset.theme !== "night");
});

document.addEventListener("keydown", event => {
  const target = event.target;
  if (event.key.toLowerCase() !== "t" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
  applyTheme(root.dataset.theme !== "night");
});

document.querySelectorAll("[data-go]").forEach(link => {
  link.addEventListener("click", () => {
    const section = document.querySelectorAll(".train-section:not(.colophon)")[Number(link.dataset.go)];
    section?.scrollIntoView({ behavior: "smooth" });
  });
});

document.querySelectorAll(".livery-button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".livery-button").forEach(item => {
      item.classList.toggle("is-active", item === button);
      item.setAttribute("aria-pressed", String(item === button));
    });
    const note = document.querySelector(".livery-note");
    if (note) note.textContent = button.dataset.note;
    if (button.dataset.glb) {
      window.dispatchEvent(new CustomEvent("seibu:livery", {
        detail: { glb: button.dataset.glb, heroGlb: button.dataset.heroGlb },
      }));
    }
  });
});
