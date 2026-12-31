'use strict';
// Only the approved preview gets a disposable issue. Never read a live key or overwrite a live edition.
if (process.env.CONTEXT !== 'deploy-preview' || (process.env.REVIEW_ID !== '46' && process.env.REVIEW_ID !== '48' && process.env.HEAD !== 'design/one-lane-shirt-rail')) process.exit(0);
const crypto = require('node:crypto');
const fs = require('node:fs');
const zlib = require('node:zlib');
const secret = process.env.RLFC_REHEARSAL_46_SECRET;
if (!secret || secret.length < 32) throw Error('Rehearsal secret unavailable');
const id = 'lane-rehearsal-46';
const key = crypto.createHmac('sha256',secret).update('edition-file:'+id).digest();
const dir = 'netlify/editions/'+id;
fs.mkdirSync(dir,{recursive:true});
function write(asset, bytes) {
  const iv=crypto.randomBytes(12);
  const enc=crypto.createCipheriv('aes-256-gcm',key,iv);
  enc.setAAD(Buffer.from(id+'/'+asset));
  const body=Buffer.concat([enc.update(bytes),enc.final()]);
  fs.writeFileSync(dir+'/'+asset+'.bin',Buffer.concat([iv,enc.getAuthTag(),body]));
}
const test=JSON.parse(zlib.gunzipSync(fs.readFileSync('scripts/rehearsal-pages.json.gz')));
const pdf=Buffer.from(test.pdf,'base64');
const half=Math.ceil(pdf.length/2);
write('part0',pdf.subarray(0,half));write('part1',pdf.subarray(half));
for (let page=2;page<=40;page++) write('page'+page,Buffer.from(test[page],'base64'));
fs.writeFileSync('img/programmes/rehearsal.jpg',Buffer.from(test[1],'base64'));
const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London'}).format(new Date()).split('/').reverse().join('-');
const opponent='Test XI';
const fixture={id,date,kickoff:'15:00',opponent,isHome:true,competition:'Staging test only',status:'scheduled',oppCrest:'/img/badge-512.png'};
const issue={fixtureId:id,date,opponent,published:true,pages:40,cover:'/img/programmes/rehearsal.jpg'};
fs.writeFileSync('data/game-day-editions.json',JSON.stringify({editions:[issue],rehearsal:fixture}));
fs.copyFileSync('scripts/rehearsal-staff.cjs','netlify/functions/rehearsal-staff.js');
