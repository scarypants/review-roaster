// 역할: 관리자 통계 계산(순수 함수). 한 주의 입력으로 사람별 시간, 칸별 인원, 공백, 제출 현황을 만든다
const ko = (a, b) => a.localeCompare(b, 'ko');

// nicks: 활성 별명, cells: [{nick, dow, hour}](그 주 것), subs: [{nick, at}](그 주 제출)
export function weekStats({ nicks, cells, subs }) {
  const known = new Set(nicks);
  const hours = Object.fromEntries([...nicks].sort(ko).map((n) => [n, 0]));
  const heat = {};
  for (const c of cells) {
    if (!known.has(c.nick)) continue;
    hours[c.nick] += 1;
    const k = `${c.dow}-${c.hour}`;
    heat[k] = (heat[k] ?? 0) + 1;
  }
  let gapHours = 0;
  for (let dow = 1; dow <= 7; dow++) for (let hour = 9; hour < 24; hour++) if (!heat[`${dow}-${hour}`]) gapHours++;

  const submitted = subs.filter((s) => known.has(s.nick)).sort((a, b) => a.at.localeCompare(b.at));
  const done = new Set(submitted.map((s) => s.nick));
  const missing = [...nicks].filter((n) => !done.has(n)).sort(ko);
  return { hours, heat, gapHours, submitted, missing };
}
