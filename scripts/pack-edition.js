// Usage: node scripts/pack-edition.js <fixture id> <pdf path> <folder with p-01.jpg etc>
// Supply LANE_EDITION_KEY on stdin. The repository is public. Only the cover is public.
const fs = require('node:fs'), crypto = require('node:crypto'), path = require('node:path');
const [id, pdf, pages] = process.argv.slice(2);
const issue = require('../data/game-day-editions.json').editions.find(e=>e.fixtureId===id);
const secret = fs.readFileSync(0,'utf8').trim();
if (!issue || !/^[a-z0-9-]+$/.test(id) || secret.length < 32) throw Error('Missing edition or key');
const key = crypto.createHmac('sha256', secret).update('edition-file:'+id).digest();
const dir = path.resolve('netlify/editions',id);
fs.mkdirSync(dir,{recursive:true});
function seal(name, data) {
  const iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(id+'/'+name));
  const body=Buffer.concat([cipher.update(data),cipher.final()]);
  fs.writeFileSync(path.join(dir,name+'.bin'),Buffer.concat([iv,cipher.getAuthTag(),body]));
}
const bytes=fs.readFileSync(pdf);
if (bytes.length>8000000) throw Error('Optimise the PDF for mobile before packaging');
for (let i=0;i<2;i++) seal('part'+i,bytes.subarray(Math.floor(bytes.length*i/2),Math.floor(bytes.length*(i+1)/2)));
for(let i=1;i<=issue.pages;i++){
 const page=fs.readFileSync(path.join(pages,'p-'+String(i).padStart(2,'0')+'.jpg'));
 if(i===1)fs.writeFileSync('img/programmes/'+id+'.jpg',page);
 else seal('page'+i,page);
}
