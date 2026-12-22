// Strict public projection. Empty or incomplete reads must never advertise a slot.
'use strict';
const SJ = require('./lib/rebirth/sponsor-journey');
const ATT = require('./lib/rebirth/attendance');
function dates(rows,teams,holds,now){
  if (![rows,teams,holds].every(Array.isArray)) return null;
  const names=new Map(teams.map(t=>[t.id,t.canonical_name]));
  const taken=new Set(holds.map(x=>x.fixture_id+':'+x.slot));
  return rows.filter(x=>x.is_home_fixture===true && x.first_team!==false &&
    (x.internal_fixture_id || x.external_fixture_id) && names.has(x.away_team_id) &&
    SJ.slotEligible({isHome:true,firstTeam:true,status:x.fixture_status,syncStatus:x.sync_status,kickoffAt:x.scheduled_kickoff_at},now).ok
    && Number.isFinite(Date.parse(x.scheduled_kickoff_at))).map(x=>{
    const id=x.internal_fixture_id||'fwp-'+x.external_fixture_id;
    return {id,date:SJ.londonDate(x.scheduled_kickoff_at),opponent:names.get(x.away_team_id),
      matchday:!taken.has(id+':matchday'), matchball:!taken.has(id+':matchball')};
  });
}
function figures(hq,ops,cards,start,end){
  const result={};
  const season=x=>x.date>=start && x.date<=end;
  if(Array.isArray(hq)&&Array.isArray(ops)){
    const gates=ATT.verifiedFigures(hq,ops.filter(x=>x.fixture_snapshot && x.fixture_snapshot.isHome===true))
      .filter(x=>x.verified && season(x) && Number.isInteger(x.headcount)&&x.headcount>=0).slice(0,5);
    if(gates.length>=3) result.gate={from:gates.at(-1).date,to:gates[0].date,count:gates.length,average:ATT.progress(gates).average};
  }
  if(Array.isArray(cards)){
    const c=ATT.checkins(cards.filter(x=>season({date:x.match_date})));
    if(c.cardholders>=10 && c.matches.length>=2) result.repeat={from:c.matches.at(-1).date,to:c.matches[0].date,count:c.cardholders,percent:c.repeatVisitRate};
  }
  return result;
}
async function read(path){
  const k=process.env.SUPABASE_SERVICE_KEY||process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'https://rewkixywfgsyqinfbggv.supabase.co';
  if(!k) return null;
  const r=await fetch(url+'/rest/v1/'+path,{headers:{apikey:k,Authorization:'Bearer '+k,Prefer:'count=exact'},signal:AbortSignal.timeout(4500)});
  if(!r.ok)return null;
  const rows=await r.json(), total=(r.headers.get('content-range')||'').split('/')[1];
  return Array.isArray(rows)&&/^\d+$/.test(total)&&rows.length===Number(total)?rows:null;
}
exports.handler=async function(event){
  if(event.httpMethod!=='GET')return {statusCode:405,body:''};
  const season=process.env.FWP_SEASON||'2026-2027', start=season.slice(0,4)+'-07-01';
  const [fx,teams,slots,hq,ops,cards]=await Promise.all([
    'football_fixtures?select=*&is_home_fixture=eq.true&season=eq.'+encodeURIComponent(season)+'&order=scheduled_kickoff_at.asc',
    'football_teams?select=id,canonical_name','hq_fixture_slots?select=fixture_id,slot',
    'hq_attendance?select=match_date,fixture_id,headcount,verified_by&verified_by=not.is.null&match_date=gte.'+start,
    'md_records?select=fixture_id,status,attendance_official,fixture_snapshot&status=in.(completed,locked)',
    'attendance?select=match_date,lane_no&home=eq.true&match_date=gte.'+start
  ].map(p=>read(p).catch(()=>null)));
  const now=Date.now(), end=SJ.londonDate(new Date(now).toISOString());
  return {statusCode:200,headers:{'Content-Type':'application/json','Cache-Control':'public,max-age=30,s-maxage=60'},
    body:JSON.stringify({dates:dates(fx,teams,slots,now),...figures(hq,ops,cards,start,end)})};
};
exports._test={dates,figures};
