/* ============================================================
   APEX WIDGET SNAPSHOT
   Writes a small privacy-safe snapshot to IndexedDB for the
   service worker. No notes, no links, no personal data.
   ============================================================ */
(function(){
  'use strict';
  if (window._apexWidgetSnapshot) return;
  window._apexWidgetSnapshot = true;

  var DB_NAME = 'apex-widget';
  var DB_STORE = 'snapshot';
  var DB_KEY = 'today';

  function openDb() {
    return new Promise(function(resolve, reject){
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function(){
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = function(){ resolve(req.result); };
      req.onerror = function(){ reject(req.error); };
    });
  }

  async function writeSnapshot(snapshot) {
    try {
      var db = await openDb();
      await new Promise(function(resolve, reject){
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(snapshot, DB_KEY);
        tx.oncomplete = function(){ resolve(); };
        tx.onerror = function(){ reject(tx.error); };
      });
      db.close();
    } catch(e) { /* ignore */ }
  }

  function computeSnapshot() {
    try {
      if (typeof S === 'undefined' || !S) return null;

      var activeExam = (S.settings && S.settings.activeExam) || 'CGL';

      var daysLeft = null;
      var targets = (S.settings && Array.isArray(S.settings.exams)) ? S.settings.exams : [];
      if (typeof diffD === 'function' && typeof todayISO === 'function') {
        var future = targets.filter(function(x){
          return x && x.date && diffD(x.date, todayISO()) >= 0;
        });
        if (future.length) {
          future.sort(function(a,b){
            return diffD(a.date, todayISO()) - diffD(b.date, todayISO());
          });
          daysLeft = diffD(future[0].date, todayISO());
        }
      }

      var today = null;
      var syl = Array.isArray(S.syllabus) ? S.syllabus : [];
      if (syl.length && typeof window.computeTopicPriority === 'function') {
        var ranked = syl
          .map(function(t){
            return { t: t, p: window.computeTopicPriority(t, activeExam) || 0 };
          })
          .filter(function(x){ return x.t && x.t.topic; })
          .sort(function(a,b){ return b.p - a.p; });
        if (ranked.length) today = ranked[0].t;
      }

      var dueCount = 0;
      var todayStr = (typeof todayISO === 'function')
        ? todayISO()
        : new Date().toISOString().slice(0,10);
      var sessions = Array.isArray(S.sessions) ? S.sessions : [];
      sessions.forEach(function(s){
        if (!s) return;
        if (s.nextReview && s.nextReview <= todayStr) dueCount++;
      });

      var streak = 0;
      if (typeof window.streakCount === 'function') {
        try { streak = window.streakCount() || 0; } catch(e){}
      }

      var subjectLine = '';
      if (today) {
        subjectLine = (today.subject || '') +
          (today.status ? ' · ' + today.status : '');
      }

      var daysLeftBadge = '';
      if (daysLeft != null) {
        daysLeftBadge = daysLeft === 0 ? 'today' : daysLeft + 'd left';
      }

      return {
        updatedAt: new Date().toISOString(),
        activeExam: activeExam,
        topic: today ? today.topic : 'Open Apex',
        subjectLine: subjectLine || 'no topics yet',
        dueCount: String(dueCount),
        streak: String(streak),
        daysLeft: daysLeft,
        daysLeftBadge: daysLeftBadge
      };
    } catch(e) {
      console.warn('[apex-widget] compute failed', e);
      return null;
    }
  }

  async function refresh() {
    var snap = computeSnapshot();
    if (!snap) return;
    await writeSnapshot(snap);
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'apex-widget-refresh' });
      }
    } catch(e){}
  }

  window.apexWidgetSnapshot = {
    refresh: refresh,
    compute: computeSnapshot
  };

  var _t = null;
  window.apexWidgetSnapshot.debouncedRefresh = function(){
    if (_t) clearTimeout(_t);
    _t = setTimeout(function(){ _t = null; refresh(); }, 3000);
  };

  setTimeout(refresh, 1500);
  setTimeout(refresh, 5000);

  document.addEventListener('visibilitychange', function(){
    if (!document.hidden) refresh();
  });

  (function hookRerender(){
    if (typeof window.rerender !== 'function') { setTimeout(hookRerender, 300); return; }
    if (window._apexRerenderWidgetHooked) return;
    window._apexRerenderWidgetHooked = true;
    var orig = window.rerender;
    window.rerender = function(){
      var r = orig.apply(this, arguments);
      window.apexWidgetSnapshot.debouncedRefresh();
      return r;
    };
  })();
})();
