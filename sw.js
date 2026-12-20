'use strict';
/*
 * كاش ملفات الواجهة الثابتة بس عشان البرنامج يقوم بسرعة.
 * ممنوع تكاش ردود Apps Script API أو أي بيانات حسابات هنا؛
 * البيانات بتتخزن في localStorage من الواجهة بعد تسجيل الدخول.
 */
var CACHE_NAME = 'accounts01-static-v23';
// التحميل المسبق للملفات الخفيفة بس؛ logo.png البديل وicon-512
// بيتكاشوا عند الطلب عشان ما يزحموش أول فتح.
var STATIC_FILES = [
  './',
  'index.html',
  'logo.webp',
  'icon-192.png',
  'icon-maskable-192.png',
  'manifest.webmanifest'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(STATIC_FILES); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE_NAME ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
      .then(function () { return self.clients.matchAll({ type: 'window' }); })
      .then(function (clients) {
        // تنبيه الصفحات المفتوحة إن فيه نسخة جديدة؛ الواجهة بتعرض بانر
        // تحديث وما بتعملش reload لوحدها عشان فورم مفتوح ما يضيعش.
        clients.forEach(function (client) {
          client.postMessage({ type: 'accounts01-sw-updated', cache: CACHE_NAME });
        });
      })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticFile(url) {
  return /\/(index\.html|logo\.webp|logo\.png|icon-192\.png|icon-512\.png|icon-maskable-192\.png|icon-maskable-512\.png|manifest\.webmanifest)$/.test(url.pathname) ||
    url.pathname.endsWith('/');
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  // أي طلب برّه نفس الدومين (ومنها Apps Script API) يعدي من غير كاش.
  if (url.origin !== self.location.origin) return;
  if (!isStaticFile(url)) return;

  var isIndex = request.mode === 'navigate' ||
    url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (isIndex) {
    // network-first للصفحة عشان التحديثات توصل، والكاش بديل لو النت وقع.
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put('index.html', copy);
          });
        }
        return response;
      }).catch(function () {
        return caches.match('index.html', { ignoreSearch: true });
      })
    );
    return;
  }

  // stale-while-revalidate للصور والمانيفست: اعرض الكاش فوراً وحدّثه ورا.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
