/* One renderer for the squad grid, quick view and profile. Shirt lettering is
   artwork only. It must never be copied into registration, stats or SEO data. */
(function (root) {
  'use strict';

  // Matchday-inspired numbers, keyed by stable player id, not squad order.
  var artwork = {
    'player-callum-miles':1, 'player-jaycob-campbell':2, 'player-daryl-bryan-samuels':3,
    'player-nathan-kpemou':4, 'player-dillon-gordan':21, 'player-alfie-campbell':6,
    'player-tobi-bolagi':7, 'player-temi-animashaun':8, 'player-verrell-george':19,
    'player-keiran-barnard-white':10, 'player-jaylen-corbin':11, 'player-brayden-bailey':12,
    'player-carl-adiku':20, 'player-nathaniel-coote':16, 'player-savas-barima':17,
    'player-seraj-talibi':18, 'player-godwin-fuma':22, 'player-ati-diamond':23,
    'player-daniel-ezeigwe-udanoh':15, 'player-badou-faye':5, 'player-shaquan-jones':9,
    'player-curtis-kiboma':14, 'player-jenyo-balogun':24, 'player-mateo-dos-reis':13
  };

  function shirtNumber(player) {
    var n = Number(player.number || player.no);
    if (Number.isInteger(n) && n > 0 && n < 100) return n;
    if (Object.hasOwn(artwork, player.id)) return artwork[player.id];
    var role = String(player.position || player.pos || '').toLowerCase();
    if (/keeper/.test(role)) return 1;
    if (/defend|back/.test(role)) return 5;
    if (/forward|striker/.test(role)) return 9;
    return 8;
  }

  function shirt(player) {
    var parts = String(player.name || '').trim().split(/\s+/);
    var surname = String(player.shirtName || (parts.length > 1 ? parts.slice(1).join(' ') : parts[0]) || 'The Lane').toUpperCase();
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 300 400');
    svg.setAttribute('class', 'lane-shirt');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    function print(value, baseline, size, width, tracking) {
      var text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', '150');
      text.setAttribute('y', baseline);
      text.setAttribute('font-size', size);
      text.setAttribute('textLength', width);
      text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      text.setAttribute('letter-spacing', tracking);
      text.textContent = value;
      svg.appendChild(text);
    }
    var number = String(shirtNumber(player));
    print(surname, 113, surname.length > 11 ? 29 : 35, Math.min(159, surname.length * 16.8 + 12), 1.6);
    print(number, 273, 200, number.length === 2 ? 130 : (number === '1' ? 54 : 69), 1);
    return svg;
  }

  function showPortrait(frame, source, context, player) {
    if (!player || typeof player === 'string') player = {name: player || ''};
    var url = String(source || '').trim();
    frame.classList.remove('portrait-pending');
    function pending() {
      frame.classList.add('portrait-pending');
      frame.replaceChildren(shirt(player));
    }
    if (!url) return pending();

    var img = document.createElement('img');
    img.alt = context === 'profile' ? player.name || '' : '';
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
