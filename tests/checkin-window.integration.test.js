'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const S = require('../netlify/functions/lib/football/store');
const score = require('../netlify/functions/lib/match-store');
const {handler} = require('../netlify/functions/game-day-signups');
const {shapeFixture} = require('../netlify/functions/lib/football/read');
const fixtureId = 'fwp-578455';
process.env.LANE_EDITION_KEY = randomBytes(32).toString('hex');

for (const [label, at, phase, status, expected, extra = {}] of [
  ['Played 0-2 while the 90th minute is still live','2026-12-28T16:48:00Z','second_half','played',200],
  ['Played 0-2 after full time','2026-12-28T17:30:00Z','full_time','played',200],
  ['Played 0-2 at the end of London matchday','2026-12-28T23:59:59Z','full_time','played',200],
  ['Midnight in London is the next day','2026-12-29T00:00:00Z','full_time','played',409],
  ['Postponed home fixture','2026-12-28T16:48:00Z',null,'postponed',409],
  ['Cancelled home fixture','2026-12-28T16:48:00Z',null,'cancelled',409],
  ['Superseded fixture','2026-12-28T16:48:00Z',null,'scheduled',409,{sync_status:'superseded'}],
  ['Away fixture','2026-12-28T16:48:00Z',null,'scheduled',409,{is_home_fixture:false}],
  ['Before matchday','2026-12-27T23:59:59Z',null,'scheduled',409],
  ['Matchday before kick-off','2026-12-28T14:00:00Z',null,'scheduled',200],
]) test(label, async t => {
  t.mock.method(Date, 'now', () => Date.parse(at));
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected network request'));
  t.mock.method(S,'configured',()=>true);
  t.mock.method(score,'configured',()=>true);
  const fixture = {internal_fixture_id:fixtureId,external_fixture_id:578455,is_home_fixture:true,
    scheduled_kickoff_at:'2026-12-28T15:00:00Z',kickoff_time_confirmed:true,
    fixture_status:status,original_provider_time:status === 'played' ? '0 - 2' : '15:00',...extra};
  if (status === 'played') assert.deepEqual(shapeFixture(fixture,{})._providerScore,{home:0,away:2});
  const writes = [];
  t.mock.method(S, 'rest', async (path,opts) => {
    if (path.startsWith('football_fixtures?')) return [fixture];
    if (path.startsWith('submissions?') && opts.method === 'POST') {
      writes.push(opts.body);
      return [{id:opts.body.id}];
    }
    throw new Error('Unexpected registry call');
  });
  t.mock.method(score,'rest',async () => phase ? [{fixture_id:fixtureId,period:phase,
    is_final:phase==='full_time',is_live:phase==='second_half',last_synced_at:at,sync_status:'ok'}] : []);
  const res = await handler({httpMethod:'POST',headers:{host:'club.test',origin:'https://club.test','content-type':'application/json'},
    body:JSON.stringify({name:'Test Supporter',email:'test@example.com',fixtureId,updates:false})});
  assert.equal(res.statusCode,expected,res.body);
  assert.equal(writes.length,expected===200 ? 1 : 0);
  assert.equal(Boolean(res.headers['Set-Cookie']),expected===200);
  assert.equal(globalThis.fetch.mock.callCount(),0);
  if (expected===200) {
    assert.equal(writes[0].source_page,'game-day-'+fixtureId);
    const get = await handler({httpMethod:'GET',headers:{cookie:res.headers['Set-Cookie']},queryStringParameters:{fixtureId}});
    assert.equal(JSON.parse(get.body).access,true);
  }
});
