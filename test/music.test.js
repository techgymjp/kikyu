import test from 'node:test';
import assert from 'node:assert/strict';
import { compose } from '../js/music.js';

test('BGM: 音割れせず、継ぎ目が目立たず、最後まで鳴り続ける', async () => {
  const t0 = performance.now(), rate = 22050, d = await compose(rate);
  console.log('BGM', (d.length / rate).toFixed(1) + '秒', Math.round(performance.now() - t0) + 'ms');
  let step = 0;
  for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
  assert.ok(d.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.901));
  assert.ok(Math.abs(d[0] - d[d.length - 1]) <= step);
  for (let i = 0; i + rate <= d.length; i += rate) {
    let e = 0;
    for (let k = i; k < i + rate; k++) e += d[k] ** 2;
    assert.ok(Math.sqrt(e / rate) > 0.03, `${i / rate}秒`);
  }
});
