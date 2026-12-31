/* ============================================================
   APEX SERVICE WORKER v3
   - Full precache: all app files, offline works on second load
   - Never caches /api/ requests (sync must always be live)
   - Cache-first for CDN assets, stale-while-revalidate for app
   ============================================================ */

const CACHE = 'apex-v151';

const ASSETS = [
  "./",
  "./index.html",
  "./landing.html",
  "./manifest.json",
  "./favicon.png",
  "./icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-192-maskable.png",
  "./icons/icon-512-maskable.png",
  "./apex-focus-history-edit.js",
  "./apex-desktop-polish.css",
  "./apex-layout-fix.css",
  "./apex-mobile-ux.css",
  "./widgets/today-template.json",
  "./widgets/today-data.json",
  "./sw.js",
  "./sync.js",
  "./apex-bundle.js"
];

/* ---- Widget helpers (Windows 11 Widgets Board) ---- */
const WIDGET_TAG = 'apex-today';
const WIDGET_TEMPLATE_URL = './widgets/today-template.json';
const WIDGET_DB = 'apex-widget';
const WIDGET_STORE = 'snapshot';
const WIDGET_KEY = 'today';

function openWidgetDb() {
  return new Promise(function(resolve, reject){
    var req = indexedDB.open(WIDGET_DB, 1);
    req.onupgradeneeded = function(){
      var db = req.result;
      if (!db.objectStoreNames.contains(WIDGET_STORE)) {
        db.createObjectStore(WIDGET_STORE);
      }
    };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}

async function readWidgetSnapshot() {
  try {
    var db = await openWidgetDb();
    var snap = await new Promise(function(resolve, reject){
      var tx = db.transaction(WIDGET_STORE, 'readonly');
      var req = tx.objectStore(WIDGET_STORE).get(WIDGET_KEY);
      req.onsuccess = function(){ resolve(req.result); };
      req.onerror = function(){ reject(req.error); };
    });
    db.close();
    return snap || null;
  } catch(e) { return null; }
}

async function refreshApexWidgets() {
  if (!self.widgets) return;
  try {
    var snap = await readWidgetSnapshot();
    var data = snap || {
      updatedAt: new Date().toISOString(),
      activeExam: 'APEX',
      topic: 'Open Apex to set up',
      subjectLine: 'no data yet',
      dueCount: '0',
      streak: '0',
      daysLeft: null,
      daysLeftBadge: ''
    };
    await self.widgets.updateByTag(WIDGET_TAG, {
      template: WIDGET_TEMPLATE_URL,
      data: JSON.stringify(data)
    });
  } catch(e) { /* widget not installed or API unavailable */ }
}

self.addEventListener('widgetinstall', function(e){
  e.waitUntil((async function(){
    try {
      if (self.registration.periodicSync) {
        await self.registration.periodicSync.register(WIDGET_TAG, {
          minInterval: 60 * 60 * 1000
        });
      }
    } catch(err) {}
    await refreshApexWidgets();
  })());
});

self.addEventListener('widgetresume', function(e){
  e.waitUntil(refreshApexWidgets());
});

self.addEventListener('widgetuninstall', function(e){
  e.waitUntil((async function(){
    try {
      if (self.registration.periodicSync) {
        await self.registration.periodicSync.unregister(WIDGET_TAG);
      }
    } catch(err) {}
  })());
});

self.addEventListener('periodicsync', function(e){
  if (e.tag === WIDGET_TAG) e.waitUntil(refreshApexWidgets());
});

self.addEventListener('message', function(e){
  if (e.data && e.data.type === 'apex-widget-refresh') {
    e.waitUntil(refreshApexWidgets());
  }
});

/* ---- install: precache everything ---- */
self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(
        ASSETS.map(function(url){
          return c.add(url).catch(function(){
            /* Tolerate missing files (e.g. if an icon path is wrong) */
            console.log('[sw] skip cache for', url);
          });
        })
      );
    }).then(function(){ return self.skipWaiting(); })
  );
});

/* ---- activate: drop old caches ---- */
self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(
        keys.filter(function(k){ return k !== CACHE; })
            .map(function(k){ return caches.delete(k); })
      );
    }).then(function(){ return self.clients.claim(); })
  );
});

/* ---- fetch ---- */
self.addEventListener('fetch', function(e){
  if (e.request.url.includes('/landing')) return; // Bypass landing page
  if (e.request.url.includes('/landing')) return;
  if (e.request.method !== 'GET') return;

  var url = new URL(e.request.url);

  
  /* --- Bypass landing.html completely --- */
  if (url.pathname === '/landing.html' || url.pathname === '/landing') {
    return;
  }

  /* 1. API calls — network only, never cached */
  if (url.pathname.indexOf('/api/') === 0) {
    return; // let browser handle it directly
  }

  /* 1.5. Widget data — dynamic from IndexedDB, never cached */
  if (url.pathname === '/widgets/today-data.json') {
    e.respondWith((async function(){
      var snap = await readWidgetSnapshot();
      var data = snap || {
        updatedAt: new Date().toISOString(),
        activeExam: 'APEX',
        topic: 'Open Apex to set up',
        subjectLine: 'no data yet',
        dueCount: '0',
        streak: '0',
        daysLeft: null,
        daysLeftBadge: ''
      };
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    })());
    return;
  }

  /* 2. Google Fonts + CDNs — cache-first */
  if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(url.hostname)) {
    e.respondWith(
      caches.match(e.request, {ignoreSearch: true}).then(function(hit){
        return hit || fetch(e.request).then(function(res){
          if (res && res.ok) {
            var clone = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, clone); });
          }
          return res;
        });
      })
    );
    return;
  }

  /* 3. Same-origin — stale-while-revalidate */
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(e.request, {ignoreSearch: true}).then(function(cached){
        var fetchPromise = fetch(e.request).then(function(res){
          if (res && res.status === 200 && res.type === 'basic' && !res.redirected) {
            var clone = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, clone); });
          }
          return res;
        }).catch(function(){
          /* Offline navigation → serve index.html */
          if (e.request.mode === 'navigate') {
            if (e.request.url.includes('landing.html')) return caches.match('./landing.html');
            return caches.match('/') || caches.match('./index.html');
          }
          return cached;
        });
        return cached || fetchPromise;
      })
    );
    return;
  }

  /* 4. Anything else (analytics, external links) — passthrough */
});
