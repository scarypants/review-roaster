// 역할: 입력 화면. GitHub로 로그인한 팀원이 다음 주 리뷰 가능 칸을 눌러 저장한다
import { supabase, session, signIn, signOut, whoami, myCells, saveAvailability, errorText } from './lib/db.js';
import { inputWeek, isOpen, addDays } from './lib/time.js';
import { renderGrid, nightToggle } from './lib/grid.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const button = (text, cls, onClick) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
  b.addEventListener('click', onClick); return b;
};

const week = inputWeek(new Date());
const cells = new Set();
let night = false;

function draw() {
  renderGrid($('grid'), {
    showNight: night,
    cell: (dow, hour) => {
      const on = cells.has(dow * 100 + hour);
      return { text: on ? '가능' : '', cls: on ? 'on' : '', label: on ? '가능' : '불가' };
    },
    onPick: (dow, hour) => {
      const code = dow * 100 + hour;
      cells.has(code) ? cells.delete(code) : cells.add(code);
      draw();
      document.querySelector(`[aria-label^="${'월화수목금토일'[dow - 1]} ${hour}시"]`)?.focus();
      status('');
    },
  });
}

async function main() {
  if (!supabase) { $('intro').textContent = '아직 Supabase 설정 전이에요. 호영이 설정하면 열려요.'; return; }
  const s = await session();
  if (!s) {
    $('intro').textContent = 'GitHub 계정으로 로그인하면 다음 주 리뷰 가능 시간을 입력할 수 있어요.';
    $('auth').replaceChildren(button('GitHub로 로그인', 'primary', () => signIn()));
    return;
  }
  $('auth').replaceChildren(button('로그아웃', 'plain', async () => { await signOut(); location.reload(); }));

  const me = await whoami().catch(() => null);
  if (!me) { $('intro').textContent = '명단에 없는 계정이에요. GitHub 아이디를 호영에게 알려 주세요.'; return; }

  $('intro').textContent = `${me.nickname}님, ${week}(월) ~ ${addDays(week, 6)}(일) 주의 리뷰 가능 시간이에요. 마감은 ${week} 월요일 17시예요.`;
  if (!isOpen(week, new Date())) { status('지금은 입력 기간이 아니에요.'); return; }

  for (const c of await myCells(week)) cells.add(c);
  $('editor').hidden = false;
  draw();
  nightToggle($('night'), (n) => { night = n; draw(); });

  $('copy-last').addEventListener('click', async () => {
    const last = await myCells(addDays(week, -7));
    cells.clear(); for (const c of last) cells.add(c);
    draw();
    status(last.length ? `지난주 값 ${last.length}칸을 불러왔어요. 저장을 눌러야 반영돼요.` : '지난주에 입력한 칸이 없어요.');
  });

  $('save').addEventListener('click', async () => {
    try {
      await saveAvailability(week, [...cells].sort((a, b) => a - b));
      status(`저장했어요(${cells.size}칸). 다음 주 표는 월요일 17시 마감 뒤 15분 안에 공개돼요.`);
    } catch (e) { status(errorText(e)); }
  });
}
main().catch((e) => status(errorText(e)));
