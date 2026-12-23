/* Three offices, one shared HQ component, one private server-backed notebook. */
(function(g){
'use strict';
var ids=['gaffer','chair-office','secretary-office'];
var config={
 gaffer:{title:"The Gaffer's Office",sub:'Your football work and updates for the club leadership.',links:[['squad','Squad'],['players','Player profiles'],['preparematch','Next match'],['coaching','Match analysis'],['trialists','Trial applications']]},
 'chair-office':{title:"Chairman's Office",sub:'Club decisions, reports and football updates.',links:[['clubtasks','Tasks and approvals'],['clubstats','Club overview'],['finance','Club finances'],['meetings','Committee meetings'],['commercial','Sponsorship']]},
 'secretary-office':{title:"Secretary's Office",sub:'League administration, registrations and manager updates.',links:[['preparematch','Next match'],['compliance','Compliance'],['squad','Squad records'],['clubtasks','Tasks and approvals'],['meetings','Committee meetings']]}
};
var official=[['FA Club Portal','https://clubs.thefa.com/'],['FA Full-Time','https://fulltime.thefa.com/'],['League matchday guidance','https://www.combinedcountiesleague.co.uk/information/matchday-info/']];
function node(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function append(parent,tag,cls,txt){var e=node(tag,cls,txt);parent.appendChild(e);return e;}
function button(parent,label,fn,primary){var b=append(parent,'button','hq-btn'+(primary?' hq-btn--primary':''),label);b.type='button';b.addEventListener('click',fn);return b;}
function status(host,msg){var p=append(host,'p','hq-office-status',msg);p.setAttribute('role','status');return p;}
async function request(b,interactive){
 var t=typeof g.staffToken==='function'?g.staffToken():'';
 if(!t && interactive && typeof g.staffAuthenticate==='function')t=await g.staffAuthenticate('Private manager notes');
 if(!t)return {ok:false,signIn:true,error:'Sign in with your own staff password to view private notes.'};
 try{var r=await fetch('/.netlify/functions/hq-manager-notes',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(b),cache:'no-store'});var j=await r.json();if(r.status===401)j.signIn=true;return j;}catch(e){return {ok:false,error:'Could not reach the office. Please try again.'};}
}
function panel(id){return document.querySelector('[data-office="'+id+'"]');}
function form(host,ctx,parent,action,refresh){
 var f=append(host,'form','hq-office-form');
 function field(label,el){var l=append(f,'label','hq-office-field');append(l,'span','',label);l.appendChild(el);return el;}
 var title,cat,vis;
 if(!parent){title=field('Title',node('input','hq-input'));title.maxLength=160;title.required=true;
 cat=field('What is this about?',node('select','hq-input'));ctx.categories.forEach(function(c){append(cat,'option','',c);});
 vis=field('Who can see this?',node('select','hq-input'));[['leadership','Chairman and secretary'],['private','Only me']].forEach(function(x){var o=append(vis,'option','',x[1]);o.value=x[0];});}
 var body=field(action==='reply'?'Your reply':action==='revise'?'Updated note':action==='share'?'Text to share':'Your notes',node('textarea','hq-input hq-office-text'));body.required=true;body.maxLength=6000;body.rows=5;
 if(parent&&(action==='revise'||action==='share'))body.value=parent.body;
 var msg=status(f,'');var controls=append(f,'div','hq-office-actions');var save=append(controls,'button','hq-btn hq-btn--primary',action==='reply'?'Send reply':action==='revise'?'Save update':action==='share'?'Share note':'Save note');save.type='submit';button(controls,'Cancel',function(){f.remove();});
 var requestId=g.crypto.randomUUID();
 f.addEventListener('submit',async function(ev){ev.preventDefault();save.disabled=true;msg.textContent='Saving…';
 var payload={action:action,body:body.value,request_id:requestId};
 if(parent)payload.parent_id=parent.id;else Object.assign(payload,{title:title.value,category:cat.value,visibility:vis.value});
 var r=await request(payload,false);save.disabled=false;if(!r.ok){msg.textContent=r.error||'Not saved. Try again.';return;}msg.textContent='Saved.';await refresh();
 });
 title?title.focus():body.focus();
}
async function renderNotes(host,id,interactive){
 host.replaceChildren();status(host,'Loading notes…');
 var ctx=await request({action:'list'},interactive);
 if(!host.isConnected)return;
 host.replaceChildren();
 if(!ctx.ok){status(host,ctx.error);button(host,ctx.signIn?'Sign in to view notes':'Try again',function(){if(ctx.signIn)try{sessionStorage.removeItem('rlfc_md_token');}catch(e){}renderNotes(host,id,!!ctx.signIn);},true);return;}
 var refresh=function(){return renderNotes(host,id,false);};
 var head=append(host,'div','hq-office-heading');append(head,'h2','hq-sec__h','Manager’s notes');
 var editor=append(host,'div','hq-office-editor');
 if(ctx.role==='manager')button(head,'Write a note',function(){editor.replaceChildren();form(editor,ctx,null,'create',refresh);},true);
 append(host,'p','hq-muted','Shared notes are visible to the manager, chairman and club secretary. Private notes stay with their author. Updates and replies are retained as separate entries.');
 if(!ctx.notes.length){status(host,'No notes yet.');return;}
 var list=append(host,'div','hq-office-list');
 ctx.notes.forEach(function(n){
 var card=append(list,'article','hq-office-card');append(card,'h3','hq-office-note-title',n.title);
 var kind=n.entry_type==='note'?'Note':n.entry_type==='reply'?'Reply':n.entry_type==='share'?'Shared update':'Revision';
 append(card,'p','hq-office-meta',n.author_name+' · '+n.category+' · '+kind+' · '+(n.visibility==='private'?'Only me':'Shared with leadership'));
 var d=new Date(n.created_at);if(!isNaN(d))append(card,'p','hq-office-meta',d.toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'}));
 if(n.parent_id){var parent=ctx.notes.find(function(x){return x.id===n.parent_id;});if(parent)append(card,'p','hq-office-meta','In response to '+parent.author_name+': '+parent.title);}
 append(card,'p','hq-office-note-body',n.body);
 var actions=append(card,'div','hq-office-actions'),edit=append(card,'div','hq-office-editor');
 function start(action){edit.replaceChildren();form(edit,ctx,n,action,refresh);}
 if(n.visibility==='leadership')button(actions,'Reply',function(){start('reply');});
 if(n.author===ctx.username){button(actions,'Update note',function(){start('revise');});if(n.visibility==='private'&&ctx.role==='manager')button(actions,'Share with leadership',function(){start('share');});}
 });
}
function open(id){
 var host=panel(id),cfg=config[id];if(!host||!cfg)return;
 host.replaceChildren();
 var header=append(host,'div','hq-page');var title=append(header,'div');append(title,'h2','hq-page__h',cfg.title);append(title,'p','hq-page__sub',cfg.sub);
 var sec=append(host,'section','hq-office-section');append(sec,'h2','hq-sec__h','Your usual jobs');
 var links=append(sec,'div','hq-office-links');cfg.links.forEach(function(x){var t=g.PortalTools.byId(x[0]);if(!t)return;button(links,x[1],function(){g.openPanel(x[0]);});});
 if(id==='secretary-office'){var o=append(host,'section','hq-office-section');append(o,'h2','hq-sec__h','Official football systems');var l=append(o,'div','hq-office-links');official.forEach(function(x){var a=append(l,'a','hq-btn',x[0]);a.href=x[1];a.target='_blank';a.rel='noopener noreferrer';});append(o,'p','hq-muted','Official submissions are completed in the relevant portal. Opening a link does not mark a form as submitted.');}
 var notes=append(host,'section','hq-office-section');renderNotes(notes,id,false);
}
g.HQOffices={open:open,ids:ids};
})(window);