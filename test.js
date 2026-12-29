// запуск: node test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, { get: (_, name) => () => (String(name).endsWith('Gradient') ? gradient : undefined), set: () => true });
const element = { getContext: () => ctx, addEventListener() {} };
const document = { getElementById: () => element };

let stored = null;
const localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value; } };

const checks = `
LEVELS.forEach(({ map, quota }, i) => {
  const name = 'level ' + (i + 1) + ': ';
  assert(map.length === ROWS && map.every(r => r.length === COLS), name + 'size');
  loadLevel(i, 0);
  for (const o of state.objects) {
    assert(!state.dug.has(key(o.x, o.y + 1)), name + 'object falls at start ' + key(o.x, o.y));
  }
  const queue = [[state.mole.x, state.mole.y]];
  const seen = new Set([key(state.mole.x, state.mole.y)]);
  for (const [x, y] of queue) {
    for (const [dx, dy] of Object.values(DIRS)) {
      const k = key(x + dx, y + dy);
      if (!seen.has(k) && passable(x + dx, y + dy)) { seen.add(k); queue.push([x + dx, y + dy]); }
    }
  }
  assert([...state.gems].filter(k => seen.has(k)).length * GEM >= quota, name + 'quota');
  assert(seen.has(key(...state.exit)), name + 'exit');
});

loadLevel(0, 0);
state.ready = true;
state.bugs = [];
const chest = state.objects.find(o => o.chest);
state.dug.add(key(chest.x, chest.y + 1));
for (let i = 0; i < 180; i++) update(1 / 60);
assert(!state.objects.includes(chest) && state.money.size === 1, 'fallen chest turns into money');
const [cx, cy] = [...state.money][0].split(',').map(Number);
state.mole = actor(cx, cy);
update(1 / 60);
assert(!state.money.size && state.score === CHEST, 'money is collected');

loadLevel(0, 0);
Object.assign(state, { ready: true, bugs: [] });
const whole = state.objects.find(o => o.chest);
state.mole = actor(whole.x - 1, whole.y);
go('right');
update(1 / 60);
assert(!state.objects.includes(whole) && state.score >= CHEST, 'chest is collected');

loadLevel(0, 0);
Object.assign(state, { ready: true, score: LEVELS[0].quota });
state.mole = actor(...state.exit);
for (let i = 0; i < 60; i++) update(1 / 60);
assert(state.index === 0 && state.deposit > 0, 'deposit animation plays');
for (let i = 0; i < 120; i++) { update(1 / 60); draw(); }
assert(state.index === 1 && state.total === LEVELS[0].quota, 'exit leads to next level');
assert(restore().month === 1 && restore().total === LEVELS[0].quota, 'progress is saved');
loadLevel(6, DEBT - 100);
assert(state.index === 1, 'levels repeat');
Object.assign(state, { ready: true, score: 150, mole: actor(...state.exit) });
for (let i = 0; i < 200; i++) update(1 / 60);
assert(state.won && restore().month === 0, 'mortgage paid off');

loadLevel(0, 0);
state.bugs = [];
go('right');
for (let i = 0; i < 30; i++) update(1 / 60);
stop();
for (let i = 0; i < 60; i++) update(1 / 60);
const stopped = state.mole.x;
for (let i = 0; i < 60; i++) update(1 / 60);
assert(stopped > 0 && state.mole.x === stopped, 'mole stops after release');

loadLevel(0, 0);
for (let i = 0; i < 300000; i++) {
  if (i % 40 === 0) go(Object.keys(DIRS)[Math.random() * 4 | 0]);
  if (i % 200 === 0) flash();
  update(1 / 60);
  draw();
}
console.log('ok');
`;

const html = read('index.html');
assert(html.indexOf('id="reset"') < html.indexOf('src="game.js'), 'game.js loads after the elements it uses');

new Function('assert', 'localStorage', 'document', 'window', 'addEventListener', 'requestAnimationFrame',
  read('levels.js') + read('art.js') + read('game.js') + checks)(assert, localStorage, document, {}, () => {}, () => {});
