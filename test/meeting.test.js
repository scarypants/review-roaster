// 역할: docs/lib/meeting.js(2시간 회의 후보 고르기) 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meetingOf } from '../docs/lib/meeting.js';

const members = ['쿤', '호영', '전복밥'];
// nick이 dow 요일 hours 시간에 회의 가능
const at = (nick, dow, ...hours) => hours.map((hour) => ({ nick, dow, hour }));

test('picks 2 straight hours everyone can make, earliest first', () => {
  const m = meetingOf({ members, submitted: members, cells: [
    ...at('쿤', 3, 20, 21), ...at('호영', 3, 20, 21), ...at('전복밥', 3, 20, 21),
    ...at('쿤', 2, 20, 21), ...at('호영', 2, 20, 21), ...at('전복밥', 2, 20, 21),
  ] });
  assert.equal(m.status, 'candidates');
  assert.deepEqual(m.candidates[0], { dow: 2, start: 20, end: 22, attend: ['전복밥', '쿤', '호영'], missing: [] });
  assert.equal(m.candidates[1].dow, 3);
  assert.deepEqual(m.unregistered, []);
});

test('more attendees beat earlier days, and one hour alone is not enough', () => {
  const m = meetingOf({ members, submitted: members, cells: [
    ...at('쿤', 1, 10, 11), ...at('호영', 1, 10, 11), ...at('전복밥', 1, 10), // 전복밥은 11시가 안 됨
    ...at('쿤', 5, 19, 20), ...at('호영', 5, 19, 20), ...at('전복밥', 5, 19, 20),
  ] });
  assert.deepEqual(m.candidates[0], { dow: 5, start: 19, end: 21, attend: ['전복밥', '쿤', '호영'], missing: [] });
  assert.deepEqual(m.candidates[1], { dow: 1, start: 10, end: 12, attend: ['쿤', '호영'], missing: ['전복밥'] });
});

test('only 9-24 KST, and candidates do not overlap on the same day', () => {
  const m = meetingOf({ members: ['호영'], submitted: ['호영'], cells: at('호영', 4, 7, 8, 9, 10, 11, 22, 23) });
  assert.deepEqual(m.candidates.map((c) => [c.dow, c.start]), [[4, 9], [4, 22]]); // 7~9시는 범위 밖, 10~12는 9~11과 겹침
});

test('unregistered members are left out and listed', () => {
  const m = meetingOf({ members, submitted: ['호영'], cells: [...at('호영', 2, 20, 21), ...at('쿤', 2, 20, 21)] });
  assert.deepEqual(m.unregistered, ['전복밥', '쿤']);
  assert.deepEqual(m.candidates[0], { dow: 2, start: 20, end: 22, attend: ['호영'], missing: [] });
});

test('nobody free gives no candidates', () => {
  const m = meetingOf({ members, submitted: members, cells: [] });
  assert.deepEqual(m.candidates, []);
});

test('admin plan: none, or a set time with who can come', () => {
  assert.deepEqual(meetingOf({ members, submitted: members, cells: [], plan: { status: 'none' } }), { status: 'none' });
  const m = meetingOf({ members, submitted: ['쿤', '호영'], cells: at('쿤', 6, 14, 15),
    plan: { status: 'set', dow: 6, start_hour: 14 } });
  assert.deepEqual(m, { status: 'set', dow: 6, start: 14, end: 16, attend: ['쿤'], missing: ['호영'], unregistered: ['전복밥'] });
});
