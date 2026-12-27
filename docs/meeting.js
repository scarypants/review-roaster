// 역할: 관리자 회의 화면. 주별 회의 후보를 보고 확정하거나, 직접 시간을 넣거나, 회의 없음으로 둔다
import { showAdminLinks, supabase, session, signIn, signOut, whoami, allMembers, meetingRows, meetingPlan, setMeeting, publishAfterSave, errorText } from './lib/db.js';
import { publishedWeek, addDays, fmtDay } from './lib/time.js';
import { meetingOf, startText } from './lib/meeting.js';
import { renderGrid, DAYS } from './lib/grid.js';
import { weekStats } from './lib/stats.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const authButton = (text, cls, onClick) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = onClick; return b; };
const hours = (dow, start) => `${DAYS[dow - 1]}요일 ${startText(start)}`;

let members = [];
const week = () => $('week').value;

async function show() {
  const w = week();
  const [plan, { cells, subs }] = await Promise.all([meetingPlan(w), meetingRows(w)]);
  const nickOf = new Map(members.map((m) => [m.id, m.nickname]));
  const named = (rows) => rows.filter((r) => nickOf.has(r.member_id)).map((r) => ({ ...r, nick: nickOf.get(r.member_id) }));
  const input = { members: members.map((m) => m.nickname), submitted: named(subs).map((s) => s.nick), cells: named(cells) };
  const m = meetingOf(input); // 결정과 상관없이 후보는 늘 보여 준다

  $('decision').classList.toggle('empty', plan?.status !== 'set');
  $('decision').textContent = plan?.status === 'set' ? `확정: ${hours(plan.dow, plan.start_hour)}`
    : plan?.status === 'none' ? '이 주는 회의 없음' : '아직 정하지 않음 (공개 화면에는 후보가 보입니다)';
  const total = input.submitted.length;
  $('list').replaceChildren(...(m.candidates.length ? m.candidates.map((c) => {
    const li = document.createElement('li');
    li.innerHTML = `<b>${hours(c.dow, c.start)}</b>: 등록한 ${total}명 중 ${c.attend.length}명${c.missing.length ? ` (못 옴: ${c.missing.join(', ')})` : ''}`;
    li.append(authButton('이 시간으로 확정', 'plain', () => decide('set', c.dow, c.start, `${hours(c.dow, c.start)}로 확정했습니다.`)));
    return li;
  }) : [Object.assign(document.createElement('li'), { textContent: '후보 없음 (회의 시간을 낸 사람이 없거나 가능하다고 한 시간이 없습니다)' })]));
  $('unregistered').textContent = m.unregistered.length ? `미등록: ${m.unregistered.join(', ')}` : '모두 등록했습니다.';
  drawAll(input);
}

// 후보 3개 말고 9~24시 전체를 인원수로 보여 주고, 칸을 누르면 되는 사람·안 되는 사람과 확정 버튼이 나온다
function drawAll(input) {
  $('slot').hidden = true;
  const { heat } = weekStats({ nicks: input.members, cells: input.cells, subs: [] });
  renderGrid($('all'), {
    from: 9,
    cell: (dow, hour) => {
      const n = heat[`${dow}-${hour}`] ?? 0;
      return { text: n ? `${n}명` : '', cls: n === 0 ? 'gap' : n === 1 ? 'one' : 'two', label: `${n}명 가능` };
    },
    onPick: (dow, hour) => {
      const s = meetingOf({ ...input, plan: { status: 'set', dow, start_hour: hour } });
      const text = document.createElement('p');
      text.textContent = `${hours(dow, hour)}. 가능: ${s.attend.join(', ') || '없음'}. 안 됨: ${s.missing.join(', ') || '없음'}.`;
      $('slot').replaceChildren(text, authButton('이 시간으로 확정', 'primary', () => decide('set', dow, hour, `${hours(dow, hour)}로 확정했습니다.`)));
      $('slot').hidden = false;
    },
  });
}

async function decide(kind, dow, start, done) {
  try {
    await setMeeting(week(), kind, dow ?? null, start ?? null);
    await show();
    status(`${done} ${await publishAfterSave()}`);
  } catch (e) { status(errorText(e)); }
}

async function main() {
  if (!supabase) { $('intro').textContent = 'Supabase 설정 전입니다.'; return; }
  if (!(await session())) {
    $('intro').textContent = '관리자 계정으로 로그인하세요.';
    $('auth').replaceChildren(authButton('GitHub로 로그인', 'primary', () => signIn()));
    return;
  }
  $('auth-nav').replaceChildren(authButton('로그아웃', 'plain', async () => { await signOut(); location.reload(); }));
  const me = await whoami().catch(() => null);
  if (!me?.is_admin) { $('intro').textContent = '관리자만 볼 수 있습니다.'; return; }
  showAdminLinks(me);

  members = (await allMembers()).filter((m) => m.active);
  // 공개 중인 주부터 4주: 몇 주 회의를 건너뛸 때 미리 "회의 없음"으로 둘 수 있다
  const pw = publishedWeek(new Date());
  $('week').replaceChildren(...[0, 7, 14, 21].map((d, i) => new Option(`${fmtDay(addDays(pw, d))} 주${i === 0 ? ' (공개 중)' : i === 1 ? ' (입력 중)' : ''}`, addDays(pw, d))));
  $('dow').replaceChildren(...DAYS.map((d, i) => new Option(`${d}요일`, i + 1)));
  $('start').replaceChildren(...Array.from({ length: 30 }, (_, i) => new Option(startText(9 + i / 2), 9 + i / 2)));
  $('intro').textContent = '계산한 후보 중에서 고르거나 직접 시간을 넣어 확정하세요. 확정하기 전에는 공개 화면에 후보가 보입니다.';
  $('body').hidden = false;

  $('week').onchange = () => { status(''); show().catch((e) => status(errorText(e))); };
  $('manual').onsubmit = (e) => {
    e.preventDefault();
    const dow = Number($('dow').value), start = Number($('start').value);
    decide('set', dow, start, `${hours(dow, start)}로 확정했습니다.`);
  };
  $('none').onclick = () => decide('none', null, null, '이 주는 회의 없음으로 두었습니다.');
  $('reset').onclick = () => decide(null, null, null, '결정을 지웠습니다. 후보로 돌아갑니다.');
  await show();
}
main().catch((e) => status(errorText(e)));
