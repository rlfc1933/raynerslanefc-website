'use strict';
// Only the fields explicitly selected for publication may leave Staff HQ.
const schema={
  digital:['source','metric','value','start','end'],
  testimonials:['partner','quote','outcome'],
  offers:['partner','fixture','url','code','terms','expires'],
  series:['partner','fixture'],
  packages:['name','range','schedule','expires'],
  access:['route','toilets','viewing','expires']
};
function revise(current,change,now=Date.now()){
  const kind=change.kind;
  if(!Object.hasOwn(schema,kind))throw Error('Choose a publication type.');
  if(!Number.isSafeInteger(change.revision)||change.revision!==Number(current.revision||0))throw Error('This list changed. Reopen the editor.');
  const list=current[kind]||[];
  const doc={...current,revision:change.revision+1};
  if(Number.isInteger(change.remove)){
    if(!list[change.remove])throw Error('This entry no longer exists.');
    doc[kind]=list.filter((_,index)=>index!==change.remove);
    return doc;
  }
  if(change.confirm!==true)throw Error('Confirm permission and accuracy before publishing.');
  const entry={approved:true,publicationDate:new Date(now).toISOString()};
  for(const key of schema[kind]){
    const v=String(change.fields?.[key]??'').trim();
    if(!v||v.length>500||/[<>]/.test(v))throw Error('Complete each field with plain text (500 characters maximum).');
    if(['start','end','expires'].includes(key)&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw Error('Check your dates.');
    entry[key]=v;
  }
  if(entry.expires && Date.parse(entry.expires)<=now)throw Error('Choose a future expiry date.');
  if(kind==='digital'){
    if(!/^\d{1,10}$/.test(entry.value)||entry.start>entry.end||Date.parse(entry.end)>now)throw Error('Use a whole number and a completed reporting period.');
    entry.value=Number(entry.value);
  }
  if(kind==='offers'){
    let u;try{u=new URL(entry.url);}catch{}
    if(!u||u.protocol!=='https:'||u.username||u.password||!/^[a-z0-9_-]{1,40}$/i.test(entry.code))throw Error('Use a public HTTPS link and a short offer code.');
  }
  if(['offers','series'].includes(kind)&&list.some(x=>x.fixture===entry.fixture && (!x.expires||Date.parse(x.expires)>now)))throw Error('This fixture already has an entry. Withdraw it first.');
  doc[kind]=kind==='access'?[entry]:[entry,...list];
  return doc;
}
module.exports={revise};
