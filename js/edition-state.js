/* The homepage and the check-in endpoint use the same club-time window.
   The result can still lead Club Now after the programme promotion ends. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./match-time'));
  else root.LaneEditionState = factory(root.MatchTime);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (mt) {
  'use strict';
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: mt.CLUB_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const normal = value => String(value || '').trim().toLowerCase();

  function sameMatch(fx, report) {
    const row = report._row || report;
    const id = row.fixture_id || report.fixtureId;
    if (id) return id === fx.id;
    // A manually entered scoreboard can outlive its game by months.
    return report.date === fx.date && !!fx.opponent &&
      normal(report.opponent) === normal(fx.opponent) &&
      (report.isHome == null || report.isHome === fx.isHome);
  }

  function calledOff(status) {
    return mt.isCalledOff({status}) || /^(?:canceled|ppd)$/i.test(status || '');
  }

  function ended(status) {
    return calledOff(status) ||
      /^(?:ft|full[ _-]?time|played|final|finished|complete|completed|result|aet)$/i.test(status || '');
  }

  function cancelled(report) {
    const row = report._row || report;
    return [row.period, row.status, report._state, report.state, report.status].some(calledOff);
  }

  function terminal(report) {
    const row = report._row || report;
    return report._result || row.is_final ||
      [row.period, report._state, report.state, report.status].some(ended);
  }

  function stillPlaying(report, now) {
    const row = report._row || report;
    if (report._stale || row.sync_status === 'failing') return false;
    if (row.last_synced_at && !row.manual_override &&
        now - Date.parse(row.last_synced_at) > 180000) return false;
    const phase = row.period || report._state || report.state;
    return row.is_live || report.isLive || mt.LIVE_PERIODS.includes(phase) ||
      phase === 'live' || phase === 'delayed';
  }

  // Live registry timing wins. Either source can veto a cancelled game.
  // The season importer sometimes marks an in-progress fixture played before
  // it has a score. As in football/read.js, wait for a real result in that case.
  function withRegistry(club, registry) {
    const list = Array.isArray(club) ? club : club && club.fixtures;
    const rows = Array.isArray(registry) ? registry : registry && registry.fixtures;
    const merged = new Map((Array.isArray(list) ? list : []).filter(Boolean).map(f => [f.id, f]));
    if (Array.isArray(rows)) for (const row of rows) {
      if (!row || !row.id) continue;
      const fx = merged.get(row.id);
      if (fx && (calledOff(fx.status) || fx.superseded)) continue;
      const entry = {...fx, ...row};
      if (row.status === 'played' && !row._providerScore && row.us == null && row.them == null &&
          fx && fx.status === 'scheduled') entry.status = 'scheduled';
      if (row.kickoffAt) {
        const ms = Date.parse(row.kickoffAt);
        if (!Number.isFinite(ms)) continue;
        entry.kickoffEpoch = ms;
        entry.date = day.format(ms).split('/').reverse().join('-');
        entry.kickoff = mt.formatKickoffClub(ms);
      }
      if (!entry.oppCrest) entry.oppCrest = row.isHome ? row.awayCrest : row.homeCrest;
      merged.set(row.id, entry);
    }
    return Array.from(merged.values());
  }

  function resolve(fixtures, editions, live, now = Date.now()) {
    const list = Array.isArray(fixtures) ? fixtures : fixtures && fixtures.fixtures;
    const issues = Array.isArray(editions) ? editions : editions && editions.editions;
    const reports = (Array.isArray(live) ? live : [live]).filter(Boolean);
    const result = {edition: null, fixture: null, next: null, kickoff: null};
    if (!Array.isArray(list) || !Number.isFinite(now)) return result;
    const today = day.format(now);
    let nextAt = Infinity;
    for (const fx of list) {
      if (!fx || calledOff(fx.status) || fx.superseded || fx.kickoffTimeConfirmed === false) continue;
      if (!fx.kickoff && !fx.kickoffAt && !fx.kickoff_time && !fx.scheduled_kickoff && fx.kickoffEpoch == null) continue;
      const ko = mt.kickoffEpoch(fx);
      if (!Number.isFinite(ko)) continue;
      const match = reports.filter(report => sameMatch(fx, report));
      // The provider may mark the first live score as a result. A score or
      // full-time signal must never withdraw today's published home edition.
      // Still exclude finished fixtures from "next" and honour call-offs.
      if (match.some(cancelled)) continue;
      if (ko > now && (!mt.isPlayable(fx) || ended(fx.status) || match.some(terminal))) continue;
      const playing = match.some(report => stillPlaying(report, now));
      if (ko > now && ko < nextAt && !playing && fx.status !== 'delayed') {
        nextAt = ko;
        result.next = fx;
      }
      if (fx.isHome !== true || !fx.id || !fx.date || day.format(ko) !== today ||
          !Array.isArray(issues)) continue;
      const issue = issues.find(item => item && item.published === true &&
        item.fixtureId === fx.id && item.date === fx.date && normal(item.opponent) === normal(fx.opponent));
      if (issue && (!result.edition || result.kickoff < ko && now >= ko)) {
        result.edition = issue;
        result.fixture = fx;
        result.kickoff = ko;
      }
    }
    if (!result.edition && result.next) result.kickoff = nextAt;
    return result;
  }

  return {resolve, withRegistry};
});
