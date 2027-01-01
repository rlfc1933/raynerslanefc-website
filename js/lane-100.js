/* ════════════════════════════════════════════════════════════════════════
   THE LANE 100 — page behaviour (lane-100.html).
   · Joining posts to submit-form (type 'lane100'). The supporter number shown
     afterwards is the one the database assigned to that sign-up, nothing else.
   · The wall lists only supporters who asked to be on it.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var EP = '/.netlify/functions/lane-100';
  var CLUB = 'info@raynerslanefc.co.uk';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function refreshWall() {
    var el = $('l100-wall');
    if (!el) return;
    fetch(EP, { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        wall(el, d && d.ok === true && Array.isArray(d.wall) ? d.wall : null);
      })
      .catch(function () { wall(el, null); });
  }

  function wall(el, names) {
    if (!names) { el.innerHTML = '<li class="l100w__empty">The wall can&rsquo;t be loaded right now.</li>'; return; }
    if (!names.length) {
      el.innerHTML = '<li class="l100w__empty">Choose to share your name when you join The Lane 100 and we&rsquo;ll add it here.</li>';
      return;
    }
    names.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'en-GB'); });
    el.innerHTML = names.map(function (m) {
      return '<li><span class="l100w__name">' + esc(m.name) + '</span>' +
        (m.town ? '<span class="l100w__town">' + esc(m.town) + '</span>' : '') + '</li>';
    }).join('');
  }

  var ERR = {
    'already-joined': 'That email is already one of The Lane 100. If you&rsquo;ve lost your number, email <a href="mailto:' + CLUB + '">' + CLUB + '</a>.',
    'full': 'The Lane 100 is full. The free <a href="fan-zone.html">Lane Card</a> is still open to everyone.',
    'consent-required': 'Please tick the box to say the club may keep your details for The Lane 100.',
    'email-required': 'Please add your email so the club can recognise you.',
    'rate': 'Too many tries from this connection. Please wait a minute and try again.',
  };

  function join(form) {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var btn = form.querySelector('button[type=submit]'), label = btn.innerHTML;
    var err = form.querySelector('.l100f__err');
    btn.disabled = true; btn.innerHTML = 'Joining&hellip;'; err.hidden = true;
    var p = { type: 'lane100', source_page: location.pathname, _elapsed: Date.now() - (window.laneFormStart || Date.now()) };
    new FormData(form).forEach(function (v, k) { p[k] = v; });
    fetch('/.netlify/functions/submit-form', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        if (d && d.ok && d.number) return done(form, p, d.number);
        if (d && d.ok) return done(form, p, null);   // accepted, but no number came back: say nothing we don't know
        fail(d && ERR[d.error]);
      })
      .catch(function () { fail(); });
    function fail(html) {
      btn.disabled = false; btn.innerHTML = label;
      err.innerHTML = html || 'Sorry, that didn&rsquo;t go through and nothing was saved. Please try again, or email <a href="mailto:' + CLUB + '">' + CLUB + '</a>.';
      err.hidden = false;
    }
  }

  function done(form, p, no) {
    var first = String(p.name || '').trim().split(' ')[0];
    var box = document.createElement('div');
    box.className = 'l100f__done'; box.setAttribute('role', 'status'); box.tabIndex = -1;
    box.innerHTML = no
      ? '<p class="l100f__you">You&rsquo;re in' + (first ? ', ' + esc(first) : '') + '.</p>' +
        '<p class="l100f__no">No. <span data-l100-number>' + esc(no) + '</span></p>' +
        '<p class="l100f__p">Keep your Lane 100 supporter number safe. ' +
        (p.show_on_wall ? 'Your first name and initial will appear on the wall below.' : 'You chose not to appear on the public wall, and you won&rsquo;t.') + '</p>' +
        '<p class="l100f__p">Next: <a href="matchday.html">plan a visit to Tithe Farm</a> and bring someone with you.</p>'
      : '<p class="l100f__you">Thanks' + (first ? ', ' + esc(first) : '') + '.</p><p class="l100f__p">The club has your details.</p>';
    form.replaceWith(box);
    box.focus();
    refreshWall();
  }

  function boot() {
    var form = $('l100-form');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); join(form); });
    refreshWall();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
