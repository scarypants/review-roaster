// 역할: 회의 가능 시간으로 주간 회의 시작 시각 후보를 고르고, 관리자 확정·회의 없음을 반영한다
const ko = (a, b) => a.localeCompare(b, 'ko');
const FIRST = 9, END = 24;      // 9~24시 안에서만
const LIMIT = 3;                // 보여 줄 후보 수
// 회의는 시작 시각만 정한다(2026-12-13 호영). 19.5는 19:30
export const startText = (start) => `${Math.floor(start)}:${start % 1 ? '30' : '00'}`;

// members: 활동 중인 별명, submitted: 이번 주 회의 시간을 낸 별명, cells: [{nick, dow, hour}] 이번 주 회의 가능 칸
// plan: 관리자 결정 {status: 'none'} | {status: 'set', dow, start_hour} | 없음
export function meetingOf({ members, submitted, cells, plan }) {
  if (plan?.status === 'none') return { status: 'none' };
  const sent = new Set(submitted);
  const registered = members.filter((n) => sent.has(n)).sort(ko);
  const unregistered = members.filter((n) => !sent.has(n)).sort(ko);
  const free = new Set(cells.filter((c) => sent.has(c.nick)).map((c) => `${c.nick}-${c.dow}-${c.hour}`));

  const slot = (dow, start) => {
    // 참석 가능 여부는 시작 시각이 들어 있는 1시간 칸으로 본다
    const attend = registered.filter((n) => free.has(`${n}-${dow}-${Math.floor(start)}`));
    return { dow, start, attend, missing: registered.filter((n) => !attend.includes(n)) };
  };
  if (plan?.status === 'set') return { status: 'set', ...slot(plan.dow, plan.start_hour), unregistered };

  // 많이 오는 순 → 이른 날 → 이른 시간. 같은 날 바로 옆 시각 후보는 앞의 것만 남긴다
  const all = [];
  for (let dow = 1; dow <= 7; dow++) for (let start = FIRST; start < END; start++) all.push(slot(dow, start));
  const candidates = [];
  for (const c of all.filter((s) => s.attend.length).sort((a, b) => b.attend.length - a.attend.length || a.dow - b.dow || a.start - b.start)) {
    if (candidates.some((p) => p.dow === c.dow && Math.abs(p.start - c.start) < 2)) continue;
    candidates.push(c);
    if (candidates.length === LIMIT) break;
  }
  return { status: 'candidates', candidates, unregistered };
}
