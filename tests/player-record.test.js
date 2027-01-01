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
