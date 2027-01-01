// Local design build only. Run node tools/share/render.js with Playwright
// available. The static site and Netlify builds use the committed JPEGs.
// Pass page or player IDs to rebuild only selected images.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const pages = require('./pages');
const {squad,pathway} = require('./profiles');
const root = path.resolve(__dirname,'../..');
const word = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const picture = (src,cls='') => '<img class="'+cls+'" src="'+src.replace(/^\//,'')+'" alt="">';
const crest = picture('img/badge-512.png','badge');
const pitch = 'img/ground/tithe-farm-aerial-wide-1600.webp';
const gate = 'img/ground/tithe-farm-aerial-clubhouse-1600.webp';
const net = 'img/ground/tithe-farm-goalmouth-1600.webp';
const kits = 'img/terrace/rail-0.webp';
const hero = 'video/hero-poster-1440.jpg';
const programme = 'img/programmes/fwp-578455.jpg';
const fabric = 'img/campaign/lane-fabric-1536.webp';
const ink = 'img/terrace/rail-1.webp';
const photo = (src,cls='') => picture(src,'scene '+cls);
const detail = num => '<div class="square q'+num+'"></div>';
function lineup(src) {
  return '<div class="lineup">'+src.map(s=>'<div>'+picture(s)+'</div>').join('')+'</div>';
}
function ticket(row, text, cls='') {
  return '<div class="ticket '+cls+'"><div class="ticket-content">'+crest+
    '<span>Rayners Lane FC</span><b>'+row+'<br>'+text+'</b><small>Tithe Farm &nbsp; / &nbsp; Harrow</small></div><div class="stub"><i></i><span>THE LANE</span></div></div>';
}
function insert(id) {
  switch(id) {
    case 'index': return photo(hero,'tunnel');
    case 'matchday': return photo(gate);
    case 'fixtures': return photo(net,'dim')+ticket('Away','fixture','back')+ticket('Home','fixture');
    case 'match-centre': return '<div class="pitch"><i></i><i></i><b></b><b></b>'+crest+'</div>';
    case 'programme': return photo(fabric,'dim')+'<div class="book current"><small>Official matchday programme</small>The Lane'+crest+'<small>Rayners Lane FC</small></div>';
    case 'programmes': return picture(programme,'book back')+picture(programme,'book mid')+picture(programme,'book');
    case 'squad': return lineup(['jaycob-campbell','verrell-george','daryl-bryan-samuels'].map(slug=>'img/players/studio-2627/'+slug+'.webp'));
    case 'pathway': return lineup(['reece-jhuti','jake-tabor','marvin-sordell'].map(slug=>'img/pathway/'+slug+'.webp'));
    case 'gallery': return '<div class="prints">'+[kits,gate,hero,net].map(src=>'<div>'+picture(src)+'</div>').join('')+'</div>';
    case 'history': return photo(pitch,'mono')+'<div class="date">EST.</div>';
    case 'about': return photo(pitch)+crest;
    case 'contact': return photo(pitch)+'<div class="pin">'+crest+'</div>';
    case 'innovation': return '<div class="lattice"></div><div class="phone">'+picture('img/innovation/app.webp')+'</div>';
    case 'policies': return photo(kits,'macro');
    case 'media': return detail(3)+'<div class="play"></div>';
    case 'news': return '<div class="paper">The Lane<div></div>'+picture(gate)+'<i></i></div>';
    case 'membership': return photo(fabric,'dim')+'<div class="pass">'+crest+'<b>THE LANE</b><small>Supporter membership</small><div></div></div>';
    case 'season-tickets': return photo(kits,'dim')+ticket('Season','ticket');
    case 'fan-zone': return detail(1);
    case 'lane-100': return '<div class="numbers">'+Array.from({length:100},(_,i)=>'<span>'+String(i+1).padStart(3,'0')+'</span>').join('')+'</div>';
    case 'volunteer': return detail(2);
    case 'trials': return detail(0);
    case 'investment': return photo(ink);
    case 'shop': return photo(kits);
    case 'acerbis': return photo('img/terrace/keeper-0.webp');
    default: throw Error('Missing layout '+id);
  }
}
function composition(p) {
  const isPlayer = !!p.category;
  const section = p.category==='pathway'?'The Lane Pathway':'First team';
  const last = isPlayer ? p.name.match(/(?:De Lacy-Turner|Dos Reis Guerra|Ezeigwe Udanoh|[^ ]+)$/)[0] : p.last;
  const first = isPlayer ? p.name.slice(0,-last.length).trim() : p.first;
  const label = isPlayer ? section : p.label;
  const long = ['pathway','squad'].includes(p.id) ? ' people' : '';
  const credit = isPlayer ? p.credit : long ? 'AI portraits' : '';
  const box = isPlayer ? 'profile '+(p.action?'action ':'')+(p.shirt?'shirt ':'')+p.category : p.id+long;
  const graphic = isPlayer ? '<div class="portrait">'+(p.photo?picture(p.photo):'')+'</div>' : insert(p.id);
  return '<section class="art '+box+'"><div class="stage">'+graphic+'</div><div class="shade"></div>'+
    '<div class="identity">'+crest+'<span>Rayners Lane FC</span></div>'+
    '<div class="headline"><span>'+word(first)+'</span><span>'+word(last)+'</span></div>'+
    '<div class="label"><i></i>'+word(label)+'</div>'+
    (credit?'<div class="credit">'+word(credit)+'</div>':'')+'</section>';
}
async function main() {
  const selected = process.argv.slice(2);
  const entries = [...Object.values(pages),...squad,...pathway].filter(p=>!selected.length || selected.includes(p.id));
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
    await page.goto(pathToFileURL(path.join(root,'robots.txt')).href);
    await page.setContent('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="css/fonts.css"><link rel="stylesheet" href="css/player-portrait.css"><link rel="stylesheet" href="tools/share/layout.css"><body></body>');
    await page.addScriptTag({path:path.join(root,'js/player-portrait.js')});
    for (const item of entries) {
      await page.evaluate(async ({html,info})=>{
        document.body.innerHTML=html;
        if(info.shirt && !info.photo) window.showPlayerPortrait(document.querySelector('.portrait'),'','grid',info);
        await Promise.all([...document.images].map(img=>img.decode()));
        await document.fonts.load('400 120px "Bebas Neue"');
        await document.fonts.load('800 22px Manrope');
        await document.fonts.ready;
        const title=document.querySelector('.headline');
        for(const line of title.children){
          const width=line.getBoundingClientRect().width;
          if(width>title.clientWidth) line.style.fontSize=parseFloat(getComputedStyle(line).fontSize)*title.clientWidth/width+'px';
        }
        for (const el of [title,...title.children,document.querySelector('.label'),document.querySelector('.identity')]) {
          const b=el.getBoundingClientRect();
          if(b.top<0||b.bottom>630||b.left<0||b.right>1200) throw Error('Outside artwork: '+el.textContent);
        }
      },{html:composition(item),info:item});
      const file=path.join(root,'img/share',item.category||'',item.id+'.jpg');
      await page.screenshot({path:file,type:'jpeg',quality:86});
    }
    console.log('Rendered '+entries.length+' social images.');
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
