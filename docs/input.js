// 역할: 입력 화면. GitHub로 로그인한 팀원이 다음 주 리뷰 가능 칸을 누르거나 드래그해서 저장한다
import { supabase, session, signIn, signOut, whoami, myCells, saveAvailability, errorText } from './lib/db.js';
import { inputWeek, isOpen, addDays, fmtDay, msUntilClose, closeLabel } from './lib/time.js';
import { renderGrid, enableDrag } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const button = (text, cls, onClick) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
  b.addEventListener('click', onClick); return b;
};

const week = inputWeek(new Date());
const cells = new Set();
const codeOf = (b) => Number(b.dataset.dow) * 100 + Number(b.dataset.hour);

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
      paint(b); status('');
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

async function main() {
  if (!supabase) { $('intro').textContent = 'Supabase 설정 전입니다.'; return; }
  const s = await session();
  if (!s) {
    $('intro').textContent = 'GitHub 계정으로 로그인하면 다음 주 리뷰 가능 시간을 등록할 수 있습니다.';
    $('auth').replaceChildren(button('GitHub로 로그인', 'primary', () => signIn()));
    return;
  }
  $('auth-nav').replaceChildren(button('로그아웃', 'plain', async () => { await signOut(); location.reload(); }));

  const me = await whoami().catch(() => null);
  if (!me) { $('intro').textContent = '명단에 없는 계정입니다. 관리자에게 GitHub 아이디를 알려 주세요.'; return; }

  $('intro').textContent = `${me.nickname}님, ${fmtDay(week)}부터 ${fmtDay(addDays(week, 6))}까지의 리뷰 가능 시간을 등록하세요.`;
  showDeadline();
  setInterval(showDeadline, 60 * 1000);
  if (!isOpen(week, new Date())) { status('입력 기간이 아닙니다.'); return; }

  for (const c of await myCells(week)) cells.add(c);
  $('editor').hidden = false;
  draw();
  enableDrag($('grid'), {
    isOn: (b) => cells.has(codeOf(b)),
    set: (b, on) => { on ? cells.add(codeOf(b)) : cells.delete(codeOf(b)); paint(b); status(''); },
  });

  $('copy-last').addEventListener('click', async () => {
    const last = await myCells(addDays(week, -7));
    cells.clear(); for (const c of last) cells.add(c);
    paintAll();
    status(last.length ? `지난주 ${last.length}칸을 불러왔습니다. 저장해야 반영됩니다.` : '지난주에 등록한 칸이 없습니다.');
  });
  $('clear-all').addEventListener('click', () => { cells.clear(); paintAll(); status('모두 지웠습니다. 저장해야 반영됩니다.'); });

  $('save').addEventListener('click', async () => {
    try {
      await saveAvailability(week, [...cells].sort((a, b) => a - b));
      status(`저장했습니다(${cells.size}칸). ${closeLabel(week)} 마감 후 15분 안에 공개 표에 반영됩니다.`);
    } catch (e) { status(errorText(e)); }
  });
}
main().catch((e) => status(errorText(e)));
