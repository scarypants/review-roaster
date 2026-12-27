// 역할: 관리자 통계 화면. 최근 8주 입력을 읽어 제출 현황, 사람별 시간, 시간대별 인원, 주별 추이를 보여 준다
import { showAdminLinks, publishNow, supabase, session, signIn, signOut, whoami, allMembers, availabilitySince, submissionsSince, meetingRows, errorText } from './lib/db.js';
import { inputWeek, addDays, fmtDay, closeLabel } from './lib/time.js';
import { weekStats } from './lib/stats.js';
import { renderGrid, DAYS } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const kst = (iso) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const authButton = (text, cls, onClick) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = onClick; return b; };

function drawSubmitted(week, s) {
  $('sub-week').textContent = `${fmtDay(week)} 주 (마감 ${closeLabel(week)})`;
  $('submitted').replaceChildren(...(s.submitted.length
    ? s.submitted.map((x) => el('li', `${x.nick}: ${kst(x.at)} 제출`))
    : [el('li', '아직 제출한 사람이 없습니다.')]));
  $('missing').textContent = s.missing.length ? `미제출: ${s.missing.join(', ')}` : '모두 제출했습니다.';
}

function drawWeek(week, s) {
  const total = Object.values(s.hours).reduce((a, b) => a + b, 0);
  $('week-summary').textContent = `${fmtDay(week)} 주. 가능 시간 합계 ${total}시간, 9~24시 공백 ${s.gapHours}시간, 제출 ${s.submitted.length}명.`;
  drawBars('hours', s.hours);
  drawHeat('heat', s.heat);
}

function drawBars(id, hours) {
  const rows = Object.entries(hours).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  const max = Math.max(1, ...rows.map(([, h]) => h));
  $(id).replaceChildren(...rows.map(([n, h]) => {
    const li = el('li');
    const bar = el('span', '', 'bar'); bar.style.width = `${(h / max) * 100}%`;
    li.append(el('span', n), bar, el('span', `${h}시간`));
    return li;
  }));
}

function drawHeat(id, heat, opts = {}) {
  renderGrid($(id), {
    ...opts,
    cell: (dow, hour) => {
      const n = heat[`${dow}-${hour}`] ?? 0;
      return { text: n ? `${n}명` : '', cls: n === 0 ? 'gap' : n === 1 ? 'one' : 'two', label: `${n}명 가능` };
    },
  });
}

// 고른 주의 회의 가능 시간. 리뷰와 같은 계산(weekStats)을 쓰고, 안 낸 사람은 미등록이다
async function drawMeetingStats(week, members) {
  const { cells, subs } = await meetingRows(week);
  if ($('week').value !== week) return; // 그사이 다른 주를 골랐다
  const nickOf = new Map(members.map((m) => [m.id, m.nickname]));
  const named = cells.filter((c) => nickOf.has(c.member_id)).map((c) => ({ nick: nickOf.get(c.member_id), dow: c.dow, hour: c.hour }));
  const st = weekStats({ nicks: [...nickOf.values()], cells: named,
    subs: subs.filter((x) => nickOf.has(x.member_id)).map((x) => ({ nick: nickOf.get(x.member_id), at: x.submitted_at })) });
  $('meet-summary').textContent = `${fmtDay(week)} 주. 제출 ${st.submitted.length}명.${st.missing.length ? ` 미등록: ${st.missing.join(', ')}` : ''}`;
  drawBars('meet-hours', st.hours);
  $('meet-detail').textContent = '';
  drawHeat('meet-heat', st.heat, {
    from: 9,
    onPick: (dow, hour) => {
      const who = named.filter((c) => c.dow === dow && c.hour === hour).map((c) => c.nick);
      $('meet-detail').textContent = `${DAYS[dow - 1]}요일 ${hour}시: ${who.join(', ') || '없음'}`;
    },
  });
}

function drawTrend(weeks, statsOf, nicks) {
  const table = el('table', undefined, 'trend');
  const head = table.createTHead().insertRow();
  head.appendChild(el('th', ''));
  for (const w of weeks) head.appendChild(el('th', fmtDay(w).replace(/\(.\)/, '')));
  const body = table.createTBody();
  for (const n of nicks) {
    const row = body.insertRow();
    row.appendChild(el('th', n));
    for (const w of weeks) {
      const s = statsOf(w);
      row.insertCell().textContent = s.missing.includes(n) ? '-' : `${s.hours[n]}`;
    }
  }
  const gap = body.insertRow();
  gap.appendChild(el('th', '공백(9~24시)'));
  for (const w of weeks) gap.insertCell().textContent = `${statsOf(w).gapHours}`;
  $('trend').replaceChildren(table);
}

// 지금 계산하기: 요청이 가면 1~3분 안에(사이트 캐시로 최대 10분) 공개 표에 반영된다. 연속으로 누르지 못하게 잠시 막는다
function setupPublish() {
  const btn = $('publish-now'), msg = $('publish-status');
  btn.onclick = async () => {
    btn.disabled = true; msg.textContent = '계산을 요청하는 중…';
    try {
      await publishNow();
      msg.textContent = '계산을 시작했습니다. 보통 1~3분 안에 공개 표에 반영됩니다(안 바뀌어 보이면 새로고침).';
    } catch (e) {
      msg.textContent = `계산을 시작하지 못했습니다: ${e?.message ?? e}`;
    }
    setTimeout(() => { btn.disabled = false; }, 30 * 1000);
  };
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

  const iw = inputWeek(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(iw, -7 * (7 - i))); // 오래된 주 → 입력 중인 주
  const [members, rows, subs] = await Promise.all([allMembers(), availabilitySince(weeks[0]), submissionsSince(weeks[0])]);
  const active = members.filter((m) => m.active);
  const nickOf = new Map(active.map((m) => [m.id, m.nickname]));
  const nicks = active.map((m) => m.nickname).sort((a, b) => a.localeCompare(b, 'ko'));

  const cache = new Map();
  const statsOf = (w) => {
    if (!cache.has(w)) {
      cache.set(w, weekStats({
        nicks,
        cells: rows.filter((r) => r.week === w && nickOf.has(r.member_id)).map((r) => ({ nick: nickOf.get(r.member_id), dow: r.dow, hour: r.hour })),
        subs: subs.filter((s) => s.week === w && nickOf.has(s.member_id)).map((s) => ({ nick: nickOf.get(s.member_id), at: s.submitted_at })),
      }));
    }
    return cache.get(w);
  };

  $('intro').textContent = `최근 8주(${fmtDay(weeks[0])} ~ ${fmtDay(iw)} 주) 입력 기준입니다. 미제출자는 공개 표에서 지난주 값을 쓰지만, 이 통계는 실제로 등록한 값만 셉니다.`;
  $('body').hidden = false;
  setupPublish();
  drawSubmitted(iw, statsOf(iw));
  const select = $('week');
  select.replaceChildren(...[...weeks].reverse().map((w) => new Option(`${fmtDay(w)} 주${w === iw ? ' (입력 중)' : ''}`, w)));
  const showWeek = () => {
    drawWeek(select.value, statsOf(select.value));
    drawMeetingStats(select.value, active).catch((e) => status(errorText(e)));
  };
  select.onchange = showWeek;
  select.value = iw;
  showWeek();
  drawTrend(weeks, statsOf, nicks);
}
main().catch((e) => status(errorText(e)));
