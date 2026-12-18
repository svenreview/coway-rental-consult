// 잘파는 연구소 서울지사 · 인스타 릴스 대행 상담 신청 받기 (2026-12-19)
// 코웨이 상담 DB(Supabase·노션)에는 저장하지 않는다. 담당자 텔레그램 알림과 메일로만 보낸다.
// 사용하는 환경변수(코웨이 접수와 같은 값): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, RESEND_API_KEY, NOTIFY_EMAIL, NOTIFY_FROM
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

const ORIGINS = ['https://ksven.kr', 'https://www.ksven.kr', 'https://www.coway-rental.com'];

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
    needs: Array.isArray(b.needs) ? b.needs.slice(0, 8).map(x => clip(x, 30)).filter(Boolean).join(', ') : '',
    message: clip(b.message, 1000),
    consent: b.consent === true,
  };
  const utm = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const src = utm.utm_source ? [utm.utm_source, utm.utm_medium, utm.utm_campaign, utm.utm_content].map(v => clip(v, 60)).filter(Boolean).join(' / ') : (clip(utm.referrer, 120) || '직접 방문');
  if (!row.name || !row.contact) return res.status(400).json({ error: '이름과 연락처를 적어 주세요' });
  if (!row.consent) return res.status(400).json({ error: '개인정보 수집·이용에 동의해 주세요' });

  const lines = [
    '📸 [잘파연] 인스타 릴스 상담 신청',
    '',
    `이름: ${row.name}`,
    `연락처: ${row.contact}`,
    `가게·업종: ${row.shop || '-'}`,
    `지역: ${row.region || '-'}`,
    `인스타 계정: ${row.insta || '-'}`,
    `지금 인스타 상황: ${row.status || '-'}`,
    `맡기고 싶은 일: ${row.needs || '-'}`,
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
  const results = await Promise.allSettled([telegram(text), mail(row.name, text)]);
  const sent = results.some(r => r.status === 'fulfilled' && r.value === true);
  if (!sent) {
    console.error('jalpa-inquiry: 알림 전송 실패', results.map(r => r.reason || r.value));
    return res.status(500).json({ error: '접수하지 못했어요. 010-3490-8733으로 전화 주세요.' });
  }
  return res.status(200).json({ ok: true });
};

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
