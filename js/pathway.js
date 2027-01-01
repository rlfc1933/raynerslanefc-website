// Native details keep every story available without the enhanced reader.
(() => {
  'use strict';
  const main = document.querySelector('.pw');
  const find = selector => main.querySelector(selector);
  const people = Array.from(main.querySelectorAll('.pw-player'));
  const dialog = find('.pw-dialog');
  const search = find('#pw-search');
  const filters = Array.from(main.querySelectorAll('[data-filter]'));
  const empty = find('.pw-empty');
  const copy = find('#pw-copy');
  const page = find('.pw-page');
  const byId = new Map(people.map(p => [p.id, p]));
  const normal = text => text.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '').replaceAll('&',' and ').replace(/[^a-z0-9]+/g,' ').trim();
  const index = people.map(p => normal(p.textContent + ' ' + p.id));
  const notes = {
    all:'Choose a player for their story and match records.',
    after:'Players who made the step into full-time or overseas league football after the Lane.',
    pro:'Players who signed professional terms or played senior football for professional clubs.',
    academy:'Players with a background in a professional club’s youth system.',
    development:'Players from non-league academies and development teams.',
    education:'College and education teams compete separately from professional club academies.'
  };
  let group = 'all', current, source, returnFocus, previousHash = '', copyTimer;
  function filter() {
    const terms = normal(search.value).split(' ');
    let count = 0;
    people.forEach((p,i) => {
      p.hidden = (group !== 'all' && group !== p.dataset.group) || !terms.every(t => index[i].includes(t));
      if (!p.hidden) count++;
    });
    for (const b of filters) b.setAttribute('aria-pressed', String(b.dataset.filter === group));
    find('#pw-note').textContent = notes[group] + ' Studio portraits are AI recreations. Match photographs are credited in the profiles.';
    find('#pw-count').textContent = count;
    find('.pw-status').textContent = count + (count === 1 ? ' player' : ' players');
    empty.hidden = !!count;
  }
  search.closest('label').hidden = false;
  find('.pw-filters').hidden = false;
  search.addEventListener('input',filter);
  filters.forEach(b => b.addEventListener('click', () => { group = b.dataset.filter; filter(); }));
  empty.querySelector('button').addEventListener('click', () => {
    search.value = '';
    group = 'all';
    filter();
    search.focus();
  });
  filter();
  if (typeof dialog.showModal !== 'function') return;

  function show(player) {
    current = player;
    dialog.querySelectorAll('[data-step]').forEach(b => { b.disabled = source.length < 2; });
    const visual = document.createElement('div');
    visual.className = 'pw-visual';
    const picture = player.querySelector('.pw-face,.pw-type').cloneNode(true);
    if (picture.tagName === 'IMG') {
      picture.loading = 'eager';
      const label = document.createElement('small');
      label.textContent = picture.dataset.credit || 'AI-recreated portrait';
      visual.append(picture,label);
    } else visual.append(picture);
    const content = document.createElement('div');
    content.className = 'pw-copy';
    const heading = document.createElement('h2');
    heading.id = 'pw-who';
    heading.textContent = player.querySelector('.pw-name').textContent;
    content.append(heading,player.querySelector('.pw-bio').cloneNode(true));
    page.replaceChildren(visual,content);
    clearTimeout(copyTimer);
    copy.textContent = 'Copy profile link';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function address(id, method) {
    try { history[method](history.state,'', location.pathname + location.search + id); }
    catch { /* Sandboxed file previews can disable History API. */ }
  }
  function open(event,player,all) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnFocus = event.currentTarget;
    previousHash = location.hash;
    source = all ? people : people.filter(p => !p.hidden);
    address('#'+player.id,'pushState');
    show(player);
  }
  function move(step) {
    if (!source || source.length < 2) return;
    const target = source[(source.indexOf(current) + step + source.length) % source.length];
    address('#'+target.id,'replaceState');
    show(target);
  }
  function close() {
    if (byId.has(location.hash.slice(1))) address(previousHash, 'replaceState');
    dialog.close();
    returnFocus?.focus({preventScroll:true});
  }
  function navigate() {
    const person = byId.get(location.hash.slice(1));
    if (person) {
      source = people;
      returnFocus = person.querySelector('summary');
      previousHash = '';
      show(person);
    } else if (dialog.open) dialog.close();
  }
  people.forEach(p => p.querySelector('summary').addEventListener('click',e => open(e,p,false)));
  main.querySelectorAll('.pw-panel').forEach(a => a.addEventListener('click',e => open(e,byId.get(a.hash.slice(1)),true)));
  find('.pw-close').addEventListener('click',close);
  dialog.addEventListener('cancel',e => {e.preventDefault(); close();});
  dialog.addEventListener('click',e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      move(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click',() => move(Number(b.dataset.step))));
  copy.addEventListener('click', async () => {
    const url = (location.protocol === 'https:' ? location.origin + location.pathname : document.querySelector('link[rel=canonical]').href) + '#' + current.id;
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Link copied';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {copy.textContent = 'Copy profile link';},2000);
    } catch { window.prompt('Copy this profile link',url); }
  });
  window.addEventListener('hashchange',navigate);
  navigate();
})();
