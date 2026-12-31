// 잘파는 연구소 서울지사 · 인스타 릴스 대행 상담 신청 받기 (2026-12-19)
// 코웨이 상담 DB(Supabase)에는 저장하지 않는다. 노션 「📥 릴스 대행 고객 DB > 릴스 상담 신청」 표에 한 줄씩 남기고, 메일·텔레그램으로 알린다. (2026-12-20)
// 사용하는 환경변수(코웨이 접수와 같은 값): NOTION_TOKEN, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, RESEND_API_KEY, NOTIFY_EMAIL
// 노션 표 ID는 비밀값이 아니라서 코드에 둔다. 바꾸려면 환경변수 NOTION_JALPA_DB 로 덮어쓴다.
const JALPA_DB = process.env.NOTION_JALPA_DB || '9bb1f7e1-8cb4-4a2f-bfaf-d4b34f085832';
const BIZ = ['의류', '미용·뷰티', '맛집·외식', '보험', '전문직', '기타'];
const PLANS = ['아직 모르겠어요', 'A · 셀프 촬영', 'B · 올인원'];
const PLAN_DETAIL = { 'A · 셀프 촬영': '기획·대본·콘티, 편집 12편, 프로필 퍼널 세팅', 'B · 올인원': 'A의 전부 + 촬영 디렉팅, 풀 퍼널·DM 스크립트, 성과 리포트' };
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

const ORIGINS = ['https://ksven.kr', 'https://www.ksven.kr', 'https://www.coway-rental.com'];

// 같은 IP의 반복 요청 제한. 서버 인스턴스별 메모리라 보조 방어다.
const hits = new Map();
const ipOf = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
function recent(ip) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 10 * 60000) hits.delete(k);
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60000);
  if (list.length) hits.set(ip, list); else hits.delete(ip);
  return list;
}
const LIMIT = 10;

module.exports = async (req, res) => {
  const origin = req.headers.origin;
  if (ORIGINS.includes(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST만 가능해요' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b.website) return res.status(200).json({ ok: true }); // 스팸 함정 칸(사람에게는 안 보임)
  const row = {
    name: clip(b.name, 50),
    contact: clip(b.contact, 100),
    shop: clip(b.shop, 100),
    region: clip(b.region, 50),
    insta: clip(b.insta, 100),
    status: clip(b.status, 40),
    biz: BIZ.includes(b.biz) ? b.biz : '',
    plan: PLANS.includes(b.plan) ? b.plan : '',
    needs: Array.isArray(b.needs) ? b.needs.slice(0, 8).map(x => clip(x, 30)).filter(Boolean).join(', ') : '',
    message: clip(b.message, 1000),
    consent: b.consent === true,
  };
  const utm = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const src = utm.utm_source ? [utm.utm_source, utm.utm_medium, utm.utm_campaign, utm.utm_content].map(v => clip(v, 60)).filter(Boolean).join(' / ') : (clip(utm.referrer, 120) || '직접 방문');
  if (!row.name || !row.contact) return res.status(400).json({ error: '상호/성함과 연락처를 적어 주세요' });
  if (!row.consent) return res.status(400).json({ error: '개인정보 수집·이용에 동의해 주세요' });
  const ip = ipOf(req);
  const list = recent(ip);
  if (list.length >= LIMIT) { res.setHeader('Retry-After', '600'); return res.status(429).json({ error: '신청이 짧은 시간에 여러 번 들어왔어요. 010-3490-8733으로 연락해 주세요.' }); }
  hits.set(ip, [...list, Date.now()]);

  const lines = [
    '📸 [잘파연] 인스타 릴스 상담 신청',
    '',
    `상호 / 성함: ${row.name}`,
    `연락처: ${row.contact}`,
    `업종: ${row.biz || row.shop || '-'}`,
    `관심 플랜: ${row.plan ? row.plan + (PLAN_DETAIL[row.plan] ? ' (' + PLAN_DETAIL[row.plan] + ')' : '') : '-'}`,
    `인스타 계정: ${row.insta || '-'}`,
    '',
    `문의: ${row.message || '(없음)'}`,
    `유입: ${src}`,
    '',
    '── 첫인사 문자 (복사해서 보내기) ──',
    '안녕하세요, 잘파는 연구소 서울지사입니다.',
    `${row.name}님, 인스타 릴스 상담 신청 잘 받았습니다.`,
    '확인 후 남겨주신 번호로 연락드리겠습니다.',
    '잘파는 연구소 서울지사 010-3490-8733',
  ];
  const text = lines.join('\n');
  const results = await Promise.allSettled([notionSave(row, src), mail(row.name, text), telegram(text)]);
  const sent = results.some(r => r.status === 'fulfilled' && r.value === true);
  if (!sent) {
    console.error('jalpa-inquiry: 알림 전송 실패', results.map(r => r.reason || r.value));
    return res.status(500).json({ error: '접수하지 못했어요. 010-3490-8733으로 전화 주세요.' });
  }
  return res.status(200).json({ ok: true });
};

// 노션 「릴스 상담 신청」 표에 한 줄 저장. 노션 연결 '코웨이 상담 접수 저장'에 이 표 권한을 줬다.
async function notionSave(row, src) {
  const token = process.env.NOTION_TOKEN;
  if (!token) return false;
  const txt = v => [{ text: { content: String(v || '').slice(0, 1900) } }];
  const isTest = /test|테스트/i.test(`${row.name} ${src}`);
  const properties = {
    '상호 / 성함': { title: txt(row.name) },
    '접수 시각': { date: { start: new Date().toISOString() } },
    '연락처': { rich_text: txt(row.contact) },
    '인스타그램 계정': { rich_text: txt(row.insta) },
    '문의 내용': { rich_text: txt(row.message) },
    '유입 경로': { rich_text: txt(src) },
    '상태': { select: { name: isTest ? '테스트' : '새 문의' } },
  };
  if (row.biz) properties['업종'] = { select: { name: row.biz } };
  if (row.plan) properties['관심 플랜'] = { select: { name: row.plan } };
  const r = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: JSON.stringify({ parent: { database_id: JALPA_DB }, properties }),
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) console.error('notion', r.status, await r.text().catch(() => ''));
  return r.ok;
}

async function telegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) console.error('telegram', r.status, await r.text().catch(() => ''));
  return r.ok;
}

async function mail(name, text) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: '잘파연 릴스 상담 알림 <onboarding@resend.dev>', to: [to], subject: `[잘파연 릴스] 새 상담 신청: ${name}`, text }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) console.error('resend', r.status, await r.text().catch(() => ''));
  return r.ok;
}
