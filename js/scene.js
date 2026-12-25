// 見た目。計算結果（sim.js）を写すだけで、結果には影響しない。
import * as THREE from '../vendor/three.slim.js';
import { GUIDES } from './config.js';

const COL = {
  skyTop: 0x4d78b0, skyMid: 0xf0b9a6, skyLow: 0xffe3b3, fog: 0xf6cdb0,
  land: 0x8a9c55, pad: 0xc3cf74,
};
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

const PROFILE = [[1.3, 4.4], [2.1, 5.4], [3.5, 7.4], [5, 9.8], [5.9, 12], [6.1, 13.6], [5.7, 15.3], [4.4, 17], [2.5, 18.1], [0, 18.5]]
  .map(([r, y]) => new THREE.Vector2(r, y));

function balloonGeometry(paint) {
  const b = new Baker();
  b.add(new THREE.LatheGeometry(PROFILE, 24), (g, i) => {
    const u = (g.attributes.uv.getX(i) + g.attributes.uv.getX(i + 1) + g.attributes.uv.getX(i + 2)) / 3;
    const y = (g.attributes.position.getY(i) + g.attributes.position.getY(i + 1) + g.attributes.position.getY(i + 2)) / 3;
    return paint(Math.floor(u * 12), y);
  });
  b.add(new THREE.BoxGeometry(1.9, 1.3, 1.9), 0x8a5a30, at(0, 0.65, 0));
  b.add(new THREE.BoxGeometry(2.1, 0.22, 2.1), 0x5c3818, at(0, 1.35, 0));
  b.add(new THREE.BoxGeometry(0.8, 0.35, 0.8), 0x555560, at(0, 3.1, 0));
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
    b.add(new THREE.BoxGeometry(0.09, 3.3, 0.09), 0x4a3a30, at(x, 3, z));
  }
  return b.geometry();
}

export function createScene(canvas, mobile) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const ratios = (mobile ? [1.5, 1.25, 1, 0.8] : [2, 1.5, 1.25, 1]).map((r) => min(r, window.devicePixelRatio || 1));
  let level = 0;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COL.fog, 160, 780);
  const camera = new THREE.PerspectiveCamera(66, 1, 1, 2600);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0xb08a60, 1.9));
  const sunLight = new THREE.DirectionalLight(0xffdcae, 2.3);
  sunLight.position.set(-0.8, 0.75, 0.55);
  scene.add(sunLight);

  // 空
  const sky = new THREE.SphereGeometry(2000, 24, 16);
  {
    const p = sky.attributes.position, c = [], top = new THREE.Color(COL.skyTop), mid = new THREE.Color(COL.skyMid), low = new THREE.Color(COL.skyLow);
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 2000, k = new THREE.Color();
      if (h < 0.2) k.copy(low).lerp(mid, clamp(h / 0.2, 0, 1)); else k.copy(mid).lerp(top, clamp((h - 0.2) / 0.5, 0, 1));
      c.push(k.r, k.g, k.b);
    }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
  const far = new THREE.Group();
  scene.add(far);
  far.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

  const glow = canvasTexture(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, '#fff'); r.addColorStop(0.16, '#fff6d8'); r.addColorStop(0.2, 'rgba(255,214,140,.55)'); r.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(620, 620), new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, fog: false }));
  sun.position.set(-300, 190, -1500);
  far.add(sun);

  // 遠い山なみ。奥ほど空の色に近い
  const rnd = randomizer(20261226);
  const hills = new Baker();
  for (const [radius, height, color] of [[1350, 190, 0xd9a9a8], [1150, 115, 0xb48f9c], [980, 60, 0x8f8a86]]) {
    const n = 40, hs = Array.from({ length: n }, () => (0.35 + rnd() * 0.65) * height);
    const v = [];
    const pt = (i, h) => { const a = (i / n) * PI * 2; return [sin(a) * radius, h, cos(a) * radius]; };
    for (let i = 0; i < n; i++) {
      const a = hs[i], b = hs[(i + 1) % n];
      v.push(...pt(i, -20), ...pt(i, a), ...pt(i + 1, b), ...pt(i, -20), ...pt(i + 1, b), ...pt(i + 1, -20));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map(() => 0), 3));
    hills.add(g, color);
  }
  far.add(new THREE.Mesh(hills.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));

  // 田んぼ
  const rows = canvasTexture(64, (g, s) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#c4cf9c';
    for (let x = 0; x < s; x += 16) g.fillRect(x + 6, 6, 8, s);
  });
  rows.wrapS = rows.wrapT = THREE.RepeatWrapping;
  rows.anisotropy = mobile ? 2 : 4;
  const land = new Baker();
  land.quad(-1500, -1500, 1500, 1500, -0.4, COL.land, 0);
  const trees = [], houses = [];
  const greens = [0xa9c25a, 0x96b552, 0xbccb62, 0xd8c25c, 0x86a94f];
  const W = 34, D = 24;
  for (let ix = -13; ix < 13; ix++) for (let iz = -26; iz < 6; iz++) {
    const x = ix * W, z = iz * D, r = rnd();
    const way = Math.abs(x + W / 2) > 75; // 的のまわりは開けておく
    if (way && r < 0.05) { houses.push([x + W / 2, z + D / 2, rnd()]); for (let k = 0; k < 3; k++) trees.push([x + 4 + rnd() * 8, z + rnd() * D, 0.8 + rnd() * 0.6]); continue; }
    if (way && r < 0.1) { for (let k = 0; k < 5; k++) trees.push([x + rnd() * W, z + rnd() * D, 0.8 + rnd()]); continue; }
    const wet = r > 0.8; // 水を張った田は、朝焼けの空を映す
    land.quad(x + 0.9, z + 0.9, x + W - 0.9, z + D - 0.9, 0, wet ? (r > 0.9 ? 0xf3c4ae : 0xc9b9c6) : greens[Math.floor(rnd() * greens.length)], wet ? 0 : 1 / 8);
  }
  scene.add(new THREE.Mesh(land.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, map: rows })));

  const town = new Baker();
  const roof = new THREE.CylinderGeometry(0.1, 7.2, 4, 4, 1).rotateY(PI / 4);
  for (const [x, z, r] of houses) {
    town.add(new THREE.BoxGeometry(9, 4, 7), 0xf2e3cc, at(x, 2, z, r));
    town.add(roof.clone(), r > 0.5 ? 0x5f6672 : 0x8d5a45, at(x, 6, z, r, 1.05, 1, 0.9));
  }
  scene.add(new THREE.Mesh(town.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));

  const wood = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), trees.length);
  trees.forEach(([x, z, s], i) => {
    wood.setMatrixAt(i, at(x, 2.6 * s, z, i, s, s * 1.15, s));
    wood.setColorAt(i, new THREE.Color([0x5c7f45, 0x6f8f4a, 0x4f7350][i % 3]));
  });
  scene.add(wood);

  // 的。刈った円の上に白い×、遠くからの目印に光の柱
  const target = new THREE.Group();
  const lay = (geo, color, y) => { const m = new THREE.Mesh(geo.rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color })); m.position.y = y; return m; };
  const arm = () => new THREE.PlaneGeometry(2.6, 18);
  const x1 = lay(arm(), 0xffffff, 0.75), x2 = lay(arm(), 0xffffff, 0.8);
  x1.rotation.y = PI / 4; x2.rotation.y = -PI / 4;
  const beamGeo = new THREE.CylinderGeometry(0.7, 0.7, 170, 12, 1, true);
  {
    const p = beamGeo.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) < 0 ? 0.6 : 0; c.push(k, k * 0.95, k * 0.75); }
    beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  beam.position.y = 85;
  target.add(lay(new THREE.CircleGeometry(30, 40), COL.pad, 0.4), x1, x2, beam);
  scene.add(target);

  // 気球
  const shadowTex = canvasTexture(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(40,30,60,.75)'); r.addColorStop(0.7, 'rgba(40,30,60,.6)'); r.addColorStop(1, 'rgba(40,30,60,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const shadowGeo = new THREE.PlaneGeometry(14, 14).rotateX(-PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.55, 3.4, 8, 1, true).translate(0, 1.7, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  function balloon(paint) {
    const body = new THREE.Mesh(balloonGeometry(paint), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0xff7a1c, emissiveIntensity: 0 }));
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 3.2; flame.visible = false;
    body.add(flame);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.renderOrder = 1;
    scene.add(body, shadow);
    return { body, flame, shadow };
  }
  const place = (b, x, y, z, size = 1) => {
    b.body.position.set(x, y + 0.5, z);
    b.body.scale.setScalar(max(0.001, size));
    b.shadow.position.set(x, 1, z);
    // 高いほど影は薄く広がる。地面に近づくと濃く締まるので、高さが分かる
    const k = clamp(y / 90, 0, 1);
    b.shadow.scale.setScalar(max(0.001, size * (0.9 + k * 0.9)));
    b.shadow.material.opacity = 0.95 - k * 0.5;
  };
  const fire = (b, on, time, glowTo) => {
    b.flame.visible = on;
    if (on) b.flame.scale.set(1, 0.85 + 0.25 * sin(time * 47) + 0.12 * sin(time * 83), 1);
    const m = b.body.material;
    m.emissiveIntensity += (glowTo - m.emissiveIntensity) * 0.08;
  };

  const me = balloon((s) => (s % 2 ? 0xffc62e : 0xd9331f));
  const calm = [[0x6f8fa3, 0xc9d3d3], [0x9a7f9e, 0xd8c7cf], [0x5f8f86, 0xc4d6c6], [0x7f83ad, 0xcdcbdd], [0xa88672, 0xe0cfbd]];
  const guides = GUIDES.map((_, i) => balloon((s, y) => (y > 11 && y < 14.4 ? calm[i][1] : calm[i][0])));

  // カメラ
  let yaw = 0, pitch = 0, first = true;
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
    yaw += dy * k; pitch += (wantPitch - pitch) * k;
    v.set(p.x - sin(yaw) * back, p.y + up, p.z + cos(yaw) * back);
    if (first) eye.copy(v).sub(p);
    v.sub(p); // 気球からの相対位置だけをなめらかにする（気球が画面で遅れない）
    eye.lerp(v, k);
    first = false;
    camera.position.set(p.x + eye.x, p.y + eye.y, p.z + eye.z);
    camera.rotation.set(-pitch, -yaw, 0, 'YXZ');
    far.position.set(camera.position.x, 0, camera.position.z);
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
    resize,
    cut() { first = true; },
    // s: {p, target, guides, burning, heat, mode, cheer, time, dt}
    draw(s) {
      target.position.set(s.target.x, 0, s.target.z);
      target.visible = s.mode !== 'title';
      // 近づいたら光の柱を消し、×印を見やすくする
      beam.material.opacity = smooth(hypot(s.p.x - s.target.x, s.p.z - s.target.z), 15, 90) * 0.8;
      place(me, s.p.x, s.p.y, s.p.z);
      me.body.rotation.z = clamp((s.lean?.x || 0) * -0.012, -0.06, 0.06);
      fire(me, s.burning, s.time, s.heat ? 0.22 : 0);
      s.guides.forEach((g, i) => {
        place(guides[i], g.x, g.y, g.z, g.size);
        const on = s.cheer || (s.time + i * 2.3) % 9 < 0.9;
        fire(guides[i], on, s.time + i, on ? 0.45 : 0);
      });
      follow(s.p, s.target, s.mode, s.dt);
      renderer.render(scene, camera);
    },
    // 画面上の位置（文字を添えるため）
    project(x, y, z) {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight, ok: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
    },
    // 重い端末では細かさと木を減らす。手がかりの5機は必ず残す
    lighter() {
      if (level >= ratios.length - 1) return;
      level++;
      if (level === 2) wood.count = Math.floor(trees.length / 2);
      if (level === 3) wood.visible = false;
      resize();
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio: ratios[level] }),
  };
}
