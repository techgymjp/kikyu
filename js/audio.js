// 音はすべて計算で作る。prepare() が終わるまでゲームは始められない。
import { compose } from './music.js';

const RATE = 22050;
let ctx, master, burner, gust, around = {}, music, tune, stage = 'paddy', look = '', loops = false, muted = false;
const buf = {};
try { muted = localStorage.getItem('kikyu.mute') === '1'; } catch {}

const pause = () => new Promise((r) => setTimeout(r)); // 画面を止めないよう小分けにする

function make(sec, fill) {
  const b = ctx.createBuffer(1, Math.round(sec * RATE), RATE);
  fill(b.getChannelData(0));
  return b;
}

export async function prepare() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };

  // つなぎ目が聞こえないよう、端を重ねた繰り返し音
  const loop = (sec, next) => make(sec, (d) => {
    const n = d.length, over = Math.round(RATE / 4), raw = new Float32Array(n + over);
    for (let i = 0; i < raw.length; i++) raw[i] = next(i / RATE);
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / over);
      d[i] = i < over ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i];
    }
  });
  let a = 0, b = 0, c = 0;
  // バーナーの「ゴオッ」
  buf.burner = loop(2, () => { const w = noise(); a += (w - a) * 0.05; b += (w - b) * 0.3; return a * 2.2 + b * 0.35; });
  // 層の境目を抜けるときの風。気球が風に乗りきると聞こえなくなる
  buf.gust = loop(3, (t) => { const w = noise(); a += (w - a) * 0.09; b += (a - b) * 0.09; return b * 3.2 * (0.75 + 0.25 * Math.sin(t * 2.1)); });
  // 川のせせらぎ
  buf.stream = loop(3.5, (t) => { const w = noise(); a += (w - a) * 0.35; b += (a - b) * 0.05; c += (w - c) * 0.02; return (a - b) * 0.32 * (0.8 + 0.2 * Math.sin(t * 7) * Math.sin(t * 2.3)) + c * 0.5; });
  // 雨。さらさらした音に、ときどき粒の音
  buf.rain = loop(3, () => { const w = noise(); a += (w - a) * 0.55; b += (a - b) * 0.12; return (a - b) * 0.3 + (noise() > 0.997 ? w * 0.35 : 0); });
  await pause();
  // 夕暮れの虫の声
  buf.insects = make(6, (d) => {
    for (const [f, at, len, vol] of [[4100, 0.2, 2.2, 0.28], [3650, 1.7, 2.4, 0.2], [4100, 3.4, 2.2, 0.24]]) {
      for (let i = 0; i < len * RATE; i++) {
        const t = i / RATE, k = t / len;
        d[Math.round(at * RATE) + i] += Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * k) * Math.max(0, Math.sin(2 * Math.PI * 21 * t)) ** 2 * vol;
      }
    }
  });
  await pause();

  // 朝の鳥。長く空けて、遠くで鳴く
  buf.birds = make(14, (d) => {
    const chirp = (at, f0, f1, len, vol) => {
      let ph = 0;
      const s = Math.round(at * RATE), n = Math.round(len * RATE);
      for (let i = 0; i < n; i++) {
        const k = i / n;
        ph += (2 * Math.PI * (f0 + (f1 - f0) * k)) / RATE;
        d[s + i] += Math.sin(ph) * Math.sin(Math.PI * k) ** 2 * vol;
      }
    };
    for (const [at, vol] of [[0.8, 0.5], [6.2, 0.25], [10.5, 0.4]]) {
      for (let i = 0; i < 5; i++) chirp(at + i * 0.17, 3300 + (i % 2) * 500, 4200 - (i % 3) * 300, 0.1, vol);
    }
    // 遠くの犬
    for (const at of [12.3, 12.75]) for (let i = 0, ph = 0, lp = 0; i < 0.2 * RATE; i++) {
      const k = i / (0.2 * RATE);
      ph += (2 * Math.PI * (520 - 240 * k)) / RATE;
      lp += (Math.sign(Math.sin(ph)) * 0.6 + noise() * 0.25 - lp) * 0.22;
      d[Math.round(at * RATE) + i] += lp * Math.sin(Math.PI * k) * 0.35;
    }
    for (const at of [3.6, 8.6]) { chirp(at, 2500, 2350, 0.32, 0.3); chirp(at + 0.42, 2100, 1950, 0.5, 0.3); }
  });
  await pause();

  buf.grass = make(0.9, (d) => {
    let a = 0;
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      a += (noise() - a) * 0.45;
      d[i] = a * (1 - k) ** 2 * Math.min(1, k * 30) * (0.6 + 0.4 * Math.sin(k * 60));
    }
  });
  const song = await compose(RATE, pause);
  buf.music = make(song.length / RATE, (d) => d.set(song));
  buf.splash = make(1.2, (d) => {
    let a = 0;
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      a += (noise() - a) * (0.5 - 0.42 * k);
      d[i] = a * (1 - k) ** 1.6 * Math.min(1, k * 40) * 1.3;
    }
  });
  buf.thud = make(0.4, (d) => {
    for (let i = 0; i < d.length; i++) { const t = i / RATE; d[i] = Math.sin(2 * Math.PI * (75 - 70 * t) * t) * Math.exp(-t * 14) + noise() * 0.12 * Math.exp(-t * 30); }
  });
  buf.chime = make(1.6, (d) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, j) => {
      const s = Math.round(j * 0.1 * RATE);
      for (let i = s; i < d.length; i++) {
        const t = (i - s) / RATE;
        d[i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 4) * Math.min(1, t * 200) * 0.2;
      }
    });
  });
}

function play(name, vol, loop = false) {
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf[name];
  src.loop = loop;
  g.gain.value = vol;
  src.connect(g).connect(master);
  src.start();
  g.source = src;
  return g;
}

// 画面を触った瞬間に呼ぶ（ブラウザの決まりで、触るまで音は出せない）
export function unlock() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!loops) {
    loops = true;
    for (const n of ['birds', 'stream', 'insects', 'rain']) around[n] = play(n, 0, true);
    music = play('music', 0, true);
    tune = music.source;
    music.gain.setTargetAtTime(MUSIC, ctx.currentTime, 1.5); // ふわっと入る
    setStage(stage, look);
    gust = play('gust', 0, true);
    setAir(0, 0);
    burner = play('burner', 0, true); // 先に鳴らしておき、焚いた瞬間に音量だけ上げる
  }
}

// 舞台の音。高く上がるほど地上の音は遠くなる。slip は気球と風の速さの差
const MIX = { paddy: { birds: 0.11 }, river: { birds: 0.05, stream: 0.3 }, valley: { birds: 0.04, wind: 0.05 }, desert: { birds: 0.025, wind: 0.07 }, dusk: { insects: 0.12 } };
// 季節と天気で変わるところ
const SEASON = { rain: { rain: 0.34, stream: 0.3 }, snow: { wind: 0.05 }, winter: { wind: 0.05 } };
const mix = () => SEASON[look] || MIX[stage];
const MUSIC = 0.2; // BGMの音量。焚いている間は少し下げ、バーナーの音を立たせる
const PACE = { paddy: 1, river: 1.03, valley: 0.944, desert: 0.944, dusk: 0.89 }; // 舞台ごとに曲の高さと速さを少し変える
export function setStage(id, season) {
  stage = id;
  look = season;
  tune?.playbackRate.setTargetAtTime(PACE[id], ctx.currentTime, 0.4);
}
export function setAir(height, slip) {
  if (!gust) return;
  const near = 0.25 + 0.75 / (1 + (height / 30) ** 2), now = ctx.currentTime;
  for (const n in around) around[n].gain.setTargetAtTime((mix()[n] || 0) * near, now, 0.4);
  gust.gain.setTargetAtTime(Math.min(0.5, slip * 0.09) + (mix().wind || 0) * near, now, 0.15);
}

let burning = false;
export function setBurner(on) {
  if (!burner || on === burning) return;
  burning = on;
  music.gain.setTargetAtTime(on ? MUSIC * 0.6 : MUSIC, ctx.currentTime, on ? 0.15 : 0.8);
  burner.gain.setTargetAtTime(on ? 0.75 : 0, ctx.currentTime, on ? 0.04 : 0.12);
}
export const land = () => ctx && loops && play('grass', 0.7);
export const splash = () => ctx && loops && play('splash', 0.6);
export const thud = () => ctx && loops && play('thud', 0.7);
export const chime = () => ctx && loops && play('chime', 0.6);

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 1;
  try { localStorage.setItem('kikyu.mute', muted ? '1' : '0'); } catch {}
}
export function sleep(on) {
  if (ctx && loops) (on ? ctx.suspend() : ctx.resume()).catch(() => {});
}
