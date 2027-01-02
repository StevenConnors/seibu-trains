import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { groundFingerprint } from "./sim-ground.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const origin = "https://seibu.yujitanaka.com";
const manifest = JSON.parse(readFileSync(join(root, "content/trains.json"), "utf8"));
const trains = manifest.trains.map(({ id, status, trackType = "rail" }) => {
  const content = JSON.parse(readFileSync(join(root, "content", `${id}.json`), "utf8"));
  if (content.id !== id || !["ready", "in-progress"].includes(status)) {
    throw new Error(`Invalid train dossier: ${id}`);
  }
  for (const field of ["name", "nickname", "tagline", "intro", "service", "model_notes"]) {
    if (!content[field] || content[field].en === undefined || content[field].ja === undefined) throw new Error(`${id}: missing ${field} translation`);
  }
  return { ...content, status, trackType };
});
const homeEntries = (manifest.home ?? manifest.trains.map(({ id }) => ({ id }))).map(entry => {
  const train = trains.find(item => item.id === entry.id);
  if (!train) throw new Error(`Home entry references unknown train: ${entry.id}`);
  const livery = entry.livery ? train.liveries.find(item => item.id === entry.livery) : null;
  if (entry.livery && !livery) throw new Error(`Home entry references unknown livery: ${entry.id}/${entry.livery}`);
  return {
    train,
    livery,
    hero: entry.hero ? modelPath(entry.hero) : "",
  };
});

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

function copyTree(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const sourcePath = join(source, entry.name);
    const destinationPath = join(destination, entry.name);
    if (entry.isDirectory()) copyTree(sourcePath, destinationPath);
    else cpSync(sourcePath, destinationPath);
  }
}

copyTree(join(root, "assets"), join(dist, "assets"));
copyTree(join(root, "public"), dist);
const bakedGround = join(dist, "assets/sim/ground"), groundSource = join(bakedGround, "source.json");
if (existsSync(groundSource) && JSON.parse(readFileSync(groundSource, "utf8")).fingerprint !== groundFingerprint()) {
  console.warn("Ground textures are out of date, so the simulator will draw them itself and load slowly. Run: npm run build:ground");
  rmSync(bakedGround, { recursive: true });
}
const partsCatalog = join(root, "content/kato.json");
if (existsSync(partsCatalog)) {
  mkdirSync(join(dist, "assets/data"), { recursive: true });
  cpSync(partsCatalog, join(dist, "assets/data/kato.json"));
}

const hashedAssetUrls = new Map();
const modelFiles = new Set(readdirSync(join(dist, "models")).filter(file => file.endsWith(".glb")));

function assetUrl(url) {
  if (!url || !url.startsWith("/")) return url;
  const pathname = url.split(/[?#]/, 1)[0];
  if (!hashedAssetUrls.has(pathname)) {
    const content = readFileSync(join(dist, pathname.slice(1)));
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 10);
    hashedAssetUrls.set(pathname, `${pathname}?v=${hash}`);
  }
  return hashedAssetUrls.get(pathname);
}

function assetManifest() {
  const models = Object.fromEntries(readdirSync(join(dist, "models"))
    .filter(file => file.endsWith(".glb"))
    .map(file => [file, assetUrl(`/models/${file}`)]));
  return {
    railwayHdr: assetUrl("/assets/railway.hdr"),
    ballast: assetUrl("/assets/ballast.webp"),
    defaultModel: models["001.glb"],
    models,
  };
}

function simulatorManifest() {
  const list = (folder, extension) => !existsSync(join(dist, folder)) ? [] : readdirSync(join(dist, folder))
    .filter(file => file.endsWith(extension)).map(file => `/${folder}/${file}`);
  const paths = ["/assets/data/kato.json", ...list("assets/sim/ground", ".webp"), ...list("models/sim", ".glb"), ...list("posters", ".webp")];
  return Object.fromEntries(paths.map(path => [path, assetUrl(path)]));
}

function importMapMarkup(entries = ["/assets/js/site.js", "/assets/js/fleet.js", "/assets/js/train.js", "/assets/js/poster.js"]) {
  const imports = {};
  const visited = new Set();
  const queue = [...entries];
  const importPattern = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g;
  while (queue.length) {
    const pathname = queue.pop();
    if (visited.has(pathname)) continue;
    visited.add(pathname);
    imports[pathname] = assetUrl(pathname);
    const source = readFileSync(join(dist, pathname.slice(1)), "utf8");
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      let target;
      if (specifier === "three") {
        imports.three = assetUrl("/assets/vendor/three/build/three.module.min.js");
        continue;
      }
      if (specifier.startsWith("three/addons/")) {
        target = `/assets/vendor/three/examples/jsm/${specifier.slice("three/addons/".length)}`;
        imports[specifier] = assetUrl(target);
      } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
        target = new URL(specifier, `https://assets.invalid${pathname}`).pathname;
        imports[target] = assetUrl(target);
      } else if (specifier.startsWith("/")) {
        target = new URL(specifier, "https://assets.invalid").pathname;
        imports[specifier] = assetUrl(target);
      } else {
        continue;
      }
      if (target.startsWith("/assets/") && !visited.has(target)) queue.push(target);
    }
  }
  imports.three ??= assetUrl("/assets/vendor/three/build/three.module.min.js");
  return `<script type="importmap">${safeJSON({ imports })}</script>`;
}

function versionStylesheet() {
  const pathname = join(dist, "assets/css/site.css");
  const stylesheet = readFileSync(pathname, "utf8").replace(
    /url\((["']?)(\/(?:assets|models|posters)\/[^)'"\s]+)\1\)/g,
    (_, quote, url) => `url(${quote}${assetUrl(url)}${quote})`
  );
  writeFileSync(pathname, stylesheet);
}

versionStylesheet();
const templates = {
  home: readFileSync(join(root, "templates/home.html"), "utf8"),
  train: readFileSync(join(root, "templates/train.html"), "utf8"),
};
writeFileSync(join(dist, "poster-render.html"), fill(readFileSync(join(root, "templates/poster.html"), "utf8"), {
  IMPORT_MAP: importMapMarkup(),
  ASSET_MANIFEST: safeJSON(assetManifest()),
  POSTER_SCRIPT_URL: assetUrl("/assets/js/poster.js"),
}));

const copy = {
  en: {
    alt: "JA",
    simulatorLink: "Simulator",
    simulatorKicker: "N GAUGE / 1:150",
    simulatorTitle: "Run them on a layout",
    simulatorText: "Drive the fleet around a model railway built from real Kato track, with the parts list to build it yourself.",
    morning: "Morning",
    night: "Night",
    homeTitle: "Seibu trains — A visual railway encyclopedia",
    homeDescription: "A bilingual visual encyclopedia of Seibu Railway trains, with interactive 3D studies and documented histories.",
    kicker: "A VISUAL RAILWAY ENCYCLOPEDIA",
    headline: "A railway, in motion.",
    intro: "Train stories, told through form, service and the landscape they cross.",
    arcLabel: "THE FLEET, IN FORM",
    arcHint: "DRAG · SCROLL · ARROW KEYS ↔",
    arcAccessible: "Interactive curved lineup of Seibu trains",
    arcCaption: "A LINEUP OF STORIES, FROM EXPRESS TO COMMUTER",
    loadingLabel: "LOADING",
    openDossier: "Open dossier →",
    previous: "Previous train",
    next: "Next train",
    indexKicker: "FIELD GUIDE / 01",
    indexTitle: "Train index",
    indexHint: "SELECT A SERIES TO OPEN ITS DOSSIER",
    inProgress: "MODEL IN PROGRESS",
    ready: "INTERACTIVE MODEL",
    footer: "A growing record of Seibu Railway rolling stock.",
    backToIndex: "INDEX",
    routeLabel: "SEIBU RAILWAY · JAPAN",
    chapters: ["The series", "A closer look"],
    serviceLabel: "SERVICE TODAY",
    serviceTitle: "On the line",
    modelLabel: "MODEL",
    modelTitle: "A study in form",
    historyLabel: "HISTORY",
    historyTitle: "On the timeline",
    specsLabel: "SPECIFICATIONS",
    specsTitle: "At a glance",
    colophonLabel: "COLOPHON",
    colophonTitle: "Sources & model notes",
    modelNoteLabel: "MODEL NOTE",
    sourcesLabel: "SOURCES",
    scrollHint: "SCROLL TO MOVE THROUGH THE STORY · DRAG TO LOOK AROUND",
    scrollLabel: "Continue",
    historyEmpty: "Verified history notes will be added in a future update.",
    specsEmpty: "Verified specifications will be added in a future update.",
    liveryLabel: "LIVERY",
    liveryEmpty: "Model in progress",
    sourceLink: "Open source",
  },
  ja: {
    alt: "EN",
    simulatorLink: "Nゲージ",
    simulatorKicker: "Nゲージ / 1:150",
    simulatorTitle: "レイアウトで走らせる",
    simulatorText: "実在のKATO線路で組んだ鉄道模型の上で、車両を運転できます。実際に組むための部品表も付いています。",
    morning: "朝",
    night: "夜",
    homeTitle: "西武鉄道図鑑 — Seibu trains",
    homeDescription: "西武鉄道の車両を、3Dモデルと出典付きの記録で紹介する日英対応のビジュアル図鑑。",
    kicker: "西武鉄道・ビジュアル図鑑",
    headline: "電車の記憶を、走らせる。",
    intro: "かたち、運行、そして沿線の風景から、車両の物語をたどります。",
    arcLabel: "車両のラインアップ",
    arcHint: "ドラッグ・スクロール・矢印キー ↔",
    arcAccessible: "西武鉄道の曲線ラインアップ",
    arcCaption: "特急から通勤車両まで、車両の記録",
    loadingLabel: "読込中",
    openDossier: "車両情報を見る →",
    previous: "前の車両",
    next: "次の車両",
    indexKicker: "車両図鑑 / 01",
    indexTitle: "車両一覧",
    indexHint: "車両を選んで記録を見る",
    inProgress: "モデルを準備中",
    ready: "インタラクティブモデル",
    footer: "西武鉄道の車両記録を少しずつ追加しています。",
    backToIndex: "一覧",
    routeLabel: "西武鉄道 · 日本",
    chapters: ["車両について", "デザインを見る"],
    serviceLabel: "現在の運行",
    serviceTitle: "路線を走る",
    modelLabel: "モデル",
    modelTitle: "かたちの記録",
    historyLabel: "歴史",
    historyTitle: "車両の歩み",
    specsLabel: "主要諸元",
    specsTitle: "車両データ",
    colophonLabel: "出典・制作",
    colophonTitle: "出典とモデルについて",
    modelNoteLabel: "モデルについて",
    sourcesLabel: "出典",
    scrollHint: "スクロールで物語をたどる · ドラッグで視点を変更",
    scrollLabel: "続きを見る",
    historyEmpty: "確認できた歴史情報を今後追加します。",
    specsEmpty: "確認できた車両データを今後追加します。",
    liveryLabel: "塗装",
    liveryEmpty: "モデルを準備中",
    sourceLink: "出典を開く",
  },
};

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

const jaTitleLines = new Map([
  ["電車の記憶を、走らせる。", ["電車の記憶を、", "走らせる。"]],
  ["ニューレッドアロー", ["ニューレッドアロー"]],
  ["サステナ車両", ["サステナ車両"]],
  ["レオライナー", ["レオライナー"]],
  ["52席の至福", ["52席の", "至福"]],
  ["スマイルトレイン", ["スマイル", "トレイン"]],
]);

function displayTitleMarkup(value, lang) {
  if (lang !== "ja") return escapeHTML(value);
  const lines = jaTitleLines.get(value) ?? [value];
  return lines.map(line => `<span class="display-title-line">${escapeHTML(line)}</span>`).join('<br class="display-title-break">');
}

function displayTitleStyle(value, lang, desktopWidth, mobileWidth) {
  if (lang !== "ja") return "";
  const lines = jaTitleLines.get(value) ?? [value];
  const longestLine = Math.max(1, ...lines.map(line => Array.from(line).length));
  const desktopSize = Math.min(142, Math.floor(desktopWidth / longestLine));
  const mobileSize = Math.min(76, Math.floor(mobileWidth / longestLine));
  return `style="--ja-display-title-size:${desktopSize}px;--ja-display-title-size-mobile:${mobileSize}px"`;
}

function safeJSON(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function fill(template, values) {
  return template.replace(/%%([A-Z0-9_]+)%%/g, (token, key) => {
    if (!(key in values)) throw new Error(`Template value not provided: ${key}`);
    return String(values[key]);
  });
}

function alternates(enPath, jaPath) {
  return [
    `<link rel="alternate" hreflang="en" href="${origin}${enPath}">`,
    `<link rel="alternate" hreflang="ja" href="${origin}${jaPath}">`,
    `<link rel="alternate" hreflang="x-default" href="${origin}${enPath}">`,
  ].join("\n  ");
}

function homePath(lang) {
  return lang === "ja" ? "/ja/" : "/";
}

function trainPath(lang, id) {
  return `${lang === "ja" ? "/ja" : ""}/trains/${id}/`;
}

function modelPath(file) {
  if (!file) return "";
  return file.startsWith("/") ? file : `/models/${file}`;
}

function heroModelPath(file) {
  const fullPath = modelPath(file);
  const filename = fullPath.split("/").at(-1);
  const heroFilename = filename.replace(/\.glb$/, "-hero.glb");
  return modelFiles.has(heroFilename) ? `/models/${heroFilename}` : fullPath;
}

function scenePreloads(script, model, param, alternatives) {
  const link = `<link rel="preload" as="fetch" crossorigin href="${escapeHTML(assetUrl(model))}">`;
  const hdrScript = `<script>window.__seibuHdr = fetch("${escapeHTML(assetUrl("/assets/railway.hdr"))}").then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))).catch(() => {});</script>`;
  const posterPreload = script === "fleet"
    ? `<link rel="preload" as="image" fetchpriority="high" href="${assetUrl("/posters/001.webp")}">`
    : "";
  const versionedAlternatives = alternatives.map(([key, url]) => [key, assetUrl(url)]);
  const preload = alternatives.length ? `<template id="scene-model-preload">${link}</template>
  <script>{
    const hint = document.getElementById("scene-model-preload").content.firstElementChild;
    const value = new URLSearchParams(location.search).get("${param}");
    const alternate = new Map(${safeJSON(versionedAlternatives)}).get(${param === "focus" ? "Number(value)" : "value"});
    if (alternate) hint.href = alternate;
    document.head.append(hint);
  }</script>` : link;
  return [
    "/assets/vendor/three/build/three.module.min.js",
    "/assets/vendor/three/examples/jsm/loaders/GLTFLoader.js",
    "/assets/vendor/three/examples/jsm/loaders/RGBELoader.js",
    "/assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
    "/assets/js/site.js",
    "/assets/js/track.js",
    `/assets/js/${script}.js`,
  ].map(url => `<link rel="modulepreload" href="${assetUrl(url)}">`).concat(preload, hdrScript, posterPreload).join("\n  ");
}

function localizedName(train, lang) {
  const name = train.name[lang];
  return lang === "en" ? name.replace(/\bseries\b/gi, "Series") : name;
}

function silhouette() {
  return `<svg class="train-silhouette" viewBox="0 0 360 132" role="img" aria-label="">
    <path d="M28 92V51c0-18 14-31 33-31h215c24 0 42 13 53 32l15 24v16H28Z" />
    <path d="M47 51c0-13 10-21 22-21h48v39H47V51Zm83-21h47v39h-47V30Zm82 0h47v39h-47V30Zm67 2c15 4 26 14 35 29l5 8h-40V32Z" />
    <path d="M24 93h322M55 95a13 13 0 1 0 26 0m210 0a13 13 0 1 0 26 0" />
  </svg>`;
}

function posterFilename(hero) {
  return `${hero.split(/[?#]/, 1)[0].split("/").at(-1).replace(/-hero\.glb$/, "")}.webp`;
}

function posterMarkup() {
  return `<img class="fleet-poster" id="fleet-poster" src="${assetUrl("/posters/001.webp")}" alt="" decoding="async" fetchpriority="high">`;
}

function fleetIndex(lang) {
  return homeEntries.map(({ train }, index) => `<button class="fleet-index-button ${index === 0 ? "is-current" : ""}" type="button" data-focus-index="${index}" aria-label="${String(index + 1).padStart(2, "0")} — ${escapeHTML(localizedName(train, lang))}" aria-current="${index === 0 ? "true" : "false"}">${String(index + 1).padStart(2, "0")}</button>`).join("");
}

function indexRows(lang) {
  return trains.map((train, index) => {
    const nickname = train.nickname[lang];
    return `<a class="index-row" href="${trainPath(lang, train.id)}">
      <span class="index-number mono">${String(index + 1).padStart(2, "0")}</span>
      <span class="index-title"><span class="index-series">${escapeHTML(localizedName(train, lang))}</span>${nickname ? `<span class="index-nickname">${escapeHTML(nickname)}</span>` : ""}</span>
      <span class="index-arrow" aria-hidden="true">↗</span>
    </a>`;
  }).join("");
}

function buildHome(lang) {
  const text = copy[lang];
  const enPath = homePath("en");
  const jaPath = homePath("ja");
  const canonical = `${origin}${homePath(lang)}`;
  const payload = homeEntries.map(({ train, livery, hero }) => ({
    id: train.id,
    name: train.name,
    nickname: train.nickname,
    trackType: train.trackType,
    livery: livery?.id ?? null,
    hero: assetUrl(hero),
    poster: assetUrl(`/posters/${posterFilename(hero)}`),
    href: `${trainPath(lang, train.id)}${livery ? `?livery=${encodeURIComponent(livery.id)}` : ""}`,
  }));
  const html = fill(templates.home, {
    LANG: lang,
    TITLE: escapeHTML(text.homeTitle),
    DESCRIPTION: escapeHTML(text.homeDescription),
    CANONICAL: canonical,
    OG_IMAGE: `${origin}${assetUrl("/posters/lineup.webp")}`,
    OG_ALT: escapeHTML(text.arcCaption),
    ALTERNATES: alternates(enPath, jaPath),
    SITE_CSS_URL: assetUrl("/assets/css/site.css"),
    SIMULATOR_CSS_URL: assetUrl("/assets/css/simulator.css"),
    IMPORT_MAP: importMapMarkup(),
    ASSET_MANIFEST: safeJSON(assetManifest()),
    SCENE_PRELOADS: scenePreloads("fleet", payload[0].hero, "focus",
      payload.slice(1).map((entry, index) => [index + 2, entry.hero])),
    HOME_URL: homePath(lang),
    SIMULATOR_URL: lang === "ja" ? "/ja/ngauge/" : "/ngauge/",
    SIMULATOR_LINK: text.simulatorLink,
    SIMULATOR_KICKER: text.simulatorKicker,
    SIMULATOR_TITLE: text.simulatorTitle,
    SIMULATOR_TEXT: text.simulatorText,
    ALT_LANG_URL: lang === "en" ? jaPath : enPath,
    ALT_LANG: lang === "en" ? "ja" : "en",
    ALT_LANG_LABEL: text.alt,
    MORNING: text.morning,
    NIGHT: text.night,
    KICKER: text.kicker,
    HEADLINE: displayTitleMarkup(text.headline, lang),
    HEADLINE_STYLE: displayTitleStyle(text.headline, lang, 760, 356),
    INTRO: text.intro,
    ARC_LABEL: text.arcLabel,
    ARC_HINT: text.arcHint,
    ARC_ACCESSIBLE: text.arcAccessible,
    ARC_CAPTION: text.arcCaption,
    LOADING_LABEL: text.loadingLabel,
    OPEN_DOSSIER: text.openDossier,
    PREVIOUS: text.previous,
    NEXT: text.next,
    FLEET_COUNT: String(homeEntries.length).padStart(2, "0"),
    FLEET_POSTERS: posterMarkup(),
    FLEET_INDEX: fleetIndex(lang),
    FLEET_INFO_CLASS: homeEntries.length > 10 ? "fleet-info--extended" : "",
    FLEET_INDEX_CLASS: homeEntries.length > 10 ? "fleet-index--compact" : "",
    INDEX_KICKER: text.indexKicker,
    INDEX_TITLE: text.indexTitle,
    INDEX_HINT: text.indexHint,
    INDEX: indexRows(lang),
    FOOTER: text.footer,
    BACK_TO_INDEX: text.backToIndex,
    SITE_SCRIPT_URL: assetUrl("/assets/js/site.js"),
    FLEET_SCRIPT_URL: assetUrl("/assets/js/fleet.js"),
    HOME_DATA: safeJSON({ lang, trains: payload }),
  });
  const path = lang === "ja" ? join(dist, "ja/index.html") : join(dist, "index.html");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html);
}

function paragraphs(value) {
  return value.split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
}

function makeChapters(train, lang, text) {
  return paragraphs(train.intro[lang]).map((paragraph, index) => {
    const number = String(index + 1).padStart(2, "0");
    const title = text.chapters[index] ?? `${text.chapters[0]} ${number}`;
    return `<section class="train-section chapter ${index % 2 ? "chapter-right" : ""}" id="chapter-${index + 1}" data-shot="${index + 1}">
      <div class="chapter-card">
        <p class="eyebrow mono">[ ${lang === "en" ? "CHAPTER" : "章"} ${number} ]</p>
        <h2>${escapeHTML(title)}</h2>
        <p class="body-copy">${escapeHTML(paragraph)}</p>
      </div>
    </section>`;
  }).join("");
}

function historyHTML(train, lang, text) {
  if (!train.history.length) return `<p class="empty-note">${escapeHTML(text.historyEmpty)}</p>`;
  return train.history.map(item => `<div class="timeline-row">
    <span class="timeline-year mono">${escapeHTML(item.year)}</span>
    <p>${escapeHTML(item[lang])}</p>
  </div>`).join("");
}

function specsHTML(train, lang, text) {
  if (!train.specs.length) return `<p class="empty-note">${escapeHTML(text.specsEmpty)}</p>`;
  return `<table class="spec-table mono"><tbody>${train.specs.map(item => `<tr>
    <th scope="row">${escapeHTML(item.label[lang])}</th>
    <td>${escapeHTML(item.value[lang])}</td>
  </tr>`).join("")}</tbody></table>`;
}

function liveryHTML(train, lang, text) {
  const available = train.liveries.filter(livery => livery.glb);
  if (available.length < 2) return "";
  return `<div class="livery-switcher">
    <p class="livery-label mono">${text.liveryLabel}</p>
    <div class="livery-buttons" role="group" aria-label="${text.liveryLabel}">
      ${available.map((livery, index) => `<button type="button" class="livery-button ${index === 0 ? "is-active" : ""}" data-livery="${escapeHTML(livery.id)}" data-glb="${escapeHTML(assetUrl(modelPath(livery.glb)))}" data-hero-glb="${escapeHTML(assetUrl(heroModelPath(livery.glb)))}" data-note="${escapeHTML(livery.note[lang])}" aria-pressed="${index === 0}">
        ${escapeHTML(livery.name[lang])}
      </button>`).join("")}
    </div>
    <p class="livery-note" aria-live="polite">${escapeHTML(train.liveries[0].note[lang])}</p>
  </div>`;
}

function buildTrain(train, lang) {
  const text = copy[lang];
  const enPath = trainPath("en", train.id);
  const jaPath = trainPath("ja", train.id);
  const canonical = `${origin}${trainPath(lang, train.id)}`;
  const introText = paragraphs(train.intro[lang]).join(" ");
  const description = `${train.tagline[lang]} ${introText}`.slice(0, 175);
  const chapterHTML = makeChapters(train, lang, text);
  const chapterCount = paragraphs(train.intro[lang]).length;
  const serviceShot = chapterCount + 1;
  const modelShot = serviceShot + 1;
  const detailShot = modelShot + 1;
  const fallbackLabel = train.status === "ready"
    ? lang === "en" ? "INTERACTIVE MODEL" : "インタラクティブモデル"
    : text.inProgress;
  const fallback = `<div class="stage-placeholder" data-stage-fallback aria-hidden="true">${silhouette()}<span class="mono">[ ${fallbackLabel} ]</span></div>`;
  const seriesName = localizedName(train, lang);
  const displayTitle = train.nickname[lang] || seriesName.replace(lang === "en" ? /^Seibu\s+/ : /^西武/, "");
  const titleClass = Array.from(displayTitle).length > 14 ? "hero-copy--long-title" : "";
  const [defaultLivery, ...alternateLiveries] = train.liveries.filter(livery => livery.glb);
  const progress = Array.from({ length: detailShot + 1 }, (_, index) => `<span class="${index === 0 ? "on" : ""}" data-progress>${String(index + 1).padStart(2, "0")}</span>`).join("");
  const sourceList = train.sources.map(source => `<li><a href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)} <span aria-hidden="true">↗</span></a></li>`).join("");
  const html = fill(templates.train, {
    LANG: lang,
    TITLE: escapeHTML(`${displayTitle} — ${seriesName} | Seibu trains`),
    DESCRIPTION: escapeHTML(description),
    CANONICAL: canonical,
    OG_IMAGE: `${origin}${assetUrl(`/posters/${train.id}.webp`)}`,
    OG_ALT: escapeHTML([seriesName, displayTitle].filter(Boolean).join(" — ")),
    SITE_CSS_URL: assetUrl("/assets/css/site.css"),
    IMPORT_MAP: importMapMarkup(),
    ASSET_MANIFEST: safeJSON(assetManifest()),
    ALTERNATES: alternates(enPath, jaPath),
    SCENE_PRELOADS: train.status === "ready" ? scenePreloads("train", heroModelPath(defaultLivery?.glb ?? "001.glb"),
      "livery", alternateLiveries.map(livery => [livery.id, heroModelPath(livery.glb)])) : "",
    HOME_URL: homePath(lang),
    ALT_LANG_URL: lang === "en" ? jaPath : enPath,
    ALT_LANG: lang === "en" ? "ja" : "en",
    ALT_LANG_LABEL: text.alt,
    MORNING: text.morning,
    NIGHT: text.night,
    SITE_SCRIPT_URL: assetUrl("/assets/js/site.js"),
    STAGE_FALLBACK: fallback,
    PROGRESS: progress,
    ID: escapeHTML(train.id),
    ROUTE_LABEL: escapeHTML(text.routeLabel),
    NAME: escapeHTML(seriesName),
    TITLE_CLASS: titleClass,
    TITLE_STYLE: displayTitleStyle(displayTitle, lang, 880, 330),
    NICKNAME: displayTitleMarkup(displayTitle, lang),
    TAGLINE: escapeHTML(train.tagline[lang]),
    SCROLL_HINT: text.scrollHint,
    SCROLL_LABEL: text.scrollLabel,
    CHAPTERS: chapterHTML,
    SERVICE_SHOT: serviceShot,
    SERVICE_LABEL: text.serviceLabel,
    SERVICE_TITLE: text.serviceTitle,
    SERVICE: escapeHTML(train.service[lang]),
    MODEL_SHOT: modelShot,
    MODEL_LABEL: text.modelLabel,
    MODEL_TITLE: text.modelTitle,
    MODEL_NOTES: escapeHTML(train.model_notes[lang]),
    LIVERY_CONTROLS: liveryHTML(train, lang, text),
    DETAIL_SHOT: detailShot,
    HISTORY_LABEL: text.historyLabel,
    HISTORY_TITLE: text.historyTitle,
    HISTORY: historyHTML(train, lang, text),
    SPECS_LABEL: text.specsLabel,
    SPECS_TITLE: text.specsTitle,
    SPECS: specsHTML(train, lang, text),
    COLOPHON_LABEL: text.colophonLabel,
    COLOPHON_TITLE: text.colophonTitle,
    MODEL_NOTE_LABEL: text.modelNoteLabel,
    SOURCES_LABEL: text.sourcesLabel,
    SOURCES: sourceList,
    BACK_TO_INDEX: text.backToIndex,
    TRAIN_SCRIPT: train.status === "ready" ? `<script type="module" src="${assetUrl("/assets/js/train.js")}"></script>` : "",
    TRAIN_DATA: safeJSON({
      ...train,
      lang,
      liveries: train.liveries.map(livery => ({
        ...livery,
        glb: livery.glb ? assetUrl(modelPath(livery.glb)) : null,
        heroGlb: livery.glb ? assetUrl(heroModelPath(livery.glb)) : null,
      })),
    }),
  });
  const path = trainPath(lang, train.id);
  const output = join(dist, path.slice(1), "index.html");
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, html);
}

const simulatorCopy = {
  en: { title: "N-gauge simulator | Seibu trains", description: "Run Seibu trains on a 1:150 layout built from real Kato Unitrack pieces, with a shopping list for building it at home." },
  ja: { title: "Nゲージ・シミュレーター | 西武鉄道図鑑", description: "KATOユニトラックの実在パーツで組んだ1/150レイアウトに西武の車両を走らせるシミュレーター。購入リスト付き。" },
};

function buildSimulator(lang) {
  const enPath = "/ngauge/";
  const jaPath = "/ja/ngauge/";
  const path = lang === "ja" ? jaPath : enPath;
  const html = fill(readFileSync(join(root, "templates/simulator.html"), "utf8"), {
    LANG: lang,
    TITLE: simulatorCopy[lang].title,
    DESCRIPTION: simulatorCopy[lang].description,
    CANONICAL: `${origin}${path}`,
    HOME_URL: homePath(lang),
    ALTERNATES: alternates(enPath, jaPath),
    SITE_CSS_URL: assetUrl("/assets/css/site.css"),
    SIMULATOR_CSS_URL: assetUrl("/assets/css/simulator.css"),
    SIMULATOR_SCRIPT_URL: assetUrl("/assets/js/sim/main.js"),
    IMPORT_MAP: importMapMarkup(["/assets/js/sim/main.js"]),
    SIMULATOR_ASSETS: safeJSON(simulatorManifest()),
  });
  const output = join(dist, path.slice(1), "index.html");
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, html);
}

for (const lang of ["en", "ja"]) {
  buildHome(lang);
  buildSimulator(lang);
}
for (const train of trains) {
  buildTrain(train, "en");
  buildTrain(train, "ja");
}
console.log(`Built ${trains.length * 2 + 4} static pages in ${dist}`);
