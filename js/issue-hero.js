// Enhance only the homepage opener. All normal homepage content stays mounted.
(function(){
  'use strict';
  const $=sel=>document.querySelector(sel);
  const hero=$('#issue-hero'), original=$('.lane-hero'), state=window.LaneEditionState;
  if(!hero || !original || !state)return;
  const modal=$('#issue-form'), form=modal.querySelector('form'), go=$('#issue-go');
  const reader=$('#issue-reader'), jump=reader.querySelector('select'), note=$('#issue-sheet p');
  const api='/.netlify/functions/game-day-signups';
  const uk=options=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',...options});
  const date=uk({weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const time=uk({hour:'2-digit',minute:'2-digit'});
  let active=null, pass=null, reading, page, refreshing=false, fixtureList, registry, feedsAt=0, registryAt=0, closed='';
  async function get(path){
    try{
      const r=await fetch(new URL(path,location.href),{cache:'no-store',signal:AbortSignal.timeout(7000)});
      return r.ok?await r.json():null;
    }catch{return null}
  }
  function button(){
    const checked=active && pass===active.fixtureId;
    go.dataset.state=checked?'success':'';
    go.textContent=checked?'Read the programme':'Check in to Game Day now';
    $('.issue-notice').hidden=!checked;
  }
  function restore(next){
    if(active && modal.open)modal.close();
    active=null;
    hero.hidden=true;
    original.classList.remove('issue-off');
    if(next)document.dispatchEvent(new CustomEvent('lane:next-after-issue',{detail:next}));
  }
  async function refresh(){
    if(refreshing||document.hidden)return;
    refreshing=true;
    try{
      if(!fixtureList || Date.now()-feedsAt>=55000){
        const [fixtures,editions,config,matchday]=await Promise.all([
          get('/data/fixtures.json'),get('/data/game-day-editions.json'),get('/data/config.json'),
          get('/data/matchday.json')
        ]);
        if(!fixtures || !editions || !config)return restore();
        const rehearsal=editions.rehearsal;
        if(rehearsal){
          if(new URLSearchParams(location.search).get('rehearsal')!=='1')return restore();
          fixtures.fixtures=[rehearsal];
          $('#issue-heading').textContent='Test check-in';
          form.querySelector('p').textContent='Staging rehearsal only. Use Lane Tester and lane@example.invalid. No real details.';
          form.elements.fan.placeholder='Lane Tester';
          form.elements.email.placeholder='lane@example.invalid';
          form.elements.updates.closest('label').hidden=true;
          form.querySelectorAll('small').forEach(el=>el.hidden=true);
        }
        fixtureList={fixtures,editions:config.gameDay?.enabled===false?[]:editions.editions,matchday};
        feedsAt=Date.now();
      }
      const {fixtures,editions,matchday}=fixtureList;
      const today=editions.find(e=>e.published && e.date===new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London'}).format(Date.now()).split('/').reverse().join('-'));
      if(!today)return restore();
      // A cold scoreboard function should never delay the opening artwork.
      const score=window.RLFCLive?.matchFor(today.fixtureId);
      const feed=Date.now()-registryAt>=55000 ? get('/.netlify/functions/football-data?what=fixtures') : null;
      const update=(live,latest)=>{
        if(latest?.ok){registry=latest; registryAt=Date.now()}
        const solved=state.resolve(state.withRegistry(fixtures,registry),editions,[live,matchday]);
        const {fixture,edition,kickoff,next}=solved;
        if(live?.fixture_id===today.fixtureId && /^(abandoned|postponed|cancelled|canceled|void|ppd)$/i.test(live.period))closed=today.fixtureId;
        if(!edition || closed===today.fixtureId){
          // A cancellation can be confirmed before the scheduled kick-off.
          return restore(next && next.id!==today.fixtureId?next:null);
        }
        const changed=active?.fixtureId!==edition.fixtureId;
        active=edition;
        $('.issue-date').textContent=date.format(kickoff);
        $('#issue-ko').textContent=live?.period==='delayed'?'Kick-off delayed':time.format(kickoff)+' kick-off';
        $('#issue-competition').textContent=fixture.competition==='Combined Counties Prem N'?'Combined Counties League · Premier North':fixture.competition;
        $('#issue-opponent').textContent=fixture.opponent;
        if(changed){
          $('#issue-away').src=fixture.oppCrest;
          const cover=$('#issue-cover');
          const thumb=$('#issue-thumb');
          thumb.removeAttribute('srcset');
          if(edition.preview){
            thumb.srcset=edition.preview;
            cover.onerror=()=>{cover.onerror=null;thumb.removeAttribute('srcset')};
          }
          cover.src=edition.cover;
          $('#issue-size').textContent=edition.pages;
          button();
          get(api+'?fixtureId='+encodeURIComponent(edition.fixtureId)).then(r=>{
            if(r?.access){pass=edition.fixtureId;button()}
          });
        }
        original.classList.add('issue-off');
        if (hero.hidden) window.laneJoinClose?.(false);
        hero.hidden=false;
      };
      const quick=active || closed===today.fixtureId ? null : setTimeout(()=>update(null,null),900);
      try{update(...await Promise.all([score,feed]))}finally{clearTimeout(quick)}
    }catch{restore()}finally{refreshing=false}
  }
  refresh();
  setInterval(refresh,20000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
  function open(){
    if(!active)return;
    if(pass===active.fixtureId)return show(active);
    form.reset();
    form.querySelector('[role=alert]').textContent='';
    modal.showModal();
  }
  go.onclick=$('#issue-book').onclick=open;
  document.querySelectorAll('.lane-dialog [data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  form.onsubmit=async ev=>{
    ev.preventDefault();
    if(!active)return;
    const issue=active,submit=form.querySelector('[type=submit]'),err=form.querySelector('[role=alert]');
    if(submit.disabled)return;
    let retry=0;
    delete submit.dataset.state;
    submit.disabled=true;
    submit.setAttribute('aria-busy','true');
    submit.textContent='Checking in…';
    err.textContent='';
    try{
      const f=form.elements;
      const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(18000),
        body:JSON.stringify({fixtureId:issue.fixtureId,name:f.fan.value,email:f.email.value,updates:f.updates.checked,hp:f.hp.value})});
      if(res.status===429)retry=Date.now()+60000;
      const answer=await res.json();
      if(!res.ok||!answer.ok){err.textContent=answer.error||'Please try again.';return}
      pass=issue.fixtureId;button();form.reset();
      if(modal.open){modal.close();show(issue)}
    }catch{err.textContent='We couldn’t confirm your sign-up. Check your connection and try again.'}
    finally{
      submit.removeAttribute('aria-busy');
      const reset=()=>{
        const seconds=Math.ceil((retry-Date.now())/1000);
        if(seconds>0){submit.textContent='Retry in '+seconds+'s';setTimeout(reset,1000);return}
        submit.disabled=false;
        submit.dataset.state=err.textContent?'retry':'';
        submit.textContent=err.textContent?'Try again →':'Open the programme →';
      };
      reset();
    }
  };
  function url(asset){return '/.netlify/functions/game-day-file?fixtureId='+encodeURIComponent(reading.fixtureId)+'&asset='+asset}
  const retryPage=document.createElement('button');
  retryPage.type='button';retryPage.className='issue-retry';retryPage.textContent='Retry page';
  retryPage.hidden=true;
  retryPage.onclick=()=>render(page);
  $('#issue-sheet').append(retryPage);
  function render(n){
    const direction=n<page?'back':'forward';
    page=Math.max(1,Math.min(n,reading.pages));
    const img=$('#issue-sheet img');
    img.alt='The Lane · page '+page;
    note.textContent='';
    retryPage.hidden=true;
    img.setAttribute('aria-busy','true');
    img.onload=()=>{
      if(page>1 && active?.fixtureId===reading.fixtureId){pass=reading.fixtureId;button()}
      img.removeAttribute('aria-busy');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches &&
         !document.documentElement.classList.contains('a11y-reduce-motion') && img.animate)
        img.animate([{translate:direction==='back'?'-16px':'16px',opacity:.65},{translate:'0',opacity:1}],
          {duration:230,easing:'cubic-bezier(.2,.75,.2,1)'});
    };
    img.onerror=()=>{
      img.removeAttribute('aria-busy');
      note.textContent='Page unavailable. Retry, or close the reader and check in again if your pass has expired.';
      retryPage.hidden=false;
      pass=null;button();
    };
    img.src=page===1?reading.cover:url('page'+page);
    jump.value=page;
    $('#issue-prev').disabled=page===1;
    $('#issue-next').disabled=page===reading.pages;
    reader.querySelector('output').textContent=page+' / '+reading.pages;
    reader.querySelector('progress').value=page;
    $('#issue-sheet').scrollTop=0;
  }
  function show(issue){
    reading=issue;
    jump.replaceChildren();
    for(let i=1;i<=issue.pages;i++)jump.add(new Option('Page '+i,i));
    reader.querySelector('progress').max=issue.pages;
    render(1);reader.showModal();
  }
  jump.onchange=()=>render(+jump.value);
  $('#issue-prev').onclick=()=>render(page-1);
  $('#issue-next').onclick=()=>render(page+1);
  reader.onkeydown=e=>{
    if(e.target===jump)return;
    if(e.key==='ArrowRight')render(page+1);
    if(e.key==='ArrowLeft')render(page-1);
  };
  const sheet=$('#issue-sheet');
  let start;
  sheet.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
  sheet.ontouchmove=e=>{
    if(e.touches.length!==1){start=null;sheet.classList.remove('is-dragging');return}
    if(!start || window.visualViewport?.scale>1)return;
    const dx=e.touches[0].clientX-start.clientX;
    if(Math.abs(dx)>16 && Math.abs(dx)>2*Math.abs(e.touches[0].clientY-start.clientY)){
      sheet.style.setProperty('--pull',Math.max(-28,Math.min(28,dx/4))+'px');
      sheet.classList.add('is-dragging');
    }
  };
  sheet.ontouchcancel=()=>{sheet.classList.remove('is-dragging');start=null};
  sheet.ontouchend=e=>{
    sheet.classList.remove('is-dragging');
    if(!start || window.visualViewport?.scale>1)return;
    const end=e.changedTouches[0],dx=start.clientX-end.clientX;
    if(Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(start.clientY-end.clientY))render(page+Math.sign(dx));
    start=null;
  };
  // Split the original losslessly to keep each response below the function limit.
  const save=$('#issue-save');
  let readyTimer;
  save.onclick=async()=>{
    if(save.disabled)return;
    note.textContent='';
    clearTimeout(readyTimer);
    delete save.dataset.state;
    save.setAttribute('aria-busy','true');
    save.disabled=true;save.textContent='Preparing…';
    try{
      const chunks=await Promise.all([0,1].map(async n=>{
        const response=await fetch(url('part'+n),{cache:'no-store',signal:AbortSignal.timeout(30000)});
        if(!response.ok||!response.headers.get('Content-Type')?.startsWith('application/octet-stream'))throw Error();
        return response.arrayBuffer();
      }));
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob(chunks,{type:'application/pdf'}));
      link.download='The-Lane-'+reading.date+'.pdf';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      save.dataset.state='success';
      save.textContent='PDF ready ✓';
      readyTimer=setTimeout(()=>{delete save.dataset.state;save.textContent='Save PDF ↓'},2600);
    }catch{save.dataset.state='retry';save.textContent='Retry PDF ↓';note.textContent='Couldn’t save the PDF. Please check your connection and try again.'}
    finally{save.disabled=false;save.removeAttribute('aria-busy');if(!save.dataset.state)save.textContent='Save PDF ↓'}
  };
})();
