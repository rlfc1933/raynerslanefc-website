const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const pages=require('../tools/share/pages');
const metadata=require('../tools/share/metadata');
const {manifest}=require('../tools/share/profiles');

function verifyJPEG(file, seen) {
  const bytes=fs.readFileSync(path.join(root,file));
  assert.equal(bytes.readUInt16BE(),0xffd8,file);
  assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9,file);
  let pos=2;
  while (pos<bytes.length-10 && bytes[pos]===0xff) {
    const marker=bytes[pos+1];
    if ([0xc0,0xc1,0xc2].includes(marker)) {
      assert.deepEqual([bytes.readUInt16BE(pos+7),bytes.readUInt16BE(pos+5)],[1200,630],file);
      assert.ok(!seen.some(x=>x.equals(bytes)),'Duplicate JPEG '+file);
      seen.push(bytes);
      return;
    }
    pos+=2+bytes.readUInt16BE(pos+2);
  }
  assert.fail('Invalid JPEG frame in '+file);
}
test('every menu destination has one complete set of page-specific social tags in static HTML',()=>{
  const menu=read('js/components.js').match(/const menuGroups\s*=\s*\[([\s\S]*?)\n\s*\];/)[1];
  const links=['index',...Array.from(menu.matchAll(/['"]([a-z0-9-]+)\.html['"]/g),m=>m[1])];
  assert.deepEqual(Object.keys(pages).sort(),links.sort());
  const seen=[];
  for (const id of links) {
    const html=read(id+'.html');
    assert.equal(metadata(html,id)===html,true,'Rebuild metadata for '+id);
    const head=html.split('</head>')[0];
    const tags={};
    for (const [,key,value] of head.matchAll(/<meta (?:name|property)="((?:og|twitter):[^"]+)" content="([^"]*)"/g)) {
      assert.ok(!Object.hasOwn(tags,key),id+' duplicates '+key);
      tags[key]=value;
    }
    assert.equal(tags['og:url'],head.match(/<link rel="canonical" href="([^"]+)"/)[1]);
    assert.equal(tags['twitter:card'],'summary_large_image');
    for (const key of ['title','description','image','image:alt']) {
      assert.ok(tags['og:'+key],key+' missing on '+id);
      assert.equal(tags['og:'+key],tags['twitter:'+key]);
    }
    const file='img/share/'+id+'.jpg';
    assert.equal(tags['og:image'],'https://raynerslanefc.co.uk/'+file);
    assert.equal(tags['og:image:width'],'1200');
    assert.equal(tags['og:image:height'],'630');
    assert.equal(tags['og:image:type'],'image/jpeg');
    verifyJPEG(file,seen);
  }
});
test('profile artwork is distinct and the public profiles still match the active card sets',()=>{
  const data=read('data/share-profiles.json');
  assert.equal(manifest()===data,true,'Run node tools/share/profiles.js');
  const entries=JSON.parse(data);
  const seen=[];
  for (const [key,dir] of [['squad','first-team'],['pathway','pathway']]) {
    for(const p of entries[key]) {
      assert.match(p.id,/^[a-z0-9-]+$/);
      assert.ok(p.name&&p.description&&p.alt.includes(p.name));
      verifyJPEG('img/share/'+dir+'/'+p.id+'.jpg',seen);
    }
  }
});
