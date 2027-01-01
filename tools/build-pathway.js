// Regenerate the crawlable archive after editing data/pathway.json.
// No network calls, secrets or build step on the hosting service.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sheets = JSON.parse(read('data/pathway-matches.json'));
const { players, season, badges, seasonSources } = JSON.parse(read('data/pathway.json'));
const former = new Set(Object.values(JSON.parse(read('data/first-team-matchday-review.json')).clubUpdate?.former || {}));
const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const base = 'https://raynerslanefc.co.uk/';
const url = base + 'pathway.html';
const title = 'The Lane Pathway | Rayners Lane FC Players Past & Present';
const desc = 'Meet the Rayners Lane FC players who reached professional football, came through club academies or stepped into the first team from local youth and college sides.';
const groups = { all:'All players', after:'After the Lane', pro:'Pro careers', academy:'Academies', development:'Development', education:'College', trials:'Trials', rep:'Representative' };
const labels = { ...groups, after:'After the Lane', pro:'Professional football', academy:'Club academy', development:'Development football', education:'College football', trials:'Club trials', rep:'Representative football' };
const schema = {
  '@context':'https://schema.org', '@type':'CollectionPage', '@id':url+'#collection', url,
  name:'The Lane Pathway', description:desc, inLanguage:'en-GB', isPartOf:{'@id':base+'#website'},
  about:{'@id':base+'#team'}, breadcrumb:{'@id':url+'#breadcrumb'},
  mainEntity:{'@type':'ItemList',numberOfItems:players.length,itemListElement:players.map((p,i)=>({
    '@type':'ListItem',position:i+1,item:{'@type':'Person',name:p.name,url:url+'#'+p.id}
  }))}
};
const squad = read('squad.html');
const shareMetadata = require('./share/metadata');
const head = shareMetadata(squad.slice(0,squad.indexOf('<!-- lane-schema:end -->'))
  .replaceAll('squad.html','pathway.html')
  .replaceAll('The Squad | Rayners Lane FC',esc(title))
  .replaceAll('The Squad','The Lane Pathway')
  .replaceAll(squad.match(/name="description" content="([^"]+)"/)[1],esc(desc))
  .replace('lang="en"', 'lang="en-GB"'), 'pathway');
const arrow = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
function picture(p, eager=false) {
  if (p.matchPhoto) {
    const {alt, credit} = p.matchPhoto;
    return '<img data-no-opt class="pw-face pw-cutout" src="'+esc(p.portrait)+'" width="720" height="900" loading="lazy" alt="'+esc(alt)+'" data-credit="© '+esc(credit)+'">';
  }
  if (p.portrait) return '<img data-no-opt class="pw-face" src="'+esc(p.portrait)+'" width="720" height="900" alt="'+esc(p.name)+(p.shirt?' — personalised Lane shirt':' — portrait')+'" '+(eager?'fetchpriority="high"':'loading="lazy" decoding="async"')+'>';
  const initials = p.name.split(' ').map(word=>word[0]).join('');
  return '<span class="pw-type" aria-hidden="true">'+esc(initials)+'</span>';
}
function affiliation(p) {
  if (!p.club) return '';
  return '<a class="pw-affiliation" href="'+esc(p.clubSource)+'" target="_blank" rel="noopener"><img data-no-opt width="46" height="46" loading="lazy" alt="" src="'+esc(badges[p.club].file)+'"><span><small>'+(former.has(p.id) ? 'Former club' : season+' club record')+'</small>'+esc(p.club)+'</span>'+arrow+'</a>';
}
function external(href, text) {
  return '<a target="_blank" rel="noopener" href="'+esc(href)+'">'+text+'</a>';
}
// Count exactly one return for each season. Team sheets are independent evidence,
// never extra appearances. An unknown split must stay unknown, even for a keeper.
function figures(row) {
  const {appearances:a, starts:s, goals:g} = row;
  return [a, s, a == null || s == null ? null : a - s, g];
}
function number(value, minimum) {
  return value == null ? '—' : String(value) + (minimum ? '+' : '');
}
function seasonRow(row) {
  const src = seasonSources[row.source];
  const heading = src ? external(src.url, row.season+'<small>'+esc(src.label)+'</small>') : row.season;
  const special = {youth:'Under-18s', squad:'Squad member', 'player-manager':'Player-manager'}[row.status];
  const values = special ? '<td colspan="4">'+special+'</td>' :
    figures(row).map(n=>'<td>'+number(n,row.status==='minimum')+'</td>').join('');
  return '<tr><th scope="row">'+heading+'</th>'+values+'</tr>';
}
function matchLog(id) {
  const items = [];
  for (const m of sheets.matches) {
    const role = m.starts.includes(id) ? 'Started' : m.cameOn.includes(id) ? 'Came on' :
      m.bench.includes(id) ? 'Bench listed' : '';
    if (!role) continue;
    const score = m.goals[id] ? ' · '+m.goals[id]+(m.goals[id]===1?' goal':' goals') : '';
    items.push('<li>'+external(m.url,esc(m.date)+' · '+esc(m.fixture))+'<span>'+role+score+'</span></li>');
  }
  if (!items.length) return '';
  return '<details class="pw-matches"><summary>Match sheets ('+items.length+')</summary>'+
    '<div>Football Web Pages · Bench listings alone do not count as appearances.</div><ul>'+items.join('')+'</ul></details>';
}
function record(p) {
  const rows = p.seasons;
  const counted = rows.filter(r=>r.appearances != null);
  const totals = ['appearances','starts','goals'].map(key =>
    counted.length && counted.every(r=>r[key]!=null) ? counted.reduce((n,r)=>n+r[key],0) : null);
  const [appearances,starts,goals] = totals;
  const current = rows.some(r=>r.season===sheets.season);
  const minimum = rows.some(r=>r.status==='minimum');
  const coverage = p.playerTotal ? 'Player total' : minimum ? 'Confirmed minimum' : !counted.length ?
    'Totals unknown' : current ? 'To '+sheets.through : 'Recorded total';
  const labels = ['Appearances','Starts','Sub apps','Goals'];
  const values = figures(p.playerTotal || {appearances,starts,goals});
  const note = p.playerTotal ?
    'Charlie confirms '+p.playerTotal.appearances+' appearances for the Lane. The records below account for '+appearances+
    ' ('+starts+' starts and '+(appearances-starts)+' as a substitute). The remaining '+(p.playerTotal.appearances-appearances)+
    ' have yet to be assigned to seasons. The club confirms his 2024/25 squad place.' : p.recordNote;
  const qualifier = p.playerTotal ? 'Player account' : !counted.length || minimum ? 'Archive note' : p.archiveNote ? 'Archive note' : 'Records differ';
  return `<section class="pw-record" aria-label="Rayners Lane career">
        <div class="pw-ribbon"><span>Lane career</span><span>${coverage}</span></div>
        <dl class="pw-figures">${labels.map((key,i)=>'<div><dt>'+key+'</dt><dd>'+number(values[i],minimum)+'</dd></div>').join('')}</dl>
        <div class="pw-ledger">
          <table aria-label="Rayners Lane record by season">
            <thead><tr><th scope="col">Season</th><th scope="col">Apps</th><th scope="col">Starts</th><th scope="col">Sub</th><th scope="col">Goals</th></tr></thead>
            <tbody>${rows.map(seasonRow).join('')}</tbody>
          </table>
          ${note ? '<div class="pw-caveat"><strong>'+qualifier+'</strong> '+esc(note)+'</div>' : ''}
          ${current ? matchLog(p.id) : ''}
        </div>
      </section>`;
}
function archive(p) {
  if (!p.gallery?.length) return '';
  return `<div class="pw-archive-photos">${p.gallery.map(photo=>`
        <div data-src="${esc(photo.src)}" data-alt="${esc(photo.alt)}">
          <a href="${esc(photo.source)}" target="_blank" rel="noopener"${photo.title ? ' title="'+esc(photo.title)+'"' : ''}>${esc(photo.credit)}</a>${photo.licenseUrl ? ' · <a href="'+esc(photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(photo.license)+'</a>' : ''}
        </div>`).join('')}
      </div>`;
}
function card(p,i) {
  const links = new Map(p.evidence.map(item=>[item.url,item.label]));
  const sources = new Set(p.seasons.map(r=>seasonSources[r.source]?.url));
  for (const [url,label] of [[p.lane,'Lane record'],[p.career,'Career record'],[p.more,'Further reading']]) {
    if (url && !sources.has(url) && !links.has(url)) links.set(url,label);
  }
  if (p.matchPhoto) {
    links.set(p.reference,'Original photo');
    links.set(p.matchPhoto.sheet,'Team sheet');
  }
  const surname = p.name.match(/(?:De Lacy-Turner|Dos Reis Guerra|[^ ]+)$/)[0];
  const firstName = p.name.slice(0,-surname.length).trim();
  const count = (p.gallery?.length || 0) + 1;
  return `  <details class="pw-player" data-group="${p.group}" id="${p.id}">
    <summary aria-label="Read about ${esc(p.name)}">
      <span class="pw-photo">${picture(p)}<span class="pw-num">/ ${String(i+1).padStart(2,'0')}</span>${count>1 ? '<span class="pw-count" aria-label="'+count+' images"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="3" width="15" height="14" rx="1"/><path d="M3 7v14h14M7 14l4-4 4 4 3-3 3 3"/></svg>'+count+'</span>' : ''}<span class="pw-plus" aria-hidden="true"></span></span>
      <span class="pw-name"><span>${esc(firstName)}</span> ${esc(surname)}</span>
      <span class="pw-route">${esc(p.route)}</span>
    </summary>
    <div class="pw-bio">
      <div class="pw-meta">${labels[p.group]} <span>${former.has(p.id) ? 'Former player' : 'Lane'} · ${p.seasons.map(r=>r.season).join(' · ')}</span></div>
      ${record(p)}
      <p>${esc(p.story)}</p>
      ${p.aliases ? '<span hidden class="pw-aliases">'+esc(p.aliases.join(' '))+'</span>' : ''}
      ${p.shirt ? '<p class="pw-photo-credit">Personalised shirt · Illustrative number. <a href="contact.html">Share a photo with the club</a></p>' : ''}
      ${p.matchPhoto ? '<p class="pw-photo-credit">No. '+p.matchPhoto.no+' · '+esc(p.matchPhoto.caption)+'<br>Photograph © '+esc(p.matchPhoto.credit)+'</p>' : ''}
      ${affiliation(p)}
      ${archive(p)}
      <div class="pw-records">${[...links].map(([url,label])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(label)+arrow+'</a>').join('')}</div>
    </div>
  </details>`;
}
const features = [
  ['reece-jhuti', 'Leyton Orient scholar'],
  ['jake-tabor', 'Two finals. Four goals.'],
  ['marvin-sordell', 'Olympian. Cup winner.']
];
const hero = features.map(([id,line])=>{
  const p=players.find(x=>x.id===id);
  return `<a class="pw-panel" href="#${id}" aria-label="Read about ${esc(p.name)}">${picture(p,true)}<span class="pw-credit"><strong>${esc(p.name).replace(' Singh ', ' <span>Singh </span>')}</strong><small>${line}</small></span></a>`;
}).join('\n');
const html = head+`<!-- lane-schema:end -->
  <script type="application/ld+json" id="lane-pathway">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
  <link rel="stylesheet" href="css/edition.css">
  <link rel="stylesheet" href="css/kl.css">
  <link rel="stylesheet" href="css/p-pathway.css?v=4">
</head>
<body>
<div id="nav-placeholder"></div>
<main id="lane-main" class="pw" tabindex="-1">
  <section class="pw-hero" aria-labelledby="pw-title">
    <div class="kl-wrap">
      <div class="pw-lead">
        <h1 id="pw-title">The Lane <em>Pathway</em></h1>
        <p>From Tithe Farm to the Football League. From the Premier League to Harrow. Meet the players who wore the yellow and green.</p>
        <a href="#players" class="kl-btn kl-btn--solid">Meet the ${players.length} players ${arrow}</a>
      </div>
    </div>
    <div class="pw-panels">${hero}</div>
  </section>
  <section class="pw-archive kl-wrap" id="players" aria-labelledby="pw-directory">
    <div class="pw-top"><h2 class="kl-h2" id="pw-directory">The players<sup id="pw-count">${players.length}</sup></h2>
      <label class="pw-search" hidden><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="pw-search" type="search" placeholder="Search by player or club" aria-label="Search by player or club" autocomplete="off"></label>
    </div>
    <div class="pw-filters" role="group" aria-label="Filter by football background" hidden>
      ${Object.entries(groups).map(([key,value])=>'<button type="button" data-filter="'+key+'" aria-pressed="'+(key==='all')+'">'+value+'</button>').join('\n      ')}
    </div>
    <p class="pw-note" id="pw-note">Choose a player for their story, Lane career and season records.</p>
    <div class="pw-key">Totals cover recorded first-team appearances for the Lane. Select a season to see its source. Sub means the player came on. A plus sign marks a confirmed minimum. A dash means the figure is unknown. Youth and squad listings add no appearances.</div>
    <span class="pw-status" role="status"></span>
    <div class="pw-empty" hidden><p>No matching players. Try another name or club.</p><button type="button" class="kl-btn kl-btn--solid">Show everyone</button></div>
    <div class="pw-grid">
${players.map(card).join('\n')}
    </div>
    <aside class="pw-end">
      <div><h2>Part of the story?</h2><p>Club badges show a documented appearance or squad listing in ${season}. Players can represent more than one club in a season. If you have a team sheet, a photo or a correction to share, we’d love to hear from you.</p></div>
      <a class="kl-btn kl-btn--solid" href="contact.html">Contact the club ${arrow}</a>
      <a class="kl-more" href="#pw-title">Back to the top</a>
    </aside>
  </section>
  <dialog class="pw-dialog" aria-labelledby="pw-who">
    <button class="pw-close" type="button" aria-label="Close player story" autofocus><span aria-hidden="true">×</span></button>
    <div class="pw-page"></div>
    <div class="pw-controls"><button aria-label="Previous player" type="button" data-step="-1">${arrow} Previous</button><button id="pw-copy" type="button" aria-live="polite">Copy profile link</button><button aria-label="Next player" type="button" data-step="1">Next ${arrow}</button></div>
  </dialog>
</main>
<div id="footer-placeholder"></div>
<script src="js/consent.js?v=1"></script>
<script src="js/components.js"></script>
<script src="js/pathway.js?v=6"></script>
</body>
</html>
`.replace(/^ +$/gm, '');
if (process.argv.includes('--check')) {
  if (read('pathway.html')!==html) throw Error('Run node tools/build-pathway.js');
} else fs.writeFileSync(path.join(root, 'pathway.html'),html);
