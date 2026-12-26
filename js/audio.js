// 音はすべて計算で作る。prepare() が終わるまでゲームは始められない。
const RATE = 22050;
let ctx, master, burner, loops = false, muted = false;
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

  // バーナーの「ゴオッ」。つなぎ目が聞こえないよう端を重ねる
  buf.burner = make(2, (d) => {
    const n = d.length, over = RATE / 4, raw = new Float32Array(n + over);
    let a = 0, b = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = noise();
      a += (w - a) * 0.05; b += (w - b) * 0.3;
      raw[i] = a * 2.2 + b * 0.35;
    }
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / over);
      d[i] = i < over ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i];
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
  return g;
}

// 画面を触った瞬間に呼ぶ（ブラウザの決まりで、触るまで音は出せない）
export function unlock() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!loops) {
    loops = true;
    play('birds', 0.09, true);
    burner = play('burner', 0, true); // 先に鳴らしておき、焚いた瞬間に音量だけ上げる
  }
}

let burning = false;
export function setBurner(on) {
  if (!burner || on === burning) return;
  burning = on;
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
