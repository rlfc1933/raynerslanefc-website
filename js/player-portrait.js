/* Shared by squad cards, the quick view and individual player pages. */
(function (root) {
  'use strict';

  function showPortrait(frame, source, context, name) {
    var url = String(source || '').trim();
    frame.classList.remove('portrait-pending');
    function pending() {
      var label = document.createElement('span');
      label.className = 'portrait-pending__label';
      label.textContent = 'Image coming soon';
      frame.classList.add('portrait-pending');
      frame.replaceChildren(label);
    }
    if (!url) return pending();

    var img = document.createElement('img');
    img.alt = context === 'profile' ? name || '' : '';
    img.width = 800;
    img.height = 1071;
    if (context === 'profile') {
      img.setAttribute('data-no-opt', '');
      img.setAttribute('fetchpriority', 'high');
    } else {
      img.decoding = 'async';
      if (context === 'grid') img.loading = 'lazy';
    }
    img.addEventListener('error', function () {
      // img.js retries the original file after a Netlify image CDN failure.
      if (img.hasAttribute('data-orig') && img.hasAttribute('srcset')) return;
      if (img.parentNode === frame) pending();
    });
    frame.replaceChildren(img);
    img.src = url;
  }
  root.showPlayerPortrait = showPortrait;
})(window);
