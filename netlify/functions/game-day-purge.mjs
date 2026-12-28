'use strict';
// Scheduled by Netlify. No caller-controlled parameters or arbitrary tables.
import S from './lib/football/store.js';
export const config = { schedule: '15 3 * * *' };
export default async function purge() {
  const cutoff = encodeURIComponent(new Date(Date.now() - 90 * 86400000).toISOString());
  try {
    if (!S.configured()) throw new Error();
    await S.rest('submissions?type=eq.other&source_page=like.game-day-*&payload->>kind=eq.lane-issue-v1&created_at=lt.' + cutoff,
      {method:'DELETE', headers:{Prefer:'return=minimal'}});
    return new Response(null, {status:204});
  } catch (_) { throw new Error('Game Day retention run failed'); }
};
