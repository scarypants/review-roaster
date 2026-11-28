// 역할: 공개 화면. schedule.json을 읽어 지금 빌지, 주간 표, 맡은 시간을 그린다
import { slotOf, publishedWeek } from './lib/time.js';
import { renderGrid, nightToggle, DAYS } from './lib/grid.js';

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
    next ? `<span>다음 가능 ${dayName(next)} <b>${next.primary}</b></span>` : '<span>이번 주 남은 시간에 가능한 사람이 없어요</span>',
  ];
  $('now-meta').innerHTML = meta.filter(Boolean).join('');
  if (data.week_start !== publishedWeek(now)) {
    $('now-meta').insertAdjacentHTML('beforeend', '<span class="muted">새 주 표를 만드는 중이에요. 15분 안에 바뀌어요.</span>');
  }
}

function drawWeek(data, now, showNight) {
  const cur = slotOf(now);
  const at = (dow, hour) => data.slots.find((s) => s.dow === dow && s.hour === hour);
  renderGrid($('week-grid'), {
    showNight,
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
        : `${dayName(s)}: 공백. 가능한 사람이 없어요.`;
    },
  });
}

function drawLoad(data) {
  const rows = Object.entries(data.load).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  const max = Math.max(1, ...rows.map(([, h]) => h));
  $('load').innerHTML = rows.length
    ? rows.map(([n, h]) => `<li><span>${n}</span><span class="bar" style="width:${(h / max) * 100}%"></span><span>${h}시간</span></li>`).join('')
    : '<li>아직 입력한 사람이 없어요. <a href="input.html">내 시간 입력</a>에서 가능한 시간을 눌러 주세요.</li>';
  $('submitted').textContent = `다음 주(${data.input_week}) 입력한 사람: ${data.submitted.length ? data.submitted.join(', ') : '아직 없음'}`;
}

async function main() {
  const now = new Date();
  let data;
  try {
    const res = await fetch('schedule.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    $('now-who').textContent = '표를 불러오지 못했어요';
    $('now-who').classList.add('empty');
    $('now-meta').textContent = '잠시 뒤 새로고침해 주세요.';
    return;
  }
  const gaps = data.slots.filter((s) => s.hour >= 9 && !s.available.length).length;
  $('week-summary').textContent = `${data.week_start} 주. 9~24시 중 공백 ${gaps}시간. 칸을 누르면 가능한 사람이 보여요.`;
  drawNow(data, now);
  drawWeek(data, now, false);
  nightToggle($('night'), (night) => drawWeek(data, now, night));
  drawLoad(data);
}
main();
