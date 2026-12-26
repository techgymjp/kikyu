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

export const TOUCH = {
  soft: 1.5,           // これより速く地面に着くと、かごが跳ねる
  kick: 0.95,          // 跳ね返る強さ
  most: 3,             // 跳ねる回数の上限
};

export const BAG = {
  minHeight: 10,       // これより低いと落とせない（真上まで降りて置くだけ、を防ぐ）
  gravity: 9.8,
  drag: 0.7,           // 空気の抵抗。大きいほどゆっくり落ちる
  windResponse: 1.5,   // 落ちながら風に流される速さ（大きいほど流されにくい）
};

export const LAYER_BLEND = 6;   // 層の境目で風が入れ替わる厚み

export const STAGES = {
  paddy: { tops: [40] },                    // 朝の田んぼ。層は2つ
  river: { tops: [28, 58],                  // 広い川原。層は3つ。×印の手前の川に落ちると失敗
    river: { z: -170, half: 14, wave: 7, length: 70 } },
  valley: { tops: [30, 60],                 // 奇岩の谷。from より奥、高さ top より下は谷の中で、風が逆になる
    valley: { from: -125, over: 20, top: 24 }, lead: 212 },
  desert: { tops: [16, 32, 48, 66] },       // 砂漠の町。層が5つと薄く、すぐ通り過ぎる
  dusk: { tops: [28, 58] },                 // 夕暮れの草原。途中で一度だけ風が変わる
};

// 1回ごとの風。look は季節と天気（looks.js）。winds は下の層から順に。
// target は [下から何番目の層, 乗る秒数] の組か、場所 {x, z} で決める。
// valley は谷の中の風。
// 夕暮れは、at 秒から over 秒かけて winds が after に変わる。
export const FLIGHTS = [
  { stage: 'paddy', look: 'spring', winds: [{ dir: 32, speed: 3.2 }, { dir: -30, speed: 5.0 }], target: [[0, 44], [1, 25]] },
  { stage: 'paddy', look: 'autumn', winds: [{ dir: -36, speed: 3.0 }, { dir: 26, speed: 5.2 }], target: [[0, 46], [1, 27]] },
  { stage: 'river', look: 'summer', winds: [{ dir: 38, speed: 2.8 }, { dir: -48, speed: 4.2 }, { dir: 12, speed: 6.0 }], target: [[0, 34], [1, 22], [2, 16]] },
  { stage: 'river', look: 'rain', winds: [{ dir: -30, speed: 3.0 }, { dir: 6, speed: 4.6 }, { dir: 50, speed: 5.4 }], target: [[0, 38], [1, 18], [2, 13]] },
  { stage: 'valley', look: 'valley', winds: [{ dir: 26, speed: 3.2 }, { dir: -34, speed: 4.4 }, { dir: 8, speed: 5.4 }], valley: { dir: 194, speed: 2.6 }, target: { x: 4, z: -205 } },
  { stage: 'valley', look: 'snow', winds: [{ dir: -30, speed: 3.0 }, { dir: 14, speed: 4.8 }, { dir: 44, speed: 5.2 }], valley: { dir: 160, speed: 3.0 }, target: { x: -6, z: -212 } },
  { stage: 'desert', look: 'desert', winds: [{ dir: 34, speed: 2.8 }, { dir: -40, speed: 3.8 }, { dir: 10, speed: 4.6 }, { dir: 52, speed: 5.0 }, { dir: -22, speed: 6.0 }], target: [[0, 26], [1, 14], [2, 14], [3, 7], [4, 8]] },
  { stage: 'desert', look: 'bloom', winds: [{ dir: -42, speed: 2.6 }, { dir: 18, speed: 4.0 }, { dir: -56, speed: 4.4 }, { dir: 36, speed: 5.2 }, { dir: 0, speed: 6.2 }], target: [[0, 26], [1, 12], [2, 9], [3, 14], [4, 8]] },
  { stage: 'dusk', look: 'dusk', winds: [{ dir: 30, speed: 3.0 }, { dir: -20, speed: 4.4 }, { dir: -46, speed: 5.4 }],
    shift: { at: 38, over: 5, after: [{ dir: -34, speed: 3.0 }, { dir: 28, speed: 4.4 }, { dir: 50, speed: 5.4 }] }, target: [[0, 38], [1, 20], [2, 6]] },
  { stage: 'dusk', look: 'winter', winds: [{ dir: -38, speed: 3.2 }, { dir: 40, speed: 4.6 }, { dir: -8, speed: 5.8 }],
    shift: { at: 30, over: 5, after: [{ dir: 36, speed: 3.0 }, { dir: -30, speed: 4.8 }, { dir: -52, speed: 5.0 }] }, target: [[0, 26], [1, 24], [2, 10]] },
];
export const SHIFT_NOTICE = 5; // ほかの気球の風は、自分よりこの秒数だけ先に変わる（前ぶれ）

// 手がかりになる5機。端末が弱くても消さない。heights は層が2つ、3つ、5つのとき。
// at は「横切る道のりの真ん中を通る何秒前から始めるか」、ahead は真ん中までの距離。
export const GUIDES = [
  { heights: [15, 14, 10], at: -13, ahead: 95 },
  { heights: [29, 37, 24], at: 3,   ahead: 150 },
  { heights: [53, 48, 40], at: -11, ahead: 120 },
  { heights: [68, 68, 57], at: 2,   ahead: 185 },
  { heights: [84, 82, 80], at: -20, ahead: 200 },
];
export const GUIDE_LOOP = 64; // 横切り終えたら、この秒数でまた初めから

export const WATCH = { first: 7, normal: 3 }; // 飛び立つ前に、ほかの気球を見る時間

export const REWIND = { back: 20, wait: 2.5, ask: 9 }; // 広告を見て戻る秒数、着陸から案内までの間、案内を出しておく時間

export const RANKS = [
  { id: 'bull', within: 1 },
  { id: 'gold', within: 5 },
  { id: 'silver', within: 15 },
  { id: 'ok', within: 30 },
];
