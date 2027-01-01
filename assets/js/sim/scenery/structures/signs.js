import * as THREE from "three";

// Procedural sign atlas. Every business name here is invented.
const SANS = '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP","Noto Sans JP","IPAGothic",sans-serif';
const SIZE = 2048;

const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function text(g, s, x, y, size, color, { weight = 700, align = "center", max, font = SANS } = {}) {
  g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color;
  g.fillText(s, x, y, max);
}
const column = (g, s, w, y0, y1, color, k = .74) => {
  const step = (y1 - y0) / s.length, size = Math.min(w * k, step * .94);
  [...s].forEach((c, i) => text(g, c === "ー" ? "｜" : c, w / 2, y0 + step * (i + .5), size, color, { weight: 800 }));
};

export const BLADES = [
  ["麻雀さくら", "#f4f1e6", "#b3261e"], ["歯科クリニック", "#eef6f8", "#1b6f8f"], ["居酒屋まる八", "#b02a1c", "#fff3d8"], ["英会話ルーム", "#1f4f8c", "#ffffff"],
  ["カラオケ金星", "#e8b21a", "#31160c"], ["ほけん相談", "#f5f5f0", "#2c7a45"], ["整体あおば", "#3b7f4e", "#ffffff"], ["珈琲みどり", "#4a2e20", "#f2dfbd"],
  ["学習塾ひかり", "#f7f3e7", "#1b3f86"], ["焼鳥とり平", "#8e1f16", "#ffe9a8"], ["質かねだ", "#163c6b", "#ffe066"], ["不動産", "#f4d21f", "#a11616"],
];
export const FASCIAS = [
  ["やおや 田なか", "#2f6a3c", "#fff6d6"], ["BAKERY こむぎ", "#f0e2c4", "#6b3d1e"], ["クリーニング 白星", "#e9f1f4", "#1e62a0"], ["中華料理 福来軒", "#b3221a", "#ffe08a"],
  ["くすり 若葉堂", "#f6f6f2", "#1f8a4c"], ["鮮魚 うおまさ", "#1d4f83", "#ffffff"], ["理容 ふじ", "#f1eee6", "#25415f"], ["書店 文月堂", "#3c4a3a", "#f3e9c9"],
  ["そば処 たぬき庵", "#3a2a20", "#eedfb8"], ["写真 カメラ館", "#e2b71d", "#2a2622"], ["はなや すみれ", "#e9d7e0", "#77325d"], ["酒 やまと屋", "#27324a", "#f0e6c8"],
];

export function createAtlas() {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d"), rects = {};
  fill(ctx, "#888", 0, 0, SIZE, SIZE);
  let x = 0, y = 0, row = 0;
  const add = (key, w, h, draw) => {
    if (x + w + 8 > SIZE) { x = 0; y += row; row = 0; }
    if (y + h + 8 > SIZE) throw new Error("Sign atlas is full");
    ctx.save(); ctx.translate(x + 4, y + 4); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); draw(ctx, w, h); ctx.restore();
    // bleed the border so mipmaps do not pick up the neighbour
    ctx.drawImage(canvas, x + 4, y + 4, 1, h, x, y + 4, 4, h); ctx.drawImage(canvas, x + 3 + w, y + 4, 1, h, x + 4 + w, y + 4, 4, h);
    ctx.drawImage(canvas, x, y + 4, w + 8, 1, x, y, w + 8, 4); ctx.drawImage(canvas, x, y + 3 + h, w + 8, 1, x, y + 4 + h, w + 8, 4);
    rects[key] = [(x + 5) / SIZE, 1 - (y + 3 + h) / SIZE, (x + 3 + w) / SIZE, 1 - (y + 5) / SIZE];
    x += w + 8; row = Math.max(row, h + 8);
  };
  BLADES.forEach(([s, bg, fg], i) => add(`blade${i}`, 72, 400, (g, w, h) => {
    fill(g, bg, 0, 0, w, h); column(g, s, w, 14, h - 52, fg);
    fill(g, fg, 0, h - 44, w, 44); text(g, `${2 + i % 5}F`, w / 2, h - 21, 32, bg, { weight: 800 });
    g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  }));
  add("vending", 120, 200, vending(["#f2f2ee", "#2b5fa8"])); add("vending2", 120, 200, vending(["#b6281f", "#f0ece0"]));
  FASCIAS.forEach(([s, bg, fg], i) => add(`fascia${i}`, 480, 64, (g, w, h) => {
    fill(g, bg, 0, 0, w, h); if (i % 3 === 0) fill(g, fg, 0, h - 7, w, 4);
    text(g, s, w * (i % 2 ? .5 : .44), h * .5, 42, fg, { max: w * .8, weight: 800 });
    text(g, `042-${300 + i * 37}-${1100 + i * 173}`, w * .985, h * .8, 11, fg, { align: "right", weight: 500 });
  }));
  add("name", 512, 192, (g, w, h) => {
    fill(g, "#f8f8f4", 0, 0, w, h); fill(g, "#17469b", 0, 138, w, 20); fill(g, "#6bb232", w * .44, 138, w * .12, 20);
    text(g, "武蔵野", w / 2, 50, 64, "#17191c"); text(g, "むさしの", w / 2, 98, 22, "#222", { weight: 600 }); text(g, "Musashino", w / 2, 122, 24, "#222", { weight: 600 });
    text(g, "◀ みどりがおか", 12, 174, 20, "#222", { align: "left", weight: 600 }); text(g, "あおばだい ▶", w - 12, 174, 20, "#222", { align: "right", weight: 600 });
  });
  add("station", 900, 110, (g, w, h) => {
    fill(g, "#f7f7f3", 0, 0, w, h); fill(g, "#17469b", 0, h - 14, w, 14); fill(g, "#17469b", 24, 20, 60, 60);
    text(g, "駅", 54, 51, 46, "#fff"); text(g, "武蔵野駅", 110, 50, 66, "#15181b", { align: "left" }); text(g, "Musashino Station", 410, 54, 44, "#15181b", { align: "left", weight: 600 });
  });
  add("exit", 300, 64, (g, w, h) => { fill(g, "#f2c40f", 0, 0, w, h); text(g, "南口", 74, h / 2, 42, "#1b1b1b"); text(g, "South Exit", 200, h / 2, 30, "#1b1b1b", { weight: 600 }); });
  add("lead", 300, 64, (g, w, h) => { fill(g, "#26292c", 0, 0, w, h); text(g, "出口 Exit ↑", 92, h / 2, 26, "#f4cf2a"); fill(g, "#17469b", 190, 10, 100, 44); text(g, "1・2番線", 240, h / 2, 22, "#fff"); });
  add("konbini", 760, 84, (g, w, h) => {
    fill(g, "#f8f8f4", 0, 0, w, h); fill(g, "#1f8f77", 0, 0, w, 16); fill(g, "#ef8b1c", 0, h - 16, w, 16);
    text(g, "まちかどマート", w * .46, h / 2, 46, "#186b59", { weight: 800 }); g.fillStyle = "#ef8b1c"; g.beginPath(); g.arc(w * .2, h / 2, 21, 0, 7); g.fill(); text(g, "ま", w * .2, h / 2 + 1, 26, "#fff");
    text(g, "24", w * .76, h / 2, 42, "#ef8b1c", { weight: 800 });
  });
  add("konbiniPole", 128, 128, (g, w, h) => { fill(g, "#f8f8f4", 0, 0, w, h); fill(g, "#1f8f77", 0, 0, w, 22); fill(g, "#ef8b1c", 0, h - 22, w, 22); text(g, "まちかど", w / 2, 50, 27, "#186b59", { weight: 800 }); text(g, "マート", w / 2, 82, 30, "#186b59", { weight: 800 }); });
  add("koban", 300, 60, (g, w, h) => { fill(g, "#f4f4ef", 0, 0, w, h); text(g, "武蔵野駅前交番", w / 2 + 8, h / 2 - 4, 32, "#1d2b45"); text(g, "KOBAN", w / 2 + 8, h - 9, 13, "#1d2b45"); });
  add("restaurant", 560, 100, (g, w, h) => { fill(g, "#a53a1f", 0, 0, w, h); text(g, "ファミリーダイニング", w / 2, 24, 25, "#ffe7b5"); text(g, "ひだまり", w / 2, 65, 52, "#fff8e4", { weight: 800 }); });
  add("parking", 128, 190, (g, w, h) => { fill(g, "#f4d21f", 0, 0, w, h); fill(g, "#1a4fa0", 14, 12, 100, 84); text(g, "P", 64, 56, 84, "#fff", { weight: 800 }); text(g, "空車", 64, 120, 34, "#157a3a"); text(g, "30分 200円", 64, 154, 20, "#222"); text(g, "最大 900円", 64, 177, 17, "#b02020"); });
  add("parkingBays", 512, 256, (g, w, h) => {
    fill(g, "#57585a", 0, 0, w, h); for (let i = 0; i < 4200; i++) { const a = (i * 7919 % 10007) / 10007, b = (i * 6101 % 9973) / 9973; fill(g, i % 2 ? "rgba(0,0,0,.14)" : "rgba(255,255,255,.07)", a * w, b * h, 2, 2); }
    for (let i = 0; i <= 5; i++) fill(g, "#dddbd2", 6 + i * (w - 16) / 5, 20, 5, h * .8); for (let i = 0; i < 5; i++) text(g, String(i + 1), 6 + (i + .5) * (w - 16) / 5, h * .9, 24, "#dddbd2");
    for (let i = 0; i < 6; i++) { const a = (i * 373 % 480), b = 60 + i * 97 % 130, r = g.createRadialGradient(a, b, 0, a, b, 22); r.addColorStop(0, "rgba(20,18,16,.3)"); r.addColorStop(1, "rgba(20,18,16,0)"); g.fillStyle = r; g.fillRect(a - 22, b - 22, 44, 44); }
  });
  add("billboard0", 420, 220, (g, w, h) => { const a = g.createLinearGradient(0, 0, w, h); a.addColorStop(0, "#1b5f9c"); a.addColorStop(1, "#7cc3df"); g.fillStyle = a; g.fillRect(0, 0, w, h); text(g, "住まいの相談", w / 2, 70, 54, "#fff"); text(g, "武蔵野ホーム", w / 2, 150, 46, "#fff6b0", { weight: 800 }); text(g, "駅前徒歩1分", w / 2, 196, 24, "#fff"); });
  add("billboard1", 420, 220, (g, w, h) => { fill(g, "#f3ead2", 0, 0, w, h); g.fillStyle = "#c33d24"; g.beginPath(); g.arc(92, 110, 66, 0, 7); g.fill(); text(g, "湯", 92, 112, 80, "#fff"); text(g, "天然温泉", 285, 78, 52, "#6b2415"); text(g, "むさしの湯", 285, 148, 44, "#c33d24", { weight: 800 }); });
  for (let p = 0; p < 4; p++) add(`poster${p}`, 90, 126, (g, w, h) => { const c = [["#1d6f9f", "#f5efe0"], ["#c9522b", "#fbe3a2"], ["#3f7f4a", "#f0f4e1"], ["#e7d9bd", "#8d2b3a"]][p]; fill(g, c[0], 0, 0, w, h); g.fillStyle = c[1]; g.beginPath(); g.moveTo(0, h * .7); g.lineTo(w * .4, h * .32); g.lineTo(w * .62, h * .55); g.lineTo(w * .8, h * .4); g.lineTo(w, h * .7); g.fill(); text(g, ["海へ行こう", "秋まつり", "高原散歩", "絵画展"][p], w / 2, h * .84, 16, c[1]); });
  add("clock", 96, 96, (g, w) => { fill(g, "#4c5053", 0, 0, w, w); g.fillStyle = "#fbfbf6"; g.beginPath(); g.arc(48, 48, 43, 0, 7); g.fill(); g.strokeStyle = "#15171a"; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(48 + Math.sin(a) * 33, 48 - Math.cos(a) * 33); g.lineTo(48 + Math.sin(a) * 40, 48 - Math.cos(a) * 40); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(48, 48); g.lineTo(62, 34); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(48, 48); g.lineTo(28, 20); g.stroke(); });
  add("fan", 96, 96, (g, w) => { fill(g, "#cfcfc8", 0, 0, w, w); g.fillStyle = "#33373a"; g.beginPath(); g.arc(48, 48, 41, 0, 7); g.fill(); g.strokeStyle = "#a9aba6"; g.lineWidth = 2.2; for (let r = 7; r < 42; r += 7) { g.beginPath(); g.arc(48, 48, r, 0, 7); g.stroke(); } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(48, 48); g.lineTo(48 + Math.cos(a) * 41, 48 + Math.sin(a) * 41); g.stroke(); } });
  add("solar", 256, 160, (g, w, h) => { fill(g, "#16233f", 0, 0, w, h); g.strokeStyle = "#8f9aa8"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.lineWidth = .7; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(i * 8, 0); g.lineTo(i * 8, h); g.stroke(); } });
  add("bus", 420, 130, (g, w, h) => { g.clearRect(0, 0, w, h); text(g, "バ ス", w / 2, h / 2, 90, "#e6e3d6", { weight: 800 }); });
  add("taxi", 420, 130, (g, w, h) => { g.clearRect(0, 0, w, h); text(g, "TAXI", w / 2, h / 2, 90, "#e6e3d6", { weight: 800 }); });
  add("busSign", 200, 62, (g, w, h) => { fill(g, "#1d4f9c", 0, 0, w, h); text(g, "バスのりば", w / 2, h / 2, 34, "#fff"); });
  add("taxiSign", 200, 62, (g, w, h) => { fill(g, "#2b2f31", 0, 0, w, h); text(g, "タクシー", w / 2, h / 2, 36, "#ffd84a"); });
  add("crew", 420, 56, (g, w, h) => { fill(g, "#eceae2", 0, 0, w, h); text(g, "武蔵野車両管理所", w / 2, h / 2, 36, "#1e3357"); });
  add("post", 420, 56, (g, w, h) => { fill(g, "#c8281e", 0, 0, w, h); text(g, "〒 武蔵野緑町郵便局", w / 2, h / 2, 36, "#fff"); });
  add("bikes", 300, 56, (g, w, h) => { fill(g, "#246b4a", 0, 0, w, h); text(g, "駅前駐輪場", w / 2, h / 2, 36, "#fff"); });
  function vending([body, accent]) {
    return (g, w, h) => {
      fill(g, body, 0, 0, w, h); fill(g, accent, 0, 0, w, 16); fill(g, "#e6eef0", 9, 22, 102, 92);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) { fill(g, ["#c6302b", "#2e6db4", "#e9b222", "#2f7e4b", "#5b3420", "#eee"][(r * 5 + c * 3) % 6], 13 + c * 12, 28 + r * 29, 7, 18); fill(g, "#77828a", 11 + c * 12, 48 + r * 29, 11, 3); }
      fill(g, accent, 9, 120, 62, 34); fill(g, "#1c1e20", 14, 166, 80, 20); fill(g, "#aeb4b6", 84, 122, 24, 30);
    };
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, rects, used: y + row };
}
