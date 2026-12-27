/* 영단어 암기장 4,294 서비스 워커 (v3.6.2) — 인터넷이 연결돼 있으면 항상 네트워크에서 최신 index.html을 먼저 받고(네트워크 우선),
   인터넷이 없을 때만 저장본으로 실행합니다.
   index.html을 고쳐서 다시 올릴 때는 아래 CACHE 이름의 버전 숫자를 올려 주세요(예: v3.6.3). */
const CACHE = 'vocab-4294-v3.6.3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

/* 설치: 기다리지 않고 바로 새 버전으로 교체(skipWaiting) + 브라우저 HTTP 캐시를 건너뛰고(cache:'reload') 새 파일 저장 */
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.allSettled(
        ASSETS.map(url => fetch(new Request(url, { cache: 'reload' }))
          .then(res => res.ok ? cache.put(url, res) : null)
          .catch(() => null))
      ))
      .then(() => self.skipWaiting())
  );
});

/* 활성화: 예전 캐시(vocab-4294-* / gongdan-*)를 지우고 열린 화면을 즉시 제어(clients.claim).
   구버전 캐시에서 올라온 경우(old.length > 0)에는 열려 있는 화면을 새 버전으로 한 번 다시 불러오게 한다.
   (client.navigate() 를 waitUntil 안에서 await 하면 활성화 완료를 기다리느라 교착되므로 기다리지 않는다.) */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(k => (k.startsWith('vocab-4294-') || k.startsWith('gongdan-')) && k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (old.length > 0) {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of wins) {
        try { c.navigate(c.url).catch(() => null); } catch (e) {}
      }
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

/* 저장본도 없고 오프라인일 때만 보여 주는 안내 페이지 */
const OFFLINE_HTML = '<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>오프라인</title><body style="font-family:sans-serif;padding:2rem"><h1 style="font-size:1.1rem">오프라인 상태예요</h1><p>인터넷이 없고 이 기기에 저장된 앱 파일도 없습니다. 인터넷이 연결된 상태에서 한 번만 열어 주세요.</p></body></html>';

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* 페이지 열기(navigate): 네트워크 우선 — 항상 최신 index.html을 받아 보여 주고 받은 응답으로 저장본도 갱신.
     네트워크 실패(오프라인) 때만 저장본(caches.match('./index.html'))으로 폴백한다. */
  if (req.mode === 'navigate') {
    let bg = Promise.resolve();
    const network = fetch(req.url, { cache: 'no-store', redirect: 'follow', credentials: 'same-origin' }).then(res => {
      if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
      const finalRes = res.redirected
        ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers })
        : res;
      bg = caches.open(CACHE).then(cache => cache.put('./index.html', finalRes.clone())).catch(() => {});
      return finalRes;
    });
    event.respondWith(network.catch(async () => {
      const cached = (await caches.match('./index.html')) || (await caches.match('./'));
      if (cached) return cached;
      return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }));
    event.waitUntil(network.then(() => bg).catch(() => {}));
    return;
  }

  /* 그 밖의 정적 자산(manifest·icons): 저장본을 먼저 주고(stale-while-revalidate) 뒤에서 최신본으로 갱신 */
  const cachedP = caches.match(req, { ignoreSearch: true });
  const refreshP = fetch(req).then(async res => {
    if (res && res.ok) {
      try { const cache = await caches.open(CACHE); await cache.put(req, res.clone()); } catch (e) {}
    }
    return res;
  });
  event.waitUntil(refreshP.catch(() => {}));
  event.respondWith(cachedP.then(cached => cached || refreshP).catch(() => caches.match(req, { ignoreSearch: true })));
});
