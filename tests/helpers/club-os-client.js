// Exercise the real staff authorisation and audit path against the scenario DB.
// Each test process uses an ephemeral key. No live staff account is involved.
'use strict';
const { randomBytes } = require('node:crypto');
process.env.MD_TOKEN_SECRET = randomBytes(32).toString('hex');

module.exports = function clubClient(fn) {
  const auth = require('../../netlify/functions/lib/md-auth');
  const { COMMITTEE_PASSWORD: pin } = require('../../netlify/functions/lib/pin');
  const personal = username => ({
    authorization: 'Bearer ' + auth.issue({username, role: 'Committee', auth: 'custom'})
  });
  // An explicit {} exercises the PIN-only path. Tests can also supply their
  // own headers for shared sessions or roles with financial access.
  return async function call(actor, body, headers = personal(actor)) {
    const result = await fn.handler({
      httpMethod: 'POST', headers,
      body: JSON.stringify({pin, actor, ...body})
    });
    return JSON.parse(result.body);
  };
};
