/* Public matchday snapshot only. Never writes the Supabase roster. */
(function(root){
  function merge(roster, review) {
    var original = Array.isArray(roster) ? roster : ((roster && roster.players) || []);
    // A newer authorised HQ publication supersedes this dated matchday view.
    if (roster && roster.updatedAt && review && review.asOf && String(roster.updatedAt).slice(0,10) > review.asOf) return original;
    if (!review || !Array.isArray(review.players) || !review.players.length) return [];
    var byId = Object.create(null);
    original.forEach(function(p){byId[p.id]=p;});
    return review.players.map(function(e){
      var p = byId[e.id] || {};
      var lastNamed = e.lastNamed && new Date(e.lastNamed + 'T00:00:00Z');
      var date = lastNamed && !isNaN(lastNamed.getTime())
        ? lastNamed.toLocaleDateString('en-GB', {day:'numeric',month:'short',timeZone:'UTC'}) : '';
      return Object.assign({}, p, {lastNamed:date,id:e.id,name:e.name,position:p.position || p.pos || e.position || '',pos:p.position || p.pos || e.position || '',photo:p.photo || '',number:null,no:null,matchdayPeriod:e.period});
    });
  }
  function read() {
    // This reviewed selection ships with the profile scripts. A string path
    // goes through the instant-content CDN, which can prefer an older file
    // when neither copy has updatedAt. Always use this deploy's own sheet.
    // The editable players and squad feeds still use the HQ freshness rules.
    var url = new URL('data/first-team-matchday-review.json', root.location.href);
    return fetch(url, {cache:'no-store'}).then(function(r){
      return r.ok ? r.json() : null;
    }).catch(function(){return null;});
  }
  root.LaneSquadReview={merge:merge,read:read};
})(typeof window==='undefined'?globalThis:window);
