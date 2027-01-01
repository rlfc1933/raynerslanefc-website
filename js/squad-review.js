/* Public matchday snapshot only. Never writes the Supabase roster. */
(function(root){
  // Presentation only. Keep originals in the club directory, and never
  // substitute artwork on the strength of a similar name or shirt number.
  var approved = {
    'player-jaycob-campbell':'jaycob-campbell',
    'player-alfie-campbell':'alfie-campbell',
    'player-ati-diamond':'ati-diamond',
    'player-jenyo-balogun':'jenyo-balogun',
    'player-keiran-barnard-white':'keiran-barnard-white',
    'player-mateo-dos-reis':'mateo-dos-reis',
    'player-temi-animashaun':'temi-animashaun',
    'player-daryl-bryan-samuels':'daryl-bryan-samuels',
    'player-dillon-gordan':'dillon-gordon',
    'player-verrell-george':'verrell-george'
  };
  var references = {
    'daryl-bryan-samuels':['Aylesbury United Archive','https://www.aylesburyunitedarchive.com/player/daryl-bryan-samuels/25881'],
    'dillon-gordon':['Broadfields United','https://www.broadfieldsunitedfc.co.uk/teams/217866/player/dillon-gordon-3518459'],
    'verrell-george':['Ascot United','https://sponsorship.ascotunitedfc.co.uk/']
  };
  function withPortrait(p) {
    if (!p.matchdayPeriod || !Object.hasOwn(approved,p.id)) return p;
    var slug=approved[p.id];
    var ref=references[slug] || ['Rayners Lane FC','/img/players/'+slug+'.webp'];
    return Object.assign({},p,{
      photo:'/img/players/studio-2627/'+slug+'.webp',
      portraitReference:{label:ref[0],url:ref[1]}
    });
  }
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
  root.LaneSquadReview={merge:merge,read:read,withPortrait:withPortrait};
})(typeof window==='undefined'?globalThis:window);
