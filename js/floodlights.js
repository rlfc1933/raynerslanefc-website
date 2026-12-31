// A single light follows the active control. Delegation includes late HQ panels.
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const quiet = () => reduced.matches || root.classList.contains('a11y-reduce-motion');
  const actions = 'button,summary,[role=button],[role=tab],a[href],input[type=submit]';
  const blocked = ':disabled,[aria-disabled=true],[aria-busy=true],[inert],[hidden]';
  const rows = new Map([
    ['.fxc','.fxx__s'], ['.mb-col','.mb-col__btn'], ['.inv-row','.inv-row__go'],
    ['#vo-list>li[data-role]','.vo-pick'], ['.shop-row','.shop-row__go'],
    ['.nw-row','.nw-row__link'], ['.kl-run__item','button[data-card]']
  ]);
  const boxes = [...rows.keys()].join(',');
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.target.closest(actions+',input,label,textarea,select,details,[contenteditable],audio,video')) return;
    const box = event.target.closest(boxes);
    if (!box || !window.getSelection().isCollapsed) return;
    const target = box.querySelector(rows.get([...rows.keys()].find(key => box.matches(key))));
    if (!target || target.closest(blocked) || !target.getClientRects().length) return;
    target.focus({preventScroll:true});
    target.click();
  });
  let active, frame, x, y, down;
  function clear() {
    cancelAnimationFrame(frame); frame = 0;
    if (!active) return;
    active.removeAttribute('data-lit');
    for (const k of ['--lx','--ly','--lean']) active.style.removeProperty(k);
    active = null;
  }
  function draw() {
    frame = 0;
    if (!active || quiet()) return clear();
    const r = active.getBoundingClientRect();
    const dx = Math.max(0,Math.min(1,(x-r.left)/r.width));
    active.style.setProperty('--lx',dx*100+'%');
    active.style.setProperty('--ly',y-r.top+'px');
    active.style.setProperty('--lean',(dx-.5)*3+'deg');
    active.dataset.lit = '';
  }
  function track(e) {
    if (!e.isPrimary || quiet()) return;
    const hit = e.target.closest(actions+','+boxes);
    if (hit !== active) clear();
    if (!hit || hit.closest(blocked)) return;
    active = hit; x=e.clientX; y=e.clientY;
    if (!frame) frame=requestAnimationFrame(draw);
  }
  function release() {
    if (down) down.removeAttribute('data-pressure');
    down = null;
  }
  function reset() { release(); clear(); }
  document.addEventListener('pointerover',track,{passive:true});
  document.addEventListener('pointermove',track,{passive:true});
  document.addEventListener('pointerout',e=>{
    if (active && !active.contains(e.relatedTarget)) clear();
  });
  document.addEventListener('pointerdown',e=>{
    if (e.button || !e.isPrimary) return;
    release(); track(e);
    const hit=e.target.closest(actions);
    if (hit && !hit.closest(blocked)) {
      down=hit; hit.dataset.pressure='';
      if (!quiet() && e.pointerType!=='mouse') {
        hit.dataset.kick='';
        setTimeout(()=>hit.removeAttribute('data-kick'),550);
      }
    }
  },true);
  document.addEventListener('pointerup',e=>{
    if (!e.isPrimary) return;
    release(); if (e.pointerType !== 'mouse') clear();
  },true);
  document.addEventListener('pointercancel',reset,true);
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  reduced.addEventListener('change',reset);

  // Never delay navigation or hide content pending JS. Reveal each chapter once.
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries=>{
    let order=0;
    entries.forEach(({target,isIntersecting})=>{
      if (!isIntersecting) return;
      observer.unobserve(target);
      if (quiet() || target.matches(':focus-within') || !target.animate) return;
      target.animate([{opacity:.7,translate:'0 16px'},{opacity:1,translate:'0 0'}],
        {duration:380,delay:Math.min(order++,3)*55,easing:'cubic-bezier(.16,.8,.24,1)',fill:'backwards'});
    });
  });
  function chapters() {
    document.querySelectorAll('main section>h2,.kl-h2,.mb-col,.inv-row,.shop-row,.nw-row,.kl-run__item,.hq-pri__btn').forEach(el=>{
      if (el.getBoundingClientRect().top>innerHeight) observer.observe(el);
    });
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',chapters);
  else chapters();
})();
