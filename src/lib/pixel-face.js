// 桥桥's face as a pixel icon (the head of the desktop pet, cropped). 18x17 cells.
// drawPetFace(ctx, {blink, happy}) paints at 1px per cell; scale the canvas with CSS.
export const FACE_W = 18, FACE_H = 17;

export function drawPetFace(g, { blink = false, happy = false, hair = '#2b2630', skin = '#ffe3cf', outline = '#2b2430' } = {}) {
  const grid = Array.from({ length: FACE_H }, () => new Array(FACE_W).fill(null));
  // pet sprite coordinates are 22 wide; the face crop starts at x=2, y=0
  const R = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = x - 2 + i, Y = y + j; if (X >= 0 && X < FACE_W && Y >= 0 && Y < FACE_H) grid[Y][X] = c; } };
  const M = (x, y, w, h, c) => { R(x, y, w, h, c); R(22 - x - w, y, w, h, c); };
  const lite = '#5a4f5e', d = '#2b2430';
  R(4, 3, 14, 9, hair);                        // hair behind the head
  R(5, 4, 12, 12, skin);                       // face
  if (blink) { R(7, 11, 2, 1, d); R(13, 11, 2, 1, d); }
  else if (happy) { for (const m of [0, 1]) { const o = m ? 6 : 0; R(6 + o, 11, 1, 1, d); R(7 + o, 10, 2, 1, d); R(9 + o, 11, 1, 1, d); } }
  else { R(7, 10, 2, 2, d); R(13, 10, 2, 2, d); R(7, 10, 1, 1, '#fff'); R(13, 10, 1, 1, '#fff'); }
  M(6, 12, 2, 1, '#f7a8b0');                   // blush
  if (happy) { R(9, 13, 4, 1, '#c26a6a'); R(10, 14, 2, 1, '#a24d4d'); } else R(10, 13, 2, 1, '#c26a6a');
  R(5, 3, 12, 3, hair); M(5, 6, 5, 3, hair);   // fringe, parted
  R(7, 4, 3, 1, lite);                         // hair shine
  M(4, 8, 2, 6, hair);                         // side locks
  M(5, 15, 1, 1, null);                        // round the chin
  R(3, 3, 5, 1, '#F2A541'); R(4, 2, 1, 1, '#F2A541'); R(5, 1, 2, 1, '#F2A541'); R(7, 2, 1, 1, '#F2A541'); // bridge hair clip
  g.clearRect(0, 0, FACE_W, FACE_H);
  for (let y = 0; y < FACE_H; y++) for (let x = 0; x < FACE_W; x++) {
    let c = grid[y][x];
    if (!c && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx])) c = outline;
    if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  }
}
