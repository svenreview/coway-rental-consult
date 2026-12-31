// 관리자용: 비밀번호를 확인한 뒤 문의 목록을 주고, 처리 상태를 바꾼다.
// 비밀번호와 키는 환경변수에서만 읽는다.
const crypto = require('node:crypto');
const SB_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const sbHeaders = () => ({
  apikey: SB_KEY,
  ...(String(SB_KEY).startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}),
  'Content-Type': 'application/json',
});
const same = (a, b) => {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};
const STATUSES = ['새 문의', '연락함', '완료'];

// 같은 IP의 반복 요청 제한. 서버 인스턴스별 메모리라 보조 방어다.
const fails = new Map();
const ipOf = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
function recent(ip) {
  const now = Date.now();
  if (fails.size > 5000) for (const [k, v] of fails) if (now - v[v.length - 1] > 15 * 60000) fails.delete(k);
  const list = (fails.get(ip) || []).filter((t) => now - t < 15 * 60000);
  if (list.length) fails.set(ip, list); else fails.delete(ip);
  return list;
}
const LIMIT = 5;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return res.status(500).json({ error: 'Vercel 환경변수에 ADMIN_PASSWORD를 넣고 Redeploy 해 주세요.' });
  const ip = ipOf(req);
  const list = recent(ip);
  if (list.length >= LIMIT) { res.setHeader('Retry-After', '900'); return res.status(429).json({ error: '여러 번 틀려서 잠시 잠갔어요. 15분 뒤 다시 시도해 주세요.' }); }
  const given = req.headers['x-admin-password'] || '';
  if (!same(given, pass)) {
    if (given) fails.set(ip, [...list, Date.now()]);
    return res.status(401).json({ error: '비밀번호가 맞지 않아요.' });
  }
  fails.delete(ip);
  if (!SB_URL || !SB_KEY) return res.status(500).json({ error: 'Supabase 연결 정보가 없어요.' });

  if (req.method === 'GET') {
    const r = await fetch(`${SB_URL}/rest/v1/inquiries?select=*&order=created_at.desc&limit=500`, { headers: sbHeaders() });
    if (!r.ok) return res.status(500).json({ error: '불러오지 못했어요.' });
    // 사은품 구매처는 비밀번호를 확인한 관리자에게만 보낸다 (환경변수 GIFT_SOURCES)
    let gifts = {};
    try { gifts = JSON.parse(process.env.GIFT_SOURCES_V2 || process.env.GIFT_SOURCES || '{}'); } catch { gifts = {}; }
    return res.status(200).json({ rows: await r.json(), gifts });
  }
  if (req.method === 'PATCH') {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
    const id = Number(b.id);
    if (!Number.isInteger(id) || !STATUSES.includes(b.status)) return res.status(400).json({ error: '잘못된 요청이에요.' });
    const r = await fetch(`${SB_URL}/rest/v1/inquiries?id=eq.${id}`, {
      method: 'PATCH', headers: { ...sbHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ status: b.status, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) return res.status(500).json({ error: '바꾸지 못했어요.' });
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: '지원하지 않는 요청이에요.' });
};
