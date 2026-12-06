// 역할: Supabase에서 읽은 입력으로 공개 schedule.json 내용을 만든다(지난주 값 이어 쓰기, 관리자 수정 적용, 이번 주 회의)
import { assignWeek } from './assign.js';
import { addDays, publishedWeek } from './time.js';
import { meetingOf } from './meeting.js';

const ko = (a, b) => a.localeCompare(b, 'ko');

// meetingCells·meetingSubmitted는 이번 주(week) 것만, meetingPlan은 이번 주 관리자 결정(없으면 null)
export function buildSchedule({ now, week, inputWeek, members, cells, submitted, overrides,
  meetingCells = [], meetingSubmitted = [], meetingPlan = null }) {
  const active = new Set(members);
  const lastWeek = addDays(week, -7);
  const submittedThisWeek = new Set(submitted.filter((s) => s.week === week).map((s) => s.nick));

  // 이번 주에 제출한 사람은 이번 주 칸, 안 한 사람은 지난주 칸
  const available = {};
  for (const c of cells) {
    if (!active.has(c.nick)) continue;
    const useWeek = submittedThisWeek.has(c.nick) ? week : lastWeek;
    if (c.week !== useWeek) continue;
    (available[`${c.dow}-${c.hour}`] ??= []).push(c.nick);
  }

  const { slots, load } = assignWeek(available);
  for (const o of overrides) {
    const s = slots.find((x) => x.dow === o.dow && x.hour === o.hour);
    if (s) { s.primary = o.primary; s.backup = o.backup; }
  }

  // 수정까지 반영한 뒤 1순위 시간을 다시 센다
  for (const n of Object.keys(load)) load[n] = 0;
  for (const s of slots) if (s.primary) load[s.primary] = (load[s.primary] ?? 0) + 1;
  const sortedLoad = Object.fromEntries(Object.keys(load).sort(ko).map((n) => [n, load[n]]));

  return {
    generated_at: now.toISOString(),
    week_start: week,
    input_week: inputWeek,
    timezone: 'Asia/Seoul',
    slots,
    load: sortedLoad,
    submitted: [...new Set(submitted.filter((s) => s.week === inputWeek && active.has(s.nick)).map((s) => s.nick))].sort(ko),
    meeting: meetingOf({
      members: [...active],
      submitted: meetingSubmitted.filter((s) => s.week === week).map((s) => s.nick),
      cells: meetingCells.filter((c) => c.week === week),
      plan: meetingPlan,
    }),
  };
}

// schedule.json에는 지금 공개 주 표와, 미리 계산해 둔 다음 주 표(next)가 같이 들어 있다.
// 새 주가 시작하는 순간(월요일 00:00)에 다음 주 표로 바꿔 보여 줘서 00:05 계산을 기다리지 않는다
export function forNow(data, now) {
  return data.next?.week_start === publishedWeek(now) ? { ...data, ...data.next } : data;
}
