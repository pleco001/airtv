// 에어TV 서비스 워커: 앱 화면을 저장해 두고 오프라인에서도 열리게 한다.
// 앱 화면(index.html)은 네트워크 우선: 온라인이면 늘 최신판, 오프라인이면 저장본.
// 동기화(Apps Script)·방송·영상 같은 다른 요청은 건드리지 않는다.
const CACHE = 'airtv-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('airtv-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 앱 화면: 네트워크 우선, 실패하면 저장본
  if (req.mode === 'navigate' && url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./').then(r => r || caches.match(req))));
    return;
  }

  // 아이콘·manifest 같은 같은 출처 파일과 글꼴: 저장본 우선, 없으면 받아서 저장
  const sameStatic = url.origin === location.origin && !url.search && SHELL.some(p => p !== './' && url.pathname.endsWith('/' + p));
  if (sameStatic || FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
