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
    // The ribbed slider scrubs the full season, including variable-width rails.
    const scrub=document.createElement('input');
    scrub.type='range';
    scrub.min='0';scrub.max='100';scrub.step='1';
    scrub.setAttribute('aria-label','Position in '+name);
    scrub.setAttribute('aria-controls',rail.id);
    controls.insertBefore(scrub,buttons[1]);
    function scrubbing(on){
      rail.classList.toggle('is-scrubbing',on);
    }
    scrub.addEventListener('keydown',function(e){
      if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End','PageDown','PageUp'].includes(e.key))return;
      e.preventDefault();
      const step=rail.children[1]?rail.children[1].offsetLeft-rail.children[0].offsetLeft:rail.clientWidth;
      if(e.key==='Home'||e.key==='End')rail.scrollLeft=e.key==='Home'?0:rail.scrollWidth;
      else rail.scrollLeft+=step*(['ArrowLeft','ArrowDown','PageDown'].includes(e.key)?-1:1);
    });
    scrub.addEventListener('input',function(){
      scrubbing(true);
      const end=rail.scrollWidth-rail.clientWidth;
      rail.scrollLeft=end*scrub.valueAsNumber/100;
    });
    ['change','blur','pointercancel','pointerup'].forEach(function(type){
      scrub.addEventListener(type,function(){scrubbing(false);});
    });
    function update() {
      const end = rail.scrollWidth - rail.clientWidth;
      controls.hidden = end < 2;
      const pos=end>0 ? Math.round(100*rail.scrollLeft/end) : 0;
      scrub.value=String(pos);
      scrub.style.setProperty('--fill',pos+'%');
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

// Three hand-selected covers. Changing stories never resets the match clock.
(function () {
  const hero = document.querySelector('.lane-hero');
  if (!hero) return;
  const find = sel => hero.querySelector(sel);
  const menu = find('.poster-switch'), copy = find('.poster-text');
  const original = find('.kl-hero__word'), local = find('.lane-local');
  const [main, map] = hero.querySelectorAll('.kl-hero__acts a');
  let match, chosen = false;
  function show(key) {
    hero.dataset.cover = key;
    menu.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.story === key)));
    copy.hidden = key === 'club';
    local.hidden = original.hidden = !copy.hidden;
    let place = 'Tithe Farm, 151 Rayners Lane, HA2 0XH';
    main.href = 'fixtures.html';
    main.textContent = 'Fixtures & results';
    map.href = 'matchday.html';
    map.textContent = 'Visit Tithe Farm';
    if (copy.hidden) return;
    const title = copy.querySelector('h1');
    const tag = copy.querySelector('.poster-tag');
    const time = copy.querySelector('.poster-time');
    title.replaceChildren();
    const line = (name,accent=false) => {
      const el = document.createElement(accent?'em':'span');
      el.textContent = name;
      title.appendChild(el);
    };
    if (key === 'ground') {
      tag.textContent = 'Harrow  /  HA2 0XH';
      line('Tithe'); line('Farm.',true);
      time.textContent = '151 Rayners Lane · Harrow';
      main.href = 'matchday.html';
      main.textContent = 'First visit';
    } else {
      const f = match.fixture;
      hero.dataset.venue = f.isHome ? 'home' : 'away';
      tag.textContent = (match.live?'Live now':'Next match')+'  /  '+(f.isHome?'Home':'Away');
      line(f.isHome?'Rayners Lane':f.opponent, f.isHome);
      line('v');
      line(f.isHome?f.opponent:'Rayners Lane', !f.isHome);
      const dt = new Date(f.kickoffAt);
      const fmt = o => dt.toLocaleString('en-GB',{timeZone:'Europe/London',...o});
      time.textContent = fmt({weekday:'long',day:'numeric',month:'long'})+'  /  '+
        (f.kickoffTimeConfirmed===false?'Time TBC':fmt({hour:'2-digit',minute:'2-digit'}));
      place = f.isHome ? place : f.venue;
      main.textContent = 'Match centre';
      main.href = 'match-centre.html';
      const rival = find('.rival');
      const crest = f.isHome ? f.awayCrest : f.homeCrest;
      rival.textContent = f.opponent.split(/\s+/).map(w=>w[0]).join('').slice(0,3);
      if (crest) {
        const badge = new Image();
        badge.alt = '';
        badge.onload = () => { if (f===match.fixture) rival.replaceChildren(badge); };
        badge.src = crest;
      }
    }
    if (place && !/^(tbc|away)$/i.test(place)) {
      map.href = 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(place);
      map.textContent = 'Directions';
    }
  }
  menu.hidden = false;
  menu.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (!b) return;
    chosen=true;
    show(b.dataset.story);
  });
  // A horizontal flick changes this cover only. Keep edge gestures, pinch,
  // vertical scroll and the fixture strip under native browser control.
  let contact;
  hero.addEventListener('touchstart',e=>{
    const t=e.touches[0];
    contact=e.touches.length===1 && t.clientX>24 && t.clientX<innerWidth-24 &&
      !e.target.closest('button,a,input,select,.kl-bug') ? t : null;
  },{passive:true});
  hero.addEventListener('touchcancel',()=>{contact=null},{passive:true});
  hero.addEventListener('touchend',e=>{
    const a=contact, b=e.changedTouches[0]; contact=null;
    if (!a || !b || window.visualViewport?.scale>1) return;
    const dx=a.clientX-b.clientX;
    if (Math.abs(dx)<56 || Math.abs(dx)<2*Math.abs(a.clientY-b.clientY)) return;
    const tabs=[...menu.querySelectorAll('button:not([hidden])')];
    const current=tabs.findIndex(el=>el.getAttribute('aria-pressed')==='true');
    tabs[current+Math.sign(dx)]?.click();
  },{passive:true});
  menu.addEventListener('keydown',e=>{
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
    const tabs=[...menu.querySelectorAll('button:not([hidden])')];
    const i=tabs.indexOf(e.target);
    const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:i+(e.key==='ArrowRight'?1:-1);
    if(tabs[next]){e.preventDefault();tabs[next].focus();tabs[next].click()}
  });
  document.addEventListener('lane:poster',e=>{
    const f=e.detail.fixture;
    if (!f?.opponent || !Number.isFinite(Date.parse(f.kickoffAt))) return;
    match=e.detail;
    find('[data-story=match]').hidden=false;
    if (!chosen || hero.dataset.cover==='match') show('match');
  });
})();

// Use the actual photographs. Select either shirt to study its details.
(function () {
  const book=document.getElementById('kits');
  if (!book) return;
  const photos=Array.from(book.querySelectorAll('figure'));
  const stage=document.createElement('div');
  stage.className='strip-stage';
  const buttons=document.createElement('div');
  buttons.className='strip-options';
  buttons.setAttribute('role','group');
  buttons.setAttribute('aria-label','Choose a shirt');
  const status=document.createElement('p');
  status.setAttribute('aria-live','polite');
  const cover=document.createElement('img');
  cover.loading='lazy';
  const numeral=document.createElement('b');
  numeral.setAttribute('aria-hidden','true');
  stage.append(numeral,cover);
  const copy=book.querySelector('.strip-copy');
  copy.append(buttons,status);
  book.append(stage);
  const shirts=['Home','Home keeper','Away','Away keeper'];
  function choose(i){
    const fig=photos[i>>1];
    book.dataset.shirt=i;
    cover.src=fig.querySelector('img').src;
    cover.alt=fig.querySelector('img').alt;
    numeral.textContent='0'+(i+1);
    status.textContent=shirts[i]+'  /  '+fig.querySelector('figcaption span').textContent;
    [...buttons.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
  }
  shirts.forEach((name,i)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.onclick=()=>choose(i);buttons.append(b);
  });
  photos.forEach(fig=>fig.hidden=true);
  choose(0);
})();

(function () {
  const card=document.querySelector('.kl-card__visual');
  if (!card) return;
  const b=document.createElement('button');
  b.type='button';b.className='reward-demo';
  const status=document.createElement('span');
  status.className='reward-status';
  status.setAttribute('aria-live','polite');
  const marks=card.querySelectorAll('.kl-lanecard__hearts i');
  let count=0;
  function stamp() {
    marks.forEach((heart,i)=>heart.classList.toggle('off',i>=count));
    status.textContent=count===5?'Five visits · Your sixth home game is free':count+' / 5 home visits · Card preview';
    b.textContent=count===5?'Reset preview':'Try a gate scan  +';
  }
  b.onclick=()=>{
    count=(count+1)%6;
    stamp();
    if(count===5) document.dispatchEvent(new Event('lane:reward'));
    if(!count) window.laneJoinClose?.(false);
  };
  card.append(status,b);stamp();
})();
