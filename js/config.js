// 遊び心地を決める数値は、すべてこのファイルにまとめる。
// 長さは m、時間は秒、速さは m/秒。風の向き dir は「的のある正面を 0 度、右が +」。

export const GAME_URL = 'https://techgymjp.github.io/kikyu/';

export const FLIGHT = {
  step: 1 / 60,        // 計算のきざみ。変えると着地点も変わる
  burnDelay: 1.5,      // 焚いてから上がり始めるまでの遅れ
  riseSpeed: 4.0,      // 焚き続けたときの上がる速さ
  sinkSpeed: 2.4,      // 離しているときの下がる速さ
  response: 1.2,       // 上下の速さが切り替わるなめらかさ（大きいほど鈍い）
  windResponse: 0.6,   // 風に乗るまでのなめらかさ
  ceiling: 105,        // これ以上は上がらない高さ
  hopHeight: 6,        // この高さに届くまでは、地面に触れても着陸にしない
};

export const LAYERS = {
  boundary: 40,        // 下の風と上の風の境目の高さ
  blend: 6,            // 境目で風が入れ替わる厚み
};

// 風の並び。target は「下の風に low 秒、上の風に high 秒乗ると着く場所」。
// 両方の風を使わないと着かないように、下と上で左右を逆にしておく。
export const WINDS = [
  { low: { dir: 32, speed: 3.2 },  high: { dir: -30, speed: 5.0 }, target: { low: 44, high: 25 } },
  { low: { dir: -36, speed: 3.0 }, high: { dir: 26, speed: 5.2 },  target: { low: 46, high: 27 } },
  { low: { dir: 24, speed: 3.6 },  high: { dir: -42, speed: 4.6 }, target: { low: 50, high: 24 } },
  { low: { dir: -28, speed: 3.4 }, high: { dir: 38, speed: 4.8 },  target: { low: 42, high: 28 } },
  { low: { dir: 42, speed: 2.8 },  high: { dir: -20, speed: 5.4 }, target: { low: 46, high: 26 } },
];

// 手がかりになる5機。端末が弱くても消さない。
// at は「横切る道のりの真ん中を通る何秒前から始めるか」、ahead は真ん中までの距離。
export const GUIDES = [
  { height: 15, at: -13, ahead: 95 },
  { height: 29, at: 3,   ahead: 150 },
  { height: 53, at: -11, ahead: 120 },
  { height: 68, at: 2,   ahead: 185 },
  { height: 84, at: -20, ahead: 200 },
];
export const GUIDE_LOOP = 64; // 横切り終えたら、この秒数でまた初めから

export const WATCH = { first: 7, normal: 3 }; // 飛び立つ前に、ほかの気球を見る時間

export const RANKS = [
  { id: 'bull', within: 1 },
  { id: 'gold', within: 5 },
  { id: 'silver', within: 15 },
  { id: 'ok', within: 30 },
];
