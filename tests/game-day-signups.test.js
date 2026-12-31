'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const S = require('../netlify/functions/lib/football/store');
const Staff = require('../netlify/functions/lib/staff-store');
const Auth = require('../netlify/functions/lib/md-auth');
const pass = require('../netlify/functions/lib/game-day-pass');
const editionPath = require.resolve('../netlify/functions/lib/game-day-edition');
const fixtureId = 'fwp-578455';
require.cache[editionPath] = {loaded:true,exports:{currentEdition:async id => id===fixtureId ? {fixtureId} : null}};
const {handler} = require('../netlify/functions/game-day-signups');
process.env.LANE_EDITION_KEY = randomBytes(32).toString('hex');
process.env.MD_TOKEN_SECRET = randomBytes(32).toString('hex');
const base = {name:'Test Supporter',email:'TEST@example.com',fixtureId,updates:false};
const post = (changes={},headers={}) => handler({httpMethod:'POST',headers:{host:'club.test',origin:'https://club.test','content-type':'application/json',...headers},body:JSON.stringify({...base,...changes})});
const get = (params={},headers={}) => handler({httpMethod:'GET',headers,queryStringParameters:{fixtureId,...params}});
const staff = (role='Marketing/Media',auth='custom') => get({staff:'1'},{authorization:'Bearer '+Auth.issue({username:'owner',role,auth})});

const db = new Map();
S.configured = () => true;
Staff.getUser = async () => ({status:'active',role:'Marketing/Media'});
S.rest = async (url, opt={}) => {
  const q = new URL('https://club.test/'+url).searchParams;
  if (opt.method === 'POST') {
    assert.match(opt.headers.Prefer,/resolution=ignore-duplicates/);
    if (db.has(opt.body.id)) return [];
    db.set(opt.body.id,opt.body);
    return [{id:opt.body.id}];
  }
  if (q.has('id')) {
    const item=db.get(q.get('id').slice(3));
    if (opt.method === 'PATCH') Object.assign(item,opt.body);
    return [item];
  }
  if (q.get('limit')==='0') return [];
  assert.match(q.get('created_at'),/^gte\./);
  assert.equal(q.get('source_page'),'eq.game-day-'+fixtureId);
  return [...db.values()];
};

test('fixture-bound signed access follows an encrypted write, with no supporter data in the receipt',async()=>{
  db.clear();
  assert.equal(JSON.parse((await get()).body).access,false);
  const res=await post();
  assert.equal(res.statusCode,200);
  assert.deepEqual(JSON.parse(res.body),{ok:true});
  const cookie=res.headers['Set-Cookie'];
  assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
  assert.match(res.headers['Cache-Control'],/no-store/);
  assert.doesNotMatch(cookie+JSON.stringify([...db.values()]),/supporter|example.com/i);
  assert.equal(JSON.parse((await get({},{cookie})).body).access,true);
  assert.equal(pass.hasAccess({headers:{cookie}},'fwp-1234'),false);
  assert.equal(pass.hasAccess({headers:{cookie:cookie.replace('=','=x')}},fixtureId),false);
  const clock=Date.now;
  try {
    Date.now=()=>clock()+86401000;
    assert.equal(pass.hasAccess({headers:{cookie}},fixtureId),false);
  } finally {Date.now=clock;}
});
test('same fixture + normalised email is one sign-up; opt-in is only a request',async()=>{
  db.clear();
  await Promise.all([post(),post({email:'test@EXAMPLE.com'})]);
  assert.equal(db.size,1);
  const first=JSON.parse((await staff()).body).signups[0];
  assert.equal(first.updates,false);
  assert.equal(first.email,'test@example.com');
  await post({updates:true,name:'New name'});
  await post();
  const list=JSON.parse((await staff()).body).signups;
  assert.deepEqual(list,[{...first,updates:true}]);
  const row = [...db.values()][0];
  row.source_page='game-day-somewhere-else';
  assert.equal((await staff()).statusCode,503);
});
test('no staff data for unauthenticated, PIN-only, shared, wrong-role or disabled sessions',async()=>{
  assert.equal((await get({staff:'1',pin:'anything'})).statusCode,401);
  assert.equal((await staff('Chairman','shared')).statusCode,403);
  assert.equal((await staff('Volunteer')).statusCode,403);
  assert.equal((await staff('Club Secretary')).statusCode,403);
  const before=Staff.getUser; Staff.getUser=async()=>({role:'Marketing/Media',status:'disabled'});
  try { assert.equal((await staff()).statusCode,403); } finally { Staff.getUser=before; }
});
test('invalid, cross-site and off-day requests cannot create passes',async()=>{
  db.clear();
  assert.equal((await post({email:'x'})).statusCode,400);
  assert.equal((await post({name:' '})).statusCode,400);
  assert.equal((await post({updates:'true'})).statusCode,400);
  assert.equal((await post({fixtureId:'x&other'})).statusCode,400);
  assert.equal((await post({fixtureId:'away'})).statusCode,409);
  assert.equal((await post({},{origin:'https://wrong.test'})).statusCode,403);
  assert.equal((await post({},{'content-type':'text/plain'})).statusCode,415);
  assert.equal(db.size,0);
});
test('failed storage or missing credentials never grant a pass',async()=>{
  assert.equal((await get({health:'1'})).statusCode,200);
  const prev=S.rest, key=process.env.LANE_EDITION_KEY;
  try {
    S.rest=async()=>{throw new Error('private error');};
    const res=await post();
    assert.equal(res.statusCode,503);
    assert.doesNotMatch(res.body,/private error/);
    assert.equal(res.headers['Set-Cookie'],undefined);
    delete process.env.LANE_EDITION_KEY;
    S.rest=prev;
    assert.equal((await post()).statusCode,503);
  } finally {S.rest=prev;process.env.LANE_EDITION_KEY=key;}
});
test('reserved guest rows cannot be injected via the generic public form',async()=>{
  const ordinary=require('../netlify/functions/submit-form');
  const result=await ordinary.handler({httpMethod:'POST',headers:{},body:JSON.stringify({...base,source_page:'game-day-'+fixtureId})});
  assert.equal(result.statusCode,400);
});
test('daily expiry targets only game-day encrypted submissions older than 90 days',async()=>{
  const purge=await import('../netlify/functions/game-day-purge.mjs');
  const prev=S.rest;let called;
  try {
    S.rest=async (path,opt)=>{called={path,opt}};
    await purge.default();
    assert.equal(called.opt.method,'DELETE');
    const q=new URL('https://club.test/'+called.path).searchParams;
    assert.equal(q.get('type'),'eq.other');
    assert.equal(q.get('source_page'),'like.game-day-*');
    assert.equal(q.get('payload->>kind'),'eq.lane-issue-v1');
    assert.ok(Math.abs(Date.now()-Date.parse(q.get('created_at').slice(3))-90*86400000)<2000);
  } finally {S.rest=prev;}
});
test('rate limit blocks a burst even when the supplied details are invalid',async()=>{
  const headers={'x-nf-client-connection-ip':'192.0.2.100'};
  for(let n=0;n<40;n++) await post({email:''},headers);
  assert.equal((await post({},headers)).statusCode,429);
});

test('readiness identifies only the failed component and fails closed',async()=>{
  const old=S.rest, configured=S.configured, key=process.env.LANE_EDITION_KEY;
  async function check(component){
    const r=await get({health:'1'});
    assert.equal(r.statusCode,503);
    assert.equal(JSON.parse(r.body).component,component);
    assert.doesNotMatch(r.body,/private|token|key|supabase/i);
    assert.equal(r.headers['Set-Cookie'],undefined);
  }
  try {
    S.rest=async()=>{throw new Error('private token');};
    await check('submissions');
    S.configured=()=>false;
    await check('storage');
    delete process.env.LANE_EDITION_KEY;
    await check('programme-and-storage');
    S.configured=()=>true;
    await check('programme');
  } finally {S.rest=old;S.configured=configured;process.env.LANE_EDITION_KEY=key;}
});
