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

/**
 * event: { type:'task', done, doneCount, total } | { type:'post' } | { type:'answer' } | { type:'plan' }
 * Returns { title, message } or null when there is nothing to cheer (e.g. a task was un-ticked).
 */
export function cheerFor(event) {
  if (!event) return null;
  if (event.type === 'task') {
    if (!event.done) return null;
    const { doneCount, total } = event;
    if (total > 0 && doneCount >= total) return { title: '全部完成啦！', message: '我就知道你可以。该做的都做完了，接下来安心等好消息。' };
    if (doneCount === 1) return { title: '第一步迈出去啦', message: '万事开头难，最难的这一关你已经过了。' };
    if (total >= 4 && doneCount === Math.ceil(total / 2)) return { title: '已经过半了', message: '这个节奏很稳，再坚持一下就到终点。' };
    return { title: '你真棒！', message: MORE[(Math.max(1, doneCount) - 2 + MORE.length) % MORE.length] };
  }
  if (event.type === 'post') return { title: '帖子发出去啦', message: '你说出来的经验，会帮到后面走这条路的人。' };
  if (event.type === 'answer') return { title: '谢谢你的回答', message: '帮别人答疑不容易，你这一条可能正是对方在找的。' };
  if (event.type === 'plan') return { title: '计划排好了', message: '一项一项来，我陪着你。' };
  return null;
}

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
.lb-cheer-x{position:absolute;right:4px;top:2px;background:none;border:0;cursor:pointer;font:18px/1 system-ui;color:var(--pc-sub,#5d7a6c);padding:5px 8px}
.lb-cheer-x:focus-visible{outline:3px solid var(--pc-accent,#2f6b52);outline-offset:2px}
@keyframes lb-cheer-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.lb-cheer{animation:none}}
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

export function showCheer(event, { delay = 450, duration = 6500 } = {}) {
  const words = cheerFor(event);
  if (!words || typeof document === 'undefined') return null;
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
    bubble.append(title, text, close);
    box.append(face, bubble);
    document.body.appendChild(box);
    timer = setTimeout(hideCheer, duration);
  }, delay);
  return words;
}
