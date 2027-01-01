// Only public players and published artwork are eligible. A membership or
// staff directory must never be used as a source of link-preview images.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'../..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const data = name => JSON.parse(read('data/' + name + '.json'));
const window = {};
for (const name of ['squad-review','player-highlights']) {
  vm.runInNewContext(read('js/' + name + '.js'),{window});
}
function summary(text) {
  const plain = text.trim().replace(/\s+/g,' ');
  if (plain.length <= 165) return plain;
  const first = plain.match(/^.{35,155}?[.?!](?= )/);
  return first ? first[0] : plain.slice(0,157).replace(/\s+\S*$/,'') + '…';
}
const review = data('first-team-matchday-review');
const {matchdayPlayers,withPortrait} = window.LaneSquadReview;
const squad = matchdayPlayers({players:data('players').players},review).map(withPortrait).map(p=>{
  const {id,name,artwork,position,number,former} = p;
  if (!artwork) throw Error('Missing card artwork for ' + name);
  const shirt = artwork.kind === 'shirt';
  const desc = window.LaneProfiles[id]?.bio || name + ' · Rayners Lane FC first team. Read the player profile and match record.';
  const label = former ? 'Former player · 2026/27' : number ? 'No. '+number+' · '+position : 'First team';
  const alt = number ? position+' · No. '+number : shirt ? 'Personalised shirt with an illustrative number' : 'Studio portrait';
  const prefix = former ? 'Former Rayners Lane player. ' : number ? 'Rayners Lane '+position.toLowerCase()+' · No. '+number+'. ' : '';
  return {
    id,name,description:summary(prefix+desc),alt:name+' · Rayners Lane FC · '+alt,
    category:'first-team',label,position,number,shirt,photo:artwork.src,credit:shirt && !number?'Illustrative shirt number':''
  };
});
const pathway = data('pathway').players.map(p=>({
  id:p.id,name:p.name,description:summary(p.story),
  alt:p.name + ' · The Lane Pathway · ' + (p.matchPhoto ? 'Photo by '+p.matchPhoto.credit : p.shirt ? 'Personalised shirt with an illustrative number' : 'Portrait'),
  category:'pathway',photo:p.portrait,credit:p.matchPhoto?'Photo · '+p.matchPhoto.credit:'',action:!!p.matchPhoto
}));
function manifest() {
  const fields = ({id,name,description,alt}) => ({id,name,description,alt});
  return JSON.stringify({squad:squad.map(fields),pathway:pathway.map(fields)},null,2)+'\n';
}
module.exports = {squad, pathway, manifest};
if (require.main===module) fs.writeFileSync(path.join(root,'data/share-profiles.json'),manifest());
