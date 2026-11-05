/* ============================================================
   APEX QUICK LOG UX FIX
   Stops the dropdown from instantly submitting the log.
   Instead, it fills the input so you can add duration/fragments.
   ============================================================ */
(function(){
  if (window._apexQuickLogFix) return;
  window._apexQuickLogFix = true;

  // Use capture phase to beat the old listeners in index.html
  document.addEventListener('click', function(e) {
    
    // 1. Handle Topic Pick
    const topicPick = e.target.closest('[data-quicklog-pick]');
    if (topicPick) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();

      const inp = document.querySelector('[data-quicklog-input]');
      if (!inp) return;

      const t = topicById(topicPick.dataset.quicklogPick);
      if (!t) return;

      // Parse what they already typed
      const parsed = quickLogParse(inp.value);
      const split = _fragmentSplit(parsed.topicText);
      
      let suffix = "";
      if (parsed.minutes > 0) {
          suffix = " " + parsed.minutes + "m";
      }
      
      let fragPart = "";
      if (split && split.fragment) {
          fragPart = ": " + split.fragment;
      }

      // Fill the input: "TopicName: fragment 45m "
      inp.value = t.topic + fragPart + suffix + " ";
      inp.focus();

      // Close the dropdown
      const box = document.querySelector('[data-quicklog-suggest]');
      if (box) { box.innerHTML = ''; box.classList.remove('on'); }
      return;
    }
  }, true); // True = capture phase

  // 2. Handle Enter key to select suggestion instead of submitting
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
          const target = box.querySelector('.ql-sug-item.hl') || items[0];
          target.click(); 
          return;
        }
      }
    }
  }, true);

  console.log('[apex-quicklog-fix] installed');
})();
