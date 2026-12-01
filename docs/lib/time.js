// 역할: 한국 시간(KST) 기준 주·입력 기간·시간 칸 계산. 브라우저·Actions 스크립트·테스트가 같이 쓴다
// shortcut: 한국은 서머타임이 없어 +9 고정, 다른 시간대가 필요하면 Intl로 바꾼다
const KST_MS = 9 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

const kst = (now) => new Date(now.getTime() + KST_MS);
const ymd = (d) => d.toISOString().slice(0, 10);

export function addDays(day, n) {
  return ymd(new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS));
}

export function mondayKst(now) {
  const k = kst(now);
  const dow = k.getUTCDay() || 7; // 월=1 ~ 일=7
  return addDays(ymd(k), 1 - dow);
}

// 주 W의 마감: 12-14 주부터는 직전 일요일 23:59까지(= W 월요일 00:00 KST 전), 그 전 주는 W 월요일 17:00 KST
const SUNDAY_CLOSE_FROM = '2026-12-14';
// 이번만 바꾼 마감(UTC). 11-30 주는 월요일 회의(18~20시)에서 정하고 19:30에 닫는다(회의가 늦어져 11-30에 18:55에서 늦춤)
const CLOSE_EXCEPTIONS = { '2026-11-30': '2026-11-30T10:30:00Z' };
function closeAt(week) {
  if (CLOSE_EXCEPTIONS[week]) return Date.parse(CLOSE_EXCEPTIONS[week]);
  if (week >= SUNDAY_CLOSE_FROM) return Date.parse(`${week}T00:00:00Z`) - KST_MS;
  return Date.parse(`${week}T08:00:00Z`);
}

// 마감 시각 글자: '11월 30일(월) 19:30', 일요일 마감은 '12월 13일(일) 23:59'
export function closeLabel(week) {
  if (!CLOSE_EXCEPTIONS[week] && week >= SUNDAY_CLOSE_FROM) return `${fmtDay(addDays(week, -1))} 23:59`;
  const k = new Date(closeAt(week) + KST_MS);
  const hh = String(k.getUTCHours()).padStart(2, '0'), mm = String(k.getUTCMinutes()).padStart(2, '0');
  return `${fmtDay(week)} ${hh}:${mm}`;
}
// 주 W의 시작: W-7일 00:00 KST
const openAt = (week) => Date.parse(`${addDays(week, -7)}T00:00:00Z`) - KST_MS;

export function inputWeek(now) {
  const w = mondayKst(now);
  return now.getTime() < closeAt(w) ? w : addDays(w, 7);
}

export function publishedWeek(now) {
  return addDays(inputWeek(now), -7);
}

export function isOpen(week, now) {
  const t = now.getTime();
  return t >= openAt(week) && t < closeAt(week);
}

// '2026-11-30' → '11월 30일(월)'
export function fmtDay(day) {
  const d = new Date(`${day}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]})`;
}

// 주 W 입력 마감까지 남은 시간(밀리초, 지났으면 0 이하)
export const msUntilClose = (week, now) => closeAt(week) - now.getTime();

export function slotOf(now) {
  const k = kst(now);
  return { dow: k.getUTCDay() || 7, hour: k.getUTCHours() };
}
