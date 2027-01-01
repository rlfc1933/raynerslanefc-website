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
  const index = people.map(p => normal([p.id,'.pw-name','.pw-route','.pw-affiliation','.pw-bio p','.pw-meta','.pw-aliases']
    .map((value,i)=>i ? p.querySelector(value)?.textContent : value).join(' ')));
  const notes = {
    all:'Choose a player for their story, Lane career and season records.',
    after:'Players who made the step into full-time or overseas league football after the Lane.',
    pro:'Players who signed professional terms or played senior football for professional clubs.',
    academy:'Players with a background in a professional club’s youth system.',
    development:'Players from non-league academies and development teams.',
    trials:'Invitations to train or play on trial. A trial alone does not establish a signing.',
    rep:'Players selected for a county or representative team.',
    education:'College and education teams compete separately from professional club academies.'
  };
  let group = 'all', current, source, returnFocus, previousHash = '', copyTimer, changePhoto;
  function filter() {
    const terms = normal(search.value).split(' ');
    let count = 0;
    people.forEach((p,i) => {
      p.hidden = (group !== 'all' && group !== p.dataset.group) || !terms.every(t => index[i].includes(t));
      if (!p.hidden) count++;
    });
    for (const b of filters) b.setAttribute('aria-pressed', String(b.dataset.filter === group));
    find('#pw-note').textContent = notes[group] + ' Swipe a card’s photo for the originals.';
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

  // Fragments are invisible to preview crawlers. Keep legacy # links
  // working, and put the active player in the URL sent to the server.
  const listing = Array.from(document.head.querySelectorAll(
    'title,link[rel="canonical"],link[hreflang],meta[property^="og:"],meta[name^="twitter:"],meta[name="description"]'
  ), el => {
    const prop = el.tagName === 'TITLE' ? 'textContent' : el.tagName === 'LINK' ? 'href' : 'content';
    return {el,prop,value:el.dataset.listing || el[prop]};
  });
  function resetMetadata() {
    for (const {el,prop,value} of listing) el[prop] = value;
  }
  function profileURL(id) {
    return 'https://raynerslanefc.co.uk/pathway.html?player=' + encodeURIComponent(id);
  }
  function profileMetadata(player) {
    const canonical = profileURL(player.id);
    // Keep the exact server copy when opening a shared link directly.
    if (document.querySelector('link[rel="canonical"]')?.href === canonical) return;
    const name = player.querySelector('.pw-name').textContent.trim();
    const image = 'https://raynerslanefc.co.uk/img/share/pathway/' + player.id + '.jpg';
    window.setPageSEO?.({canonical,image,ogType:'profile',title:name+' | The Lane Pathway | Rayners Lane FC',
      description:player.querySelector('.pw-bio p').textContent});
    for (const {el} of listing) {
      if (el.hreflang) el.href = canonical;
      if (el.matches('[property="og:image:secure_url"]')) el.content = image;
      if (el.matches('[property="og:image:alt"],[name="twitter:image:alt"]')) el.content = name + ' · The Lane Pathway';
    }
  }

  function element(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function playerCard(player) {
    const visual = element('div','pw-visual');
    const intro = element('div','pw-intro');
    const heading = element('h2','pw-title');
    heading.id = 'pw-who';
    const name = player.querySelector('.pw-name');
    heading.append(name.firstElementChild.cloneNode(true),' ',element('span','pw-last',name.lastChild.textContent.trim()));
    const label = element('div','pw-club');
    const crest = element('img','pw-crest');
    crest.src = 'img/badge.png';
    crest.alt = '';
    label.append(crest,element('span','', 'Rayners Lane FC'));
    label.lastChild.append(player.querySelector('.pw-meta').cloneNode(true));
    intro.append(label,heading,element('div','pw-route',player.querySelector('.pw-route').textContent));
    const portrait = player.querySelector('.pw-face').cloneNode(true);
    portrait.loading = 'eager';
    portrait.draggable = false;
    visual.append(portrait,intro);

    const photos = Array.from(player.querySelectorAll('.pw-archive-photos [data-src]'));
    const total = photos.length+1;
    const strip = element('div','pw-strip');
    const credit = element('div','pw-source');
    credit.setAttribute('aria-live','polite');
    credit.setAttribute('aria-atomic','true');
    strip.append(credit);
    const position = element('span','pw-position');
    const original = player.querySelector('.pw-records a[href*="flickr.com"]');
    let slide = 0, down;
    function draw(step) {
      slide = (slide + step + total) % total;
      const photo = photos[slide-1];
      visual.querySelector('.pw-original')?.remove();
      visual.classList.toggle('is-archive', !!photo);
      portrait.hidden = !!photo;
      credit.replaceChildren();
      const count = (slide+1)+' / '+total;
      position.textContent = count;
      credit.append(element('span','pw-status','Image '+count+'. '));
      if (!photo) {
        if (original) {
          const link = original.cloneNode(false);
          link.textContent = portrait.dataset.credit;
          credit.append(link);
        }
        return;
      }
      const image = element('img','pw-original');
      image.alt = photo.dataset.alt;
      image.draggable = false;
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error',()=>{
        if (image.isConnected) {
          image.remove();
          visual.classList.remove('is-archive');
          portrait.hidden = false;
          credit.prepend('Photo unavailable · ');
        }
      });
      image.src = photo.dataset.src;
      visual.append(image);
      credit.append(...photo.cloneNode(true).childNodes);
      if (photo.querySelectorAll('a').length > 1) credit.append(' · WebP');
    }
    changePhoto = null;
    if (photos.length) {
      changePhoto = draw;
      visual.classList.add('pw-swipe');
      const controls = element('div','pw-photo-nav');
      function button(step) {
        const btn = element('button','pw-photo-step');
        btn.type = 'button';
        btn.setAttribute('aria-label', step<0 ? 'Previous photo' : 'Next photo');
        btn.append(dialog.querySelector('[data-step] svg').cloneNode(true));
        btn.addEventListener('click',()=>draw(step));
        return btn;
      }
      controls.append(button(-1),position,button(1));
      strip.append(controls);
      visual.append(element('span','pw-hint','Swipe photos'));
      visual.addEventListener('pointerdown',e=>{
        if (!e.isPrimary || e.button !== 0) {down = null;return;}
        down = {x:e.clientX, y:e.clientY};
        visual.setPointerCapture(e.pointerId);
      });
      visual.addEventListener('pointercancel',()=>{down = null;});
      visual.addEventListener('pointerup',e=>{
        if (!down || !e.isPrimary) return;
        const dx = e.clientX-down.x, dy = e.clientY-down.y;
        down = null;
        if (Math.abs(dx)>36 && Math.abs(dx)>Math.abs(dy)*1.4) draw(dx>0 ? -1 : 1);
      });
    }
    draw(0);
    const content = player.querySelector('.pw-bio').cloneNode(true);
    content.querySelector('.pw-meta').remove();
    content.querySelector('.pw-archive-photos')?.remove();
    const stats = content.querySelector('.pw-record');
    const story = element('h3','pw-story','Player story');
    content.prepend(story);
    page.replaceChildren(visual,strip);
    if (stats) page.append(stats);
    page.append(content);
  }

  function fitName() {
    for (const line of page.querySelectorAll('.pw-title span')) {
      line.style.fontSize = '';
      if (line.scrollWidth > line.clientWidth && line.clientWidth) {
        line.style.fontSize = Math.floor(parseFloat(getComputedStyle(line).fontSize)*(line.clientWidth-4)/line.scrollWidth)+'px';
      }
    }
  }
  new ResizeObserver(fitName).observe(page);
  document.fonts?.ready.then(fitName);
  function show(player) {
    current = player;
    profileMetadata(player);
    dialog.querySelectorAll('[data-step]').forEach(b => { b.disabled = source.length < 2; });
    playerCard(player);
    clearTimeout(copyTimer);
    copy.textContent = 'Copy profile link';
    if (!dialog.open) dialog.showModal();
    fitName();
    dialog.scrollTop = 0;
  }
  function address(hash, method) {
    const u = new URL(location.href);
    const id = hash.slice(1);
    if (byId.has(id)) u.searchParams.set('player',id);
    else u.searchParams.delete('player');
    u.hash = hash;
    try { history[method](history.state,'',u); }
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
    address(previousHash, 'replaceState');
    resetMetadata();
    dialog.close();
    returnFocus?.focus({preventScroll:true});
  }
  function navigate() {
    const person = byId.get(location.hash.slice(1)) || byId.get(new URL(location.href).searchParams.get('player'));
    if (person) {
      if (dialog.open && current === person) return;
      source = people;
      returnFocus = person.querySelector('summary');
      previousHash = '';
      show(person);
    } else if (dialog.open) {
      resetMetadata();
      dialog.close();
      returnFocus?.focus({preventScroll:true});
    }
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
      const direction = e.key === 'ArrowLeft' ? -1 : 1;
      if (changePhoto && !e.shiftKey && !e.target.closest('[data-step]')) changePhoto(direction);
      else move(direction);
    }
  });
  dialog.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click',() => move(Number(b.dataset.step))));
  copy.addEventListener('click', async () => {
    const url = profileURL(current.id);
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = 'Link copied';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {copy.textContent = 'Copy profile link';},2000);
    } catch { window.prompt('Copy this profile link',url); }
  });
  window.addEventListener('hashchange',navigate);
  window.addEventListener('popstate',navigate);
  navigate();
})();
