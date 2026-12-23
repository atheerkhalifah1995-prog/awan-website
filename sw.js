/* يتيح فتح صفحة الحضور دون اتصال، فيُحفظ التسجيل على الجهاز ويُرفع عند عودة الإنترنت */
const C = 'awan-checkin-v1';
const FILES = ['checkin.html', 'css/awan-app.css?v=3', 'js/awan-config.js', 'js/courses.js', 'js/awan-core.js', 'images/logo-white.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const isCheckin = u.pathname.endsWith('/checkin.html');
  e.respondWith(fetch(e.request).then((r) => { if (r.ok && (isCheckin || FILES.some((f) => u.pathname.endsWith('/' + f.split('?')[0])))) { const cp = r.clone(); caches.open(C).then((c) => c.put(isCheckin ? 'checkin.html' : e.request, cp)); } return r; })
    .catch(() => caches.match(isCheckin ? 'checkin.html' : e.request, { ignoreSearch: !isCheckin })));
});
