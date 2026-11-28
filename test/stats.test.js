// 역할: docs/lib/stats.js(관리자 통계 계산) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekStats } from '../docs/lib/stats.js';

const nicks = ['쿤', '호영', '게로링'];

test('hours include people with zero', () => {
  const s = weekStats({ nicks, cells: [{ nick: '호영', dow: 1, hour: 21 }, { nick: '호영', dow: 1, hour: 22 }], subs: [] });
  assert.deepEqual(s.hours, { 게로링: 0, 쿤: 0, 호영: 2 });
});

test('heat counts people per slot and gaps count 9-23 only', () => {
  const s = weekStats({ nicks, cells: [
    { nick: '호영', dow: 1, hour: 21 }, { nick: '쿤', dow: 1, hour: 21 }, { nick: '쿤', dow: 2, hour: 3 },
  ], subs: [] });
  assert.equal(s.heat['1-21'], 2);
  assert.equal(s.heat['2-3'], 1);
  assert.equal(s.gapHours, 7 * 15 - 1); // 9~23시 105칸 중 월 21시만 채워짐(새벽 3시는 세지 않음)
});

test('submitted sorted by time and missing lists the rest', () => {
  const s = weekStats({ nicks, cells: [], subs: [
    { nick: '호영', at: '2026-11-28T10:00:00Z' }, { nick: '쿤', at: '2026-11-27T10:00:00Z' },
  ] });
  assert.deepEqual(s.submitted.map((x) => x.nick), ['쿤', '호영']);
  assert.deepEqual(s.missing, ['게로링']);
});

test('ignores cells and submissions of people not in the list', () => {
  const s = weekStats({ nicks, cells: [{ nick: '가브리살', dow: 1, hour: 21 }], subs: [{ nick: '가브리살', at: '2026-11-28T10:00:00Z' }] });
  assert.equal(s.heat['1-21'], undefined);
  assert.deepEqual(s.submitted, []);
});
