// Write tags into the original HTML. Link unfurlers need no browser JS.
const fs = require('node:fs');
const path = require('node:path');
const pages = require('./pages');
const origin = 'https://raynerslanefc.co.uk';
const escape = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function metadata(html, id) {
  const {title,description,alt} = pages[id];
  const url = (html.match(/<link rel="canonical" href="([^"]+)"/)||[])[1];
  if (!url?.startsWith(origin+'/')) throw new Error('Missing canonical for '+id);
  const image = origin + '/img/share/' + id + '.jpg';
  const og = {
    type:id==='innovation'?'article':'website', site_name:'Rayners Lane FC', locale:'en_GB',
    url, title, description, image, 'image:type':'image/jpeg','image:width':'1200','image:height':'630','image:alt':alt
  };
  const twitter = {card:'summary_large_image',title,description,image,'image:alt':alt};
  const tags = (attribute, prefix, obj) => Object.entries(obj).map(([key,value])=>
    '  <meta '+attribute+'="'+prefix+':'+key+'" content="'+escape(value)+'">');
  const output = [...tags('property','og',og), ...tags('name','twitter',twitter)].join('\n');
  let inserted = false;
  const result = html.replace(/^[ \t]*<meta\s+(?:property|name)="(?:og|twitter):[^"]+"[^>]*>[ \t]*\r?\n/gim, () => {
    if (inserted) return '';
    inserted = true;
    return output + '\n';
  });
  if (!inserted) throw new Error('Missing social block in '+id);
  return result;
}
module.exports = metadata;
if (require.main===module) {
  for (const id of Object.keys(pages)) {
    const file = path.resolve(__dirname,'../../'+id+'.html');
    const before = fs.readFileSync(file,'utf8');
    const after = metadata(before,id);
    if (before !== after) fs.writeFileSync(file,after);
  }
}
