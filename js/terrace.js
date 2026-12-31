// Native scrolling remains available for touch, keyboard and no-script users.
(function () {
  'use strict';
  document.querySelectorAll('#kl-run, #kl-squad').forEach(function (rail) {
    const head = rail.previousElementSibling;
    const controls = document.createElement('div');
    controls.className = 'terrace-controls';
    const name = rail.id === 'kl-run' ? 'matches' : 'players';
    const buttons = [-1, 1].map(function (dir) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', (dir < 0 ? 'Previous ' : 'More ') + name);
      b.setAttribute('aria-controls', rail.id);
      b.innerHTML = '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M1 10H29M20 1l9 9-9 9"/></svg>';
      b.onclick = function () {
        const step = rail.children[1] ? rail.children[1].offsetLeft - rail.children[0].offsetLeft : rail.clientWidth;
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-reduce-motion');
        rail.scrollBy({left: dir * (step || rail.clientWidth), behavior: reduced ? 'instant' : 'smooth'});
      };
      controls.appendChild(b);
      return b;
    });
    function update() {
      const end = rail.scrollWidth - rail.clientWidth;
      controls.hidden = end < 2;
      buttons[0].disabled = rail.scrollLeft <= 1;
      buttons[1].disabled = rail.scrollLeft >= end - 1;
    }
    head.appendChild(controls);
    rail.addEventListener('scroll', update, {passive:true});
    new MutationObserver(update).observe(rail, {childList:true});
    if (window.ResizeObserver) new ResizeObserver(update).observe(rail);
    update();
  });
})();
