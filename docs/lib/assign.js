// 역할: 한 주 168칸의 리뷰 1순위·대기 배정(순수 함수, 무작위 없음)
export const MAX_LEAD = 3; // 이어 맡는 사람이 가장 적게 맡은 사람보다 이만큼 많아지면 교대

const ko = (a, b) => a.localeCompare(b, 'ko');

function leastLoaded(cands, load) {
  return [...cands].sort((a, b) => (load[a] - load[b]) || ko(a, b))[0] ?? null;
}

export function assignWeek(available) {
  const load = {};
  for (const nicks of Object.values(available)) for (const n of nicks) load[n] = 0;

  const slots = [];
  let prev = null;
  for (let dow = 1; dow <= 7; dow++) {
    for (let hour = 0; hour < 24; hour++) {
      const cands = [...new Set(available[`${dow}-${hour}`] ?? [])].sort(ko);
      if (!cands.length) {
        slots.push({ dow, hour, available: [], primary: null, backup: null });
        prev = null;
        continue;
      }
      const others = cands.filter((c) => c !== prev);
      const keep = cands.includes(prev) &&
        (!others.length || load[prev] - Math.min(...others.map((o) => load[o])) < MAX_LEAD);
      const primary = keep ? prev : leastLoaded(cands, load);
      const backup = leastLoaded(cands.filter((c) => c !== primary), load);
      load[primary] += 1;
      prev = primary;
      slots.push({ dow, hour, available: cands, primary, backup });
    }
  }
  return { slots, load };
}
