'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {resolve} = require('../js/edition-state');

const home = {id:'fwp-578455', date:'2026-12-28', kickoff:'15:00', isHome:true,
  status:'scheduled', opponent:'North Greenford United', us:null, them:null};
const away = {id:'fwp-578458', date:'2027-01-02', kickoff:'15:00', isHome:false,
  status:'scheduled', opponent:'Ardley United'};
const issue = {fixtureId:home.id, published:true, date:home.date, opponent:home.opponent};
const run = (time, live = null, fx = home, edition = issue) =>
  resolve({fixtures:[away,fx]}, {editions:[edition]}, live, Date.parse(time + 'Z'));

test('London matchday opens at midnight and ends two hours after kick-off absent a live update', () => {
  const before = run('2026-12-27T23:59:59');
  assert.equal(before.edition, null);
  assert.equal(before.next, home);
  assert.equal(before.kickoff, Date.parse('2026-12-28T15:00Z'));
  assert.equal(run('2026-12-28T00:00').edition, issue);
  assert.equal(run('2026-12-28T16:59:59').fixture, home);
  const after = run('2026-12-28T17:00');
  assert.equal(after.edition, null);
  assert.equal(after.next, away);
  assert.equal(after.kickoff, Date.parse('2027-01-02T15:00Z'));
});

test('British Summer Time moves both boundaries irrespective of viewer timezone', () => {
  const summer = {...home, date:'2026-08-01'};
  const check = t => run(t, null, summer, {...issue, date:summer.date}).edition;
  assert.equal(check('2026-07-31T22:59:59'), null);
  assert.ok(check('2026-07-31T23:00'));
  assert.ok(check('2026-08-01T15:59'));
  assert.equal(check('2026-08-01T16:00'), null);
});

test('unpublished, wrong opponent and rearranged issues do not activate', () => {
  for (const change of [{published:false}, {published:'true'}, {fixtureId:'unknown'},
    {opponent:'Other FC'}, {date:'2026-12-27'}]) {
    const state = run('2026-12-28T10:00', null, home, {...issue,...change});
    assert.equal(state.edition, null);
    assert.equal(state.next, home);
  }
  const now = Date.parse('2027-01-02T10:00Z');
  const matchAway = resolve([away], [{...issue, fixtureId:away.id, date:away.date, opponent:away.opponent}], null, now);
  assert.equal(matchAway.edition, null);
  assert.equal(matchAway.next, away);
});

test('result and call-off override a published issue, even if another source still says live', () => {
  for (const change of [{us:0,them:0}, {status:'played'}, {status:'postponed'},
    {status:'cancelled'}, {status:'abandoned'}]) {
    const state = run('2026-12-28T10:00', null, {...home,...change});
    assert.equal(state.edition, null);
    assert.equal(state.next, away);
  }
  for (const report of [{fixture_id:home.id,is_final:true}, {_row:{fixture_id:home.id,period:'full_time'}},
    {...home,state:'ft'}, {...home,_state:'cancelled'}, {...home,status:'Full Time'}]) {
    const state = run('2026-12-28T16:51', [{...home,isLive:true}, report]);
    assert.equal(state.edition, null);
    assert.equal(state.next, away);
  }
});

test('delayed kick-off and extra time survive the cut-off, stale live flags do not', () => {
  const live = {fixture_id:home.id, period:'extra_time', is_live:true, last_synced_at:'2026-12-28T17:09Z'};
  assert.equal(run('2026-12-28T17:10', live).edition, issue);
  assert.equal(run('2026-12-28T17:10', {...home,state:'delayed'}).edition, issue);
  assert.equal(run('2026-12-28T17:13', live).edition, null);
  assert.equal(run('2026-12-29T00:00', {...home,isLive:true}).edition, null);
});

test('unrelated scoreboard cannot end the promotion or hide the next fixture', () => {
  for (const report of [{fixture_id:away.id, period:'full_time'}, {...home,date:'2025-12-28',state:'ft'},
    {...home,opponent:'Other',state:'postponed'}]) {
    assert.equal(run('2026-12-28T14:45',report).edition, issue);
  }
  assert.deepEqual(resolve(null,null), {edition:null,fixture:null,next:null,kickoff:null});
});

test('registry corrects timing and can cancel the fixture, local veto also wins', () => {
  const {withRegistry} = require('../js/edition-state');
  const reg = {id:home.id, kickoffAt:'2026-12-28T15:00:00Z', status:'scheduled'};
  const merged = withRegistry({fixtures:[{...home,kickoff:'11:30'}]}, {fixtures:[reg]});
  assert.equal(merged[0].kickoff,'15:00');
  const check = (fx, row) => resolve(withRegistry([fx], [row]), [issue], null, Date.parse('2026-12-28T16:00Z')).edition;
  assert.equal(check(home, {...reg, status:'postponed'}), null);
  assert.equal(check({...home, status:'cancelled'}, reg), null);
  assert.equal(check(home, {...reg, kickoffAt:'2027-01-03T15:00:00Z'}), null);
  assert.equal(check(home, {...reg, status:'played',_providerScore:null}), issue);
  assert.equal(check(home, {...reg, status:'played',_providerScore:{home:0,away:0}}), null);
});
