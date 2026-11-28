// 역할: 요일×시간 표 그리기(보기·입력·관리 화면이 같이 씀). 9시부터 다음날 8시까지 한 번에 보인다
export const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
// 위에서 아래로 9시 … 23시, 0시 … 8시. 0~8시 줄은 그 열 요일 밤에 이어지는 "다음날 새벽"이다
const ROWS = [...Array.from({ length: 15 }, (_, i) => i + 9), ...Array.from({ length: 9 }, (_, i) => i)];
// 화면의 (열 요일, 줄 시) → 실제 (요일, 시). 일요일 밤 뒤 새벽은 같은 주 월요일 새벽으로 돌아간다(매주 반복하는 표라서)
export const actualDow = (col, hour) => (hour >= 9 ? col : (col % 7) + 1);

// cell(dow, hour) → { text, cls, label } (실제 요일·시). onPick(dow, hour, button, event)는 칸을 누를 때
export function renderGrid(host, { cell, onPick }) {
  const table = document.createElement('table');
  table.className = 'grid';
  const head = table.createTHead().insertRow();
  head.appendChild(document.createElement('th'));
  for (const d of DAYS) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = d; head.appendChild(th); }

  const body = table.createTBody();
  for (const hour of ROWS) {
    const row = body.insertRow();
    if (hour === 0) row.className = 'next-day';
    const th = document.createElement('th'); th.scope = 'row';
    th.textContent = hour === 0 ? '다음날 0시' : `${hour}시`;
    row.appendChild(th);
    for (let col = 1; col <= 7; col++) {
      const dow = actualDow(col, hour);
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
