// 역할: Supabase 연결 하나와 로그인·입력 저장·관리자 수정 호출(브라우저 전용)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const ERRORS = {
  not_member: '명단에 없는 계정입니다. 관리자에게 GitHub 아이디를 알려 주세요.',
  closed: '입력 기간이 아닙니다.',
  not_admin: '관리자만 수정할 수 있습니다.',
  bad_cell: '잘못된 칸이 포함돼 있습니다. 새로고침 후 다시 선택하세요.',
};
export function errorText(e) {
  const key = Object.keys(ERRORS).find((k) => String(e?.message ?? e).includes(k));
  return key ? ERRORS[key] : `저장하지 못했습니다: ${e?.message ?? e}`;
}

const must = ({ data, error }) => { if (error) throw error; return data; };

export const session = async () => (await supabase.auth.getSession()).data.session;
export const signIn = () => supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: location.href.split('#')[0] } });
export const signOut = () => supabase.auth.signOut();

// {nickname, is_admin} 또는 명단에 없으면 null
export async function whoami() {
  const rows = must(await supabase.rpc('whoami'));
  return rows?.[0] ?? null;
}

// 위 메뉴의 관리·회의·통계 링크는 HTML에서 숨겨 두고 관리자일 때만 보인다(데이터 보호는 RLS가 따로 한다)
export function showAdminLinks(me) {
  if (me?.is_admin) document.querySelectorAll('.admin-link').forEach((a) => { a.hidden = false; });
}

// 칸 번호는 dow*100+hour (예: 월 21시 = 121)
export async function myCells(week) {
  return must(await supabase.from('availability').select('dow,hour').eq('week', week)).map((r) => r.dow * 100 + r.hour);
}
export async function saveAvailability(week, codes) {
  must(await supabase.rpc('save_availability', { p_week: week, p_cells: codes }));
}

export async function activeNicknames() {
  return must(await supabase.from('members').select('nickname').eq('active', true)).map((r) => r.nickname).sort((a, b) => a.localeCompare(b, 'ko'));
}
// 통계용(관리자만 RLS로 모두 읽힌다). Supabase는 한 번에 최대 1000행이라 나눠 읽는다
async function pages(query) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(await query().range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
export async function allMembers() {
  return must(await supabase.from('members').select('id,nickname,active'));
}
export const availabilitySince = (week) => pages(() => supabase.from('availability')
  .select('member_id,week,dow,hour').gte('week', week).order('week').order('member_id').order('dow').order('hour'));
export const submissionsSince = (week) => pages(() => supabase.from('submissions')
  .select('member_id,week,submitted_at').gte('week', week).order('week').order('member_id'));

// 회의 가능 칸(리뷰 칸과 같은 번호), 관리자 회의 결정
export async function myMeetingCells(week) {
  return must(await supabase.from('meeting_availability').select('dow,hour').eq('week', week)).map((r) => r.dow * 100 + r.hour);
}
export async function saveMeeting(week, codes) {
  must(await supabase.rpc('save_meeting', { p_week: week, p_cells: codes }));
}
export async function meetingPlan(week) {
  return must(await supabase.from('meeting_plans').select('week,status,dow,start_hour').eq('week', week))[0] ?? null;
}
// 관리자만 RLS로 모두 읽힌다(회의 후보 계산용)
export async function meetingRows(week) {
  const [cells, subs] = await Promise.all([
    supabase.from('meeting_availability').select('member_id,dow,hour').eq('week', week).then(must),
    supabase.from('meeting_submissions').select('member_id,submitted_at').eq('week', week).then(must),
  ]);
  return { cells, subs };
}
export async function setMeeting(week, status, dow, start) {
  must(await supabase.rpc('set_meeting', { p_week: week, p_status: status, p_dow: dow, p_start: start }));
}

// 관리자가 누르면 공개 표 계산(GitHub Actions publish)을 바로 시작한다. 서버 쪽 함수가 관리자인지 확인한다
export async function publishNow() {
  const { data, error } = await supabase.functions.invoke('publish-now');
  if (error) throw error;
  return data;
}

// 관리자가 저장한 뒤 바로 계산을 시작하고, 화면에 덧붙일 안내를 돌려준다(저장은 이미 끝났으므로 실패해도 던지지 않는다)
export async function publishAfterSave() {
  try {
    await publishNow();
    return '계산을 시작했습니다. 1~3분 안에 공개 화면에 반영됩니다.';
  } catch {
    return '바로 계산하지 못했습니다. 통계 화면의 "지금 계산하기"를 눌러 주세요.';
  }
}

export async function overridesOf(week) {
  return must(await supabase.from('overrides').select('dow,hour,primary_nick,backup_nick').eq('week', week));
}
export async function setOverride(week, dow, hour, primary, backup) {
  must(await supabase.rpc('set_override', { p_week: week, p_dow: dow, p_hour: hour, p_primary: primary, p_backup: backup }));
}
