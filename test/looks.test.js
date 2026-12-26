import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHTS, STAGES } from '../js/config.js';
import { LOOK, SEASONS } from '../js/looks.js';

test('季節と天気: 10回すべて違い、舞台と「今日の風」の両方にそろっている', () => {
  assert.equal(new Set(FLIGHTS.map((f) => f.look)).size, FLIGHTS.length);
  for (const f of FLIGHTS) assert.ok(LOOK[f.look] && SEASONS[f.stage].includes(f.look), f.look);
  for (const id of Object.keys(STAGES)) for (const l of SEASONS[id]) assert.ok(LOOK[l].sky && LOOK[l].trees.length, l);
});
