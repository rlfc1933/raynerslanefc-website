'use strict';
const A=require('./lib/authz'), S=require('./lib/staff-store'), L=require('./lib/lane'), N=require('./lib/office-notes-core');
const TABLE='hq_manager_notes';
function respond(statusCode,body){return {statusCode,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store, max-age=0'},body:JSON.stringify(body)};}
async function read(query){
 const r=await fetch(L.URL+'/rest/v1/'+TABLE+'?'+query,{headers:L.H(),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('notes unavailable');const rows=await r.json();if(!Array.isArray(rows))throw Error('bad response');return rows;
}
exports.handler=async function(event){
 if(event.httpMethod!=='POST')return respond(405,{ok:false,error:'Use the office in HQ.'});
 try{
 const session=A.sessionFrom(event);
 if(!session||!session.elevated)return respond(401,{ok:false,error:'Sign in with your own staff password.'});
 const user=await S.getUser(session.username);
 if(!user||user.disabled||user.status!=='active'||user.role!==session.role||!N.roleOf(user.role))return respond(403,{ok:false,error:'This office is restricted to the manager, chairman and club secretary.'});
 let b;try{b=JSON.parse(event.body||'{}')}catch(e){return respond(400,{ok:false,error:'Invalid request.'});}
 if(!b||typeof b!=='object')return respond(400,{ok:false,error:'Invalid request.'});
 if(b.action==='list'){
  const filter='or=(visibility.eq.leadership,author.eq.'+encodeURIComponent(user.username)+')';
  const rows=await read('select=*&'+filter+'&order=created_at.desc,id.desc&limit=100');
  return respond(200,{ok:true,role:N.roleOf(user.role),username:user.username,notes:rows.filter(x=>N.visible(x,user)),categories:N.CATEGORIES});
 }
 let p=null;
 if(['reply','revise','share'].includes(b.action)){
  if(typeof b.parent_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.parent_id))return respond(400,{ok:false,error:'Choose an existing note.'});
  p=(await read('select=*&id=eq.'+b.parent_id+'&limit=1'))[0];
  if(!p||!N.visible(p,user))return respond(404,{ok:false,error:'Note not found.'});
 }
 const note=N.makeNote(b,user,p);
 if(!note)return respond(400,{ok:false,error:'Check the note, permissions and sharing choice.'});
 if(typeof b.request_id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.request_id))return respond(400,{ok:false,error:'Please reopen the form and try again.'});
 note.request_id=b.request_id;
 const result=await L.ins(TABLE,note);
 if(!result.ok){if(result.status===409){const prior=(await read('select=*&request_id=eq.'+note.request_id+'&limit=1'))[0];if(prior&&prior.author===user.username&&prior.body===note.body&&prior.title===note.title&&prior.visibility===note.visibility&&prior.category===note.category&&prior.entry_type===note.entry_type&&prior.parent_id===note.parent_id)return respond(200,{ok:true,note:prior});}throw Error('save failed');}
 return respond(201,{ok:true,note:result.data[0]});
 }catch(e){return respond(503,{ok:false,error:'The office records could not be reached. Nothing has been confirmed as saved. Please try again.'});}
};