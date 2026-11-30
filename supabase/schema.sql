-- 역할: 리뷰 당번 표의 표·보안 규칙(RLS)·쓰기 함수. SQL 편집기에서 통째로 실행한다(다시 실행해도 안전)

-- 표 -------------------------------------------------------------------
create table if not exists members (
  id bigint generated always as identity primary key,
  github_login text unique not null,
  nickname text unique not null,
  active boolean not null default true,
  is_admin boolean not null default false
);

create table if not exists availability (
  member_id bigint not null references members(id) on delete cascade,
  week date not null,
  dow smallint not null check (dow between 1 and 7),
  hour smallint not null check (hour between 0 and 23),
  primary key (member_id, week, dow, hour)
);

create table if not exists submissions (
  member_id bigint not null references members(id) on delete cascade,
  week date not null,
  submitted_at timestamptz not null default now(),
  primary key (member_id, week)
);

create table if not exists overrides (
  week date not null,
  dow smallint not null check (dow between 1 and 7),
  hour smallint not null check (hour between 0 and 23),
  primary_nick text references members(nickname) on update cascade,
  backup_nick text references members(nickname) on update cascade,
  primary key (week, dow, hour)
);

alter table members enable row level security;
alter table availability enable row level security;
alter table submissions enable row level security;
alter table overrides enable row level security;

-- 브라우저에서 직접 쓰기는 막고(쓰기는 아래 함수만), 읽기는 정책으로만 연다
revoke all on members, availability, submissions, overrides from anon, authenticated;
grant select (id, nickname, active, is_admin) on members to authenticated; -- github_login은 숨긴다
grant select on availability, submissions, overrides to authenticated;
-- 새 Supabase 프로젝트는 새 표를 service_role에도 자동으로 열어 주지 않는다. 15분 작업(publish.js)이 읽을 수 있게 한다
grant select on members, availability, submissions, overrides to service_role;

-- 나는 누구인가 ----------------------------------------------------------
-- user_metadata는 사용자가 바꿀 수 있어서 쓰지 않는다. GitHub 연결 정보(auth.identities)로만 찾는다
create or replace function me() returns bigint
language sql stable security definer set search_path = public as $$
  select m.id
  from auth.identities i
  join members m on lower(m.github_login) = lower(coalesce(i.identity_data->>'user_name', i.identity_data->>'preferred_username'))
  where i.provider = 'github' and i.user_id = auth.uid() and m.active
  limit 1
$$;

create or replace function am_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from members where id = me()), false)
$$;

create or replace function whoami() returns table(nickname text, is_admin boolean)
language sql stable security definer set search_path = public as $$
  select nickname, is_admin from members where id = me()
$$;

-- 주 W는 W-7일 00:00부터 W 17:00(한국 시간) 전까지 입력할 수 있다
create or replace function roster_open(p_week date) returns boolean
language sql stable as $$
  select extract(isodow from p_week) = 1
     and now() >= ((p_week - 7)::timestamp at time zone 'Asia/Seoul')
     and now() <  ((p_week::timestamp + case p_week
                      when date '2026-11-30' then interval '19 hours 30 minutes' -- 이번만: 월요일 회의(18~20시) 뒤 19:30 마감
                      else interval '17 hours' end) at time zone 'Asia/Seoul')
$$;

-- 읽기 정책 --------------------------------------------------------------
drop policy if exists members_read on members;
create policy members_read on members for select to authenticated using (me() is not null);

drop policy if exists availability_read on availability;
-- 본인 것은 본인이, 모두의 것은 관리자만(통계 화면) 읽는다
create policy availability_read on availability for select to authenticated using (member_id = me() or am_admin());

drop policy if exists submissions_read on submissions;
create policy submissions_read on submissions for select to authenticated using (member_id = me() or am_admin());

drop policy if exists overrides_read on overrides;
create policy overrides_read on overrides for select to authenticated using (am_admin());

-- 쓰기 함수 --------------------------------------------------------------
-- p_cells: dow*100+hour 목록(예: 월 21시 = 121). 그 주의 내 칸을 통째로 바꾼다
create or replace function save_availability(p_week date, p_cells int[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_me bigint := me();
begin
  if v_me is null then raise exception 'not_member'; end if;
  if not roster_open(p_week) then raise exception 'closed'; end if;
  if exists (select 1 from unnest(coalesce(p_cells, '{}')) c
             where c / 100 not between 1 and 7 or c % 100 not between 0 and 23) then
    raise exception 'bad_cell';
  end if;
  delete from availability where member_id = v_me and week = p_week;
  insert into availability(member_id, week, dow, hour)
    select distinct v_me, p_week, (c / 100)::smallint, (c % 100)::smallint
    from unnest(coalesce(p_cells, '{}')) c;
  insert into submissions(member_id, week) values (v_me, p_week)
    on conflict (member_id, week) do update set submitted_at = now();
end $$;

-- 둘 다 null이면 그 칸의 수정을 지운다(계산값으로 돌아감)
create or replace function set_override(p_week date, p_dow int, p_hour int, p_primary text, p_backup text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not am_admin() then raise exception 'not_admin'; end if;
  if p_primary is null and p_backup is null then
    delete from overrides where week = p_week and dow = p_dow and hour = p_hour;
    return;
  end if;
  insert into overrides(week, dow, hour, primary_nick, backup_nick)
    values (p_week, p_dow, p_hour, p_primary, p_backup)
    on conflict (week, dow, hour) do update
      set primary_nick = excluded.primary_nick, backup_nick = excluded.backup_nick;
end $$;

revoke execute on function me(), am_admin(), whoami(), roster_open(date),
  save_availability(date, int[]), set_override(date, int, int, text, text) from public, anon;
grant execute on function me(), am_admin(), whoami(), roster_open(date),
  save_availability(date, int[]), set_override(date, int, int, text, text) to authenticated;
