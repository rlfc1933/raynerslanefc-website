'use strict';
const MANAGERS=['Team Manager','Club Management','Manager'];
const LEADERS=['Chairman','Club Secretary','Secretary'];
const CATEGORIES=['General update','Weekly report','Registration request','Budget request','Programme notes','Match review'];
function roleOf(role){return MANAGERS.includes(role)?'manager':LEADERS.includes(role)?'leader':null;}
function visible(row,user){return row.author===user.username || (row.visibility==='leadership' && !!roleOf(user.role));}
function text(v,max){return typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;}
function makeNote(b,user,parent){
 const role=roleOf(user.role);if(!role)return null;
 const body=text(b.body,6000),title=text(b.title,160);
 if(!body)return null;
 if(parent){if(!visible(parent,user))return null;
  if(b.action==='revise' && parent.author!==user.username)return null;
  if(b.action==='reply' && parent.visibility!=='leadership')return null;
  if(!['reply','revise','share'].includes(b.action))return null;
  if(b.action==='share' && (parent.author!==user.username || parent.visibility!=='private' || role!=='manager'))return null;
  return {author:user.username,author_name:user.name||user.username,category:parent.category,title:parent.title,body,visibility:b.action==='share'?'leadership':parent.visibility,parent_id:parent.id,entry_type:b.action};
 }
 if(role!=='manager'||b.action!=='create'||!title||!CATEGORIES.includes(b.category)||!['private','leadership'].includes(b.visibility))return null;
 return {author:user.username,author_name:user.name||user.username,category:b.category,title,body,visibility:b.visibility,parent_id:null,entry_type:'note'};
}
module.exports={roleOf,visible,makeNote,CATEGORIES};