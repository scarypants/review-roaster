// 역할: 요일×시간 표 그리기(보기·입력·관리 화면이 같이 씀). 요일별 0시~23시가 한 번에 보인다
export const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

// cell(dow, hour) → { text, cls, label }. onPick(dow, hour, button, event)는 칸을 누를 때
// from: 이 시부터 그린다(회의 표는 9시부터)
export function renderGrid(host, { cell, onPick, from = 0 }) {
  const table = document.createElement('table');
  table.className = 'grid';
  const head = table.createTHead().insertRow();
  head.appendChild(document.createElement('th'));
  for (const d of DAYS) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = d; head.appendChild(th); }

  const body = table.createTBody();
  for (let hour = from; hour < 24; hour++) {
    const row = body.insertRow();
    const th = document.createElement('th'); th.scope = 'row';
    th.textContent = `${String(hour).padStart(2, '0')}시`;
    row.appendChild(th);
    for (let dow = 1; dow <= 7; dow++) {
      const { text = '', cls = '', label = '' } = cell(dow, hour);
      const b = document.createElement('button');
      b.type = 'button'; b.className = `slot ${cls}`; b.textContent = text;
      b.dataset.dow = dow; b.dataset.hour = hour;
      b.setAttribute('aria-label', `${DAYS[dow - 1]} ${hour}시 ${label}`.trim());
      if (onPick) b.addEventListener('click', (e) => onPick(dow, hour, b, e)); else b.tabIndex = -1;
      row.insertCell().appendChild(b);
    }
  }
  host.replaceChildren(table);
}

// 드래그로 칸 고르기: 처음 누른 칸이 꺼져 있었으면 지나가는 칸을 모두 켜고, 켜져 있었으면 모두 끈다
// isOn(button) → 지금 켜져 있나, set(button, on) → 상태 바꾸고 칸을 다시 칠한다
export function enableDrag(host, { isOn, set }) {
  let mode = null;
  const apply = (b) => { if (b && host.contains(b)) set(b, mode); };
  host.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.slot');
    if (!b) return;
    e.preventDefault();
    mode = !isOn(b);
    apply(b);
  });
  host.addEventListener('pointermove', (e) => {
    if (mode !== null) apply(document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot'));
  });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { mode = null; });
}
