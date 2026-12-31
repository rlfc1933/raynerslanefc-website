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
