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
