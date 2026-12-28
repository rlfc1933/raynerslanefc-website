// GATE 4 — the shared football read layer.
//
// One place that answers "what is the next match", "what was the last result",
// "where are we in the table". Before this, the homepage, the fixtures page, the
// programme and the portal each worked it out for themselves from different
// sources — which is how the site ended up offering the match it had just
// played as the next fixture.
//
// Returns NORMALISED records. No provider HTML, no provider vocabulary, no
// cursors. Callers never learn where the facts came from.
'use strict';

const S = require('./store');
const N = require('../fwp/normalise');
const PF = require('../fwp/parse-fixtures');

const CRESTS = require('./crests');
const { crests } = require('../../../../data/crests.json');
const { reviewFixture } = require('./reviewed-fixtures');
const CLUB = 'Rayners Lane';

// A new cup opponent can arrive before the next scheduled crest backfill.
// Resolve a blank from the same club library without changing registry rows.
const bundledCrests = Object.fromEntries(crests.map(c => [N.clubKey(c.name), c.file]));
function crest(team) {
  if (!team) return null;
  return CRESTS.patchFor(team.crest_asset_path, team.canonical_name).keep
    ? team.crest_asset_path : CRESTS.forName(bundledCrests, team.canonical_name);
}

/** Shape one registry fixture into the record every consumer uses. */
function shapeFixture(f, teams) {
  const home = teams[f.home_team_id] || null;
  const away = teams[f.away_team_id] || null;
  const isHome = f.is_home_fixture !== false;
  const opponent = isHome ? (away && away.canonical_name) : (home && home.canonical_name);
  return reviewFixture({
    id: f.internal_fixture_id || ('fwp-' + f.external_fixture_id),
    externalId: f.external_fixture_id,
    season: f.season,
    // The authoritative instant. Consumers compare against Date.now(); they must
    // never re-parse a local date string — that is what broke Los Angeles.
    kickoffAt: f.scheduled_kickoff_at,
    // false: only the date is known (stored at 12:00 London) — show no time.
    kickoffTimeConfirmed: f.kickoff_time_confirmed !== false,
    clubTimezone: f.club_timezone || 'Europe/London',
    homeTeam: home && home.canonical_name,
    awayTeam: away && away.canonical_name,
    homeCrest: crest(home),
    awayCrest: crest(away),
    isHome,
    opponent,
    competition: f.competition_id ? null : null,   // filled by caller from the map
    competitionId: f.competition_id,
    venue: f.venue,
    status: f.fixture_status,
    programmeEligible: !!f.programme_eligible,
    confidence: f.source_confidence,
    _homeTeamId: f.home_team_id,
    _awayTeamId: f.away_team_id,
    // The full-time score as the season sync stored it: the provider's
    // kick-off cell, which becomes "(1) 2 - 2 (1)" once a match is played.
    // Turned into home-away order; see providerScore().
    _providerScore: f.fixture_status === 'played' ? providerScore(f.original_provider_time, isHome) : null,
  });
}

/**
 * The full-time score from the provider's fixture list, or null.
 *
 * football_fixtures has no score columns: the season sync records a played
 * match by storing the provider's kick-off/score cell in
 * original_provider_time ("3 - 3", "(1) 2 - 2 (1)", "(0)0 - 5(1)"). Scores
 * were only ever read from match_state, which is written by the live
 * scoreboard sync — so every match it did not carry (FWP_SYNC_ENABLED off)
 * reached the public site as played with no score, and form stopped dead.
 */
function providerScore(cell, isHome) {
  // The club's FWP list is written from OUR side (an H/A column and one
  // opponent), so its score cell reads "our goals - their goals", home or
  // away. Proof: the official table had us on 4 points from 10 on 9 Oct 2026
  // — only true if Burnham 0-1 (A), Harefield 0-5 (A) and Easington 0-2 (A)
  // were defeats. Reading the cell as home-away turned those into wins.
  const s = PF.parseScore(cell);
  if (!s) return null;
  return isHome === false ? { home: s.away, away: s.home } : { home: s.home, away: s.away };
}

/**
 * Our score and theirs: the live match state first (it is the club's own
 * record, and may carry a correction), the provider's fixture list when the
 * state has no score.
 */
function scoreFor(f, state) {
  if (state && state.home_score != null && state.away_score != null) {
    return { home: state.home_score, away: state.away_score };
  }
  return f._providerScore || null;
}

async function loadTeams() {
  const rows = await S.rest('football_teams?select=id,canonical_name,crest_asset_path,is_rayners_lane') || [];
  const map = {};
  rows.forEach((t) => { map[t.id] = t; });
  return map;
}
async function loadCompetitions() {
  const rows = await S.rest('football_competitions?select=id,canonical_name,competition_type') || [];
  const map = {};
  rows.forEach((c) => { map[c.id] = c; });
  return map;
}

/** The whole season, in kick-off order, already shaped. */
async function season(seasonLabel) {
  const [teams, comps, fixtures] = await Promise.all([
    loadTeams(), loadCompetitions(),
    S.rest('football_fixtures?select=*' +
      (seasonLabel ? '&season=eq.' + encodeURIComponent(seasonLabel) : '') +
      '&order=scheduled_kickoff_at.asc'),
  ]);
  const list = (fixtures || []).map((f) => {
    const shaped = shapeFixture(f, teams);
    const c = comps[f.competition_id];
    shaped.competition = c ? c.canonical_name : null;
    shaped.competitionType = c ? c.competition_type : null;
    shaped.superseded = f.sync_status === 'superseded';
    return shaped;
  });
  return linkRearranged(list);
}

/**
 * A postponed fixture the provider re-issued under a new id points at its
 * re-arranged date. Same opponent, same home/away, same competition, later,
 * not itself called off — in a league that is the same fixture (each side
 * hosts the other once), so "Hilltop H, 11 Aug, P-P" reads "re-arranged:
 * played Tue 8 Sep" instead of "a new date will be announced".
 */
function linkRearranged(list) {
  list.forEach((f) => {
    if (f.status !== 'postponed' || !f.superseded) return;
    const t0 = Date.parse(f.kickoffAt);
    const next = list.filter((g) => g !== f && g.status !== 'postponed' && g.status !== 'cancelled' &&
      g.opponent === f.opponent && g.isHome === f.isHome && g.competitionId === f.competitionId &&
      Date.parse(g.kickoffAt) > t0)
      .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))[0];
    if (next) f.rearrangedTo = { id: next.id, kickoffAt: next.kickoffAt, status: next.status, kickoffTimeConfirmed: next.kickoffTimeConfirmed };
  });
  return list;
}

/**
 * The NEXT fixture — strictly one that has not kicked off yet.
 *
 * "Next" and "happening now" are different questions and were originally one
 * function with a 150-minute grace window, which meant a match in progress was
 * still being offered as the next match. currentFrom() answers the other one.
 *
 * Excludes anything already played: a played fixture with no score in the
 * legacy file is exactly how the site came to count down to the game it had
 * just finished.
 */
/* ── THE MATCH WINDOW ──────────────────────────────────────────────────────
   How long after kick-off a fixture is still THE match. 150 minutes covers
   90 plus a generous half-time, stoppages and a delayed start.

   WHY THIS MATTERS MORE THAN IT LOOKS. On 15 August 2026, 37 minutes into the
   FA Vase tie, the homepage was counting down four days to Burnham and calling
   New Bradwell "LAST · RESULT TO FOLLOW" — while that match was being played.

   A FIXTURE IS NOT DECIDED BY A STATUS FLAG ALONE. Today's tie was already
   carrying fixture_status = 'played' with no score at all. currentFrom()
   required 'scheduled' so it matched nothing; previousFrom() required 'played'
   so it claimed a game still in progress; nextFrom() then promoted the next
   one. One premature flag from the ingest side moved the club's most-read
   panel onto the wrong match.

   So the window is decided by TIME AND RESULT, which are facts, rather than by
   a status column that something upstream can set early. A fixture inside its
   window with no score is being played, whatever the flag says. A fixture with
   a score is over, whatever the flag says. */
const MATCH_WINDOW_MS = 150 * 60000;

/** Has this fixture actually got a result? Nulls are not a nil-nil draw. */
function hasResult(f) {
  return f && f.us != null && f.them != null;
}

/**
 * Is this fixture being played right now?
 * Kicked off, inside the window, and no result recorded yet.
 */
function inMatchWindow(f, nowMs) {
  if (!f || !f.kickoffAt) return false;
  const ko = Date.parse(f.kickoffAt);
  if (!isFinite(ko)) return false;
  const now = nowMs == null ? Date.now() : nowMs;
  return ko <= now && now < ko + MATCH_WINDOW_MS && !hasResult(f);
}

/** A called-off game is not being played, whatever the clock says. */
function calledOff(f) {
  const s = String((f && f.status) || '').toLowerCase();
  return s === 'postponed' || s === 'cancelled' || s === 'abandoned';
}

function nextFrom(list, nowMs) {
  const now = nowMs == null ? Date.now() : nowMs;
  return list
    .filter((f) => f.status === 'scheduled' && f.kickoffAt && Date.parse(f.kickoffAt) > now)
    // A game currently being played is never "next", even if something
    // upstream has left it looking scheduled.
    .filter((f) => !inMatchWindow(f, now))
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))[0] || null;
}

/**
 * The fixture happening NOW — kicked off, not yet recorded as played, and
 * within a plausible match length. This is what the homepage leads with; the
 * live match state decides what it says.
 */
function currentFrom(list, nowMs) {
  const now = nowMs == null ? Date.now() : nowMs;
  return list
    // Deliberately NOT gated on status === 'scheduled'. See MATCH_WINDOW_MS.
    .filter((f) => !calledOff(f))
    .filter((f) => inMatchWindow(f, now))
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))[0] || null;
}

/** The most recently completed fixture. */
function previousFrom(list, nowMs) {
  const now = nowMs == null ? Date.now() : nowMs;
  return list
    .filter((f) => f.status === 'played' && f.kickoffAt && Date.parse(f.kickoffAt) <= now)
    // A match still inside its window with no result has not become the
    // PREVIOUS match yet — that is what put a game in progress under "LAST".
    .filter((f) => !inMatchWindow(f, now))
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))[0] || null;
}

/** The next fixture that would carry a programme. */
function nextProgrammeFrom(list, nowMs) {
  const now = nowMs == null ? Date.now() : nowMs;
  return list
    .filter((f) => f.programmeEligible && f.status === 'scheduled' && f.kickoffAt && Date.parse(f.kickoffAt) > now - 150 * 60000)
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))[0] || null;
}

/**
 * Recent form, from OUR point of view.
 *
 * Orientation matters: a 0-3 away win is a win. Reading the home score as ours
 * would turn half the season upside down.
 */
function formFrom(results, opts) {
  const o = opts || {};
  const list = results
    .filter((r) => r.us != null && r.them != null)
    .filter((r) => (o.leagueOnly ? r.competitionType === 'league' : true))
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))
    .slice(0, o.limit || 5);
  return list.map((r) => ({
    id: r.id, date: r.kickoffAt, opponent: r.opponent, isHome: r.isHome,
    us: r.us, them: r.them,
    outcome: r.us > r.them ? 'W' : (r.us === r.them ? 'D' : 'L'),
    competition: r.competition,
  }));
}

/** Completed fixtures with their scores attached from the live match state. */
async function results(seasonLabel) {
  const list = await season(seasonLabel);
  const played = list.filter((f) => f.status === 'played');
  if (!played.length) return [];
  const ids = played.map((f) => '"' + f.id + '"').join(',');
  const states = await S.rest('match_state?fixture_id=in.(' + encodeURIComponent(ids) +
    ')&select=fixture_id,home_score,away_score,is_final') || [];
  const byFixture = {};
  states.forEach((s) => { byFixture[s.fixture_id] = s; });
  return played.map((f) => {
    const sc = scoreFor(f, byFixture[f.id]);
    const us = sc ? (f.isHome ? sc.home : sc.away) : null;
    const them = sc ? (f.isHome ? sc.away : sc.home) : null;
    return Object.assign({}, f, { us, them, hasScore: us != null && them != null });
  });
}

/** The current confirmed league table, with its freshness. */
async function leagueTable() {
  const snaps = await S.rest('football_league_tables?snapshot_type=eq.current&select=*&order=created_at.desc&limit=1');
  const snap = snaps && snaps[0];
  if (!snap) return null;
  const rows = await S.rest('football_league_table_rows?table_id=eq.' + snap.id +
    '&select=*&order=position.asc') || [];
  return {
    snapshotId: snap.id,
    season: snap.season,
    sourceUpdatedAt: snap.source_updated_at,
    lastSyncedAt: snap.last_synced_at,
    rows: rows.map((r) => ({
      position: r.position, team: r.provider_team_name, teamId: r.team_id,
      played: r.played, won: r.won, drawn: r.drawn, lost: r.lost,
      goalsFor: r.goals_for, goalsAgainst: r.goals_against,
      goalDifference: r.goal_difference, points: r.points,
      isUs: N.sameClub(r.provider_team_name, CLUB),
    })),
  };
}


/**
 * Everything one permanent match page needs, for ANY fixture — past, present or
 * future. The same record drives the upcoming state, the live state and the
 * permanent result, because they are one page that changes, not three pages.
 */
async function fixtureDetail(fixtureId) {
  if (!fixtureId) return null;
  const list = await season(null);
  const idx = list.findIndex((f) => f.id === fixtureId || f.externalId === String(fixtureId));
  if (idx === -1) return null;
  const f = list[idx];

  // Live state and events live in the protected tables the scoreboard uses.
  const [states, events, lineupRows] = await Promise.all([
    S.rest('match_state?fixture_id=eq.' + encodeURIComponent(f.id) + '&select=*'),
    S.rest('match_events?fixture_id=eq.' + encodeURIComponent(f.id) +
      '&retracted_at=is.null&select=*&order=minute.asc,stoppage_minute.asc'),
    S.rest('football_lineups?select=*,football_lineup_players(*,football_players(id,identity_status,public_slug,merged_into_id))&fixture_id=eq.' +
      (await fixtureRowId(f.id))),
  ]);
  const state = (states && states[0]) || null;

  // Is there a PUBLISHED programme for this fixture? The Match Centre shows a
  // button only when there is; before that it shows a sentence, because a
  // control that leads nowhere is worse than an honest explanation.
  let programmePublished = false, programmeState = null;
  try {
    const eds = await S.rest('programme_editions?internal_fixture_id=eq.' + encodeURIComponent(f.id) +
      // Bare values: PostgREST's in.() does not take quoted strings.
      '&state=in.(published_matchday,published_late,full_time_current,archived,published_recovery)&select=state&limit=1');
    if (eds && eds[0]) { programmePublished = true; programmeState = eds[0].state; }
  } catch (e) { /* no programme system yet — the sentence stands */ }

  const sc = scoreFor(f, state);
  const us = sc ? (f.isHome ? sc.home : sc.away) : null;
  const them = sc ? (f.isHome ? sc.away : sc.home) : null;

  return Object.assign({}, f, {
    us, them,
    homeScore: sc ? sc.home : null,
    awayScore: sc ? sc.away : null,
    period: state ? state.period : null,
    matchMinute: state ? state.match_minute : null,
    stoppageMinute: state ? state.stoppage_minute : null,
    isLive: !!(state && state.is_live),
    // The provider's fixture list marking a match played (with its full-time
    // cell stored) is final too: a result with no live scoreboard is still a
    // result, not "awaiting live update" days later.
    isFinal: !!(state && state.is_final) || (f.status === 'played' && !!sc && !(state && state.is_live)),
    referee: state ? state.referee : null,
    lastSyncedAt: state ? state.last_synced_at : null,
    events: (events || []).map((e) => ({
      type: e.event_type, side: e.side, team: e.team,
      player: e.player, assistant: e.assistant,
      minute: e.minute, stoppage: e.stoppage_minute,
      ownGoal: e.own_goal, cardColour: e.card_colour,
    })),
    lineups: shapeLineups(lineupRows, f),
    programmePublished, programmeState,
    previous: list[idx - 1] ? { id: list[idx - 1].id, opponent: list[idx - 1].opponent, kickoffAt: list[idx - 1].kickoffAt } : null,
    next: list[idx + 1] ? { id: list[idx + 1].id, opponent: list[idx + 1].opponent, kickoffAt: list[idx + 1].kickoffAt } : null,
  });
}

/** Registry row id for a fixture, needed to join the line-up tables. */
async function fixtureRowId(internalId) {
  const rows = await S.rest('football_fixtures?internal_fixture_id=eq.' +
    encodeURIComponent(internalId) + '&select=id&limit=1');
  return (rows && rows[0]) ? rows[0].id : 0;
}

function shapeLineups(rows, fixture) {
  if (!rows || !rows.length) return { home: null, away: null, confirmed: false };
  const out = { home: null, away: null, confirmed: false };
  rows.forEach((l) => {
    const players = (l.football_lineup_players || [])
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .map((p) => {
        // GATE 7 — a name links to a page only where a human has confirmed who
        // it belongs to. Everyone else is plain text, which is honest: the club
        // has not said who that is.
        const reg = p.football_players || null;
        const linkable = !!(reg && reg.identity_status === 'confirmed'
          && !reg.merged_into_id && reg.public_slug);
        return {
          name: p.provider_player_name, number: p.shirt_number,
          role: p.lineup_role, isCaptain: p.is_captain,
          enteredMinute: p.entered_minute, exitedMinute: p.exited_minute,
          playerPage: linkable ? '/player.html?p=' + reg.public_slug : null,
        };
      });
    const side = { status: l.status, players,
      starters: players.filter((p) => p.role === 'starter'),
      substitutes: players.filter((p) => p.role === 'substitute' || p.role === 'unused') };
    // Which side is which comes from the fixture, not from row order.
    if (String(l.team_id) === String(fixture._homeTeamId)) out.home = side; else out.away = side;
  });
  // Fall back to positional assignment when the ids were not carried through.
  if (!out.home && !out.away && rows.length === 2) { out.home = null; out.away = null; }
  out.confirmed = !!(out.home && out.away &&
    out.home.starters.length === 11 && out.away.starters.length === 11 &&
    out.home.status === 'confirmed' && out.away.status === 'confirmed');
  return out;
}

module.exports = {
  linkRearranged,
  CLUB, shapeFixture, season, results, leagueTable, fixtureDetail, shapeLineups,
  nextFrom, currentFrom, previousFrom, nextProgrammeFrom, formFrom,
  inMatchWindow, hasResult, MATCH_WINDOW_MS, providerScore,
};
