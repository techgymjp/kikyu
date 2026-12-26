// 小さなレーダー。真ん中が自分の気球、上が画面の奥。×印の場所と、いま受けている風の向きを示す。
const FAR = 260; // ふちまでの距離（m）。近いほど細かく見えるよう、平方根で縮める

export function drawRadar(canvas, { dx, dz, wind, yaw }) {
  const g = canvas.getContext('2d'), s = canvas.width, c = s / 2, R = c - s * 0.03;
  const turn = (x, z) => ({ x: x * Math.cos(yaw) + z * Math.sin(yaw), y: -x * Math.sin(yaw) + z * Math.cos(yaw) });
  g.clearRect(0, 0, s, s);
  g.fillStyle = 'rgba(42,33,64,.62)'; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = s * 0.008;
  for (const m of [30, 100]) { g.beginPath(); g.arc(c, c, R * Math.sqrt(m / FAR), 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = s * 0.015; g.beginPath(); g.arc(c, c, R, 0, 7); g.stroke();

  // ×印
  const t = turn(dx, dz), d = Math.hypot(t.x, t.y), k = d ? (Math.min(0.88, Math.sqrt(d / FAR)) * R) / d : 0, q = s * 0.055;
  g.lineCap = 'round';
  for (const [color, wide] of [['#2a2140', 0.075], ['#fff', 0.04]]) {
    g.strokeStyle = color; g.lineWidth = s * wide;
    for (const m of [-1, 1]) { g.beginPath(); g.moveTo(c + t.x * k - q, c + t.y * k - q * m); g.lineTo(c + t.x * k + q, c + t.y * k + q * m); g.stroke(); }
  }
  // 風の矢印。強いほど長い。×印に重なっても見えるよう手前に描く
  const w = turn(wind.x, wind.z), v = Math.hypot(w.x, w.y);
  if (v > 0.1) {
    const len = R * Math.min(0.9, 0.36 + v * 0.085);
    g.save(); g.translate(c, c); g.rotate(Math.atan2(w.y, w.x));
    g.fillStyle = '#ffc62e'; g.strokeStyle = '#2a2140'; g.lineWidth = s * 0.02; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -s * 0.026); g.lineTo(len - s * 0.12, -s * 0.026); g.lineTo(len - s * 0.12, -s * 0.085); g.lineTo(len, 0);
    g.lineTo(len - s * 0.12, s * 0.085); g.lineTo(len - s * 0.12, s * 0.026); g.lineTo(0, s * 0.026); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }
  // 自分
  g.fillStyle = '#d9331f'; g.strokeStyle = '#fff'; g.lineWidth = s * 0.02;
  g.beginPath(); g.arc(c, c, s * 0.055, 0, 7); g.fill(); g.stroke();
}
