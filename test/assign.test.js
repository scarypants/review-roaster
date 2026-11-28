// 역할: docs/lib/assign.js(주간 리뷰어 배정) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignWeek } from '../docs/lib/assign.js';

const k = (dow, hour) => `${dow}-${hour}`;
const range = (dow, from, to, nicks) =>
  Object.fromEntries(Array.from({ length: to - from }, (_, i) => [k(dow, from + i), nicks]));
const at = (r, dow, hour) => r.slots.find((s) => s.dow === dow && s.hour === hour);

test('empty slot is a gap', () => {
  const r = assignWeek({});
  assert.equal(r.slots.length, 168);
  assert.deepEqual(at(r, 1, 9), { dow: 1, hour: 9, available: [], primary: null, backup: null });
});
test('one person has no backup', () => {
  const s = at(assignWeek({ [k(1, 9)]: ['쿤'] }), 1, 9);
  assert.equal(s.primary, '쿤'); assert.equal(s.backup, null);
});
test('continuity with MAX_LEAD 3', () => {
  const r = assignWeek(range(1, 0, 9, ['쿤', '호영']));
  assert.deepEqual(r.slots.slice(0, 9).map((s) => s.primary),
    ['쿤', '쿤', '쿤', '호영', '호영', '호영', '호영', '호영', '호영']);
  assert.equal(at(r, 1, 0).backup, '호영');
});
test('least loaded wins when continuity breaks', () => {
  const r = assignWeek({ ...range(1, 0, 3, ['쿤']), [k(1, 5)]: ['쿤', '호영'] });
  assert.equal(at(r, 1, 5).primary, '호영');
});
test('ties break by Korean order and output is stable', () => {
  const input = { [k(2, 21)]: ['호영', '게로링', '쿤'] };
  assert.equal(at(assignWeek(input), 2, 21).primary, '게로링');
  assert.deepEqual(assignWeek(input), assignWeek(structuredClone(input)));
});
test('load counts primary hours', () => {
  assert.deepEqual(assignWeek(range(1, 0, 2, ['쿤', '호영'])).load, { 쿤: 2, 호영: 0 });
});
