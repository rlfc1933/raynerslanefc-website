(function(){
  'use strict';
  const by=id=>document.getElementById(id);
  const date=x=>new Date(x.length===10?x+'T12:00:00Z':x).toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'});
  function add(parent,tag,text){
    const el=document.createElement(tag); el.textContent=text; parent.appendChild(el); return el;
  }
  function link(parent,text,url){
    const el=add(parent,'a',text); el.href=url; return el;
  }
  const get=url=>fetch(url).then(r=>r.ok?r.json():null).catch(()=>null);
  const audience=by('lane-audience');
  const evidence=get('/data/partner-evidence.json').then(x=>x||{});
  const approved=row=>row.approved===true && row.partner && row.publicationDate &&
    Date.parse(row.publicationDate)<=Date.now() && (!row.expires || Date.parse(row.expires)>Date.now());
  if(audience){
    const pkg=by('inve-f5'), season=by('lane-season'), pick=by('lane-fixture');
    let rows=[];
    function choose(){
      const key={'Match-ball sponsor':'matchball','Matchday sponsor':'matchday'}[pkg.value];
      const choices=season.value==='2027/28'||!key?[]:rows.filter(r=>r[key]);
      const old=pick.value;
      pick.replaceChildren(new Option('Ask the club to suggest a date',''));
      choices.forEach(r=>pick.add(new Option(date(r.date)+' · '+r.opponent,r.id)));
      if(choices.some(r=>r.id===old))pick.value=old;
      by('lane-pick').hidden=pick.disabled=!choices.length;
    }
    pkg.addEventListener('change',choose);season.addEventListener('change',choose);
    document.addEventListener('click',e=>{if(e.target.closest('[data-pkg]'))choose();});
    get('/.netlify/functions/partner-summary').then(x=>{
      if(!x)return;
      if(Array.isArray(x.dates)&&x.dates.length){
        rows=x.dates;
        by('inv-homecount').querySelector('dd').textContent=rows.length;
        by('inv-homecount').hidden=false;
        const box=by('lane-dates');
        box.textContent='Open for enquiry · subject to confirmation';
        const list=add(box,'ol','');
        rows.forEach(r=>{
          const types=[r.matchball?'match ball':'',r.matchday?'matchday':''].filter(Boolean);
          add(list,'li',date(r.date)+' · '+r.opponent+' — '+(types.join(' and ')||'both slots held'));
        });
        choose();
      }
      const g=x.gate,c=x.repeat;
      if(g)add(audience,'p','Average attendance of '+g.average+' across '+g.count+' verified home gates, '+date(g.from)+' to '+date(g.to)+'.');
      if(c)add(audience,'p',c.percent+'% of '+c.count+' Lane Card holders who checked in came on at least two home dates, '+date(c.from)+' to '+date(c.to)+'. This sample covers cardholders only.');
      if(g||c)audience.hidden=false;
    });
    evidence.then(x=>{
      for(const r of x.digital||[])if(r.approved===true && r.source && r.metric && Number.isInteger(r.value)&&r.value>=0 && Date.parse(r.start)<=Date.parse(r.end)&&Date.parse(r.end)<=Date.now()){
        add(audience,'p',r.source+' · '+r.metric+' · '+r.value.toLocaleString('en-GB')+' · '+date(r.start)+' – '+date(r.end));audience.hidden=false;
      }
      for(const r of x.packages||[])if(r.approved===true && r.name && r.range && r.schedule && Date.parse(r.expires)>Date.now()){
        const panel=by('lane-packages');
        add(panel,'p',r.name+' · '+r.range+' · '+r.schedule);panel.hidden=false;
      }
      for(const r of x.testimonials||[])if(approved(r)&&r.quote&&r.outcome){
        add(audience,'blockquote','“'+r.quote+'” — '+r.partner);add(audience,'p',r.outcome);audience.hidden=false;
      }
    });
  }
  const brief=by('lane-brief'),offer=by('lane-offer');
  if(offer)evidence.then(x=>{
    const access=(x.access||[]).find(r=>r.approved===true && Date.parse(r.expires)>Date.now());
    if(access)by('lane-access').textContent=access.route+' '+access.toilets+' '+access.viewing+' ';
  });
  if((brief||offer)&&window.RLFCFootball){
    RLFCFootball.summary().then(async x=>{
      if(!x)return;
      const f=x.next,p=x.previous;
      const hasResult=p&&Number.isInteger(p.us)&&Number.isInteger(p.them)&&p.opponent;
      if(brief&&(hasResult||f&&f.opponent)){
        brief.className='lane-brief';brief.hidden=false;
        add(brief,'h2','The Lane · Matchweek');
        if(hasResult)add(brief,'p','Full time · Rayners Lane '+p.us+' – '+p.them+' '+p.opponent+(p.isHome?' at home.':' away.'));
        if(f&&f.opponent)add(brief,'p','Next up · '+f.opponent+' '+(f.isHome?'at home':'away')+' on '+date(f.kickoffAt)+(f.venue?' at '+f.venue:'')+'.');
        link(brief,'Fixtures and results','fixtures.html');
        if(f&&f.isHome)link(brief,'Plan your visit','matchday.html');
        const sponsor=((await evidence).series||[]).find(r=>approved(r)&&f&&r.fixture===f.id);
        if(sponsor)add(brief,'p','Matchweek supported by '+sponsor.partner).dataset.partner=sponsor.partner;
        else link(brief,'Ask about supporting Matchweek','investment.html?placement=matchweek#apply');
      }
    }).catch(()=>{});
    if(offer)RLFCFootball.fixtures().then(async x=>{
      const next=((x||{}).fixtures||[]).filter(f=>f.isHome && f.status==='scheduled' && Date.parse(f.kickoffAt)>Date.now()).sort((a,b)=>Date.parse(a.kickoffAt)-Date.parse(b.kickoffAt))[0];
      const r=((await evidence).offers||[]).find(o=>approved(o)&&next&&o.fixture===next.id&&/^https:\/\//.test(o.url)&&o.terms&&o.code&&o.expires);
      if(!r)return;
      offer.className='lane-brief';offer.hidden=false;
      add(offer,'h2',r.partner+' · '+date(next.kickoffAt));
      add(offer,'p',r.terms+' · Code '+r.code);
      const url=new URL(r.url);url.searchParams.set('utm_campaign',r.code);url.searchParams.set('utm_source','raynerslane');
      const a=link(offer,'View partner offer',url.href);a.dataset.partner=r.partner;a.dataset.campaign=r.code;
    }).catch(()=>{});
  }

  // One visible placement per element per page, after one continuous second
  // with at least half the placement in the active viewport.
  const allowed=()=>window.LaneConsent && window.LaneConsent.analyticsAllowed() && typeof window.gtag==='function';
  const selector='.ptr-card:not(.ptr-card--cta),#hero-shirts a,#hero-shirts img:not(a img),.inv-partner,[data-partner],[data-sponsor-logo],a[href*="acerbis.com"]';
  function describe(el){
    const name=el.dataset.partner||el.dataset.sponsorLogo||el.querySelector('.inv-partner__name,.ptr-txt')?.textContent||el.querySelector('img')?.alt||el.alt||(/acerbis\.com/.test(el.href||'')?'Acerbis':'');
    const position=el.closest('#hero-shirts')?'hero':el.closest('.partners')?'partner_wall':el.closest('#inv-sponsors')?'directory':el.closest('#lane-offer')?'match_offer':el.closest('#lane-brief')?'matchweek':el.closest('footer')?'footer':'kit_story';
    return {partner:name.trim().slice(0,80),placement:position,campaign_id:el.dataset.campaign||'',page_path:location.pathname};
  }
  function emit(event,el){
    if(!allowed())return;
    const data=describe(el);
    if(data.partner)window.gtag('event',event,data);
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');
    const el=a&&(a.closest(selector)||a.querySelector('[data-sponsor-logo]'));
    if(el)emit('partner_click',el);
  },true);
  if(!window.IntersectionObserver)return;
  const seen=new WeakSet(), pending=new Map();
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    const el=entry.target;
    clearTimeout(pending.get(el));pending.delete(el);
    if(entry.intersectionRatio<.5 || document.hidden || !allowed() || seen.has(el))return;
    pending.set(el,setTimeout(()=>{
      pending.delete(el);
      if(el.isConnected && !document.hidden && allowed() && !seen.has(el) && getComputedStyle(el).visibility==='visible'){
        emit('partner_view',el);seen.add(el);observer.unobserve(el);
      }
    },1000));
  }),{threshold:[0,.5]});
  function scan(){
    if(allowed()&&!document.hidden)document.querySelectorAll(selector).forEach(el=>{if(!seen.has(el))observer.observe(el);});
  }
  function reset(){observer.disconnect();pending.forEach(t=>clearTimeout(t));pending.clear();scan();}
  document.addEventListener('lane:consent',reset);document.addEventListener('visibilitychange',reset);
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
  scan();
})();
