'use strict';

// Football Web Pages match reports and match details checked 28 December 2026.
// The season list replaces a played game's kick-off with its score. The match
// page, identified by external fixture ID, still carries the original facts.
// Only these dated fixtures qualify. Never give another game the usual ground
// or weekday kick-off just because it has the same home side.
const { sameClub } = require('../fwp/normalise');
const { londonDate } = require('../../../../js/hq-time');
const { parseLondonKickoff } = require('../../../../js/match-time');
const TITHE = 'Tithe Farm Sports & Social Club';
const fixtures = {
  590749: { date: '2026-09-08', opponent: 'Hilltop', home: true, venue: TITHE, stale: '12:00', kickoff: '19:45' },
  578264: { date: '2026-09-29', opponent: 'Harefield United', home: false, venue: 'Preston Park', stale: '15:00', kickoff: '19:30' },
  593622: { date: '2026-10-10', opponent: 'Holyport', home: false, venue: 'Summerleaze Park' },
  594563: { date: '2026-11-21', opponent: 'Camberley Town', home: false, venue: 'Krooner Park' },
  597476: { date: '2027-01-09', opponent: 'Thatcham Town', home: true, venue: TITHE },
  596666: { date: '2027-01-30', opponent: 'Wokingham Town', home: true, venue: TITHE },
};

function reviewFixture(f) {
  const match = fixtures[f.externalId];
  if (!match || !f.kickoffAt || f.isHome !== match.home || !sameClub(f.opponent, match.opponent) ||
      londonDate(f.kickoffAt) !== match.date) return f;
  const result = { ...f };
  if (!String(f.venue || '').trim()) result.venue = match.venue;
  // Correct only the two historic placeholders. Keep later explicit edits.
  if (match.kickoff && f.status === 'played' &&
      Date.parse(f.kickoffAt) === parseLondonKickoff(match.date, match.stale)) {
    result.kickoffAt = new Date(parseLondonKickoff(match.date, match.kickoff)).toISOString();
    result.kickoffTimeConfirmed = true;
  }
  return result;
}

module.exports = { reviewFixture };
