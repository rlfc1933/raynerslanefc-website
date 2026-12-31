// Copied to a preview-only function by build-programme-rehearsal.
// No external input to the test identities, no credentials or contacts in its response.
'use strict';
const crypto=require('node:crypto');
const {rehearsal}=require('./lib/game-day-pass');
const Staff=require('./lib/staff-store');
const {makeDriver}=require('../../tests/helpers/staff-store-driver');
const gate=require('./admin-pin').handler;
const session=require('./md-session').handler;
const signups=require('./game-day-signups').handler;
const send=(statusCode,result)=>({statusCode,headers:{'Cache-Control':'no-store','Content-Type':'application/json'},body:JSON.stringify(result)});
exports.handler=async event=>{
  if(event.httpMethod!=='GET'||rehearsal?.id!=='lane-rehearsal-46')return send(404,{});
  const checks=[];
  function check(name,ok){if(!ok)throw Error(name);checks.push(name)}
  try {
    // This function's isolated process never issues tokens to the browser.
    const pin=String(crypto.randomInt(1000,10000));
    process.env.ADMIN_PIN=pin;
    process.env.MD_TOKEN_SECRET=crypto.randomBytes(48).toString('hex');
    Staff._setDriver(makeDriver());
    const post=body=>({httpMethod:'POST',headers:{},body:JSON.stringify(body)});
    check('gate',JSON.parse((await gate(post({pin}))).body).ok);
    const read=token=>signups({httpMethod:'GET',blobs:event.blobs,
      headers:{'x-nf-deploy-id':event.headers['x-nf-deploy-id'],'x-nf-site-id':event.headers['x-nf-site-id'],authorization:'Bearer '+token},
      queryStringParameters:{fixtureId:rehearsal.id,staff:'1'}});
    for(const role of ['Marketing/Media','Volunteer']){
      const username=role==='Volunteer'?'rehearsalvolunteer':'rehearsalmedia';
      const password=crypto.randomBytes(32).toString('hex');
      await Staff.createUser({username,role,name:'Rehearsal'});
      await Staff.setPassword(username,password);
      const response=await session(post({pin,username,password}));
      const login=JSON.parse(response.body);
      check('personal login '+role,login.ok&&login.auth==='custom'&&login.role===role&&login.token);
      const listing=await read(login.token);
      if(role==='Volunteer'){check('restricted role denied',listing.statusCode===403);continue}
      check('authorised list',listing.statusCode===200);
      const rows=JSON.parse(listing.body).signups;
      check('one test sign-up',rows.length===1&&rows[0].name==='Lane Tester'&&rows[0].email==='lane@example.invalid'&&!rows[0].updates);
      await Staff.updateUser(username,{disabled:true});
      check('revocation', (await read(login.token)).statusCode===403);
    }
    return send(200,{ok:true,checks});
  }catch{return send(503,{ok:false,checks})}
};
