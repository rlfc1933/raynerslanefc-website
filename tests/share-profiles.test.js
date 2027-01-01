// Exercise the edge function as a non-JavaScript client, without a deployment.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const preview = 'https://preview.example';
const site = 'https://raynerslanefc.co.uk';
const manifest = require('../data/share-profiles.json');
const shells = {player:read('player.html'),pathway:read('pathway.html'),news:read('news-article.html')};
const source = read('netlify/edge-functions/meta.js');
const moduleUnderTest = import('data:text/javascript;base64,' + Buffer.from(
  'let fetch; export function mockFetch(fn) { fetch=fn; }\n' + source
).toString('base64'));

async function response(page, route, resources = {}) {
  const edge = await moduleUnderTest;
  const seen = [];
  edge.mockFetch(async url => {
    seen.push(String(url));
    const data = resources[url];
    return data ? Response.json(data) : new Response('',{status:404});
  });
  const request = new Request(preview+route);
  assert.ok(edge.config.path.includes(new URL(request.url).pathname),route);
  const res = await edge.default(request,{next:()=>new Response(shells[page],{
    headers:{'content-type':'text/html','etag':'shell'}
  })});
  return {html:await res.text(), seen, headers:res.headers};
}

test('all published player URLs serve a single, specific landscape image without running JS',async()=>{
  const resources = {[preview+'/data/share-profiles.json']:manifest};
  for (const [name,section,dir,key] of [['player','squad','first-team','id'],['pathway','pathway','pathway','player']]) {
    const expected = section === 'squad' ? require('../data/first-team-matchday-review.json') : require('../data/pathway.json');
    assert.deepEqual(manifest[section].map(x=>x.id).sort(),expected.players.map(p=>p.id).sort());
    for (const [i,p] of manifest[section].entries()) {
      const query = '?' + key + '=' + p.id;
      const route = '/'+name+(i%2 ? '.html' : '')+query;
      const {html,seen,headers} = await response(name,route,resources);
      assert.deepEqual(seen,[preview+'/data/share-profiles.json']);
      assert.equal(headers.has('etag'),false);
      const head = html.split('</head>')[0];
      const image = site + '/img/share/' + dir + '/' + p.id + '.jpg';
      const canonical = site+'/'+name+'.html'+query;
      assert.equal((head.match(/rel="canonical"/g)||[]).length,1);
      assert.ok(head.includes('rel="canonical" href="'+canonical+'"'));
      for (const [attr,value] of Object.entries({
        'og:url':canonical,'og:type':'profile','og:image':image,'twitter:image':image,
        'og:image:width':'1200','og:image:height':'630','og:image:type':'image/jpeg',
        'og:image:alt':p.alt,'twitter:image:alt':p.alt,'twitter:card':'summary_large_image'
      })) {
        const matches = [...head.matchAll(new RegExp('(?:name|property)="'+attr+'" content="([^"]+)"','g'))];
        assert.equal(matches.length,1,route+' '+attr);
        assert.equal(matches[0][1],value.replace(/&/g,'&amp;').replace(/"/g,'&quot;'),route+' '+attr);
      }
      assert.ok(head.includes('property="og:title" content="'+p.name),p.name);
    }
  }
});

test('the directory, legacy anchors, missing profiles and failed lookups leave the page intact',async()=>{
  const plain = await response('pathway','/pathway#reece-jhuti');
  assert.equal(plain.html,shells.pathway);
  assert.deepEqual(plain.seen,[]);
  for (const resources of [{},{[preview+'/data/share-profiles.json']:manifest}]) {
    assert.equal((await response('pathway','/pathway.html?player=unknown',resources)).html,shells.pathway);
    assert.equal((await response('player','/player?id=unknown',resources)).html,shells.player);
  }
  const {html} = await response('player','/player.html?id=player-new',{
    [site+'/data/players.json']:{players:[{id:'player-new',name:'New Player',photo:'img/new.jpg'}]}
  });
  assert.ok(html.includes('property="og:image" content="'+site+'/img/new.jpg"'));
});

test('article lookups keep the existing crest fallback without loading player data',async()=>{
  const endpoint = site+'/data/news.json';
  const {html,seen} = await response('news','/news-article.html?id=news1',{
    [endpoint]:{articles:[{id:'news1',title:'Latest match',image:'img/crests/opponent.png'}]}
  });
  assert.deepEqual(seen,[endpoint]);
  assert.ok(html.includes('property="og:image" content="'+site+'/img/og-card.jpg"'));
});
