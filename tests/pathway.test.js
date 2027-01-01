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
    const card = cardFor(p.id);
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
    const card = cardFor(p.id);
    if(p.shirt) {
      assert.ok(shirtIds.has(p.id),p.id);
      assert.equal(p.reference,'https://raynerslanefc.co.uk/img/players/lane-home-back.webp');
      assert.ok(card.includes('Personalised shirt · Illustrative number'));
      assert.ok(card.includes(' — personalised Lane shirt'));
      assert.ok(!p.gallery && !p.matchPhoto && !card.includes('pw-swipe'));
      continue;
    }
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
const shirtIds = new Set(['ahmed-dousa','sam-adetiba','tobi-bolaji','josiah-clayton',
  'jaylen-corbin','germaine-dua','bendie-idikayi','beaumont-pryce','martin-youngah','sammy-zerrout']);
const {seasonSources}=JSON.parse(file('data/pathway.json'));
const sheets=JSON.parse(file('data/pathway-matches.json'));
const cardFor = id => html.split('id="'+id+'">')[1].split('  </details>')[0];
const numbers = part => [...part.matchAll(/<dd>([^<]+)<\/dd>/g)].map(m=>m[1]);
const escaped = url => url.replaceAll('&','&amp;');

test('each season is sourced once and every Lane career total uses starts plus used subs',()=>{
  assert.equal(players.length,115);
  for(const p of players) {
    const card=cardFor(p.id);
    assert.ok(card.includes('class="pw-record"'),p.id);
    assert.ok(p.seasons.length);
    const years=p.seasons.map(r=>r.season);
    assert.deepEqual(years,[...new Set(years)].sort(),p.id);
    assert.equal(p.season,years.at(-1));
    assert.equal(card.match(/<th scope="row">/g).length,years.length);
    if(p.recordNote) assert.ok(card.includes(escaped(p.recordNote)),p.id);
    for (const {url} of p.evidence) {
      assert.equal(new URL(url).protocol,'https:');
      assert.ok(card.includes('href="'+escaped(url)+'"'),p.id);
    }
    let totals=[0,0,0,0];
    for (const row of p.seasons) {
      const {season,source,appearances,starts,goals,status}=row;
      const line=card.split('<tr>').slice(1).find(t=>t.split('</tr>')[0].includes(season))?.split('</tr>')[0];
      assert.ok(line,p.id+' '+season);
      if(status==='squad') {
        assert.equal(season,{'charlie-patmore':'2024/25','toby-nnadozie':'2023/24'}[p.id]);
        if(p.id==='toby-nnadozie')assert.ok(line.includes(escaped(seasonSources[source].url)));
        assert.match(line,/Squad member/);
        assert.equal(appearances,undefined);
        continue;
      }
      const url=seasonSources[source].url;
      assert.equal(new URL(url).protocol,'https:');
      assert.ok(line.includes('href="'+escaped(url)+'"'),p.id+' '+season);
      if(status) {
        if(status==='youth'){
          assert.equal(p.id,'jaden-sharman');
          assert.match(line,/Under-18s/);
          assert.equal(appearances,undefined);
        } else if(status==='minimum'){
          assert.ok(['ben-gill','jay-thorne','lewis-lavender','julian-smith'].includes(p.id));
          assert.ok(line.includes('<td>'+appearances+'+</td><td>—</td><td>—</td><td>'+goals+'+</td>'));
        } else {
          assert.equal(status,'player-manager');
          assert.equal(p.id,'micky-tomkys');
        }
        continue;
      }
      assert.equal(season.slice(2,4),source.slice(2));
      assert.ok([appearances,starts,goals].every(x=>Number.isSafeInteger(x)&&x>=0));
      assert.ok(appearances>=starts);
      const expected=[appearances,starts,appearances-starts,goals];
      assert.deepEqual([...line.matchAll(/<td>(\d+)<\/td>/g)].map(m=>Number(m[1])),expected,p.id);
      totals=totals.map((v,i)=>v+expected[i]);
    }
    if(!p.playerTotal && p.seasons.every(r=>!r.status||r.status==='squad')) {
      assert.equal(p.playerTotal,undefined);
      assert.deepEqual(numbers(card),totals.map(String),p.id);
    }
  }
});

test('the player total is independent of the publicly documented starts and squad listing',()=>{
  const p=players.find(p=>p.id==='charlie-patmore');
  const card=cardFor(p.id);
  assert.deepEqual(numbers(card),['153','—','—','—']);
  assert.deepEqual(p.seasons.map(r=>[r.season,r.appearances,r.starts]),[
    ['2019/20',7,6],['2021/22',44,44],['2022/23',45,45],['2024/25',undefined,undefined],['2025/26',15,15]
  ]);
  assert.match(card,/111 \(110 starts and 1 as a substitute\).*remaining 42/);
  assert.deepEqual(numbers(cardFor('ben-gill')),['1+','—','—','1+']);
  assert.match(cardFor('ben-gill'),/<td>1\+<\/td><td>—<\/td><td>—<\/td><td>1\+<\/td>/);
  assert.deepEqual(numbers(cardFor('micky-tomkys')),['—','—','—','—']);
  assert.equal(cardFor('micky-tomkys').match(/Player-manager/g).length,2);
  assert.deepEqual(numbers(cardFor('james-gurteen')),['22','21','1','3']);
  assert.deepEqual(numbers(cardFor('elliott-buchanan')),['72','57','15','48']);
  assert.deepEqual(numbers(cardFor('courtney-austin')),['25','20','5','19']);
  assert.deepEqual(numbers(cardFor('frank-keita')),['89','75','14','54']);
});

test('dated sheets corroborate selections separately, with every difference explained',()=>{
  const active=players.filter(p=>p.season===sheets.season);
  assert.equal(active.length,19);
  const ids=new Set(active.map(p=>p.id));
  assert.equal(sheets.matches.length,25);
  assert.equal(new Set(sheets.matches.map(m=>m.url)).size,sheets.matches.length);
  assert.equal(sheets.through,sheets.matches.at(-1).date);
  for(const m of sheets.matches) {
    const listed=[...m.starts,...m.cameOn,...m.bench];
    assert.equal(listed.length,new Set(listed).size);
    for(const id of listed) assert.ok(ids.has(id));
    for(const id in m.goals) assert.ok(m.starts.includes(id)||m.cameOn.includes(id));
    assert.equal(new URL(m.url).hostname,'www.footballwebpages.co.uk');
  }
  let differences=0;
  for(const p of active) {
    const card=cardFor(p.id);
    const row=p.seasons.at(-1);
    let starts=0,subs=0,goals=0;
    for(const m of sheets.matches) {
      const start=m.starts.includes(p.id), sub=m.cameOn.includes(p.id);
      starts+=Number(start);
      subs+=Number(sub);
      goals+=m.goals[p.id]||0;
      if(start||sub||m.bench.includes(p.id)) assert.ok(card.includes('href="'+escaped(m.url)+'"'));
    }
    assert.equal(row.goals,goals);
    const differs=row.starts!==starts||row.appearances!==starts+subs;
    assert.equal(Boolean(p.recordNote),differs,p.id);
    if(differs) differences++;
    assert.ok(card.includes(sheets.through));
    assert.ok(card.includes('class="pw-matches"'));
  }
  assert.equal(differences,8);
});

test('the expanded archive keeps squad, youth and partial seasons separate from full returns',()=>{
  assert.deepEqual(players.filter(p=>p.playerTotal).map(p=>p.id),['charlie-patmore']);
  for(const [id,expected] of Object.entries({
    'lewis-lavender':['95+','—','—','10+'],
    'jay-thorne':['10+','—','—','3+'],
    'julian-smith':['16+','—','—','3+'],
    'jaden-sharman':['—','—','—','—'],
    'toby-nnadozie':['9','5','4','0'],
    'max-holland':['28','21','7','4'],
    'connor-maher':['125','101','24','21'],
    'frankie-bircham':['59','53','6','3'],
    'jack-smith':['44','44','0','0'],
    'nathan-webb':['14','1','13','0'],
    'keiran-barnard-white':['22','21','1','3'],
    'jaylen-corbin':['8','6','2','1']
  })) assert.deepEqual(numbers(cardFor(id)),expected,id);
  assert.match(cardFor('connor-maher'),/FA headline gives 40/);
  assert.match(cardFor('max-holland'),/Five more starts/);
  assert.deepEqual(numbers(cardFor('germaine-dua')),['30','23','7','2']);
  assert.match(cardFor('germaine-dua'),/29 games/);
  const ids=players.slice(67);
  assert.equal(ids.length,48);
  assert.equal(new Set(ids.map(p=>p.portrait)).size,48);
  for(const p of ids){
    assert.ok(html.includes('data-filter="'+p.group+'"'));
    assert.ok(!p.shirt || shirtIds.has(p.id));
    assert.ok(p.shirt || p.gallery?.length,p.id);
    assert.equal(p.portrait,'img/pathway/'+p.id+'.webp');
    const card=cardFor(p.id);
    assert.ok(card.includes('class="pw-records"'));
    for(const alias of p.aliases||[]) assert.ok(card.includes(alias));
  }
});
