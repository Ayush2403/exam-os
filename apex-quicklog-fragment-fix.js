/* ============================================================
   APEX QUICK LOG FRAGMENT FIX
   1. Preserves fragments when picking a topic from the dropdown
   2. Fixes the double-Enter requirement
   3. Adds a visual "FRAGMENT MODE" badge
   ============================================================ */
(function(){
  if (window._apexQuickLogFrag) return;
  window._apexQuickLogFrag = true;

  // 1. Fix dropdown click (Preserve fragment)
  document.addEventListener('click', function(e) {
    const topicPick = e.target.closest('[data-quicklog-pick]');
    if (!topicPick) return;
    
    // Stop the broken old handler from wiping the input
    e.preventDefault();
    e.stopImmediatePropagation();

    const inp = document.querySelector('[data-quicklog-input]');
    if (!inp) return;

    const t = topicById(topicPick.dataset.quicklogPick);
    if (!t) return;

    // Parse what the user already typed
    const parsed = quickLogParse(inp.value);
    const split = _fragmentSplit(parsed.topicText);
    
    const suffix = parsed.minutes > 0 ? " " + parsed.minutes + "m" : "";
    const fragPart = split.fragment ? ": " + split.fragment : "";

    // Reconstruct the input: "Percentage: Successive 45m "
    inp.value = t.topic + fragPart + suffix + " ";
    inp.focus();

    const box = document.querySelector('[data-quicklog-suggest]');
    if (box) { box.innerHTML = ''; box.classList.remove('on'); }
  }, true); // Capture phase ensures this runs first

  // 2. Fix Enter key (Selects suggestion instead of submitting)
  document.addEventListener('keydown', function(e) {
    const inp = e.target.closest('[data-quicklog-input]');
    if (!inp) return;

    if (e.key === 'Enter') {
      const box = document.querySelector('[data-quicklog-suggest]');
      if (box && box.classList.contains('on')) {
        const items = box.querySelectorAll('.ql-sug-item');
        if (items.length > 0) {
          e.preventDefault();
          e.stopImmediatePropagation();
          
          // Pick the highlighted item or the first one
          const target = box.querySelector('.ql-sug-item.hl') || items[0];
          target.click(); 
          return;
        }
      }
    }
  }, true);

  // 3. Visual Badge when typing a fragment
  document.addEventListener('input', function(e) {
    const inp = e.target.closest('[data-quicklog-input]');
    if (!inp) return;
    
    let badge = document.getElementById('ql-frag-badge');
    
    if (inp.value.includes(':')) {
      if (!badge) {
        badge = document.createElement('span');
        badge.id = 'ql-frag-badge';
        badge.style.cssText = 'font-size:9px;background:rgba(167,139,250,.15);color:#C4B5FD;padding:2px 6px;border-radius:4px;margin-left:6px;font-family:JetBrains Mono,monospace;font-weight:700;letter-spacing:.1em;border:1px solid rgba(167,139,250,.3)';
        badge.textContent = 'FRAGMENT MODE';
        inp.parentNode.appendChild(badge);
      }
    } else if (badge) {
      badge.remove();
    }
  });

  console.log('[apex-quicklog-frag] installed');
})();