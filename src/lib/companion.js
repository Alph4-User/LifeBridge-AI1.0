// 桥桥 as a companion: when the user finishes something on the career timeline or posts to the
// community, 桥桥 pops up with a short word of encouragement. The choice of words is a pure function
// (cheerFor) so it can be tested; showCheer only draws the bubble.
import { drawPetFace, FACE_W, FACE_H } from './pixel-face.js';

const MORE = [
  '又完成一项，你真棒！',
  '做得好，一步一步就到了。',
  '这一项我给你记上啦，继续保持。',
  '干得漂亮，累了就歇一会儿。',
  '我都看见了，你比自己想的更能干。'
];

// Short, warm lines for an anxious job hunt: calm, concrete, never shouting. Written for this app.
export const QUOTES = [
  '找工作像在雾里走路，看不清远处没关系，先看清脚下这一步。',
  '没有回音的那几封投递，不代表你不好，只是还没遇到对的人。',
  '今天比昨天多做了一点，就已经在往前走了。',
  '焦虑的时候，把大事拆成小事，小事一件件做完，就会变轻。',
  '慢一点没关系，方向对了，迟早会到。',
  '不用一次做到完美，先做出来，再慢慢变好。',
  '被拒绝是常有的事，它说明你在尝试，而不是在等待。',
  '累了就歇一会儿，歇好了再出发，路一直在。',
  '每一份认真准备的简历，都是在为未来的自己铺路。',
  '别拿别人的进度吓自己，你有自己的节奏。',
  '把今天该做的做好，明天的事交给明天的你。',
  '能把不确定的事一件件理清楚，本身就是了不起的本事。',
  '你不是一个人在走，身边也有人在走同一条路。',
  '很多机会，就藏在你肯再试一次的那次尝试里。',
  '你已经走过很多难的日子了，这一次也一样。',
  '好好吃饭、好好睡觉，也是求职的一部分。',
  '先完成，再完美；先出发，再确认方向。',
  '今天的努力不一定马上有回报，但不会白费。',
  '看起来一帆风顺的人，也都有过不知道怎么办的夜晚。',
  '你的价值，不由某一次面试的结果来决定。',
  '小小的进展也值得被看见，比如你今天愿意继续。',
  '深呼吸，一次只处理一件事就好。',
  '今天辛苦啦，不管进展多少，你都值得一杯热饮。',
  '你不用马上有答案，我们可以一点一点慢慢想。',
  '在一个陌生的城市找路，本来就需要时间，别对自己太凶。',
  '今天只做一件小事也算数，我在这儿陪着你。',
  '投出去的每一份简历，都像放飞的纸飞机，总有一架会落在对的人手里。',
  '想家的时候就想一会儿，想完再继续，这很正常。',
  '你比自己以为的更努力，也比自己以为的更靠谱。',
  '慢慢来，比较快。',
  '没有回音不等于不够好，可能只是还没遇到对的时间。',
  '如果今天很难，那就先把目标缩小到‘喝水、吃饭、睡个好觉’。',
  '你正在做一件很勇敢的事：为自己的未来认真打算。',
  '偶尔迷茫是因为你在认真选择，而不是不努力。',
  '累了就跟我说说话，不用一直装作没事。',
  '你的经历有自己的颜色，会有人刚好喜欢它。',
  '今晚早点休息，明天的你会感谢现在的你。',
  '把大事拆成小事，小事就不那么吓人了。',
  '你已经迈出了最难的第一步：开始。',
  '别急，花会开，只是每朵花的时间不一样。',
  '谢谢你今天又来看了一眼，我很高兴见到你。',
  '不管结果怎样，我都站在你这边。'
];
/** A quote for a number (a count, a day, a click). Same number, same quote, so it is testable. */
export function quoteFor(seed = 0) {
  const n = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
  return QUOTES[n % QUOTES.length];
}
export function dayQuote(date = new Date()) {
  return quoteFor(Math.floor(date.getTime() / 86400000));
}

/**
 * event: { type:'task', done, doneCount, total } | { type:'post' } | { type:'answer' } | { type:'plan' }
 * Returns { title, message } or null when there is nothing to cheer (e.g. a task was un-ticked).
 */
export function cheerFor(event) {
  if (!event) return null;
  const withQuote = (words, seed) => ({ ...words, quote: quoteFor(seed) });
  if (event.type === 'task') {
    if (!event.done) return null;
    const { doneCount, total } = event;
    if (total > 0 && doneCount >= total) return withQuote({ title: '全部完成啦！', message: '我就知道你可以。该做的都做完了，接下来安心等好消息。' }, doneCount + 3);
    if (doneCount === 1) return withQuote({ title: '第一步迈出去啦', message: '万事开头难，最难的这一关你已经过了。' }, 0);
    if (total >= 4 && doneCount === Math.ceil(total / 2)) return withQuote({ title: '已经过半了', message: '这个节奏很稳，再坚持一下就到终点。' }, doneCount + 5);
    return withQuote({ title: '你真棒！', message: MORE[(Math.max(1, doneCount) - 2 + MORE.length) % MORE.length] }, doneCount * 2 + 1);
  }
  if (event.type === 'post') return withQuote({ title: '帖子发出去啦', message: '你说出来的经验，会帮到后面走这条路的人。' }, 7);
  if (event.type === 'answer') return withQuote({ title: '谢谢你的回复', message: '你认真回应的这一条，可能正是对方在找的。' }, 11);
  if (event.type === 'relax') return event.kind === 'bubbles'
    ? withQuote({ title: '烦恼清空啦', message: '该放下的先放下，剩下的我们一件件来。' }, 13)
    : withQuote({ title: '呼吸得真好', message: '你刚刚给自己留了几分钟，这很重要。' }, 17);
  if (event.type === 'plan') return withQuote({ title: '计划排好了', message: '一项一项来，我陪着你。' }, 2);
  // Companionship: short lines that greet, point at the next useful thing, and notice when it is time to rest.
  if (event.type === 'welcome') {
    const h = Number.isFinite(event.hour) ? event.hour : 12;
    const hello = h < 5 ? '这么晚还在忙' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const first = event.returning === false;
    return { guide: true, title: hello + '，我是桥桥', message: first ? '今天我陪你一起看看去哪座城市、怎么走。先从“我的情况”开始吧。' : '欢迎回来。今天想先看哪一块？有不确定的地方，随时叫我。', quote: quoteFor(h + 5) };
  }
  if (event.type === 'page') {
    const lines = {
      decision: ['决策助手', '先看“我的情况”，数字和实际不一样，就在下面直接改，结果会跟着变。'],
      career: ['职业规划', '一步一步来。做完一项就勾上，我给你记着。'],
      chat: ['问 AI', '想问什么都可以，职业、政策、城市，都能聊。'],
      discover: ['发现', '焦虑的时候，来这里看看大家怎么说，或者去乔乔解压角呼吸几下。']
    };
    const l = lines[event.page];
    return l ? { guide: true, title: l[0], message: l[1] } : null;
  }
  if (event.type === 'idle') return { guide: true, title: '休息一下吧', message: '看了这么久，喝口水、看看远处。需要的话，去乔乔解压角呼吸几下。', quote: quoteFor(23) };
  return null;
}

// How long the bubble stays: finishing a timeline step is the moment worth lingering on.
const STAY = { task: 16000, plan: 10000, post: 10000, answer: 10000, relax: 12000, welcome: 11000, page: 8000, idle: 12000 };

const CSS = `
.lb-cheer{position:fixed;left:16px;bottom:16px;z-index:2147483647;display:flex;gap:10px;align-items:flex-end;max-width:min(360px,calc(100vw - 32px));
  font:14px/1.55 "ZCOOL KuaiLe","Bay Rounded","YouYuan","PingFang SC",system-ui,sans-serif;animation:lb-cheer-in .28s ease-out both}
.lb-cheer-face{flex:none;width:54px;height:51px;padding:5px;border:3px solid var(--pc-line,#25483a);border-radius:12px;
  background:var(--pc-paper,#fffaf0);box-shadow:4px 4px 0 var(--postal-shadow,#25483a26)}
.lb-cheer-face canvas{display:block;width:100%;height:100%;image-rendering:pixelated}
.lb-cheer-bubble{position:relative;padding:10px 32px 10px 14px;color:var(--pc-ink,#25483a);background:var(--pc-paper,#fffaf0);
  border:3px solid var(--pc-line,#25483a);border-radius:14px;box-shadow:4px 4px 0 var(--postal-shadow,#25483a26)}
.lb-cheer-bubble::before{content:"";position:absolute;left:-9px;bottom:14px;width:12px;height:12px;background:var(--pc-paper,#fffaf0);
  border-left:3px solid var(--pc-line,#25483a);border-bottom:3px solid var(--pc-line,#25483a);transform:rotate(45deg)}
.lb-cheer-bubble strong{display:block;font-size:16px;color:var(--pc-accent,#2f6b52)}
.lb-cheer-bubble span{font-size:13px;color:var(--pc-sub,#5d7a6c)}
.lb-cheer-quote{display:block;margin-top:8px;padding-top:8px;border-top:2px dashed var(--pc-line,#25483a55);font-size:13px;line-height:1.6;color:var(--pc-ink,#25483a)}
.lb-cheer-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin-top:8px}
.lb-cheer-actions button{min-height:44px;border:1px solid currentColor;border-radius:10px;padding:4px 10px;background:transparent;color:var(--pc-accent,#2f6b52);font:inherit;cursor:pointer}
.lb-cheer-actions .lb-cheer-mute{color:var(--pc-sub,#5d7a6c);border-color:transparent;text-decoration:underline;text-underline-offset:3px}
.lb-cheer-bar{position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--pc-accent,#2f6b52);transform-origin:left;border-radius:0 0 11px 11px;animation:lb-cheer-bar linear forwards}
@keyframes lb-cheer-bar{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.lb-cheer-x{position:absolute;right:4px;top:2px;background:none;border:0;cursor:pointer;font:18px/1 system-ui;color:var(--pc-sub,#5d7a6c);padding:5px 8px}
.lb-cheer-x:focus-visible{outline:3px solid var(--pc-accent,#2f6b52);outline-offset:2px}
@keyframes lb-cheer-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.lb-cheer,.lb-cheer-bar{animation:none}}
`;

let box, timer;

function ensureStyle() {
  if (document.getElementById('lb-cheer-style')) return;
  const tag = document.createElement('style');
  tag.id = 'lb-cheer-style';
  tag.textContent = CSS;
  document.head.appendChild(tag);
}

// Companion lines (welcome / page tips / rest reminders) are polite: each shows once per visit, and a person can
// switch them off with "别再提醒". Cheers for things they did (finishing a step, posting) are never muted.
const QUIET_KEY = 'lifebridge.companion.quiet';
function isQuiet() { try { return localStorage.getItem(QUIET_KEY) === '1'; } catch { return false; } }
function setQuiet(v) { try { v ? localStorage.setItem(QUIET_KEY, '1') : localStorage.removeItem(QUIET_KEY); } catch {} }
const spoken = new Set();
export function showGuide(event, opts = {}) {
  if (typeof document === 'undefined' || isQuiet()) return null;
  const key = event.type === 'page' ? 'page:' + event.page : event.type;
  if (event.type === 'idle' ? [...spoken].filter(k => k.startsWith('idle')).length >= 2 : spoken.has(key)) return null;
  const words = cheerFor(event);
  if (!words) return null;
  spoken.add(event.type === 'idle' ? 'idle' + spoken.size : key);
  return showCheer(event, opts);
}
export const companionQuiet = { isQuiet, setQuiet };

export function hideCheer() {
  clearTimeout(timer);
  box?.remove();
  box = null;
}

export function showCheer(event, { delay = 450, duration } = {}) {
  const words = cheerFor(event);
  if (!words || typeof document === 'undefined') return null;
  const stay = duration ?? STAY[event.type] ?? 8000;
  setTimeout(() => {
    if (words.guide && isQuiet()) return;
    ensureStyle();
    hideCheer();
    box = document.createElement('div');
    box.className = 'lb-cheer';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    const face = document.createElement('div');
    face.className = 'lb-cheer-face';
    const canvas = document.createElement('canvas');
    canvas.width = FACE_W; canvas.height = FACE_H;
    const g = canvas.getContext('2d');
    if (g) drawPetFace(g, { happy: true });
    face.appendChild(canvas);
    const bubble = document.createElement('div');
    bubble.className = 'lb-cheer-bubble';
    const title = document.createElement('strong'); title.textContent = words.title;
    const text = document.createElement('span'); text.textContent = words.message;
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'lb-cheer-x'; close.setAttribute('aria-label', '关闭'); close.textContent = '×';
    close.addEventListener('click', hideCheer);
    const quote = document.createElement('span'); quote.className = 'lb-cheer-quote'; quote.textContent = words.quote;
    let n = QUOTES.indexOf(words.quote);
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'lb-cheer-more'; more.textContent = '再来一句';
    more.addEventListener('click', () => { n += 1; quote.textContent = quoteFor(n); arm(stay); });
    const bar = document.createElement('i'); bar.className = 'lb-cheer-bar';
    // Hovering or focusing the bubble pauses the countdown, so nobody loses a line mid-read.
    const arm = ms => { clearTimeout(timer); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; bar.style.animationDuration = ms + 'ms'; timer = setTimeout(hideCheer, ms); };
    const pause = () => { clearTimeout(timer); bar.style.animationPlayState = 'paused'; };
    const resume = () => { bar.style.animationPlayState = ''; arm(4000); };
    bubble.addEventListener('mouseenter', pause); bubble.addEventListener('mouseleave', resume);
    bubble.addEventListener('focusin', pause); bubble.addEventListener('focusout', resume);
    bubble.append(title, text);
    const actions = document.createElement('div');
    actions.className = 'lb-cheer-actions';
    if (words.quote) { bubble.append(quote); actions.append(more); }
    if (words.guide) {
      const mute = document.createElement('button');
      mute.type = 'button'; mute.className = 'lb-cheer-mute'; mute.textContent = '别再提醒';
      mute.addEventListener('click', () => { setQuiet(true); hideCheer(); });
      actions.append(mute);
    }
    if (actions.childElementCount) bubble.append(actions);
    bubble.append(close, bar);
    box.append(face, bubble);
    document.body.appendChild(box);
    arm(stay);
  }, delay);
  return words;
}
