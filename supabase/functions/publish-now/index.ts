// 역할: 관리자가 "지금 계산하기"를 누르면 GitHub Actions의 publish 워크플로를 바로 실행한다(GitHub 토큰은 이 함수의 비밀값에만 있다)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': 'https://scarypants.github.io',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization');
  if (!auth) return reply(401, { error: 'login' });

  // 누른 사람이 관리자인지는 DB 함수 am_admin()이 정한다(로그인 정보로만 판단, 화면의 값은 믿지 않는다)
  const key = Deno.env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key, { global: { headers: { Authorization: auth } } });
  const { data: admin, error } = await sb.rpc('am_admin');
  if (error || admin !== true) return reply(403, { error: 'not_admin' });

  const res = await fetch('https://api.github.com/repos/scarypants/review-roaster/actions/workflows/publish.yml/dispatches', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('GH_DISPATCH_TOKEN')}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'review-roster-publish-now',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (res.status !== 204) return reply(502, { error: 'github', status: res.status });
  return reply(200, { ok: true });
});
