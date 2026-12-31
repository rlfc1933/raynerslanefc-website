/* Private programme sign-ups. Keep the personal token and rows in memory
   only while this panel is open, independent of the shared HQ identity. */
(function () {
  'use strict';
  const el = name => document.getElementById('gd-' + name);
  const login = el('login'), fixture = el('fixture'), results = el('results');
  const controls = el('controls'), status = el('status');
  const uk = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' });
  const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Europe/London' });
  let token = '', rows = [], revision = 0, timer;

  // A busy match desk can face the crowd. Reveal one address at a time.
  let hideEmail = () => {};
  function privateEmail(value) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gd-email hq-row__n';
    let hold, timeout, armed = false, shown = false, ignoreTap = false;
    function hide() {
      clearTimeout(hold);
      clearTimeout(timeout);
      armed = shown = false;
      button.textContent = 'Show email';
      button.setAttribute?.('aria-pressed','false');
    }
    function reveal() {
      hide();
      shown = true;
      button.textContent = value;
      button.setAttribute?.('aria-pressed','true');
      timeout = setTimeout(hide,15000);
    }
    function focus() {
      if (hideEmail !== hide) hideEmail();
      hideEmail = hide;
    }
    button.onpointerdown = e => {
      if (e.button !== 0) return;
      ignoreTap = false;
      focus();
      button.setPointerCapture?.(e.pointerId);
      hold = setTimeout(() => {ignoreTap = true; reveal();},450);
    };
    button.onpointerup = () => {clearTimeout(hold); if (ignoreTap) hide();};
    button.onblur = button.onpointercancel = hide;
    button.onclick = e => {
      if (ignoreTap && e.detail) {ignoreTap = false; return;}
      focus();
      if (shown) return hide();
      if (armed) return reveal();
      armed = true;
      button.textContent = 'Confirm reveal';
      timeout = setTimeout(hide,4000);
    };
    hide();
    return button;
  }

  function clearRows() {
    hideEmail(); hideEmail = () => {};
    rows = [];
    controls.hidden = true;
    el('summary').textContent = '';
    el('search').value = el('filter').value = '';
    results.replaceChildren();
  }

  function busy(name, active) {
    const button = el(name);
    if (active) button.setAttribute?.('aria-busy','true');
    else button.removeAttribute?.('aria-busy');
    button.textContent = name === 'submit' ? (active ? 'Checking…' : 'View sign-ups') : (active ? 'Loading…' : 'Refresh');
  }

  function lock(message) {
    busy('submit', false);
    busy('refresh', false);
    ++revision; // Discard late network responses after leaving or locking HQ.
    clearTimeout(timer);
    clearRows();
    token = '';
    login.reset();
    login.hidden = !fixture.value;
    status.textContent = message;
    el('submit').disabled = el('refresh').disabled = fixture.disabled = false;
  }

  function render() {
    hideEmail(); hideEmail = () => {};
    const q = el('search').value.trim().toLowerCase(), filter = el('filter').value;
    const fragment = document.createDocumentFragment();
    let count = 0;
    rows.forEach(row => {
      if (filter && (row.updates ? 'pending' : 'only') !== filter) return;
      if (!(row.name + ' ' + row.email).toLowerCase().includes(q)) return;
      const li = document.createElement('li'), contact = document.createElement('div');
      li.className = 'hq-row';
      contact.className = 'hq-row__l';
      contact.textContent = row.name;
      contact.append(privateEmail(row.email));
      const details = document.createElement('div');
      details.className = 'hq-row__l';
      details.textContent = row.updates ? 'Pending verification' : 'Programme only';
      const time = document.createElement('span');
      time.className = 'hq-row__n';
      const date = new Date(row.time);
      time.textContent = Number.isFinite(+date) ? uk.format(date) + ' UK' : 'Time unavailable';
      details.append(time);
      li.append(contact, details);
      fragment.append(li);
      ++count;
    });
    results.replaceChildren(fragment);
    status.textContent = !rows.length ? 'No sign-ups yet for this fixture.'
      : count ? 'Showing ' + count + ' of ' + rows.length : 'No sign-ups match your filters.';
  }

  async function load() {
    if (!token || !fixture.value) return;
    const id = ++revision;
    clearRows();
    status.textContent = 'Loading sign-ups…';
    busy('refresh', true);
    el('refresh').disabled = true;
    try {
      const r = await fetch('/.netlify/functions/game-day-signups?staff=1&fixtureId=' + encodeURIComponent(fixture.value),
        { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      if (id !== revision) return;
      if (r.status === 403) return lock('This staff role cannot view supporter details. Ask the chairman to check your access.');
      if (r.status === 401) return lock('Please sign in again to view the list.');
      if (!r.ok) throw Error();
      const data = await r.json();
      if (id !== revision) return;
      if (!Array.isArray(data.signups)) throw Error();
      rows = data.signups;
      const requested = rows.filter(row => row.updates).length;
      const plural = n => n === 1 ? '' : 's';
      el('summary').textContent = rows.length + ' unique sign-up' + plural(rows.length) + ' · ' +
        requested + ' email request' + plural(requested) + ' · ' + (rows.length - requested) + ' programme only';
      controls.hidden = false;
      render();
    } catch (_) {
      if (id === revision) lock('Could not load sign-ups. Check your connection and try again.');
    } finally {
      if (id === revision) { busy('refresh', false); el('refresh').disabled = false; }
    }
  }

  // Mint an existing personal md-session without replacing the identity used
  // elsewhere on a shared tablet. Permissions are checked by the list API.
  login.onsubmit = async event => {
    event.preventDefault();
    if (!window.PIN || !fixture.value || el('submit').disabled) return;
    const id = ++revision;
    const body = JSON.stringify({ pin: window.PIN, username: el('user').value.trim(), password: el('pass').value });
    el('pass').value = '';
    el('submit').disabled = el('refresh').disabled = fixture.disabled = true;
    busy('submit', true);
    status.textContent = 'Checking your access…';
    try {
      const r = await fetch('/.netlify/functions/md-session', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body
      });
      const data = await r.json();
      if (id !== revision) return;
      if (!r.ok || !data.ok || !data.token || data.auth !== 'custom') {
        return lock(r.status >= 500 ? 'Staff sign-in is unavailable. Try again later.' : 'Sign in with your personal staff username and password.');
      }
      busy('submit', false);
      token = data.token;
      login.reset();
      login.hidden = true;
      el('submit').disabled = fixture.disabled = false;
      timer = setTimeout(() => lock('List locked for privacy. Sign in again to continue.'), 10 * 60 * 1000);
      await load();
    } catch (_) {
      if (id === revision) lock('Staff sign-in is unavailable. Check your connection and try again.');
    }
  };

  async function open() {
    const previous = fixture.value;
    fixture.replaceChildren();
    lock('Loading programme editions…');
    const id = revision;
    busy('refresh', true);
    el('refresh').disabled = true;
    try {
      const response = await fetch('/data/game-day-editions.json', { cache: 'no-store' });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id !== revision) return;
      data.editions.slice().sort((a,b) => b.date.localeCompare(a.date)).forEach(e => {
        fixture.add(new Option(day.format(new Date(e.date)) + ' · ' + e.opponent, e.fixtureId));
      });
      if (previous && data.editions.some(e => e.fixtureId === previous)) fixture.value = previous;
      lock(fixture.value ? '' : 'No programme editions available.');
    } catch (_) {
      if (id === revision) lock('Could not load programme editions. Tap Refresh to retry.');
    }
  }

  el('search').oninput = el('filter').onchange = render;
  el('refresh').onclick = () => token ? load() : open();
  fixture.onchange = load;
  el('hide').onclick = () => lock('List locked.');
  window.HQGameDay = { open, close: () => lock('') };
  window.addEventListener('pagehide', window.HQGameDay.close);
  window.addEventListener('blur', () => hideEmail());
  if (document.getElementById('panel-gamedaysignups')?.classList?.contains('on')) open();
})();
