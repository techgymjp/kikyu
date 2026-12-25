import test from 'node:test';
import assert from 'node:assert/strict';
import { table, keys } from '../js/i18n.js';

test('20言語、文言の抜けなし、差し込みの記号も同じ', () => {
  assert.equal(Object.keys(table).length, 20);
  const marks = (s) => (s.match(/\{\w\}/g) || []).join();
  for (const [id, row] of Object.entries(table)) {
    assert.equal(row.length, keys.length + 1, id);
    row.forEach((s, i) => {
      if (!(id === 'ja' && keys[i - 1] === 'sub')) assert.ok(s, `${id} ${keys[i - 1]}`);
      assert.equal(marks(s), marks(table.ja[i]), `${id} ${keys[i - 1]}`);
    });
  }
});
