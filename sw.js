// ─── SERVICE WORKER — The Racing Puzzle ───────────────────────────────────────
// Strategy:
//   App shell (HTML/CSS/JS/fonts) → Cache first, fall back to network
//   API calls (Supabase, Racing proxy, Google Fonts CSS) → Network only
//
// Bump CACHE_VERSION whenever you deploy a meaningful update — this forces
// the old cache to be cleared and a fresh copy of all assets to be fetched.

const CACHE_VERSION = 'rp-v851-knockout-prices';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-apple.png',
  './icons/favicon-32.png',
  './css/app.css',
  './css/racecards.css',
  './css/today.css',
  './css/watchlist.css',
  './css/new.css',
  './js/config.js',
  './js/state.js',
  './js/utils.js',
  './js/supabase.js',
  './js/auth.js',
  './js/racing-api.js',
  './js/racecards.js',
  './js/knockout.js',
  './js/prices-nu.js',
  './js/value-nu.js',
  './js/morning-words.js',
  './js/morning-nu.js',
  './js/evening-nu.js',
  './js/picks.js',
  './js/simulate.js',
  './js/ui-shell.js',
  './js/today.js',
  './js/betting.js',
  './js/rules.js',
  './js/dashboard.js',
  './js/stats-nu.js',
  './js/take-nu.js',
  './js/virtual.js',
  './js/watchlist.js',
  './js/review-nu.js',
  './js/why-nu.js',
  './js/fresh-nu.js',
  './js/horse-nu.js',
  './js/festivals-nu.js',
  './js/back-nu.js',
  './js/track-nu.js',
  './js/checks-nu.js',
  './js/coach.js',
  './js/silks-nu.js',
  './js/leagues.js',
  './js/league-nu.js',
  './js/meeting-nu.js',
  './js/start-league-nu.js',
  './js/auth-nu.js',
  './js/onboarding.js',
  './js/install-guide.js',
  './js/legal.js',
  './js/notifications.js',
  './js/help.js',
  './js/model.js',
  './js/profile-nu.js',
  './js/bank-nu.js',
  './js/coach-nu.js',
  './js/guide-nu.js',
  './js/init.js',
];

// Hosts that should ALWAYS go to the network (live data, auth, APIs)
const NETWORK_ONLY_HOSTS = [
  'supabase.co',
  'theracingpuzzle.workers.dev',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

// ── Install: cache the app shell ──────────────────────────────────────────────
// cache:'reload' forces each of these through to the network instead of the
// browser's own HTTP cache — without it, a fresh CACHE_VERSION can still end
// up storing yesterday's bytes if the browser's HTTP cache still considers
// them fresh, which is why a deploy can look live on the server (curl) but
// not reach a browser that already has the app open.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())  // activate immediately, don't wait for old tabs to close
  );
});

// ── Activate: delete old cache versions ───────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_VERSION)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())  // take control of open tabs immediately
  );
});

// ── Fetch: serve from cache, fall back to network ─────────────────────────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Always go to the network for API/font requests
  const isNetworkOnly = NETWORK_ONLY_HOSTS.some(host => url.hostname.includes(host));
  if (isNetworkOnly || event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request)
      .then(cached => {
        if (cached) return cached;
        // Not in cache — fetch from network and store for next time
        return fetch(event.request).then(response => {
          if (!response || response.status !== 200 || response.type === 'opaque') {
            return response;
          }
          const toCache = response.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(event.request, toCache));
          return response;
        });
      })
      .catch(() => {
        // Offline and not cached — return the cached index.html as a fallback
        if (event.request.destination === 'document') {
          return caches.match('./index.html');
        }
      })
  );
});

// ── Push notifications ────────────────────────────────────────────────────────
self.addEventListener('push', event => {
  let data = { title: 'Racing Puzzle', body: 'You have an update.' };
  try { data = event.data ? event.data.json() : data; } catch(e) {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'Racing Puzzle', {
      body:    data.body    || '',
      icon:    data.icon    || './icons/icon-192.png',
      badge:   data.badge   || './icons/icon-192.png',
      tag:     data.tag     || 'rp-notification',
      data:    { go: /^\?go=/.test(data.go || '') ? data.go : '' },
      vibrate: [200, 100, 200],
      requireInteraction: true,
    })
  );
});

// Open the page the alert is about (notifOpen in js/notifications.js)
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const go = (event.notification.data && event.notification.data.go) || '';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      if (!list.length) return clients.openWindow('./' + go);
      if (go) list[0].postMessage({ go });
      return list[0].focus();
    })
  );
});
