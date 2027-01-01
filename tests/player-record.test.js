// node --test tests/player-record.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const id = 'player-example';
const snapshot = {appearances: 8, starts: 4, goals: 0, url: 'https://www.footballwebpages.co.uk/example'};
const entry = {bio: 'Scored in the youth cup.', source: 'https://example.org/report', snapshot};

function record(highlight = entry, story = null) {
  const window = {LaneProfiles: {[id]: highlight}, LaneMoments: {[id]: story}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/player-record.js'), 'utf8'), {window});
  return window.LaneRecord;
}

test('only the exact club ID gets the dated profile, without changing the club record', () => {
  const r = record();
  const player = Object.freeze({id, name: 'Example', bio: '', apps: 0, goals: 0, photo: '/club-photo.webp'});
  const p = r.profile(player, null);
  assert.equal(p.bio, entry.bio);
  assert.equal(p.stats, snapshot);
  assert.equal(p.isSnapshot, true);
  assert.match(p.note, /2026\/27 · All competitions to 28 December 2026/);
  assert.equal(p.sources[0].url, entry.source);
  assert.equal(p.sources[1].url, snapshot.url);
  assert.equal(r.stat(p.stats.goals), '0');
  assert.equal(r.stat(p.stats.minutes), '–');
  assert.equal(r.profile({id: 'other', name: player.name}).stats, null);
  assert.equal(r.profile({id: 'other', name: player.name}).bio, '');
});

test('live records displace the whole snapshot, including an unused substitute', () => {
  for (const live of [{appearances: 1, starts: 0, goals: 0}, {unusedSubstitute: 1, appearances: 0}]) {
    const p = record().profile({id}, live);
    assert.equal(p.stats, live);
    assert.equal(p.isSnapshot, false);
    assert.equal(p.sources.length, 1);
    assert.equal(p.sources[0].url, entry.source);
    assert.equal(p.bio, entry.bio);
    assert.doesNotMatch(p.note, /All competitions/);
  }
});

test('authored text and club-maintained totals are authoritative', () => {
  const p = record().profile({id, apps: 5, bio: 'Written by the club.'}, {});
  assert.equal(p.bio, 'Written by the club.');
  assert.equal(p.isSnapshot, false);
  assert.equal(p.stats, null);
  assert.equal(p.note, '');
  assert.equal(p.sources.length, 0);
});

test('a story is never repeated verbatim and missing evidence does not create totals', () => {
  const r = record({...entry, snapshot: null}, ['Minute', 'Title', entry.bio]);
  const p = r.profile({id});
  assert.equal(p.bio, '');
  assert.equal(p.stats, null);
  assert.equal(p.sources.length, 0);
});

test('sub appearances exclude unused substitutes and never invent totals', () => {
  const r=record();
  assert.equal(r.subApps({starts:2,appearances:4,unusedSubstitute:3}),2);
  assert.equal(r.subApps({substituteAppearances:0,unusedSubstitute:5}),0);
  assert.equal(r.subApps({starts:1}),null);
  assert.equal(r.subApps({starts:2,appearances:1}),null);
});

test('all December profiles include a sourced story and correctly scoped totals', () => {
  const review = require('../data/first-team-matchday-review.json');
  const window = {};
  for (const file of ['player-highlights', 'player-record']) {
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/'+file+'.js'),'utf8'),{window});
  }
  for(const p of review.players) {
    const item=window.LaneRecord.profile(p);
    assert.ok(item.bio && item.stats && item.sources.length,p.name);
    assert.equal(item.isSnapshot,true);
    const isFA=p.id!=='player-badou-faye';
    assert.equal(item.note.includes('FA figures to 28 December'),isFA);
    assert.equal(item.sources.some(s=>s.label==='FA Full-Time'),isFA);
    assert.equal(item.sources.some(s=>s.label==='Football Web Pages'),!isFA);
    assert.ok(!item.stats.recentOnly);
    if (isFA) assert.ok(Number.isInteger(item.stats.substituteAppearances));
    assert.equal(window.LaneRecord.profile(p,{appearances:1}).isSnapshot,false);
  }
});

test('December match rows belong to the reviewed sheets and never count unused subs as starts', () => {
  const review = require('../data/first-team-matchday-review.json');
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/player-highlights.js'),'utf8'), {window});
  assert.equal(new Set(review.players.map(p => p.id)).size,24);
  for(const p of review.players) {
    const s = window.LaneProfiles[p.id].snapshot;
    assert.ok(s.recent.length,p.name);
    assert.equal(new Set(s.recent.map(m=>m.sheet)).size,s.recent.length);
    for(const m of s.recent) {
      assert.match(review.sources[m.sheet],/^https:\/\/www\.footballwebpages\.co\.uk\/match\//);
      assert.equal(m.date,[1,4,12,19,28][m.sheet]+' Dec 2026');
      assert.match(m.role,/^(Started|Unused substitute|On \d+′)/);
    }
    if(s.recentOnly) {
      assert.ok(s.recent.every(m=>m.sheet >= 2));
      assert.equal(s.recent.filter(m=>m.role.startsWith('Started')).length,s.starts);
      assert.equal(s.recent.filter(m=>m.role!=='Unused substitute').length,s.appearances);
    }
  }
});

test('use published FA season totals and preserve their explicit sub counts', () => {
  const window={};
  for (const name of ['player-highlights','player-record']) {
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),{window});
  }
  const rows = {'player-jaycob-campbell':[14,5,8,0],'player-tobi-bolagi':[6,3,3,0],
    'player-temi-animashaun':[11,7,4,0],'player-daniel-ezeigwe-udanoh':[19,19,0,0],
    'player-jenyo-balogun':[9,2,7,1], 'player-mateo-dos-reis':[19,19,0,0]};
  for(const [id,want] of Object.entries(rows)){
    const s=window.LaneRecord.profile({id}).stats;
    assert.deepEqual([s.appearances,s.starts,window.LaneRecord.subApps(s),s.goals],want);
    assert.match(s.url,/^https:\/\/fulltime\.thefa\.com\/displayTeam\.html\?divisionseason=497177847&teamID=387063881$/);
  }
});

test('Squad hero has one portrait strip and cannot inherit the shared keeper scene',()=>{
  const html=fs.readFileSync(require.resolve('../squad.html'),'utf8');
  const hero=html.match(/<section class="([^"]*\bsq-ph\b[^"]*)"[\s\S]*?<\/section>/);
  assert.ok(hero);
  assert.ok(!hero[1].split(/\s+/).includes('kl-ph'));
  assert.equal((hero[0].match(/class="sq-strip"/g)||[]).length,1);
  assert.ok(html.includes('https://fulltime.thefa.com/displayTeam.html?divisionseason=497177847&amp;teamID=387063881'));
});
