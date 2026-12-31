/* ════════════════════════════════════════════════════════════════════════
   LANE MOTION — the site's scroll-driven storytelling (GSAP + ScrollTrigger).
   DESIGN.md §5 and impeccable/animate: motion explains; it never decorates
   and never hides information. Everything here:
     · is skipped under prefers-reduced-motion or the a11y panel's
       reduce-motion switch (GSAP is not even downloaded), and is reverted
       to the static page if either is switched on after load;
     · starts from content that is already visible — if this file fails,
       nothing is missing;
     · loads GSAP after first paint, only on a page that has something for it.

   Motion thesis (Kit Launch, 2026/27):
     FOCAL   Home: the title card pushes in as you leave it, and "The run"
             glides through the results you have just scrolled past to land
             on the next match — the season, in one gesture.
     FLOW    Between pages: cross-document View Transitions (css/kl.css). The
             nav holds still; only the page changes.
     CARRY   Inside pages: the title card's photograph pushes in the same way,
             so every page opens like the homepage does.
     READ    The chairman's line inks in at reading pace (scrubbed to scroll).
     HAND    The Lane Card turns square to you as its section arrives — the
             card being handed over.
     TALLY   Big statistics marked data-kl-count tally up once, from zero, the
             first time they are seen. The real number is in the HTML.
     HISTORY A yellow line fills the timeline's spine; each year lights as
             you reach it — "where am I in the club's story".
     BOARD   The partner board settles once as it arrives.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() {
    return !!(mq && mq.matches) || document.documentElement.classList.contains('a11y-reduce-motion');
  }
  var hasTimeline = !!document.getElementById('tl-list');
  var hasBoard = !!document.querySelector('.ptr-grid');
  var hasHero = !!document.querySelector('.kl-hero');
  var hasPh = !!document.querySelector('.kl-ph .kl-ph__media, .kl-ph .lane-weave');
  var hasRun = !!document.getElementById('kl-run');
  var hasVoice = !!document.querySelector('.kl-voice__q');
  var hasCard = !!document.getElementById('kl-lanecard');
  var hasCount = !!document.querySelector('[data-kl-count]');
  var hasGate = !!document.querySelector('.lane-gate__photo');
  if (!hasTimeline && !hasBoard && !hasHero && !hasPh && !hasRun && !hasVoice && !hasCard && !hasCount && !hasGate) return;

  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }

  // After first paint: GSAP must never compete with the page or match info.
  function afterPaint(fn) {
    if (document.readyState === 'complete') return setTimeout(fn, 0);
    window.addEventListener('load', function () { setTimeout(fn, 0); }, { once: true });
  }

  // Every tween lives in ONE gsap.context, so switching motion off — by the
  // system setting or the site's accessibility panel, at any time — reverts
  // every element to its static, CSS-defined state (not a frozen mid-scroll
  // frame), and switching it back on rebuilds from that state.
  var gsapP = null, ctx = null, restore = [];
  function engine() {
    if (!gsapP) gsapP = load('js/vendor/gsap-3.15.0.min.js')
      .then(function () { return load('js/vendor/ScrollTrigger-3.15.0.min.js'); })
      .then(function () {
        if (!window.gsap || !window.ScrollTrigger) throw new Error('no gsap');
        window.gsap.registerPlugin(window.ScrollTrigger);
        return window.gsap;
      });
    return gsapP;
  }
  function start() {
    if (ctx || reduced()) return;
    engine().then(function (gsap) {
      if (ctx || reduced()) return;
      ctx = gsap.context(function () {
        if (hasTimeline) timeline(gsap);
        if (hasBoard) board(gsap);
        if (hasHero) hero(gsap);
        if (hasPh) pageTitle(gsap);
        if (hasGate) gate(gsap);
        if (hasRun) runRail(gsap);
        if (hasVoice) voice(gsap);
        if (hasCard) laneCard(gsap);
        if (hasCount) tally(gsap);
      });
    }).catch(function () { /* no motion is a fine outcome */ });
  }
  function stop() {
    if (ctx) { ctx.revert(); ctx = null; }
    restore.splice(0).forEach(function (f) { f(); });
  }
  function sync() { if (reduced()) stop(); else start(); }
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); }
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  afterPaint(sync);

  function timeline(gsap) {
    var list = document.getElementById('tl-list');
    function build() {
      var items = list.querySelectorAll('.tl-item'); if (!items.length) return false;
      var host = list.closest('.timeline') || list;
      host.style.position = 'relative';
      var line = document.createElement('div');
      line.className = 'tl-progress'; line.setAttribute('aria-hidden', 'true');
      host.appendChild(line);
      gsap.fromTo(line, { scaleY: 0 }, { scaleY: 1, ease: 'none', transformOrigin: 'top center',
        scrollTrigger: { trigger: list, start: 'top 60%', end: 'bottom 60%', scrub: 0.4 } });
      items.forEach(function (it) {
        window.ScrollTrigger.create({ trigger: it, start: 'top 60%', toggleClass: { targets: it, className: 'is-reached' } });
      });
      return true;
    }
    if (!build()) {
      var mo = new MutationObserver(function () { if (build()) mo.disconnect(); });
      mo.observe(list, { childList: true });
    }
  }

  // FABRIC — the title card is three real layers: the woven sash, the
  // photograph of Tithe Farm, and the club's name. Leaving it, they part
  // gently: the photograph pushes in, the sash slides along its own line
  // and the name lifts away. Small distances, scrubbed, nothing pinned.
  // Each tween owns a different element (the <img> inside each layer), so
  // nothing here competes with the CSS entrance on the name's lines.
  function hero(gsap) {
    var sec = document.querySelector('.kl-hero');
    var media = sec.querySelector('.kl-hero__media');
    var photo = sec.querySelector('.lane-hero__photo img'), weave = sec.querySelector('.lane-hero__weave img');
    var word = sec.querySelector('.kl-hero__word');
    var tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: 0.4 } });
    if (media) tl.fromTo(media, { scale: 1 }, { scale: 1.12, ease: 'none' }, 0);
    if (photo) tl.fromTo(photo, { scale: 1.02, yPercent: 0 }, { scale: 1.1, yPercent: 4, ease: 'none' }, 0);
    if (weave) tl.fromTo(weave, { xPercent: 0, yPercent: 0 }, { xPercent: -3, yPercent: 6, ease: 'none' }, 0);
    if (word) tl.fromTo(word, { yPercent: 0 }, { yPercent: -14, ease: 'none' }, 0);
  }

  // GROUND — the photograph above "Next at Tithe Farm" drifts a few percent
  // inside its frame while the heading over its edge stays put: depth from
  // two layers, not a moving page.
  function gate(gsap) {
    gsap.utils.toArray('.lane-gate__photo img').forEach(function (img) {
      gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: 'none',
        scrollTrigger: { trigger: img.parentNode, start: 'top bottom', end: 'bottom top', scrub: 0.5 } });
    });
  }

  // CARRY — every inside page's photograph pushes in as you leave its title.
  function pageTitle(gsap) {
    gsap.utils.toArray('.kl-ph').forEach(function (sec) {
      var media = sec.querySelector('.kl-ph__media'), weave = sec.querySelector('.lane-weave img');
      if (!media && !weave) return;
      var title = sec.querySelector('.kl-ph__title');
      var tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: 0.4 } });
      if (media) tl.fromTo(media, { scale: 1 }, { scale: 1.1, ease: 'none' }, 0);
      if (weave) tl.fromTo(weave, { xPercent: 0 }, { xPercent: -4, ease: 'none' }, 0);
      if (title) tl.fromTo(title, { yPercent: 0 }, { yPercent: -14, ease: 'none' }, 0);
    });
  }

  // FOCAL — the run: arrive at the start of the results and glide to "Next".
  // js/home.js has already parked the rail on the next match (that is the
  // no-motion end state); this replays the journey once, the first time the
  // rail comes into view, and stops the instant the visitor touches it.
  function runRail(gsap) {
    var rail = document.getElementById('kl-run');
    var done = false;
    function arm() {
      if (done || !rail.querySelector('.is-next')) return false;
      done = true;
      var target = rail.scrollLeft;
      if (target < 40) return true;              // nothing behind us to travel through
      var st = { x: 0 }, tween = null;
      window.ScrollTrigger.create({ trigger: rail, start: 'top 80%', once: true, onEnter: function () {
        rail.scrollLeft = 0;
        tween = gsap.to(st, { x: target, duration: 1.1, ease: 'power3.inOut', delay: 0.15,
          onUpdate: function () { rail.scrollLeft = st.x; } });
      } });
      ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(function (ev) {
        rail.addEventListener(ev, function () { if (tween) { tween.kill(); tween = null; } }, { passive: true, once: true });
      });
      return true;
    }
    if (!arm()) {
      var mo = new MutationObserver(function () { requestAnimationFrame(function () { if (arm()) mo.disconnect(); }); });
      mo.observe(rail, { childList: true });
    }
  }

  // READ — the chairman's line inks in as you read it. Words stay real text;
  // only their opacity is scrubbed, from legible-dim to full.
  function voice(gsap) {
    var q = document.querySelector('.kl-voice__q');
    var words = gsap.utils.toArray(q.querySelectorAll('.kl-w'));
    if (!words.length) (function wrap(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (w) {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            var sp = document.createElement('span'); sp.className = 'kl-w'; sp.textContent = w; words.push(sp); frag.appendChild(sp);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1) wrap(n);
      });
    })(q);
    if (!words.length) return;
    gsap.fromTo(words, { opacity: 0.22 }, { opacity: 1, ease: 'none', stagger: 0.1,
      scrollTrigger: { trigger: q, start: 'top 82%', end: 'bottom 45%', scrub: 0.3 } });
  }

  // HAND — the Lane Card squares up to you as its section arrives.
  function laneCard(gsap) {
    var card = document.getElementById('kl-lanecard');
    gsap.fromTo(card, { rotate: -7, yPercent: 10 }, { rotate: -2, yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: card.closest('section') || card, start: 'top 85%', end: 'center 55%', scrub: 0.5 } });
  }

  // TALLY — numbers that were counted, counted once.
  function tally(gsap) {
    gsap.utils.toArray('[data-kl-count]').forEach(function (el) {
      var end = parseFloat(el.getAttribute('data-kl-count'));
      if (!isFinite(end) || end <= 0) return;
      var final = el.textContent, dec = (String(end).split('.')[1] || '').length, o = { v: 0 };
      window.ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: function () {
        gsap.to(o, { v: end, duration: Math.min(1.2, 0.5 + end / 400), ease: 'power2.out',
          onUpdate: function () { el.textContent = final.replace(String(end), o.v.toFixed(dec)); },
          onComplete: function () { el.textContent = final; } });
      } });
      restore.push(function () { el.textContent = final; });
    });
  }

  function board(gsap) {
    var cards = gsap.utils.toArray('.ptr-grid .ptr-card');
    if (!cards.length) return;
    gsap.from(cards, { opacity: 0.001, y: 10, duration: 0.42, ease: 'power3.out', stagger: 0.05,
      scrollTrigger: { trigger: '.ptr-grid', start: 'top 85%', once: true },
      clearProps: 'opacity,transform' });
  }
})();

// Each route ends with a single relevant onward journey. All hrefs are
// ordinary club links. No animation library is required to navigate.
(function () {
  const page=(location.pathname.split('/').pop()||'index').replace(/\.html$/,'');
  const next={
    'fixtures':['Going to a home game?','Plan the walk to Tithe Farm','matchday'],
    'matchday':['Before you leave','Pick a fixture','fixtures'],
    'news':['From the touchline','Meet the squad','squad'],
    'news-article':['More from Tithe Farm','Back to the newsroom','news'],
    'squad':['See them play','Find the next fixture','fixtures'],
    'player':['Team sheet','Meet the rest of the squad','squad'],
    'about':['From 1933 to today','Follow the club’s history','history'],
    'history':['The next chapter','Get involved at the Lane','volunteer'],
    'fan-zone':['On the terraces','Find a home game','fixtures'],
    'membership':['Matchday','Get your Lane Card','fan-zone'],
    'season-tickets':['Before kick-off','Plan your first visit','matchday'],
    'programmes':['Beyond the back page','Catch up on results','fixtures'],
    'trials':['First team','See the squad','squad'],
    'match-centre':['Across the season','All fixtures and results','fixtures'],
    'shop':['Behind the kit','Meet our kit partner','acerbis'],
    'acerbis':['Club colours','Visit the shop','shop'],
    'volunteer':['Getting here','Explore Tithe Farm','matchday'],
    'gallery':['The stories behind the pictures','Club news','news'],
    'media':['Press enquiries','Contact the club','contact'],
    'investment':['Partnership enquiries','Talk to the club','contact'],
    'innovation':['Matchday technology','Explore Fan Zone','fan-zone'],
    'lane-100':['At the ground','Plan a visit','matchday'],
    'contact':['Visiting the club?','Getting to Tithe Farm','matchday']
  }[page];
  const end=document.getElementById('footer-placeholder') || document.querySelector('footer.footer');
  if(next && end && !document.querySelector('.lane-endpaper,.rl-rail')){
    const rail=document.createElement('a');
    rail.className='rl-rail';
    rail.href=next[2]+'.html';
    rail.innerHTML='<span><small>'+next[0]+'</small><strong>'+next[1]+'</strong></span><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 28 27 5M6 5h21v21"/></svg>';
    end.before(rail);
  }
  const header=document.querySelector('.kl-ph');
  if (!header) return;
  header.dataset.edition=page;
  const badge='<img src="/img/badge-512.png" alt="" width="512" height="512">';
  const art={
    membership:'<div class="lane-pass">'+badge+'<small>RAYNERS LANE FC</small><strong>Member</strong><i>THE LANE &nbsp; / &nbsp; HA2</i></div>',
    volunteer:'<div class="lane-pass crew">'+badge+'<small>TITHE FARM</small><strong>Volunteer</strong><i>MATCHDAY &nbsp; / &nbsp; CREW</i></div>',
    policies:'<div class="lane-book">'+badge+'<b>Club<br>policies</b><small>RAYNERS LANE FC</small></div>',
    innovation:'<svg class="lane-board" viewBox="0 0 420 330" stroke="currentColor" stroke-width="3" fill="none"><g transform="translate(30 80) skewY(-9)"><path d="M0 0H352V212H0ZM176 0V212M0 54H56V158H0M352 54H296V158H352"/><circle cx="176" cy="106" r="44"/><path d="M24 100L118 153 197 70 313 124" stroke-width="6" stroke-dasharray="8 7"/><g fill="#ffda12" stroke-width="6"><circle cx="24" cy="100" r="9"/><circle cx="118" cy="153" r="9"/><circle cx="197" cy="70" r="9"/><circle cx="313" cy="124" r="9"/></g></g></svg>',
    '404':'<div class="lane-stop">OFFSIDE</div>',

    about:'<div class="station-line"><b>Rayners Lane</b><svg viewBox="0 0 320 132" fill="none" stroke="currentColor" stroke-width="7"><path d="M28 18v32q0 16 16 16h228q16 0 16 16v30"/><circle fill="#01271b" cx="28" cy="18" r="12"/><circle fill="#01271b" cx="288" cy="112" r="12"/></svg><strong>12 min walk</strong><b>Tithe Farm</b></div>',
    contact:'<div class="postmark">'+badge+'<b>HA2 0XH</b><small>151 RAYNERS LANE</small></div>',
    'season-tickets':'<div class="pass-stub">'+badge+'<strong>SEASON<br>PASS</strong><span>TITHE FARM &nbsp; / &nbsp; 26–27</span></div>',
    'lane-100':'<div class="century">'+Array.from({length:100},(_,i)=>'<span>'+String(i+1).padStart(2,'0')+'</span>').join('')+'</div>',
    'match-centre':'<div class="score-clock"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="98" stroke="currentColor" stroke-width="14" stroke-dasharray="2.4 7.863" fill="none"/><path d="M110 24v86l42 42" fill="none" stroke="white" stroke-width="3"/></svg>'+badge+'</div>',
    programmes:'<div class="issue-stack"><img src="/img/programmes/fwp-578455.jpg" width="600" height="840" alt=""></div>',
    'squad':'<svg class="chalk" viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 390V20h376v370H12ZM12 345h376M92 20v120h216V20M148 20v48h104V20M130 345a70 70 0 0 1 140 0M152 140q48 60 96 0"/><path d="M53 324Q95 239 302 229T186 96" stroke="#ffd100" stroke-width="5" stroke-dasharray="10 7"/><g fill="#ffd100" stroke="#092617" stroke-width="6"><circle cx="53" cy="324" r="16"/><circle cx="302" cy="229" r="16"/><circle cx="186" cy="96" r="16"/></g></svg>',
    history:'<div class="archive-mark">'+badge+'<span>EST. 1933</span></div>',
    shop:'<div class="kit-print"><img src="/img/terrace/home.webp" alt="" width="1200" height="1600"></div>',
    news:'<div class="masthead">'+badge+'<strong>THE LANE</strong><small>RAYNERS LANE FC &nbsp; / &nbsp; PRESS</small></div>'
  }[page];
  if(art){
    const plate=document.createElement('div');
    plate.className='rl-plate';
    plate.setAttribute('aria-hidden','true');
    plate.innerHTML=art;
    header.append(plate);
  }
})();

// Contents and form progress are derived from real headings and constraints.
(function(){
  const header=document.querySelector('.kl-ph');
  if(header && !document.querySelector('.po-index,.lane-jump,.tab-row')){
    const heads=[...document.querySelectorAll('section h2.kl-h2,section h2.st-prices__h,section h2[id]')]
      .filter(h=>!header.contains(h)&&h.getBoundingClientRect().width>12&&!h.closest('dialog,footer,details,[hidden],.sr-only')&&h.textContent.trim());
    if(heads.length>=3){
      const directory=document.createElement('details');
      directory.className='lane-index';
      directory.innerHTML='<summary><span class="index-grip" aria-hidden="true"></span>On this page <b>'+String(heads.length).padStart(2,'0')+'</b></summary><nav aria-label="On this page"></nav>';
      const nav=directory.querySelector('nav');
      heads.forEach((h,i)=>{
        if(!h.id)h.id='lane-section-'+(i+1);
        h.classList.add('indexed-heading');
        const link=document.createElement('a');
        link.href='#'+encodeURIComponent(h.id);
        link.dataset.item=String(i+1).padStart(2,'0');
        link.textContent=(h.innerText||h.textContent).replace(/\s+/g,' ').trim();
        link.addEventListener('click',e=>{
          if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
          directory.open=false;
          h.tabIndex=-1;h.focus({preventScroll:true});
        });
        nav.append(link);
      });
      header.after(directory);
    }
  }
  document.querySelectorAll('form.kf,form.mb-form,form.spon-form').forEach(form=>{
    const required=()=>[...form.elements].filter(el=>(el.required || el.id==="tr-consent") && el.willValidate && !['radio','hidden'].includes(el.type) && !el.closest('[hidden]'));
    if(required().length<2)return;
    const strip=document.createElement('div');
    strip.className='lane-completion';
    strip.innerHTML='<span>Required fields</span><progress></progress><b></b>';
    const meter=strip.querySelector('progress');
    meter.setAttribute('aria-label','Required fields completed');

    form.prepend(strip);
    function refresh(){
      const fields=required();
      meter.max=fields.length||1;
      const done=fields.filter(el=>el.type==='checkbox'?el.checked:el.validity.valid && !!el.value.trim()).length;
      meter.value=done;
      strip.lastElementChild.textContent=done+' / '+fields.length;
      strip.classList.toggle('is-ready',done===fields.length);
    }
    new MutationObserver(refresh).observe(form,{subtree:true,attributes:true,attributeFilter:['required','disabled','hidden']});
    form.addEventListener('input',refresh);
    form.addEventListener('change',refresh);
    form.addEventListener('reset',()=>requestAnimationFrame(refresh));
    window.addEventListener('pageshow',refresh);
    refresh();
  });
})();
