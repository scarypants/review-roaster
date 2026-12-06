// 역할: scripts/publish.js의 행 변환과 같은 내용 판단 테스트(Supabase 없이)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toInput, sameContent } from '../scripts/publish.js';

test('toInput maps ids to nicknames and drops inactive members', () => {
  const input = toInput({
    now: new Date('2026-11-30T10:30:00Z'), // 19:30 KST, 11-30 주 마감(19:30) 순간
    members: [{ id: 1, nickname: '호영', active: true }, { id: 2, nickname: '쿤', active: false }],
    availability: [{ member_id: 1, week: '2026-11-30', dow: 1, hour: 21 }, { member_id: 2, week: '2026-11-30', dow: 1, hour: 21 }],
    submissions: [{ member_id: 1, week: '2026-11-30' }],
    overrides: [{ dow: 1, hour: 21, primary_nick: '호영', backup_nick: null }],
  });
  assert.equal(input.week, '2026-11-30');
  assert.equal(input.inputWeek, '2026-12-07');
  assert.deepEqual(input.members, ['호영']);
  assert.deepEqual(input.cells, [{ week: '2026-11-30', dow: 1, hour: 21, nick: '호영' }]);
  assert.deepEqual(input.overrides, [{ dow: 1, hour: 21, primary: '호영', backup: null }]);
  assert.ok(!JSON.stringify(input).includes('member_id'));
});

test('sameContent ignores generated_at only', () => {
  assert.equal(sameContent({ generated_at: 'a', x: 1 }, { generated_at: 'b', x: 1 }), true);
  assert.equal(sameContent({ generated_at: 'a', x: 1 }, { generated_at: 'a', x: 2 }), false);
});

test('toInput passes meeting rows by nickname and this week plan only', () => {
  const input = toInput({
    now: new Date('2026-12-14T00:00:00Z'), // 12-14(월) 09:00 KST, 공개 주 12-14
    members: [{ id: 1, nickname: '호영', active: true }],
    availability: [], submissions: [], overrides: [],
    meetingAvailability: [{ member_id: 1, week: '2026-12-14', dow: 3, hour: 20 }],
    meetingSubmissions: [{ member_id: 1, week: '2026-12-14' }],
    meetingPlans: [{ week: '2026-12-14', status: 'none', dow: null, start_hour: null }],
  });
  assert.equal(input.week, '2026-12-14');
  assert.deepEqual(input.meetingCells, [{ week: '2026-12-14', dow: 3, hour: 20, nick: '호영' }]);
  assert.deepEqual(input.meetingSubmitted, [{ week: '2026-12-14', nick: '호영' }]);
  assert.equal(input.meetingPlan.status, 'none');
});

test('toInput can build another week and keeps only that week overrides', () => {
  const base = { members: [{ id: 1, nickname: '호영', active: true }], availability: [], submissions: [],
    overrides: [{ week: '2026-12-07', dow: 1, hour: 9, primary_nick: '호영', backup_nick: null }, { week: '2026-12-14', dow: 2, hour: 9, primary_nick: '호영', backup_nick: null }] };
  const now = new Date('2026-12-10T00:00:00Z');
  assert.equal(toInput({ now, ...base }).week, '2026-12-07');
  assert.deepEqual(toInput({ now, ...base }).overrides.map((o) => o.dow), [1]);
  const next = toInput({ now, week: '2026-12-14', ...base });
  assert.equal(next.week, '2026-12-14');
  assert.equal(next.inputWeek, '2026-12-21');
  assert.deepEqual(next.overrides.map((o) => o.dow), [2]);
});
