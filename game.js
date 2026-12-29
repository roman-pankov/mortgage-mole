const COLS = 9, ROWS = 13, CELL = 48, TOP = 56;
const WIDTH = COLS * CELL, HEIGHT = TOP + ROWS * CELL;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};
const DEPOSIT_TIME = 2.2;
const DEBT = 1000, SAVE_KEY = 'mortgage-mole';
const GEM = 10, CHEST = 50, FLASH_COST = 30, FLASH_RANGE = 3;
const DEATHS = {
  bug: ['Коллектор нашёл должника.', 'Банк передал твоё дело коллекторам.', 'Они всего лишь хотели поговорить.'],
  fall: ['Придавило. Почти как ставкой.', 'Страховку жизни надо было брать.', 'Клад нашёл тебя сам.'],
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const SCALE = Math.min(3, window.devicePixelRatio || 1);
canvas.width = WIDTH * SCALE;
canvas.height = HEIGHT * SCALE;
ctx.scale(SCALE, SCALE);
const button = document.getElementById('flash');
let state, audio, started;

function track(goal) {
  if (window.ym) window.ym(METRIKA_ID, 'reachGoal', goal, { level: state.index + 1 });
}

const key = (x, y) => x + ',' + y;
const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const objectAt = (x, y) => state.objects.find(o => o.x === x && o.y === y);
const passable = (x, y) => inside(x, y) && !state.stone.has(key(x, y)) && !objectAt(x, y);
const actor = (x, y, extra) => ({ x, y, fx: x, fy: y, t: 1, dir: 'right', ...extra });
const pos = a => [a.fx + (a.x - a.fx) * a.t, a.fy + (a.y - a.fy) * a.t];
const near = (a, b) => {
  const [ax, ay] = pos(a), [bx, by] = pos(b);
  return Math.abs(ax - bx) < 0.6 && Math.abs(ay - by) < 0.6;
};

function sound(freq, length = 0.08, type = 'square') {
  if (!audio) return;
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.06, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + length);
}

function unlockAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!audio && Audio) audio = new Audio();
  if (audio && audio.state === 'suspended') audio.resume();
}

function loadLevel(month, total, message) {
  const index = month % LEVELS.length;
  state = {
    month, index, total, shake: 0, message, score: 0, light: 100, want: null, flash: 0, time: 0,
    ready: false, won: false, paused: false, deposit: null,
    dug: new Set(), clay: new Set(), stone: new Set(), gems: new Set(), flies: new Set(),
    money: new Set(), objects: [], bugs: [],
  };
  LEVELS[index].map.forEach((row, y) => [...row].forEach((c, x) => {
    const k = key(x, y);
    if ('.PErd'.includes(c)) state.dug.add(k);
    if (c === '%') state.clay.add(k);
    if (c === 'X') state.stone.add(k);
    if (c === '*') state.gems.add(k);
    if (c === 'f') state.flies.add(k);
    if (c === 'C' || c === 'O') state.objects.push(actor(x, y, { chest: c === 'C', wobble: 0, fallen: 0 }));
    if (c === 'r' || c === 'd') state.bugs.push(actor(x, y, { digger: c === 'd', stun: 0 }));
    if (c === 'P') state.mole = actor(x, y);
    if (c === 'E') state.exit = [x, y];
  }));
}

const exitOpen = () => state.score >= LEVELS[state.index].quota;

function step(a, dir, speed) {
  const [dx, dy] = DIRS[dir];
  Object.assign(a, { fx: a.x, fy: a.y, x: a.x + dx, y: a.y + dy, t: 0, dir, speed });
}

function advance(a, dt) {
  a.t = Math.min(1, a.t + dt * a.speed);
}

function die(reason) {
  const phrases = DEATHS[reason];
  track('death');
  sound(110, 0.4, 'sawtooth');
  loadLevel(state.month, state.total, phrases[Math.floor(Math.random() * phrases.length)]);
}

function collect() {
  const m = state.mole, k = key(m.x, m.y);
  state.dug.add(k);
  if (state.gems.delete(k)) {
    state.score += GEM;
    popup(m.x, m.y, `+${GEM}`, '#8dffc4');
    sound(880);
  }
  if (state.money.delete(k)) {
    state.score += CHEST;
    popup(m.x, m.y, `+${CHEST} ₽`, '#ffd23f');
    sound(1320, 0.2);
  }
  if (state.flies.delete(k)) {
    state.light = Math.min(100, state.light + 40);
    popup(m.x, m.y, 'Свет!', '#e9ff6b');
    sound(520, 0.2, 'sine');
  }
}

function moveMole(dt) {
  const m = state.mole;
  if (m.t < 1) {
    const [dx, dy] = DIRS[m.dir];
    const want = state.want && DIRS[state.want];
    if (want && want[0] === -dx && want[1] === -dy) {
      Object.assign(m, { fx: m.x, fy: m.y, x: m.fx, y: m.fy, t: 1 - m.t, dir: state.want });
    }
    advance(m, dt);
  } else if (state.want) {
    const [dx, dy] = DIRS[state.want];
    const x = m.x + dx, y = m.y + dy;
    m.dir = state.want;
    const chest = objectAt(x, y);
    if (chest && chest.chest && !chest.fallen) {
      state.objects.splice(state.objects.indexOf(chest), 1);
      state.score += CHEST;
      popup(x, y, `+${CHEST} ₽`, '#ffd23f');
      sound(1320, 0.2);
    }
    if (!passable(x, y)) return;
    const k = key(x, y);
    step(m, state.want, state.dug.has(k) ? 4.5 : state.clay.has(k) ? 1.8 : 3.8);
  }
  if (m.t > 0.5) collect();
}

function land(o) {
  if (o.fallen) {
    sound(90, 0.15);
    state.shake = 0.25;
    if (o.chest) {
      state.objects.splice(state.objects.indexOf(o), 1);
      state.money.add(key(o.x, o.y));
    }
  }
  o.fallen = 0;
  o.wobble = 0;
}

function moveObjects(dt) {
  for (const o of [...state.objects]) {
    if (o.t < 1) advance(o, dt);
    if (o.fallen) {
      state.bugs = state.bugs.filter(b => !near(o, b));
      if (near(o, state.mole)) return die('fall');
    }
    if (o.t < 1) continue;

    const y = o.y + 1;
    const free = passable(o.x, y) && state.dug.has(key(o.x, y));
    if (free && (o.fallen || (o.wobble += dt) > 0.7)) {
      o.fallen++;
      step(o, 'down', 6);
    } else if (!free) {
      land(o);
    }
  }
}

// первый шаг кратчайшего пути; копатель ходит и сквозь землю
function chase(bug) {
  const target = key(state.mole.x, state.mole.y);
  const queue = [[bug.x, bug.y, null]];
  const seen = new Set([key(bug.x, bug.y)]);
  const open = [];
  for (const [x, y, first] of queue) {
    if (key(x, y) === target) return first;
    for (const [name, [dx, dy]] of Object.entries(DIRS)) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (seen.has(k) || !passable(nx, ny) || !(bug.digger || state.dug.has(k))) continue;
      seen.add(k);
      queue.push([nx, ny, first || name]);
      if (!first) open.push(name);
    }
  }
  return open[Math.floor(Math.random() * open.length)];
}

function moveBugs(dt) {
  for (const b of state.bugs) {
    if (b.stun > 0) {
      b.stun -= dt;
      continue;
    }
    if (b.t < 1) {
      advance(b, dt);
      if (b.digger && b.t > 0.5) state.dug.add(key(b.x, b.y));
    } else if (!b.digger || state.time > 6) {
      const dir = chase(b);
      if (dir) {
        const [dx, dy] = DIRS[dir];
        const soil = !state.dug.has(key(b.x + dx, b.y + dy));
        step(b, dir, b.digger ? (soil ? 0.8 : 1.5) : 2 + Math.min(state.month, 8) * 0.2);
      }
    }
    if (near(b, state.mole)) return die('bug');
  }
}

function flash() {
  if (!state.ready || state.won || state.paused || state.deposit !== null || state.light < FLASH_COST) return;
  state.light -= FLASH_COST;
  state.flash = 0.3;
  const [mx, my] = pos(state.mole);
  for (const b of state.bugs) {
    const [x, y] = pos(b);
    if (Math.hypot(x - mx, y - my) <= FLASH_RANGE) b.stun = 3;
  }
  sound(1760, 0.3, 'triangle');
}

function update(dt) {
  if (!state.ready || state.won || state.paused) return;
  const level = state;
  state.time += dt;
  state.flash = Math.max(0, state.flash - dt);
  state.shake = Math.max(0, state.shake - dt);
  if (state.deposit !== null) return deposit(dt);
  state.light = Math.max(0, state.light - dt * 1.6);
  moveMole(dt);
  moveObjects(dt);
  if (state !== level) return;
  moveBugs(dt);
  if (state !== level) return;

  const m = state.mole;
  if (exitOpen() && m.t === 1 && m.x === state.exit[0] && m.y === state.exit[1]) {
    state.deposit = 0;
    state.want = null;
  }
}

function deposit(dt) {
  const before = Math.floor(state.deposit / 0.25);
  state.deposit += dt;
  if (state.deposit < 1.6 && Math.floor(state.deposit / 0.25) > before) sound(700 + before * 80);
  if (state.deposit < DEPOSIT_TIME) return;

  const total = state.total + state.score;
  track('level_done');
  sound(660, 0.5, 'triangle');
  if (total < DEBT) {
    loadLevel(state.month + 1, total, `Платёж ${state.score} ₽ внесён. Долг ${DEBT - total} ₽`);
    save(state.month, total);
  } else {
    state.total = total;
    state.won = true;
    save(0, 0);
    track('game_done');
  }
}

// в приватном режиме хранилище может быть недоступно: тогда играем без сохранения
function save(month, total) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ month, total }));
  } catch (e) {}
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && saved.month >= 0 && saved.total >= 0) return saved;
  } catch (e) {}
  return { month: 0, total: 0 };
}

function draw() {
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  if (state.shake) ctx.translate(Math.sin(state.time * 90) * state.shake * 14, 0);
  drawScene();
  drawDarkness();
  drawEffects();
  ctx.restore();
  drawHud();

  if (state.won) overlay('Ипотека закрыта!', `Выплачено за ${state.month + 1} мес.`, 'Коснись, чтобы взять новую');
  else if (state.paused) overlay('Пауза');
  else if (!state.ready) {
    overlay(state.message || 'Крот взял нору в ипотеку', 'Веди пальцем и держи, чтобы идти',
      `Собери ${LEVELS[state.index].quota} ₽ и неси в банкомат`);
  }
  button.disabled = state.light < FLASH_COST;
}

function go(dir) {
  unlockAudio();
  if (state.won) return loadLevel(0, 0);
  state.paused = false;
  if (dir) state.ready = true;
  if (dir && !started) {
    started = true;
    track('game_start');
  }
  state.want = dir;
}

function stop() {
  state.want = null;
}

const held = [];
let touch = null;
addEventListener('pointerdown', e => {
  if (e.target !== button && !e.target.closest?.('a')) touch = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
});
addEventListener('pointermove', e => {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
  go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  Object.assign(touch, { x: e.clientX, y: e.clientY, swiped: true });
});
addEventListener('pointerup', e => {
  if (!touch || e.pointerId !== touch.id) return;
  if (touch.swiped) stop();
  else go(null);
  touch = null;
});
addEventListener('pointercancel', e => {
  if (!touch || e.pointerId !== touch.id) return;
  stop();
  touch = null;
});
button.addEventListener('pointerdown', () => {
  unlockAudio();
  flash();
});
addEventListener('keydown', e => {
  const dir = KEYS[e.code];
  if (dir || e.code === 'Space') e.preventDefault();
  if (dir && !e.repeat) {
    held.push(dir);
    go(dir);
  }
  if (e.code === 'Space' && !e.repeat) flash();
  if (e.code === 'Enter' && state.won) go(null);
  if (e.code === 'KeyP') state.paused = !state.paused;
});
addEventListener('keyup', e => {
  const i = held.lastIndexOf(KEYS[e.code]);
  if (i < 0) return;
  held.splice(i, 1);
  state.want = held[held.length - 1] || null;
});
addEventListener('blur', () => {
  held.length = 0;
  touch = null;
  stop();
  if (state.ready) state.paused = true;
});

function initTelegram() {
  const app = window.Telegram && window.Telegram.WebApp;
  if (!app) return;
  app.ready();
  app.expand();
  if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes();
}

let last = 0;
function frame(now) {
  update(Math.min(0.05, (now - last) / 1000));
  last = now;
  draw();
  requestAnimationFrame(frame);
}

document.getElementById('reset').addEventListener('click', e => {
  e.preventDefault();
  save(0, 0);
  loadLevel(0, 0);
});

const saved = restore();
loadLevel(saved.month, saved.total, saved.month ? `С возвращением! Долг ${DEBT - saved.total} ₽` : '');
requestAnimationFrame(frame);
