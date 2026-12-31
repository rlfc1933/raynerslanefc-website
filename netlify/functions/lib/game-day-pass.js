'use strict';
// A programme pass is only a short-lived receipt for one fixture. It contains
// no supporter data and cannot act as a staff login, Lane Card or ticket.
const { createHmac, timingSafeEqual } = require('node:crypto');
const TTL = 86400;
const COOKIE = '__Host-lane-issue';
const {rehearsal} = require('../../../data/game-day-editions.json');
function editionSecret() {
  // Only the deploy-preview build produces the rehearsal manifest.
  const secret = rehearsal ? process.env.RLFC_REHEARSAL_46_SECRET : process.env.LANE_EDITION_KEY;
  if (!secret || secret.length < 32) throw new Error('Edition key missing');
  return secret;
}
function key(purpose) {
  return createHmac('sha256', editionSecret()).update('rlfc:game-day:v1:' + purpose).digest();
}
function signature(id, expiry) {
  return createHmac('sha256', key('pass')).update(id + ':' + expiry).digest('base64url');
}
function issue(id) {
  const expiry = Math.floor(Date.now()/1000) + TTL;
  return COOKIE + '=' + expiry + '.' + signature(id, expiry) +
    '; Path=/; Max-Age=' + TTL + '; Secure; HttpOnly; SameSite=Lax';
}
function hasAccess(event, id) {
  const h = event.headers || {};
  const raw = String(h.cookie || h.Cookie || '').split(/;\s*/).find(s => s.startsWith(COOKIE + '='));
  if (!raw || !id) return false;
  const match = raw.slice(COOKIE.length+1).match(/^(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!match || Number(match[1]) * 1000 <= Date.now()) return false;
  try { return timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(id, match[1]))); }
  catch (_) { return false; }
}
module.exports = { issue, hasAccess, key, editionSecret, rehearsal };
