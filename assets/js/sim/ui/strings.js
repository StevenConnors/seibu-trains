export const lang = globalThis.document?.documentElement.lang === "ja" ? "ja" : "en";
const words = {
  layout: ["Layout", "レイアウト"], trains: ["Trains", "列車"], plan: ["Track plan", "配線図"], parts: ["Parts list", "部品表"], build: ["Build", "自作"], settings: ["Settings", "設定"],
  close: ["Close", "閉じる"], throttle: ["Throttle", "速度つまみ"], direction: ["Direction", "進行方向"], forward: ["Forward", "前進"], backward: ["Reverse", "後進"], stop: ["Stop", "停止"],
  previous: ["Previous train", "前の列車"], next: ["Next train", "次の列車"], camera: ["Camera", "カメラ"], time: ["Time of day", "時刻"], pause: ["Pause", "一時停止"], resume: ["Resume", "再開"],
  sound: ["Sound", "サウンド"], hide: ["Hide controls (H)", "操作盤を隠す (H)"], show: ["Show controls", "操作盤を表示"], kmh: ["scale km/h", "スケール km/h"],
  orbit: ["Orbit", "周回"], trackside: ["Lineside", "沿線"], cab: ["Cab", "運転台"], follow: ["Follow", "追跡"], drone: ["Drone", "空撮"], table: ["Table", "全景"],
  desk: ["Cabs", "運転盤"], cabName: ["Cab", "運転台"], levers: ["Track switches", "ポイントてこ"], allStraight: ["All straight", "全て直進"], yardEntry: ["Yard", "入庫"],
  leverHelp: ["Flip a lever to throw that switch. The coloured lines show where each train is heading.", "てこでポイントを転換します。色の線は各列車の進路です。"],
  leverWaits: ["A train is using that switch. It will move as soon as the train has cleared it.", "列車が通過中です。通過後に転換します。"],
  noTurnouts: ["This map has no track switches. Both cabs still work.", "このレイアウトにポイントはありません。運転台は使えます。"], waiting: ["waiting for a train", "転換待ち"], inUse: ["in use", "使用中"], kDesk: ["Cabs; then W S and ↑ ↓ drive A and B", "運転盤（A: W S、B: ↑ ↓）"],
  maps: ["Choose a map", "レイアウトを選ぶ"], openMap: ["Open", "開く"], current: ["Showing now", "表示中"], trainsCount: ["trains", "編成"], trackPieces: ["track pieces", "線路部品"], sidings: ["yard roads", "留置線"],
  running: ["Running", "走行中"], stopped: ["Standing", "停車中"], station: ["At the platform", "駅に停車中"], signal: ["Held at a signal", "信号待ち"], buffer: ["At the end of track", "線路終端"], parked: ["In the yard", "留置中"], shunting: ["Running to the yard", "入庫中"],
  nextStop: ["Next stop", "次は"], cars: ["cars", "両"], dispatch: ["Send out", "出庫"], stable: ["To the yard", "入庫"], remove: ["Remove", "撤去"], stops: ["Stop at stations", "駅に停車"], model: ["Series", "形式"], livery: ["Livery", "塗装"],
  add: ["Add a train", "列車を追加"], addButton: ["Place on the track", "線路に載せる"], fewer: ["Fewer cars", "減車"], more: ["More cars", "増車"], drive: ["Drive", "運転する"], driving: ["Driving", "運転中"],
  place: ["Place", "場所"], anywhere: ["First free track", "空いている線路"], mainLine: ["Main line", "本線"], yard: ["Yard", "車両基地"], noSpace: ["No free track for a train that long.", "その長さの列車を置ける線路がありません。"], loading: ["Loading", "読込中"],
  opposing: ["A train is coming the other way. Move it first.", "対向列車がいるため出庫できません。"], full: ["No free siding is long enough.", "空いている留置線がありません。"], unreachable: ["This train's track does not lead to the yard.", "この線路からは留置線に入れません。"], busy: ["This train is already on the move to the yard.", "すでに入庫中です。"],
  locked: ["A train holds that turnout.", "列車が進路を確保しているため転換できません。"], turnout: ["Turnout", "ポイント"], straight: ["Straight", "直進"], diverging: ["Diverging", "分岐"], tapTurnout: ["Tap a turnout to throw it. Tap a train to drive it.", "ポイントを押すと転換、列車を押すと運転できます。"],
  clear: ["Clear", "進行"], caution: ["Caution", "注意"], danger: ["Stop", "停止"],
  item: ["Item", "品番"], name: ["Name", "品名"], needed: ["Need", "必要数"], packs: ["Packs", "購入数"], price: ["Price", "単価"], total: ["Total", "合計"], csv: ["Download CSV", "CSVを保存"], print: ["Print", "印刷"], source: ["source", "出典"],
  partsIntro: ["Everything to buy to build this layout at home.", "このレイアウトを実際に組むための購入リストです。"], unpriced: ["Prices are not available yet; quantities come from the track plan.", "価格は未登録です。数量は配線図から計算しています。"], unverified: ["price not verified", "価格未確認"],
  buildIntro: ["Lay pieces end to end. Bring the line back to its start to close the loop.", "部品を順につなぎ、始点まで戻すとループになります。"], mirror: ["Curve right", "右カーブ"], undo: ["Delete last", "最後を削除"], clearAll: ["Clear", "すべて削除"], pieces: ["pieces", "本"], closed: ["Closed loop", "ループ完成"], gap: ["Gap", "すき間"], angle: ["angle", "角度"], empty: ["Choose a first piece", "最初の部品を選択"],
  run: ["Run trains on it", "列車を走らせる"], share: ["Copy link", "リンクをコピー"], copied: ["Link copied", "コピーしました"], example: ["Start from an oval", "オーバルから始める"], single: ["Single track", "単線"], double: ["Double track", "複線"], custom: ["My layout", "自作レイアウト"], straightPieces: ["Straight", "直線"], curves: ["Curves", "曲線"], special: ["Special", "その他"], overlap: ["Track crosses itself", "線路が重なっています"],
  quality: ["Picture quality", "画質"], auto: ["Auto", "自動"], low: ["Low", "低"], medium: ["Medium", "中"], high: ["High", "高"], volume: ["Volume", "音量"], keys: ["Keyboard", "キーボード操作"], off: ["Off", "オフ"], on: ["On", "オン"],
  kThrottle: ["Throttle", "加減速"], kTrains: ["Previous / next train", "列車の選択"], kCamera: ["Camera", "カメラ"], kPanels: ["Trains, plan, parts, build", "列車・配線図・部品表・自作"], kHide: ["Hide controls", "操作盤を隠す"],
  noTrains: ["No trains on the layout", "列車がありません"], failed: ["Could not load this.", "読み込めませんでした。"], home: ["Seibu trains home", "西武鉄道図鑑トップ"],
};
export const t = key => words[key]?.[lang === "ja" ? 1 : 0] ?? key;
export const pick = value => typeof value === "string" ? value : value?.[lang] ?? value?.en ?? "";

// Small DOM builder: el("button.class", { onclick }, "text", child).
export function el(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split("."), svg = ["svg", "g", "path", "circle", "rect", "text", "line", "polyline"].includes(tag);
  const node = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  if (classes.length) node.setAttribute("class", classes.join(" "));
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && !svg && key !== "list") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`seibu-sim.${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`seibu-sim.${key}`, JSON.stringify(value)); } catch { /* private mode or full */ } },
};
