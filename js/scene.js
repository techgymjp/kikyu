// 見た目。計算結果（sim.js）を写すだけで、結果には影響しない。
import * as THREE from '../vendor/three.slim.js';
import { FLIGHTS, GUIDES, STAGES } from './config.js';
import { LOOK } from './looks.js';

const { sin, cos, PI, min, max, hypot, atan2 } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 毎回同じ景色にするための、種つきの乱数
function randomizer(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// たくさんの形を1つにまとめる。描く回数を減らしてスマホを軽くする
class Baker {
  pos = []; nor = []; col = []; uv = [];
  add(geo, color, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (matrix) g.applyMatrix4(matrix);
    const n = g.attributes.position.count, c = new THREE.Color();
    if (typeof color !== 'function') c.set(color);
    for (let i = 0; i < n; i++) {
      if (typeof color === 'function' && i % 3 === 0) c.set(color(g, i));
      this.col.push(c.r, c.g, c.b);
    }
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    return this;
  }
  quad(x0, z0, x1, z1, y, color, uvScale) {
    const c = new THREE.Color(color);
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
      this.pos.push(x, y, z); this.nor.push(0, 1, 0); this.col.push(c.r, c.g, c.b);
      this.uv.push(uvScale ? x * uvScale : 0, uvScale ? z * uvScale : 0);
    }
  }
  // 上を向いた面に雪を積もらせる
  snow(amount, from = 0.12) {
    for (let i = 0; i < this.nor.length; i += 3) {
      const k = amount * smooth(this.nor[i + 1], from, from + 0.45);
      [0.93, 0.95, 0.99].forEach((w, c) => { this.col[i + c] += (w - this.col[i + c]) * k; });
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
const at = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 球皮の断面 [半径, 高さ]。本物と同じ、下がすぼまった涙の形
const KNOTS = [[1.75, 4.9], [2.7, 6.2], [4.2, 8.5], [5.5, 11], [6.25, 13.3], [6.4, 15.2], [5.95, 17], [4.7, 18.6], [2.7, 19.6], [0, 19.95]];
const GORES = 24; // 縦に縫い合わせた布の枚数
function profile(n) {
  const out = [], K = KNOTS.length - 1;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * K, k = min(K - 1, Math.floor(f)), t = f - k;
    const q = (j, a) => KNOTS[clamp(j, 0, K)][a];
    const sp = (a) => 0.5 * (2 * q(k, a) + (q(k + 1, a) - q(k - 1, a)) * t
      + (2 * q(k - 1, a) - 5 * q(k, a) + 4 * q(k + 1, a) - q(k + 2, a)) * t * t
      + (3 * q(k, a) - q(k - 1, a) - 3 * q(k + 1, a) + q(k + 2, a)) * t * t * t);
    out.push(new THREE.Vector2(max(0, sp(0)), sp(1)));
  }
  return out;
}
function envelopeGeometry(rows, perGore) {
  const g = new THREE.LatheGeometry(profile(rows), GORES * perGore), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { // 縫い目がくぼみ、布が外へふくらむ
    const k = 0.975 + 0.045 * Math.abs(sin(PI * uv.getX(i) * GORES));
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
// 球皮の布。色分けの上に、縫い目・横の継ぎ目・しわ・下側のくすみを描く
function fabric(size, paint, rnd) {
  return canvasTexture(size, (g, s) => {
    const w = s / GORES, H = 20;
    for (let i = 0; i < GORES; i++) for (let j = 0; j < H; j++) {
      g.fillStyle = paint(i, j / H);
      g.fillRect(i * w, s - ((j + 1) * s) / H, w + 1, s / H + 1);
      g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '40,10,30'},${rnd() * 0.05})`;
      g.fillRect(i * w, s - ((j + 1) * s) / H, w + 1, s / H + 1);
    }
    g.fillStyle = 'rgba(30,10,30,.13)';
    for (let j = 1; j < H; j++) g.fillRect(0, (j * s) / H, s, max(1, s / 700));
    for (let i = 0; i < GORES; i++) {
      const f = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      f.addColorStop(0, 'rgba(40,10,30,.34)'); f.addColorStop(0.16, 'rgba(40,10,30,.05)'); f.addColorStop(0.5, 'rgba(255,255,255,.07)');
      f.addColorStop(0.84, 'rgba(40,10,30,.05)'); f.addColorStop(1, 'rgba(40,10,30,.34)');
      g.fillStyle = f; g.fillRect(i * w, 0, w, s);
      g.strokeStyle = 'rgba(40,10,30,.09)'; g.lineWidth = max(1, s / 900);
      for (let y = 0; y < s; y += s / 46) { // 縫い目から寄るしわ
        const y1 = y + rnd() * 8, l = w * (0.15 + rnd() * 0.25);
        g.beginPath(); g.moveTo(i * w, y1); g.lineTo(i * w + l, y1 + 3); g.moveTo((i + 1) * w, y1); g.lineTo((i + 1) * w - l, y1 + 3); g.stroke();
      }
    }
    const d = g.createLinearGradient(0, s * 0.68, 0, s);
    d.addColorStop(0, 'rgba(40,15,25,0)'); d.addColorStop(1, 'rgba(40,15,25,.42)');
    g.fillStyle = d; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(30,10,30,.3)'; g.fillRect(0, s * 0.105, s, s / 300); // 頂上の排気弁のふち
  });
}
// かごと金具。人も乗っている
function rigGeometry(crew) {
  const b = new Baker();
  const rod = (x0, y0, z0, x1, y1, z1, w, color) => {
    const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    b.add(new THREE.BoxGeometry(w, len, w), color, new THREE.Matrix4().compose(a.addScaledVector(d, len / 2), q, new THREE.Vector3(1, 1, 1)));
  };
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    rod(x * 0.8, 1.2, z * 0.8, x * 0.5, 2.95, z * 0.5, 0.09, 0x3d2c22); // かごの柱
    for (const k of [0.55, 1, 1.45]) { // 球皮へ張ったワイヤー
      const a = atan2(z, x) + (k - 1) * 0.8;
      rod(x * 0.5, 2.95, z * 0.5, cos(a) * 1.72, 4.95, sin(a) * 1.72, 0.035, 0x4b4650);
    }
    rod(x * 0.5, 2.95, z * 0.5, -z * 0.5, 2.95, x * 0.5, 0.08, 0x8b8d94);
  }
  for (const x of [-0.24, 0.24]) { // 2連のバーナー
    b.add(new THREE.CylinderGeometry(0.2, 0.16, 0.5, 10), 0xa9adb5, at(x, 3.1, 0));
    b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 10), 0x3a3b42, at(x, 3.3, 0));
  }
  b.add(new THREE.CylinderGeometry(1.78, 1.45, 0.75, 24, 1, true), 0x4a2330, at(0, 4.6, 0)); // 燃えにくい布のすそ
  for (const [x, z, c] of crew) {
    b.add(new THREE.CylinderGeometry(0.2, 0.25, 0.75, 8), c, at(x, 1.35, z));
    b.add(new THREE.SphereGeometry(0.17, 8, 6), 0xd9a47e, at(x, 1.9, z));
    b.add(new THREE.SphereGeometry(0.185, 8, 4, 0, PI * 2, 0, PI / 2), 0x33251f, at(x, 1.93, z));
    rod(x + 0.2, 1.6, z, 0.24, 2.6, 0, 0.08, c); // バーナーへ伸ばした腕
  }
  return b.geometry();
}
function basketGeometry() {
  const b = new Baker();
  const box = (w, h, y, c) => b.add(new THREE.BoxGeometry(w, h, w), c, at(0, y, 0));
  box(1.7, 1.12, 0.6, 0xffffff); box(1.84, 0.16, 1.2, 0x6b4028); box(1.78, 0.14, 0.08, 0x4b2c1b);
  const g = b.geometry(), uv = [];
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) uv.push((Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 0.85, p.getY(i) / 0.85);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function createScene(canvas, mobile) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const ratios = (mobile ? [1.5, 1.25, 1, 0.8] : [2, 1.5, 1.25, 1]).map((r) => min(r, window.devicePixelRatio || 1));
  let level = 0;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 130, 900);
  const camera = new THREE.PerspectiveCamera(66, 1, 1, 2600);
  const hemi = new THREE.HemisphereLight(), sunLight = new THREE.DirectionalLight();
  scene.add(hemi, sunLight);
  let rnd = randomizer(20261226);
  const speck = (g, s, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,250,210' : '20,35,10'},${rnd() * a})`; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 3); } };

  // 草や石の地面に使う、ざらつきだけの模様
  const grain = canvasTexture(256, (g, s) => {
    g.fillStyle = '#ecebe2'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,225' : '40,50,20'},.05)`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 10 + rnd() * 26, 8 + rnd() * 18, rnd() * 3, 0, 7); g.fill(); }
    speck(g, s, 5200, 0.2);
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.anisotropy = mobile ? 2 : 8;

  function buildWorld(id, lookId) {
  rnd = randomizer(20261226 + (id.charCodeAt(0) + lookId.charCodeAt(1)) * 977); // 何度作り直しても同じ景色にする
  const look = LOOK[lookId], river = STAGES[id].river;
  const bank = (x) => river.z + river.wave * sin(x / river.length); // 川の真ん中
  const near = new THREE.Group();
  // 空。色の移り変わりと、横にたなびく雲
  const far = new THREE.Group();
  const skyTex = canvasTexture(1024, (g, s) => {
    const f = g.createLinearGradient(0, 0, 0, s / 2);
    for (const [k, c] of look.sky) f.addColorStop(k, c);
    g.fillStyle = f; g.fillRect(0, 0, s, s);
    for (let i = 0; i < (look.stars || 0); i++) { // 早い星。上ほど多い
      const y = rnd() ** 1.6 * s * 0.4;
      g.fillStyle = `rgba(255,250,235,${(0.35 + rnd() * 0.6) * (1 - y / (s * 0.42))})`; g.fillRect(rnd() * s, y, 1, 1);
    }
    for (let i = 0; i < (look.tower || 0); i++) { // 入道雲。地平線から湧き上がる
      const cx = ((i + rnd() * 0.7) / look.tower) * s, w = 34 + rnd() * 40, h = 34 + rnd() * 62, base = s * 0.492;
      for (let k = 0; k < 70; k++) {
        const u = rnd(), r = (1 - u * 0.55) * (7 + rnd() * 10), x = cx + (rnd() - 0.5) * w * 2 * (1 - u * 0.62), y = base - u * h;
        for (const wrap of [-s, 0, s]) {
          const c = g.createRadialGradient(x + wrap - r * 0.3, y - r * 0.35, 0, x + wrap, y, r);
          c.addColorStop(0, 'rgba(255,255,255,.62)'); c.addColorStop(0.6, `rgba(${u < 0.3 ? '214,226,238' : '246,250,253'},.42)`); c.addColorStop(1, 'rgba(226,236,244,0)');
          g.fillStyle = c; g.fillRect(x + wrap - r, y - r, r * 2, r * 2);
        }
      }
    }
    for (let i = 0; i < 90 * (look.heavy || 1); i++) {
      const cx = rnd() * s, cy = s * ((look.heavy ? 0.1 : 0.2) + rnd() * (look.heavy ? 0.36 : 0.25)), len = 40 + rnd() * 130, low = cy / (s / 2);
      for (let k = 0; k < 14; k++) {
        const x = cx + (rnd() - 0.5) * len, y = cy + (rnd() - 0.5) * 5, w = 14 + rnd() * 34;
        for (const wrap of [-s, 0, s]) {
          g.save(); g.translate(x + wrap, y); g.scale(1, 0.13);
          const c = g.createRadialGradient(0, 0, 0, 0, 0, w), tint = look.clouds[low > 0.7 ? 1 : 0];
          c.addColorStop(0, `rgba(${tint},.13)`); c.addColorStop(1, `rgba(${tint},0)`);
          g.fillStyle = c; g.fillRect(-w, -w, w * 2, w * 2); g.restore();
        }
      }
    }
  });
  far.add(new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 20), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })));

  // 透明にすると端末によって色の点が出るため、黒地にして足し合わせる
  const glow = canvasTexture(256, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [k, c] of [[0, '#fff'], [0.05, '#fff6e0'], [0.075, '#8a6a42'], [0.14, '#54391f'], [0.35, '#24170c'], [0.7, '#0a0603'], [1, '#000']]) r.addColorStop(k, c);
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300), new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  if (look.sun) { // 雨の日は出さない。雪の日は薄日
    sun.position.set(look.sun[0], look.sun[1], -1500);
    if (look.sun[2]) sun.material.color.set(look.sun[2]);
    far.add(sun);
  }

  // 遠い山なみ。ふもとは朝もやに溶ける
  const hillV = [], hillC = [], haze = new THREE.Color(look.fog);
  for (const [radius, height, color, seed] of [[1400, 210, look.hills[0], 1], [1200, 125, look.hills[1], 5], [1000, 62, look.hills[2], 9]]) {
    const n = 150, top = new THREE.Color(color);
    const ridge = (i) => {
      const a = ((i % n) / n) * PI * 2; let h = 0.52;
      for (const [k, w] of [[3, 0.2], [7, 0.15], [17, 0.09], [37, 0.05], [61, 0.025]]) h += sin(a * k + seed * k) * w;
      return max(0.12, h) * height;
    };
    const pt = (i, h) => { const a = (i / n) * PI * 2; return [sin(a) * radius, h, cos(a) * radius]; };
    for (let i = 0; i < n; i++) {
      const a = ridge(i), b = ridge(i + 1);
      hillV.push(...pt(i, -4), ...pt(i, a), ...pt(i + 1, b), ...pt(i, -4), ...pt(i + 1, b), ...pt(i + 1, -4));
      const l = haze, t0 = top.clone().lerp(haze, 0.25 - (0.2 * a) / height), t1 = top.clone().lerp(haze, 0.25 - (0.2 * b) / height);
      for (const c of [l, t0, t1, l, t1, l]) hillC.push(c.r, c.g, c.b);
    }
  }
  const hills = new THREE.BufferGeometry();
  hills.setAttribute('position', new THREE.Float32BufferAttribute(hillV, 3));
  hills.setAttribute('color', new THREE.Float32BufferAttribute(hillC, 3));
  far.add(new THREE.Mesh(hills, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));

  // 田んぼ。稲の条が近くでは見え、遠くでは面に溶ける
  const crop = canvasTexture(256, (g, s) => {
    g.fillStyle = '#e9e9dc'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 10; i++) for (let y = 0; y < s; y += 5) { // 稲の株
      const x = (i + 0.5) * (s / 10);
      g.fillStyle = `rgba(35,55,20,${0.16 + rnd() * 0.2})`; g.fillRect(x + 5 + rnd() * 3, y, 7, 5);
      g.fillStyle = `rgba(255,255,220,${rnd() * 0.3})`; g.fillRect(x - 6 + rnd() * 6, y, 5, 4);
    }
    speck(g, s, 900, 0.12);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 6, 6); // 稲のない面はこの白い角を使う
  });
  crop.wrapS = crop.wrapT = THREE.RepeatWrapping;
  crop.anisotropy = mobile ? 2 : 8;
  const land = new Baker(), dirt = new Baker(), rough = new Baker();
  land.quad(-1500, -1500, 1500, 1500, -0.4, look.land, 1 / 40);
  const trees = [], houses = [];
  const greens = look.greens;
  const W = 34, D = 24;
  if (id === 'valley' || id === 'desert') { // 乾いた土。ゆるい色むら
    const [c1, c2, c3] = look.ground.map((c) => new THREE.Color(c)), cell = 20;
    const tone = (x, z) => c1.clone().lerp(c2, 0.5 + 0.5 * sin(x / 41 + 2 * sin(z / 53))).lerp(c3, (0.5 + 0.5 * sin(z / 31 + x / 71)) * 0.55);
    for (let ix = -22; ix < 22; ix++) for (let iz = -32; iz < 8; iz++) for (const [a1, b1] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const x = (ix + a1) * cell, z = (iz + b1) * cell, q = tone(x, z);
      rough.pos.push(x, 0, z); rough.nor.push(0, 1, 0); rough.col.push(q.r, q.g, q.b); rough.uv.push(x / 16, z / 16);
    }
    for (let i = 0; i < (id === 'valley' ? 26 : 60); i++) trees.push([(rnd() > 0.5 ? 1 : -1) * (52 + rnd() * 260), 70 - rnd() * 560, 0.5 + rnd() * 0.7]);
  } else if (id === 'dusk') { // 草原。穂の色むらがゆるやかに続く
    const n = 44, [a, b, c] = look.ground.map((q) => new THREE.Color(q)), cell = 20;
    const tone = (x, z) => { const k = 0.5 + 0.5 * sin(x / 47 + 2 * sin(z / 61)), m = 0.5 + 0.5 * sin(z / 39 + x / 83); return a.clone().lerp(b, k).lerp(c, m * 0.6); };
    for (let ix = -n / 2; ix < n / 2; ix++) for (let iz = -32; iz < 8; iz++) { // 角ごとに色を変え、ます目が見えないようにする
      for (const [a1, b1] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const x = (ix + a1) * cell, z = (iz + b1) * cell, q = tone(x, z); rough.pos.push(x, 0, z); rough.nor.push(0, 1, 0); rough.col.push(q.r, q.g, q.b); rough.uv.push(x / 16, z / 16); }
    }
    for (let i = 0; i < 26; i++) {
      const x = (rnd() > 0.5 ? 1 : -1) * (70 + rnd() * 330), z = 60 - rnd() * 640;
      for (let k = 0; k < 2 + rnd() * 6; k++) trees.push([x + rnd() * 30, z + rnd() * 26, 0.9 + rnd() * 1.1]);
    }
    houses.push([-92, -120, 0.7], [104, -250, 0.2]);
  } else {
  for (let ix = -13; ix < 13; ix++) if (ix % 4 === 1 || ix % 4 === -3) dirt.quad(ix * W - 2.2, -640, ix * W + 2.2, 150, -0.1, 0x9b9189, 0);
  for (let iz = -26; iz < 6; iz++) if (iz % 6 === 0) dirt.quad(-450, iz * D - 2, 450, iz * D + 2, -0.15, 0xa39a8c, 0);
  const road = (n, i) => (i ? n % 4 === 1 || n % 4 === -3 : n % 6 === 0);
  for (let ix = -13; ix < 13; ix++) for (let iz = -26; iz < 6; iz++) {
    const x = ix * W, z = iz * D, r = rnd();
    if (river && Math.abs(z + D / 2 - bank(x + W / 2)) < 62 + D / 2) { if (Math.abs(x) > 80 && rnd() < 0.5 && Math.abs(z + D / 2 - bank(x)) > 46) trees.push([x, z, 0.8 + rnd()]); continue; } // 川のそばは草地
    const way = Math.abs(x + W / 2) > 75; // 的のまわりは開けておく
    if (way && r < 0.05) { houses.push([x + W / 2, z + D / 2, rnd()]); for (let k = 0; k < 4; k++) trees.push([x + 4 + rnd() * 7, z + 3 + rnd() * (D - 6), 0.7 + rnd() * 0.6]); continue; }
    if (way && r < 0.1) { for (let k = 0; k < 7; k++) trees.push([x + 4 + rnd() * (W - 8), z + 3 + rnd() * (D - 6), 0.8 + rnd()]); continue; }
    const x0 = x + (road(ix, 1) ? 3.4 : 0.8), x1 = x + W - (road(ix + 1, 1) ? 3.4 : 0.8);
    const z0 = z + (road(iz, 0) ? 3 : 0.6), z1 = z + D - (road(iz + 1, 0) ? 3 : 0.6);
    const wet = r > 1 - look.wet; // 水を張った田は、朝の空を映す
    const c = new THREE.Color(wet ? look.water[Math.floor(r * 997) % look.water.length] : greens[Math.floor(rnd() * greens.length)]);
    if (!wet) c.multiplyScalar(0.9 + rnd() * 0.25);
    land.quad(x0, z0, x1, z1, 0, c, wet && look.wet < 0.2 ? 0 : 1 / 8); // 春と梅雨の水田には、植えたばかりの苗が並ぶ
  }
  }
  // 桜やいちょうの並木
  if (look.row) for (let z = 40; z > -330; z -= 13) for (const side of [-1, 1]) trees.push([side * (70 + rnd() * 3), z, 1.05 + rnd() * 0.35, look.row[Math.floor(rnd() * look.row.length)]]);
  if (river) { // 川と、両岸の石の川原
    const strip = (from, to, y, color) => {
      for (let x = -900; x < 900; x += 15) {
        const c = new THREE.Color(color), z = [bank(x) + from, bank(x) + to, bank(x + 15) + to, bank(x + 15) + from];
        for (const [px, k] of [[x, 0], [x, 1], [x + 15, 2], [x, 0], [x + 15, 2], [x + 15, 3]]) {
          rough.pos.push(px, y, z[k]); rough.nor.push(0, 1, 0); rough.col.push(c.r, c.g, c.b); rough.uv.push(px / 14, z[k] / 14);
        }
      }
    };
    strip(-75, 75, 0.15, 0x86925a); strip(-29, 27, 0.3, 0xb9b2a2); strip(-19, 18, 0.4, 0xcfc8b8);
    // 水面。きらめきは細長い点の模様を流して見せる
    const shine = canvasTexture(256, (g, s) => {
      g.fillStyle = '#4f7f93'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() > 0.45 ? '214,234,240' : '24,62,84'},${rnd() * 0.32})`; g.fillRect(rnd() * s, rnd() * s, 6 + rnd() * 34, 1 + rnd() * 2); }
    });
    shine.wrapS = shine.wrapT = THREE.RepeatWrapping;
    const water = new Baker();
    for (let x = -900; x < 900; x += 15) for (const [px, k] of [[x, -1], [x, 1], [x + 15, 1], [x, -1], [x + 15, 1], [x + 15, -1]]) {
      const z = bank(px) + k * river.half;
      water.pos.push(px, 0.55, z); water.nor.push(0, 1, 0); water.col.push(1, 1, 1); water.uv.push(px / 60, k * 0.35);
    }
    near.add(new THREE.Mesh(water.geometry(), new THREE.MeshBasicMaterial({ map: shine, color: look.river || 0xffffff })));
    near.userData.shine = shine;
  }
  if (look.flowers) { // 群れて咲く花
    const bed = new Baker();
    for (let i = 0; i < 62; i++) {
      const cx = (rnd() - 0.5) * 330, cz = 50 - rnd() * 400, c = look.flowers[Math.floor(rnd() * look.flowers.length)], size = 7 + rnd() * 15;
      for (let k = 0; k < 46; k++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * size, x = cx + cos(a) * d * 1.7, z = cz + sin(a) * d, q = 0.3 + rnd() * 0.45; bed.quad(x - q, z - q, x + q, z + q, 0.25, new THREE.Color(c).multiplyScalar(0.85 + rnd() * 0.3), 0); }
    }
    near.add(new THREE.Mesh(bed.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }
  if (look.white) dirt.snow(look.white * 0.6);
  const uv0 = land.uv; for (let i = 0; i < uv0.length; i += 2) if (!uv0[i] && !uv0[i + 1]) uv0[i] = uv0[i + 1] = 0.01;
  near.add(new THREE.Mesh(land.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, map: crop })));
  if (rough.pos.length) near.add(new THREE.Mesh(rough.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, map: grain })));
  near.add(new THREE.Mesh(dirt.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));

  if (id === 'valley') { // きのこのような奇岩。両側に高く並んで谷をつくる
    const rocks = new Baker(), bands = [0xd9b48c, 0xe8cfae, 0xc98f6c, 0xe3c29a, 0xb98262].map((c) => new THREE.Color(c));
    const rock = (x, z, h, w) => {
      const lean = rnd() * 6, pts = [];
      for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(new THREE.Vector2(max(0.01, w * (1 - 0.78 * k ** 0.8) * (1 + 0.1 * sin(k * 9 + lean))), h * k)); }
      const g = new THREE.LatheGeometry(pts, 9), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const a = atan2(q.getZ(i), q.getX(i)), m = 1 + 0.16 * sin(a * 3 + lean) + 0.09 * sin(a * 5 + q.getY(i) * 0.6); q.setX(i, q.getX(i) * m); q.setZ(i, q.getZ(i) * m); }
      g.computeVertexNormals();
      rocks.add(g, (v, i) => { const y = (v.attributes.position.getY(i) + v.attributes.position.getY(i + 1) + v.attributes.position.getY(i + 2)) / 3; return bands[Math.floor(y / 3.1 + lean) % 5]; }, at(x, -0.2, z));
      if (rnd() < 0.55 && w < 8) rocks.add(new THREE.ConeGeometry(w * 0.52, w * 0.75, 8), 0x6b5a50, at(x, h + w * 0.18, z, lean)); // 黒い帽子岩
    };
    for (const side of [-1, 1]) for (let z = -118; z > -380; z -= 11) {
      rock(side * (92 + rnd() * 14), z + rnd() * 6, 24 + rnd() * 14, 12 + rnd() * 5);
      rock(side * (74 + rnd() * 12), z + rnd() * 9, 12 + rnd() * 14, 4 + rnd() * 3);
      if (rnd() < 0.7) rock(side * (125 + rnd() * 90), z, 18 + rnd() * 26, 9 + rnd() * 8);
      if (rnd() < 0.35) rock(side * (56 + rnd() * 10), z, 7 + rnd() * 8, 2.6 + rnd() * 1.6);
    }
    for (let i = 0; i < 24; i++) rock((rnd() > 0.5 ? 1 : -1) * (60 + rnd() * 240), 40 - rnd() * 140, 6 + rnd() * 14, 3 + rnd() * 4);
    near.add(new THREE.Mesh((look.white ? rocks.snow(look.white, -0.12) : rocks).geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }
  if (id === 'desert') { // 日干しれんがの町。丸屋根と塔が混じる
    const walls = new Baker(), mud = [0xe2c296, 0xd6b083, 0xecd3ab, 0xcfa577];
    const house = (x, z) => {
      const w = 7 + rnd() * 7, d = 7 + rnd() * 6, h = 4 + rnd() * 5, c = mud[Math.floor(rnd() * 4)];
      walls.add(new THREE.BoxGeometry(w, h, d), c, at(x, h / 2, z));
      walls.add(new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5), 0xf0dcb8, at(x, h, z)); // 屋上の手すり
      walls.add(new THREE.BoxGeometry(w - 0.8, 0.1, d - 0.8), 0xc9a676, at(x, h + 0.37, z));
      for (let k = -1; k <= 1; k++) walls.add(new THREE.BoxGeometry(1, 1.5, d + 0.1), 0x6e4f3a, at(x + k * w * 0.28, h * 0.55, z));
      const q = rnd();
      if (q < 0.16) walls.add(new THREE.SphereGeometry(w * 0.33, 14, 7, 0, PI * 2, 0, PI / 2), 0x5f9c9a, at(x, h + 0.3, z));
      else if (q < 0.34) walls.add(new THREE.BoxGeometry(w * 0.5, 3, d * 0.5), c, at(x + w * 0.2, h + 1.6, z));
      else if (q < 0.39) { walls.add(new THREE.CylinderGeometry(1.3, 1.7, 20, 10), 0xe9cda0, at(x, 10, z)); walls.add(new THREE.ConeGeometry(1.8, 3.4, 10), 0x5f9c9a, at(x, 21.6, z)); }
      else if (q < 0.55) walls.add(new THREE.BoxGeometry(3.4, 0.12, 3), [0xb8493a, 0x3f7f8f, 0xd99a3a][Math.floor(rnd() * 3)], at(x + w * 0.5 + 1.8, 2.8, z)); // 日よけの布
    };
    for (const side of [-1, 1]) for (let ix = 0; ix < 9; ix++) for (let z = 0; z > -330; z -= 16) if (rnd() < 0.62 - ix * 0.05) house(side * (56 + ix * 17 + rnd() * 5), z + rnd() * 5);
    near.add(new THREE.Mesh(walls.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  // 瓦屋根の農家
  const town = new Baker();
  const roof = (w, d, h) => {
    const g = new THREE.CylinderGeometry(0.02, Math.SQRT1_2, 1, 4, 1).rotateY(PI / 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getY(i) > 0 ? Math.sign(p.getX(i) || 1) * 0.24 : p.getX(i)); // 棟をのばす
    g.scale(w, h, d); g.computeVertexNormals(); return g;
  };
  for (const [x, z, r] of houses) {
    const t = r > 0.6 ? 0x565c66 : r > 0.3 ? 0x474b55 : 0x7a5140, turn = r > 0.5 ? 0 : PI / 2;
    const put = (g, c, dx, y, dz) => town.add(g, c, at(x + (turn ? dz : dx), y, z + (turn ? -dx : dz), turn));
    put(new THREE.BoxGeometry(10, 3.2, 6.4), 0xe6dccb, 0, 1.6, 0);
    put(new THREE.BoxGeometry(10.06, 1.1, 6.46), 0x6d5140, 0, 0.55, 0);
    put(new THREE.BoxGeometry(6, 1.3, 6.5), 0x4a4d55, 0.5, 2, 0);
    put(roof(12.4, 8.8, 2.9), t, 0, 4.6, 0);
    put(new THREE.BoxGeometry(4.6, 2.5, 4.4), 0xd4c7b2, 7.6, 1.25, 1.2);
    put(roof(6, 5.8, 1.6), t, 7.6, 3.3, 1.2);
  }
  if (houses.length) near.add(new THREE.Mesh((look.white ? town.snow(look.white) : town).geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // 木。いくつかの葉のかたまりを重ね、下を暗くする
  const leaf = new Baker(), palm = id === 'desert';
  if (palm) { // なつめやし
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
      const a = (i / 9) * PI * 2, d = 0.8 + k * 1.35, m = at(sin(a) * d, 8.3 + [0.35, 0.25, -0.55][k], cos(a) * d, a);
      leaf.add(new THREE.BoxGeometry(0.75 - k * 0.2, 0.08, 1.5).rotateX([-0.25, 0.3, 0.8][k]), k ? 0xb9c08a : 0x98a56c, m);
    }
    leaf.add(new THREE.CylinderGeometry(0.2, 0.36, 8.3, 6), 0xd8b890, at(0, 4.1, 0));
  } else for (const [x, y, z, s] of [[0, 3.2, 0, 2.3], [1.4, 2.5, 0.6, 1.6], [-1.3, 2.7, -0.5, 1.7], [0.2, 4.7, -0.3, 1.5]]) {
    const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + 0.13 * sin(X * 5 + Y * 7 + Z * 3); p.setXYZ(i, X * k, Y * k, Z * k); }
    g.computeVertexNormals();
    leaf.add(g, (q, i) => new THREE.Color(1, 1, 1).multiplyScalar(clamp(0.35 + q.attributes.position.getY(i) / 6.5, 0.4, 1.1)), at(x, y, z));
  }
  if (!palm) leaf.add(new THREE.CylinderGeometry(0.22, 0.34, 2, 5), 0x6b5140, at(0, 0.9, 0));
  // 遠くの木から間引く。並木は残す
  trees.sort((a, b) => (a[3] ? 0 : Math.abs(a[0])) - (b[3] ? 0 : Math.abs(b[0])));
  trees.length = min(trees.length, 190);
  const wood = new THREE.InstancedMesh(leaf.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), trees.length);
  trees.forEach(([x, z, s, own], i) => {
    wood.setMatrixAt(i, at(x, 0, z, i * 2.1, s, s * (0.9 + (i % 5) * 0.09), s));
    wood.setColorAt(i, new THREE.Color(own || (palm ? [0x66793f, 0x56703c, 0x7a8344, 0x4c6540] : look.trees)[i % (palm ? 4 : look.trees.length)]));
  });
  near.add(wood);

  far.visible = near.visible = false;
  scene.add(far, near);
  return { far, near, wood, count: trees.length };
  }
  let world = null, worldId = '', field = null;
  function setStage(id, lookId) {
    if (lookId === worldId) return;
    if (world) for (const g of [world.far, world.near]) { // スマホの記憶を使いすぎないよう、前の舞台は片付ける
      g.traverse((o) => { o.geometry?.dispose(); if (o.material) { if (o.material.map && o.material.map !== grain) o.material.map.dispose(); o.material.dispose(); } });
      scene.remove(g);
    }
    world = buildWorld(id, lookId); worldId = lookId;
    world.far.visible = world.near.visible = true;
    const k = LOOK[lookId];
    if (field) field.material.color.set(k.lawn || 0xffffff);
    scene.fog.color.set(k.fog);
    [scene.fog.near, scene.fog.far] = k.haze || [130, 900];
    air?.set(k);
    hemi.color.set(k.hemi[0]); hemi.groundColor.set(k.hemi[1]); hemi.intensity = k.hemi[2];
    sunLight.color.set(k.light[0]); sunLight.intensity = k.light[1]; sunLight.position.set(...k.light.slice(2));
    thin();
  }
  function thin() { world.wood.count = level >= 2 ? Math.floor(world.count / 2) : world.count; }
  let air = null;
  setStage(FLIGHTS[0].stage, FLIGHTS[0].look);

  // 目標。刈りそろえた草地に、白い布の×印
  const target = new THREE.Group();
  const lawn = canvasTexture(256, (g, s) => {
    g.fillStyle = '#a9b368'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 12; i += 2) { g.fillStyle = 'rgba(70,95,35,.16)'; g.fillRect((i * s) / 12, 0, s / 12, s); } // 草刈りの跡
    speck(g, s, 5000, 0.16);
  });
  lawn.anisotropy = 4;
  field = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ map: lawn }));
  field.position.y = 0.4;
  const cloth = new Baker();
  for (const [a, y] of [[PI / 4, 0.75], [-PI / 4, 0.8]]) {
    cloth.add(new THREE.BoxGeometry(3.5, 0.02, 20.7), 0x55683a, at(0.25, y - 0.12, 0.25, a)); // 布の影
    cloth.add(new THREE.BoxGeometry(3, 0.05, 20), 0xffffff, at(0, y, 0, a));
  }
  target.add(field, new THREE.Mesh(cloth.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  scene.add(target);

  // 気球
  const shadowTex = canvasTexture(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(24,24,34,.75)'); r.addColorStop(0.7, 'rgba(24,24,34,.6)'); r.addColorStop(1, 'rgba(24,24,34,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const wicker = canvasTexture(64, (g, s) => {
    g.fillStyle = '#6e4526'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const f = g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
      f.addColorStop(0, '#c89a62'); f.addColorStop(1, '#8a5a31');
      g.fillStyle = f; g.fillRect(x * 16 + (y % 2) * 8, y * 8 + 1, 14, 6);
    }
  });
  wicker.wrapS = wicker.wrapT = THREE.RepeatWrapping;
  // 焚くと、口に近い下側ほど布ごしに明るく光る
  const lit = canvasTexture(64, (g, s) => {
    const f = g.createLinearGradient(0, 0, 0, s);
    f.addColorStop(0, '#1c0a02'); f.addColorStop(0.5, '#6b2c08'); f.addColorStop(1, '#ffb04a');
    g.fillStyle = f; g.fillRect(0, 0, s, s);
  });
  const shadowGeo = new THREE.PlaneGeometry(14, 14).rotateX(-PI / 2);
  const flameGeo = (() => {
    const b = new Baker();
    for (const x of [-0.24, 0.24]) for (const [w, h, hot] of [[0.34, 3.6, 0], [0.17, 2.3, 1]]) {
      const g = new THREE.CylinderGeometry(0.03, w, h, 10, 4, true), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h + 0.5, m = 0.45 + 2.2 * k * (1 - k) + 0.1; p.setX(i, p.getX(i) * m); p.setZ(i, p.getZ(i) * m); }
      b.add(g, (q, i) => { const y = q.attributes.position.getY(i) / h; return y < 0.12 ? (hot ? 0x9fc4ff : 0x3a5fd0) : y > 0.7 ? 0xc04a10 : hot ? 0xfff0c0 : 0xff9a2a; }, at(x, h / 2, 0));
    }
    return b.geometry();
  })();
  const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rigMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const basketMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: wicker });
  const basketGeo = basketGeometry();
  function balloon(paint, mine) {
    const cloth = new THREE.MeshLambertMaterial({ map: fabric(mine ? 1024 : 512, paint, rnd), side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: 0 });
    cloth.map.anisotropy = mine ? 4 : 2;
    const body = new THREE.Group();
    const skin = new THREE.Mesh(mine ? bigSkin : smallSkin, cloth);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 3.3; flame.visible = false;
    body.add(skin, new THREE.Mesh(mine ? myRig : guideRig, rigMat), new THREE.Mesh(basketGeo, basketMat), flame);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.renderOrder = 1;
    scene.add(body, shadow);
    return { body, flame, shadow, cloth };
  }
  const bigSkin = envelopeGeometry(30, 4), smallSkin = envelopeGeometry(18, 2);
  const myRig = rigGeometry([[-0.35, 0.1, 0x2f4a6b], [0.3, -0.35, 0x8c3f34]]), guideRig = rigGeometry([[-0.2, 0, 0x4b5a4a]]);
  const place = (b, x, y, z, size = 1) => {
    b.body.position.set(x, y + 0.5, z);
    b.body.scale.setScalar(max(0.001, size));
    b.shadow.position.set(x, 1, z);
    // 高いほど影は薄く広がる。地面に近づくと濃く締まるので、高さが分かる
    const k = clamp(y / 90, 0, 1);
    b.shadow.scale.setScalar(max(0.001, size * (0.9 + k * 0.9)));
    b.shadow.material.opacity = 0.9 - k * 0.45;
  };
  const fire = (b, on, time, glowTo) => {
    b.flame.visible = on;
    if (on) b.flame.scale.set(1, 0.9 + 0.2 * sin(time * 47) + 0.1 * sin(time * 83), 1);
    b.cloth.emissiveIntensity += (glowTo - b.cloth.emissiveIntensity) * 0.08;
  };

  const me = balloon((i, h) => (h > 0.9 ? '#b3261c' : i % 2 ? '#eeb02a' : '#c22d1f'), true);
  const looks = [
    (i, h) => (h > 0.42 && h < 0.62 ? '#d9dcd6' : '#54758a'),
    (i, h) => (i % 6 < 3 ? '#8a6c8e' : '#d6c6cc'),
    (i, h) => ((i + Math.floor(h * 20)) % 8 < 4 ? '#3f7a70' : '#c9d5c0'), // らせん
    (i, h) => (h > 0.75 ? '#4a4f7d' : h > 0.3 ? '#7f86b0' : '#cbcbdc'),
    (i, h) => (h > 0.35 && h < 0.7 && (i >> 1) % 2 ? '#e2d0b8' : '#94664e'),
  ];
  const guides = GUIDES.map((_, i) => balloon(looks[i], false));

  // 砂袋。目立つ布の尾がついている
  const sack = (() => {
    const b = new Baker();
    b.add(new THREE.SphereGeometry(0.62, 12, 8), 0xe9dcc0, at(0, 0.55, 0, 0, 1, 0.9));
    b.add(new THREE.CylinderGeometry(0.2, 0.3, 0.35, 8), 0xc9b48c, at(0, 1.2, 0));
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.42, 0.85, 0.05), i % 2 ? 0xffffff : 0xff5a1f, at(sin(i * 1.3) * 0.14, 1.8 + i * 0.8, 0, i * 0.4));
    const m = new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const sh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    sh.scale.setScalar(0.17); sh.renderOrder = 1;
    m.visible = sh.visible = false;
    scene.add(m, sh);
    return { m, sh };
  })();
  function placeBag(b, time) {
    sack.m.visible = sack.sh.visible = !!b;
    if (!b) return;
    sack.m.position.set(b.x, b.y + 0.8, b.z);
    sack.m.rotation.set(b.down ? 1.25 : sin(time * 9) * 0.12, time * (b.down ? 0 : 3), 0); // 着くと尾が倒れる
    sack.sh.position.set(b.x, 1.02, b.z);
  }

  // 野焼きの煙。×印の近くから昇り、地面の近くの風で傾く
  const puffTex = canvasTexture(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,.34)'); r.addColorStop(0.5, 'rgba(255,255,255,.17)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const PUFFS = 22, LIFE = 14;
  const smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, depthWrite: false }), PUFFS);
  smoke.frustumCulled = false;
  smoke.material.color.set(0xe4e0dc);
  scene.add(smoke);
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pp = new THREE.Vector3(), ps = new THREE.Vector3();
  function blow(tgt, wind, time) {
    pq.setFromEuler(new THREE.Euler(0, -yaw, 0));
    for (let i = 0; i < PUFFS; i++) {
      const age = (time + (i * LIFE) / PUFFS) % LIFE, k = age / LIFE;
      pp.set(tgt.x + 40 + wind.x * age, 1 + 2.7 * age, tgt.z - 26 + wind.z * age);
      ps.setScalar((3 + age * 1.15) * min(1, (1 - k) * 5) * min(1, k * 14));
      smoke.setMatrixAt(i, pm.compose(pp, pq, ps));
    }
    smoke.instanceMatrix.needsUpdate = true;
  }

  // 花びら・落ち葉・雨・雪。カメラのまわりの箱の中で、その高さの風に流して繰り返し使う。
  // 気球は風と一緒に動くので、乗りきっている間はまっすぐ落ち、風が変わると斜めに流れて見える
  air = (() => {
    const KINDS = { // 数、落ちる速さ、幅、長さ、色、濃さ
      petal: { n: 80, fall: 1.1, w: 0.34, h: 0.28, colors: [0xffc4d3, 0xffe0e8, 0xf7a9bf], flutter: 1 },
      leaf: { n: 46, fall: 1.5, w: 0.5, h: 0.36, colors: [0xd9622b, 0xe5a035, 0xb8452a], flutter: 1 },
      rain: { n: 420, fall: 30, w: 0.06, h: 2.4, colors: [0xeef4f8], alpha: 0.5 },
      snow: { n: 400, fall: 1.7, w: 0.36, h: 0.36, colors: [0xffffff], alpha: 0.95, soft: true },
    };
    const MOST = 420, BOX = 64, R = randomizer(77);
    const seat = Array.from({ length: MOST }, () => [R() * BOX, R() * BOX, R() * BOX, R() * 7, 0.7 + R() * 0.7]);
    const flake = canvasTexture(32, (g, s) => { const f = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); f.addColorStop(0, '#fff'); f.addColorStop(0.45, 'rgba(255,255,255,.85)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, s, s); });
    const make = (soft) => {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, map: soft ? flake : null }), MOST);
      m.frustumCulled = m.visible = false; m.renderOrder = 3; scene.add(m); return m;
    };
    const flat = make(false), round = make(true);
    // 空の高い所を流れる雲
    const PUFF = 6, white = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 }), 8 * PUFF);
    white.frustumCulled = white.visible = false; scene.add(white);
    let kind = null, clouds = 0;
    const off = { x: 0, y: 0, z: 0 }, sky = { x: 0, z: 0 }, e = new THREE.Euler();
    const wrap = (a, size) => ((a % size) + size) % size;
    return {
      set(look) {
        kind = KINDS[look.air] || null; clouds = look.puffs || 0;
        flat.visible = !!kind && !kind.soft; round.visible = !!kind?.soft; white.visible = clouds > 0;
        if (!kind) return;
        const m = kind.soft ? round : flat;
        m.material.opacity = kind.alpha || 1;
        for (let i = 0; i < MOST; i++) m.setColorAt(i, new THREE.Color(kind.colors[i % kind.colors.length]));
        m.instanceColor.needsUpdate = true;
      },
      move(wind, high, dt, time) {
        sky.x += high.x * dt; sky.z += high.z * dt;
        if (clouds) {
          pq.setFromEuler(e.set(0, -yaw, 0));
          for (let i = 0; i < clouds; i++) {
            const [a, b, c, d] = seat[i * 7], x = wrap(a * 12.5 + sky.x - camera.position.x, 1200) - 600, z = wrap(((i + 0.5) / clouds) * 1200 + c + sky.z - camera.position.z, 1200) - 600;
            const size = smooth(hypot(x, z), 170, 300) * (1 - smooth(hypot(x, z), 520, 640)); // 近くと遠くの端では消える
            for (let k = 0; k < PUFF; k++) {
              const q = seat[i * PUFF + k];
              pp.set(camera.position.x + x + (k - PUFF / 2 + 0.5) * 25, 150 + b * 0.5 + sin(k * 1.9 + d) * 6, camera.position.z + z + q[0] * 0.2);
              ps.set((62 + q[1] * 0.4) * size, (30 + q[2] * 0.2) * size, 1);
              white.setMatrixAt(i * PUFF + k, pm.compose(pp, pq, ps));
            }
          }
          white.count = clouds * PUFF; white.instanceMatrix.needsUpdate = true;
        }
        if (!kind) return;
        const m = kind.soft ? round : flat, n = level >= 2 ? kind.n >> 1 : kind.n;
        off.x += wind.x * dt; off.y -= kind.fall * dt; off.z += wind.z * dt;
        const cx = camera.position.x + sin(yaw) * 34, cy = camera.position.y, cz = camera.position.z - cos(yaw) * 34;
        for (let i = 0; i < n; i++) {
          const [a, b, c, d, size] = seat[i], f = kind.fall === 30 ? 0 : 1;
          const x = wrap(a + off.x + f * sin(time * 0.9 + d) * 0.9 - cx, BOX) - BOX / 2, y = wrap(b + off.y * size - cy, BOX) - BOX / 2, z = wrap(c + off.z + f * cos(time * 0.7 + d) * 0.9 - cz, BOX) - BOX / 2;
          pp.set(cx + x, cy + y, cz + z);
          const near = pp.distanceTo(camera.position), k = pp.y < 0.3 || near < 9 ? 0 : size; // 目の前の大きな粒と、地面の下は出さない
          pq.setFromEuler(kind.flutter ? e.set(time * 1.7 + d, d * 3, time * 1.1 + d) : e.set(0, -yaw, 0));
          m.setMatrixAt(i, pm.compose(pp, pq, ps.set(kind.w * k, kind.h * k, k)));
        }
        m.count = n; m.instanceMatrix.needsUpdate = true;
      },
    };
  })();
  air.set(LOOK[FLIGHTS[0].look]);

  // カメラ
  let yaw = 0, pitch = 0, first = true, side = 0;
  const eye = new THREE.Vector3(), v = new THREE.Vector3();
  function follow(p, tgt, mode, dt) {
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = hypot(dx, dz);
    const high = smooth(p.y, 5, 60);
    let wantYaw = yaw, back = 44 + 20 * high, up = 10 + 4 * smooth(p.y, 0, 20) - 6 * high, wantPitch;
    if (mode === 'title') { wantYaw = 0; back = 62; up = 13; wantPitch = -0.03; }
    else {
      if (d > 34) wantYaw = atan2(dx, -dz);
      const down = atan2(p.y + up, max(8, d + back));
      const shade = atan2(p.y + up, back); // 自分の影も必ず画面に入れる
      wantPitch = -0.06 + (clamp(max(down / 2 + 0.05, shade - 0.47), 0.16, 0.62) + 0.06) * smooth(p.y, 1, 32);
      if (mode === 'land') { back = 46; up = 34; wantPitch = 0.82; }
    }
    let dy = wantYaw - yaw; dy -= Math.round(dy / (2 * PI)) * 2 * PI;
    const k = first ? 1 : 1 - Math.exp(-dt * 1.4);
    // 低いうちは少し横から見て、自分の気球が白い×印を隠さないようにする
    const wantSide = mode === 'title' || mode === 'land' || d < 60 ? 0 : 6.8 * (1 - smooth(p.y, 12, 45));
    side += (wantSide - side) * k;
    yaw += dy * k; pitch += (wantPitch - pitch) * k;
    v.set(p.x - sin(yaw) * back + cos(yaw) * side, p.y + up, p.z + cos(yaw) * back + sin(yaw) * side);
    if (first) eye.copy(v).sub(p);
    v.sub(p); // 気球からの相対位置だけをなめらかにする（気球が画面で遅れない）
    eye.lerp(v, k);
    first = false;
    camera.position.set(p.x + eye.x, p.y + eye.y, p.z + eye.z);
    camera.rotation.set(-pitch, -yaw, 0, 'YXZ');
    world.far.position.set(camera.position.x, 0, camera.position.z);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(ratios[level]);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 68 : 54;
    camera.updateProjectionMatrix();
  }
  resize();

  return {
    resize, setStage,
    yaw: () => yaw,
    cut() { first = true; },
    // s: {p, target, guides, burning, heat, mode, cheer, time, dt}
    draw(s) {
      target.position.set(s.target.x, 0, s.target.z);
      target.visible = smoke.visible = s.mode !== 'title';
      if (smoke.visible) blow(s.target, s.wind, s.time);
      const shine = world.near.userData.shine;
      if (shine) shine.offset.x = (s.time * -0.02) % 1;
      place(me, s.p.x, s.p.y, s.p.z);
      placeBag(s.bag, s.time);
      me.body.rotation.z = clamp((s.lean?.x || 0) * -0.012, -0.06, 0.06);
      fire(me, s.burning, s.time, s.heat ? 0.75 : 0);
      s.guides.forEach((g, i) => {
        place(guides[i], g.x, g.y, g.z, g.size);
        const on = s.cheer || (s.time + i * 2.3) % 9 < 0.9;
        fire(guides[i], on, s.time + i, on ? 0.8 : 0);
      });
      follow(s.p, s.target, s.mode, s.dt);
      air.move(s.here, s.high, s.still ? 0 : s.dt, s.time);
      // 手前に来て視界をふさぐ気球だけ透かす（消しはしない）
      guides.forEach((b) => {
        const gap = b.body.position.distanceTo(camera.position), near = gap < 52, m = b.cloth;
        if (m.transparent !== near) { m.transparent = near; m.depthWrite = !near; m.needsUpdate = true; }
        m.opacity = near ? 0.35 * smooth(gap, 14, 34) : 1;
        b.shadow.visible = gap > 20;
      });
      renderer.render(scene, camera);
    },
    // 画面上の位置（文字を添えるため）
    project(x, y, z) {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight, front: v.z < 1, ok: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
    },
    // 重い端末では細かさと木を減らす。手がかりの5機は必ず残す
    lighter() {
      if (level >= ratios.length - 1) return;
      level++;
      thin();
      resize();
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio: ratios[level] }),
  };
}
