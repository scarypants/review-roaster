// 역할: docs/lib/meeting.js(회의 시작 시각 후보 고르기) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meetingOf, startText } from '../docs/lib/meeting.js';

const members = ['쿤', '호영', '전복밥'];
// nick이 dow 요일 hours 시간에 회의 가능
const at = (nick, dow, ...hours) => hours.map((hour) => ({ nick, dow, hour }));

test('picks a start everyone can make, earliest first', () => {
  const m = meetingOf({ members, submitted: members, cells: [
    ...at('쿤', 3, 20), ...at('호영', 3, 20), ...at('전복밥', 3, 20),
    ...at('쿤', 2, 20), ...at('호영', 2, 20), ...at('전복밥', 2, 20),
  ] });
  assert.equal(m.status, 'candidates');
  assert.deepEqual(m.candidates[0], { dow: 2, start: 20, attend: ['전복밥', '쿤', '호영'], missing: [] });
  assert.equal(m.candidates[1].dow, 3);
  assert.deepEqual(m.unregistered, []);
});

test('more attendees beat earlier days', () => {
  const m = meetingOf({ members, submitted: members, cells: [
    ...at('쿤', 1, 10), ...at('호영', 1, 10),
    ...at('쿤', 5, 19), ...at('호영', 5, 19), ...at('전복밥', 5, 19),
  ] });
  assert.deepEqual(m.candidates[0], { dow: 5, start: 19, attend: ['전복밥', '쿤', '호영'], missing: [] });
  assert.deepEqual(m.candidates[1], { dow: 1, start: 10, attend: ['쿤', '호영'], missing: ['전복밥'] });
});

test('only 9-24 KST, and neighbouring hours on the same day are one candidate', () => {
  const m = meetingOf({ members: ['호영'], submitted: ['호영'], cells: at('호영', 4, 7, 8, 9, 10, 11, 23) });
  assert.deepEqual(m.candidates.map((c) => [c.dow, c.start]), [[4, 9], [4, 11], [4, 23]]); // 7·8시는 범위 밖, 10시는 9시 바로 옆
});

test('unregistered members are left out and listed', () => {
  const m = meetingOf({ members, submitted: ['호영'], cells: [...at('호영', 2, 20), ...at('쿤', 2, 20)] });
  assert.deepEqual(m.unregistered, ['전복밥', '쿤']);
  assert.deepEqual(m.candidates[0], { dow: 2, start: 20, attend: ['호영'], missing: [] });
});

test('nobody free gives no candidates', () => {
  assert.deepEqual(meetingOf({ members, submitted: members, cells: [] }).candidates, []);
});

test('admin plan: none, or a half-hour start judged by the hour it falls in', () => {
  assert.deepEqual(meetingOf({ members, submitted: members, cells: [], plan: { status: 'none' } }), { status: 'none' });
  const m = meetingOf({ members, submitted: ['쿤', '호영'], cells: at('쿤', 6, 14),
    plan: { status: 'set', dow: 6, start_hour: 14.5 } });
  assert.deepEqual(m, { status: 'set', dow: 6, start: 14.5, attend: ['쿤'], missing: ['호영'], unregistered: ['전복밥'] });
  assert.equal(startText(14.5), '14:30');
  assert.equal(startText(9), '9:00');
});
