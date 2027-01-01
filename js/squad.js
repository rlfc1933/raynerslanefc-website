/* Rayners Lane FC – first team. Keep published data separate from card artwork. */
document.addEventListener('DOMContentLoaded', loadSquad);

async function loadSquad() {
  function read(file) {
    return fetch('data/' + file + '.json', {cache:'no-cache'})
      .then(r => r.ok ? r.json() : null).catch(() => null);
  }
  const totals = window.LaneRecord.season();
  const [roster, review, directory] = await Promise.all([
    read('squad'), window.LaneSquadReview.read(), read('players')
  ]);
  const players = window.LaneSquadReview.merge(roster || directory, review).map(window.LaneSquadReview.withPortrait);
  if (!players.length) return; // Keep the server-rendered match sheet.
  const profiles = new Map((directory?.players || []).map(p => [p.id, p]));
  const grid = document.getElementById('squad-grid');
  const pick = document.getElementById('sq-pick');
  const groups = new Map([
    ['Goalkeeper', 'Goalkeepers'], ['Defender', 'Defenders'], ['Midfielder', 'Midfielders'],
    ['Forward', 'Forwards'], ['Position pending', 'Other players']
  ]);
  const byPosition = new Map();
  for (const player of players) {
    const position = player.position || player.pos;
    const key = groups.has(position) ? position : 'Position pending';
    if (!byPosition.has(key)) byPosition.set(key, []);
    const previous = profiles.get(player.id) || {};
    byPosition.get(key).push({...previous,...player,position: key,photo:player.photo || previous.photo});
  }
  const tabs = document.querySelectorAll('.sq-filter [data-pos]');
  for (const tab of tabs) {
    tab.hidden = tab.dataset.pos !== 'all' && !Array.from(byPosition.keys()).some(k => k.toLowerCase() === tab.dataset.pos);
  }
  if (!players.some(p => p.matchdayPeriod)) {
    document.querySelector('.sq-period').textContent = 'First team · 2026/27';
    document.querySelector('.sq-list .story-sources').hidden = true;
    const cover = document.querySelector('.sq-cover__portrait');
    const lead = players.find(p => p.artwork?.kind === 'portrait' || p.photo);
    if (lead) cover.src = lead.artwork?.src || lead.photo;
    else cover.hidden = true;
  }
  for (const [position, label] of groups) {
    const group = byPosition.get(position);
    if (!group) continue;
    const section = document.createElement('section');
    section.className = 'squad-group';
    section.dataset.pos = position.toLowerCase();
    const heading = document.createElement('h2');
    heading.className = 'ft-heading';
    heading.id = 'sq-h-' + section.dataset.pos.replace(/ /g,'-');
    heading.textContent = label;
    section.setAttribute('aria-labelledby', heading.id);
    const row = document.createElement('ol');
    row.className = 'squad-row';
    // Lead each position with portraits, while keeping shirt cards in the same group.
    group.sort((a,b) => Number(a.artwork?.kind === 'shirt') - Number(b.artwork?.kind === 'shirt'));
    for (const p of group) {
      const item = document.createElement('li');
      item.className = 'squad-row__item';
      item.id = p.id;
      p.matchSheets = review?.sources || [];
      window.LaneCard.render(item, p);
      totals.then(table => {
        if (table[p.id]) window.LaneCard.render(item, p, table[p.id]);
      });
      row.append(item);
    }
    section.append(heading, row);
    grid.append(section);
  }
  document.getElementById('matchday-fallback').hidden = true;
  for (const p of players.slice().sort((a,b) => a.name.localeCompare(b.name))) {
    pick.add(new Option(p.name, p.id));
  }
  pick.parentNode.hidden = false;
  function show(id) {
    const el = document.getElementById(id);
    if (!el || !grid.contains(el) || !el.classList.contains('squad-row__item')) return;
    if (el.closest('.squad-group').style.display === 'none') tabs[0].click();
    el.scrollIntoView({block:'start'});
    el.querySelector('a')?.focus({preventScroll:true});
  }
  pick.addEventListener('change', () => {
    if (!pick.value) return;
    history.replaceState(null,'','#'+encodeURIComponent(pick.value));
    show(pick.value);
    pick.value = '';
  });
  const followHash = () => show(location.hash.slice(1));
  window.addEventListener('hashchange', followHash);
  if (location.hash) requestAnimationFrame(followHash);
}
