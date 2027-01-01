/* Shared between the team sheet and permanent player links. Artwork never
   supplies a player's number or statistics. */
(function (root) {
  'use strict';
  const fixtures = [
    ['1 Dec','Amersham'], ['4 Dec','Hilltop'], ['12 Dec','Burnham'],
    ['19 Dec','Harefield Utd'], ['28 Dec','N. Greenford']
  ];
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function link(label, url) {
    const el = node('a', '', label);
    if (/^(https:\/\/|\/img\/players\/)/.test(url)) {
      el.href = url;
      el.rel = 'noopener noreferrer';
      el.target = '_blank';
    }
    return el;
  }
  function form(snapshot, sources, full) {
    const row = node('ol','ft-games');
    row.setAttribute('aria-label','December 2026 match sheets');
    const games = snapshot.recent || [];
    fixtures.forEach(([date, club], i) => {
      if (snapshot.recentOnly && i < 2) return;
      const m = games.find(g => g.sheet === i);
      const cell = node('li');
      const info = full && sources?.[i] ? link('',sources[i]) : node('div');
      const parts = m ? m.role.split(' · ') : ['–'];
      const role = node('strong','',parts[0].replace('Started','Start').replace('Unused substitute','Bench'));
      if (!m) {
        role.className = 'ft-absent';
        role.setAttribute('aria-label','Not on the match sheet');
      }
      if (parts[1]) role.append(node('mark','',parts[1].replace('Goal ','G ')));
      info.append(node('small','', date), node('b','',club), role);
      cell.append(info);
      row.append(cell);
    });
    return row;
  }
  function render(host, player, live, full) {
    const record = root.LaneRecord;
    const profile = record.profile(player,live);
    const snapshot = root.LaneProfiles?.[player.id]?.snapshot;
    const moment = root.LaneMoments?.[player.id];
    const art = player.artwork;
    const stats = profile.stats || (player.apps || player.goals ? {
      appearances:player.apps || null, goals:player.goals || null
    } : null);
    const recent = profile.isSnapshot && stats.recentOnly;
    const name = player.name || 'First team';
    const words = name.split(/\s+/);
    const first = words.length > 1 ? words.shift() : '';
    const last = words.join(' ');
    const position = player.position && player.position !== 'Position pending' ? player.position : 'First team';
    const number = player.number || player.no;
    const role = player.former ? 'Former ' + position.toLowerCase() : (number ? 'No. ' + number + ' · ' : '') + position;
    const card = node(full ? 'article' : 'a', 'ft-card' + (full ? '' : ' player-card'));
    if (!full) {
      card.href = 'player.html?id=' + encodeURIComponent(player.id);
      card.setAttribute('aria-label', name + ' · View player profile');
      card.dataset.pos = String(player.position || '').toLowerCase();
    }
    const top = node('div','ft-top');
    const frame = node('div','ft-photo' + (art?.kind === 'shirt' ? ' ft-shirt' : ''));
    const brand = node('div','ft-brand');
    const crest = node('img');
    crest.src = 'img/badge-512.png';
    crest.alt = '';
    crest.width = crest.height = 72;
    crest.setAttribute('data-no-opt','');
    const club = node('div','', 'Rayners Lane FC');
    club.append(node('small','',role + ' / 2026–27'));
    brand.append(crest,club);
    const title = node(full ? 'h1' : 'h3','ft-name');
    title.append(node('span','',first), node('span','',last));
    title.style.setProperty('--first-size',Math.min(7.55,96 / Math.max(first.length,1)) + 'cqw');
    title.style.setProperty('--last-size',Math.min(13.7,137 / Math.max(last.length,1)) + 'cqw');
    top.append(frame,brand,title);
    const bar = node('div','ft-band');
    if (player.former) {
      bar.append(node('span','','Former player · Lane record'),node('span','',profile.isSnapshot ? 'To 28 December 2026' : '2026/27'));
    } else if (profile.isSnapshot) {
      bar.append(node('span','',recent ? 'Three home games' : 'Season so far · All competitions'),
        node('span','',recent ? '12–28 December 2026' : 'To 28 December 2026'));
    } else {
      bar.append(node('span','',stats ? 'Season so far' : 'Player profile'),node('span','','Club record · 2026/27'));
    }
    card.append(top,bar);
    if (stats) {
      const cells = node('dl','ft-stats');
      for (const [label, value] of [['Appearances',stats.appearances],['Starts',stats.starts],['Sub apps',record.subApps(stats)],['Goals',stats.goals]]) {
        const pair = node('div');
        pair.append(node('dt','',label),node('dd','',record.stat(value)));
        cells.append(pair);
      }
      card.append(cells);
      if (profile.isFA && stats.appearances !== stats.starts + stats.substituteAppearances) {
        card.append(node('p','ft-discrepancy','The FA lists a total that differs from its breakdown of starts and substitute appearances.'));
      }
    }
    if (moment || profile.bio) {
      const story = node('div','ft-story');
      const detail = player.id === 'player-nathan-kpemou'
        ? 'On 19 December he came on after 19 minutes against Harefield United. Two minutes later he put the Lane in front.'
        : moment?.[2];
      const body = [...new Set([profile.bio, detail].filter(Boolean))].join(' ');
      story.append(node('strong','',moment ? 'Match moment / ' + moment[1] + ' / ' + moment[0] : 'At the Lane'),node('p','',body));
      card.append(story);
    }
    if (snapshot) card.append(form(snapshot, player.matchSheets, full));
    const footer = node('div','ft-foot');
    const credit = node('span');
    if (art?.kind !== 'portrait' && !number) {
      credit.textContent = art?.kind === 'shirt' || !player.photo ? 'Illustrative shirt number' : 'Club portrait';
      footer.append(credit);
    }
    footer.append(node('span','',profile.isFA ? 'FA Full-Time / 2026–27' : profile.isSnapshot ? 'Football Web Pages / 2026–27' : 'Rayners Lane FC'));
    card.append(footer);
    if (full) {
      const sources = node('div','ft-links');
      if (player.former) {
        const pathway = node('a','','The Lane Pathway');
        pathway.href = 'pathway.html?player=' + encodeURIComponent(player.former);
        sources.append(pathway);
      }
      for (const source of profile.sources) sources.append(link(source.label,source.url));
      if (art?.reference) sources.append(link('Portrait reference · '+art.reference.credit, art.reference.url));
      if (moment) {
        const more = node('a','','Match report');
        more.href = 'match-centre.html?id=' + encodeURIComponent(moment[3]);
        sources.append(more);
      }
      if (sources.childElementCount) card.append(sources);
    }
    root.showPlayerPortrait(frame, art?.src || player.photo, full ? 'profile' : 'grid', player);
    const photo = frame.querySelector('img');
    if (photo) {
      photo.setAttribute('data-no-opt','');
      photo.alt = full ? (art?.kind === 'shirt' ? 'Named shirt for ' : 'Portrait of ') + name : '';
      photo.addEventListener('error', () => {
        if (number) return;
        credit.textContent = 'Illustrative shirt number';
        footer.prepend(credit);
      });
    }
    const hadFocus = host.querySelector('.ft-card') === document.activeElement;
    host.replaceChildren(card);
    if (hadFocus) card.focus({preventScroll:true});
  }
  root.LaneCard = {render};
})(window);
