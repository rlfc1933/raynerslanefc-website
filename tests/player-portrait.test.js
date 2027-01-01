const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createElement(tag) {
  return {
    tag, children: [], appendChild(el){ this.children.push(el); }, attrs: {}, listeners: {}, classList: new Set(),
    setAttribute(k,v) { this.attrs[k]=v; },
    hasAttribute(k) { return Object.hasOwn(this.attrs,k); },
    addEventListener(k,fn) { this.listeners[k]=fn; },
    replaceChildren(el) {
      if (this.child) this.child.parentNode = null;
      this.child = el;
      el.parentNode = this;
    }
  };
}

function load(file) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/'+file+'.js'),'utf8'),
    {window,document:{createElement, createElementNS:(_,tag)=>createElement(tag)}});
  return window;
}

const portrait = load('player-portrait').showPlayerPortrait;

function frame() {
  const el = createElement('div');
  el.classList.remove = el.classList.delete;
  return el;
}

for (const view of ['grid', 'popup', 'profile']) {
  test(view+' prints surname and decorative number, handles a broken photo and accepts a replacement', () => {
    const el = frame();
    for (const src of [undefined, '', '   ']) {
      portrait(el, src, view, {id:'player-tobi-bolagi',name:'Tobi Bolaji'});
      assert.ok(el.classList.has('portrait-pending'));
      assert.equal(el.child.tag,'svg');
      assert.equal(el.child.attrs['aria-hidden'],'true');
      assert.deepEqual(el.child.children.map(c=>c.textContent), ['BOLAJI','7']);
    }
    portrait(el, '/img/players/test.webp', view, 'Example');
    assert.equal(el.child.tag,'img');
    assert.equal(el.child.alt,view==='profile' ? 'Example' : '');
    assert.ok(!el.classList.has('portrait-pending'));
    el.child.listeners.error();
    assert.equal(el.child.children[0].textContent,'EXAMPLE');
  });
}

test('CDN fallback can recover and a late error cannot replace a newer portrait', () => {
  const el=frame();
  portrait(el,'/img/players/original.webp','grid');
  const first=el.child;
  first.attrs={'data-orig':first.src,srcset:'/.netlify/images?...'};
  first.listeners.error();
  assert.equal(el.child,first);
  delete first.attrs.srcset;
  portrait(el,'/img/players/new.webp','grid');
  first.listeners.error();
  assert.equal(el.child.src,'/img/players/new.webp');
});

test('dated selection retains club photos by ID, preserves old links separately and defers to a newer HQ list', () => {
  const {merge}=load('squad-review').LaneSquadReview;
  const review=require('../data/first-team-matchday-review.json');
  const registry=require('../data/players.json');
  const entries=merge(null,review);
  const ids=new Set(entries.map(p=>p.id));
  assert.equal(ids.size,entries.length);
  assert.ok(review.archive.every(p=>!ids.has(p.id)));
  const photos=merge({players:registry.players},review);
  for (const p of photos) {
    assert.equal(p.photo,registry.players.find(q=>q.id===p.id)?.photo || '');
    assert.equal(p.number,p.id==='player-callum-miles'?1:null);
  }
  const published={updatedAt:'2099-01-01',players:[{id:'player-1',photo:'latest.webp'}]};
  assert.equal(merge(published,review),published.players);
});

test('artwork preserves compound surnames and uses an assigned number when available', () => {
  const el=frame();
  const person={id:'player-daryl-bryan-samuels', name:'Daryl Bryan-Samuels', number:23};
  portrait(el, null, 'grid', person);
  assert.deepEqual(el.child.children.map(c=>c.textContent),['BRYAN-SAMUELS','23']);
  assert.equal(el.child.children[0].attrs.textLength,159);
  portrait(el, null, 'grid', {name:'Reserve Keeper', position:'Goalkeeper'});
  assert.equal(el.child.children[1].textContent,'1');
});

test('all nine review shirts render consistently without changing the player record', () => {
  const expected={Miles:1, Bolaji:7, Corbin:11, Bailey:12, Coote:16, Barima:17, Talibi:18, Jones:9, Kiboma:14};
  const review=require('../data/first-team-matchday-review.json');
  for(const [surname, number] of Object.entries(expected)){
    const p=review.players.find(x=>x.name.endsWith(' '+surname));
    const before=JSON.stringify(p);
    for (const view of ['grid','popup','profile']){
      const el=frame();
      portrait(el,'',view,p);
      assert.deepEqual(el.child.children.map(c=>c.textContent),[surname.toUpperCase(),String(number)]);
    }
    assert.equal(JSON.stringify(p),before);
  }
});

test('names are text and a late photo error cannot replace a shirt', () => {
  const el=frame();
  portrait(el,'/photo.jpg','grid',{name:'Player A'});
  const old=el.child;
  portrait(el,'','grid',{name:'Player <script>'});
  old.listeners.error();
  assert.equal(el.child.children[0].textContent,'<SCRIPT>');
  assert.equal(el.child.children.length,2);
});

test('Squad and individual links use this deployment’s match sheets even when the CDN still serves 7 December', async () => {
  const review = require('../data/first-team-matchday-review.json');
  const stale = {asOf: '2026-12-07', players: [{id: 'player-jamie-pitt'}]};
  const requests = [];
  const ctx = {
    location:{href:'https://raynerslanefc.co.uk/squad'},
    URL, Response,
    fetch:async url=>{
      requests.push(String(url));
      return Response.json(String(url).includes('cdn.jsdelivr.net') ? stale : review);
    }
  };
  ctx.window=ctx;
  const components = fs.readFileSync(require.resolve('../js/components.js'),'utf8');
  const interceptor = components.slice(0,components.indexOf('})();')+5);
  vm.runInNewContext(interceptor,ctx);
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/squad-review.js'),'utf8'),ctx);
  for(const page of ['squad','squad.html','player.html?id=player-callum-miles']) {
    ctx.location.href='https://raynerslanefc.co.uk/'+page;
    const data=await ctx.LaneSquadReview.read();
    assert.equal(data.asOf,'2026-12-28');
    assert.equal(data.players.length,24);
    assert.ok(data.players.some(p=>p.id==='player-callum-miles'));
    assert.ok(!data.players.some(p=>p.id==='player-jamie-pitt'));
  }
  assert.deepEqual(requests,Array(3).fill('https://raynerslanefc.co.uk/data/first-team-matchday-review.json'));
});

test('studio portraits use the ten approved player IDs only and leave club originals intact',()=>{
  const review=require('../data/first-team-matchday-review.json');
  const registry=require('../data/players.json');
  const {matchdayPlayers,withPortrait}=load('squad-review').LaneSquadReview;
  const raw=matchdayPlayers(registry,review);
  const photos=raw.map(withPortrait);
  const expected=new Set(['jaycob-campbell','alfie-campbell','ati-diamond','jenyo-balogun',
    'keiran-barnard-white','mateo-dos-reis','temi-animashaun','daryl-bryan-samuels',
    'verrell-george','dillon-gordan'].map(s=>'player-'+s));
  assert.equal(photos.filter(p=>p.photo).length,10);
  assert.equal(raw.filter(p=>p.photo).length,7);
  for(const p of photos) {
    if(!expected.has(p.id)){
      assert.ok(!p.photo && !p.portraitReference,p.name);
      continue;
    }
    const slug=p.id.slice(7).replace('dillon-gordan','dillon-gordon');
    assert.equal(p.photo,'/img/players/studio-2627/'+slug+'.webp');
    assert.ok(fs.statSync(require.resolve('..'+p.photo)).size>1000);
    assert.ok(p.portraitReference.url && p.portraitReference.label);
    assert.equal(p.number,p.id==='player-callum-miles'?1:null);
  }
  const fresh={id:'player-dillon-gordan',photo:'new-official.webp'};
  assert.equal(withPortrait(fresh),fresh);
  assert.ok(!withPortrait({id:'another-id',name:'Dillon Gordon',matchdayPeriod:'recent'}).photo);
});

test('all 24 December players have a consistent card, with portrait credits or personalised shirt art', () => {
  const {matchdayPlayers,withPortrait}=load('squad-review').LaneSquadReview;
  const review = require('../data/first-team-matchday-review.json');
  const players = matchdayPlayers(require('../data/squad.json'),review).map(withPortrait);
  assert.equal(players.length,24);
  const seen=new Set();
  for (const p of players) {
    const art = p.artwork;
    assert.ok(art && ['shirt','portrait'].includes(art.kind),p.name);
    if (art.kind === 'portrait') assert.ok(art.src && art.reference?.credit && art.reference?.url,p.name);
    if (art.src) {
      assert.ok(!seen.has(art.src),p.name);
      seen.add(art.src);
      assert.equal(fs.readFileSync(require.resolve('../'+art.src.replace(/^\//,''))).toString('ascii',8,12),'WEBP');
    }
    assert.equal(p.number,p.id==='player-callum-miles'?1:null);
  }
});
test('the active team and homepage honour the January update without erasing December records',()=>{
  const {merge,matchdayPlayers,withPortrait}=load('squad-review').LaneSquadReview;
  const review=require('../data/first-team-matchday-review.json');
  const {squad}=require('../tools/share/profiles');
  const html=fs.readFileSync(require.resolve('../squad.html'),'utf8');
  const pathway=fs.readFileSync(require.resolve('../pathway.html'),'utf8');
  const former=['player-mateo-dos-reis','player-verrell-george'];
  for(const source of [null,require('../data/players.json'),require('../data/squad.json')]) {
    const current=merge(source,review).map(withPortrait);
    assert.equal(current.length,22);
    assert.equal(current.filter(p=>p.artwork.kind==='portrait').length,8);
    const goalkeepers=current.filter(p=>p.position==='Goalkeeper');
    assert.equal(goalkeepers.length,1);
    assert.equal(goalkeepers[0].id,'player-callum-miles');
    assert.equal(goalkeepers[0].number,1);
    assert.equal(goalkeepers[0].no,1);
    assert.equal(current.filter(p=>p.number).length,1);
    for(const id of former) {
      assert.ok(!current.some(p=>p.id===id));
      const record=matchdayPlayers(source,review).map(withPortrait).find(p=>p.id===id);
      assert.ok(record.former && record.photo && record.lastNamed);
      assert.ok(!html.includes(record.name));
      assert.ok(pathway.split('id="'+record.former+'"')[1].split('</details>')[0].includes('Former player'));
      assert.match(squad.find(p=>p.id===id).label,/Former player/);
    }
  }
  assert.match(squad.find(p=>p.id==='player-callum-miles').label,/No\. 1 · Goalkeeper/);
  const newer=merge({updatedAt:'2027-01-03',players:former.map(id=>({id})).concat({id:'player-new'})},review);
  assert.equal(newer.length,1);
  assert.equal(newer[0].id,'player-new');
  const refreshed={updatedAt:'2027-01-03',players:[{id:'player-callum-miles',no:0}]};
  assert.equal(merge(refreshed,review)[0].no,1);
  refreshed.players[0].no=12;
  assert.equal(merge(refreshed,review)[0].no,12);
});

test('later team lists retain matched artwork only when no newer club photo is available',()=>{
  const {merge}=load('squad-review').LaneSquadReview;
  const review=require('../data/first-team-matchday-review.json');
  const next={updatedAt:'2027-01-04',players:[
    {id:'player-alfie-campbell',photo:''},{id:'player-jenyo-balogun',photo:'new.webp'},
    {id:'player-new-signing',photo:''}
  ]};
  const entries=merge(next,review);
  assert.equal(entries.length,3);
  assert.equal(entries[0].artwork.kind,'portrait');
  assert.equal(entries[1].photo,'new.webp');
  assert.equal(entries[1].artwork,undefined);
  assert.equal(entries[2].artwork,undefined);
  assert.equal(next.players[0].artwork,undefined);
});
