// 역할: Supabase에서 이번 주 입력을 읽어 docs/schedule.json을 만든다(15분마다 Actions가 실행, 바뀐 게 없으면 쓰지 않음)
import { readFile, writeFile } from 'node:fs/promises';
import { buildSchedule } from '../docs/lib/schedule.js';
import { publishedWeek, inputWeek, addDays } from '../docs/lib/time.js';

const OUT = new URL('../docs/schedule.json', import.meta.url);

// Supabase 행을 buildSchedule 입력으로 바꾼다(아이디는 별명으로만 남는다)
// week: 어느 주 표를 만들지(기본은 지금 공개 주). 다음 주 표를 미리 만들 때 쓴다
export function toInput({ now, week = publishedWeek(now), members, availability, submissions, overrides,
  meetingAvailability = [], meetingSubmissions = [], meetingPlans = [] }) {
  const nick = new Map(members.filter((m) => m.active).map((m) => [m.id, m.nickname]));
  const named = (rows) => rows.filter((r) => nick.has(r.member_id)).map(({ member_id, ...r }) => ({ ...r, nick: nick.get(member_id) }));
  return {
    now,
    week,
    inputWeek: addDays(week, 7),
    members: [...nick.values()],
    cells: named(availability),
    submitted: named(submissions),
    overrides: overrides.filter((o) => (o.week ?? week) === week).map((o) => ({ dow: o.dow, hour: o.hour, primary: o.primary_nick, backup: o.backup_nick })),
    meetingCells: named(meetingAvailability),
    meetingSubmitted: named(meetingSubmissions),
    meetingPlan: meetingPlans.find((p) => p.week === week) ?? null,
  };
}

// generated_at만 다르면 같은 표로 본다
export const sameContent = (a, b) => JSON.stringify({ ...a, generated_at: 0 }) === JSON.stringify({ ...b, generated_at: 0 });

async function getAll(path) {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: key } = process.env;
  if (!url || !key) throw new Error('SUPABASE_URL 또는 SUPABASE_SERVICE_KEY가 없음(저장소 Actions 비밀값 확인)');
  const rows = [];
  for (let offset = 0; ; offset += 1000) { // Supabase 기본 한 번 최대 1000행
    // 새 형식 키(sb_secret_…)는 JWT가 아니라 apikey 머리글로만 보낸다. 예전 JWT 키만 Bearer도 붙인다
    const headers = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
    const res = await fetch(`${url}/rest/v1/${path}&limit=1000&offset=${offset}`, { headers });
    if (!res.ok) throw new Error(`${path.split('?')[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function main() {
  const now = new Date();
  // 지금 공개 주(w), 입력 중인 주(iw)가 다음 공개 주다. 그 표를 미리 계산해 next로 같이 둔다(새 주 시작 순간에 화면이 바로 바꿔 보여 줌)
  const w = publishedWeek(now), iw = inputWeek(now), nw = addDays(iw, 7), last = addDays(w, -7);
  const [members, availability, submissions, overrides, meetingAvailability, meetingSubmissions, meetingPlans] = await Promise.all([
    getAll('members?select=id,nickname,active'),
    getAll(`availability?select=member_id,week,dow,hour&week=in.(${last},${w},${iw})`),
    getAll(`submissions?select=member_id,week&week=in.(${w},${iw},${nw})`),
    getAll(`overrides?select=week,dow,hour,primary_nick,backup_nick&week=in.(${w},${iw})`),
    getAll(`meeting_availability?select=member_id,week,dow,hour&week=in.(${w},${iw})`),
    getAll(`meeting_submissions?select=member_id,week&week=in.(${w},${iw})`),
    getAll(`meeting_plans?select=week,status,dow,start_hour&week=in.(${w},${iw})`),
  ]);
  const rows = { now, members, availability, submissions, overrides, meetingAvailability, meetingSubmissions, meetingPlans };
  const cur = buildSchedule(toInput(rows));
  const { week_start, input_week, slots, load, submitted, meeting } = buildSchedule(toInput({ ...rows, week: iw }));
  const next = { ...cur, next: { week_start, input_week, slots, load, submitted, meeting } };
  const prev = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
  if (prev && sameContent(prev, next)) { console.log('unchanged'); return; }
  await writeFile(OUT, JSON.stringify(next, null, 2) + '\n');
  console.log('written');
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); }); // 실패하면 기존 파일은 그대로 둔다
}
