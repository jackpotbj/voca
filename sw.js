/* 영단어 암기장 4,294 서비스 워커 (v3.4.0) — 첫 접속 때 앱 파일을 모두 저장해 두고, 이후에는 인터넷 없이 실행합니다.
   index.html을 고쳐서 다시 올릴 때는 아래 CACHE 이름의 버전 숫자를 올려 주세요(예: v3.4.1). */
const CACHE = 'vocab-4294-v3.4.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (k.startsWith('vocab-4294-') || k.startsWith('gongdan-')) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* 페이지 열기: 저장해 둔 앱을 먼저 보여 줌(오프라인에서도 실행) */
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(cached => cached || fetch(req))
    );
    return;
  }

  /* 그 밖의 파일: 저장본 우선, 없으면 받아서 저장 */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
