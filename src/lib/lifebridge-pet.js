/*!
 * LifeBridge Pixel Pet v1.0  (no dependencies, framework-agnostic)
 *
 * 1) Desktop pet: a pixel doll floats on top of your page. Drag her anywhere,
 *    drop her and she falls to the bottom edge, then wanders like a pet.
 *    Click her arms / head / legs / body for different animations.
 * 2) Home: click the name tag (or the pet's house button) to open her home.
 *    It holds the coin-collecting mini-game, renaming, outfit/hair customizer,
 *    life-path outfits and level unlocks. Everything auto-saves to localStorage.
 *
 * Usage (plain page):  <script src="lifebridge-pet.js"></script>
 *                      <script>LifeBridgePet.mount({ path: "hk" })</script>
 * Usage (Vue/Vite):    import "@/lib/lifebridge-pet.js";   // registers window.LifeBridgePet
 *                      onMounted(() => { pet = window.LifeBridgePet.mount({...}) })
 *                      onBeforeUnmount(() => pet && pet.destroy())
 *
 * mount(options) -> api
 *   options: { path:"hk"|"sz"|"cross", defaultName:"桥桥", storageKey, parent, theme:"auto"|"light"|"dark",
 *              wander:true, onEvent:(type,data)=>{} }
 *   events : "points" {points,level} | "level" {level} | "name" {name} | "path" {path} |
 *            "config" {config} | "home-open" | "home-close"   (also dispatched on window as "lifebridge-pet")
 *   api    : setPath(p) addPoints(n) say(text,ms) play(action) openHome() closeHome()
 *            setName(n) getState() show() hide() destroy()
 *   actions: wave cheer spin dance bow kick wink
 *
 * The widget renders inside a Shadow DOM, so it never clashes with your site's CSS.
 * All user text (the name) is written with textContent, never innerHTML.
 */
(function () {
"use strict";

var W = 22, H = 28, SCP = 3, SCG = 3;
var PATHS = {
  hk:    { n: "留在香港", top: "#e4574c", bot: "#2b3a67", sky: "#ffd9d3" },
  sz:    { n: "回深圳",   top: "#2e8b83", bot: "#4a78a8", sky: "#c9ece6" },
  cross: { n: "跨境上班", top: "#e8a33d", bot: "#c9a66b", sky: "#ffe8bd" }
};
function validPath(p) { return typeof p === "string" && Object.prototype.hasOwnProperty.call(PATHS, p); }
var OUTFIT_NAMES = { hk: "香港职场装", sz: "深圳生活装", cross: "跨境通勤装" };
var HS = [["long","长直发"],["wavy","大波浪"],["twin","双马尾"],["bob","波波头"],["bun","丸子头"],["short","短发"]];
var BG = [["part","中分"],["fringe","齐刘海"],["side","斜刘海"]];
var HC = ["#2b2630","#4a2f27","#8a5a3b","#b08968","#e58fb0","#5a7fc4"];
var SK = ["#ffe3cf","#f3c9a5","#d9a47c"];
var ROSTER = [
  { n: "小桥", hs: "long",  bg: "part",   hc: HC[1], sk: SK[0] },
  { n: "阿澜", hs: "wavy",  bg: "fringe", hc: HC[0], sk: SK[0] },
  { n: "糖糖", hs: "twin",  bg: "fringe", hc: HC[3], sk: SK[1] },
  { n: "Mia",  hs: "bob",   bg: "side",   hc: HC[2], sk: SK[0] },
  { n: "圆圆", hs: "bun",   bg: "part",   hc: HC[0], sk: SK[2] },
  { n: "栗子", hs: "short", bg: "side",   hc: HC[4], sk: SK[1] }
];
var UNLOCK = [[2, "蝴蝶结"], [3, "圆框眼镜"], [4, "围巾"], [5, "小皇冠"]];
var LVN = ["初出茅庐", "站稳脚跟", "小有积蓄", "游刃有余", "湾区达人"];
var OL = "#1d1722";

function lite(h) {
  var n = parseInt(h.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
  function m(v) { return Math.round(v + (255 - v) * 0.28); }
  return "rgb(" + m(r) + "," + m(g) + "," + m(b) + ")";
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ---------- pixel sprite (22 x 28 cells), drawn from code ---------- */
function sprite(c, p, lv, ps, equipped) {
  ps = ps || {};
  var g = [], o = PATHS[p], h = c.hc, sk = c.sk, st = c.hs, x, y;
  for (y = 0; y < H; y++) g.push(new Array(W).fill(null));
  function R(a, b, w, k, col) {
    for (var j = 0; j < k; j++) for (var i = 0; i < w; i++) {
      var X = a + i, Y = b + j;
      if (X >= 0 && X < W && Y >= 0 && Y < H) g[Y][X] = col;
    }
  }
  function P(a, b, col) { R(a, b, 1, 1, col); }
  function M(a, b, w, k, col) { R(a, b, w, k, col); R(W - a - w, b, w, k, col); }
  function RR(m, a, b, w, k, col) { R(m ? W - a - w : a, b, w, k, col); }
  function arm(m) {
    var s = (m ? ps.ra : ps.la) || "down";
    if (s === "down") { RR(m, 5, 17, 2, 4, o.top); RR(m, 5, 21, 2, 1, sk); }
    else if (s === "out") { RR(m, 5, 16, 2, 2, o.top); RR(m, 2, 17, 4, 2, o.top); RR(m, 0, 17, 2, 2, sk); }
    else { var t = s === "up2" ? 1 : 0; RR(m, 5, 16, 2, 1, o.top); RR(m, 3 - t, 12, 2, 5, o.top); RR(m, 3 - t, 10, 2, 2, sk); }
  }
  function leg(m) {
    var s = (m ? ps.rl : ps.ll) || "down", sh = "#2b2430";
    if (s === "down") { RR(m, 8, 22, 2, 3, sk); RR(m, 7, 25, 3, 2, sh); }
    else if (s === "up") { RR(m, 8, 22, 2, 2, sk); RR(m, 7, 24, 3, 2, sh); }
    else { RR(m, 8, 22, 2, 1, sk); RR(m, 4, 23, 5, 2, sk); RR(m, 2, 23, 2, 2, sh); }
  }
  /* hair behind */
  if (st === "long" || st === "wavy") {
    R(4, 3, 14, 18, h);
    if (st === "wavy") { R(3, 10, 16, 10, h); for (x = 3; x < 19; x += 2) P(x, 20, null); }
  }
  if (st === "twin") { R(4, 3, 14, 8, h); M(3, 11, 3, 9, h); M(3, 10, 3, 1, "#ff8fb0"); }
  if (st === "bob") R(4, 3, 14, 11, h);
  if (st === "bun") { R(4, 3, 14, 8, h); R(8, 0, 6, 4, h); }
  if (st === "short") R(4, 3, 14, 9, h);
  /* body */
  R(10, 16, 2, 1, sk); R(7, 16, 8, 6, o.top); R(7, 20, 8, 2, o.bot);
  if ((ps.la || "down") === "down") arm(0);
  if ((ps.ra || "down") === "down") arm(1);
  leg(0); leg(1);
  if (p === "hk") { R(9, 16, 4, 1, "#fff"); R(10, 17, 2, 1, "#fff"); R(10, 18, 2, 3, "#F2A541"); }
  if (p === "sz") { R(8, 16, 6, 1, "#1f6660"); M(9, 17, 1, 3, "#fff"); }
  if (p === "cross") {
    for (x = 0; x < 6; x++) { P(7 + x, 16 + x, "#6b4a2a"); P(8 + x, 16 + x, "#6b4a2a"); }
    R(13, 19, 3, 3, "#6b4a2a"); P(14, 19, "#F2A541"); R(9, 18, 2, 2, "#fff"); P(9, 18, "#0F3D4C");
  }
  if (equipped===undefined?lv >= 4:equipped==="scarf") { R(7, 16, 8, 1, "#2e8b83"); R(7, 17, 2, 3, "#2e8b83"); }
  /* head + face */
  R(5, 4, 12, 12, sk); M(5, 15, 1, 1, null);
  var fc = ps.face || "smile", d = "#2b2430";
  function eye(m, k) {
    if (k === "happy") { RR(m, 6, 11, 1, 1, d); RR(m, 7, 10, 2, 1, d); RR(m, 9, 11, 1, 1, d); }
    else if (k === "line") RR(m, 7, 11, 2, 1, d);
    else { RR(m, 7, 10, 2, 2, d); RR(m, 7, 10, 1, 1, "#fff"); }
  }
  eye(0, fc === "happy" ? "happy" : fc === "blink" ? "line" : "open");
  eye(1, fc === "happy" || fc === "wink" ? "happy" : fc === "blink" ? "line" : "open");
  M(6, 12, 2, 1, "#f7a8b0");
  if (fc === "open" || fc === "happy") { R(9, 13, 4, 1, "#c26a6a"); R(10, 14, 2, 1, "#a24d4d"); }
  else R(10, 13, 2, 1, "#c26a6a");
  /* hair front */
  R(5, 3, 12, 3, h);
  if (c.bg === "part") M(5, 6, 5, 3, h);
  if (c.bg === "fringe") R(5, 6, 12, 3, h);
  if (c.bg === "side") { R(5, 6, 10, 2, h); R(5, 8, 4, 2, h); }
  R(7, 4, 3, 1, lite(h));
  if (st === "long" || st === "wavy") M(4, 8, 2, 12, h);
  if (st === "bob") M(4, 8, 2, 7, h);
  if (ps.la && ps.la !== "down") arm(0);
  if (ps.ra && ps.ra !== "down") arm(1);
  /* signature bridge clip + unlockable accessories */
  R(3, 3, 5, 1, "#F2A541"); P(4, 2, "#F2A541"); R(5, 1, 2, 1, "#F2A541"); P(7, 2, "#F2A541");
  if (equipped===undefined?lv >= 2:equipped==="bow") { R(15, 5, 3, 2, "#ff6fa5"); P(16, 5, "#c43d79"); }
  if (equipped===undefined?lv >= 3:equipped==="glasses") { var f = "#2b2430"; M(6, 9, 4, 1, f); M(6, 12, 4, 1, f); M(6, 10, 1, 2, f); M(9, 10, 1, 2, f); M(10, 10, 1, 1, f); }
  if (equipped===undefined?lv >= 5:equipped==="crown") { R(8, 2, 6, 1, "#ffd23f"); P(8, 1, "#ffd23f"); P(10, 0, "#ffd23f"); P(11, 0, "#ffd23f"); P(13, 1, "#ffd23f"); }
  /* auto outline */
  var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  var q = cv.getContext("2d");
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    var col = g[y][x];
    if (!col && ((y > 0 && g[y - 1][x]) || (y < H - 1 && g[y + 1][x]) || (x > 0 && g[y][x - 1]) || (x < W - 1 && g[y][x + 1]))) col = OL;
    if (col) { q.fillStyle = col; q.fillRect(x, y, 1, 1); }
  }
  return cv;
}

/* ---------- animations (offsets are in sprite pixels) ---------- */
var ACT = {
  wave:  { n: "打招呼", len: 96,  say: function (n) { return "你好呀!我是" + n + ",一起算算人生这笔账吧。"; },
           f: function (t, s) { var o = { face: "open" }; o[s || "ra"] = (t >> 3) % 2 ? "up" : "up2"; return o; } },
  cheer: { n: "开心跳", len: 72,  say: function () { return "耶!今天也要加油!"; },
           f: function (t) { var j = Math.abs(Math.sin(t / 12 * Math.PI)), a = (t >> 3) % 2;
             return { la: a ? "up" : "up2", ra: a ? "up2" : "up", face: "happy", ll: j > .3 ? "up" : "down", rl: j > .3 ? "up" : "down", dy: -j * 4.5 }; } },
  spin:  { n: "转圈", len: 54,    say: function () { return "转圈圈~"; },
           f: function (t) { return { la: "out", ra: "out", face: "open", sx: Math.cos(t / 54 * Math.PI * 4) }; } },
  dance: { n: "跳舞", len: 128,   say: function () { return "跟着节奏动起来!"; },
           f: function (t) { var b = (t >> 4) % 2;
             return { la: b ? "up" : "out", ra: b ? "out" : "up", ll: b ? "up" : "down", rl: b ? "down" : "up", face: "happy", dx: Math.sin(t / 8) * 1.5, dy: -Math.abs(Math.sin(t / 8)) * 1.5 }; } },
  bow:   { n: "鞠躬", len: 64,    say: function () { return "请多关照!"; },
           f: function (t) { var k = t < 32 ? t / 32 : (64 - t) / 32; return { face: "happy", dy: k * 2, sy: 1 - k * .1 }; } },
  kick:  { n: "踢腿", len: 56,    say: function () { return "嘿!哈!"; },
           f: function (t) { var a = (t >> 3) % 2; return { la: "out", ra: "out", face: "open", ll: a ? "kick" : "down", rl: a ? "down" : "kick" }; } },
  wink:  { n: "眨眼", len: 60,    say: function () { return "悄悄告诉你,我会帮你看清取舍。"; },
           f: function (t) { return { face: "wink", ra: (t >> 3) % 2 ? "up" : "up2" }; } }
};
function region(gx, gy) {
  if (gy < 16) return ["wink"];
  if (gy >= 22) return ["kick"];
  if (gx < 8 || gx > 14) return ["wave", gx < 10.5 ? "la" : "ra"];
  return [pick(["cheer", "spin", "dance", "bow"])];
}

/* ---------- styles + markup (inside Shadow DOM) ---------- */
var CSS = [
":host{all:initial}",
"*{box-sizing:border-box}[hidden]{display:none!important}",
".w{--bg:#F7FBFA;--ink:#17323B;--sub:#4D6B73;--line:#BFD6D3;--amber:#F2A541;--ac:#e4574c;",
" font:15px/1.5 var(--round-font,sans-serif);color:var(--ink)}",
"@media (prefers-color-scheme:dark){.w:not([data-theme='light']){--bg:#16303A;--ink:#E6F2F0;--sub:#9CBBC0;--line:#2A4A54}}",
".w[data-theme='dark']{--bg:#16303A;--ink:#E6F2F0;--sub:#9CBBC0;--line:#2A4A54}",
"button,input{font:inherit;color:inherit}",
".w[data-theme]{--bg:var(--pc-paper,#fffaf0);--ink:var(--pc-ink,#25483a);--sub:var(--pc-sub,#5d7a6c);--line:var(--pc-line,#25483a);--amber:var(--pc-accent,#2f6b52)}",
".pet{position:fixed;left:0;top:0;width:66px;height:108px;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;outline:none;will-change:transform}",
".pet.drag{cursor:grabbing}",
".pet canvas{display:block;width:66px;height:108px;image-rendering:pixelated;pointer-events:none}",
".pet-hit{position:absolute;inset:0;padding:0;border:0;background:transparent;cursor:inherit;touch-action:none}",
".pet-hit:focus-visible{outline:3px solid var(--amber);outline-offset:-6px;border-radius:14px}",
".tag{position:absolute;left:var(--tag-x,50%);top:100%;transform:translateX(-50%);margin-top:-2px;display:flex;gap:2px;align-items:center;white-space:nowrap;background:var(--bg);border:2px solid var(--line);border-radius:12px;padding:0 4px 0 8px;font-size:12px;line-height:20px;max-width:150px}",
".tag button{border:0;background:none;cursor:pointer;padding:0 2px;font-size:13px;line-height:20px;min-width:20px}",
".tag button:first-child{max-width:76px;overflow:hidden;text-overflow:ellipsis}.tag #pmove[aria-pressed=true]{color:var(--ac);font-weight:bold;background:color-mix(in srgb,var(--ac) 15%,transparent);border-radius:6px}",
".tag button:focus-visible,.launch:focus-visible,.b:focus-visible,.th:focus-visible,.sw:focus-visible,.x:focus-visible,#gc:focus-visible,#dlg:focus-visible{outline:3px solid var(--amber);outline-offset:2px}",
".psay{position:absolute;left:var(--bubble-x,50%);bottom:calc(100% - 22px);transform:translateX(-50%);width:max-content;max-width:190px;background:#fff;color:#17323B;border-radius:14px;padding:6px 10px;font-size:13px;line-height:1.4;box-shadow:0 2px 0 var(--line);pointer-events:none;text-align:center}",
".psay:after{content:'';position:absolute;left:50%;bottom:-6px;width:12px;height:12px;background:#fff;transform:translateX(-50%) rotate(45deg)}",
".heart{position:fixed;left:0;top:0;font-size:18px;color:#ff6fa5;pointer-events:none;animation:fly 1s ease-out forwards}",
"@keyframes fly{to{transform:translate(var(--hx),calc(var(--hy) - 60px));opacity:0}}",
".pet-ring{position:fixed;inset:0;pointer-events:none}.pet-ring button{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;display:grid;place-content:center;justify-items:center;gap:1px;width:54px;height:54px;padding:0;border-radius:50%;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:12px;line-height:1.1;cursor:pointer;box-shadow:0 2px 5px #0004}",
".pet-ring button span{font:19px/1.1 system-ui}.pet-ring button:hover,.pet-ring button:focus-visible{border-color:var(--amber);outline:2px solid var(--amber);outline-offset:1px}",
".pet-ring.compact{inset:auto 4px;display:flex;justify-content:center;gap:4px;flex-wrap:wrap}.pet-ring.compact button{position:static;transform:none}",
".launch{position:fixed;right:16px;bottom:calc(16px + var(--bottom-inset,0px));width:48px;height:48px;border-radius:50%;border:2px solid var(--line);background:var(--bg);font-size:22px;cursor:pointer;box-shadow:0 2px 8px #0003}",
".ov{position:fixed;inset:0;background:rgba(10,25,30,.55);display:flex;align-items:center;justify-content:center;padding:12px;padding-top:max(12px,env(safe-area-inset-top));padding-bottom:max(12px,env(safe-area-inset-bottom));overscroll-behavior:contain}",
".home{background:var(--bg);border-radius:24px;border:2px solid var(--line);width:100%;max-width:1100px;max-height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;padding:18px;outline:none;box-shadow:0 24px 80px #10252e33}",
"header{flex:0 0 auto;display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}.home-title{margin:0;font-size:21px;line-height:1.3;font-weight:750}.home-note{margin:0 0 10px;color:var(--sub);font-size:13px}",
".nl{display:flex;align-items:center;gap:8px;flex:1;min-width:0}.nl span{color:var(--sub);white-space:nowrap}",
"#nm{flex:1;min-width:0;height:40px;border-radius:12px;border:2px solid var(--line);background:transparent;padding:0 12px;font-size:16px;font-weight:600}",
"#nm:focus-visible{outline:3px solid var(--amber);outline-offset:1px}",
".saved{color:var(--sub);font-size:12px;white-space:nowrap}",
".x{width:44px;height:44px;border-radius:12px;border:2px solid var(--line);background:transparent;cursor:pointer;font-size:16px}",
".cols{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:18px;overflow:hidden}.cols>section{min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;padding-right:4px}",
"@media(max-width:720px) and (orientation:portrait), (max-width:560px){.home{display:block;overflow:auto;padding:12px}.cols{grid-template-columns:1fr;overflow:visible}.cols>section{overflow:visible;padding:0}.saved{display:none}.home-title{flex-basis:100%;font-size:18px}}",
"@media(max-height:480px) and (orientation:landscape){.home{padding:10px;border-radius:16px}header{margin-bottom:6px}.home-title{font-size:16px}.cols{gap:10px}.saved{display:none}}",
"#gc{display:block;width:100%;height:auto;aspect-ratio:16/9;image-rendering:pixelated;border-radius:14px;border:2px solid var(--line);touch-action:none;cursor:pointer}",
".hud{display:flex;justify-content:space-between;margin:10px 0 4px}",
".mode-switch{flex:0 0 auto;display:flex;gap:5px;background:color-mix(in srgb,var(--line) 45%,transparent);border:1px solid var(--line);border-radius:13px;padding:4px;margin-bottom:14px}.mode-switch button{flex:1;min-height:38px;border:1px solid transparent;border-radius:9px;background:transparent;cursor:pointer;font-weight:650}.mode-switch button[aria-pressed='true']{background:var(--bg);border-color:var(--line);box-shadow:0 2px 5px #0001}.mode-switch button:focus-visible{outline:3px solid var(--amber)}.play-copy{padding:16px;border:1px solid var(--line);border-radius:16px;background:color-mix(in srgb,var(--bg) 90%,var(--ac))}.play-copy h3{font-size:20px;color:var(--ink);margin:0 0 8px}.play-copy p{color:var(--sub);margin:0 0 12px}.play-copy .b{width:100%}.home[data-mode='play'] .cols{grid-template-columns:minmax(0,1.6fr) minmax(0,.75fr)}@media(max-width:720px) and (orientation:portrait), (max-width:560px){.home[data-mode='play'] .cols{grid-template-columns:1fr}.mode-switch{margin-bottom:10px}}@media(max-height:480px) and (orientation:landscape){.mode-switch{margin-bottom:6px}.mode-switch button{min-height:30px;font-size:13px}.play-copy{padding:10px}}",
".scenery-head{display:flex;align-items:center;gap:6px;margin:12px 0 6px}.scenery-head h3{flex:1;margin:0;color:var(--ink);font-size:14px}.scenery-arrow{border:1px solid var(--line);background:var(--bg);border-radius:10px;width:36px;height:36px;cursor:pointer}.scenery-rail{display:flex;overflow-x:auto;gap:8px;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;padding:3px 2px 9px;scrollbar-width:thin}.scenery-card{flex:0 0 122px;scroll-snap-align:start;border:2px solid var(--line);background:var(--bg);border-radius:12px;padding:5px;cursor:pointer;font-size:12px;color:var(--ink)}.scenery-card canvas{display:block;width:100%;height:auto;image-rendering:pixelated;border-radius:6px;margin-bottom:5px}.scenery-card[aria-pressed=true]{border-color:var(--ac);background:color-mix(in srgb,var(--bg) 85%,var(--ac))}.scenery-card:focus-visible,.scenery-arrow:focus-visible{outline:2px solid var(--amber);outline-offset:1px}.scenery-label{font-size:12px;color:var(--sub);margin:0 0 10px}",
".missions-intro{background:color-mix(in srgb,var(--bg) 86%,var(--ac));border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:12px}.missions-intro h3{font-size:20px;color:var(--ink);margin:0 0 8px}.missions-intro p{margin:0;color:var(--sub);font-size:13px}.mission-row{display:flex;align-items:flex-start;gap:12px;padding:13px 0;border-bottom:1px solid var(--line)}.mission-icon{width:30px;height:30px;flex:none;display:grid;place-items:center;border:1px solid var(--line);border-radius:10px;color:var(--sub)}.mission-row.done .mission-icon{border-color:var(--ac);color:var(--ac)}.mission-copy{flex:1;min-width:0}.mission-copy strong{display:block;color:var(--ink);font-size:14px}.mission-copy small{display:block;color:var(--sub);font-size:12px;margin-top:4px;line-height:1.45}.mission-reward{color:var(--ink);white-space:nowrap;font-size:13px;font-weight:700}.mission-row.done .mission-reward{color:var(--sub)}.mission-footer{font-size:12px;color:var(--sub);line-height:1.6}.mode-switch button{min-width:0;overflow-wrap:anywhere}@media(max-width:560px){.mode-switch button{font-size:12px;padding:6px 3px}}",
".bar{height:10px;border-radius:9px;background:var(--line);overflow:hidden;margin:4px 0 8px}.bar div{height:100%;width:0;background:var(--ac);transition:width .25s}",
".gsay{min-height:24px;color:var(--sub);font-size:14px;margin-bottom:6px}",
".row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}",
".b{min-height:44px;padding:4px 14px;border-radius:14px;border:2px solid var(--line);background:transparent;cursor:pointer}",
".b[aria-pressed='true']{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 16%,transparent)}",
".pad .b{flex:1;font-size:20px}",
"h3{font-size:13px;color:var(--sub);margin:14px 0 6px;font-weight:600}h3:first-child{margin-top:0}",
".roster,.wardrobe{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
".th{border:2px solid var(--line);background:transparent;border-radius:14px;padding:6px 4px 4px;text-align:center;font-size:13px;cursor:pointer}",
".th[aria-pressed='true']{border-color:var(--ac)}.th canvas{width:min(100%,66px);height:auto;aspect-ratio:22/28;image-rendering:pixelated;display:block;margin:0 auto}.th{min-width:0;overflow-wrap:anywhere}.wardrobe .th{padding:6px 3px}",
".sw{width:44px;height:44px;border-radius:12px;border:3px solid var(--line);cursor:pointer}.sw[aria-pressed='true']{border-color:var(--ink)}",
".un{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:8px 0 0;padding:0;list-style:none;font-size:13px}",
".un li{border:2px dashed var(--line);border-radius:12px;padding:4px 10px;color:var(--sub)}.un li.on{border-style:solid;border-color:var(--ac);color:var(--ink)}",
".chk{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:10px}.chk input{width:22px;height:22px}",
"@media(prefers-reduced-motion:reduce){.heart{animation-duration:.01s}}"
].join("\n");

var HTML = [
'<div class="w" id="w">',
' <div class="pet" id="pet">',
'  <div class="psay" id="psay" hidden></div>',
'  <canvas id="pc" width="66" height="108"></canvas><button type="button" class="pet-hit" id="pet-hit" aria-controls="pet-ring" aria-expanded="false"></button>',
'  <div class="tag"><button id="ptag" aria-controls="pet-ring" aria-expanded="false"></button><button id="pmove" aria-label="切换全图循环模式" title="切换活动模式">↻</button></div>',
' </div>',
' <div class="pet-ring" id="pet-ring" role="group" aria-label="宠物功能" hidden></div>',
' <button class="launch" id="lc" hidden aria-label="打开小人的家">🐾</button>',
' <div class="ov" id="ov" hidden>',
'  <div class="home" id="dlg" role="dialog" aria-modal="true" aria-labelledby="home-title" tabindex="-1">',
'   <header>',
'    <h2 class="home-title" id="home-title">宠物之家</h2>',
'    <label class="nl"><span id="ttl">名字</span><input id="nm" maxlength="12" autocomplete="off" placeholder="给她起个名字"></label>',
'    <span class="saved" id="sv" aria-live="polite">已自动保存</span>',
'    <button class="x" id="cl" aria-label="关闭">✕</button>',
'   </header>',
'   <div class="mode-switch" role="group" aria-label="宠物之家模式"><button id="mode-home" aria-pressed="true">🏠 Home · 我的家</button><button id="mode-play" aria-pressed="false">🎮 Play · 湾区大冒险</button><button id="mode-missions" aria-pressed="false">⭐ Quest · 成长任务</button><button id="mode-wallet" aria-pressed="false">成长钱包 / 商店</button></div>',
'   <div class="cols">',
'    <section aria-label="宠物互动与游戏">',
'     <p class="home-note" id="scene-note">在家陪桥桥玩耍，右侧可以换装和自定义角色。</p>',
'     <canvas id="gc" width="320" height="180" tabindex="0" role="img" aria-label="小人的家,点击画面或按方向键移动,收集金币"></canvas>',
'     <div class="hud"><b id="lv"></b><span id="pts"></span></div>',
'     <div class="bar" id="bar" role="progressbar" aria-label="下一级配饰解锁进度" aria-valuemin="0" aria-valuemax="5"><div id="fill"></div></div>',
'     <div class="gsay" id="gsay" aria-live="polite"></div>',
'     <div class="row" id="acts"></div>',
'     <div class="row pad"><button class="b" id="bl" aria-label="向左走">◀</button><button class="b" id="br" aria-label="向右走">▶</button></div>',
'     <ul class="un" id="un"></ul>',
'    </section>',
'    <section aria-label="宠物衣柜与造型" id="closet">',
'     <h3>衣柜 · 三套湾区主题服装</h3><p class="home-note">换装会同时改变房间主题，不会修改你的人生决策。</p><div class="wardrobe" id="paths"></div>',
'     <h3>选一个小人</h3><div class="roster" id="roster"></div>',
'     <h3>发型</h3><div class="row" id="hs"></div>',
'     <h3>刘海</h3><div class="row" id="bg"></div>',
'     <h3>发色</h3><div class="row" id="hc"></div>',
'     <h3>肤色</h3><div class="row" id="sk"></div>',
'     <div class="row"><button class="b" id="rnd">随机一个</button></div>',
'     <h3>桌面活动模式</h3><div class="row" role="group" aria-label="桌面活动模式"><button class="b" id="move-quiet" aria-pressed="true">静默模式</button><button class="b" id="move-loop" aria-pressed="false">↻ 全图循环</button></div>',
'     <p class="home-note">静默模式保持原来的底部活动；全图循环沿屏幕边缘慢慢走一圈，再继续下一圈。</p>',
'     <label class="chk"><input type="checkbox" id="pon"><span>在页面上显示她(可以拖动)</span></label>',
'    </section>',
'    <section id="wallet" aria-label="成长钱包" hidden><h3>成长钱包</h3><p id="wallet-balance" aria-live="polite"></p><p id="wallet-status" role="status"></p><button class="b" id="wallet-refresh">刷新余额</button><h3>金币商店</h3><div id="wallet-items"></div><h3>最近金币记录</h3><div id="wallet-history"></div><p class="home-note">账户金币仅供站内装扮，不可兑换现金。小游戏积分与账户金币分开。</p></section>',
'    <section id="missions" aria-label="成长任务" hidden>',
'     <div class="missions-intro"><h3>和你一起成长</h3><p id="mission-status" aria-live="polite"></p><div class="bar" id="mission-progress" role="progressbar" aria-label="成长任务完成数" aria-valuemin="0" aria-valuemax="4"><div id="mission-fill"></div></div></div>',
'     <div id="mission-list"></div><p class="mission-footer" id="mission-note"></p><button class="b" id="mission-go">前往我的决策 ↗</button>',
'    </section>',
'    <section id="play-info" aria-label="游戏说明" hidden>',
'     <div class="play-copy"><h3>湾区大冒险</h3><p>选择喜欢的城市风景，和桥桥一起收集金币。</p><div class="scenery-head"><h3>切换城市背景</h3><button class="scenery-arrow" id="scenery-prev" aria-label="上一个背景">‹</button><button class="scenery-arrow" id="scenery-next" aria-label="下一个背景">›</button></div><div class="scenery-rail" id="scenery-rail" role="group" aria-label="城市背景，左右滑动浏览"></div><p class="scenery-label" id="scenery-label" aria-live="polite"></p><p>点击桥面，或使用左右方向键、A / D、画面下方的方向按钮移动。</p><p>小游戏收集物仅作为游戏积分，不计入成长钱包。</p><button class="b" id="back-home">返回我的家 · 换装</button></div>',
'    </section>',
'   </div>',
'  </div>',
' </div>',
'</div>'
].join("\n");

/* ---------- mount ---------- */
function mount(opts) {
  if (window.__lbpInstance) window.__lbpInstance.destroy();
  var o = Object.assign({ path: "hk", defaultName: "桥桥", storageKey: "lifebridge-pet-v1", parent: document.body, theme: "auto", wander: true, onEvent: null }, opts || {});
  var SCENES=o.scenery?.scenes||[{id:"bay",name:"港珠澳大桥",note:"跨海大桥"}];
  function sceneFor(id){return SCENES.find(function(s){return s.id===id;})||SCENES[0];}
  var WLT=null,walletBusy=false,walletError="";
  var S = { name: o.defaultName, cfg: Object.assign({}, ROSTER[0]), path: validPath(o.path) ? o.path : "hk", pts: 0, xr: 0.85, petOn: true, movement: "quiet", scenery: "bay" };

  function cleanName(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 12); }
  function loadState() {
  try {
    var s = JSON.parse(localStorage.getItem(o.storageKey) || "{}");
    if (typeof s.name === "string" && cleanName(s.name)) S.name = cleanName(s.name);
    if (s.cfg && HS.some(function (a) { return a[0] === s.cfg.hs; }) && BG.some(function (a) { return a[0] === s.cfg.bg; }) && HC.indexOf(s.cfg.hc) > -1 && SK.indexOf(s.cfg.sk) > -1) S.cfg = { n: String(s.cfg.n || "").slice(0, 8), hs: s.cfg.hs, bg: s.cfg.bg, hc: s.cfg.hc, sk: s.cfg.sk };
    if (validPath(s.path)) S.path = s.path;
    if (Number.isSafeInteger(s.pts) && s.pts >= 0) S.pts = s.pts;
    if (typeof s.xr === "number" && s.xr >= 0 && s.xr <= 1) S.xr = s.xr;
    if (typeof s.petOn === "boolean") S.petOn = s.petOn;
    S.movement = s.movement === "loop" ? "loop" : "quiet";
    S.scenery=sceneFor(s.scenery).id;
  } catch (e) {}
  }
  loadState();
  function save() {
    var ok = true;
    try { localStorage.setItem(o.storageKey, JSON.stringify(S)); } catch (e) { ok = false; }
    var el = $("sv"); if (el) { el.textContent = ok ? "已自动保存" : "无法保存，仅本次有效"; }
  }
  var MISSIONS = [
    {id:"profile",title:"建立人生档案",detail:"成功保存个人档案",reward:3},
    {id:"compare",title:"探索三种人生",detail:"成功完成三路径预算计算",reward:5},
    {id:"policy",title:"核对官方原文",detail:"打开官方政策链接后，自行确认已阅读核对",reward:4},
    {id:"action",title:"制定并落实行动清单",detail:"在决策情报中完成一组行动清单并确认",reward:3}
  ];
  function missionKey(id){return o.storageKey+":mission:"+id;}
  var missionFlags=Object.create(null);
  function readMissions(){if(!o.missionsEnabled)return;MISSIONS.forEach(function(m){try{missionFlags[m.id]=localStorage.getItem(missionKey(m.id))==="1";}catch(e){missionFlags[m.id]=false;}});}
  readMissions();
  function missionDone(id){return !!o.missionsEnabled&&missionFlags[id]===true;}
  function missionPoints(){return MISSIONS.reduce(function(n,m){return n+(missionDone(m.id)?m.reward:0);},0);}
  function totalPoints(){return Math.min(Number.MAX_SAFE_INTEGER,S.pts+missionPoints());}
  function lvl() { return Math.min(5, Math.floor(totalPoints() / 5) + 1); }
  function completeMission(id){
    if(o.accountWallet){if(id==='profile')loadWallet();return false;}
    var mission=MISSIONS.find(function(m){return m.id===id;});
    if(!o.missionsEnabled||!mission)return false;
    readMissions();if(missionDone(id))return false;
    try{localStorage.setItem(missionKey(id),"1");readMissions();if(!missionDone(id))return false;}catch(e){return false;}
    refreshUI(); renderMissions();
    if(homeOpen){$("gsay").textContent="任务完成！+"+mission.reward+" 金币";play("cheer","ra",G);}
    else{say("任务完成！+"+mission.reward+" 金币",4200);play("cheer","ra");}
    emit("mission",{id:id,reward:mission.reward,points:totalPoints(),level:lvl()});
    return true;
  }
  function renderMissions(){
    if(o.accountWallet){renderWalletMissions();return;}
    var list=$("mission-list"), count=0;list.textContent="";
    MISSIONS.forEach(function(m){
      var done=missionDone(m.id);if(done)count++;
      var row=mk(list,"div","mission-row"+(done?" done":""));
      mk(row,"span","mission-icon",done?"✓":"○").setAttribute("aria-hidden","true");
      var copy=mk(row,"div","mission-copy");mk(copy,"strong","",m.title);mk(copy,"small","",m.detail);
      mk(row,"span","mission-reward",done?"已获 "+m.reward:"+"+m.reward+" 金币");
    });
    $("mission-status").textContent=o.missionsEnabled?count+" / "+MISSIONS.length+" 已完成 · 已获得 "+missionPoints()+" 任务金币":"登录后开启专属成长任务";
    $("mission-fill").style.width=(count/MISSIONS.length*100)+"%";
    $("mission-progress").setAttribute("aria-valuenow",count);
    $("mission-note").textContent="任务金币与小游戏金币共用；每项在此浏览器的同一账号只奖励一次。政策与行动为本人确认，不代表平台已核验。";
    $("mission-go").textContent=o.missionsEnabled?"前往我的决策 ↗":"登录开启任务 ↗";
  }
  function emit(type, data) {
    try { if (o.onEvent) o.onEvent(type, data); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("lifebridge-pet", { detail: { type: type, data: data } })); } catch (e) {}
  }

  var host = document.createElement("div");
  host.setAttribute("data-lifebridge-pet", "");
  host.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:9000";
  var sr = host.attachShadow({ mode: "open" });
  sr.innerHTML = "<style>" + CSS + "</style>" + HTML;
  o.parent.appendChild(host);
  function $(id) { return sr.getElementById(id); }
  var wrap = $("w"), pet = $("pet"), pc = $("pc").getContext("2d"), gc = $("gc"), ov = $("ov"), dlg = $("dlg");
  function setTheme(theme) {
    if (theme === "light" || theme === "dark") wrap.setAttribute("data-theme", theme);
    else wrap.removeAttribute("data-theme");
  }
  setTheme(o.theme);

  /* sprite cache */
  var cache = {}, cacheKey = "";
  function frame(ps) {
    var ck = JSON.stringify([S.cfg, S.path, lvl(),WLT?.equipped]);
    if (ck !== cacheKey) { cache = {}; cacheKey = ck; }
    var k = [ps.la, ps.ra, ps.ll, ps.rl, ps.face].join();
    return cache[k] || (cache[k] = sprite(S.cfg, S.path, lvl(), ps,o.accountWallet?(WLT?.equipped||null):undefined));
  }
  function draw(c, ps, x, base, sc, dir, q) {
    var sx0 = q.sx == null ? 1 : q.sx, sx = (sx0 < 0 ? -1 : 1) * Math.max(0.1, Math.abs(sx0));
    c.save(); c.translate(x + (q.dx || 0) * sc, base + (q.dy || 0) * sc); c.scale(dir * sx, q.sy || 1);
    c.imageSmoothingEnabled = false; c.drawImage(frame(ps), -W * sc / 2, -27 * sc, W * sc, H * sc); c.restore();
  }
  var fr = 0;
  function pose(A, walking) {
    var ps = {}, q = {};
    if (A.act) {
      var a = ACT[A.act.k]; q = a.f(A.act.t, A.act.s); ps = q;
      if ((A.act.k === "wink" || A.act.k === "cheer" || A.act.k === "dance") && A.act.t % 24 === 0 && A.heart) A.heart();
      A.act.t++; if (A.act.t >= a.len) A.act = null;
    } else {
      if (walking) { var st = (fr >> 3) % 2; ps.ll = st ? "up" : "down"; ps.rl = st ? "down" : "up"; q.dy = st ? -0.5 : 0; }
      else q.dy = (fr >> 5) % 2 ? -0.5 : 0;
      ps.face = fr % 180 < 7 ? "blink" : "smile";
    }
    return [ps, q];
  }

  /* ---- speech ---- */
  var sayT;
  function say(text, ms) {
    text = String(text == null ? "" : text).slice(0, 80);
    if (homeOpen) { $("gsay").textContent = text; return; }
    var b = $("psay"); b.textContent = text; b.hidden = false;
    clearTimeout(sayT); sayT = setTimeout(function () { b.hidden = true; }, ms || 3200);
  }
  function play(k, side, A) {
    if (!Object.prototype.hasOwnProperty.call(ACT, k)) return;
    if(o.accountWallet&&["dance","wink"].includes(k)&&!WLT?.owned.includes(k)){say("该动作可在成长钱包解锁");return;}
    A = A || (homeOpen ? G : P); A.act = { k: k, t: 0, s: side };
    say(ACT[k].say(S.name));
  }

  /* ---- desktop pet ---- */
  var EH = 132, PW = 66, bottomInset = 0, suspended = false;
  var P = { x: 0, y: 0, vy: 0, dir: -1, mode: "idle", tx: 0, wait: 90, act: null };
  function floorY() { return Math.max(0, window.innerHeight - EH - 2 - bottomInset); }
  function maxX() { return Math.max(0, window.innerWidth - PW); }
  P.x = S.xr * maxX(); P.y = floorY();
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Rounded rectangular orbit, with a constant distance travelled per second.
  var orbitPhase = 0, orbitLast = 0, orbitJoined = false, orbitLap = -1, orbitPause = 0;
  function orbitBounds() {
    var x0 = Math.min(20, maxX()/2), x1 = Math.max(x0,maxX()-20);
    var y1 = floorY(), y0 = Math.min(y1,84);
    var w=x1-x0,h=y1-y0,rad=Math.min(48,w/2,h/2);
    return {x0:x0,x1:x1,y0:y0,y1:y1,w:w,h:h,r:rad,len:2*(w+h-4*rad)+2*Math.PI*rad};
  }
  function orbitPoint(b,d) {
    if (b.len<1) return {x:b.x0,y:b.y1};
    d=((d%b.len)+b.len)%b.len;
    var r=b.r, arc=Math.PI*r/2, seg=[b.w-2*r,arc,b.h-2*r,arc,b.w-2*r,arc,b.h-2*r,arc];
    var i=0;while(i<7 && d>=seg[i]){d-=seg[i];i++;}
    var t=arc ? d/arc*Math.PI/2:0;
    switch(i){
      case 0:return{x:b.x0+r+d,y:b.y0};
      case 1:return{x:b.x1-r+r*Math.sin(t),y:b.y0+r-r*Math.cos(t)};
      case 2:return{x:b.x1,y:b.y0+r+d};
      case 3:return{x:b.x1-r+r*Math.cos(t),y:b.y1-r+r*Math.sin(t)};
      case 4:return{x:b.x1-r-d,y:b.y1};
      case 5:return{x:b.x0+r-r*Math.sin(t),y:b.y1-r+r*Math.cos(t)};
      case 6:return{x:b.x0,y:b.y1-r-d};
      default:return{x:b.x0+r-r*Math.cos(t),y:b.y0+r-r*Math.sin(t)};
    }
  }
  function resetOrbit(){orbitJoined=false;orbitLast=0;orbitLap=-1;orbitPause=0;}
  function syncMovement(){
    var loop=S.movement==="loop";
    $("pmove").setAttribute("aria-pressed",loop);
    $("pmove").setAttribute("aria-label",loop?"切换静默模式":"切换全图循环模式");
    $("pmove").title=loop?"正在全图循环，点击切换静默":"静默模式，点击开始全图循环";
    $("move-quiet").setAttribute("aria-pressed",!loop);
    $("move-loop").setAttribute("aria-pressed",loop);
  }
  function setMovement(mode){
    if(mode!=="quiet"&&mode!=="loop")return;
    if(S.movement===mode)return;
    S.movement=mode;resetOrbit();
    if(!dg){P.mode=mode==="quiet"?"fall":"idle";P.vy=0;P.wait=90;}
    syncMovement();save();emit("movement",{mode:mode});
    say(mode==="loop"?"出发！绕屏幕散个步~":"回来安静陪你啦！");
  }
  function orbitStep(){
    var b=orbitBounds(),now=performance.now(),dt=orbitLast?Math.min(.05,(now-orbitLast)/1000):0;
    orbitLast=now;
    if(!orbitJoined){
      var best=Infinity;
      for(var i=0;i<96;i++){
        var d=b.len*i/96,p=orbitPoint(b,d),dist=Math.hypot(p.x-P.x,p.y-P.y);
        if(dist<best){best=dist;orbitPhase=d;}
      }
      orbitJoined=true;orbitLap=Math.floor(orbitPhase/Math.max(1,b.len));
    }
    if(P.act||dg)return false;
    if(orbitPause>0){orbitPause=Math.max(0,orbitPause-dt);return false;}
    var p=orbitPoint(b,orbitPhase),dx=p.x-P.x,dy=p.y-P.y,dist=Math.hypot(dx,dy),step=70*dt;
    if(dist>step && dist>0){
      P.x+=dx/dist*step;P.y+=dy/dist*step;
    }else{
      P.x=p.x;P.y=p.y;orbitPhase+=step;
      var lap=Math.floor(orbitPhase/Math.max(1,b.len));
      if(b.len>1&&lap!==orbitLap){orbitLap=lap;orbitPause=.75;play("cheer","ra",P);}
    }
    if(Math.abs(dx)>.2)P.dir=dx>0?1:-1;
    return b.len>1;
  }
  P.heart = function () {
    var h = document.createElement("span"); h.className = "heart"; h.textContent = "\u2665";
    h.style.left = (P.x + 40) + "px"; h.style.top = (P.y + 10) + "px";
    h.style.setProperty("--hx", "0px"); h.style.setProperty("--hy", "0px");
    wrap.appendChild(h); setTimeout(function () { h.remove(); }, 1000);
  };
  var ring = $("pet-ring"), hit = $("pet-hit"), opener = null;
  var shortcuts = [
    ["home","🪴","我的家","我的家"], ["play","🎮","大冒险","湾区大冒险"],
    ["missions","⭐","任务","成长任务"], ["wallet","👛","钱包","成长钱包"],
    ["relax","🫧","解压角","乔乔解压角"]
  ];
  shortcuts.forEach(function ([mode, icon, label, name]) {
    if (mode === "relax" && !o.onRelaxNavigate) return;
    var button = mk(ring, "button");
    mk(button, "span", "", icon).setAttribute("aria-hidden", "true");
    button.append(label);
    button.setAttribute("aria-label", name);
    button.title = name;
    button.onclick = function () {
      if (mode === "relax") { closeRing(); o.onRelaxNavigate(); }
      else openHome(mode);
    };
  });

  // Try a full circle first. At the edges use the longest visible arc.
  function layoutRing() {
    if (ring.hidden) return;
    var rect = pet.getBoundingClientRect(), tag = $("ptag").parentElement.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var count = ring.children.length, limitY = window.innerHeight - bottomInset;
    var positions;
    function fits(p) {
      return p.x >= 32 && p.x <= window.innerWidth - 32 && p.y >= 32 && p.y <= limitY - 32 &&
        (p.x < tag.left - 30 || p.x > tag.right + 30 || p.y < tag.top - 30 || p.y > tag.bottom + 30);
    }
    for (var radius = 98; radius <= 194; radius += 16) {
      var circle = Array.from({length:60}, function (_, i) {
        var a = Math.PI * (i / 30 - 0.5);
        return {x:cx + radius * Math.cos(a), y:cy + radius * Math.sin(a)};
      });
      positions = Array.from(ring.children, (_, i) => circle[Math.floor(i * 60 / count)]);
      if (positions.every(fits)) break;
      var longest = [], run = [];
      for (var point of circle.concat(circle)) {
        if (fits(point)) {
          run.push(point);
          if (run.length > longest.length) longest = run.slice();
        } else run = [];
      }
      positions = Array.from(ring.children, (_, i) => longest[Math.round(i * (longest.length - 1) / (count - 1))]);
      if (positions.every((p, i) => p && positions.slice(0,i).every(q => Math.hypot(p.x-q.x,p.y-q.y) >= 62))) break;
      positions = null;
    }
    ring.classList.toggle("compact", !positions);
    ring.style.top = !positions && cy >= limitY / 2 ? "8px" : "";
    ring.style.bottom = !positions && cy < limitY / 2 ? (bottomInset + 8) + "px" : "";
    if (positions) positions.forEach(function (p, i) {
      ring.children[i].style.left = p.x + "px";
      ring.children[i].style.top = p.y + "px";
    });
  }
  function closeRing() {
    ring.hidden = true;
    hit.setAttribute("aria-expanded","false");
    $("ptag").setAttribute("aria-expanded","false");
  }
  function toggleRing(e) {
    if (!ring.hidden) { closeRing(); return; }
    opener = e.currentTarget;
    ring.hidden = false;
    $("psay").hidden = true;
    hit.setAttribute("aria-expanded","true");
    $("ptag").setAttribute("aria-expanded","true");
    layoutRing();
    if (!e.detail) ring.firstElementChild.focus();
  }
  function dismissRing(e) {
    if (!ring.hidden && !e.composedPath().includes(pet) && !e.composedPath().includes(ring)) closeRing();
  }
  document.addEventListener("pointerdown", dismissRing, true);
  document.addEventListener("focusin", dismissRing, true);
  var dg = null, hovered = false, pressedPointer = null, suppressClick = false;
  pet.addEventListener("pointerenter", e => { hovered = e.pointerType === "mouse" || e.pointerType === "pen"; });
  pet.addEventListener("pointerleave", () => { hovered = false; });
  pet.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary || e.button !== 0) return;
    pressedPointer = e.pointerId;
    if (e.target !== hit) { e.target.setPointerCapture(e.pointerId); return; }
    suppressClick = false;
    hit.setPointerCapture(e.pointerId);
    dg = { sx: e.clientX, sy: e.clientY, ox: e.clientX - P.x, oy: e.clientY - P.y, moved: false };
  });
  pet.addEventListener("pointermove", function (e) {
    if (!dg || e.pointerId !== pressedPointer) return;
    if (!dg.moved && Math.hypot(e.clientX - dg.sx, e.clientY - dg.sy) > 5) { closeRing(); dg.moved = true; P.mode = "drag"; P.act = null; pet.classList.add("drag"); say("哇,飞起来啦!", 1500); }
    if (dg.moved) { P.x = clamp(e.clientX - dg.ox, 0, maxX()); P.y = clamp(e.clientY - dg.oy, 0, floorY()); }
  });
  function release(e, cancelled) {
    if (pressedPointer !== e.pointerId) return;
    pressedPointer = null;
    if (!dg) return; var d = dg; dg = null; pet.classList.remove("drag");
    if (d.moved) { suppressClick = true; resetOrbit(); P.mode = S.movement === "loop" && !reduce ? "idle" : "fall"; P.vy = 0; S.xr = maxX() ? P.x / maxX() : 0; save(); return; }
    if (cancelled) suppressClick = true;
  }
  pet.addEventListener("pointerup", function (e) { release(e, false); });
  pet.addEventListener("pointercancel", function (e) { release(e, true); });
  pet.addEventListener("lostpointercapture", function (e) { release(e, true); });
  pet.addEventListener("keydown", function (e) {
    if (e.target !== hit) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      closeRing();
      e.preventDefault(); P.dir = e.key === "ArrowLeft" ? -1 : 1; P.x = clamp(P.x + P.dir * 24, 0, maxX()); S.xr = maxX() ? P.x / maxX() : 0; save();
    }
  });
  hit.onclick = function (e) { if (!e.detail || !suppressClick) toggleRing(e); };
  $("ptag").onclick = toggleRing;
  $("pmove").onclick = function () { closeRing(); setMovement(S.movement === "loop" ? "quiet" : "loop"); };
  $("move-quiet").onclick = function () { setMovement("quiet"); };
  $("move-loop").onclick = function () { setMovement("loop"); };
  $("lc").onclick = function () { openHome(); };

  function petStep() {
    var fl = floorY(), ps, q, walking = false;
    if (P.mode === "drag") {
      var t = (fr >> 3) % 2; ps = { la: "up", ra: t ? "up" : "up2", ll: "up", rl: "up", face: "open" }; q = {};
    } else if (hovered || pressedPointer !== null || !ring.hidden || (pet.contains(sr.activeElement) && sr.activeElement.matches(":focus-visible"))) {
      var still = pose(P, false); ps = still[0]; q = still[1]; orbitLast = 0;
    } else if (P.mode === "fall") {
      P.vy += 0.7; P.y += P.vy;
      if (P.y >= fl) { P.y = fl; if (P.vy > 6) P.vy = -P.vy * 0.35; else { P.mode = "idle"; P.wait = 90; say("呼~我站稳啦"); } }
      ps = { la: "up", ra: "up", ll: "up", rl: "up", face: "open" }; q = {};
    } else if (S.movement === "loop" && !reduce) {
      walking=orbitStep();
      var op=pose(P,walking);ps=op[0];q=op[1];
    } else {
      if (P.y !== fl) P.y = fl;
      if (P.mode === "walk") {
        walking = true; var dx = P.tx - P.x;
        if (Math.abs(dx) < 1.5) { P.mode = "idle"; P.wait = 120 + Math.random() * 200; walking = false; }
        else { P.dir = dx > 0 ? 1 : -1; P.x += P.dir * 0.9; }
      } else if (!P.act && o.wander && !reduce) {
        if (--P.wait <= 0) {
          var r = Math.random();
          if (r < 0.6) { P.mode = "walk"; P.tx = clamp(P.x + (Math.random() - 0.5) * 520, 0, maxX()); }
          else if (r < 0.85) play(pick(["wave", "cheer", "dance", "wink", "bow"]), "ra", P);
          else P.wait = 120 + Math.random() * 200;
        }
      }
      if (P.act) walking = false;
      var pq = pose(P, walking); ps = pq[0]; q = pq[1];
    }
    P.x = clamp(P.x, 0, maxX()); P.y = clamp(P.y,0,fl);
    var center = P.x + PW / 2;
    var tagMargin = Math.min(75, window.innerWidth / 2), bubbleMargin = Math.min(95, window.innerWidth / 2);
    pet.style.setProperty("--tag-x", (clamp(center, tagMargin, window.innerWidth - tagMargin) - P.x) + "px");
    pet.style.setProperty("--bubble-x", (clamp(center, bubbleMargin, window.innerWidth - bubbleMargin) - P.x) + "px");
    pet.style.transform = "translate3d(" + Math.round(P.x) + "px," + Math.round(P.y) + "px,0)";
    if (ringNeedsLayout && !ring.hidden) layoutRing();
    ringNeedsLayout = false;
    pc.clearRect(0, 0, 66, 108);
    draw(pc, ps, 33, 24 + 27 * SCP, SCP, P.dir, q);
  }
  window.addEventListener("resize", onResize);
  var ringNeedsLayout = false;
  function onResize() { ringNeedsLayout = true; resetOrbit(); if(S.movement==="loop"&&!reduce){P.x=clamp(P.x,0,maxX());P.y=clamp(P.y,0,floorY());}else{P.x=clamp(S.xr*maxX(),0,maxX());P.y=floorY();} if (P.mode === "walk") P.mode = "idle"; }
  function setBottomInset(n) {
    n = Math.max(0, Math.min(window.innerHeight, Number(n) || 0));
    if (n === bottomInset) return; bottomInset = n; ringNeedsLayout = true;
    wrap.style.setProperty("--bottom-inset", n + "px"); resetOrbit(); P.y = S.movement==="loop"&&!reduce ? clamp(P.y,0,floorY()) : floorY();
  }

  /* ---- home (room + mini-game) ---- */
  var homeOpen = false, sceneMode = "home", lastFocus = null, backgroundWasInert = false, previousOverflow = "";
  function lockBackground() {
    if (o.background && !o.background.contains(host)) { backgroundWasInert = o.background.inert; o.background.inert = true; }
    previousOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";
  }
  function unlockBackground() {
    if (o.background && !o.background.contains(host)) o.background.inert = backgroundWasInert;
    document.body.style.overflow = previousOverflow;
  }
  var G = { px: 160, tx: 160, dir: 1, coins: [], pops: [], act: null };
  G.heart = function () { G.pops.push({ x: G.px + 14, y: sceneMode === "play" ? 84 : 70, l: 45, t: "♥" }); };
  function room(c) {
    var p = PATHS[S.path], i;
    c.fillStyle = p.sky; c.fillRect(0, 0, 320, 180);
    c.fillStyle = "rgba(0,0,0,.05)"; for (i = 0; i < 320; i += 16) c.fillRect(i, 0, 8, 140);
    c.fillStyle = "#f7f3e8"; c.fillRect(206, 22, 88, 70);
    c.fillStyle = "#9fd0e0"; c.fillRect(210, 26, 80, 62);
    c.fillStyle = "#ffd36b"; c.fillRect(216, 32, 8, 8);
    c.fillStyle = "#7fa6b0"; [[212, 28, 10], [224, 40, 12], [238, 32, 10], [250, 48, 14], [266, 36, 10], [278, 42, 10]].forEach(function (b) { c.fillRect(b[0], 88 - b[1], b[2], b[1]); });
    c.fillStyle = "#f7f3e8"; c.fillRect(248, 26, 3, 62); c.fillRect(210, 56, 80, 3);
    c.fillStyle = "#fff"; c.fillRect(30, 30, 40, 30); c.fillStyle = "#cfe6ea"; c.fillRect(34, 34, 32, 22);
    c.strokeStyle = "#F2A541"; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 52); c.quadraticCurveTo(50, 30, 64, 52); c.stroke();
    c.fillStyle = "#c99a6b"; c.fillRect(0, 140, 320, 40);
    c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(0, 140, 320, 2); c.fillRect(0, 158, 320, 1); c.fillRect(0, 172, 320, 1);
    c.fillStyle = p.top; c.globalAlpha = 0.4; c.fillRect(90, 152, 140, 18); c.globalAlpha = 1;
    c.fillStyle = "#b5653a"; c.fillRect(16, 122, 22, 18);
    c.fillStyle = "#3a8f5a"; c.fillRect(24, 100, 6, 22); c.fillRect(16, 108, 8, 6); c.fillRect(30, 106, 8, 8);
  }
  // Bridge scenery adapted directly from 像素桥桥 · LifeBridge.html.
  var sceneOffset=0,previousSceneX=160;
  function bridge(c) {
    if(!reduce)sceneOffset+=(G.px-previousSceneX)*.7;
    previousSceneX=G.px;
    if(o.scenery?.drawScene){o.scenery.drawScene(c,S.scenery,reduce?0:sceneOffset,reduce?0:(fr>>3));return;}
    var p = PATHS[S.path], gr = c.createLinearGradient(0, 0, 0, 150);
    gr.addColorStop(0, p.sky); gr.addColorStop(1, "#f7f3e8"); c.fillStyle = gr; c.fillRect(0, 0, 320, 180);
    var hs = [40,70,52,90,60,78,46], i;
    c.fillStyle = "#8fb0b8"; for (i=0;i<7;i++) c.fillRect(i*14,140-hs[i],12,hs[i]);
    c.fillStyle = "#9cc2b8"; for (i=0;i<7;i++) c.fillRect(226+i*14,140-hs[6-i]*.8,12,hs[6-i]*.8);
    c.fillStyle = "#5fa3b8"; c.fillRect(0,148,320,32);
    c.fillStyle = "#7bbccf"; for (i=0;i<16;i++) c.fillRect(i*22+(fr>>4)%22,160+(i%3)*6,10,2);
    c.strokeStyle = "#F2A541"; c.lineWidth = 3; c.beginPath(); c.moveTo(10,142); c.quadraticCurveTo(160,20,310,142); c.stroke();
    c.lineWidth=1; for (var X=30;X<=290;X+=20) {
      var t=(X-10)/300,y=(1-t)*(1-t)*142+2*(1-t)*t*20+t*t*142;
      c.beginPath(); c.moveTo(X,y); c.lineTo(X,142); c.stroke();
    }
    c.fillStyle = "#0F3D4C"; c.fillRect(0,142,320,8);
  }
  function syncScenery(){
    var rail=$("scenery-rail");if(!rail)return;
    Array.prototype.forEach.call(rail.children,function(b){b.setAttribute("aria-pressed",b.dataset.scene===S.scenery);});
    var s=sceneFor(S.scenery);$("scenery-label").textContent=s.name+" · "+s.note;
    if(sceneMode==="play")gc.setAttribute("aria-label",S.name+"的湾区大冒险，"+s.name+"背景，点击桥面或方向键收集金币");
  }
  function setScenery(id){if(!SCENES.some(function(s){return s.id===id;}))return false;
    if(S.scenery!==id){S.scenery=id;sceneOffset=0;previousSceneX=G.px;save();emit("scenery",{id:id});}
    syncScenery();return true;
  }
  SCENES.forEach(function(s){
    var b=mk($("scenery-rail"),"button","scenery-card");b.type="button";b.dataset.scene=s.id;
    var cv=mk(b,"canvas");cv.width=320;cv.height=180;cv.setAttribute("aria-hidden","true");
    if(o.scenery?.drawScene)o.scenery.drawScene(cv.getContext("2d"),s.id,0,0);else bridge(cv.getContext("2d"));
    mk(b,"span","",s.name);b.onclick=function(){setScenery(s.id);b.scrollIntoView({block:"nearest",inline:"nearest",behavior:reduce?"instant":"smooth"});};
  });
  function cycleScene(delta){var i=SCENES.findIndex(function(s){return s.id===S.scenery;});var j=(i+delta+SCENES.length)%SCENES.length;setScenery(SCENES[j].id);$("scenery-rail").children[j].scrollIntoView({block:"nearest",inline:"nearest"});}
  $("scenery-prev").onclick=function(){cycleScene(-1);};
  $("scenery-next").onclick=function(){cycleScene(1);};
  function setMode(mode) {
    if (mode !== "home" && mode !== "play" && mode !== "missions" && mode !== "wallet") return;
    if (sceneMode !== mode) { G.px=G.tx=160; G.dir=1; G.act=null; G.coins=[]; G.pops=[]; }
    sceneMode=mode;previousSceneX=G.px;
    var playing=mode==="play";
    dlg.setAttribute("data-mode",mode);
    var missions=mode==="missions";
    $("mode-home").setAttribute("aria-pressed",mode==="home");
    $("mode-play").setAttribute("aria-pressed",playing);
    $("mode-missions").setAttribute("aria-pressed",missions);
    $("closet").hidden=mode!=="home"; $("play-info").hidden=!playing; $("missions").hidden=!missions;
    $("mode-wallet").setAttribute("aria-pressed",mode==="wallet");$("wallet").hidden=mode!=="wallet";if(mode==="wallet")loadWallet();
    if(missions)renderMissions();
    if(playing)syncScenery();
    $("scene-note").textContent=playing?"在桥上收集游戏积分，体验湾区大冒险。":missions?"完成真实探索任务，陪宠物一起升级。":"在家陪宠物玩耍，右侧可以换装和自定义角色。";
    $("gsay").textContent=playing?"点击桥面或按方向键移动，收集金币。":"点击小人，试试挥手、眨眼、跳舞。";
    gc.setAttribute("aria-label",S.name+(playing?"的湾区大冒险，点击桥面或方向键收集金币":"的家，点击小人互动或方向键移动"));
  }
  $("mode-home").onclick=function(){setMode("home");};
  $("mode-play").onclick=function(){setMode("play");};
  $("mode-missions").onclick=function(){setMode("missions");};
  $("mode-wallet").onclick=function(){setMode("wallet");};$("wallet-refresh").onclick=function(){loadWallet();};
  $("mission-go").onclick=function(){closeHome();if(typeof o.onMissionNavigate==="function")o.onMissionNavigate();};
  $("back-home").onclick=function(){setMode("home");$("mode-home").focus();};
  function gameStep() {
    var c = gc.getContext("2d"), i, playing = sceneMode === "play";
    if (playing) bridge(c); else room(c);
    if (playing && fr % 70 === 0 && G.coins.length < 4) G.coins.push({ x: 30 + Math.random() * 260, s: Math.random() * 6 });
    var walking = Math.abs(G.tx - G.px) > 1.5; if (walking && G.act) G.act = null;
    if (walking) { G.dir = G.tx > G.px ? 1 : -1; G.px += G.dir * (playing ? 1.7 : 1.8); }
    for (i = playing ? G.coins.length - 1 : -1; i >= 0; i--) {
      var k = G.coins[i], y = 112 + Math.sin(fr / 12 + k.s) * 3;
      c.fillStyle = "#c9801a"; c.fillRect(k.x - 5, y - 5, 10, 10); c.fillStyle = "#ffd36b"; c.fillRect(k.x - 3, y - 3, 6, 6); c.fillStyle = "#fff7d6"; c.fillRect(k.x - 3, y - 3, 2, 2);
      if (Math.abs(k.x - G.px) < 14) { G.coins.splice(i, 1); G.pops.push({ x: k.x, y: y, l: 30, t: "+1" }); addPoints(1, true); }
    }
    var pq = pose(G, walking); draw(c, pq[0], G.px, playing ? 142 : 148, playing ? 2 : SCG, G.dir, pq[1]);
    c.font = "bold 12px sans-serif"; c.textAlign = "center";
    for (i = G.pops.length - 1; i >= 0; i--) {
      var q = G.pops[i]; q.y -= 1; q.l--; c.fillStyle = q.t === "♥" ? "#ff6fa5" : "#fff"; c.fillText(q.t, q.x, q.y); if (q.l <= 0) G.pops.splice(i, 1);
    }
  }
  function gGo(d) { G.tx = clamp(G.tx + d, 24, 296); }
  gc.addEventListener("pointerdown", function (e) {
    var r = gc.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * 320, my = (e.clientY - r.top) / r.height * 180;
    var playing = sceneMode === "play", scale = playing ? 2 : SCG, base = playing ? 142 : 148;
    if (Math.abs(mx - G.px) < (playing ? 26 : 28) && my > (playing ? 84 : 60) && my < (playing ? 146 : 152)) {
      var gx = (mx - G.px) / scale * G.dir + W / 2, gy = (my - (base - 27 * scale)) / scale, a = region(gx, gy); play(a[0], a[1], G); return;
    }
    G.tx = clamp(mx, 24, 296);
  });
  $("bl").onclick = function () { gGo(-50); }; $("br").onclick = function () { gGo(50); };
  function onKey(e) {
    if (!ring.hidden && e.key === "Escape") {
      closeRing(); opener?.focus(); e.preventDefault(); return;
    }
    if (!homeOpen) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeHome(); return; }
    if (e.key === "Tab") {
      var controls = Array.from(dlg.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')).filter(function (el) { return el.getClientRects().length; });
      var at = controls.indexOf(sr.activeElement);
      if (controls.length && (at < 0 || (e.shiftKey ? at === 0 : at === controls.length - 1))) {
        e.preventDefault(); controls[e.shiftKey ? controls.length - 1 : 0].focus();
      }
      return;
    }
    if (sr.activeElement && sr.activeElement.tagName === "INPUT") return;
    if (e.key === "ArrowLeft" || e.key === "a") gGo(-40); else if (e.key === "ArrowRight" || e.key === "d") gGo(40); else return;
    e.preventDefault();
  }
  document.addEventListener("keydown", onKey);

  /* ---- home UI ---- */
  function mk(par, tag, cls, txt) { var b = document.createElement(tag); if (cls) b.className = cls; if (txt != null) b.textContent = txt; par.appendChild(b); return b; }
  function toggle(par, txt, on, fn) { var b = mk(par, "button", "b", txt); b.setAttribute("aria-pressed", on); b.onclick = fn; return b; }
  function swatch(par, col, on, fn, name) { var b = mk(par, "button", "sw"); b.style.background = col; b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", name); b.onclick = fn; return b; }
  function setCfg(patch) { S.cfg = Object.assign({}, S.cfg, patch); save(); emit("config", { config: S.cfg }); refreshUI(); }
  function refreshUI() {
    wrap.style.setProperty("--ac", PATHS[S.path].top);
    hit.setAttribute("aria-label", S.name + "，打开功能或拖动换位置");
    $("ptag").textContent = S.name; $("ptag").setAttribute("aria-label", "打开" + S.name + "的功能");
    $("ttl").textContent = "名字"; $("home-title").textContent = S.name + "的家";
    gc.setAttribute("aria-label", S.name + (sceneMode === "play" ? "的湾区大冒险，点击桥面或方向键收集金币" : "的家，点击小人互动或方向键移动"));
    syncMovement();syncScenery();
    if (!homeOpen) { updateStats(); return; }
    var active = sr.activeElement, group = active && active.parentElement, index = group ? Array.prototype.indexOf.call(group.children, active) : -1;
    var e = $("paths"); e.textContent = "";
    Object.keys(PATHS).forEach(function (k) {
      var b = mk(e, "button", "th"); b.setAttribute("aria-pressed", k === S.path);
      var d = mk(b, "canvas"); d.width = W; d.height = H; d.setAttribute("aria-hidden", "true"); d.getContext("2d").drawImage(sprite(S.cfg, k, lvl(),null,o.accountWallet?(WLT?.equipped||null):undefined), 0, 0);
      b.appendChild(document.createTextNode(OUTFIT_NAMES[k])); b.onclick = function () { setPath(k); };
    });
    e = $("roster"); e.textContent = "";
    ROSTER.forEach(function (r) {
      var b = mk(e, "button", "th"); b.setAttribute("aria-pressed", S.cfg.n === r.n);
      var d = mk(b, "canvas"); d.width = W; d.height = H; d.getContext("2d").drawImage(sprite(r, S.path, lvl(),null,o.accountWallet?(WLT?.equipped||null):undefined), 0, 0);
      b.appendChild(document.createTextNode(r.n)); b.onclick = function () { setCfg(r); };
    });
    e = $("hs"); e.textContent = ""; HS.forEach(function (a) { toggle(e, a[1], S.cfg.hs === a[0], function () { setCfg({ hs: a[0], n: "" }); }); });
    e = $("bg"); e.textContent = ""; BG.forEach(function (a) { toggle(e, a[1], S.cfg.bg === a[0], function () { setCfg({ bg: a[0], n: "" }); }); });
    e = $("hc"); e.textContent = ""; HC.forEach(function (c, i) { swatch(e, c, S.cfg.hc === c, function () { setCfg({ hc: c, n: "" }); }, "发色" + (i + 1)); });
    e = $("sk"); e.textContent = ""; SK.forEach(function (c, i) { swatch(e, c, S.cfg.sk === c, function () { setCfg({ sk: c, n: "" }); }, "肤色" + (i + 1)); });
    $("pon").checked = S.petOn;
    updateStats();
    if (active && !active.isConnected && group && group.children[index]) group.children[index].focus({ preventScroll: true });
  }
  function updateStats() {
    var l = lvl();
    $("lv").textContent = "Lv." + l + " " + LVN[l - 1]; $("pts").textContent = o.accountWallet?(WLT?WLT.balance+" 金币 · ":"钱包待加载 · ")+S.pts+" 游戏积分":totalPoints()+" 游戏积分";
    $("fill").style.width = (l >= 5 ? 100 : totalPoints() % 5 * 20) + "%"; $("bar").setAttribute("aria-valuenow", l >= 5 ? 5 : totalPoints() % 5);
    var e = $("un"); e.textContent = "";
    if(!o.accountWallet)UNLOCK.forEach(function (u) { var li = mk(e, "li", l >= u[0] ? "on" : "", "Lv." + u[0] + " " + u[1] + (l >= u[0] ? " 已解锁" : "")); });
  }
  function renderWalletMissions(){
    var list=$("mission-list");list.textContent="";$("mission-status").textContent=WLT?"今日奖励 · "+WLT.balance+" 金币":"登录后加载账户奖励";$("mission-fill").style.width="0%";$("mission-progress").setAttribute("aria-valuenow",0);$("mission-note").textContent="每日北京时间零点刷新；真实任务自行确认，不代表平台核验。";
    var names={profile:"首次完善档案",career:"职业任务",post:"发现发帖",answer:"回答他人"};if(WLT)Object.keys(names).forEach(function(k){var t=WLT.today[k],row=mk(list,"div","mission-row");mk(row,"strong","",names[k]);mk(row,"span","",k==="profile"?"仅一次 +10":t.used+"/"+t.limit+" · 每次 +"+t.amount);});
  }
  function renderWallet(){
    $("wallet-balance").textContent=WLT?WLT.balance+" 金币":o.accountWallet?"余额尚未加载":"登录后开启成长钱包";$("wallet-status").textContent=walletBusy?"处理中…":walletError;var list=$("wallet-items");list.textContent="";var h=$("wallet-history");h.textContent="";if(!WLT)return;
    WLT.catalog.forEach(function(item){var row=mk(list,"div","mission-row");var copy=mk(row,"div","mission-copy");mk(copy,"strong","",item.name);mk(copy,"small","",WLT.owned.includes(item.id)?"已拥有":item.price+" 金币");var owned=WLT.owned.includes(item.id),b=mk(row,"button","b",!owned?"购买":item.type==="action"?"播放":WLT.equipped===item.id?"取下":"佩戴");b.disabled=walletBusy||(!owned&&WLT.balance<item.price);b.onclick=function(){if(!owned)walletRequest("buy",item.id);else if(item.type==="action")play(item.id,"ra",G);else walletRequest("equip",WLT.equipped===item.id?null:item.id);};});
    var names={profile:"完善档案",career:"职业任务",post:"发帖",answer:"回答",purchase:"商店消费"};WLT.history.forEach(function(t){mk(h,"p","home-note",(names[t.kind]||t.kind)+" · "+(t.delta>0?"+":"")+t.delta+" 金币 · "+new Date(t.created).toLocaleString());});
  }
  async function walletRequest(action,item){if(!o.accountWallet||walletBusy||dead)return;walletBusy=true;walletError="";renderWallet();try{var res=await (o.accountFetch||fetch)("/api/pet/"+action,{cache:"no-store",credentials:"same-origin",...(action==="wallet"?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({item:item})})});var data=await res.json();if(!res.ok)throw Error(data.error||"钱包请求失败");if(!dead){WLT=data;refreshUI();if(sceneMode==="missions")renderWalletMissions();}}catch(e){walletError=e.message;}finally{walletBusy=false;if(!dead)renderWallet();}}
  function loadWallet(){return walletRequest("wallet");}
  var acts = $("acts");
  Object.keys(ACT).forEach(function (k) { var b = mk(acts, "button", "b", ACT[k].n); b.onclick = function () { play(k, "ra", G); }; });
  $("nm").addEventListener("input", function () {
    var v = cleanName(this.value); if (!v) return;
    S.name = v; save(); refreshUI(); emit("name", { name: S.name });
  });
  $("nm").addEventListener("blur", function () { this.value = S.name; });
  $("rnd").onclick = function () { setCfg({ n: "", hs: pick(HS)[0], bg: pick(BG)[0], hc: pick(HC), sk: pick(SK) }); };
  $("pon").onchange = function () { S.petOn = this.checked; save(); syncVis(); };
  $("cl").onclick = function () { closeHome(); };
  ov.addEventListener("pointerdown", function (e) { if (e.target === ov) closeHome(); });

  function syncVis() { if (suspended || !S.petOn || homeOpen) { closeRing(); hovered = false; } host.style.display = suspended ? "none" : ""; pet.hidden = !S.petOn || homeOpen; $("lc").hidden = S.petOn || homeOpen; }
  function setSuspended(v) {
    suspended = !!v; if (suspended && homeOpen) closeHome(false); syncVis();
  }
  function openHome(mode) {
    if (suspended || dead) return;
    if(homeOpen){if(mode)setMode(mode);return;}
    homeOpen = true; lastFocus = ring.hidden ? (sr.activeElement || document.activeElement) : opener;
    lockBackground();
    ov.hidden = false; G.px = 160; G.tx = 160; G.dir = 1; G.act = null; $("psay").hidden = true;
    $("nm").value = S.name; setMode(["play","missions","wallet"].includes(mode)?mode:"home");
    syncVis(); refreshUI(); dlg.focus(); emit("home-open");
  }
  function closeHome(restoreFocus) {
    if (!homeOpen) return; homeOpen = false; ov.hidden = true; unlockBackground(); syncVis();
    P.mode = "idle"; P.wait = 60; resetOrbit(); refreshUI();
    if (restoreFocus !== false) {
      var target = lastFocus && lastFocus.isConnected && lastFocus.getClientRects().length ? lastFocus : (S.petOn ? $("ptag") : $("lc"));
      if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) {} }
      if (S.petOn) say("我回来啦!");
    }
    lastFocus = null; emit("home-close");
  }
  function onStorage(e) {
    if(e.key===null||(typeof e.key==="string"&&e.key.indexOf(o.storageKey+":mission:")===0)){readMissions();refreshUI();if(homeOpen&&sceneMode==="missions")renderMissions();return;}
    if (e.key !== o.storageKey || !e.newValue) return;
    var before = JSON.stringify(S), oldX = S.xr, oldMovement=S.movement; loadState();
    if (before === JSON.stringify(S)) return;
    if(oldMovement!==S.movement){resetOrbit();if(!dg){P.mode="idle";P.wait=90;}}
    if (oldX !== S.xr && !dg) { P.mode = "idle"; onResize(); }
    if (sr.activeElement !== $("nm")) $("nm").value = S.name;
    refreshUI(); syncVis();
  }
  window.addEventListener("storage", onStorage);

  /* ---- public actions ---- */
  function setPath(p) {
    if (!validPath(p) || p === S.path) return; S.path = p; save(); refreshUI(); emit("path", { path: p });
    say("换上「" + OUTFIT_NAMES[p] + "」啦。");
  }
  function addPoints(n, fromGame) {
    n = Math.floor(Number(n)); if (!(n > 0) || n > 1000) return;
    var before = lvl(); S.pts = Math.min(Number.MAX_SAFE_INTEGER, S.pts + n); save(); updateStats();
    emit("points", { points: totalPoints(), level: lvl() });
    if (lvl() > before) {
      refreshUI();
      emit("level", { level: lvl() });
      var u = UNLOCK.filter(function (x) { return x[0] === lvl(); })[0];
      say("升级了!" + (u ? "解锁「" + u[1] + "」。" : "你已经是湾区达人。"), 4200);
    } else if (!fromGame) say("+" + n + " 金币");
    else if (homeOpen) $("gsay").textContent = "+1 游戏积分";
  }
  function setName(n) { var v = cleanName(n); if (!v) return; S.name = v; $("nm").value = v; save(); refreshUI(); emit("name", { name: v }); }

  /* ---- main loop ---- */
  var raf = 0, dead = false;
  function tick() {
    if (dead) return;
    if (!suspended) { fr++; if (homeOpen) gameStep(); else if (S.petOn) petStep(); }
    raf = requestAnimationFrame(tick);
  }
  syncVis(); refreshUI(); $("nm").value = S.name; tick();

  var api = {
    setPath: setPath, addPoints: addPoints, say: say, play: function (k) { play(k, "ra"); },
    loadWallet:loadWallet, openHome: openHome, closeHome: closeHome, setName: setName, completeMission:completeMission, setScenery:setScenery,
    setTheme: setTheme, setBottomInset: setBottomInset, setSuspended: setSuspended, setMovement: setMovement,
    getState: function () { return JSON.parse(JSON.stringify({ name: S.name, config: S.cfg, path: S.path, points: totalPoints(), gamePoints:S.pts, missionPoints:missionPoints(), missions:MISSIONS.map(function(m){return {id:m.id,done:missionDone(m.id),reward:m.reward};}), level: lvl(), petVisible: S.petOn, movement: S.movement, scenery:S.scenery })); },
    show: function () { S.petOn = true; save(); syncVis(); },
    hide: function () { S.petOn = false; save(); syncVis(); },
    destroy: function () {
      closeHome(false); dead = true; cancelAnimationFrame(raf); clearTimeout(sayT);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("resize", onResize); document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", dismissRing, true);
      document.removeEventListener("focusin", dismissRing, true);
      host.remove(); if (window.__lbpInstance === api) window.__lbpInstance = null;
    }
  };
  window.__lbpInstance = api;
  return api;
}

window.LifeBridgePet = { mount: mount, version: "1.4.0" };
})();
