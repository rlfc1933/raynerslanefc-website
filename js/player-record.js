/* GATE 7 — the club's computed record of a player, for the pages that show it.
 *
 * data/players.json stays the owner of WHO is in the squad — name, number,
 * position, photograph. That is the club's to maintain and nothing here writes
 * to it. This adds recorded statistics and, where the club has no biography,
 * a sourced highlight from js/player-highlights.js.
 *
 * Two rules the pages built on this must keep:
 *
 *   A number that has not been established is shown as "–", never as 0. A zero
 *   is a claim — "he has played no games" — and it is a different statement
 *   from "the club has not counted".
 *
 *   Minutes are shown only where they are known. A season containing one match
 *   whose substitutions were never recorded has no defensible minutes total,
 *   so it does not get one.
 */
(function () {
  'use strict';

  var API = '/.netlify/functions/football-data';
  var cache = null;
  var detailCache = Object.create(null);

  /** The season record for every confirmed player, keyed by data/players.json id. */
  function season() {
    if (cache) return cache;
    cache = fetch(API + '?what=squad')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return (j && j.ok && j.players) ? j.players : {}; })
      // A missing record is not an error state for the page. The squad still
      // renders; it simply has no statistics beside it yet.
      .catch(function () { return {}; });
    return cache;
  }

  /** One player's full record. Only confirmed identities have one. */
  function detail(slug) {
    if (!slug) return Promise.resolve(null);
    if (detailCache[slug]) return detailCache[slug];
    detailCache[slug] = fetch(API + '?what=player&p=' + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return (j && j.ok) ? j.player : null; })
      .catch(function () { return null; });
    return detailCache[slug];
  }

  /** Has anything actually been established about this player? */
  function hasRecord(s) {
    if (!s) return false;
    return (s.appearances || 0) > 0 || (s.starts || 0) > 0 || (s.goals || 0) > 0
      || (s.unusedSubstitute || 0) > 0 || (s.yellowCards || 0) > 0 || (s.redCards || 0) > 0;
  }

  // Profiles can enrich a known club ID, never introduce a player. Keep each
  // set of totals together so the date and attribution apply to every figure.
  function profile(player, live) {
    var entries = window.LaneProfiles || {};
    var entry = Object.hasOwn(entries, player.id) ? entries[player.id] : {};
    var moment = (window.LaneMoments || {})[player.id];
    var authored = String(player.bio || '').trim() || String((live && live.bio) || '').trim();
    var bio = authored || String(entry.bio || '').trim();
    if (!authored && moment && bio === moment[2]) bio = '';

    var stats = hasRecord(live) ? live : null;
    var manual = player.apps > 0 || player.goals > 0 || player.assists > 0;
    var snapshot = !stats && !manual && entry.snapshot;
    var sources = [];
    if (bio && !authored && /^https:\/\//i.test(entry.source) && (!snapshot || entry.source !== snapshot.url)) {
      sources.push({ label: 'Profile source', url: entry.source });
    }
    var fromFA = !!(snapshot && snapshot.url && snapshot.url.indexOf('https://fulltime.thefa.com/') === 0);
    if (snapshot && /^https:\/\//i.test(snapshot.url)) {
      sources.push({ label: fromFA ? 'FA Full-Time' : 'Football Web Pages', url: snapshot.url });
    }
    return {
      bio: bio,
      stats: stats || snapshot || null,
      isSnapshot: !!snapshot,
      isFA: fromFA,
      note: snapshot ? (snapshot.recentOnly
        ? 'Three home fixtures · 12–28 December 2026'
        : (fromFA ? '2026/27 · FA figures to 28 December 2026' +
            (snapshot.appearances !== snapshot.starts + snapshot.substituteAppearances
              ? '. The FA lists ' + snapshot.appearances + ' appearances, ' + snapshot.starts +
                ' starts and ' + snapshot.substituteAppearances + ' substitute appearances. The breakdown differs from the total.' : '') : '2026/27 · All competitions to 28 December 2026'))
        : (bio && !authored ? 'Profile as of 28 December 2026' : ''),
      sources: sources
    };
  }

  /** A recorded number, or an em-dash. Never a fabricated nought. */
  function stat(v) {
    return (v == null) ? '–' : String(v);
  }

  /** Minutes, or nothing at all. */
  function minutes(s) {
    if (!s || !s.minutesKnown || s.minutes == null) return null;
    return s.minutes;
  }

  /** Plain English for a match row, in the club's voice. */
  function describe(m) {
    if (!m) return '';
    var bits = [];
    if (m.unusedSubstitute) bits.push('Unused substitute');
    else if (m.started) bits.push('Started');
    else if (m.substitute) bits.push('Substitute');
    if (m.goals === 1) bits.push('1 goal');
    else if (m.goals > 1) bits.push(m.goals + ' goals');
    if (m.ownGoals) bits.push(m.ownGoals > 1 ? m.ownGoals + ' own goals' : 'Own goal');
    if (m.redCards) bits.push('Sent off');
    else if (m.yellowCards) bits.push(m.yellowCards > 1 ? m.yellowCards + ' bookings' : 'Booked');
    return bits.join(' · ');
  }

  // A place on the bench alone does not count as a substitute appearance.
  function subApps(s) {
    if (!s) return null;
    if (Number.isInteger(s.substituteAppearances)) return s.substituteAppearances;
    if (!Number.isInteger(s.appearances) || !Number.isInteger(s.starts) ||
        s.starts < 0 || s.starts > s.appearances) return null;
    return s.appearances - s.starts;
  }

  window.LaneRecord = {
    subApps: subApps,
    season: season, detail: detail, profile: profile,
    hasRecord: hasRecord, stat: stat, minutes: minutes, describe: describe,
  };
})();
