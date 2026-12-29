// вся графика игры; читает state из game.js
let effects = [];

function popup(x, y, value, color) {
  effects.push({ x, y, value, color, born: state.time });
}

const noise = (x, y, n) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function oval(x, y, rx, ry, color, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function shape(color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function line(color, width, ...points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function box(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}

function radial(x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

const shadow = (x, y, rx) => oval(x, y, rx, 5, 'rgba(0,0,0,0.35)');

const center = (x, y) => [x * CELL + CELL / 2, TOP + y * CELL + CELL / 2];
const cell = k => center(...k.split(',').map(Number));

function text(value, x, y, size, align = 'center', color = '#fff') {
  ctx.font = `bold ${size}px system-ui`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function drawGround(x, y) {
  const left = x * CELL, top = TOP + y * CELL, k = key(x, y);
  const rock = state.stone.has(k), clay = state.clay.has(k);
  const layer = ['#b07840', '#a26a3a', '#935c39', '#83503c', '#734541'][Math.floor(y * 5 / ROWS)];
  ctx.fillStyle = rock ? '#565a66' : clay ? '#c05a3c' : layer;
  ctx.fillRect(left, top, CELL, CELL);
  ctx.fillStyle = 'rgba(255,225,170,0.10)';
  ctx.fillRect(left, top, CELL, 3);
  ctx.fillStyle = 'rgba(40,10,0,0.16)';
  ctx.fillRect(left, top + CELL - 4, CELL, 4);
  if (!rock && !clay && noise(x, y, 77) > 0.86) {
    line('#d9b98a', 2, [left + 8, top + 34], [left + 18, top + 28], [left + 25, top + 33], [left + 38, top + 24]);
    line('#d9b98a', 1.5, [left + 18, top + 28], [left + 20, top + 19]);
  } else if (!rock && !clay && noise(x, y, 78) > 0.9) {
    line('#e8dcc4', 4, [left + 14, top + 32], [left + 32, top + 18]);
    for (const [bx, by] of [[12, 30], [15, 35], [31, 15], [35, 20]]) circle(left + bx, top + by, 3, '#e8dcc4');
  }
  if (rock) {
    box(left + 3, top + 4, 26, 19, 8, '#777c8a');
    box(left + 22, top + 24, 23, 20, 8, '#6d7280');
    box(left + 4, top + 28, 15, 14, 6, '#80859380');
    line('#9ca1ae', 2, [left + 9, top + 9], [left + 19, top + 8]);
  } else if (clay) {
    for (const dy of [10, 24, 38]) {
      line('#8f3c29', 3, [left, top + dy], [left + 16, top + dy - 4], [left + 32, top + dy + 3], [left + CELL, top + dy]);
    }
  } else {
    for (let n = 0; n < 9; n++) {
      circle(left + 4 + noise(x, y, n) * 40, top + 4 + noise(y, x, n + 9) * 40,
        1.5 + noise(x, y, n + 20) * 2.5, n % 3 ? '#7a4b2b' : '#ab7748');
    }
  }
}

function drawTunnel(x, y) {
  const left = x * CELL, top = TOP + y * CELL;
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(left, top, CELL, CELL);
  for (let n = 0; n < 4; n++) {
    circle(left + 6 + noise(x, y, n + 40) * 36, top + 6 + noise(y, x, n + 50) * 36, 2, '#4d3120');
  }
  if (inside(x, y - 1) && !state.dug.has(key(x, y - 1))) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(left, top, CELL, 9);
  }
  // неровный край там, где туннель упирается в породу
  for (const [dx, dy] of Object.values(DIRS)) {
    if (!inside(x + dx, y + dy) || state.dug.has(key(x + dx, y + dy))) continue;
    for (let i = 0; i <= 4; i++) {
      const along = i * 12, edge = dx + dy > 0 ? CELL : 0;
      circle(left + (dx ? edge : along), top + (dy ? edge : along), 3 + noise(x + dx, y + dy, i) * 3, '#6b4228');
    }
  }
}

function drawExit() {
  const [x, y] = center(...state.exit);
  const open = exitOpen();
  box(x - 20, y - 23, 40, 46, 5, open ? '#2f9e58' : '#59606b');
  box(x - 17, y - 20, 34, 8, 2, '#f4f6fb');
  text('БАНКОМАТ', x, y - 13.5, 6.5, 'center', '#1d2b47');
  box(x - 14, y - 9, 28, 16, 2, open ? '#bff6ff' : '#2a2f38');
  if (state.deposit !== null) {
    const sum = Math.round(state.score * Math.min(1, state.deposit / 1.6));
    text(state.deposit < 1.6 ? `${sum}₽` : '✔', x, y + 3, 11, 'center', '#14532d');
  } else {
    text(open ? '₽' : '×', x, y + 4, 13, 'center', open ? '#14532d' : '#8a919c');
  }
  box(x - 12, y + 11, 24, 4, 2, '#111');
  for (const dx of [-8, -1, 6]) box(x + dx, y + 17, 4, 3, 1, '#dfe3ea');
}

// крот стоит сбоку от банкомата и отправляет купюры в щель
function drawDeposit() {
  if (state.deposit === null) return;
  const [x, y] = center(...state.exit);
  for (let i = 0; i < 6; i++) {
    const p = (state.deposit - i * 0.22) / 0.5;
    if (p <= 0 || p >= 1) continue;
    const bx = x - 30 + 30 * p, by = y + 8 + 5 * p - Math.sin(p * Math.PI) * 34;
    box(bx - 9, by - 5, 18, 10 * (p > 0.85 ? (1 - p) / 0.15 : 1), 2, '#8ee08a');
    text('₽', bx, by + 3, 8, 'center', '#14532d');
  }
}

function drawGem(x, y, phase) {
  const tint = ['#7fdcff', '#a8ecff', '#62c8f5'][phase % 3];
  circle(x, y, 24, radial(x, y, 24, 'rgba(140,225,255,0.45)', 'rgba(140,225,255,0)'));
  shape(tint, [x - 13, y - 5], [x - 7, y - 13], [x + 7, y - 13], [x + 13, y - 5], [x, y + 14]);
  shape('#ffffff55', [x - 7, y - 13], [x + 7, y - 13], [x + 4, y - 5], [x - 4, y - 5]);
  shape('#00000033', [x + 13, y - 5], [x, y + 14], [x + 4, y - 5]);
  const spark = Math.sin(state.time * 3 + phase);
  if (spark > 0.8) {
    const r = (spark - 0.8) * 35;
    line('#fff', 1.5, [x - 7 - r, y - 9], [x - 7 + r, y - 9]);
    line('#fff', 1.5, [x - 7, y - 9 - r], [x - 7, y - 9 + r]);
  }
}

function drawCoins(x, y) {
  circle(x, y, 30, radial(x, y, 30, 'rgba(255,200,60,0.45)', 'rgba(255,200,60,0)'));
  for (const [dx, dy] of [[-12, 11], [12, 11], [-3, 2], [6, -8]]) {
    circle(x + dx, y + dy, 10, '#c98a12');
    circle(x + dx, y + dy - 1.5, 9, '#ffd23f');
    text('₽', x + dx, y + dy + 3, 12, 'center', '#8a5a00');
  }
}

function drawChest(x, y) {
  circle(x, y, 30, radial(x, y, 30, 'rgba(255,200,60,0.35)', 'rgba(255,200,60,0)'));
  shadow(x, y + 20, 21);
  box(x - 20, y - 18, 40, 22, 11, '#a5651f');
  box(x - 20, y - 4, 40, 23, 3, '#c47f2c');
  for (const dx of [-14, 10]) box(x + dx, y - 17, 4, 36, 2, '#6d4a1d');
  line('#5a3510', 2, [x - 20, y - 3], [x + 20, y - 3]);
  box(x - 6, y - 8, 12, 14, 3, '#ffd23f');
  circle(x, y - 2, 2, '#5a3510');
}

function drawBoulder(x, y) {
  shadow(x, y + 20, 20);
  shape('#8b8f9b', [x - 21, y + 5], [x - 16, y - 13], [x - 2, y - 21], [x + 15, y - 15],
    [x + 21, y + 3], [x + 13, y + 19], [x - 10, y + 20]);
  shape('#b4b8c2', [x - 16, y - 13], [x - 2, y - 21], [x + 6, y - 9], [x - 9, y - 3]);
  line('#5f636e', 2, [x + 2, y - 3], [x + 8, y + 4], [x + 5, y + 11]);
}

function drawBug(b) {
  const [x, y] = center(...pos(b));
  const body = b.digger ? '#8e4fc2' : '#d93a50';
  const walk = b.stun > 0 ? 0 : Math.sin(state.time * 18) * 3;
  for (const side of [-1, 1]) {
    [-8, 1, 10].forEach((dy, i) => {
      line('#1d1016', 3, [x + side * 10, y + dy], [x + side * 20, y + dy + (i % 2 ? -walk : walk)]);
    });
    line('#1d1016', 2, [x + side * 5, y - 13], [x + side * 10, y - 21 + walk / 2]);
    circle(x + side * 10, y - 21 + walk / 2, 2.5, body);
  }
  shadow(x, y + 20, 15);
  oval(x, y + 2, 14, 16, radial(x - 5, y - 6, 24, b.digger ? '#c58cf0' : '#ff7a86', body));
  line('#00000055', 2, [x, y - 3], [x, y + 17]);
  oval(x - 7, y + 5, 3, 4, '#00000044');
  oval(x + 7, y + 9, 3, 3, '#00000044');
  shape('#f4f6fb', [x - 9, y], [x + 9, y], [x, y + 9]);
  shape('#1d1016', [x - 2, y + 1], [x + 2, y + 1], [x + 3, y + 11], [x, y + 15], [x - 3, y + 11]);
  line('#3b2414', 2, [x + 12, y + 8], [x + 12, y + 5], [x + 19, y + 5], [x + 19, y + 8]);
  box(x + 8, y + 8, 15, 12, 2, '#6d4320');
  box(x + 14, y + 11, 3, 3, 1, '#ffd23f');
  if (b.digger) {
    box(x - 23, y + 5, 13, 16, 1, '#f4f6fb');
    text('₽', x - 16.5, y + 17, 11, 'center', '#c0263c');
  }
  for (const dx of [-6, 6]) {
    circle(x + dx, y - 7, 5.5, '#fff');
    if (b.stun > 0) {
      line('#222', 2, [x + dx - 3, y - 10], [x + dx + 3, y - 4]);
      line('#222', 2, [x + dx + 3, y - 10], [x + dx - 3, y - 4]);
    } else {
      circle(x + dx * 0.8, y - 6, 2.5, '#111');
      line('#1d1016', 2.5, [x + dx * 1.7, y - 15], [x + dx * 0.4, y - 12]);
    }
  }
  if (b.stun > 0) {
    for (let i = 0; i < 3; i++) {
      const a = state.time * 6 + i * 2.1;
      text('★', x + Math.cos(a) * 16, y - 18 + Math.sin(a) * 5, 12, 'center', '#ffe45c');
    }
  }
}

function drawMole() {
  const m = state.mole;
  let [x, y] = center(...pos(m));
  if (state.deposit !== null) {
    x -= 46 * Math.min(1, state.deposit * 6);
    m.face = 'right';
  }
  const moving = m.t < 1;
  const walk = moving ? Math.sin(state.time * 20) * 4 : 0;
  const bob = moving ? Math.abs(walk) / 3 : Math.sin(state.time * 3) * 0.8;
  if (state.deposit === null && (m.dir === 'left' || m.dir === 'right')) m.face = m.dir;
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(m.face === 'left' ? -1 : 1, 1);
  shadow(0, 20 + bob, 17);
  oval(-9, 17 + walk / 2, 7, 4, '#e58c9c');
  oval(8, 17 - walk / 2, 7, 4, '#e58c9c');
  oval(-1, 1, 17, 18, radial(-7, -7, 30, '#9b8297', '#54414f'));
  // пиджак, рубашка, галстук
  shape('#2f4368', [-17, 3], [-6, 1], [13, 7], [13, 15], [2, 19], [-12, 16]);
  shape('#f4f6fb', [-2, 4], [11, 7], [4, 18]);
  shape('#d93a50', [3, 7], [7, 8], [7, 16], [4, 19], [2, 15]);
  line('#1d2b47', 1.5, [-2, 4], [4, 18], [11, 7]);
  oval(15, 3, 8, 6, '#f3a9b7');
  circle(21, 2, 4, '#e0607a');
  for (const dx of [2, 11]) {
    circle(dx, -5, 3.5, '#fff');
    circle(dx + 1, -5, 2, '#111');
  }
  line('#fff', 1, [15, 7], [23, 9]);
  box(9, 9, 3, 5, 1, '#fff');
  line('#2f4368', 7, [-7, 7], [6 + walk / 2, 12]);
  oval(10 + walk / 2, 13, 5, 4, '#f3a9b7', 0.5);
  // каска с фонарём
  ctx.fillStyle = '#ffb81f';
  ctx.beginPath();
  ctx.arc(0, -10, 14, Math.PI, 0);
  ctx.fill();
  box(-17, -12, 35, 5, 2, '#e09400');
  circle(10, -17, 6, '#555');
  circle(11, -17, 4, state.light > 0 ? '#fffbd0' : '#777');
  ctx.restore();
}

function drawScene() {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (state.dug.has(key(x, y))) drawTunnel(x, y);
      else drawGround(x, y);
    }
  }
  drawExit();
  for (const k of state.gems) {
    const [x, y] = cell(k);
    drawGem(x, y, Math.floor(noise(x, y, 1) * 30));
  }
  for (const k of state.money) drawCoins(...cell(k));
  for (const o of state.objects) {
    let [x, y] = center(...pos(o));
    if (o.wobble && !o.fallen) x += Math.sin(o.wobble * 40) * 3;
    (o.chest ? drawChest : drawBoulder)(x, y);
  }
  state.bugs.forEach(drawBug);
  drawMole();
}

// тёплый луч фонаря по направлению взгляда и пылинки в нём
function drawLamp(x, y, radius) {
  if (state.light <= 0) return;
  const [dx, dy] = DIRS[state.mole.dir];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, TOP, WIDTH, ROWS * CELL);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  circle(x, y, radius * 0.6, radial(x, y, radius * 0.6, 'rgba(255,180,80,0.16)', 'rgba(255,180,80,0)'));
  const far = radius * 0.95;
  shape(radial(x, y, far, 'rgba(255,230,150,0.28)', 'rgba(255,230,150,0)'), [x, y],
    [x + dx * far - dy * far * 0.4, y + dy * far + dx * far * 0.4],
    [x + dx * far + dy * far * 0.4, y + dy * far - dx * far * 0.4]);
  for (let i = 0; i < 14; i++) {
    const a = noise(i, 1, 3) * 6.28 + state.time * 0.3;
    const r = noise(i, 2, 5) * radius * 0.6;
    circle(x + Math.cos(a) * r, y + Math.sin(a) * r + Math.sin(state.time + i) * 4, 1.3, 'rgba(255,235,180,0.45)');
  }
  ctx.restore();
}

function drawDarkness() {
  const [x, y] = center(...pos(state.mole));
  const radius = CELL * (2.2 + 4 * state.light / 100);
  const dark = ctx.createRadialGradient(x, y, radius * 0.45, x, y, radius);
  dark.addColorStop(0, 'rgba(12,6,20,0)');
  dark.addColorStop(1, 'rgba(18,8,34,0.74)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, TOP, WIDTH, ROWS * CELL);
  drawLamp(x, y, radius);
  // светлячки и открытый выход видны в темноте
  for (const k of state.flies) {
    const [fx, fy] = cell(k);
    const hover = Math.sin(state.time * 3 + fx) * 5;
    circle(fx, fy + hover, 11, '#e9ff6b33');
    oval(fx - 5, fy + hover - 4, 5, 3, '#ffffff88', 0.6);
    oval(fx + 5, fy + hover - 4, 5, 3, '#ffffff88', -0.6);
    circle(fx, fy + hover, 4.5, '#e9ff6b');
  }
  if (exitOpen()) {
    const [ex, ey] = center(...state.exit);
    drawExit();
    if (state.deposit === null) {
      text('▼', ex, ey - 28 + Math.sin(state.time * 6) * 4, 18, 'center', '#7dff7a');
    } else {
      drawMole();
      drawDeposit();
    }
  }
  if (state.flash) {
    ctx.fillStyle = `rgba(255,255,220,${state.flash * 2})`;
    ctx.fillRect(0, TOP, WIDTH, ROWS * CELL);
  }
}

function drawEffects() {
  effects = effects.filter(e => state.time >= e.born && state.time - e.born < 0.8);
  for (const e of effects) {
    const age = state.time - e.born;
    const [x, y] = center(e.x, e.y);
    ctx.globalAlpha = 1 - age / 0.8;
    text(e.value, x, y - 10 - age * 40, 18, 'center', e.color);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      circle(x + Math.cos(a) * age * 55, y + Math.sin(a) * age * 55, 3 * (1 - age), e.color);
    }
    ctx.globalAlpha = 1;
  }
}

function drawHud() {
  text(`Месяц ${state.month + 1}`, 10, 22, 17, 'left');
  text(`${state.score} / ${LEVELS[state.index].quota} ₽`, WIDTH / 2, 22, 17, 'center', exitOpen() ? '#7dff7a' : '#ffd23f');
  text(`Долг ${Math.max(0, DEBT - state.total)} ₽`, WIDTH - 10, 22, 17, 'right');
  box(10, 33, WIDTH - 20, 13, 6, '#333');
  if (state.light > 1) box(10, 33, (WIDTH - 20) * state.light / 100, 13, 6, state.light < FLASH_COST ? '#ff8a3d' : '#ffd23f');
}

function overlay(...lines) {
  box(14, 240, WIDTH - 28, 56 + lines.length * 34, 18, 'rgba(20,10,28,0.92)');
  lines.forEach((value, i) => text(value, WIDTH / 2, 284 + i * 34, i ? 17 : 22, 'center', i ? '#fff' : '#ffd23f'));
}
