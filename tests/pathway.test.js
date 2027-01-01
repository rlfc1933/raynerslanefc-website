const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.join(__dirname,'..');
const file = name => fs.readFileSync(path.join(root,name),'utf8');
const {players,badges} = JSON.parse(file('data/pathway.json'));
const html = file('pathway.html');

test('the checked-in archive matches the source and builds offline', () => {
  cp.execFileSync(process.execPath, ['tools/build-pathway.js','--check'], {cwd:root});
});
test('profiles have unique links, evidence and real local assets', () => {
  const keys = new Set();
  for(const p of players) {
    assert.match(p.id,/^[a-z0-9-]+$/);
    assert.ok(!keys.has(p.id), p.id);
    keys.add(p.id);
    assert.ok(html.includes('id="'+p.id+'"'));
    assert.ok(html.includes(p.story.replaceAll('&','&amp;')));
    for(const url of [p.lane,p.career,...(p.club?[p.clubSource]:[])]) assert.equal(new URL(url).protocol,'https:');
    assert.ok(p.story && p.route && p.season);
    if (p.portrait) {
      assert.ok(p.reference, 'Missing reference for '+p.name);
      const bytes=fs.readFileSync(path.join(root,p.portrait));
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      assert.ok(bytes.length>5000);
    }
    if(p.club) assert.ok(fs.statSync(path.join(root,badges[p.club].file)).size>350);
  }
  for(const [,id] of html.matchAll(/class="pw-panel" href="#([^"]+)"/g)) assert.ok(keys.has(id));
  assert.equal((html.match(/<details class="pw-player"/g)||[]).length,players.length);
});
test('search crawlers see the same players and order as the archive', () => {
  const data=JSON.parse(html.match(/id="lane-pathway">(.+?)<\/script>/)[1]);
  assert.equal(data.mainEntity.numberOfItems,players.length);
  assert.deepEqual(data.mainEntity.itemListElement.map(({item})=>item.name),players.map(p=>p.name));
  assert.ok(fs.existsSync(path.join(root,'img/pathway/cover.jpg')));
  for(const p of ['squad.html','history.html','js/components.js','sitemap.xml','netlify/functions/sitemap.js','llms.txt']) {
    assert.ok(file(p).includes('pathway.html'),p);
  }
});

test('each player has a picture and match photos have the right credit and team sheet', () => {
  for (const p of players) {
    assert.ok(p.portrait, p.name);
    const card = html.split('id="'+p.id+'">')[1].split('</details>')[0];
    assert.ok(card.includes('src="'+p.portrait+'"'), p.name);
    if (p.matchPhoto) {
      assert.ok(card.includes('pw-cutout') && !card.includes('AI portrait'), p.name);
      assert.ok(p.matchPhoto.alt?.includes(p.name), p.name);
      assert.ok(card.includes('alt="'+p.matchPhoto.alt+'"'), p.name);
      assert.ok(card.includes('data-credit="© '+p.matchPhoto.credit+'"'), p.name);
      assert.ok(card.includes('href="'+p.matchPhoto.sheet+'"'), p.name);
      assert.ok(card.includes('href="'+p.reference+'"'), p.name);
    }
  }
});
test('archive photos have credits and links, and load only when requested', () => {
  for (const p of players) {
    const card = html.split('id="'+p.id+'">')[1].split('</details>')[0];
    assert.ok(p.gallery?.length, p.name);
    for (const photo of p.gallery) {
      assert.ok(photo.credit && photo.alt, p.name);
      assert.equal(new URL(photo.source).protocol,'https:');
      const src = photo.src.replaceAll('&','&amp;');
      assert.ok(card.includes('data-src="'+src+'"'),p.name);
      assert.ok(!card.includes(' src="'+src+'"'),p.name);
      assert.ok(card.includes('href="'+photo.source.replaceAll('&','&amp;')+'"'),p.name);
      assert.ok(card.includes(photo.credit.replaceAll('&','&amp;')),p.name);
      if (!src.startsWith('https://')) assert.ok(fs.existsSync(path.join(root,photo.src)),p.name);
      if (photo.license || photo.source.includes('commons.wikimedia.org')) {
        assert.match(photo.licenseUrl,/^https:\/\/creativecommons\.org\//);
        assert.ok(card.includes('href="'+photo.licenseUrl+'"') && card.includes(photo.license),p.name);
      }
    }
  }
});
test('appearance totals, starts, substitute appearances and goals come from a linked record', () => {
  for (const p of players) {
    const card = html.split('id="'+p.id+'">')[1].split('</details>')[0];
    const numbers = [...card.matchAll(/<dd>(\d+)<\/dd>/g)].map(match=>Number(match[1]));
    if (!p.stats) {
      assert.ok(!card.includes('class="pw-record"'),p.name);
      continue;
    }
    const {appearances,starts,goals,source} = p.stats;
    assert.equal(new URL(source).protocol,'https:');
    assert.ok(card.includes('href="'+source.replaceAll('&','&amp;')+'"'),p.name);
    assert.deepEqual(numbers,[appearances,starts,appearances-starts,goals],p.name);
  }
});
