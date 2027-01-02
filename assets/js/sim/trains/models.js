import { assetUrl } from "../assets.js";
// Trains the simulator can run. `cars` is the real formation; `defaultCars` suits a small layout.
const model = (id, en, ja, cars, topSpeedKmh, livery, options = {}) => ({
  id, name: { en, ja }, cars, defaultCars: Math.min(cars, 4), carOptions: [...new Set([2, 4, 6, 8, cars])].filter(count => count <= cars).sort((a, b) => a - b),
  livery: { en: livery[0], ja: livery[1] }, thumbnail: assetUrl(`/posters/${options.poster ?? id}.webp`), topSpeedKmh, ...options,
});
export const MODELS = [
  model("001", "001 series Laview", "001系 Laview", 8, 105, ["Laview silver", "ラビュー・シルバー"]),
  model("10000", "10000 series New Red Arrow", "10000系 ニューレッドアロー", 7, 105, ["New Red Arrow grey and red", "標準色"]),
  model("10000-classic", "10000 series Red Arrow Classic", "10000系 レッドアロークラシック", 7, 105, ["Red Arrow Classic cream and red", "レッドアロークラシック"], { poster: "10000" }),
  model("101", "101 series", "101系", 4, 105, ["Yellow and beige", "ツートンカラー"]),
  model("2000", "New 2000 series", "新2000系", 8, 105, ["Seibu yellow", "西武イエロー"]),
  model("4000", "4000 series", "4000系", 4, 105, ["Lions colours", "ライオンズカラー"]),
  model("4000-52seki", "52 Seats of Happiness", "西武 旅するレストラン 52席の至福", 4, 105, ["Four seasons of Chichibu", "52席の至福"]),
  model("6000", "6000 series", "6000系", 10, 105, ["Stainless steel and blue, white cab", "ステンレス車・白い前面"]),
  model("7000", "7000 series", "7000系", 4, 105, ["Blue and green checkerboard", "青と緑の市松模様"]),
  model("8000", "8000 series", "8000系", 6, 105, ["Seibu checkerboard", "西武の市松模様"]),
  model("9000", "9000 series", "9000系", 4, 105, ["Seibu yellow", "西武イエロー"]),
  model("20000", "20000 series", "20000系", 10, 105, ["Silver and blue", "銀色の車体に青帯"]),
  model("30000", "30000 series Smile Train", "30000系 スマイルトレイン", 10, 105, ["Smile Train", "標準塗装"]),
  model("40000", "40000 series", "40000系", 10, 105, ["Standard livery", "標準色"]),
];
