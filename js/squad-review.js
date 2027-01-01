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
      artwork:{kind:'portrait',src:'/img/players/studio-2627/'+slug+'.webp',reference:{credit:ref[0],url:ref[1]}},
      portraitReference:{label:ref[0],url:ref[1]}
    });
  }
  function merge(roster, review) {
    var original = Array.isArray(roster) ? roster : ((roster && roster.players) || []);
    var update = review && review.clubUpdate;
    var asOf = update ? update.asOf : review && review.asOf;
    // A newer HQ list controls selection. Keep club corrections separate
    // so a stale directory entry cannot put a former player back on the site.
    if (roster && roster.updatedAt && asOf && String(roster.updatedAt).slice(0,10) > asOf) {
      if (update?.former && original.some(function(p){return update.former[p.id];})) {
        original = original.filter(function(p){return !update.former[p.id];});
      }
      if (update?.numbers && original.some(function(p){return update.numbers[p.id] && !(p.number || p.no);})) {
        original = original.map(function(p){
          var number = update.numbers[p.id];
          return !number || p.number || p.no ? p : Object.assign({},p,{number:number,no:number});
        });
      }
      // A roster edit may leave a known player's photo blank. Keep their
      // existing portrait in that case, without reviving a departed player.
      var portraits = new Map((review.players || []).map(function(p){
        return withPortrait(Object.assign({},p,{matchdayPeriod:p.period}));
      }).filter(function(p) {
        return p.artwork && p.artwork.kind === 'portrait';
      }).map(function(p) {return [p.id, p.artwork];}));
      if (!original.some(function(p){return !p.photo && portraits.has(p.id);})) return original;
      return original.map(function(p){
        return p.photo || !portraits.has(p.id) ? p : Object.assign({},p,{artwork:portraits.get(p.id)});
      });
    }
    return matchdayPlayers(roster, review).filter(function(p){return !p.former;});
  }
  // Old links and match reports include the full selection from December.
  // Only club instructions can assign a number, never the shirt artwork.
  function matchdayPlayers(roster, review) {
    if (!review || !Array.isArray(review.players) || !review.players.length) return [];
    var original = Array.isArray(roster) ? roster : ((roster && roster.players) || []);
    var update = review.clubUpdate || {};
    var byId = Object.create(null);
    original.forEach(function(p){byId[p.id]=p;});
    return review.players.map(function(e){
      var p = byId[e.id] || {};
      var number = update.numbers?.[e.id] || null;
      var former = update.former?.[e.id] || null;
      var lastNamed = e.lastNamed && new Date(e.lastNamed + 'T00:00:00Z');
      var date = lastNamed && !isNaN(lastNamed.getTime())
        ? lastNamed.toLocaleDateString('en-GB', {day:'numeric',month:'short',timeZone:'UTC'}) : '';
      return Object.assign({}, p, {artwork:e.artwork,lastNamed:date,id:e.id,name:e.name,position:p.position || p.pos || e.position || '',pos:p.position || p.pos || e.position || '',photo:p.photo || '',number:number,no:number,former:former,matchdayPeriod:e.period});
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
  root.LaneSquadReview={merge:merge,matchdayPlayers:matchdayPlayers,read:read,withPortrait:withPortrait};
})(typeof window==='undefined'?globalThis:window);
