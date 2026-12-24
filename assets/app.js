// 코웨이 렌탈 상담 앱: 서비스워커 등록과 '앱으로 설치' 안내 (2026-12-24)
(() => {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); });
  }
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return;
  const css = '.app-install{position:fixed;right:14px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:8px;min-height:46px;padding:0 16px 0 12px;border:0;border-radius:999px;background:#123463;color:#fff;font:700 15px/1 "Noto Sans KR",system-ui,sans-serif;box-shadow:0 6px 18px rgba(18,52,99,.25);cursor:pointer}'
    + '.app-install img{width:26px;height:26px;border-radius:7px}'
    + '.app-install .x{margin-left:4px;opacity:.7;font-size:18px;line-height:1;padding:4px}'
    + '.app-hint{position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;background:#fff;border:1px solid #D9E8EE;border-radius:16px;padding:14px 44px 14px 16px;color:#143449;font:500 15px/1.5 "Noto Sans KR",system-ui,sans-serif;box-shadow:0 6px 18px rgba(18,52,99,.18);word-break:keep-all}'
    + '.app-hint b{color:#126ED6}.app-hint button{position:absolute;top:8px;right:8px;border:0;background:none;font-size:20px;color:#5C7684;padding:6px;cursor:pointer}';
  const addCss = () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); };
  const KEY = 'app-install-dismissed';
  if (localStorage.getItem(KEY)) return;
  // 상담 신청 화면에서는 신청 버튼을 가리지 않게 설치 안내를 띄우지 않는다
  if (/consult\.html$/.test(location.pathname)) return;
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e;
    if (document.querySelector('.app-install')) return;
    addCss();
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'app-install';
    b.innerHTML = '<img src="/app-icon-192.png" alt="">앱으로 설치<span class="x" aria-label="닫기">×</span>';
    b.addEventListener('click', async ev => {
      if (ev.target.classList.contains('x')) { localStorage.setItem(KEY, '1'); b.remove(); return; }
      if (!deferred) return;
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null; b.remove();
      if (choice && choice.outcome === 'dismissed') localStorage.setItem(KEY, '1');
    });
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 12000); // 12초 뒤 조용히 사라짐(다음 방문 때 다시 보임)
  });
  window.addEventListener('appinstalled', () => { const b = document.querySelector('.app-install'); if (b) b.remove(); });
  // 아이폰 사파리는 설치 버튼이 없어서, 한 번만 방법을 알려 준다.
  const ua = navigator.userAgent;
  const iosSafari = /iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|NAVER|KAKAOTALK|Instagram|FBAN|FBAV/.test(ua);
  if (iosSafari) {
    window.addEventListener('load', () => setTimeout(() => {
      addCss();
      const d = document.createElement('div'); d.className = 'app-hint'; d.setAttribute('role', 'status');
      d.innerHTML = '홈 화면에 앱처럼 두고 쓰세요. 아래 <b>공유</b> 버튼을 누른 뒤 <b>홈 화면에 추가</b>를 고르면 돼요.<button type="button" aria-label="닫기">×</button>';
      d.querySelector('button').addEventListener('click', () => { localStorage.setItem(KEY, '1'); d.remove(); });
      document.body.appendChild(d);
    }, 2500));
  }
})();
