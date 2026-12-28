// Reproduce the missing facts observed on 28 December through the actual
// registry read path. No edits to source rows, snapshots or other dates.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { shapeFixture } = require('../netlify/functions/lib/football/read');
const { formatKickoffClub } = require('../js/match-time');

function row(id, opponent, home, kickoff, patch = {}, badge = null) {
  const teams = {1: {canonical_name:'Rayners Lane',crest_asset_path:'img/badge.png'},
    2: {canonical_name:opponent,crest_asset_path:badge}};
  const raw = Object.freeze({
    external_fixture_id:String(id), is_home_fixture:home, home_team_id:home ? 1 : 2,
    away_team_id:home ? 2 : 1, scheduled_kickoff_at:kickoff, fixture_status:'played',
    venue:null, ...patch,
  });
  return shapeFixture(raw, teams);
}

test('the rearranged September kick-offs use verified UK times and retain the score orientation', () => {
  const hill = row(590749,'Hilltop',true,'2026-09-08T11:00:00+00:00',
    {kickoff_time_confirmed:false, original_provider_time:'0 - 1'});
  const hare = row(578264,'Harefield United',false,'2026-09-29T14:00:00+00:00',
    {kickoff_time_confirmed:true, original_provider_time:'0 - 5'});
  assert.equal(hill.kickoffTimeConfirmed,true);
  assert.equal(hill.venue,'Tithe Farm Sports & Social Club');
  assert.equal(formatKickoffClub(Date.parse(hill.kickoffAt)),'19:45');
  assert.equal(formatKickoffClub(Date.parse(hare.kickoffAt)),'19:30');
  assert.deepEqual(hill._providerScore,{home:0,away:1});
  assert.deepEqual(hare._providerScore,{home:5,away:0});
});

test('the four other missing grounds resolve and the library supplies Camberley’s actual crest', () => {
  const cup = row(594563,'Camberley Town',false,'2026-11-21T15:00:00Z');
  assert.equal(cup.venue,'Krooner Park');
  assert.equal(cup.homeCrest,'img/crests/camberley-town.png');
  assert.equal(cup.awayCrest,'img/badge.png');
  assert.equal(row(593622,'Holyport',false,'2026-10-10T14:00:00Z').venue,'Summerleaze Park');
  assert.equal(row(597476,'Thatcham Town',true,'2027-01-09T15:00:00Z',
    {fixture_status:'scheduled'}).venue,'Tithe Farm Sports & Social Club');
  assert.equal(row(596666,'Wokingham Town',true,'2027-01-30T15:00:00Z',
    {fixture_status:'scheduled'}).venue,'Tithe Farm Sports & Social Club');
});

test('reviewed facts never override fresher details or leak to other dates, opponents or venues', () => {
  const updated = row(590749,'Hilltop',true,'2026-09-08T19:00:00Z',
    {venue:'Replacement ground'},'img/crests/custom.png');
  assert.equal(updated.kickoffAt,'2026-09-08T19:00:00Z');
  assert.equal(updated.venue,'Replacement ground');
  assert.equal(updated.awayCrest,'img/crests/custom.png');
  assert.equal(row(590749,'Hilltop',true,'2026-09-15T11:00:00Z').venue,null);
  assert.equal(row(590749,'Hilltop',false,'2026-09-08T11:00:00Z').venue,null);
  assert.equal(row(590749,'Other',true,'2026-09-08T11:00:00Z').venue,null);
  assert.equal(row(123456,'Hilltop',true,'2026-09-08T11:00:00Z').venue,null);
  assert.equal(row(123456,'Unidentified club',true,'2026-09-08T11:00:00Z').awayCrest,null);
});
