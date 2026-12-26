// BGM。空をゆっくり漂う、静かな16小節の曲を計算で作る（オリジナル）。
// 音の余韻は曲の頭へ回り込ませるので、切れ目なく繰り返せる。
const BPM = 72, BEAT = 60 / BPM, BARS = 16;
const hz = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI の音の番号から高さへ

// [低音, 和音の4音]。ニ長調
const CHORDS = [
  [38, 57, 61, 64, 66], [37, 57, 59, 64, 69], [35, 57, 62, 66, 69], [31, 59, 62, 66, 69],
  [38, 57, 62, 64, 66], [42, 57, 61, 64, 69], [43, 59, 62, 66, 71], [45, 57, 62, 64, 69],
  [35, 59, 62, 66, 69], [31, 59, 62, 66, 74], [38, 57, 62, 66, 69], [45, 57, 61, 64, 71],
  [43, 59, 62, 66, 69], [42, 57, 61, 66, 69], [40, 59, 62, 67, 69], [45, 57, 62, 64, 69],
];
// 笛の旋律 [始まる拍, 長さ, 音]。前半は休み、後半にだけ入る
const TUNE = [
  [32, 3, 78], [35, 1, 76], [36, 4, 74], [40, 2, 69], [42, 2, 74], [44, 3, 76], [47, 1, 73],
  [48, 3, 74], [51, 1, 78], [52, 3, 81], [55, 1, 78], [56, 2, 79], [58, 2, 76], [60, 3.5, 76],
];
const BELLS = [0, 2, 3, 1, 4, 3, 2, 3]; // 8分音符ごとに和音の何番目を鳴らすか（0 は休み）

export async function compose(rate, rest = async () => {}) {
  const total = Math.round(BARS * 4 * BEAT * rate), out = new Float32Array(total), echo = new Float32Array(total);
  // 倍音を重ねた1音。sin を毎回計算せず、回転で求めて軽くする
  const tone = (at, sec, note, vol, attack, decay, parts, wet, vibrato = 0) => {
    const start = Math.round(at * rate), n = Math.round(sec * rate), rise = attack * rate, fall = Math.min(n * 0.5, (decay ? 0.05 : 1.3) * rate);
    for (const [mult, amp] of parts) {
      const w = (2 * Math.PI * hz(note) * mult) / rate, c = Math.cos(w), s = Math.sin(w), damp = decay ? Math.exp(-1 / (decay * rate / mult ** 0.5)) : 1;
      let x = 0, y = 1, e = vol * amp;
      for (let i = 0; i < n; i++) {
        const nx = x * c + y * s; y = y * c - x * s; x = nx; e *= damp;
        let v = x * e;
        if (i < rise) v *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
        if (i > n - fall) v *= (n - i) / fall;
        if (vibrato) v *= 1 + vibrato * Math.sin((i / rate) * 31) * Math.min(1, i / rate);
        const k = (start + i) % total;
        out[k] += v; echo[k] += v * wet;
      }
    }
  };
  for (let bar = 0; bar < BARS; bar++) {
    const at = bar * 4 * BEAT, [bass, ...chord] = CHORDS[bar];
    tone(at, 4 * BEAT + 0.6, bass + 12, 0.2, 0.12, 2.6, [[1, 1], [2, 0.25]], 0.1);
    chord.forEach((n, i) => { // 少しずらした2音で、ゆらぎのある和音にする
      tone(at, 4 * BEAT + 1.3, n, 0.05, 1.1, 0, [[0.9985, 1], [1.0015, 1], [2, 0.16]], 0.35);
      if (i === 3) tone(at, 4 * BEAT + 1.3, n - 12, 0.04, 1.1, 0, [[1, 1]], 0.2);
    });
    BELLS.forEach((k, i) => {
      if (!k || (bar % 4 === 3 && i > 5)) return; // 4小節ごとに息つぎ
      const soft = 0.8 + 0.2 * Math.sin(bar * 2.7 + i * 1.9);
      tone(at + i * 0.5 * BEAT, 2.4, chord[k - 1] + 12, 0.085 * soft, 0.004, 0.6, [[1, 1], [2, 0.2], [4.02, 0.12]], 0.6);
    });
    await rest();
  }
  for (const [beat, len, note] of TUNE) tone(beat * BEAT, len * BEAT + 0.35, note, 0.075, 0.13, 0, [[1, 1], [2, 0.22], [3, 0.06]], 0.6, 0.09);
  await rest();
  // やまびこ。繰り返すほど丸い音になる
  let src = echo;
  for (const [sec, gain] of [[0.31, 0.42], [0.47, 0.5], [0.73, 0.5]]) {
    const next = new Float32Array(total), lag = Math.round(sec * rate);
    let lp = 0;
    for (let i = -rate; i < total; i++) { lp += (src[(i - lag + total * 2) % total] - lp) * 0.35; if (i >= 0) { next[i] = lp * gain; out[i] += next[i]; } }
    src = next;
    await rest();
  }
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < total; i++) out[i] *= 0.9 / peak;
  return out;
}
