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
  '深呼吸，一次只处理一件事就好。'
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
  return null;
}

// How long the bubble stays: finishing a timeline step is the moment worth lingering on.
const STAY = { task: 16000, plan: 10000, post: 10000, answer: 10000, relax: 12000 };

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
.lb-cheer-more{display:inline-block;margin-top:6px;background:none;border:0;padding:2px 0;cursor:pointer;font:12px/1.4 inherit;color:var(--pc-accent,#2f6b52);text-decoration:underline}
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
    bubble.append(title, text, quote, more, close, bar);
    box.append(face, bubble);
    document.body.appendChild(box);
    arm(stay);
  }, delay);
  return words;
}
