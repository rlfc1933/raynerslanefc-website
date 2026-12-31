'use strict';
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const {hasAccess,editionSecret} = require('./lib/game-day-pass');
const {editions} = require('../../data/game-day-editions.json');

exports.handler = async (event) => {
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie'};
  const fail=statusCode=>({statusCode,headers,body:''});
  if(event.httpMethod!=='GET')return fail(405);
  const {fixtureId,asset}=event.queryStringParameters||{};
  const issue=editions.find(e=>e.fixtureId===fixtureId && e.published);
  const pdf=/^part[01]$/.test(asset);
  if(!issue || (!pdf && !(/^page[1-9]\d*$/.test(asset)&&+asset.slice(4)>=2&&+asset.slice(4)<=issue.pages)))return fail(404);
  if(!hasAccess(event,fixtureId))return fail(403);
  try {
    const key=crypto.createHmac('sha256',editionSecret()).update('edition-file:'+fixtureId).digest();
    const data=await fs.readFile('netlify/editions/'+fixtureId+'/'+asset+'.bin');
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
    decipher.setAuthTag(data.subarray(12,28));
    decipher.setAAD(Buffer.from(fixtureId+'/'+asset));
    const bytes=Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]);
    headers['Content-Type']=pdf?'application/octet-stream':'image/jpeg';
    return {statusCode:200,headers,body:bytes.toString('base64'),isBase64Encoded:true};
  }catch{return fail(503)}
};
