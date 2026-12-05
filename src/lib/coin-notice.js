// Authoritative reward feedback; shared by career and community actions.
// Styled as a postal receipt so it matches the postcard UI, and it follows the
// day / night theme through the --pc-* variables instead of fixed colours.
import { drawPetFace, FACE_W, FACE_H } from './pixel-face.js';

let notice, timer;

export function rewardPresentation(reward, { label = '操作已完成', cancelled = false } = {}) {
  if (!reward?.wallet) return null;
  const amount = Number.isSafeInteger(reward.amount) && reward.amount > 0 ? reward.amount : 0;
  const kind = label === '职业任务已完成' || cancelled ? 'career' : label === '帖子已发布' ? 'post' : label === '回答已发布' ? 'answer' : null;
  const quota = kind ? reward.wallet.today?.[kind] : null;
  const full = Boolean(quota && quota.used >= quota.limit);
  const category = { career: '职业任务', post: '发帖', answer: '回答' }[kind] || '';
  const title = amount ? '金币已到账' : cancelled ? '任务状态已更新' : full ? '今日奖励已领完' : label;
  const message = amount ? label + '，金币已经放进你的钱包。'
    : cancelled ? '已取消完成状态，已发金币不重复领取。'
    : reward.reason === 'limit' ? '已经保存了，不过这次没有金币。'
    : reward.reason === 'short' ? '少于 10 个字或者重复太多，这次没有奖励。'
    : reward.reason === 'already' ? '本次不重复发放金币。'
    : '操作已保存，本次未获得金币。';
  return {
    amount, kind, quota, full, category, title, message, balance: reward.wallet.balance,
    limitMessage: full ? (kind === 'career'
      ? '今天的任务奖励都领完了，明天 00:00（北京时间）再来。今天的任务照样可以打勾。'
      : '今日' + category + '奖励到上限了，明天 00:00（北京时间）重新开始算。') : ''
  };
}

const CSS = `
.lb-coin{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;box-sizing:border-box;
  background:#0a0c10a8;backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px)}
.lb-coin *{box-sizing:border-box}
.lb-coin-card{position:relative;width:min(330px,100%);padding:22px 20px 18px;text-align:center;
  font:14px/1.6 "ZCOOL KuaiLe","Bay Rounded","YouYuan","PingFang SC",system-ui,sans-serif;
  color:var(--pc-ink,#25483a);background:var(--pc-paper,#fffaf0);
  border:3px solid var(--pc-line,#25483a);border-radius:14px;
  box-shadow:7px 7px 0 var(--postal-shadow,#25483a26);transform:rotate(-.6deg)}
.lb-coin-card::before{content:"";position:absolute;inset:5px;border:1px dashed var(--pc-line,#25483a);border-radius:9px;opacity:.45;pointer-events:none}
.lb-coin-x{position:absolute;right:8px;top:6px;z-index:1;background:none;border:0;cursor:pointer;line-height:1;
  font:20px/1 system-ui;color:var(--pc-sub,#5d7a6c);padding:6px 9px}
.lb-coin-x:hover{color:var(--pc-ink,#25483a)}
.lb-coin-art{display:block;width:74px;height:74px;margin:2px auto 10px;image-rendering:pixelated}
.lb-coin-title{font-size:19px;letter-spacing:1px;margin:0}
.lb-coin-amount{margin:4px 0 2px;color:var(--pc-accent,#2f6b52);font-variant-numeric:tabular-nums;line-height:1.1}
.lb-coin-amount b{font-size:46px;letter-spacing:-1px}
.lb-coin-amount span{margin-left:5px;font-size:15px}
.lb-coin-msg{margin:6px 2px 14px;color:var(--pc-sub,#5d7a6c);font-size:13px}
.lb-coin-box{padding:11px 13px;text-align:left;border:2px dashed var(--pc-line,#25483a);border-radius:10px}
.lb-coin-row{display:flex;justify-content:space-between;gap:8px;align-items:baseline;font-size:12px;color:var(--pc-sub,#5d7a6c)}
.lb-coin-row strong{color:var(--pc-ink,#25483a);font-variant-numeric:tabular-nums;font-size:15px}
.lb-coin-row+.lb-coin-row{margin-top:8px}
.lb-coin-pips{display:flex;gap:5px;margin-top:8px}
.lb-coin-pips i{flex:1;height:6px;border-radius:99px;border:1px solid var(--pc-line,#25483a);background:transparent}
.lb-coin-pips i.on{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52)}
.lb-coin-limit{margin:12px 0 0;font-size:12px;line-height:1.6;color:var(--pc-sub,#5d7a6c)}
.lb-coin-ok{width:100%;margin-top:14px;padding:11px 14px;cursor:pointer;font:inherit;font-size:16px;
  color:var(--pc-on,#fffaf0);background:var(--pc-accent,#2f6b52);
  border:3px solid var(--pc-line,#25483a);border-radius:999px;box-shadow:0 4px 0 var(--postal-shadow,#25483a26)}
.lb-coin-ok:active{transform:translateY(4px);box-shadow:none}
.lb-coin-ok:focus-visible,.lb-coin-x:focus-visible{outline:3px solid var(--pc-accent,#2f6b52);outline-offset:3px}
@media(prefers-reduced-motion:reduce){.lb-coin-card{animation:none!important}}
`;

function styles() {
  if (document.getElementById('lb-coin-style')) return;
  const tag = document.createElement('style');
  tag.id = 'lb-coin-style';
  tag.textContent = CSS;
  document.head.appendChild(tag);
}

const el = (tag, parent, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
};

// A chunky pixel coin with a bridge mark, drawn at 1px per cell and scaled up by CSS.
function drawCoin(g, frame = 0) {
  const S = 20, ink = '#6b4a12', rim = '#f0c24a', face = '#ffdd7a', hi = '#fff3c4', shade = '#d9a32f';
  g.clearRect(0, 0, S, S);
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const squash = frame % 2 ? 0 : 1;           // tiny bob
  const cy = 10 + squash;
  for (let y = 0; y < 16; y++) {
    const dy = y - 7.5, w = Math.round(Math.sqrt(Math.max(0, 64 - dy * dy)));
    if (!w) continue;
    R(10 - w, cy - 8 + y, w * 2, 1, y < 3 ? rim : y > 12 ? shade : face);
  }
  // outline
  for (let y = 0; y < 16; y++) {
    const dy = y - 7.5, w = Math.round(Math.sqrt(Math.max(0, 64 - dy * dy)));
    if (!w) continue;
    R(10 - w - 1, cy - 8 + y, 1, 1, ink); R(10 + w, cy - 8 + y, 1, 1, ink);
  }
  R(7, cy - 9, 6, 1, ink); R(7, cy + 7, 6, 1, ink);
  R(7, cy - 6, 2, 1, hi); R(6, cy - 5, 1, 2, hi);
  // bridge glyph: deck, two towers and the cables between them
  R(5, cy + 2, 10, 1, ink);
  R(7, cy - 3, 1, 5, ink); R(12, cy - 3, 1, 5, ink);
  R(8, cy - 2, 1, 1, ink); R(9, cy - 1, 1, 1, ink); R(10, cy - 1, 1, 1, ink); R(11, cy - 2, 1, 1, ink);
  R(6, cy - 1, 1, 1, ink); R(13, cy - 1, 1, 1, ink);
}

export function showCoinNotice(reward, options = {}) {
  const v = rewardPresentation(reward, options);
  if (!v) return;
  styles();
  if (!notice || !notice.isConnected) {
    notice = el('div', document.body, 'lb-coin');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.setAttribute('aria-atomic', 'true');
  }
  notice.replaceChildren();
  notice.style.display = 'grid';

  const card = el('div', notice, 'lb-coin-card');
  const close = el('button', card, 'lb-coin-x', '×');
  close.type = 'button';
  close.setAttribute('aria-label', '关闭奖励通知');
  let spin;
  const dismiss = () => { clearTimeout(timer); clearInterval(spin); notice.style.display = 'none'; notice.replaceChildren(); };
  close.onclick = dismiss;

  // Reward: a pixel coin. Otherwise 桥桥 says it is fine, nothing was lost.
  const art = el('canvas', card, 'lb-coin-art');
  if (v.amount) {
    art.width = 20; art.height = 20;
    const g = art.getContext('2d');
    let frame = 0;
    drawCoin(g, frame);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      spin = setInterval(() => drawCoin(g, ++frame), 360);
  } else {
    art.width = FACE_W; art.height = FACE_H;
    drawPetFace(art.getContext('2d'), { happy: !v.full });
  }

  el('h2', card, 'lb-coin-title', v.title);
  if (v.amount) {
    const value = el('div', card, 'lb-coin-amount');
    el('b', value, '', '+' + v.amount);
    el('span', value, '', '金币');
  }
  el('p', card, 'lb-coin-msg', v.message);

  const box = el('div', card, 'lb-coin-box');
  const row = el('div', box, 'lb-coin-row');
  el('span', row, '', '成长钱包');
  el('strong', row, '', v.balance + ' 金币');
  if (v.quota) {
    const q = el('div', box, 'lb-coin-row');
    el('span', q, '', '今日' + v.category + '奖励');
    el('strong', q, '', v.quota.used + ' / ' + v.quota.limit);
    const pips = el('div', box, 'lb-coin-pips');
    for (let i = 0; i < v.quota.limit; i++) el('i', pips, i < v.quota.used ? 'on' : '');
  }
  if (v.full) el('p', card, 'lb-coin-limit', v.limitMessage);

  const ok = el('button', card, 'lb-coin-ok', v.full ? '知道了，明天再来' : v.amount ? '收下' : '知道了');
  ok.type = 'button';
  ok.onclick = dismiss;

  clearTimeout(timer);
  // A full quota needs explicit acknowledgement; ordinary reward cards auto-dismiss.
  if (!v.full) timer = setTimeout(dismiss, 5000);
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && card.animate)
    card.animate([{ opacity: 0, transform: 'translateY(14px) rotate(-.6deg) scale(.93)' }, { opacity: 1, transform: 'translateY(0) rotate(-.6deg) scale(1)' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.25,1.1)' });
  window.dispatchEvent(new CustomEvent('lifebridge-wallet-refresh', { detail: { amount: v.amount, wallet: reward.wallet, noticeShown: true } }));
}
