// 역할: 공개 화면. schedule.json을 읽어 이번 주 회의, 지금 빌지, 주간 표, 맡은 시간을 그린다
import { slotOf, publishedWeek, closeLabel } from './lib/time.js';
import { forNow } from './lib/schedule.js';
import { startText } from './lib/meeting.js';
import { renderGrid, DAYS } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const dayName = (s) => `${DAYS[s.dow - 1]} ${s.hour}시`;
const people = (s) => s.available.length ? s.available.join(', ') : '없음';

function nextAvailable(slots, from) {
  return slots.slice(from + 1).find((s) => s.primary);
}

function drawNow(data, now) {
  const { dow, hour } = slotOf(now);
  const idx = data.slots.findIndex((s) => s.dow === dow && s.hour === hour);
  const s = data.slots[idx];
  const next = nextAvailable(data.slots, idx);
  const who = $('now-who');
  who.textContent = s?.primary ?? '지금은 공백';
  who.classList.toggle('empty', !s?.primary);
  const meta = [
    `<span>${DAYS[dow - 1]} ${hour}시</span>`,
    s?.primary ? `<span>대기 <b>${s.backup ?? '없음'}</b></span>` : '',
    s?.primary ? `<span>가능 ${people(s)}</span>` : '',
    next ? `<span>다음 가능 ${dayName(next)} <b>${next.primary}</b></span>` : '<span>이번 주 남은 시간에 가능한 사람 없음</span>',
  ];
  $('now-meta').innerHTML = meta.filter(Boolean).join('');
  if (data.week_start !== publishedWeek(now)) {
    $('now-meta').insertAdjacentHTML('beforeend', '<span class="muted">새 주 표 갱신 대기 중(15분 간격)</span>');
  }
}

function drawWeek(data, now) {
  const cur = slotOf(now);
  const at = (dow, hour) => data.slots.find((s) => s.dow === dow && s.hour === hour);
  renderGrid($('week-grid'), {
    cell: (dow, hour) => {
      const s = at(dow, hour);
      const n = s.available.length;
      const cls = (n === 0 ? 'gap' : n === 1 ? 'one' : 'two') + (dow === cur.dow && hour === cur.hour ? ' now' : '');
      const label = s.primary ? `1순위 ${s.primary}, 대기 ${s.backup ?? '없음'}` : '공백';
      return { text: s.primary ?? '', cls, label };
    },
    onPick: (dow, hour) => {
      const s = at(dow, hour);
      $('slot-detail').textContent = s.primary
        ? `${dayName(s)}: 1순위 ${s.primary}, 대기 ${s.backup ?? '없음'}, 가능 ${people(s)}`
        : `${dayName(s)}: 공백(가능한 사람 없음)`;
    },
  });
}

// 회의: 관리자가 정했으면 그 시간, 아니면 후보(확정 전), 회의 없음이면 그렇게만
const hours = (c) => `${DAYS[c.dow - 1]}요일 ${startText(c.start)} 시작`;
const who = (c, total) => `등록한 ${total}명 중 ${c.attend.length}명${c.missing.length ? ` (못 옴: ${c.missing.join(', ')})` : ''}`;
function drawMeeting(m) {
  if (!m) return; // 회의 기능 전에 만든 schedule.json
  $('meeting').hidden = false;
  const when = $('meeting-when'), list = $('meeting-list');
  const unregistered = m.unregistered?.length ? `미등록: ${m.unregistered.join(', ')}` : '';
  when.classList.toggle('empty', m.status !== 'set');
  if (m.status === 'none') {
    when.textContent = '이번 주 회의 없음';
    $('meeting-meta').textContent = '';
  } else if (m.status === 'set') {
    when.textContent = hours(m);
    // 미등록은 다음 줄에(#meeting-meta는 white-space: pre-line)
    $('meeting-meta').textContent = [[`참석 가능 ${m.attend.join(', ') || '없음'}`, m.missing.length ? `못 옴 ${m.missing.join(', ')}` : ''].filter(Boolean).join('. '), unregistered].filter(Boolean).join('\n');
  } else {
    when.textContent = m.candidates.length ? '회의 후보 (확정 전)' : '회의 후보 없음';
    const total = m.candidates[0] ? m.candidates[0].attend.length + m.candidates[0].missing.length : 0;
    list.innerHTML = m.candidates.map((c) => `<li><b>${hours(c)}</b>: ${who(c, total)}</li>`).join('');
    list.hidden = !m.candidates.length;
    $('meeting-meta').textContent = [m.candidates.length ? '관리자가 확정하면 이 자리에 회의 시간이 표시됩니다.' : '회의 시간을 등록한 사람이 없거나 가능하다고 한 시간이 없습니다.', unregistered].filter(Boolean).join('\n');
  }
}

function drawLoad(data) {
  const rows = Object.entries(data.load).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  const max = Math.max(1, ...rows.map(([, h]) => h));
  $('load').innerHTML = rows.length
    ? rows.map(([n, h]) => `<li><span>${n}</span><span class="bar" style="width:${(h / max) * 100}%"></span><span>${h}시간</span></li>`).join('')
    : '<li class="empty">아직 등록한 사람이 없습니다. <a href="input.html">내 시간 입력</a>에서 등록하세요.</li>';
  $('submitted').textContent = `다음 주 등록 마감: ${closeLabel(data.input_week)}. 등록한 사람: ${data.submitted.length ? data.submitted.join(', ') : '아직 없음'}`;
}

async function main() {
  const now = new Date();
  let data;
  try {
    const res = await fetch('schedule.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    data = forNow(await res.json(), new Date()); // 새 주가 시작한 순간부터 미리 계산해 둔 다음 주 표로
  } catch {
    $('now-who').textContent = '표를 불러오지 못했습니다';
    $('now-who').classList.add('empty');
    $('now-meta').textContent = '잠시 후 새로고침하세요.';
    return;
  }
  const gaps = data.slots.filter((s) => s.hour >= 9 && !s.available.length).length;
  $('week-summary').textContent = `${data.week_start} 주. 9~24시 중 공백 ${gaps}시간. 칸을 누르면 가능한 사람이 표시됩니다.`;
  drawMeeting(data.meeting);
  drawNow(data, now);
  drawWeek(data, now);
  drawLoad(data);
}
main();

// 관리자로 로그인해 있으면 관리 링크를 보인다. 로그인 도구를 못 불러와도 공개 표는 그대로 보인다
import('./lib/db.js').then(async ({ supabase, session, whoami, showAdminLinks }) => {
  if (supabase && (await session())) showAdminLinks(await whoami().catch(() => null));
}).catch(() => {});
