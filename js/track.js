// 空から見た航跡の絵。結果画面の小さな絵と、シェアする大きな絵の両方に使う。
const TONES = {
  spring: { land: '#76894a', fields: ['#97b557', '#b9bcc6', '#a5c062', '#c9bcc0', '#88a84e'] },
  autumn: { land: '#97844a', fields: ['#dcb552', '#cda347', '#e5c364', '#bb9f66', '#d6ac4a'] },
  summer: { land: '#5f7f3c', fields: ['#69993f', '#5b8a37', '#7aa748', '#64933b', '#72a043'] },
  rain: { land: '#5d7044', fields: ['#66904a', '#5a8341', '#99a5ab', '#739a52', '#608a45'] },
  snow: { land: '#dde2e8', fields: ['#e6eaee', '#dadfe6', '#eef1f4', '#d5dae2', '#e2e6eb'] },
  bloom: { land: '#b9ad70', fields: ['#c4b278', '#adae69', '#d08a5c', '#bcb06f', '#a3a862'] },
  winter: { land: '#c0bcd6', fields: ['#cbc7de', '#bdb9d4', '#d5d1e6', '#b6b3cf', '#c6c2da'] },
  paddy: { land: '#6f7f42', fields: ['#8fa650', '#7d9645', '#a3ac55', '#b5a555', '#738c42'] },
  river: { land: '#7f9450', fields: ['#8fae5a', '#7f9f50', '#a8b660', '#b8b465', '#739449'] },
  valley: { land: '#c0a07a', fields: ['#c8a981', '#bf9f77', '#d0b38c', '#b99a72', '#c4a57d'] },
  desert: { land: '#d6b57e', fields: ['#dcbd88', '#d3b17a', '#e2c793', '#cfac74', '#d8b983'] },
  dusk: { land: '#b5934f', fields: ['#bf9c56', '#b08d4a', '#c7a660', '#a98a4c', '#b99a58'] },
};
// 低い所は橙、高い所は青。どこで風を乗り換えたかが色で分かる
export function heightColor(y) {
  const stops = [[0, 255, 122, 40], [28, 255, 214, 70], [58, 90, 214, 190], [95, 70, 110, 240]];
  let i = 0;
  while (i < stops.length - 2 && y > stops[i + 1][0]) i++;
  const a = stops[i], b = stops[i + 1], k = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return `rgb(${[1, 2, 3].map((n) => Math.round(a[n] + (b[n] - a[n]) * k)).join()})`;
}

export function drawTrack(canvas, { trail, course, bag }, texts = null) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, unit = Math.min(w, h) / 100;
  const tone = TONES[course.look] || TONES[course.stage], T = course.target;
  const foot = texts ? h * 0.2 : 0, H = h - foot; // 大きな絵は下に文字を入れる
  const xs = [T.x - 26, T.x + 26, ...trail.map((p) => p.x)], zs = [T.z - 26, T.z + 26, ...trail.map((p) => p.z)];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const pad = 9 * unit, k = Math.min((w - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const X = (x) => w / 2 + (x - (x0 + x1) / 2) * k, Z = (z) => H / 2 + (z - (z0 + z1) / 2) * k;
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = tone.land; g.fillRect(0, 0, w, h);

  const ax = (p) => (p - w / 2) / k + (x0 + x1) / 2, az = (p) => (p - H / 2) / k + (z0 + z1) / 2;
  const gap = course.stage === 'paddy' || course.stage === 'river' ? 1.6 : 0;
  for (let i = Math.floor(ax(0) / 34); i * 34 < ax(w); i++) for (let j = Math.floor(az(0) / 24); j * 24 < az(H); j++) {
    g.fillStyle = tone.fields[Math.abs((i * 7 + j * 13 + ((i * j) % 5)) % tone.fields.length)];
    g.fillRect(X(i * 34 + gap / 2), Z(j * 24 + gap / 2), (34 - gap) * k + 0.6, (24 - gap) * k + 0.6);
  }
  const r = course.river;
  if (r) for (const [half, color] of [[28, '#c9c1ae'], [r.half, '#4f8fae']]) {
    g.strokeStyle = color; g.lineWidth = half * 2 * k; g.beginPath();
    for (let p = -20; p <= w + 20; p += 6) g.lineTo(p, Z(r.z + r.wave * Math.sin(ax(p) / r.length)));
    g.stroke();
  }
  if (course.valley) for (const side of [-1, 1]) for (let i = 0; i < 26; i++) { // 谷をつくる岩
    const x = side * (72 + ((i * 37) % 60)), z = course.valley.from + 8 - i * 10, q = (5 + ((i * 53) % 7)) * k;
    g.fillStyle = 'rgba(80,50,40,.35)'; g.beginPath(); g.arc(X(x) + q * 0.3, Z(z) + q * 0.4, q, 0, 7); g.fill();
    g.fillStyle = i % 2 ? '#e6cba6' : '#cf9c78'; g.beginPath(); g.arc(X(x), Z(z), q, 0, 7); g.fill();
  }
  if (course.stage === 'desert') for (const side of [-1, 1]) for (let i = 0; i < 60; i++) { // 町
    const x = side * (54 + ((i * 41) % 90)), z = -((i * 67) % 330), q = (7 + ((i * 29) % 5)) * k;
    g.fillStyle = 'rgba(90,60,40,.35)'; g.fillRect(X(x) + q * 0.2, Z(z) + q * 0.25, q, q); g.fillStyle = ['#f0dab4', '#dcb98a', '#e8cc9f'][i % 3]; g.fillRect(X(x), Z(z), q, q);
  }
  g.fillStyle = 'rgba(214,224,140,.75)'; g.beginPath(); g.arc(X(T.x), Z(T.z), 30 * k, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(3 * k, unit * 1.6); g.lineCap = 'butt';
  const c = Math.max(7 * k, unit * 4);
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(T.x) - c, Z(T.z) - c * s); g.lineTo(X(T.x) + c, Z(T.z) + c * s); g.stroke(); }
  g.lineCap = 'round';

  // 航跡。暗いふちの上に、高さの色で線を重ねる
  const path = (dx, dy) => { g.beginPath(); trail.forEach((p) => g.lineTo(X(p.x) + dx, Z(p.z) + dy)); g.stroke(); };
  g.strokeStyle = 'rgba(30,24,50,.3)'; g.lineWidth = unit * 3.4; path(unit * 0.8, unit * 1.2);
  g.strokeStyle = '#2a2140'; g.lineWidth = unit * 3.4; path(0, 0);
  g.lineWidth = unit * 2.1;
  for (let i = 1; i < trail.length; i++) {
    g.strokeStyle = heightColor((trail[i].y + trail[i - 1].y) / 2);
    g.beginPath(); g.moveTo(X(trail[i - 1].x), Z(trail[i - 1].z)); g.lineTo(X(trail[i].x), Z(trail[i].z)); g.stroke();
  }
  const dot = (p, size, fill) => { g.fillStyle = '#2a2140'; g.beginPath(); g.arc(X(p.x), Z(p.z), unit * (size + 0.7), 0, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(X(p.x), Z(p.z), unit * size, 0, 7); g.fill(); };
  dot(trail[0], 1.9, '#fff');

  // 降りた場所の気球（真上から見た、しまの円）
  const e = trail[trail.length - 1], R = unit * 4.6;
  g.fillStyle = 'rgba(30,24,50,.35)'; g.beginPath(); g.arc(X(e.x) + unit, Z(e.z) + unit * 1.4, R, 0, 7); g.fill();
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#eeb02a' : '#c22d1f'; g.beginPath(); g.moveTo(X(e.x), Z(e.z)); g.arc(X(e.x), Z(e.z), R, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6 + 0.02); g.fill(); }
  g.strokeStyle = '#2a2140'; g.lineWidth = unit * 0.5; g.beginPath(); g.arc(X(e.x), Z(e.z), R, 0, 7); g.stroke();

  if (bag) dot(bag, 1.7, '#ff5a1f');
  if (!texts) return;
  g.fillStyle = '#fff8ec'; g.fillRect(0, H, w, foot);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a2140';
  const fit = (s, y, size, weight) => { const f = (z) => `${weight} ${z}px system-ui, "Hiragino Sans", "Noto Sans", sans-serif`; g.font = f(size); const m = g.measureText(s).width; if (m > w * 0.92) g.font = f((size * w * 0.92) / m); g.fillText(s, w / 2, y); };
  fit(texts[0], H + foot * 0.36, foot * 0.4, 900);
  fit(texts[1], H + foot * 0.78, foot * 0.17, 600);
}
