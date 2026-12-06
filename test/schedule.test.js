// 역할: docs/lib/schedule.js(공개 표 만들기) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule } from '../docs/lib/schedule.js';

const base = () => ({
  now: new Date('2026-11-30T09:00:00Z'),
  week: '2026-11-30',
  inputWeek: '2026-12-07',
  members: ['쿤', '호영'],
  cells: [],
  submitted: [],
  overrides: [],
});
const slot = (s, dow, hour) => s.slots.find((x) => x.dow === dow && x.hour === hour);

test('carry over last week for non-submitters', () => {
  const s = buildSchedule({ ...base(), cells: [{ nick: '호영', week: '2026-11-23', dow: 1, hour: 21 }] });
  assert.deepEqual(slot(s, 1, 21).available, ['호영']);
});
test('submitted with no cells', () => {
  const s = buildSchedule({ ...base(),
    cells: [{ nick: '호영', week: '2026-11-23', dow: 1, hour: 21 }],
    submitted: [{ nick: '호영', week: '2026-11-30' }] });
  assert.deepEqual(slot(s, 1, 21).available, []);
});
test('inactive member ignored', () => {
  const s = buildSchedule({ ...base(), cells: [{ nick: '가브리살', week: '2026-11-30', dow: 1, hour: 21 }],
    submitted: [{ nick: '가브리살', week: '2026-11-30' }] });
  assert.deepEqual(slot(s, 1, 21).available, []);
});
test('override replaces both fields', () => {
  const s = buildSchedule({ ...base(),
    cells: [{ nick: '호영', week: '2026-11-30', dow: 1, hour: 21 }, { nick: '쿤', week: '2026-11-30', dow: 1, hour: 21 }],
    submitted: [{ nick: '호영', week: '2026-11-30' }, { nick: '쿤', week: '2026-11-30' }],
    overrides: [{ dow: 1, hour: 21, primary: '쿤', backup: null }] });
  assert.equal(slot(s, 1, 21).primary, '쿤');
  assert.equal(slot(s, 1, 21).backup, null);
  assert.deepEqual(s.load, { 쿤: 1, 호영: 0 });
});
test('submitted lists input week', () => {
  const s = buildSchedule({ ...base(), submitted: [
    { nick: '호영', week: '2026-12-07' }, { nick: '쿤', week: '2026-12-07' }, { nick: '쿤', week: '2026-11-30' }] });
  assert.deepEqual(s.submitted, ['쿤', '호영']);
  assert.equal(s.input_week, '2026-12-07');
  assert.equal(s.week_start, '2026-11-30');
  assert.equal(s.timezone, 'Asia/Seoul');
  assert.equal(s.slots.length, 168);
});
test('deterministic', () => {
  const input = { ...base(),
    cells: [{ nick: '쿤', week: '2026-11-30', dow: 2, hour: 9 }, { nick: '호영', week: '2026-11-30', dow: 2, hour: 9 }],
    submitted: [{ nick: '쿤', week: '2026-11-30' }, { nick: '호영', week: '2026-11-30' }] };
  const shuffled = { ...input, cells: [...input.cells].reverse(), submitted: [...input.submitted].reverse(), members: ['호영', '쿤'] };
  assert.equal(JSON.stringify(buildSchedule(input)), JSON.stringify(buildSchedule(shuffled)));
});
test('meeting uses only this week and leaves non-senders unregistered', () => {
  const s = buildSchedule({ ...base(),
    meetingCells: [
      { nick: '호영', week: '2026-11-30', dow: 2, hour: 20 }, { nick: '호영', week: '2026-11-30', dow: 2, hour: 21 },
      { nick: '쿤', week: '2026-11-23', dow: 2, hour: 20 }, { nick: '쿤', week: '2026-11-23', dow: 2, hour: 21 }],
    meetingSubmitted: [{ nick: '호영', week: '2026-11-30' }, { nick: '쿤', week: '2026-11-23' }] });
  assert.equal(s.meeting.status, 'candidates');
  assert.deepEqual(s.meeting.unregistered, ['쿤']);
  assert.deepEqual(s.meeting.candidates[0], { dow: 2, start: 20, end: 22, attend: ['호영'], missing: [] });
});

import { forNow } from '../docs/lib/schedule.js';
test('forNow switches to the next week table exactly when that week starts', () => {
  const data = { week_start: '2026-12-07', slots: ['now'], next: { week_start: '2026-12-14', slots: ['next'] } };
  const sun2359 = new Date('2026-12-13T14:59:59Z'), mon0000 = new Date('2026-12-13T15:00:00Z'); // 12-13 23:59:59 / 12-14 00:00 KST
  assert.equal(forNow(data, sun2359).week_start, '2026-12-07');
  assert.deepEqual(forNow(data, mon0000).slots, ['next']);
  assert.equal(forNow(data, mon0000).week_start, '2026-12-14');
  assert.equal(forNow({ week_start: '2026-12-07', slots: [] }, mon0000).week_start, '2026-12-07'); // next가 없으면 그대로
});
