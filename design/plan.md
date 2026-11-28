# 리뷰 당번 표 사이트 구현 계획 (윤화영 개인용, GitHub에 올리지 않음)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀원이 리뷰 가능한 시간을 입력하면 칸마다 1순위·대기를 정해 공개 `schedule.json`과 보기 좋은 사이트로 보여 준다.

**Architecture:** 윤화영 계정의 공개 저장소 `review-roster` 하나. `docs/`가 GitHub Pages 사이트 루트이고, 순수 로직(`docs/lib/`)을 브라우저·Actions 스크립트·테스트가 같이 쓴다. 저장은 Supabase(쓰기는 RPC 두 개만), 15분마다 도는 Actions가 Supabase를 읽어 `docs/schedule.json`을 만들고 바뀌었을 때만 커밋한다.

**Tech Stack:** HTML·CSS·순수 JS(ES 모듈, 빌드 없음), Node 24 내장 테스트(`node --test`), Supabase(Postgres, Auth GitHub 제공자, RLS), `@supabase/supabase-js@2.45.4`(jsDelivr CDN, 브라우저만), GitHub Actions, GitHub Pages(브랜치 `main`의 `/docs`).

**Spec:** `docs/내자료/리뷰어-스케줄-사이트-설계.md` (사이트 저장소를 만들면 `design/spec.md`로 옮긴다)

**범위:** 설계 4.1~4.5와 5~6절의 사이트 쪽. **봇 연동(설계 4.6)은 이 계획에 없다.** #273 답과 봇 소스를 읽은 뒤 taco 쪽 계획을 따로 쓴다.

## 설계와 달라진 점 (계획에서 정함)
- **월요일 한 번 계산 + 재계산 버튼** 대신 **15분마다 다시 만들기.** 입력은 월요일 17:00에 닫히므로 계산 결과는 그대로이고, 관리자 수정(`overrides`)과 새 주 시작이 15분 안에 반영된다. 브라우저에 GitHub 토큰을 둘 필요가 없어진다. 그래서 `assignments` 표는 만들지 않는다(매번 계산). 새 주 표는 월요일 17:00 이후 첫 실행(보통 17:15 전후, GitHub 스케줄 지연이 있으면 더 늦게)에 나온다.
- **`submissions` 표 추가.** "일부러 0칸으로 제출"과 "제출 안 함(지난주 값 사용)"을 구분하려면 필요하다.
- **쓰기는 RPC 두 개(`save_availability`, `set_override`)만.** 주 단위 지우고 다시 넣기를 한 트랜잭션으로 하고, 본인·관리자·입력 기간 확인을 서버에서 한다.

## Global Constraints
- 공개되는 것은 별명과 시간뿐이다. `schedule.json`과 커밋 기록에 GitHub 아이디를 넣지 않는다.
- 시간은 한국 시간(UTC+9, 서머타임 없음) 하나. 1시간 칸, `dow` 월=1 ~ 일=7, `hour` 0~23.
- 입력 기간: 주 `W`(월요일 날짜)의 표는 `W - 7일 00:00 KST`부터 `W 17:00 KST`(= `W 08:00 UTC`) 전까지 쓸 수 있다.
- 월요일 17:00 KST 전에는 지난주 표를 공개 표로 쓴다.
- 배정: 0명이면 공백(`primary`·`backup` 모두 `null`), 1명이면 대기 `null`. 무작위 없음, 같은 입력이면 같은 출력, 별명 정렬은 `localeCompare(b, 'ko')`.
- `schedule.json` 필드: `generated_at`, `week_start`, `timezone: "Asia/Seoul"`, `slots[{dow, hour, available, primary, backup}]`(168칸 모두), `load{별명: 1순위 시간}`, `submitted[별명]`(입력 중인 주 기준), `input_week`.
- 비용 0원: Supabase 무료, 공개 저장소 Actions·Pages. npm 의존성 없음(브라우저의 supabase-js CDN 하나뿐).
- 비밀 값(서비스 키)은 저장소 Actions 비밀값에만 둔다. 익명 키와 프로젝트 주소는 공개용이라 코드에 둔다.
- 화면 글은 한국어. 휴대폰 폭에서도 쓸 수 있어야 한다. 파일 하나 300줄 이하, 모든 코드 파일 첫 줄에 `// 역할: …`(taco 습관과 맞춤).

## Review Focus
1. **남인 척하기:** 사용자는 `user_metadata`를 스스로 바꿀 수 있다. 본인 확인은 `auth.identities`(GitHub 제공자의 `identity_data->>'user_name'`)로만 한다 → Task 4 Step 4.
2. **0칸 제출 vs 미제출:** 0칸으로 저장한 사람에게 지난주 값을 덮어씌우면 안 된다 → Task 3 테스트 `submitted with no cells`.
3. **월요일 경계:** 월요일 16:59 KST에는 이번 주가 입력 주이고 공개 표는 지난주, 17:00에는 둘 다 넘어간다 → Task 1 테스트.
4. **두 번 실행·지연 실행:** Actions가 겹치거나 늦게 돌아도 같은 `schedule.json`이 나오고, 바뀐 게 없으면 커밋하지 않는다 → Task 3 결정성 테스트, Task 5 Step 4.
5. **명단에 없는 GitHub 계정:** 로그인은 되지만 저장은 거절되고, 화면에 "명단에 없는 계정"이라고 나온다 → Task 6 Step 4.

---

### Task 1: 저장소 뼈대와 시간 계산

**Files:**
- Create: `package.json`(`"type": "module"`, `"scripts": {"test": "node --test test/"}`, 의존성 없음), `README.md`(한 문단), `.gitignore`(`node_modules`, `.env`)
- Create: `docs/lib/time.js`
- Test: `test/time.test.js`

**Interfaces:**
- Produces (모든 날짜는 `YYYY-MM-DD` 문자열, 시각은 `Date`):
  - `mondayKst(now: Date): string` — 그 시각이 속한 한국 시간 주의 월요일
  - `addDays(day: string, n: number): string`
  - `inputWeek(now: Date): string` — 지금 입력받는 주
  - `publishedWeek(now: Date): string` — 지금 공개 표로 쓰는 주
  - `isOpen(week: string, now: Date): boolean`
  - `slotOf(now: Date): {dow: number, hour: number}`

- [ ] **Step 1: 저장소 만들기(윤화영이 직접).** GitHub `scarypants/review-roster` 공개 저장소를 만들고 로컬에 clone한다. 이 계획서와 설계 문서를 `design/`에 복사한다.
- [ ] **Step 2: 실패하는 테스트 작성** (`test/time.test.js`, `node:test`와 `node:assert/strict`)

```js
// 2026-11-30은 월요일
const at = (iso) => new Date(iso);
test('mondayKst uses Korean date', () => {
  assert.equal(mondayKst(at('2026-11-29T15:30:00Z')), '2026-11-30'); // 월 00:30 KST
  assert.equal(mondayKst(at('2026-11-29T14:59:00Z')), '2026-11-23'); // 일 23:59 KST
});
test('Monday 16:59 vs 17:00 KST boundary', () => {
  const before = at('2026-11-30T07:59:00Z'), after = at('2026-11-30T08:00:00Z');
  assert.equal(inputWeek(before), '2026-11-30');
  assert.equal(publishedWeek(before), '2026-11-23');
  assert.equal(inputWeek(after), '2026-12-07');
  assert.equal(publishedWeek(after), '2026-11-30');
});
test('isOpen window', () => {
  assert.equal(isOpen('2026-11-30', at('2026-11-22T15:00:00Z')), true);  // 11-23 00:00 KST
  assert.equal(isOpen('2026-11-30', at('2026-11-22T14:59:00Z')), false);
  assert.equal(isOpen('2026-11-30', at('2026-11-30T07:59:00Z')), true);
  assert.equal(isOpen('2026-11-30', at('2026-11-30T08:00:00Z')), false);
});
test('slotOf', () => {
  assert.deepEqual(slotOf(at('2026-11-29T15:30:00Z')), { dow: 1, hour: 0 });
  assert.deepEqual(slotOf(at('2026-11-29T14:30:00Z')), { dow: 7, hour: 23 });
});
test('addDays crosses months', () => assert.equal(addDays('2026-11-30', 7), '2026-12-07'));
```

- [ ] **Step 3: 실패 확인.** `npm test` → `time.js`가 없어 FAIL.
- [ ] **Step 4: `docs/lib/time.js` 구현.** UTC 시각에 9시간을 더한 뒤 UTC 메서드로 날짜·요일·시를 읽는다(`// shortcut: 한국은 서머타임이 없어 +9 고정, 다른 시간대가 필요하면 Intl로 바꾼다`).
- [ ] **Step 5: 통과 확인.** `npm test` → 5개 PASS.
- [ ] **Step 6: 커밋.** `git commit -m "feat: KST week and slot helpers"`

### Task 2: 배정 규칙

**Files:**
- Create: `docs/lib/assign.js`
- Test: `test/assign.test.js`

**Interfaces:**
- Consumes: 없음
- Produces: `assignWeek(available: Record<string, string[]>): {slots: Slot[], load: Record<string, number>}`
  - 입력 키는 `"<dow>-<hour>"`, 값은 그 칸에 가능한 별명. 없는 키는 0명.
  - `Slot = {dow, hour, available: string[](ko 정렬), primary: string|null, backup: string|null}`, 168칸을 `dow` 1→7, `hour` 0→23 순서로.
  - `load`는 1순위를 맡은 시간 수(한 번도 안 맡은 가능자는 0으로 포함).
  - 상수 `MAX_LEAD = 3`을 내보낸다.

- [ ] **Step 1: 실패하는 테스트 작성**

```js
const k = (dow, hour) => `${dow}-${hour}`;
const range = (dow, from, to, nicks) =>
  Object.fromEntries(Array.from({ length: to - from }, (_, i) => [k(dow, from + i), nicks]));
const at = (r, dow, hour) => r.slots.find((s) => s.dow === dow && s.hour === hour);

test('empty slot is a gap', () => {
  const r = assignWeek({});
  assert.equal(r.slots.length, 168);
  assert.deepEqual(at(r, 1, 9), { dow: 1, hour: 9, available: [], primary: null, backup: null });
});
test('one person has no backup', () => {
  const s = at(assignWeek({ [k(1, 9)]: ['쿤'] }), 1, 9);
  assert.equal(s.primary, '쿤'); assert.equal(s.backup, null);
});
test('continuity with MAX_LEAD 3', () => {
  const r = assignWeek(range(1, 0, 9, ['쿤', '호영']));
  assert.deepEqual(r.slots.slice(0, 9).map((s) => s.primary),
    ['쿤', '쿤', '쿤', '호영', '호영', '호영', '호영', '호영', '호영']);
  assert.equal(at(r, 1, 0).backup, '호영');
});
test('least loaded wins when continuity breaks', () => {
  const r = assignWeek({ ...range(1, 0, 3, ['쿤']), [k(1, 5)]: ['쿤', '호영'] });
  assert.equal(at(r, 1, 5).primary, '호영');
});
test('ties break by Korean order and output is stable', () => {
  const input = { [k(2, 21)]: ['호영', '게로링', '쿤'] };
  assert.equal(at(assignWeek(input), 2, 21).primary, '게로링');
  assert.deepEqual(assignWeek(input), assignWeek(structuredClone(input)));
});
test('load counts primary hours', () => {
  assert.deepEqual(assignWeek(range(1, 0, 2, ['쿤', '호영'])).load, { 쿤: 2, 호영: 0 });
});
```

- [ ] **Step 2: 실패 확인.** `npm test` → `assign.js`가 없어 FAIL.
- [ ] **Step 3: `assignWeek` 구현.** 규칙(설계 4.4를 계획에서 숫자로 고정):

```
for 칸 in 순서:
  cands = available ko 정렬(중복 제거)
  if cands 비었음 → primary=backup=null; prev=null; continue
  others = cands - {prev}
  if prev ∈ cands and (others 비었음 or load[prev] - min(load[o] for o in others) < MAX_LEAD):
      primary = prev
  else:
      primary = load가 가장 작은 cands 중 ko 첫째
  backup = cands - {primary} 중 load 가장 작은 ko 첫째(없으면 null)
  load[primary] += 1; prev = primary
```
(0명 칸을 지나면 이어 맡기가 끊긴다.)
- [ ] **Step 4: 통과 확인.** `npm test` → 전부 PASS.
- [ ] **Step 5: 커밋.** `git commit -m "feat: weekly reviewer assignment"`

### Task 3: 공개 표 만들기(`buildSchedule`)

**Files:**
- Create: `docs/lib/schedule.js`
- Test: `test/schedule.test.js`

**Interfaces:**
- Consumes: `assignWeek`(Task 2)
- Produces: `buildSchedule(input): Schedule`
  - `input = {now: Date, week: string, inputWeek: string, members: string[](활성 별명), cells: {nick, week, dow, hour}[](week와 week-7일 것), submitted: {nick, week}[](week와 inputWeek 것), overrides: {dow, hour, primary: string|null, backup: string|null}[](week 것)}`
  - `Schedule`은 Global Constraints의 `schedule.json` 모양. `generated_at`은 `now.toISOString()`.

- [ ] **Step 1: 실패하는 테스트 작성** (`now`, `week='2026-11-30'`, `inputWeek='2026-12-07'`, 멤버 `['쿤','호영']` 고정)
  - `carry over last week for non-submitters`: 호영이 `week`에 미제출이고 `2026-11-23`에 `(1,21)`이 있으면 이번 주 `(1,21)` `available`에 호영이 있다.
  - `submitted with no cells`: 호영이 `week`에 제출(칸 0개)했고 지난주 `(1,21)`이 있으면 이번 주 `(1,21)`에 호영이 없다.
  - `inactive member ignored`: `members`에 없는 별명의 칸은 빠진다.
  - `override replaces both fields`: `{dow:1,hour:21,primary:'쿤',backup:null}`이 계산 결과를 덮고, `load`는 덮은 뒤의 1순위로 다시 센다.
  - `submitted lists input week`: `submitted`는 `inputWeek`의 별명만 ko 정렬로, `input_week`는 `'2026-12-07'`.
  - `deterministic`: 같은 입력을 두 번 넣으면 `JSON.stringify` 결과가 같다(입력 배열 순서를 섞어도 같다).
- [ ] **Step 2: 실패 확인.** `npm test` → FAIL.
- [ ] **Step 3: `buildSchedule` 구현.** 멤버별로 이번 주 제출이 있으면 이번 주 칸, 없으면 지난주 칸 → `assignWeek` → `overrides` 적용 → `load` 다시 세기 → 필드 정리.
- [ ] **Step 4: 통과 확인.** `npm test` → 전부 PASS.
- [ ] **Step 5: 커밋.** `git commit -m "feat: build public schedule with carry-over and overrides"`

### Task 4: Supabase 스키마와 RLS

**Files:**
- Create: `supabase/schema.sql`(한 번에 실행 가능, 다시 실행해도 안전하게 `if not exists`/`create or replace`)
- Create: `supabase/members.sql`(7명, 깃에 올라가도 되도록 **별명과 GitHub 아이디만**. 공개 저장소이므로 이 파일은 `.gitignore`에 넣고 로컬에만 둔다)
- Create: `design/setup.md`(윤화영이 할 계정 준비 순서)

**Interfaces:**
- Produces (클라이언트가 쓰는 것):
  - 표: `members(id bigint, github_login text unique, nickname text unique, active bool, is_admin bool)`, `availability(member_id, week date, dow smallint 1-7, hour smallint 0-23, primary key 전체)`, `submissions(member_id, week, submitted_at, primary key(member_id, week))`, `overrides(week, dow, hour, primary_nick text null, backup_nick text null, primary key(week, dow, hour))`
  - 함수: `me() returns bigint`(security definer, `auth.identities`에서 `provider='github'`이고 `user_id=auth.uid()`인 `identity_data->>'user_name'`으로 `members` 조회, 없으면 null), `roster_open(week date) returns bool`(Task 1 `isOpen`과 같은 기간)
  - RPC: `save_availability(p_week date, p_cells int[])` — `p_cells`는 `dow*100+hour` 값 목록. `me()` null이면 `'not_member'`, 기간 밖이면 `'closed'` 예외. 한 트랜잭션에서 그 주 내 칸 삭제·삽입, `submissions` upsert.
  - RPC: `set_override(p_week date, p_dow int, p_hour int, p_primary text, p_backup text)` — `is_admin` 아니면 `'not_admin'` 예외. 둘 다 null이면 그 칸 수정 삭제.
  - 읽기 정책(인증 사용자): `members`는 `me()`가 있으면 별명·활성 여부 읽기, `availability`·`submissions`는 본인 행만, `overrides`는 관리자만. 익명 읽기 없음. 모든 표에 직접 쓰기 정책 없음(쓰기는 RPC만).

- [ ] **Step 1: 계정 준비 안내 작성(`design/setup.md`).** Supabase 새 프로젝트(서울 또는 도쿄 지역) → GitHub OAuth 앱(콜백 `https://<프로젝트>.supabase.co/auth/v1/callback`) → Supabase Auth에 GitHub 제공자 켜기 → Redirect URL에 `https://scarypants.github.io/review-roster/` 추가 → SQL 편집기에서 `schema.sql`, `members.sql` 실행 → Settings > API에서 주소·익명 키·서비스 키 확인. 키 입력은 윤화영이 직접 한다.
- [ ] **Step 2: `schema.sql`과 `members.sql` 작성.** 위 인터페이스대로. `me()`와 RPC는 `security definer` + `set search_path = public`.
- [ ] **Step 3: 실행 확인(윤화영 SQL 편집기).** 기대: 오류 없이 끝나고 `select nickname, is_admin from members` → 7행, 호영만 `true`.
- [ ] **Step 4: 남인 척 막기 확인.** SQL 편집기에서 `select pg_get_functiondef('me'::regproc)` 결과에 `auth.identities`가 있고 `user_metadata`가 **없다**. (실제 로그인 검사는 Task 6 Step 4.)
- [ ] **Step 5: 커밋.** `git commit -m "feat: supabase schema, RLS and write RPCs"`(`members.sql`은 커밋하지 않는다)

### Task 5: 15분마다 `schedule.json` 만들기

**Files:**
- Create: `scripts/publish.js`
- Create: `.github/workflows/publish.yml`
- Create: `docs/schedule.json`(첫 실행 전 빈 표: `buildSchedule`에 빈 입력을 넣은 결과)

**Interfaces:**
- Consumes: `publishedWeek`, `inputWeek`, `addDays`(Task 1), `buildSchedule`(Task 3), Supabase REST(`/rest/v1/<표>?select=…`, 헤더 `apikey`·`Authorization: Bearer <서비스 키>`)
- Produces: `docs/schedule.json`(봇과 사이트가 읽음)

- [ ] **Step 1: `scripts/publish.js` 작성.** 환경 변수 `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`. `members`(활성), `availability`(`week in (W, W-7)`), `submissions`(`week in (W, inputWeek)`), `overrides`(`week = W`, `primary_nick`·`backup_nick`을 `primary`·`backup`으로 바꿔 넘김)를 `fetch`로 읽어 `buildSchedule` → 기존 파일과 `generated_at`을 뺀 내용이 같으면 쓰지 않고 `unchanged` 출력, 다르면 써서 `written` 출력. 응답이 200이 아니면 표 이름과 상태 코드를 출력하고 `process.exit(1)`(기존 파일은 건드리지 않는다).
- [ ] **Step 2: 로컬 시험.** `.env`(깃 제외)에 키를 넣고 `node --env-file=.env scripts/publish.js` → 기대: `written`, `docs/schedule.json`의 `slots` 길이 168. 한 번 더 실행 → `unchanged`.
- [ ] **Step 3: `publish.yml` 작성.** `on: schedule: cron '*/15 * * * *'`, `workflow_dispatch`. `permissions: contents: write`. `concurrency: publish`(겹쳐 돌지 않게). Node 24 설정 → `node scripts/publish.js`(비밀값을 env로) → `git diff --quiet docs/schedule.json || (git commit -m "chore: update schedule" && git push)`. 봇 이름은 `github-actions[bot]`.
- [ ] **Step 4: 저장소 설정과 실행 확인(윤화영).** Settings > Secrets에 `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`. Settings > Pages: Deploy from branch `main` `/docs`. Actions 탭에서 수동 실행 두 번 → 기대: 첫 번째만 커밋, 두 번째는 커밋 없음. `https://scarypants.github.io/review-roster/schedule.json`이 열린다.
- [ ] **Step 5: 커밋.** `git commit -m "feat: publish schedule.json every 15 minutes"`

### Task 6: 입력 화면

**Files:**
- Create: `docs/lib/db.js`(Supabase 클라이언트 하나, 주소·익명 키 상수, 로그인·로그아웃·`saveAvailability`·`myCells(week)`·`myNickname()`)
- Create: `docs/input.html`, `docs/input.js`, `docs/style.css`(Task 7이 이어서 다듬음)

**Interfaces:**
- Consumes: `inputWeek`, `isOpen`, `addDays`(Task 1), RPC `save_availability`(Task 4)
- Produces: `docs/lib/db.js`의 `supabase`(Task 8이 씀), `docs/style.css` 공통 변수(색·글꼴)

- [ ] **Step 1: 화면 만들기.** GitHub 로그인 버튼 → 로그인 뒤 "<별명>님, <입력 주 월~일> 가능한 시간을 눌러 주세요"와 마감 시각(입력 주 월요일 17:00). 월~일 × 0~23시 칸, 기본은 꺼짐, 누르면 켜짐(키보드 Space·Enter로도). 00~08시는 접힘(펼치기 버튼). "지난주 값 불러오기"(본인 `availability`에서 `inputWeek-7일`), "저장". 저장 결과를 화면에 글로 알린다.
- [ ] **Step 2: 기존 값 표시.** 열면 본인의 입력 주 칸을 불러와 켠다.
- [ ] **Step 3: 동작 확인(브라우저, 윤화영 계정).** 칸 몇 개 저장 → 새로고침해도 유지. 0칸으로 저장 → `submissions`에 행이 생기고 칸은 0개(SQL 편집기 확인). Task 5 수동 실행 → `schedule.json`의 `submitted`에 호영.
- [ ] **Step 4: 명단 밖 계정과 남인 척 확인.** 명단에 없는 GitHub 계정으로 로그인 → 저장 시 "명단에 없는 계정이에요" 글. 윤화영 계정에서 브라우저 콘솔로 `supabase.auth.updateUser({ data: { user_name: 'kimsangyeun' } })` 뒤 저장 → 여전히 호영으로 저장된다(쿤 행 없음).
- [ ] **Step 5: 커밋.** `git commit -m "feat: availability input page"`

### Task 7: 보기 화면(지금 카드와 주간 표)

**Files:**
- Create: `docs/index.html`, `docs/view.js`
- Modify: `docs/style.css`

**Interfaces:**
- Consumes: `docs/schedule.json`(Task 5), `slotOf`(Task 1)

- [ ] **Step 1: `frontend-design` 스킬로 모양을 정한 뒤 만들기.** 맨 위 "지금" 카드: 지금 칸의 1순위·대기, 그 칸 가능한 별명, 다음 가능 시간(지금 이후 처음으로 `primary`가 있는 칸). 주간 표: 칸 색(0명=빗금 "공백", 1명=노랑, 2명 이상=초록), 칸 위에 올리거나 누르면 별명 목록. 위에 이번 주 공백 시간 수, 아래에 별명별 맡은 시간 막대. 월요일 17:00 전에는 "다음 주 입력 중: <submitted 별명들>" 줄. 휴대폰 폭에서 표가 가로로 넘치면 표만 가로 스크롤. 다크 모드. 입력 화면 링크.
- [ ] **Step 2: 동작 확인(브라우저).** 샘플 `schedule.json`(공백, 1명, 2명 칸 포함)으로 색과 글이 맞는지, 휴대폰 폭(375px)에서 페이지 전체가 가로로 넘치지 않는지 본다. `schedule.json`을 못 읽으면 "표를 불러오지 못했어요"가 나온다.
- [ ] **Step 3: 커밋.** `git commit -m "feat: now card and weekly table"`

### Task 8: 관리자 화면

**Files:**
- Create: `docs/admin.html`, `docs/admin.js`

**Interfaces:**
- Consumes: `supabase`(Task 6), RPC `set_override`(Task 4), `publishedWeek`(Task 1), `docs/schedule.json`

- [ ] **Step 1: 만들기.** 로그인 → 관리자가 아니면 "관리자만 볼 수 있어요". 공개 주의 주간 표에서 칸을 누르면 1순위·대기를 별명 목록(`members` 활성)에서 고르거나 비움, "수정 지우기". 저장 뒤 "15분 안에 반영돼요"라고 알린다. 지금 걸린 수정 목록을 보여 준다.
- [ ] **Step 2: 동작 확인.** 한 칸을 수정 → Task 5 수동 실행 → `schedule.json`의 그 칸이 바뀌고 `load`도 맞게 바뀐다. 수정 지우기 → 원래 계산값. 관리자가 아닌 계정으로 `set_override` 호출 → `not_admin`.
- [ ] **Step 3: 커밋.** `git commit -m "feat: admin overrides page"`

---

## 이 계획 다음
- 팀에 사이트 주소를 알리고 입력을 받아 본다(#273 댓글).
- 봇 연동 계획: taco `tools/discord-bot/` 소스를 읽고, PR 열림 → `schedule.json` 읽기 → 1순위 요청(설계 4.6). #273 답과 봇 담당 리뷰가 필요하다.
