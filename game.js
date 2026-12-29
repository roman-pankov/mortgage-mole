const COLS = 9, ROWS = 13, CELL = 48, TOP = 56;
const WIDTH = COLS * CELL, HEIGHT = TOP + ROWS * CELL;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};
const GEM = 10, MONEY = 50, FLASH_COST = 30, FLASH_RANGE = 3;
const DEATHS = {
  bug: ['Жук оказался из коллекторов.', 'Банк переживёт. А ты нет.', 'Жук тоже хотел нору. Твою.'],
  fall: ['Придавило. Почти как ставкой.', 'Страховку жизни надо было брать.', 'Клад нашёл тебя сам.'],
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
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

function loadLevel(index, total, message) {
  state = {
    index, total, message, score: 0, light: 100, want: null, flash: 0, time: 0,
    ready: false, won: false, paused: false,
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
  loadLevel(state.index, state.total, phrases[Math.floor(Math.random() * phrases.length)]);
}

function collect() {
  const m = state.mole, k = key(m.x, m.y);
  state.dug.add(k);
  if (state.gems.delete(k)) {
    state.score += GEM;
    sound(880);
  }
  if (state.money.delete(k)) {
    state.score += MONEY;
    sound(1320, 0.2);
  }
  if (state.flies.delete(k)) {
    state.light = Math.min(100, state.light + 40);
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
    if (!passable(x, y)) return;
    const k = key(x, y);
    step(m, state.want, state.dug.has(k) ? 4.5 : state.clay.has(k) ? 1.8 : 3.8);
  }
  if (m.t > 0.5) collect();
}

function land(o) {
  if (o.chest && o.fallen > 1) {
    state.objects.splice(state.objects.indexOf(o), 1);
    state.money.add(key(o.x, o.y));
    sound(200, 0.25);
  } else if (o.fallen) {
    sound(90, 0.15);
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
        step(b, dir, b.digger ? (soil ? 0.8 : 1.5) : 2 + state.index * 0.2);
      }
    }
    if (near(b, state.mole)) return die('bug');
  }
}

function flash() {
  if (!state.ready || state.won || state.paused || state.light < FLASH_COST) return;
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
  state.light = Math.max(0, state.light - dt * 1.6);
  moveMole(dt);
  moveObjects(dt);
  if (state !== level) return;
  moveBugs(dt);
  if (state !== level) return;

  const m = state.mole;
  if (exitOpen() && m.t === 1 && m.x === state.exit[0] && m.y === state.exit[1]) {
    const total = state.total + state.score;
    track('level_done');
    sound(660, 0.5, 'triangle');
    if (state.index + 1 < LEVELS.length) {
      loadLevel(state.index + 1, total, 'Платёж внесён. Следующий через месяц.');
    } else {
      state.total = total;
      state.won = true;
      track('game_done');
    }
  }
}

function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

const center = (x, y) => [x * CELL + CELL / 2, TOP + y * CELL + CELL / 2];
const cell = k => center(...k.split(',').map(Number));

function text(value, x, y, size, align = 'center', color = '#fff') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px system-ui`;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

function drawField() {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const k = key(x, y);
      ctx.fillStyle = state.stone.has(k) ? '#6d6f78' : state.dug.has(k) ? '#2b1d14'
        : state.clay.has(k) ? '#a8462f' : (x + y) % 2 ? '#8a5530' : '#80502c';
      ctx.fillRect(x * CELL, TOP + y * CELL, CELL, CELL);
    }
  }
  const [ex, ey] = center(...state.exit);
  ctx.fillStyle = exitOpen() ? '#7dff7a' : '#555';
  ctx.fillRect(ex - 18, ey - 20, 36, 40);
  text(exitOpen() ? '⌂' : '×', ex, ey + 10, 30, 'center', '#222');

  for (const k of state.gems) {
    const [x, y] = cell(k);
    ctx.fillStyle = '#2fe08a';
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 12, y);
    ctx.lineTo(x, y + 14);
    ctx.lineTo(x - 12, y);
    ctx.fill();
  }
  for (const k of state.money) {
    const [x, y] = cell(k);
    for (const dx of [-11, 11, 0]) circle(x + dx, y + (dx ? 10 : -2), 11, '#ffd23f');
    text('₽', x, y + 4, 15, 'center', '#5a3d10');
  }
  for (const o of state.objects) {
    let [x, y] = center(...pos(o));
    if (o.wobble && !o.fallen) x += Math.sin(o.wobble * 40) * 3;
    if (o.chest) {
      ctx.fillStyle = '#c98a2b';
      ctx.fillRect(x - 19, y - 14, 38, 32);
      ctx.fillStyle = '#5a3d10';
      ctx.fillRect(x - 19, y - 4, 38, 5);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(x - 5, y - 7, 10, 12);
    } else {
      circle(x, y, 21, '#a7a9b2');
      circle(x - 6, y - 7, 6, '#c4c6ce');
    }
  }
  for (const b of state.bugs) {
    const [x, y] = center(...pos(b));
    circle(x, y, 17, b.digger ? '#9b59d0' : '#e0465a');
    if (b.stun > 0) {
      text('✶ ✶', x, y + 2, 16);
    } else {
      for (const dx of [-7, 7]) {
        circle(x + dx, y - 4, 5, '#fff');
        circle(x + dx, y - 3, 2, '#000');
      }
    }
  }
  const [x, y] = center(...pos(state.mole));
  const [dx, dy] = DIRS[state.mole.dir];
  circle(x, y, 18, '#5b4a57');
  circle(x + dx * 14, y + dy * 14, 7, '#ff9db0');
  circle(x - 6, y - 5, 3, '#fff');
  circle(x + 6, y - 5, 3, '#fff');
  circle(x, y - 17, 6, '#ffd23f');
}

function drawDarkness() {
  const [x, y] = center(...pos(state.mole));
  const radius = CELL * (1.4 + 3.6 * state.light / 100);
  const dark = ctx.createRadialGradient(x, y, radius * 0.5, x, y, radius);
  dark.addColorStop(0, 'rgba(0,0,0,0)');
  dark.addColorStop(1, 'rgba(0,0,0,0.96)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, TOP, WIDTH, ROWS * CELL);
  // светлячки и открытый выход видны в темноте
  for (const k of state.flies) circle(...cell(k), 6, '#e9ff6b');
  if (exitOpen()) text('⌂', ...center(state.exit[0], state.exit[1] + 0.2), 30, 'center', '#7dff7a');
  if (state.flash) {
    ctx.fillStyle = `rgba(255,255,220,${state.flash * 2})`;
    ctx.fillRect(0, TOP, WIDTH, ROWS * CELL);
  }
}

function overlay(...lines) {
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(12, 250, WIDTH - 24, 50 + lines.length * 34);
  lines.forEach((line, i) => text(line, WIDTH / 2, 292 + i * 34, i ? 18 : 22));
}

function draw() {
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawField();
  drawDarkness();

  text(`Уровень ${state.index + 1}/${LEVELS.length}`, 10, 22, 17, 'left');
  text(`${state.score} / ${LEVELS[state.index].quota} ₽`, WIDTH / 2, 22, 17, 'center', exitOpen() ? '#7dff7a' : '#fff');
  text(`Всего ${state.total}`, WIDTH - 10, 22, 17, 'right');
  ctx.fillStyle = '#333';
  ctx.fillRect(10, 34, WIDTH - 20, 12);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(10, 34, (WIDTH - 20) * state.light / 100, 12);

  if (state.won) overlay('Ипотека закрыта!', `Заработано: ${state.total} ₽`, 'Коснись, чтобы взять новую');
  else if (state.paused) overlay('Пауза');
  else if (!state.ready) {
    overlay(state.message || 'Крот взял нору в ипотеку', 'Веди пальцем и держи, чтобы идти',
      `Собери ${LEVELS[state.index].quota} ₽ и найди выход`);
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
  if (e.target !== button) touch = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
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

loadLevel(0, 0);
requestAnimationFrame(frame);
