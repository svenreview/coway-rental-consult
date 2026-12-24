// 코웨이 렌탈 상담 앱 서비스워커 (2026-12-24)
// 화면은 항상 인터넷에서 새로 받는다(network-first). /api/ 와 관리자 데이터는 절대 저장하지 않는다.
// 인터넷이 끊겼을 때만 마지막으로 본 화면이나 안내 문구를 보여 준다.
const CACHE = 'coway-app-v1';
const OFFLINE = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>연결 끊김</title></head><body style="font-family:system-ui,sans-serif;padding:40px 24px;color:#143449;word-break:keep-all"><h1 style="font-size:22px">인터넷 연결이 끊겼어요</h1><p>연결된 뒤 다시 열어 주세요.</p></body></html>';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  const isAdmin = url.pathname.startsWith('/admin');
  if (req.mode !== 'navigate') return; // 그림·스크립트는 브라우저 기본 동작 그대로
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (!isAdmin && res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const hit = !isAdmin && await caches.match(req);
      return hit || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
  })());
});
