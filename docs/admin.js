// 역할: 관리자 화면. 공개 주의 칸별 1순위·대기를 직접 고치거나 고친 것을 지운다
import { showAdminLinks, supabase, session, signIn, signOut, whoami, activeNicknames, overridesOf, setOverride, publishAfterSave, errorText } from './lib/db.js';
import { publishedWeek } from './lib/time.js';
import { forNow } from './lib/schedule.js';
import { renderGrid, DAYS } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const week = publishedWeek(new Date());
let schedule, fixes = [], picked = null;

const key = (dow, hour) => `${dow}-${hour}`;
const fixOf = (dow, hour) => fixes.find((f) => f.dow === dow && f.hour === hour);
const options = (sel, nicks, value) => {
  sel.replaceChildren(...['', ...nicks].map((n) => new Option(n || '(없음)', n)));
  sel.value = value ?? '';
};

function draw() {
  const slotAt = Object.fromEntries((schedule?.slots ?? []).map((s) => [key(s.dow, s.hour), s]));
  renderGrid($('grid'), {
    cell: (dow, hour) => {
      const f = fixOf(dow, hour), s = slotAt[key(dow, hour)];
      const primary = f ? f.primary_nick : s?.primary;
      return { text: primary ?? '', cls: (primary ? 'two' : 'gap') + (f ? ' fixed' : ''), label: primary ? `1순위 ${primary}` : '공백' };
    },
    onPick: (dow, hour) => {
      picked = { dow, hour };
      const f = fixOf(dow, hour), s = slotAt[key(dow, hour)];
      $('pick-title').textContent = `${DAYS[dow - 1]} ${hour}시 (가능: ${s?.available.join(', ') || '없음'})`;
      options($('primary'), nicks, f ? f.primary_nick : s?.primary);
      options($('backup'), nicks, f ? f.backup_nick : s?.backup);
      $('pick').hidden = false;
      $('primary').focus();
    },
  });
  $('list').innerHTML = fixes.length
    ? fixes.map((f) => `<li>${DAYS[f.dow - 1]} ${f.hour}시: 1순위 ${f.primary_nick ?? '없음'}, 대기 ${f.backup_nick ?? '없음'}</li>`).join('')
    : '<li>없음</li>';
}

let nicks = [];
async function reload() { fixes = await overridesOf(week); draw(); }

async function save(primary, backup, done) {
  try {
    await setOverride(week, picked.dow, picked.hour, primary || null, backup || null);
    await reload();
    status(`${done} ${await publishAfterSave()}`);
  } catch (e) { status(errorText(e)); }
}

async function main() {
  if (!supabase) { $('intro').textContent = 'Supabase 설정 전입니다.'; return; }
  const s = await session();
  const b = document.createElement('button'); b.type = 'button';
  if (!s) {
    $('intro').textContent = '관리자 계정으로 로그인하세요.';
    b.className = 'primary'; b.textContent = 'GitHub로 로그인'; b.onclick = () => signIn();
    $('auth').replaceChildren(b); return;
  }
  b.className = 'plain'; b.textContent = '로그아웃'; b.onclick = async () => { await signOut(); location.reload(); };
  $('auth-nav').replaceChildren(b);

  const me = await whoami().catch(() => null);
  if (!me?.is_admin) { $('intro').textContent = '관리자만 볼 수 있습니다.'; return; }
  showAdminLinks(me);
  $('intro').textContent = `${week} 주(현재 공개 중인 표) 수정`;

  schedule = await fetch('schedule.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => forNow(d, new Date())).catch(() => null);
  if (schedule?.week_start !== week) status('공개 표가 아직 이번 주로 갱신되지 않았습니다. 가능한 사람 목록이 비어 보일 수 있습니다.');
  nicks = await activeNicknames();
  $('editor').hidden = false; $('fixed').hidden = false;
  await reload();

  $('pick').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('primary').value && $('backup').value) { status('대기를 두려면 1순위도 선택하세요.'); return; }
    if ($('primary').value && $('primary').value === $('backup').value) { status('1순위와 대기는 다른 사람이어야 합니다.'); return; }
    save($('primary').value, $('backup').value, '저장했습니다.');
  });
  $('clear').addEventListener('click', () => save(null, null, '수정을 지웠습니다. 계산값으로 돌아갑니다.'));
}
main().catch((e) => status(errorText(e)));
