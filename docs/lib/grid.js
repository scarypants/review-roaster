// 역할: 요일×시간 표 그리기(보기·입력·관리 화면이 같이 씀). 칸은 버튼이라 키보드로도 누를 수 있다
export const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const NIGHT_END = 9; // 00~08시는 접어 둔다

// cell(dow, hour) → { text, cls, label }. onPick(dow, hour, button)은 칸을 누를 때
export function renderGrid(host, { cell, onPick, showNight = false }) {
  const table = document.createElement('table');
  table.className = 'grid';
  const head = table.createTHead().insertRow();
  head.appendChild(document.createElement('th'));
  for (const d of DAYS) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = d; head.appendChild(th); }

  const body = table.createTBody();
  for (let hour = showNight ? 0 : NIGHT_END; hour < 24; hour++) {
    const row = body.insertRow();
    const th = document.createElement('th'); th.scope = 'row'; th.textContent = `${hour}시`; row.appendChild(th);
    for (let dow = 1; dow <= 7; dow++) {
      const { text = '', cls = '', label = '' } = cell(dow, hour);
      const td = row.insertCell();
      const b = document.createElement('button');
      b.type = 'button'; b.className = `slot ${cls}`; b.textContent = text;
      b.setAttribute('aria-label', `${DAYS[dow - 1]} ${hour}시 ${label}`.trim());
      if (onPick) b.addEventListener('click', () => onPick(dow, hour, b)); else b.tabIndex = -1;
      td.appendChild(b);
    }
  }
  host.replaceChildren(table);
}

// 밤 시간 펼치기 버튼: 누르면 redraw(showNight)를 다시 부른다
export function nightToggle(btn, redraw) {
  let night = false;
  btn.addEventListener('click', () => {
    night = !night;
    btn.textContent = night ? '0~8시 접기' : '0~8시 펼치기';
    btn.setAttribute('aria-expanded', String(night));
    redraw(night);
  });
}
