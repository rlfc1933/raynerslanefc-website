// Render published package terms and direct partners for initial HTML and no-JS visitors.
'use strict';
const fs=require('node:fs');
const sponsors=require('../data/sponsors.json').sponsors;
const config=require('../data/config.json').sponsorship||{};
const esc=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');
let s=fs.readFileSync('investment.html','utf8');
const list=sponsors.filter(x=>x.active!==false&&!x.unconfirmed).map(x=>{
  const name=/^https:\/\//i.test(x.url||'')?'<a class="inv-partner__name" href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.name)+'</a>':'<span class="inv-partner__name">'+esc(x.name)+'</span>';
  return '<li class="inv-partner">'+name+'<span class="inv-partner__role">'+esc(x.role||x.tier||'Club partner')+'</span></li>';
});
s=s.replace(/(<ul class="inv-partners" id="inv-sponsors">)[\s\S]*?<\/ul>/,(_,open)=>open+'\n'+list.join('\n')+'\n    </ul>');
s=s.replace(/(data-entry="(matchball|matchday)"[^]*?data-entry-price>)[^<]*/g,(_,open,key)=>{
  const price=(config.entryPoints||{})[key];
  return open+(/^£\d+(\.\d{2})?$/.test(price)?price+' per home match':'Price on enquiry');
});
fs.writeFileSync('investment.html',s);
