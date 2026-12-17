/* 스도쿠 — 웹(PWA) 오프라인용 서비스 워커. 안드로이드 앱에서는 등록하지 않는다(src/main.tsx).
   scripts/build-web.mjs가 __VERSION__·__ASSETS__를 채워 배포본에 넣는다.
   - 배포 한 벌(HTML+해시 붙은 assets+아이콘 등)은 버전 이름의 캐시 하나에 통째로 담는다.
     설치가 끝까지 성공한 캐시만 서비스하고, 활성 워커는 그 캐시를 다시 쓰지 않는다(새 HTML만 덮어써 옛 assets와 어긋나는 일 방지).
   - 새 배포는 새 워커가 새 캐시를 전부 받은 뒤에야 교체된다. 받다가 실패하면 옛 캐시가 그대로 남는다.
   - 저장본에 없는 요청만 네트워크로 보낸다(저장하지 않음). */
const CACHE = 'sudoku-1.0.3-fd574c772f08';
const PRECACHE = [
  "./",
  "./assets/index-CShQ_8G9.css",
  "./assets/index-eCLZldaJ.js",
  "./assets/web-CRYHq2k5.js",
  "./assets/web-DfVQmLub.js",
  "./assets/web-f1tiy0Ps.js",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512-maskable.png",
  "./icons/icon-512.png",
  "./index.html",
  "./manifest-en.webmanifest",
  "./manifest-ko.webmanifest"
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const existed = await caches.has(CACHE); // 이미 있는 캐시는 현재 쓰는 것일 수 있다 — 실패해도 지우지 않는다
    const c = await caches.open(CACHE);
    try {
      // HTTP 캐시를 거치지 않고 한 벌을 모두 받는다. 하나라도 실패하면 이 캐시는 버리고 설치 실패 → 옛 워커·옛 캐시 유지
      await Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' }))));
    } catch (err) {
      if (!existed) await caches.delete(CACHE);
      throw err;
    }
    // 받은 HTML이 이 배포본의 해시 자산을 가리키는지 확인 — CDN이 옛 HTML을 주었다면 설치 실패(현재 캐시는 그대로, 다음 방문에 재시도)
    try {
      for (const entry of ['./', './index.html']) {
        const html = await (await c.match(entry)).text();
        const refs = [...html.matchAll(/assets\/[^"'\s>)]+/g)].map((m) => './' + m[0]);
        if (!refs.length || !refs.every((r) => PRECACHE.includes(r))) throw new Error('HTML이 이 배포본과 다릅니다');
      }
    } catch (err) {
      if (!existed) await caches.delete(CACHE);
      throw err;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sudoku-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('./index.html') : undefined);
    return hit || fetch(req);
  }));
});
