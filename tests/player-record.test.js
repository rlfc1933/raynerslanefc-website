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
    const recent=['player-daniel-ezeigwe-udanoh','player-tobi-bolagi','player-temi-animashaun'].includes(p.id);
    assert.equal(item.note.includes('Three home fixtures'),recent);
    assert.equal(item.note.includes('All competitions'),!recent);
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
