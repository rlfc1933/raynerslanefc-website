'use strict';

const {resolve, withRegistry} = require('../../../js/edition-state');
const fixtures = require('../../../data/fixtures.json');
const editions = require('../../../data/game-day-editions.json');
const matchday = require('../../../data/matchday.json');
const config = require('../../../data/config.json');
const store = require('./match-store');
const registry = require('./football/store');
const {shapeFixture} = require('./football/read');

// Never trust an edition, clock or match state supplied by a supporter.
async function currentEdition(fixtureId) {
  if (!fixtureId || config.gameDay?.enabled === false) return null;
  if (editions.rehearsal) {
    if (fixtureId !== editions.rehearsal.id) return null;
    return resolve([editions.rehearsal],editions,[]).edition;
  }
  const fixture = fixtures.fixtures.find(fx => fx.id === fixtureId);
  if (!fixture || !fixture.isHome || !editions.editions.some(issue =>
    issue.published === true && issue.fixtureId === fixtureId && issue.date === fixture.date)) return null;

  const id = encodeURIComponent(fixtureId);
  const [score, rows] = await Promise.all([
    store.configured() && store.rest('match_state?fixture_id=eq.' + id +
      '&select=fixture_id,period,is_final,is_live,last_synced_at,sync_status,manual_override&limit=1',
      {timeout: 2000}).catch(() => null),
    registry.configured() && registry.rest('football_fixtures?internal_fixture_id=eq.' + id +
      '&select=*&order=last_synced_at.desc&limit=1', {timeout: 2000}).catch(() => null),
  ]);
  const row = rows?.[0];
  const updates = row ? [{...shapeFixture(row, {}), opponent:fixture.opponent,
    superseded:row.sync_status === 'superseded'}] : [];
  return resolve(withRegistry([fixture], updates), editions, [matchday, score?.[0]]).edition;
}

module.exports = {currentEdition};
