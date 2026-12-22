'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const root=require('node:path').resolve(__dirname,'..');
const file=p=>fs.readFileSync(root+'/'+p,'utf8');
const {dates,figures}=require('../netlify/functions/partner-summary')._test;
const att=require('../netlify/functions/lib/rebirth/attendance');
const score=require('../netlify/functions/lib/rebirth/scorecard').scorecard;
const now=Date.parse('2026-12-22T12:00Z');
const f={internal_fixture_id:'game',first_team:true,fixture_status:'scheduled',is_home_fixture:true,away_team_id:'them',scheduled_kickoff_at:'2026-12-28T11:30:00Z'};
const teams=[{id:'them',canonical_name:'Visitors'}];
test('only future scheduled home dates, with private fields excluded',()=>{
  const bad=[{is_home_fixture:false},{first_team:false},{fixture_status:'postponed'},{sync_status:'superseded'},{scheduled_kickoff_at:'2026-12-01T12:00Z'}];
  assert.deepEqual(dates([f,...bad.map(x=>({...f,...x}))],teams,[{fixture_id:'game',slot:'matchday',held_by:'private'}],now),[{id:'game',opponent:'Visitors',date:'2026-12-28',matchday:false,matchball:true}]);
  assert.equal(dates([f],teams,null,now),null);
});
test('two fixtures on one date count separately and one fixture merges once',()=>{
  const rows=['a','b'].map(fixture_id=>({fixture_id,match_date:'2026-11-28',verified_by:'counter',headcount:40}));
  const verified=att.verifiedFigures(rows,[{fixture_id:'a',fixture_snapshot:{date:'2026-11-28',isHome:true},status:'completed',attendance_official:44}]);
  assert.equal(verified.length,2);
  assert.equal(att.missingFigures(['a','b'].map(id=>({id,kickoffAt:'2026-11-28T11:00Z'})),verified.slice(0,1),now).length,1);
});
test('suppress tiny samples, show dated attendance without identities',()=>{
  const rows=[1,2,3].map(i=>({fixture_id:String(i),match_date:'2026-11-0'+i,verified_by:'private',headcount:10*i}));
  const cards=Array.from({length:10},(_,i)=>({lane_no:'private'+i,match_date:'2026-11-01'}));
  cards.push({lane_no:'private0',match_date:'2026-11-02'});
  const calc=(r,c)=>figures(r,[],c,'2026-07-01','2026-12-22');
  assert.deepEqual(calc(rows.slice(1),cards.slice(2)),{});
  const res=calc(rows,cards);assert.equal(res.gate.average,20);assert.equal(res.repeat.percent,10);
  assert.ok(!JSON.stringify(res).includes('private'));
});
test('renewal rate deduplicates organisations and ignores deals not yet due',()=>{
  const deal=(id,org_id,data)=>({id,org_id,kind:'opportunity',stage:'won',data});
  const due={renewal_date:'2026-11-20'};
  const items=[deal('1','A',due),deal('2','A',due),deal('3','B',due),deal('4','C',{renewal_date:'2027-05-05'}),deal('5','A',{renewal_of:'1',campaign_code:'pilot',gate_date:'2026-11-01',gate_visits:'2',gate_evidence:'signed'})];
  const x=score({items},new Date(now));
  assert.equal(x.funding.find(m=>m.key==='renewal_rate').value,50);
  assert.equal(x.fans.find(m=>m.key==='campaign_attendance').value,2);
});
test('autofill, commercial contact and sponsorship reach the CRM, general enquiries stay separate',async t=>{
  process.env.SUPABASE_SERVICE_KEY='local-test-only';
  process.env.SUPABASE_URL='https://example.invalid';
  const fn=require('../netlify/functions/submit-form'), os=require('../netlify/functions/club-os');
  const leads=[],rows=[];
  t.mock.method(os,'intakeEnquiry',async lead=>{leads.push(lead);return {ok:true};});
  t.mock.method(global,'fetch',async(url,o)=>{rows.push(JSON.parse(o.body));return Response.json([{id:rows.length}]);});
  for(const [type,subject] of [['contact','Sponsorship & Commercial'],['sponsor',''],['contact','Other']]){
    const r=await fn.handler({httpMethod:'POST',headers:{},body:JSON.stringify({type,subject,_elapsed:30,name:'Test',email:'test@example.invalid',preferred_fixture:'game',season:'2027/28'})});
    assert.ok(JSON.parse(r.body).ok);
  }
  assert.equal(leads.length,2);assert.equal(leads[0].fields.preferred_fixture,'game');assert.equal(rows[2].type,'contact');
});
test('staff identity overrides supplied actor and audit markers bracket changes',async t=>{
  process.env.MD_TOKEN_SECRET=require('node:crypto').randomUUID();
  const auth=require('../netlify/functions/lib/md-auth'), os=require('../netlify/functions/club-os');
  const events=[];
  t.mock.method(global,'fetch',async(url,o)=>{events.push(JSON.parse(o.body));return Response.json([]);});
  t.mock.method(os._test.A,'recoverEnquiries',async(b,actor)=>({ok:true,actor}));
  const run=async mode=>os.handler({httpMethod:'POST',headers:{authorization:'Bearer '+auth.issue({username:'Operator',auth:mode})},body:JSON.stringify({action:'recoverEnquiries',pin:require('../netlify/functions/lib/pin').COMMITTEE_PASSWORD,actor:'Not Operator'})});
  assert.equal((await run('shared')).statusCode,403);
  assert.equal(JSON.parse((await run('custom')).body).actor,'Operator');
  assert.deepEqual(events.map(e=>e.action),['started','finished']);
});
test('real matchday calculator adds adult, concession, child and free tariff',async()=>{
  const nodes={'fv-prices':{},'fv-calc-total':{},'fv-calc-rows':{addEventListener(){}}};
  const document={getElementById:id=>nodes[id],querySelectorAll:()=>Array.from(nodes['fv-calc-rows'].innerHTML.matchAll(/data-pence="(\d+)"/g),(m,i)=>({value:[2,1,1,2][i],getAttribute:()=>m[1]}))};
  vm.runInNewContext(file('js/matchday-visit.js'),{window:{},document,fetch:async()=>Response.json(JSON.parse(file('data/config.json')))});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(nodes['fv-calc-total'].innerHTML,/6 people.*£26/);
});
test('published price fallbacks match configured prices and sponsor list excludes unconfirmed entries',()=>{
  const s=file('investment.html'),cfg=JSON.parse(file('data/config.json'));
  for(const price of Object.values(cfg.sponsorship.entryPoints))assert.ok(s.includes('>'+price+' per home match'));
  for(const x of JSON.parse(file('data/sponsors.json')).sponsors){
    const name=x.name.replaceAll("'",'&#x27;');
    assert.equal(s.includes('>'+name+'<'),!x.unconfirmed&&x.active!==false);
    if(x.url)assert.ok(x.url.startsWith('https://'));
  }
  assert.ok(!file('contact.html').includes('pitch-side advertising'));
});
test('public editor rejects unapproved, stale, duplicated or unsafe entries and strips private fields',()=>{
  const {revise}=require('../netlify/functions/lib/partner-publishing');
  const c={kind:'offers',revision:0,confirm:true,fields:{fixture:'game',partner:'Test',terms:'Terms',expires:'2027-01-01',code:'GAME',url:'https://example.invalid/',private:'internal'}};
  assert.throws(()=>revise({}, {...c,confirm:false},now));
  assert.throws(()=>revise({}, {...c,fields:{...c.fields,url:'http://example.invalid'}},now));
  const d=revise({},c,now);
  assert.equal(d.offers[0].private,undefined);
  assert.throws(()=>revise(d,c,now));
  assert.throws(()=>revise(d,{...c,revision:1},now));
  assert.equal(revise(d,{kind:'offers',revision:1,remove:0},now).offers.length,0);
});
test('publishing rejects future or negative counts and preserves zero',()=>{
  const {revise}=require('../netlify/functions/lib/partner-publishing');
  const c={kind:'digital',revision:0,confirm:true,fields:{source:'Club',metric:'Views',value:'0',start:'2026-11-01',end:'2026-11-30'}};
  assert.equal(revise({},c,now).digital[0].value,0);
  assert.throws(()=>revise({},{...c,fields:{...c.fields,value:'-2'}},now));
  assert.throws(()=>revise({},{...c,fields:{...c.fields,end:'2027-01-01'}},now));
});
test('only personal chairman sessions publish, with a revision check against the saved copy',async t=>{
  process.env.GITHUB_TOKEN='local-mock';
  process.env.MD_TOKEN_SECRET=require('node:crypto').randomUUID();
  const auth=require('../netlify/functions/lib/md-auth'),save=require('../netlify/functions/save-data');
  const pin=require('../netlify/functions/lib/pin').COMMITTEE_PASSWORD;
  const path='data/partner-evidence.json';
  let current={};
  t.mock.method(global,'fetch',async(url,o)=>{
    if(o.method==='PUT'){
      current=JSON.parse(Buffer.from(JSON.parse(o.body).content,'base64').toString());
      return Response.json({commit:{sha:'test'}});
    }
    return Response.json({sha:'original',content:Buffer.from(JSON.stringify(current)).toString('base64')});
  });
  function run(isChairman,mode){
    const token=auth.issue({username:'Test',isChairman,auth:mode});
    const change={revision:0,kind:'series',confirm:true,fields:{fixture:'game',partner:'Club'}};
    return save.handler({httpMethod:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify({pin,path,change})});
  }
  assert.equal((await run(false,'custom')).statusCode,403);
  assert.equal((await run(true,'shared')).statusCode,403);
  assert.equal((await run(true,'custom')).statusCode,200);
  assert.equal(current.revision,1);
  assert.equal((await run(true,'custom')).statusCode,400);
});
