// Pixel map of the Greater Bay Area drawn from approximate real coordinates.
// Coastline is simplified by hand; it is a sketch for orientation, not a survey map.

export const MAP_W = 160, MAP_H = 112;
const LON0 = 112.2, LON1 = 114.7, LAT0 = 21.9, LAT1 = 23.5;
export const px = (lon, lat) => [Math.round((lon - LON0) / (LON1 - LON0) * (MAP_W - 1)), Math.round((LAT1 - lat) / (LAT1 - LAT0) * (MAP_H - 1))];

export const CITIES = [
  { name: '广州', lon: 113.26, lat: 23.13, label: 'r' },
  { name: '佛山', lon: 113.12, lat: 23.02, label: 'l' },
  { name: '肇庆', lon: 112.47, lat: 23.05, label: 't' },
  { name: '东莞', lon: 113.75, lat: 23.02, label: 'r' },
  { name: '惠州', lon: 114.42, lat: 23.11, label: 't' },
  { name: '深圳', lon: 114.06, lat: 22.54, label: 'r' },
  { name: '香港', lon: 114.17, lat: 22.32, label: 'r' },
  { name: '中山', lon: 113.39, lat: 22.52, label: 'l' },
  { name: '江门', lon: 113.08, lat: 22.58, label: 'l' },
  { name: '珠海', lon: 113.58, lat: 22.27, label: 'r' },
  { name: '澳门', lon: 113.54, lat: 22.19, label: 'b' }
];

// The sea, including the Pearl River estuary (Lingdingyang), Shenzhen Bay, Mirs Bay and Daya Bay.
const SEA = [[112.2, 21.9], [112.2, 21.97], [112.6, 22.0], [112.9, 22.04], [113.1, 22.05], [113.25, 22.12], [113.4, 22.16], [113.48, 22.17],
  [113.53, 22.16], [113.56, 22.22], [113.6, 22.27], [113.59, 22.38], [113.56, 22.48], [113.58, 22.58], [113.62, 22.7], [113.64, 22.8], [113.66, 22.87],
  [113.72, 22.79], [113.8, 22.68], [113.85, 22.6], [113.88, 22.52], [113.93, 22.53], [114.0, 22.53], [114.02, 22.5], [113.97, 22.47], [113.93, 22.42],
  [113.97, 22.36], [114.05, 22.35], [114.12, 22.31], [114.2, 22.3], [114.26, 22.34], [114.3, 22.42], [114.33, 22.5], [114.38, 22.57], [114.46, 22.6],
  [114.52, 22.56], [114.58, 22.66], [114.7, 22.74], [114.7, 21.9]];
const ISLANDS = [
  [[113.84, 22.22], [113.9, 22.28], [114.03, 22.3], [114.06, 22.25], [113.95, 22.2]], // Lantau
  [[114.13, 22.26], [114.13, 22.29], [114.25, 22.29], [114.26, 22.22], [114.18, 22.21]], // Hong Kong Island
  [[114.27, 22.28], [114.3, 22.33], [114.34, 22.3], [114.3, 22.25]] // Sai Kung islands
];
// Rivers as polylines: Pearl (Guangzhou to Humen), West River (Zhaoqing to Modaomen), East River (Huizhou to Dongguan).
const RIVERS = [
  [[113.0, 23.14], [113.26, 23.11], [113.42, 23.1], [113.52, 23.02], [113.6, 22.94], [113.66, 22.87]],
  [[112.3, 23.1], [112.47, 23.05], [112.75, 23.0], [112.9, 22.9], [113.05, 22.7], [113.2, 22.5], [113.35, 22.3], [113.42, 22.17]],
  [[114.6, 23.2], [114.42, 23.11], [114.2, 23.08], [114.0, 23.05], [113.8, 23.03], [113.6, 22.97]]
];
const BRIDGES = [
  [[113.94, 22.29], [113.75, 22.27], [113.6, 22.24]], // Hong Kong–Zhuhai–Macao Bridge
  [[113.81, 22.63], [113.58, 22.56]], // Shenzhen–Zhongshan Link
  [[113.95, 22.51], [114.0, 22.47]] // Shenzhen Bay Bridge
];
const HILLS = [[112.45, 23.3], [112.62, 23.38], [114.4, 23.32], [114.55, 23.25], [113.45, 23.38], [114.2, 22.42], [113.95, 22.26]];

function inside(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

let maskCache;
function seaMask() {
  if (maskCache) return maskCache;
  const toPx = poly => poly.map(([lon, lat]) => px(lon, lat));
  const sea = toPx(SEA), islands = ISLANDS.map(toPx);
  maskCache = new Uint8Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
    maskCache[y * MAP_W + x] = inside(x + .5, y + .5, sea) && !islands.some(p => inside(x + .5, y + .5, p)) ? 1 : 0;
  return maskCache;
}

const PALETTE = {
  day: { sea: '#7fc3dc', sea2: '#9ad2e4', foam: '#e6f6fa', land: '#cfe3b8', land2: '#c2daa9', coast: '#6f9a7c', river: '#7fc3dc', hill: '#9fbf8a', hillTop: '#eef3e2', bridge: '#8a6f55', city: '#25483a', cityLit: '#fffaf0', grid: '#00000010', work: '#d9453f', home: '#2f6b52' },
  night: { sea: '#0a1322', sea2: '#0e1a2d', foam: '#2a3b57', land: '#2a2d35', land2: '#26292f', coast: '#6a7080', river: '#1f3350', hill: '#2a2e37', hillTop: '#555a66', bridge: '#e2b97a', city: '#e2b97a', cityLit: '#fff1d0', grid: '#ffffff08', work: '#ff8a7a', home: '#c9d4e6' }
};

export function drawBayMap(g, { night = false, work, home, frame = 0 } = {}) {
  const c = PALETTE[night ? 'night' : 'day'], mask = seaMask();
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, w, h); };
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const sea = mask[y * MAP_W + x];
    R(x, y, 1, 1, sea ? ((x + y) % 2 && y % 4 === 0 ? c.sea2 : c.sea) : ((x * 3 + y * 5) % 7 === 0 ? c.land2 : c.land));
    if (!sea && ((x > 0 && mask[y * MAP_W + x - 1]) || (x < MAP_W - 1 && mask[y * MAP_W + x + 1]) || (y > 0 && mask[(y - 1) * MAP_W + x]) || (y < MAP_H - 1 && mask[(y + 1) * MAP_W + x]))) R(x, y, 1, 1, c.coast);
  }
  // drifting wave marks on open water
  for (let i = 0; i < 40; i++) {
    const x = (i * 37 + (frame >> 1)) % MAP_W, y = 70 + (i * 13) % (MAP_H - 70);
    if (mask[y * MAP_W + x] && mask[y * MAP_W + x + 1] && mask[y * MAP_W + x + 2]) R(x, y, 3, 1, c.foam);
  }
  // faint lat/long grid like an old map
  for (let x = 0; x < MAP_W; x += 32) R(x, 0, 1, MAP_H, c.grid);
  for (let y = 0; y < MAP_H; y += 28) R(0, y, MAP_W, 1, c.grid);
  for (const [lon, lat] of HILLS) { const [x, y] = px(lon, lat); R(x - 3, y + 1, 7, 1, c.hill); R(x - 2, y, 5, 1, c.hill); R(x - 1, y - 1, 3, 1, c.hill); R(x, y - 2, 1, 1, c.hillTop); }
  const line = (pts, col) => {
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = px(...pts[k - 1]), [x1, y1] = px(...pts[k]);
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let s = 0; s <= n; s++) R(Math.round(x0 + (x1 - x0) * s / n), Math.round(y0 + (y1 - y0) * s / n), 1, 1, col);
    }
  };
  RIVERS.forEach(r => line(r, c.river));
  BRIDGES.forEach(b => line(b, c.bridge));
  for (const city of CITIES) {
    const [x, y] = px(city.lon, city.lat);
    const big = city.name === work || city.name === home;
    R(x - 1, y - 1, 3, 3, c.city);
    if (night) R(x, y, 1, 1, c.cityLit);
    if (big) R(x - 2, y - 2, 5, 5, c.city), R(x - 1, y - 1, 3, 3, c.cityLit), R(x, y, 1, 1, c.city);
  }
  // home: little house; work: flag that waves
  const homeCity = CITIES.find(t => t.name === home), workCity = CITIES.find(t => t.name === work);
  if (homeCity) {
    const [x, y] = px(homeCity.lon, homeCity.lat), hx = x - 9, hy = y - 4;
    R(hx + 1, hy + 2, 5, 4, c.home); R(hx, hy + 2, 7, 1, c.home); R(hx + 1, hy + 1, 5, 1, c.home); R(hx + 2, hy, 3, 1, c.home); R(hx + 3, hy + 4, 1, 2, c.cityLit);
  }
  if (workCity) {
    const [x, y] = px(workCity.lon, workCity.lat), bob = (frame >> 2) % 2;
    R(x + 2, y - 9, 1, 9, c.city);
    R(x + 3, y - 9 + bob, 5, 2, c.work); R(x + 3, y - 7 + bob, 3, 1, c.work);
  }
}
