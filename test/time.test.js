// 역할: docs/lib/time.js(한국 시간 주·칸 계산) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mondayKst, addDays, inputWeek, publishedWeek, isOpen, slotOf, fmtDay, msUntilClose, closeLabel } from '../docs/lib/time.js';

// 2026-11-30은 월요일
const at = (iso) => new Date(iso);
test('mondayKst uses Korean date', () => {
  assert.equal(mondayKst(at('2026-11-29T15:30:00Z')), '2026-11-30'); // 월 00:30 KST
  assert.equal(mondayKst(at('2026-11-29T14:59:00Z')), '2026-11-23'); // 일 23:59 KST
});
test('Monday 16:59 vs 17:00 KST boundary', () => {
  const before = at('2026-11-23T07:59:00Z'), after = at('2026-11-23T08:00:00Z');
  assert.equal(inputWeek(before), '2026-11-23');
  assert.equal(publishedWeek(before), '2026-11-16');
  assert.equal(inputWeek(after), '2026-11-30');
  assert.equal(publishedWeek(after), '2026-11-23');
});
test('isOpen window', () => {
  assert.equal(isOpen('2026-11-23', at('2026-11-15T15:00:00Z')), true);  // 11-16 00:00 KST
  assert.equal(isOpen('2026-11-23', at('2026-11-15T14:59:00Z')), false);
  assert.equal(isOpen('2026-11-23', at('2026-11-23T07:59:00Z')), true);
  assert.equal(isOpen('2026-11-23', at('2026-11-23T08:00:00Z')), false);
});
test('slotOf', () => {
  assert.deepEqual(slotOf(at('2026-11-29T15:30:00Z')), { dow: 1, hour: 0 });
  assert.deepEqual(slotOf(at('2026-11-29T14:30:00Z')), { dow: 7, hour: 23 });
});
test('addDays crosses months', () => assert.equal(addDays('2026-11-30', 7), '2026-12-07'));
test('fmtDay and msUntilClose', () => {
  assert.equal(fmtDay('2026-11-30'), '11월 30일(월)');
  assert.equal(fmtDay('2026-12-06'), '12월 6일(일)');
  assert.equal(msUntilClose('2026-11-23', at('2026-11-23T07:00:00Z')), 3600 * 1000); // 16:00 KST → 1시간 남음
  assert.ok(msUntilClose('2026-11-23', at('2026-11-23T08:00:00Z')) <= 0);
});

test('11-30 week closes at 19:30 KST (meeting exception)', () => {
  const before = at('2026-11-30T10:29:00Z'), after = at('2026-11-30T10:30:00Z'); // 19:29 / 19:30 KST
  assert.equal(isOpen('2026-11-30', at('2026-11-30T08:00:00Z')), true); // 17:00에도 열려 있음
  assert.equal(isOpen('2026-11-30', before), true);
  assert.equal(isOpen('2026-11-30', after), false);
  assert.equal(inputWeek(before), '2026-11-30');
  assert.equal(publishedWeek(before), '2026-11-23');
  assert.equal(inputWeek(after), '2026-12-07');
  assert.equal(publishedWeek(after), '2026-11-30');
  assert.equal(closeLabel('2026-11-30'), '11월 30일(월) 19:30');
  assert.equal(closeLabel('2026-11-23'), '11월 23일(월) 17:00');
});

test('from the 12-07 week input closes Monday 00:00 KST', () => {
  const sun2359 = at('2026-12-13T14:59:59Z'), mon0000 = at('2026-12-13T15:00:00Z'); // 12-13(일) 23:59:59 / 12-14(월) 00:00 KST
  assert.equal(isOpen('2026-12-14', sun2359), true);
  assert.equal(isOpen('2026-12-14', mon0000), false);
  assert.equal(inputWeek(sun2359), '2026-12-14');
  assert.equal(publishedWeek(sun2359), '2026-12-07');
  assert.equal(inputWeek(mon0000), '2026-12-21');
  assert.equal(publishedWeek(mon0000), '2026-12-14');
  assert.equal(closeLabel('2026-12-14'), '12월 14일(월) 00:00');
  // 12-07 주도 월요일 00:00에 닫힌다(12-07에 17:00 마감을 당겼다)
  assert.equal(inputWeek(at('2026-12-06T14:59:59Z')), '2026-12-07');
  assert.equal(inputWeek(at('2026-12-06T15:00:00Z')), '2026-12-14');
  assert.equal(closeLabel('2026-12-07'), '12월 7일(월) 00:00');
  assert.equal(msUntilClose('2026-12-14', at('2026-12-13T14:00:00Z')), 3600 * 1000);
});
