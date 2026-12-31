/* APEX WIDGET SNAPSHOT v2 */
(function(){
  'use strict';
  if (window._apexWidgetSnapshot) return;
  window._apexWidgetSnapshot = true;

  var DB_NAME = 'apex-widget';
  var DB_STORE = 'snapshot';
  var DB_KEY = 'today';
  var GROUP_ID = 'group.com.apex.examos';
  var WIDGET_ID = 'default';

  function openDb() {
    return new Promise(function(resolve, reject){
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function(){
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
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
    } catch(e) {}
  }

  function computeSnapshot() {
    var fallback = {
      updatedAt: new Date().toISOString(),
      activeExam: 'APEX',
      topic: 'Open Apex',
      subjectLine: 'no topics yet',
      dueCount: '0',
      streak: '0',
      daysLeft: null,
      daysLeftBadge: ''
    };
    try {
      if (typeof S === 'undefined' || !S) return fallback;

      var activeExam = (S.settings && S.settings.activeExam) || 'CGL';
      var daysLeft = null;
      var targets = (S.settings && Array.isArray(S.settings.exams)) ? S.settings.exams : [];
      if (typeof diffD === 'function' && typeof todayISO === 'function') {
        var future = targets.filter(function(x){
          return x && x.date && diffD(x.date, todayISO()) >= 0;
        });
        if (future.length) {
          future.sort(function(a,b){ return diffD(a.date, todayISO()) - diffD(b.date, todayISO()); });
          daysLeft = diffD(future[0].date, todayISO());
        }
      }

      var today = null;
      var syl = Array.isArray(S.syllabus) ? S.syllabus : [];
      if (syl.length && typeof window.computeTopicPriority === 'function') {
        var ranked = syl.map(function(t){
          return { t: t, p: window.computeTopicPriority(t, activeExam) || 0 };
        }).filter(function(x){ return x.t && x.t.topic; })
          .sort(function(a,b){ return b.p - a.p; });
        if (ranked.length) today = ranked[0].t;
      }

      var dueCount = 0;
      var todayStr = (typeof todayISO === 'function') ? todayISO() : new Date().toISOString().slice(0,10);
      var sessions = Array.isArray(S.sessions) ? S.sessions : [];
      sessions.forEach(function(s){
        if (s && s.nextReview && s.nextReview <= todayStr) dueCount++;
      });

      var streak = 0;
      if (typeof window.streakCount === 'function') {
        try { streak = window.streakCount() || 0; } catch(e){}
      }

      var subjectLine = today ? ((today.subject || '') + (today.status ? ' · ' + today.status : '')) : 'no topics yet';
      var daysLeftBadge = daysLeft != null ? (daysLeft === 0 ? 'today' : daysLeft + 'd left') : '';

      return {
        updatedAt: new Date().toISOString(),
        activeExam: activeExam,
        topic: today ? today.topic : 'Open Apex',
        subjectLine: subjectLine,
        dueCount: String(dueCount),
        streak: String(streak),
        daysLeft: daysLeft,
        daysLeftBadge: daysLeftBadge
      };
    } catch(e) {
      return fallback;
    }
  }

  function buildTauriWidgetConfig(snap) {
    var topic = snap.topic || 'Open Apex';
    var subject = snap.subjectLine || 'no topics yet';
    var due = snap.dueCount || '0';
    var streak = snap.streak || '0';
    var days = snap.daysLeftBadge || '';
    var exam = snap.activeExam || 'APEX';
    var stats = 'DUE ' + due + '  |  STREAK ' + streak + (days ? '  |  ' + days.toUpperCase() : '');
    var title = 'APEX - ' + exam;

    return {
      small: {
        type: 'vstack', padding: 14, spacing: 6, background: '#0D111B',
        children: [
          { type: 'text', content: title, fontSize: 11, fontWeight: 'bold', color: '#C4B5FD' },
          { type: 'text', content: topic, fontSize: 17, fontWeight: 'bold', color: '#F5F7FB' },
          { type: 'text', content: subject, fontSize: 11, color: '#A8B2C7' },
          { type: 'text', content: stats, fontSize: 10, fontWeight: 'bold', color: '#7DD3FC' }
        ]
      },
      medium: {
        type: 'vstack', padding: 16, spacing: 8, background: '#0D111B',
        children: [
          { type: 'text', content: title, fontSize: 12, fontWeight: 'bold', color: '#C4B5FD' },
          { type: 'text', content: topic, fontSize: 20, fontWeight: 'bold', color: '#F5F7FB' },
          { type: 'text', content: subject, fontSize: 12, color: '#A8B2C7' },
          { type: 'text', content: stats, fontSize: 11, fontWeight: 'bold', color: '#7DD3FC' }
        ]
      },
      large: {
        type: 'vstack', padding: 18, spacing: 10, background: '#0D111B',
        children: [
          { type: 'text', content: title, fontSize: 13, fontWeight: 'bold', color: '#C4B5FD' },
          { type: 'text', content: topic, fontSize: 24, fontWeight: 'bold', color: '#F5F7FB' },
          { type: 'text', content: subject, fontSize: 13, color: '#A8B2C7' },
          { type: 'text', content: stats, fontSize: 12, fontWeight: 'bold', color: '#7DD3FC' }
        ]
      }
    };
  }

  async function pushTauriWidget(snap) {
    try {
      if (!window.__TAURI__ || !window.__TAURI__.core) return;
      var config = buildTauriWidgetConfig(snap);
      console.log('[apex-widget] pushing config to Tauri', snap);
      await window.__TAURI__.core.invoke('plugin:widgets|set_widget_config', {
        config: config,
        group: GROUP_ID,
        widgetId: WIDGET_ID
      });
      try {
        await window.__TAURI__.core.invoke('plugin:widgets|reload_all_timelines');
      } catch(e2) {}
    } catch(e) {
      console.error('[apex-widget] tauri push failed', e);
    }
  }

  async function refresh() {
    var snap = computeSnapshot();
    await writeSnapshot(snap);
    await pushTauriWidget(snap);
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'apex-widget-refresh' });
      }
    } catch(e){}
  }

  window.apexWidgetSnapshot = {
    refresh: refresh,
    compute: computeSnapshot,
    buildTauriWidgetConfig: buildTauriWidgetConfig,
    debouncedRefresh: function(){
      if (window._apexWdgT) clearTimeout(window._apexWdgT);
      window._apexWdgT = setTimeout(function(){ window._apexWdgT = null; refresh(); }, 1000);
    }
  };

  setTimeout(refresh, 500);
  setTimeout(refresh, 1500);
  setTimeout(refresh, 4000);
  setTimeout(refresh, 8000);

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
