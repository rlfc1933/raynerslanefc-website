'use strict';
// Guest access never creates a member, registers attendance or enrols anyone
// in marketing. Only verified staff can see contacts or pending requests.
const crypto = require('node:crypto');
const S = require('./lib/football/store');
const Staff = require('./lib/staff-store');
const Auth = require('./lib/authz');
const pass = require('./lib/game-day-pass');
const edition = require('./lib/game-day-edition');
const wording = 'Yes, email me Rayners Lane FC news and fixture reminders. I can unsubscribe at any time.';
const roles = new Set(['System Maintainer','Chairman','V Chairman','Club Secretary','Marketing/Media']);
const fixtureOK = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);

function response(statusCode, data, extra) {
  return {statusCode, body:JSON.stringify(data), headers:{
    'Content-Type':'application/json', 'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff', ...extra
  }};
}
const fail = (code, error) => response(code, {ok:false, error});

// Per-instance burst protection, allowing several fans on the venue Wi-Fi.
// No address is written to the club database.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  if (hits.size >= 4096) for (const [key, v] of hits) if (v.until <= now) hits.delete(key);
  const bucket = hits.get(ip);
  if (!bucket || bucket.until <= now) {
    if (hits.size >= 4096 && !bucket) return true;
    hits.set(ip, {count:1, until:now+60000});
    return false;
  }
  return ++bucket.count > 40;
}

// The existing private submissions table has a UUID primary key. Use a
// fixture-specific keyed ID so even simultaneous retries have one outcome.
function receipt(fixtureId, email) {
  const h = crypto.createHmac('sha256', pass.key('id')).update(fixtureId+'\0'+email).digest('hex');
  return [h.slice(0,8),h.slice(8,12),'8'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-');
}
function seal(row, details) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', pass.key('contact'), iv);
  cipher.setAAD(Buffer.from(row.source_page+':'+row.id));
  const body = Buffer.concat([cipher.update(JSON.stringify(details),'utf8'),cipher.final()]);
  return {kind:'lane-issue-v1', data:Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')};
}
function read(row) {
  const bytes = Buffer.from(row.payload.data,'base64');
  const cipher = crypto.createDecipheriv('aes-256-gcm', pass.key('contact'),bytes.subarray(0,12));
  cipher.setAAD(Buffer.from(row.source_page+':'+row.id));
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
}
// One fixed, fictional contact per preview deploy. There is no path from
// rehearsal writes to the club submissions table, even on a storage error.
function previewStore(event) {
  const {connectLambda,getDeployStore}=require('@netlify/blobs');
  if (event.blobs) connectLambda(event);
  return getDeployStore({name:'programme-rehearsal',region:'us-east-1'});
}
async function save(fixtureId, name, email, updates, event) {
  const row = {id:receipt(fixtureId,email), type:'other', source_page:'game-day-'+fixtureId};
  const time = new Date().toISOString();
  const details = {name,email,time,updates};
  if (updates) Object.assign(details,{requestedAt:time,wording});
  row.payload = seal(row, details);
  if (pass.rehearsal) {
    const store=previewStore(event);
    await store.setJSON('sample',row);
    return;
  }
  const saved = await S.rest('submissions?on_conflict=id&select=id', {
    method:'POST', body:row, headers:{Prefer:'resolution=ignore-duplicates,return=representation'}
  });
  if (!Array.isArray(saved)) throw new Error('Unconfirmed write');
  // Never replace another person's details and never infer withdrawal from a
  // repeat programme view. Only append an unverified request to a prior row.
  if (!saved.length && updates) {
    const where = 'submissions?id=eq.'+row.id+'&source_page=eq.'+row.source_page;
    const existing = (await S.rest(where+'&select=id,source_page,payload'))[0];
    const original = read(existing);
    if (!original.updates) {
      const payload = seal(row,{...original,updates:true,requestedAt:time,wording});
      const patched = await S.rest(where+'&select=id',{method:'PATCH',body:{payload},headers:{Prefer:'return=representation'}});
      if (!patched?.length) throw new Error('Unconfirmed update');
    }
  }
}
async function staffList(event, id) {
  const session = Auth.sessionFrom({headers:event.headers});
  if (!session) return fail(401,'Sign in with your personal staff account.');
  if (!session.elevated || !roles.has(session.role)) return fail(403,'Restricted to authorised staff.');
  const staff = await Staff.getUser(session.username);
  if (staff?.status !== 'active' || staff.role !== session.role) return fail(403,'Staff access unavailable.');
  if (pass.rehearsal) {
    if (id !== pass.rehearsal.id) return fail(404,'Unknown rehearsal.');
    const row=await previewStore(event).get('sample',{type:'json'});
    return response(200,{ok:true,signups:row?[read(row)]:[]});
  }
  const cutoff = encodeURIComponent(new Date(Date.now()-90*86400000).toISOString());
  const where = 'submissions?source_page=eq.game-day-'+id+'&type=eq.other&payload->>kind=eq.lane-issue-v1&created_at=gte.'+cutoff;
  const signups = [];
  for (let offset=0;;offset+=500) {
    const rows = await S.rest(where+'&select=id,source_page,payload&order=created_at.desc,id.asc&limit=500&offset='+offset);
    for (const row of rows) {
      const {name,email,time,updates} = read(row);
      signups.push({name,email,time,updates});
    }
    if (rows.length < 500) break;
  }
  return response(200,{ok:true,signups});
}
exports.handler = async event => {
  const q = event.queryStringParameters || {}, h = event.headers || {};
  try {
    if (event.httpMethod === 'GET') {
      if (!fixtureOK(q.fixtureId)) return fail(400,'Invalid fixture.');
      if (q.staff === '1') return await staffList(event,q.fixtureId);
      if (q.health === '1') {
        // No contact data or provider errors leave the readiness probe.
        const unavailable = component => response(503,{ok:false,component,
          error:'Game Day is temporarily unavailable. Please try again.'});
        try { pass.key('pass'); } catch { return unavailable(S.configured() ? 'programme' : 'programme-and-storage'); }
        if (pass.rehearsal) {
          try { await previewStore(event).get('sample',{type:'json'}); }
          catch { return unavailable('rehearsal-storage'); }
          return response(200,{ok:true,mode:'rehearsal',fixtureId:pass.rehearsal.id});
        }
        if (!S.configured()) return unavailable('storage');
        try {
          const rows = await S.rest('submissions?select=id,payload,source_page&limit=0');
          if (!Array.isArray(rows)) return unavailable('submissions');
        } catch { return unavailable('submissions'); }
        return response(200,{ok:true});
      }
      return response(200,{ok:true,access:pass.hasAccess(event,q.fixtureId)});
    }
    if (event.httpMethod !== 'POST') return fail(405,'Unsupported method.');
    if (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin') return fail(403,'Same origin only.');
    const origin = h.origin || h.Origin, host = h.host || h.Host;
    const local = !process.env.NETLIFY && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    if (origin && origin !== 'https://'+host && !(local && origin === 'http://'+host)) return fail(403,'Same origin only.');
    if (!/^application\/json(?:;|$)/i.test(h['content-type']||h['Content-Type']||'')) return fail(415,'JSON required.');
    if (event.body?.length > 4096) return fail(413,'Request too large.');
    if (limited(h['x-nf-client-connection-ip'] || 'unknown')) return fail(429,'Please retry in one minute.');
    let b;
    try { b=JSON.parse(event.body); } catch (_) { return fail(400,'Invalid request.'); }
    if (!fixtureOK(b?.fixtureId) || typeof b.name !== 'string' || typeof b.email !== 'string' ||
        (b.updates !== undefined && typeof b.updates !== 'boolean') || b.hp) return fail(400,'Invalid details.');
    const name = b.name.trim().replace(/\s+/g,' '), email = b.email.trim().toLowerCase();
    if (!name || name.length > 90 || /[<>\x00-\x1f\x7f]/.test(name+email) ||
        email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) return fail(400,'Check your name and email.');
    const current = await edition.currentEdition(b.fixtureId);
    if (!current || current.fixtureId !== b.fixtureId) return fail(409,'Check-in for this match is closed.');
    if (pass.rehearsal) {
      if (name!=='Lane Tester' || email!=='lane@example.invalid' || b.updates)
        return fail(400,'Use only Lane Tester and lane@example.invalid for this rehearsal.');
    } else if (!S.configured()) throw new Error();
    await save(b.fixtureId,name,email,b.updates === true,event);
    return response(200,{ok:true},{'Set-Cookie':pass.issue(b.fixtureId)});
  } catch (_) { return fail(503,'Game Day is temporarily unavailable. Please try again.'); }
};
