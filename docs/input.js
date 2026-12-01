// 역할: 입력 화면. GitHub로 로그인한 팀원이 다음 주 리뷰 가능·회의 가능 칸을 탭을 바꿔 누르거나 드래그해서 저장한다
import { showAdminLinks, supabase, session, signIn, signOut, whoami, myCells, saveAvailability, myMeetingCells, saveMeeting, meetingPlan, errorText } from './lib/db.js';
import { inputWeek, isOpen, addDays, fmtDay, msUntilClose, closeLabel } from './lib/time.js';
import { renderGrid, enableDrag, DAYS } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const button = (text, cls, onClick) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
  b.addEventListener('click', onClick); return b;
};

const week = inputWeek(new Date());
const MODES = {
  review: {
    load: myCells, save: saveAvailability, name: '리뷰',
    help: '리뷰할 수 있는 시간을 클릭하거나 드래그해서 선택한 뒤 저장하세요. 선택한 칸을 다시 누르거나 드래그하면 해제됩니다. 아무것도 선택하지 않고 저장하면 그 주는 불가로 기록됩니다. 이번 주에 저장하지 않으면 지난주 시간을 그대로 씁니다.',
  },
  meeting: {
    load: myMeetingCells, save: saveMeeting, name: '회의',
    help: '회의(2시간)에 들어올 수 있는 시간을 선택하고 저장하세요. 9~24시 안에서 같은 날 2시간이 이어지는 곳만 후보가 됩니다. 저장하지 않으면 미등록으로 보고 계산에서 빠집니다(지난주 시간을 쓰지 않음).',
  },
};
let mode = 'review';
let dirty = false;
const cells = new Set();
const codeOf = (b) => Number(b.dataset.dow) * 100 + Number(b.dataset.hour);
const changed = () => { dirty = true; status(''); };

function paint(b) {
  const on = cells.has(codeOf(b));
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
}
const paintAll = () => document.querySelectorAll('#grid .slot').forEach(paint);

function draw() {
  renderGrid($('grid'), {
    cell: () => ({ label: '' }),
    // 마우스·손가락은 아래 드래그가 처리하고, 키보드(Space·Enter, detail 0)만 여기서 바꾼다
    onPick: (dow, hour, b, e) => {
      if (e.detail !== 0) return;
      const c = dow * 100 + hour;
      cells.has(c) ? cells.delete(c) : cells.add(c);
      paint(b); changed();
    },
  });
  paintAll();
}

// 마감 시각과 남은 시간. 1분마다 다시 쓴다
function showDeadline() {
  const ms = msUntilClose(week, new Date());
  const day = 86400000, hour = 3600000;
  const left = ms <= 0 ? '마감됨'
    : ms >= day ? `${Math.floor(ms / day)}일 ${Math.floor((ms % day) / hour)}시간 남음`
    : `${Math.floor(ms / hour)}시간 ${Math.ceil((ms % hour) / 60000)}분 남음`;
  const el = $('deadline');
  el.innerHTML = `<span>마감</span><strong>${closeLabel(week)}</strong><span class="left">${left}</span>`;
  el.classList.toggle('closed', ms <= 0);
  el.hidden = false;
}

// 탭을 바꾸면 그 종류의 저장된 칸을 다시 읽는다(저장 안 한 선택은 버린다고 먼저 묻는다)
async function switchTo(next, plan) {
  if (next === mode && $('grid').childElementCount) return;
  if (dirty && !confirm('저장하지 않은 선택이 있습니다. 버리고 바꿀까요?')) return;
  mode = next; dirty = false;
  $('tab-review').setAttribute('aria-pressed', String(mode === 'review'));
  $('tab-meeting').setAttribute('aria-pressed', String(mode === 'meeting'));
  $('help').textContent = MODES[mode].help;
  $('from-review').hidden = mode !== 'meeting';
  // 지금 무엇을 고르는지 표 위 띠, 칸 색, 버튼 글자로 한 번 더 알린다
  const name = MODES[mode].name;
  $('mode-banner').textContent = `지금 고르는 것: ${name} 가능 시간`;
  $('mode-banner').dataset.mode = mode;
  $('grid').dataset.mode = mode;
  $('save').textContent = `${name} 시간 저장`;
  $('copy-last').textContent = `지난주 ${name} 시간 불러오기`;
  const note = $('meeting-note');
  note.hidden = mode !== 'meeting' || !plan;
  if (plan?.status === 'none') note.textContent = '이번 주는 회의가 없습니다. 입력하지 않아도 됩니다.';
  if (plan?.status === 'set') note.textContent = `이번 주 회의는 ${DAYS[plan.dow - 1]}요일 ${plan.start_hour}~${plan.start_hour + 2}시로 이미 정해졌습니다.`;
  cells.clear();
  for (const c of await MODES[mode].load(week)) cells.add(c);
  draw();
  status('');
}

async function main() {
  if (!supabase) { $('intro').textContent = 'Supabase 설정 전입니다.'; return; }
  const s = await session();
  if (!s) {
    $('intro').textContent = 'GitHub 계정으로 로그인하면 다음 주 리뷰·회의 가능 시간을 등록할 수 있습니다.';
    $('auth').replaceChildren(button('GitHub로 로그인', 'primary', () => signIn()));
    return;
  }
  $('auth-nav').replaceChildren(button('로그아웃', 'plain', async () => { await signOut(); location.reload(); }));

  const me = await whoami().catch(() => null);
  if (!me) { $('intro').textContent = '명단에 없는 계정입니다. 관리자에게 GitHub 아이디를 알려 주세요.'; return; }
  showAdminLinks(me);

  $('intro').textContent = `${me.nickname}님, ${fmtDay(week)}부터 ${fmtDay(addDays(week, 6))}까지의 리뷰·회의 가능 시간을 등록하세요.`;
  showDeadline();
  setInterval(showDeadline, 60 * 1000);
  if (!isOpen(week, new Date())) { status('입력 기간이 아닙니다.'); return; }

  const plan = await meetingPlan(week).catch(() => null);
  $('editor').hidden = false;
  await switchTo('review', plan);
  enableDrag($('grid'), {
    isOn: (b) => cells.has(codeOf(b)),
    set: (b, on) => { on ? cells.add(codeOf(b)) : cells.delete(codeOf(b)); paint(b); changed(); },
  });
  $('tab-review').addEventListener('click', () => switchTo('review', plan).catch((e) => status(errorText(e))));
  $('tab-meeting').addEventListener('click', () => switchTo('meeting', plan).catch((e) => status(errorText(e))));

  const fill = (list, done, empty) => {
    cells.clear(); for (const c of list) cells.add(c);
    paintAll(); dirty = true;
    status(list.length ? `${done} ${list.length}칸을 불러왔습니다. 저장해야 반영됩니다.` : empty);
  };
  $('copy-last').addEventListener('click', async () => {
    fill(await MODES[mode].load(addDays(week, -7)), '지난주', `지난주에 등록한 ${MODES[mode].name} 칸이 없습니다.`);
  });
  $('from-review').addEventListener('click', async () => {
    fill(await myCells(week), '이번 리뷰 시간', '이번 주 리뷰 시간을 아직 저장하지 않았습니다.');
  });
  $('clear-all').addEventListener('click', () => { cells.clear(); paintAll(); dirty = true; status('모두 지웠습니다. 저장해야 반영됩니다.'); });

  $('save').addEventListener('click', async () => {
    try {
      await MODES[mode].save(week, [...cells].sort((a, b) => a - b));
      dirty = false;
      status(`${MODES[mode].name} 시간을 저장했습니다(${cells.size}칸). ${closeLabel(week)} 마감 후 15분 안에 공개 표에 반영됩니다.`);
    } catch (e) { status(errorText(e)); }
  });
}
main().catch((e) => status(errorText(e)));
