/* Rayners Lane FC - Squad Page */
document.addEventListener('DOMContentLoaded', loadSquad);

var SHEET = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR1-egjqN8gi8QpgL5-oGC_hMSzH5MzC5fFYL0ZxoTxT9dyb4YAGOPx9m9KT3pUtI2oCBUJ4ptRX9qz/pub?output=csv';
var POS_ORDER = ['Goalkeeper','Defender','Midfielder','Forward','Position pending'];
var POS_COLOUR = {Goalkeeper:'#1A5C32',Defender:'#1A3A6E',Midfielder:'#6B3A1F',Forward:'#8B0000'};
async function loadSquad() {
  try {
    var results = await Promise.all([
      fetch('data/squad.json?t=' + Date.now()).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}),
      window.LaneSquadReview.read(),
      fetch('data/players.json?t=' + Date.now()).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;})
    ]);
    if (results[2] && Array.isArray(results[2].players)) {
      results[2].players.forEach(function(p){ _profiles[p.id] = p; });
    }
    var players = window.LaneSquadReview.merge(results[0], results[1]).map(window.LaneSquadReview.withPortrait);
    if (players.length) { renderSquad(players); var fallback=document.getElementById('matchday-fallback'); if(fallback) fallback.hidden=true; }
  } catch(e) { /* dated static match sheet remains visible */ }
}

function csvToPlayers(csv) {
  var lines = csv.trim().split('\n');
  var out = [];
  for (var i = 1; i < lines.length; i++) {
    var c = lines[i].split(',');
    if (!c[1]) continue;
    out.push({
      number: parseInt(c[0])||0,
      name: c[1].trim().replace(/"/g,''),
      position: c[2].trim().replace(/"/g,''),
      apps: parseInt(c[3])||0,
      goals: parseInt(c[4])||0,
      bio: (c[6]||'').trim().replace(/"/g,''),
    });
  }
  return out;
}

function renderSquad(players) {
  var grid = document.getElementById('squad-grid');
  if (!grid) return;
  grid.innerHTML = '';

  var strip = document.querySelector('.sq-strip');
  if (strip) {
    strip.replaceChildren();
    players.filter(function(p){return p.photo;}).slice(0,3).forEach(function(p) {
      var img = new Image();
      img.alt = '';
      img.addEventListener('error', function(){ img.remove(); });
      img.src = p.photo;
      strip.appendChild(img);
    });
  }
  _refreshStats = [];
  if (players.some(function(p) { return p.matchdayPeriod; }) === false) {
    var scope = document.querySelector('.sq-period');
    if (scope) scope.textContent = 'First-team squad. Shirt artwork may use illustrative numbers.';
    var sheets = document.querySelector('.sq-list .story-sources');
    if (sheets) sheets.hidden = true;
  }
  var byPos = {};
  POS_ORDER.forEach(function(p) { byPos[p] = []; });
  players.forEach(function(p) {
    var pos = p.position || p.pos || 'Position pending';
    if (!byPos[pos]) byPos[pos] = [];
    byPos[pos].push(p);
  });

  // Only offer positions supported by the current match sheets.
  document.querySelectorAll('.sq-filter .filter-tab[data-pos]').forEach(function(tab) {
    var key = tab.dataset.pos;
    tab.hidden = key !== 'all' && !POS_ORDER.some(function (pos) {
      return pos.toLowerCase() === key && byPos[pos].length;
    });
  });

  POS_ORDER.forEach(function(pos) {
    var group = byPos[pos];
    if (!group || !group.length) return;

    var section = document.createElement('section');
    section.className = 'squad-group';
    section.setAttribute('data-pos', String(pos).toLowerCase()); // for the position filter
    var hid = 'sq-h-' + String(pos).toLowerCase().replace(/\s+/g, '-');
    section.setAttribute('aria-labelledby', hid);

    // The group is headed by how many there are, set big: a count, not a rank.
    var label = document.createElement('h2');
    label.className = 'squad-group-label';
    label.id = hid;
    label.innerHTML = '<span class="squad-group-label__n" data-kl-count="' + group.length + '">' + group.length + '</span> <span class="squad-group-label__t">' + (pos === 'Position pending' ? 'Other players' : pos + 's') + '</span>';
    section.appendChild(label);

    var row = document.createElement('ol');
    row.className = 'squad-row';

    group.forEach(function(p) {
      var name = p.name || 'TBC';
      var num  = Number(p.number || p.no) > 0 ? String(p.number || p.no) : '';
      var role = p.role || (pos === 'Position pending' ? 'First team' : pos);
      // The roster's own id, which is what the registry is keyed on. Deriving
      // one from the name breaks on apostrophes and hyphens and would quietly
      // detach a player from his record.
      var id   = p.id || ('player-' + name.toLowerCase().replace(/\s+/g, '-'));

      var li = document.createElement('li');
      li.className = 'squad-row__item';
      var card = document.createElement('a');
      card.href = 'player.html?id=' + encodeURIComponent(id);
      card.setAttribute('aria-haspopup', 'dialog');
      card.className = 'player-card';
      card.setAttribute('data-pos', String(pos).toLowerCase());
      // Open a profile pop-up instead of navigating (link still works if JS off)
      card.addEventListener('click', function(ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return; // new-tab clicks still navigate
        ev.preventDefault();
        openPlayerModal(id, Object.assign({}, p, { name: name, number: num, position: pos }));
      });

      var imgWrap = document.createElement('div');
      imgWrap.className = 'player-card__img';
      window.showPlayerPortrait(imgWrap, p.photo || (_profiles[id] || {}).photo, 'grid', p);

      card.appendChild(imgWrap);
      if (num) {
        var numEl = document.createElement('span');
        numEl.className = 'player-card__num';
        numEl.setAttribute('aria-hidden', 'true');
        numEl.textContent = num;
        card.appendChild(numEl);
      }

      var parts = name.split(/\s+/);
      var nameEl = document.createElement('span');
      nameEl.className = 'player-card__name';
      nameEl.innerHTML = (parts.length > 1 ? '<span class="player-card__first">' + pmEsc(parts[0]) + '</span> ' : '') +
        '<span class="player-card__last">' + pmEsc(parts.length > 1 ? parts.slice(1).join(' ') : name) + '</span>';

      var posEl = document.createElement('span');
      posEl.className = 'player-card__pos';
      posEl.textContent = role + (p.matchdayPeriod === 'earlier' && p.lastNamed ? ' · Named ' + p.lastNamed : '') + (num ? ' · No. ' + num : '');

      card.appendChild(nameEl);
      card.appendChild(posEl);
      if (window.LaneRecord) {
        var totals = document.createElement('span');
        totals.className = 'player-card__totals';
        card.appendChild(totals);
        var refresh = function() {
          showCardStats(totals, Object.assign({}, p, _profiles[id], {id: id}));
        };
        _refreshStats.push(refresh);
        refresh();
      }
      li.appendChild(card);
      // Only offer a flip when a published match story backs it up.
      var moment = (window.LaneMoments || {})[id];
      if (moment && Array.isArray(moment)) {
        var flip = document.createElement('button');
        var story = document.createElement('div');
        var stamp = document.createElement('strong'), text = document.createElement('p');
        var link = document.createElement('a');
        flip.type = 'button';
        flip.className = 'sq-turn';
        story.className = 'sq-back';
        stamp.textContent = moment[0];
        text.textContent = moment[2];
        link.href = 'player.html?id=' + encodeURIComponent(id);
        link.textContent = 'Read the profile →';
        story.append(stamp,text,link);
        li.append(story,flip);
        function turn(show) {
          card.hidden = show;
          story.hidden = !show;
          flip.textContent = show ? 'Back to portrait' : moment[0] + ' · Match story';
          flip.setAttribute('aria-expanded',String(show));
          flip.setAttribute('aria-label',flip.textContent + ' · ' + name);
        }
        turn(false);
        flip.addEventListener('click',function(){
          var show = story.hidden;
          turn(show);
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('a11y-reduce-motion')) {
            (show ? story : card).animate?.([{transform:'perspective(800px) rotateY('+(show?75:-75)+'deg)'},{transform:'none'}],{duration:330,easing:'ease-out'});
          }
        });
      }
      row.appendChild(li);
    });

    section.appendChild(row);
    grid.appendChild(section);
  });
}

/* ── PLAYER PROFILE POP-UP ── */
var _profiles = Object.create(null);
var _openPlayer = null;
var _returnTo = null;
// GATE 7 — the club's computed record, keyed by the same player id the roster
// uses. The roster stays data/players.json; this only adds what the matches say.
var _record = {};
var _refreshStats = [];
function showCardStats(el, player) {
  var profile = window.LaneRecord.profile(player, _record[player.id]);
  var stats = profile.stats;
  var period = profile.isSnapshot
    ? (stats.recentOnly ? '3 home games · 12–28 Dec' : (profile.isFA ? 'FA · 2026/27 · to 28 Dec' : '2026/27 · to 28 Dec'))
    : 'Club record';
  if (!stats && (player.apps > 0 || player.goals > 0)) {
    stats = {appearances: player.apps || null, goals: player.goals || null};
  }
  el.replaceChildren();
  el.hidden = !stats;
  if (!stats) return;
  var caption = document.createElement('small');
  caption.textContent = period;
  el.appendChild(caption);
  function cell(label, value) {
    var cell = document.createElement('span');
    var number = document.createElement('b');
    number.textContent = window.LaneRecord.stat(value);
    cell.append(number, label);
    el.appendChild(cell);
  }
  cell('Apps', stats.appearances);
  cell('Starts', stats.starts);
  cell('Subs', window.LaneRecord.subApps(stats));
  cell('Goals', stats.goals);
}
(function(){
  if (window.LaneRecord) {
    window.LaneRecord.season().then(function (m) {
      _record = m || {};
      _refreshStats.forEach(function(refresh) { refresh(); });
      // The card can open before the live record arrives. Refresh only its
      // text and totals, leaving the dialog and its navigation in place.
      if (_openPlayer && _record[_openPlayer.id]) {
        document.getElementById('pm-profile').innerHTML = pmProfile(_openPlayer);
      }
    });
  }
  // inject modal styles + container once
  var st = document.createElement('style');
  st.textContent =
    '.pm-overlay{position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;z-index:99999!important;background:rgba(8,8,8,.9);display:none;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity var(--dur-base,.24s) var(--ease-out,ease)}' +
    '.pm-overlay.on{display:flex!important;opacity:1}' +
    '.pm-card{position:relative;width:100%;max-width:460px;max-height:92vh;overflow:auto;background:#0E0E0E;border-top:4px solid var(--yellow);border-radius:0;transform:translateY(12px);transition:transform var(--dur-base,.24s) var(--ease-out,ease)}' +
    '.pm-overlay.on .pm-card{transform:none}' +
    '.pm-hero{position:relative;display:flex;gap:18px;align-items:flex-end;padding:24px 24px 20px;border-bottom:1px solid rgba(245,243,237,.14);overflow:hidden}' +
    '.pm-photo{width:112px;flex:0 0 112px;aspect-ratio:3/4;height:auto;object-fit:cover;object-position:center 20%;background:#141414;position:relative;z-index:1;display:block}' +
    '.pm-num{position:absolute;top:-6px;right:60px;font-family:var(--font-display);font-size:120px;color:var(--yellow);line-height:1;z-index:0;font-variant-numeric:tabular-nums}' +
    '.pm-id{position:relative;z-index:1;min-width:0;overflow-wrap:anywhere;padding-right:28px}' +
    '.pm-pos{display:block;font-family:var(--font-body);font-size:13px;font-weight:800;color:var(--yellow);margin-bottom:6px}' +
    '.pm-name{font-family:var(--font-display);font-size:44px;text-transform:uppercase;color:var(--white);line-height:.88}' +
    '.pm-nat{font-family:var(--font-body);font-size:13px;font-weight:600;color:#AAAAAA;margin-top:8px}' +
    '.pm-body{padding:20px 24px 26px}' +
    '.pm-nick{font-family:var(--font-body);font-weight:800;font-size:15px;color:var(--yellow);margin-bottom:12px}' +
    '.pm-bio{font-family:var(--font-body);font-size:15px;color:var(--white);line-height:1.65}' +
    '.pm-note{font-family:var(--font-body);font-size:12px;line-height:1.7;color:#bbb;margin:12px 0 0}.pm-note a{color:var(--yellow);text-decoration:underline;text-underline-offset:3px}' +
    '.pm-stats{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;margin-top:18px;border-top:1px solid rgba(245,243,237,.14)}' +
    '.pm-stat{padding:14px 4px 0 10px;border-right:1px solid rgba(245,243,237,.14)}.pm-stat:first-child{padding-left:0}.pm-stat:last-child{border-right:0}' +
    '.pm-stat b{display:block;font-family:var(--font-display);font-weight:400;font-size:44px;color:var(--white);line-height:.9;font-variant-numeric:tabular-nums}' +
    '.pm-stat span{font-family:var(--font-body);font-size:12px;font-weight:700;color:#AAAAAA}' +
    '.pm-close{position:absolute;top:10px;right:10px;z-index:3;width:44px;height:44px;border-radius:var(--r-sm);background:#080808;border:1px solid rgba(245,243,237,.3);color:var(--white);font-size:22px;cursor:pointer;line-height:1}' +
    '.pm-close:focus-visible,.pm-card a:focus-visible{outline:3px solid var(--yellow);outline-offset:2px}' +
    '.pm-full{display:inline-flex;align-items:center;min-height:44px;margin-top:12px;font-family:var(--font-body);font-size:14px;font-weight:800;color:var(--white);text-decoration:underline;text-decoration-color:var(--yellow);text-decoration-thickness:2px;text-underline-offset:5px}' +
    '@media (max-width:480px){.pm-hero{gap:12px;padding:24px 16px 16px}.pm-id{padding:32px 0 0}.pm-name{font-size:clamp(28px,8vw,38px)}.pm-photo{width:22vw;flex-basis:22vw}.pm-body{padding:18px 16px}}' +
    '@media (prefers-reduced-motion: reduce){.pm-overlay,.pm-card{transition:none}}';
  document.head.appendChild(st);
  var ov = document.createElement('div');
  ov.className = 'pm-overlay'; ov.id = 'pm-overlay';
  ov.innerHTML = '<div class="pm-card" id="pm-card" role="dialog" aria-modal="true" aria-labelledby="pm-name"></div>';
  ov.addEventListener('click', function(e){ if (e.target === ov) closePlayerModal(); });
  document.addEventListener('keydown', function(e){
    if (!_openPlayer) return;
    if (e.key === 'Escape') closePlayerModal();
    if (e.key === 'Tab') {
      var first = ov.querySelector('.pm-close'), last = ov.querySelector('.pm-full');
      if (document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
  });
  document.addEventListener('DOMContentLoaded', function(){ document.body.appendChild(ov); });
})();

function pmEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function pmProfile(p) {
  var profile = window.LaneRecord ? window.LaneRecord.profile(p, _record[p.id]) : {bio: p.bio};
  var rec = profile.stats;
  var cells = [];
  function add(value, label) {
    cells.push('<div class="pm-stat"><b>' + pmEsc(value == null ? '–' : value) + '</b><span>' + label + '</span></div>');
  }
  if (rec) {
    add(rec.appearances, 'Apps');
    add(rec.goals, 'Goals');
    var mins = window.LaneRecord.minutes(rec);
    if (mins != null) add(mins, 'Minutes');
    else add(rec.starts, 'Starts');
    var subs = window.LaneRecord.subApps(rec);
    if (subs != null) add(subs, 'Sub apps');
  } else if (p.apps > 0 || p.goals > 0 || p.assists > 0) {
    // Zero in a hand-maintained roster can mean the field was never filled in.
    add(p.apps > 0 ? p.apps : null, 'Apps');
    add(p.goals > 0 ? p.goals : null, 'Goals');
    add(p.assists > 0 ? p.assists : null, 'Assists');
  }
  if (p.number > 0) add(p.number, 'Squad No');
  var stats = cells.length ? '<div class="pm-stats">' + cells.join('') + '</div>' : '';
  var credits = profile.note ? '<p class="pm-note">' + pmEsc(profile.note) + '<br>' +
    profile.sources.map(function(source) {
      return '<a href="' + pmEsc(source.url) + '">' + pmEsc(source.label) + '</a>';
    }).join(' · ') + '</p>' : '';
  if (p.portraitReference) {
    credits += '<p class="pm-note">AI portrait · Photo reference from <a href="' +
      pmEsc(p.portraitReference.url) + '">' + pmEsc(p.portraitReference.label) + '</a></p>';
  }
  return (profile.bio ? '<div class="pm-bio">' + pmEsc(profile.bio) + '</div>' : '') +
    (profile.isSnapshot ? stats + credits : credits + stats);
}

function closePlayerModal() {
  document.getElementById('pm-overlay').classList.remove('on');
  document.body.style.overflow = '';
  _openPlayer = null;
  if (_returnTo) _returnTo.focus();
  _returnTo = null;
}

function openPlayerModal(id, basic) {
  var club = _profiles[id] || {};
  var p = Object.assign({}, basic, club, {id: id, bio: club.bio || basic.bio || ''});
  var name = basic.name || p.name || 'TBC';
  var pos = p.position || basic.position || '';
  if (pos === 'Position pending') pos = 'First team';
  // Match sheets do not establish a permanent squad number.
  p.number = basic.matchdayPeriod ? '' : (Number(p.number) > 0 ? p.number : basic.number || '');
  var photo = basic.photo || p.photo || '';
  var role = p.role || basic.role || '';
  var age = p.age || basic.age || '';
  _returnTo = document.activeElement;
  _openPlayer = p;
  var card = document.getElementById('pm-card');
  card.innerHTML =
    '<button class="pm-close" onclick="closePlayerModal()" aria-label="Close">&times;</button>' +
    '<div class="pm-hero">' +
      (p.number ? '<div class="pm-num">'+pmEsc(p.number)+'</div>' : '') +
      '<div class="pm-photo"></div>' +
      '<div class="pm-id">' +
        (pos ? '<span class="pm-pos">'+pmEsc(pos)+'</span>' : '') +
        '<div class="pm-name" id="pm-name">'+pmEsc(name)+'</div>' +
        ((role || age) ? '<div class="pm-nat">'+pmEsc([role, age ? 'Age '+age : ''].filter(Boolean).join(' · '))+'</div>' : '') +
        (p.nationality ? '<div class="pm-nat">'+pmEsc(p.nationality)+'</div>' : '') +
      '</div>' +
    '</div>' +
    '<div class="pm-body">' +
      (p.nickname ? '<div class="pm-nick">"'+pmEsc(p.nickname)+'"</div>' : '') +
      '<div id="pm-profile">' + pmProfile(p) + '</div>' +
      '<a class="pm-full" href="player.html?id=' + encodeURIComponent(id) + '">View full profile &rarr;</a>' +
    '</div>';
  window.showPlayerPortrait(card.querySelector('.pm-photo'), photo, 'popup', Object.assign({}, p, {name: name}));
  document.getElementById('pm-overlay').classList.add('on');
  document.body.style.overflow = 'hidden';
  card.scrollTop = 0;
  card.querySelector('.pm-close').focus();
}
