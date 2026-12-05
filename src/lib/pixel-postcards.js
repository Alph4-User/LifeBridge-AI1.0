// Pixel-art city postcards (Hong Kong, Shenzhen, Guangzhou, Zhuhai, Macao) with day and night variants.
// Framework-agnostic: drawPostcard(ctx, cityId, mode, frame) paints one frame on a W×H canvas.
// Every random choice is seeded, so a scene looks the same on every load; `frame` only drives
// small animations (water shimmer, boats, twinkling stars, drifting clouds).

export const W = 160, H = 100;
const HORIZON = 66;   // water line
const LEDGE = 90;     // promenade in the foreground

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function painter(g) {
  const R = (x, y, w, h, c) => { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); } };
  const P = (x, y, c) => R(x, y, 1, 1, c);
  // Vertical gradient as solid bands joined by a 2-row checkerboard dither: the classic pixel-art look.
  const sky = (colors, top = 0, bottom = HORIZON) => {
    const band = (bottom - top) / colors.length;
    colors.forEach((c, i) => R(0, top + i * band, W, band + 1, c));
    for (let i = 1; i < colors.length; i++) {
      const y = Math.round(top + i * band);
      for (let x = 0; x < W; x++) { if (x % 2 === 0) P(x, y - 1, colors[i]); if (x % 2 === 1) P(x, y, colors[i - 1]); }
    }
  };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) P(cx + x, cy + y, c); };
  const ridge = (base, c, f) => { for (let x = 0; x < W; x++) { const h = Math.round(f(x)); R(x, base - h, 1, h + 1, c); } };
  return { R, P, sky, disc, ridge };
}

// A building with a lit-window grid. `lit` is the share of windows lit (night) or reflecting (day).
function tower(d, rand, { x, w, top, base = HORIZON, body, edge, win, lit = .5, step = 3 }) {
  d.R(x, top, w, base - top, body);
  if (edge) d.R(x, top, 1, base - top, edge);
  for (let y = top + 2; y < base - 2; y += step) for (let i = 2; i < w - 1; i += 2) if (rand() < lit) d.P(x + i, y, win);
}

function clouds(d, frame, color, shade) {
  const shape = (x, y, s) => {
    d.R(x + 2 * s, y, 6 * s, s, color); d.R(x, y + s, 11 * s, s, color); d.R(x + s, y - s, 3 * s, s, color);
    d.R(x + 1, y + 2 * s - 1, 10 * s - 1, 1, shade);
  };
  const drift = (frame / 40) % (W + 40);
  [[8, 10, 1], [70, 6, 1], [118, 16, 1]].forEach(([x, y, s]) => shape(((x + drift) % (W + 30)) - 20, y, s));
}

function stars(d, frame, seed, count, color) {
  const rand = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * W | 0, y = rand() * (HORIZON - 26) | 0, phase = rand() * 12 | 0;
    if ((frame + phase) % 14 !== 0) d.P(x, y, color);
    if (i % 9 === 0 && (frame + phase) % 14 < 4) { d.P(x - 1, y, color); d.P(x + 1, y, color); d.P(x, y - 1, color); d.P(x, y + 1, color); }
  }
}

function birds(d, frame, color) {
  const x0 = (frame / 3) % (W + 40) - 20;
  [[0, 22], [7, 19], [13, 24]].forEach(([dx, y]) => {
    const flap = ((frame >> 2) + dx) % 2;
    const x = x0 + dx;
    d.P(x, y, color); d.P(x + 1, y + flap, color); d.P(x - 1, y + flap, color);
  });
}

// Water with moving shimmer lines and, at night, vertical light reflections under the skyline.
function water(d, frame, { deep, mid, glint, reflections = [] }) {
  d.R(0, HORIZON, W, LEDGE - HORIZON, deep);
  for (let y = HORIZON; y < LEDGE; y += 2) d.R(0, y, W, 1, y < HORIZON + 6 ? mid : deep);
  const rand = rng(99);
  for (let i = 0; i < 46; i++) {
    const y = HORIZON + 2 + (rand() * (LEDGE - HORIZON - 3) | 0);
    const len = 2 + (rand() * 5 | 0);
    const x = ((rand() * W) + frame * (y % 3 === 0 ? .5 : .25)) % W;
    d.R(x, y, len, 1, glint);
  }
  for (const [x, w, c] of reflections) {
    for (let y = HORIZON + 1; y < LEDGE - 2; y += 2) {
      const wobble = ((y + frame) >> 1) % 3 - 1;
      if ((y * 7 + x) % 5) d.R(x + wobble, y, Math.max(1, w - ((y - HORIZON) >> 3)), 1, c);
    }
  }
}

function ledge(d, mode) {
  const day = mode === 'day';
  d.R(0, LEDGE, W, H - LEDGE, day ? '#c9b48f' : '#2a2f45');
  d.R(0, LEDGE, W, 1, day ? '#e8d9b5' : '#3c4362');
  for (let x = 0; x < W; x += 8) d.R(x, LEDGE + 3, 1, H - LEDGE - 3, day ? '#b09a74' : '#232840');
  // railing
  d.R(0, LEDGE - 5, W, 1, day ? '#5b6b6a' : '#6b7392');
  for (let x = 2; x < W; x += 10) d.R(x, LEDGE - 5, 1, 5, day ? '#5b6b6a' : '#6b7392');
}

function lamp(d, x, mode, frame) {
  d.R(x, LEDGE - 14, 1, 14, mode === 'day' ? '#3e4a4a' : '#585f80');
  d.R(x - 1, LEDGE - 15, 3, 1, mode === 'day' ? '#3e4a4a' : '#585f80');
  if (mode === 'night') {
    d.R(x - 1, LEDGE - 14, 3, 2, '#ffe39a');
    if (frame % 30 < 28) { d.P(x - 2, LEDGE - 13, '#ffe39a88'); d.P(x + 2, LEDGE - 13, '#ffe39a88'); }
  } else d.R(x - 1, LEDGE - 14, 3, 1, '#d7dad0');
}

// ---------------------------------------------------------------- Hong Kong
function hongKong(d, mode, frame) {
  const day = mode === 'day', rand = rng(852);
  if (day) {
    d.sky(['#7ec4ef', '#93d0f2', '#aedcf3', '#cbe9f2', '#e8f4ee']);
    d.disc(132, 14, 7, '#fff6cf'); d.disc(132, 14, 5, '#fffbe6');
    clouds(d, frame, '#ffffff', '#d8ecf5'); birds(d, frame, '#3c5566');
  } else {
    d.sky(['#0d1330', '#141c42', '#1d2756', '#2a3468', '#3a3f74']);
    stars(d, frame, 1, 46, '#fff4d6');
    d.disc(26, 13, 5, '#fdf1c8'); d.disc(28, 12, 4, '#141c42');
  }
  // The Peak: two ridges
  d.ridge(HORIZON - 6, day ? '#8fb3a0' : '#1f2b4a', x => Math.max(0, 22 - Math.abs(x - 44) * .45) + 4 + Math.sin(x / 5) * 1.2);
  d.ridge(HORIZON - 6, day ? '#6f9a85' : '#18223d', x => Math.max(0, 15 - Math.abs(x - 112) * .3) + 2);
  const body = day ? ['#5f7f97', '#4f6d86', '#6f8fa7'] : ['#18213d', '#1d2848', '#222e52'];
  const win = day ? '#cfe6f4' : '#ffd879', lit = day ? .35 : .55;
  [[4, 12, 44], [16, 9, 38], [26, 10, 46], [57, 8, 40], [66, 9, 34], [96, 10, 36], [107, 9, 42], [118, 11, 30], [130, 8, 38], [139, 12, 44], [151, 9, 40]]
    .forEach(([x, w, top], i) => tower(d, rand, { x, w, top, body: body[i % 3], win, lit }));
  // IFC 2: tall tapered tower with crown fins
  const ifc = day ? '#8fa9bd' : '#2b3a63', ifcEdge = day ? '#b7cad8' : '#3b4c7a';
  tower(d, rand, { x: 38, w: 12, top: 16, body: ifc, edge: ifcEdge, win, lit, step: 2 });
  d.R(39, 12, 10, 4, ifc); d.R(40, 9, 8, 3, ifc); d.R(41, 7, 1, 2, ifcEdge); d.R(46, 7, 1, 2, ifcEdge); d.R(43, 5, 2, 4, ifcEdge);
  // Bank of China: stacked triangular facets with the X bracing
  const boc = day ? '#6d8ca6' : '#24325a', bocLine = day ? '#c8dceb' : '#7fa6ff';
  for (let y = 14; y < HORIZON; y++) {
    const w = y < 22 ? Math.round((y - 14) / 8 * 6) + 2 : 10;
    d.R(80 - (w >> 1), y, w, 1, boc);
  }
  d.R(79, 7, 1, 7, bocLine); d.R(82, 9, 1, 5, bocLine);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { d.P(75 + i, 26 + k * 10 + i, bocLine); d.P(84 - i, 26 + k * 10 + i, bocLine); }
  // Central Plaza: pointed spire, glowing crown at night
  tower(d, rand, { x: 88, w: 7, top: 22, body: body[0], win, lit });
  d.R(89, 18, 5, 4, day ? '#e9c46a' : '#ffb347'); d.R(91, 12, 1, 6, day ? '#e9c46a' : '#ffcf73');
  const reflections = day ? [] : [[42, 6, '#ffd87955'], [79, 4, '#7fa6ff55'], [90, 3, '#ffb34755'], [10, 4, '#ffd87944'], [120, 5, '#ffd87944']];
  water(d, frame, day ? { deep: '#3f88b0', mid: '#5fa3c6', glint: '#d9f2fb' } : { deep: '#0f1838', mid: '#16214a', glint: '#4a5a95', reflections });
  // Star Ferry crossing the harbour
  const fx = 150 - ((frame * .4) % 190);
  d.R(fx, 76, 18, 3, day ? '#2f6b52' : '#1f4a3a'); d.R(fx + 1, 73, 16, 3, '#f3efe2'); d.R(fx + 3, 71, 12, 2, '#f3efe2');
  d.R(fx + 2, 74, 14, 1, day ? '#2f6b52' : '#ffe39a'); d.R(fx + 8, 68, 2, 3, '#c9423a');
  ledge(d, mode); lamp(d, 64, mode, frame); lamp(d, 128, mode, frame);
  // egg tart on the railing
  d.R(15, 97, 12, 2, '#b8772f'); d.R(14, 94, 14, 3, '#d99a4a');
  for (let x = 14; x < 28; x += 2) d.P(x, 94, '#efb862');
  d.R(16, 93, 10, 2, '#f7d14f'); d.R(17, 92, 8, 1, '#fbe07a'); d.R(18, 92, 3, 1, '#fff3b8'); d.P(23, 93, '#e8a93c');
}

// ---------------------------------------------------------------- Shenzhen
function shenzhen(d, mode, frame) {
  const day = mode === 'day', rand = rng(755);
  if (day) {
    d.sky(['#6fc3e8', '#8fd2ec', '#b2e1ef', '#d4efef', '#f2f6e2']);
    d.disc(24, 15, 7, '#fff3c4'); d.disc(24, 15, 5, '#fffbe6');
    clouds(d, frame + 300, '#ffffff', '#d6eef4'); birds(d, frame + 90, '#3a5a6a');
  } else {
    d.sky(['#0b1530', '#12204a', '#1a2c5e', '#25386e', '#33447c']);
    stars(d, frame, 2, 40, '#e9f2ff');
    d.disc(138, 12, 5, '#f3f6ff'); d.disc(140, 11, 4, '#12204a');
  }
  d.ridge(HORIZON - 4, day ? '#9cc7a8' : '#1a2847', x => Math.max(0, 12 - Math.abs(x - 128) * .22) + 3 + Math.sin(x / 7));
  const body = day ? ['#5a8db0', '#4c7fa2', '#6a9cbd'] : ['#152443', '#1a2c50', '#1f335a'];
  const win = day ? '#d8f1ff' : '#9fe3ff', lit = day ? .35 : .5;
  [[2, 10, 40], [13, 8, 34], [22, 9, 44], [32, 10, 38], [92, 9, 34], [102, 11, 42], [114, 9, 36], [124, 10, 46], [135, 9, 40], [145, 14, 44]]
    .forEach(([x, w, top], i) => tower(d, rand, { x, w, top, body: body[i % 3], win, lit }));
  // China Resources Tower (Spring Bamboo): rounded tapered shaft with ribs
  const cr = day ? '#c9dbe6' : '#2c4470';
  for (let y = 14; y < HORIZON; y++) { const hw = y < 20 ? 1 + ((y - 14) >> 1) : 5; d.R(80 - hw, y, hw * 2 + 1, 1, cr); }
  for (let x = 76; x <= 84; x += 2) d.R(x, 20, 1, HORIZON - 20, day ? '#9fb9c9' : '#4f7ab8');
  // Ping An Finance Centre: tallest, tapering, with spire and corner ribs
  const pa = day ? '#7f9bb1' : '#22355f', paRib = day ? '#c5d6e2' : '#6ad2ff';
  for (let y = 6; y < HORIZON; y++) { const hw = y < 14 ? 1 + ((y - 6) >> 2) : Math.min(7, 3 + ((y - 14) >> 3)); d.R(56 - hw, y, hw * 2 + 1, 1, pa); if (y > 14) { d.P(56 - hw, y, paRib); d.P(56 + hw, y, paRib); } }
  d.R(56, 0, 1, 6, paRib);
  for (let y = 18; y < HORIZON - 2; y += 3) for (let i = -3; i <= 3; i += 2) if (rand() < lit) d.P(56 + i, y, win);
  if (!day && frame % 20 < 10) d.P(56, 0, '#ff5a5a');
  water(d, frame, day ? { deep: '#3d95b8', mid: '#62b0cc', glint: '#e0f6fb' } : { deep: '#0d1a3a', mid: '#13244c', glint: '#3f5c9c', reflections: [[56, 4, '#6ad2ff55'], [80, 5, '#4f7ab855'], [128, 5, '#9fe3ff44']] });
  // Shenzhen Bay Bridge with cable-stayed pylon
  const deck = day ? '#f3f3ee' : '#d9def0';
  d.R(0, 72, W, 2, deck); d.R(0, 74, W, 1, day ? '#9fb3bd' : '#46507a');
  for (let x = 6; x < W; x += 16) d.R(x, 74, 2, 6, day ? '#c8d0d0' : '#5a6488');
  d.R(108, 58, 2, 14, deck);
  for (let i = 1; i <= 6; i++) { for (let k = 0; k < i * 3; k++) { d.P(108 - k, 58 + Math.round(k * 13 / (i * 3)), deck); d.P(110 + k, 58 + Math.round(k * 13 / (i * 3)), deck); } }
  if (!day) for (let x = 2; x < W; x += 6) d.P(x, 71, frame % 16 < 8 ? '#ffe39a' : '#ffcf73');
  ledge(d, mode); lamp(d, 70, mode, frame);
  // palms
  [[8, 1], [146, -1]].forEach(([x, dir]) => {
    for (let y = 0; y < 18; y++) d.P(x + Math.round(Math.sin(y / 6) * dir), LEDGE - y, day ? '#8a6a45' : '#4a3d3a');
    const c1 = day ? '#3c9a5f' : '#1f4e3d', c2 = day ? '#5fbf78' : '#2b6650', top = LEDGE - 19;
    d.R(x - 6, top + 1, 6, 1, c1); d.R(x + 1, top + 1, 6, 1, c1); d.R(x - 4, top, 9, 1, c2); d.R(x - 7, top + 2, 2, 2, c1); d.R(x + 6, top + 2, 2, 2, c1); d.R(x - 1, top - 1, 3, 1, c2);
  });
  // lychees
  [[24, 95], [30, 96]].forEach(([x, y]) => { d.disc(x, y, 2, '#d9453f'); d.P(x - 1, y - 1, '#f4a39b'); d.R(x, y - 4, 1, 2, '#6b4a2d'); d.R(x + 1, y - 4, 3, 1, '#3c9a5f'); });
}

// ---------------------------------------------------------------- Guangzhou
function guangzhou(d, mode, frame) {
  const day = mode === 'day', rand = rng(20);
  if (day) {
    d.sky(['#86c6ea', '#a3d4ee', '#c4e2ee', '#e3eedf', '#f8eccc']);
    d.disc(92, 14, 7, '#fff1c2'); d.disc(92, 14, 5, '#fffae4');
    clouds(d, frame + 140, '#ffffff', '#dceaf2'); birds(d, frame + 40, '#4a4a66');
  } else {
    d.sky(['#140f2e', '#1f1640', '#2c1d52', '#3c2563', '#4b2d6c']);
    stars(d, frame, 3, 36, '#ffeefa');
    d.disc(24, 14, 5, '#ffeccc'); d.disc(26, 13, 4, '#1f1640');
  }
  d.ridge(HORIZON - 5, day ? '#a7c5a5' : '#2a2048', x => Math.max(0, 9 - Math.abs(x - 30) * .3) + 2 + Math.sin(x / 6));
  const body = day ? ['#6f86a8', '#5f7698', '#7f96b6'] : ['#1f1a3d', '#261f48', '#2c2552'];
  const win = day ? '#e2ecf8' : '#ffd6a0', lit = day ? .3 : .5;
  [[2, 10, 42], [14, 9, 36], [24, 11, 46], [90, 10, 40], [101, 9, 34], [140, 10, 38], [151, 9, 44]]
    .forEach(([x, w, top], i) => tower(d, rand, { x, w, top, body: body[i % 3], win, lit }));
  // CTF Finance Centre (stepped crown) and Guangzhou IFC (diagrid)
  const ctf = day ? '#9fb4ca' : '#30295c';
  tower(d, rand, { x: 112, w: 11, top: 12, body: ctf, win, lit, step: 2 }); d.R(113, 9, 9, 3, ctf); d.R(115, 6, 5, 3, ctf);
  const ifc = day ? '#b6c7d8' : '#2a2552', grid = day ? '#e7eef5' : '#5a4d93';
  d.R(126, 14, 10, HORIZON - 14, ifc); d.R(127, 11, 8, 3, ifc);
  for (let y = 14; y < HORIZON; y++) { d.P(126 + ((y >> 1) % 10), y, grid); d.P(135 - ((y >> 1) % 10), y, grid); }
  // Canton Tower: twisted hyperboloid lattice; LED colours cycle at night
  const led = ['#ff6fb1', '#b38cff', '#6fd6ff', '#ffd166'][(frame >> 4) % 4];
  const rail = day ? '#b99fb6' : led, inner = day ? '#e9dfe8' : '#ffffff22';
  // Narrow waist about a third of the way down, wide base, slight flare at the top.
  for (let y = 6; y < HORIZON; y++) {
    const t = (y - 6) / (HORIZON - 6);
    const hw = Math.round(t < .32 ? 2 + (.32 - t) / .32 * 3 : 2 + Math.pow((t - .32) / .68, 1.15) * 8);
    d.P(64 - hw, y, rail); d.P(64 + hw, y, rail);
    if (y % 5 === 0) d.R(64 - hw + 1, y, hw * 2 - 1, 1, inner);
    // twisted diagonal members
    const k = Math.round(((y * 0.9) % (hw * 2 + 1)));
    d.P(64 - hw + k, y, rail); d.P(64 + hw - k, y, day ? '#d3bfd0' : rail);
  }
  d.R(63, 0, 1, 6, day ? '#b99fb6' : '#ffffff'); d.R(62, 20, 5, 2, day ? '#ff9ab5' : '#ffffff');
  water(d, frame, day ? { deep: '#4f86b0', mid: '#6f9fc4', glint: '#e2eff8' } : { deep: '#160f34', mid: '#20164a', glint: '#5b4796', reflections: [[64, 5, led + '66'], [116, 4, '#ffd6a044'], [130, 4, '#5a4d9355']] });
  // Pearl River cruise boat
  const bx = ((frame * .3) % 200) - 30;
  d.R(bx, 79, 24, 3, day ? '#6a3f2c' : '#2a1c3a'); d.R(bx + 2, 75, 20, 4, day ? '#f9f2e6' : '#3a2f5a'); d.R(bx + 5, 72, 13, 3, day ? '#f9f2e6' : '#3a2f5a');
  for (let i = 0; i < 9; i++) d.P(bx + 4 + i * 2, 76, day ? '#7fa6c8' : ['#ff6fb1', '#ffd166', '#6fd6ff'][(i + (frame >> 3)) % 3]);
  ledge(d, mode); lamp(d, 44, mode, frame); lamp(d, 100, mode, frame);
  // har gow steamer
  d.R(130, 93, 24, 6, '#b8884e'); d.R(130, 92, 24, 2, '#dcb57c'); d.R(132, 95, 20, 1, '#9a6c36');
  [[134, 88], [143, 88]].forEach(([x, y]) => { d.R(x, y + 1, 7, 3, '#fff3e0'); d.R(x + 1, y, 5, 1, '#fff3e0'); d.R(x + 2, y + 2, 3, 1, '#f2b8ae'); });
}


// ---------------------------------------------------------------- Zhuhai
// Half-dome with ribs, used for the two shells of the Zhuhai Opera House ("Sun and Moon Shell").
function shell(d, cx, base, r, body, rib, glow) {
  for (let x = -r; x <= r; x++) {
    const h = Math.round(Math.sqrt(Math.max(0, r * r - x * x)) * .85);
    d.R(cx + x, base - h, 1, h, body);
    if (x % 3 === 0) d.R(cx + x, base - h, 1, h, rib);
    d.P(cx + x, base - h, glow);
  }
}
function zhuhai(d, mode, frame) {
  const day = mode === 'day', rand = rng(756);
  if (day) {
    d.sky(['#7fcbe0', '#9ad8e4', '#b9e5e6', '#dbf1e6', '#fbf2cf']);
    d.disc(22, 15, 7, '#fff1b8'); d.disc(22, 15, 5, '#fffbe0');
    clouds(d, frame + 150, '#ffffff', '#d9eeec'); birds(d, frame + 40, '#3a5d62');
  } else {
    d.sky(['#0c1a33', '#132646', '#1b3358', '#274168', '#375079']);
    stars(d, frame, 3, 44, '#eef6ff');
    d.disc(132, 14, 5, '#fff0c2'); d.disc(134, 13, 4, '#132646');
  }
  // far hills and the Hengqin skyline across the water
  d.ridge(HORIZON - 4, day ? '#9ccbb9' : '#1d3550', x => Math.max(0, 16 - Math.abs(x - 28) * .35) + 3 + Math.sin(x / 6));
  d.ridge(HORIZON - 4, day ? '#7fb6a3' : '#162b45', x => Math.max(0, 12 - Math.abs(x - 140) * .3) + 2);
  const body = day ? ['#6f9bb0', '#5e8aa0', '#7fa8bb'] : ['#17263f', '#1c2d49', '#213453'];
  const win = day ? '#d8eef4' : '#ffd98a', lit = day ? .3 : .5;
  [[48, 8, 40], [57, 7, 34], [65, 9, 44], [75, 7, 38], [84, 8, 46], [150, 9, 42]]
    .forEach(([x, w, top], i) => tower(d, rand, { x, w, top, base: HORIZON - 1, body: body[i % 3], win, lit }));
  // Zhuhai Opera House: a big "sun" shell and a small "moon" shell on an islet
  const shellBody = day ? '#f6efe2' : '#cfd6ea', shellRib = day ? '#d6c7ad' : '#8e9bc4';
  d.R(96, HORIZON - 2, 50, 3, day ? '#8e8f78' : '#2a3a4f');
  shell(d, 113, HORIZON - 2, 15, shellBody, shellRib, day ? '#ffffff' : '#fff0c0');
  shell(d, 138, HORIZON - 2, 8, shellBody, shellRib, day ? '#ffffff' : '#fff0c0');
  if (day === false) { d.R(100, HORIZON - 4, 26, 1, '#ffd98a'); d.R(132, HORIZON - 4, 13, 1, '#ffd98a'); }
  water(d, frame, day ? { deep: '#3a9aaa', mid: '#5bb5bf', glint: '#e0f7f4' } : { deep: '#0b1c38', mid: '#122a4a', glint: '#40669c', reflections: [[113, 8, '#ffe0a055'], [138, 4, '#ffe0a055'], [66, 5, '#ffd98a44'], [86, 4, '#ffd98a44']] });
  // sailing boat
  const bx = 160 - ((frame * .3) % 200);
  d.R(bx, 77, 14, 2, day ? '#8a5a34' : '#3a2a22'); d.R(bx + 6, 66, 1, 11, day ? '#6b4a2c' : '#4a3a30');
  for (let i = 0; i < 9; i++) d.R(bx + 7, 67 + i, Math.max(1, 6 - (i >> 1)), 1, day ? '#fff6e6' : '#d9d2c4');
  ledge(d, mode); lamp(d, 70, mode, frame); lamp(d, 134, mode, frame);
  // Fisher Girl statue on her rock, holding up the pearl
  d.R(20, 82, 18, 8, day ? '#7e8a86' : '#3a4656'); d.R(23, 79, 12, 4, day ? '#939f9a' : '#46556a'); d.R(26, 77, 6, 3, day ? '#a7b2ac' : '#556680');
  d.R(27, 62, 3, 15, day ? '#f4f1ea' : '#d9deee'); d.R(26, 66, 5, 6, day ? '#f4f1ea' : '#d9deee'); d.R(28, 59, 2, 3, day ? '#f4f1ea' : '#d9deee');
  d.R(30, 58, 1, 6, day ? '#f4f1ea' : '#d9deee'); d.R(30, 54, 3, 3, day ? '#ffeef2' : '#fff4d8');
  if (frame % 20 < 10) { d.P(34, 55, '#ffffffaa'); d.P(31, 52, '#ffffffaa'); }
  // grilled oyster on the railing
  d.R(116, 97, 14, 2, day ? '#7b6a55' : '#5a4c3f'); d.R(115, 94, 16, 3, day ? '#9a8870' : '#7a6a56');
  d.R(117, 93, 12, 2, '#f4efe0'); d.R(119, 92, 8, 1, '#fbf8ee'); d.P(121, 93, '#e6dcc4'); d.P(125, 93, '#d8e6c8'); d.P(123, 91, '#7fb06a');
}

// ---------------------------------------------------------------- Macao
function macao(d, mode, frame) {
  const day = mode === 'day', rand = rng(853);
  if (day) {
    d.sky(['#86c6ee', '#a4d4f0', '#c4e3f0', '#e6efe6', '#fbeccb']);
    d.disc(126, 15, 7, '#fff0bd'); d.disc(126, 15, 5, '#fffae0');
    clouds(d, frame + 220, '#ffffff', '#dcebf5'); birds(d, frame + 70, '#4a5a6a');
  } else {
    d.sky(['#140f33', '#1f1a4a', '#2d2561', '#43347a', '#5a4286']);
    stars(d, frame, 4, 42, '#fff0d8');
    d.disc(20, 13, 5, '#fdeec8'); d.disc(22, 12, 4, '#1f1a4a');
  }
  d.ridge(HORIZON - 5, day ? '#9cbfa6' : '#2a2650', x => Math.max(0, 14 - Math.abs(x - 66) * .35) + 3 + Math.sin(x / 5));
  const body = day ? ['#f0c9c0', '#e8d6b0', '#c9b7d6'] : ['#3a2850', '#2f2a58', '#43305f'];
  const win = day ? '#fff6e2' : '#ffd070', lit = day ? .25 : .6;
  [[2, 12, 46], [15, 9, 40], [84, 9, 48], [124, 10, 42], [136, 9, 36], [148, 11, 44]]
    .forEach(([x, w, top], i) => tower(d, rand, { x, w, top, base: HORIZON, body: body[i % 3], win, lit }));
  // Ruins of St. Paul's: facade with pediment and a flight of steps, on the hill
  const stone = day ? '#d8d2c0' : '#6a6a86', stoneDark = day ? '#a8a28e' : '#4a4a68';
  d.R(56, 40, 22, 26, stone); d.R(58, 36, 18, 4, stone); d.R(61, 33, 12, 3, stone); d.R(64, 30, 6, 3, stone); d.R(66, 27, 2, 3, stoneDark);
  for (let y = 44; y < 62; y += 6) { d.R(60, y, 3, 4, stoneDark); d.R(71, y, 3, 4, stoneDark); }
  d.R(65, 46, 4, 7, stoneDark); d.R(64, 56, 6, 10, stoneDark);
  for (let i = 0; i < 6; i++) d.R(52 + i, 66 - i, 30 - 2 * i, 1, i % 2 ? stoneDark : stone);
  // Grand Lisboa: golden lotus tower
  const gold = day ? '#e2b04a' : '#ffbe4a', goldDark = day ? '#b88a2e' : '#c98a26';
  d.R(96, 34, 16, 32, gold);
  for (let y = 34; y < 66; y += 3) d.R(96, y, 16, 1, goldDark);
  d.disc(104, 30, 11, gold);
  for (let a = -9; a <= 9; a += 3) d.R(104 + a, 22, 1, 17, goldDark);
  d.R(103, 14, 2, 8, goldDark); d.disc(104, 13, 2, day ? '#fff0b0' : '#ffe9a0');
  // Macao Tower: slender shaft, pod and mast
  const tw = day ? '#8fa4b5' : '#8f9bd0';
  d.R(34, 18, 2, 48, tw); d.R(32, 56, 6, 10, tw);
  d.R(28, 30, 14, 3, day ? '#b7c6d3' : '#aab5e8'); d.R(30, 33, 10, 3, tw); d.R(30, 28, 10, 2, day ? '#dce6ee' : '#d0d8ff');
  d.R(34.5, 6, 1, 12, tw);
  if (!day && frame % 24 < 14) d.P(35, 5, '#ff6a6a');
  const reflections = day ? [] : [[35, 4, '#aab5e855'], [104, 12, '#ffbe4a55'], [66, 8, '#8a8ab055'], [10, 5, '#ffd07044'], [140, 6, '#ffd07044']];
  water(d, frame, day ? { deep: '#3f8db4', mid: '#62a8c8', glint: '#dcf2fa' } : { deep: '#120f35', mid: '#1b1650', glint: '#4a4a98', reflections });
  // a high-speed ferry
  const fx = -30 + ((frame * .5) % 200);
  d.R(fx, 76, 22, 3, day ? '#d8dde2' : '#7a82a8'); d.R(fx + 3, 73, 16, 3, day ? '#f4f6f8' : '#9aa2c8'); d.R(fx + 5, 74, 12, 1, day ? '#4a7a9a' : '#ffe39a');
  d.R(fx + 18, 77, 6, 1, '#ffffff88');
  ledge(d, mode); lamp(d, 48, mode, frame); lamp(d, 116, mode, frame);
  // Portuguese egg tart with the burnt blisters on top
  d.R(18, 97, 12, 2, '#b8772f'); d.R(17, 94, 14, 3, '#d99a4a');
  for (let x = 17; x < 31; x += 2) d.P(x, 94, '#efb862');
  d.R(19, 93, 10, 2, '#f2c24a'); d.R(20, 92, 8, 1, '#f7d87a');
  d.P(21, 93, '#7a3d1a'); d.P(25, 92, '#7a3d1a'); d.P(27, 93, '#9a5528'); d.P(23, 93, '#9a5528');
}

export const CITIES = [
  { id: 'hk', name: '香港', landmark: '维多利亚港 · 中环天际线', food: '配一个蛋挞', day: '寄自香港，天星小轮刚靠岸', night: '寄自香港，海港两岸灯火通明', draw: hongKong },
  { id: 'sz', name: '深圳', landmark: '深圳湾 · 平安金融中心', food: '配几颗南山荔枝', day: '寄自深圳，湾边风很舒服', night: '寄自深圳，深圳湾大桥亮灯了', draw: shenzhen },
  { id: 'gz', name: '广州', landmark: '珠江 · 广州塔', food: '配一笼虾饺', day: '寄自广州，早茶才刚开市', night: '寄自广州，小蛮腰换了颜色', draw: guangzhou },
  { id: 'zh', name: '珠海', landmark: '情侣路 · 日月贝 · 渔女', food: '配一份烤生蚝', day: '寄自珠海，情侣路的海风刚好', night: '寄自珠海，日月贝亮起来了', draw: zhuhai },
  { id: 'mo', name: '澳门', landmark: '旅游塔 · 大三巴 · 葡京', food: '配一个葡挞', day: '寄自澳门，大三巴的台阶晒着太阳', night: '寄自澳门，葡京的灯把海面染金了', draw: macao }
];

export function drawPostcard(g, cityId, mode = 'day', frame = 0) {
  const city = CITIES.find(c => c.id === cityId) || CITIES[0];
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, W, H);
  city.draw(painter(g), mode === 'night' ? 'night' : 'day', frame);
}
