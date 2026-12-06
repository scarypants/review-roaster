# 계정 준비 (호영이 직접)

비밀번호·키는 Claude에게 보내지 말고 각 화면에 직접 넣는다.

1. **GitHub 저장소:** `scarypants/review-roaster`를 **Public**으로 만든다(README 없이 빈 저장소). Claude가 로컬 커밋을 올린다.
2. **Supabase 프로젝트:** supabase.com → New project. 이름 `review-roster`, 지역 Northeast Asia(Seoul 또는 Tokyo), DB 비밀번호는 비밀번호 관리자에 저장.
3. **GitHub OAuth 앱:** GitHub → Settings → Developer settings → OAuth Apps → New.
   - Homepage URL: `https://scarypants.github.io/review-roaster/`
   - Authorization callback URL: `https://<프로젝트 ID>.supabase.co/auth/v1/callback`
   - 만든 뒤 Client ID와 새 Client secret을 확인한다.
4. **Supabase 로그인 설정:** Authentication → Sign In / Providers → GitHub 켜기, Client ID·Secret 붙여넣기. Authentication → URL Configuration → Site URL은 `https://scarypants.github.io/review-roaster/`, Redirect URLs에는 `https://scarypants.github.io/review-roaster/**`와 `http://localhost:8080/**`를 넣는다(입력·관리 화면 주소로 돌아오려면 `**`가 필요하다).
5. **표 만들기:** SQL Editor에서 `supabase/schema.sql` 전체 실행 → `supabase/members.sql` 실행.
   - 확인: `select nickname, is_admin from members;` → 7행, 호영만 `true`.
   - 확인: `select pg_get_functiondef('me'::regproc);` 결과에 `auth.identities`가 있고 `user_metadata`는 없다.
6. **키 확인:** Project Settings → API에서
   - Project URL과 `anon` 공개 키 → Claude에게 알려 줘도 된다(공개용). `docs/lib/db.js`에 들어간다.
   - `service_role` 키 → **알려 주지 말 것.** GitHub 저장소 Settings → Secrets and variables → Actions에 `SUPABASE_SERVICE_KEY`로 직접 넣는다. `SUPABASE_URL`도 같은 곳에 넣는다.
7. **Pages:** 저장소 Settings → Pages → Deploy from a branch → `main` / `/docs`.

# "지금 계산하기" 버튼 준비 (호영이 직접)

통계 화면의 "지금 계산하기"는 Supabase 함수가 GitHub에 "publish 실행"을 요청하는 방식이다. GitHub 토큰은 브라우저나 저장소에 두지 않고 Supabase 비밀값에만 넣는다. 토큰은 Claude에게 보내지 말고 각 화면에 직접 넣는다.

1. **GitHub 토큰 만들기:** GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate.
   - Repository access: **Only select repositories** → `scarypants/review-roaster` 하나만.
   - Permissions → Repository permissions → **Actions: Read and write** 하나만(나머지는 No access).
   - 만료일은 90일 정도로 정하고, 만료되면 새로 만들어 2번의 비밀값을 바꾼다.
2. **Supabase 비밀값:** Project → Edge Functions → Secrets → 이름 `GH_DISPATCH_TOKEN`, 값은 위 토큰.
3. **함수 올리기:** `supabase/functions/publish-now/index.ts`를 올린다.
   - 대시보드: Edge Functions → Deploy a new function → 이름 `publish-now` → 파일 내용을 붙여 넣기. **Verify JWT는 켜 둔다.**
   - 또는 CLI: `supabase functions deploy publish-now --project-ref yynlosvzsfwksvoienxu`
4. **확인:** 관리자 계정으로 통계 화면 → "지금 계산하기" → "계산을 시작했습니다". GitHub Actions의 publish 실행 목록에 `workflow_dispatch`가 새로 생긴다. 관리자가 아닌 계정으로 누르면 막혀야 한다.
