// A single set of role descriptions drives the board and the original form.
(function () {
  'use strict';
  const picker = document.getElementById('vo-picker');
  const pitch = picker.querySelector('.vo-pitch');
  const shortcuts = picker.querySelector('.vo-shortcuts');
  const filters = [...picker.querySelectorAll('[data-group]')];
  const items = [...document.querySelectorAll('#vo-list > [data-role]')];
  if (!items.length || items.some(item => !item.id || !item.dataset.groups)) return;

  const roles = items.map((item, index) => {
    const number = String(index + 1).padStart(2, '0');
    const marker = document.createElement('a');
    marker.className = 'vo-marker';
    marker.href = '#' + item.id;
    marker.setAttribute('aria-label', number + ' · ' + item.dataset.role);
    const disc = document.createElement('b');
    disc.textContent = number;
    const caption = document.createElement('span');
    caption.textContent = item.dataset.short;
    marker.append(disc, caption);
    pitch.append(marker);

    const row = document.createElement('li');
    const link = document.createElement('a');
    link.href = marker.hash;
    const key = document.createElement('span');
    key.textContent = number;
    const label = document.createElement('strong');
    label.textContent = item.dataset.role;
    const commitment = [...item.querySelectorAll('dt')].find(term => term.textContent === 'Commitment');
    if (commitment) {
      const hours = document.createElement('small');
      hours.textContent = commitment.nextElementSibling.textContent;
      label.append(hours);
    }
    link.append(key, label);
    row.append(link);
    shortcuts.append(row);
    for (const a of [marker, link]) {
      for (const event of ['pointerenter', 'focus', 'pointerleave', 'blur']) {
        a.addEventListener(event, () => {
          const on = event === 'pointerenter' || event === 'focus';
          marker.classList.toggle('vo-highlight', on);
          link.classList.toggle('vo-highlight', on);
        });
      }
    }
    const back = document.createElement('a');
    back.className = 'vo-return';
    back.href = '#vo-roles-h';
    back.textContent = 'Back to the line-up';
    item.append(back);
    return { item, marker, row, groups:item.dataset.groups.split(' ') };
  });

  // A formation of at most three per row keeps touch targets apart.
  function select(group) {
    for (const b of filters) b.setAttribute('aria-pressed', String(b.dataset.group === group));
    const matching = roles.filter(r => group === 'all' || r.groups.includes(group));
    const n = matching.length;
    shortcuts.classList.toggle('vo-times', n <= 3);
    const lines = n <= 2 ? 1 : n <= 6 ? 2 : 3;
    const perLine = Math.ceil(n / lines);
    const firstLine = n - perLine * (lines - 1);
    roles.forEach(({item, marker, row}, i) => {
      const index = matching.indexOf(roles[i]);
      const active = index >= 0;
      item.hidden = row.hidden = !active;
      marker.inert = !active;
      marker.classList.toggle('vo-off', !active);
      if (!active) {
        marker.style.left = (i + 0.5) * 100 / roles.length + '%';
        marker.style.top = '98%';
        return;
      }
      const line = index < firstLine ? 0 : 1 + Math.floor((index - firstLine) / perLine);
      const col = line ? (index - firstLine) % perLine : index;
      const size = line ? perLine : firstLine;
      marker.style.left = (col + 0.5) * 100 / size + '%';
      marker.style.top = 50 + (line - (lines - 1) / 2) * (lines === 2 ? 40 : 30) + '%';
    });
    document.getElementById('vo-count').textContent = n + (n === 1 ? ' role' : ' roles');
  }
  filters.forEach(b => b.addEventListener('click', () => select(b.dataset.group)));
  // Restore direct links when navigating back to a role outside the last filter.
  window.addEventListener('hashchange', () => {
    const target = items.find(item => location.hash === '#' + item.id);
    if (target && target.hidden) {
      select('all');
      target.focus({preventScroll:true});
      target.scrollIntoView();
    }
  });
  select('all');
  picker.hidden = false;
})();
