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


  function buildTauriWidgetConfig(snap) {
    var topic = snap.topic || 'Open Apex';
    var subject = snap.subjectLine || '';
    var due = snap.dueCount || '0';
    var streak = snap.streak || '0';
    var days = snap.daysLeftBadge || '';
    var exam = snap.activeExam || 'APEX';

    var base = [
      { type: 'text', content: 'APEX · ' + exam, textStyle: 'caption', fontWeight: 'bold', color: '#C4B5FD' },
      { type: 'text', content: topic, textStyle: 'title3', fontWeight: 'bold', color: 'label', lineLimit: 2 },
      { type: 'text', content: subject, textStyle: 'footnote', color: 'secondaryLabel', lineLimit: 1 }
    ];
    var stats = [
      { type: 'hstack', spacing: 10, children: [
        { type: 'vstack', spacing: 2, children: [
          { type: 'text', content: 'DUE', textStyle: 'caption2', color: 'secondaryLabel' },
          { type: 'text', content: due, textStyle: 'title3', fontWeight: 'bold', color: 'label' }
        ]},
        { type: 'vstack', spacing: 2, children: [
          { type: 'text', content: 'STREAK', textStyle: 'caption2', color: 'secondaryLabel' },
          { type: 'text', content: streak, textStyle: 'title3', fontWeight: 'bold', color: 'label' }
        ]},
        { type: 'vstack', spacing: 2, children: [
          { type: 'text', content: 'LEFT', textStyle: 'caption2', color: 'secondaryLabel' },
          { type: 'text', content: days, textStyle: 'title3', fontWeight: 'bold', color: 'label' }
        ]}
      ]}
    ];

    function box(children) {
      return {
        type: 'vstack', padding: 14, spacing: 6, cornerRadius: 16,
        background: { light: '#F5F3FF', dark: '#0B1020' },
        children: children
      };
    }

    return {
      small: box(base.concat(stats)),
      medium: box([{ type: 'hstack', spacing: 10, children: [
        { type: 'vstack', spacing: 4, children: base },
        { type: 'vstack', spacing: 4, children: stats }
      ]}]),
      large: box([{ type: 'hstack', spacing: 14, children: [
        { type: 'vstack', spacing: 6, children: base },
        { type: 'vstack', spacing: 6, children: stats }
      ]}])
    };
  }

  async function pushTauriWidget(snap) {
    try {
      if (!window.__TAURI__ || !window.__TAURI__.core) return;
      var config = buildTauriWidgetConfig(snap);
      await window.__TAURI__.core.invoke('plugin:widgets|set_widget_config', {
        config: config,
        group: 'group.com.apex.examos',
        widgetId: 'default'
      });
    } catch(e) {
      console.warn('[apex-widget] tauri push failed', e);
    }
  }

  async function refresh() {
    var snap = computeSnapshot();
    if (!snap) return;
    await writeSnapshot(snap);
    if (window.__TAURI__ && window.__TAURI__.core) {
      await pushTauriWidget(snap);
    }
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
