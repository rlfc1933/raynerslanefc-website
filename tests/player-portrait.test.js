const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createElement(tag) {
  return {
    tag, attrs: {}, listeners: {}, classList: new Set(),
    setAttribute(k,v) { this.attrs[k]=v; },
    hasAttribute(k) { return Object.hasOwn(this.attrs,k); },
    addEventListener(k,fn) { this.listeners[k]=fn; },
    replaceChildren(el) {
      if (this.child) this.child.parentNode = null;
      this.child = el;
      el.parentNode = this;
    }
  };
}

function load(file) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/'+file+'.js'),'utf8'),
    {window,document:{createElement}});
  return window;
}

const portrait = load('player-portrait').showPlayerPortrait;

function frame() {
  const el = createElement('div');
  el.classList.remove = el.classList.delete;
  return el;
}

for (const view of ['grid', 'popup', 'profile']) {
  test(view+' shows the same status for missing portraits and clears it for new photos', () => {
    const el = frame();
    for (const src of [undefined, '', '   ']) {
      portrait(el, src, view);
      assert.ok(el.classList.has('portrait-pending'));
      assert.equal(el.child.textContent,'Image coming soon');
    }
    portrait(el, '/img/players/test.webp', view, 'Example');
    assert.equal(el.child.tag,'img');
    assert.equal(el.child.alt,view==='profile' ? 'Example' : '');
    assert.ok(!el.classList.has('portrait-pending'));
    el.child.listeners.error();
    assert.equal(el.child.textContent,'Image coming soon');
  });
}

test('CDN fallback can recover and a late error cannot replace a newer portrait', () => {
  const el=frame();
  portrait(el,'/img/players/original.webp','grid');
  const first=el.child;
  first.attrs={'data-orig':first.src,srcset:'/.netlify/images?...'};
  first.listeners.error();
  assert.equal(el.child,first);
  delete first.attrs.srcset;
  portrait(el,'/img/players/new.webp','grid');
  first.listeners.error();
  assert.equal(el.child.src,'/img/players/new.webp');
});

test('dated selection retains club photos by ID, preserves old links separately and defers to a newer HQ list', () => {
  const {merge}=load('squad-review').LaneSquadReview;
  const review=require('../data/first-team-matchday-review.json');
  const registry=require('../data/players.json');
  const entries=merge(null,review);
  const ids=new Set(entries.map(p=>p.id));
  assert.equal(ids.size,entries.length);
  assert.ok(review.archive.every(p=>!ids.has(p.id)));
  const photos=merge({players:registry.players},review);
  for (const p of photos) {
    assert.equal(p.photo,registry.players.find(q=>q.id===p.id)?.photo || '');
    assert.equal(p.number,null);
  }
  const published={updatedAt:'2099-01-01',players:[{id:'player-1',photo:'latest.webp'}]};
  assert.equal(merge(published,review),published.players);
});
