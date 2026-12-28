const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../js/hq-game-day.js'), 'utf8');

function panel(auth, list) {
  const window = {PIN: 'test', addEventListener() {}};
  const fields = {};
  function element() {
    return {
      value: '', children: [], append(...nodes) {this.children.push(...nodes);},
      replaceChildren(...nodes) {this.children = nodes;},
      add(o) {this.value ||= o.value;}, reset() {}
    };
  }
  function field(name) {return fields[name] ||= element();}
  const document = {
    getElementById: id => field(id.slice(3)), createElement: element, createDocumentFragment: element
  };
  const reply = obj => ({ok: true, json: async () => obj});
  const fetch = async (path, opts) => {
    if (path === '/data/game-day-editions.json') return reply({editions:[{date:'2026-12-28',opponent:'Greenford',fixtureId:'fwp-578455'}]});
    if (path.endsWith('/md-session')) return reply({ok:true, auth, token:'signed'});
    return list(path, opts);
  };
  vm.runInNewContext(src, {window, document, fetch, Option: class {constructor(_, value){this.value=value;}},
    setTimeout: () => {}, clearTimeout() {}});
  return {field, ...window.HQGameDay, submit: () => field('login').onsubmit({preventDefault() {}})};
}

test('shared committee session cannot load sign-ups', async () => {
  let requested = false;
  const p = panel('shared', () => {requested = true;});
  await p.open(); await p.submit();
  assert.equal(requested, false);
  assert.equal(p.field('controls').hidden, true);
});

test('personal session loads the selected edition, filters contacts and clears them on exit', async () => {
  let call;
  const p = panel('custom', (path,opts) => {
    call = {path,opts};
    return {ok:true,json:async () => ({signups:[
      {name:'Alex',email:'a@example.com',updates:true}, {name:'Lou',email:'b@example.com',updates:false}
    ]})};
  });
  await p.open(); await p.submit();
  assert.equal(call.opts.headers.Authorization, 'Bearer signed');
  assert.equal(call.opts.cache, 'no-store');
  assert.match(call.path,/staff=1&fixtureId=fwp-578455/);
  assert.match(p.field('summary').textContent,/2 unique sign-ups · 1 email request · 1 programme only/);
  const [a,b] = p.field('results').children[0].children.map(li=>li.children[0].children[0]);
  assert.equal(a.textContent,'Show email');
  a.onclick({detail:0});
  assert.equal(a.textContent,'Confirm reveal');
  a.onclick({detail:0});
  assert.equal(a.textContent,'a@example.com');
  b.onclick({detail:0});
  assert.equal(a.textContent,'Show email');
  p.field('search').value='LOU'; p.field('search').oninput();
  assert.equal(p.field('status').textContent, 'Showing 1 of 2');
  p.field('filter').value='pending'; p.field('filter').onchange();
  assert.match(p.field('status').textContent, /No sign-ups/);
  p.close();
  assert.equal(p.field('results').children.length,0);
  assert.equal(p.field('search').value,'');
});

test('a response arriving after lock never repopulates the list', async () => {
  let finish, started;
  const pending = new Promise(resolve => {started = resolve;});
  const p = panel('custom', () => new Promise(resolve => {finish=resolve; started();}));
  await p.open(); const action = p.submit();
  await pending;
  p.close();
  finish({ok:true,json:async()=>({signups:[{name:'Alex'}]})});
  await action;
  assert.equal(p.field('controls').hidden,true);
  assert.equal(p.field('results').children.length,0);
});
