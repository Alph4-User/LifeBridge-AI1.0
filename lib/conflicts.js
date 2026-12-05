'use strict';
// 条件感知的分歧检测（句子级）。
//
// 评审第 3 条指出：匹配"需要/不需要"会把「应届不需要」和「非应届需要」误标。
// 在真实数据上还有更强的版本：知乎长文往往在同一篇里同时讲两种条件，
// 按"整篇"打标签会让 8 篇文章产生 27 对假冲突（实测）。
//
// 因此检测下沉到**主张（claim）**级别：
//   1) 切句，只保留含立场词的句子作为主张；
//   2) 条件词从该句提取，缺失时回看上一句（标题/小标题常承载条件）；
//   3) 跨文档比较主张：同条件 + 立场相反 = 分歧；不同条件 = 条件依赖；
//      条件不明 = 待人工确认，不标红。
//
// 这个模块只做文本比较，不判定政策。任何结论都应回到 rules.js 的官方链接。

const CONDITIONS = [
  { id: 'fresh', terms: [/(?<![非未])[应應][届屆]/, /毕业半年内/, /毕业六个月内/, /毕业\s*6\s*个月内/, /(?<!超过)六个月内/, /(?<!超过)6\s*个月内/, /毕业当年/, /畢業後六個月內/, /畢業後6個月內/] },
  { id: 'returning', terms: [/非应届/, /非應屆/, /超过六个月/, /超过\s*6\s*个月/, /毕业满半年/, /往届/, /超期/, /超过半年/, /超過半年/, /超過六個月/, /毕业超过\s*6\s*个月/, /毕业超过\s*半\s*年/] },
  { id: 'hk_resident', terms: [/香港居民/, /港澳居民/, /持香港身份/, /永居/] },
  { id: 'mainland_resident', terms: [/内地户籍/, /内地居民/, /内地税收居民/, /保留户口/, /内地户口/] },
  { id: 'stem', terms: [/stem/i] }
];

const STANCE = [
  { id: 'not_required', terms: [/无须/, /无需/, /不需要/, /不用先/, /不必/] },
  { id: 'required', terms: [/(?<![无不])须先/, /需要先/, /(?<![不无])必须/, /须已获得/, /需获得/, /要先找到/, /(?<![无不])须获得聘用/] }
];

const OPPOSED = [['not_required', 'required']];

// 主题：立场只有在谈同一件事时才可比。
// "缴税不需要X"与"办证需要Y"立场相反但主题不同，不构成分歧。
const TOPICS = [
  { id: 'offer', terms: [/offer/i, /聘用/, /雇主/, /找到工作/, /工作证明/] },
  { id: 'hukou', terms: [/户口/, /回乡证/, /户籍/, /单程证/] },
  { id: 'tax_filing', terms: [/缴税/, /纳税/, /申报/, /报税/, /个税/, /征税/] },
  { id: 'residence', terms: [/永居/, /居留/, /续签/, /通常居住/] },
  { id: 'dependant', terms: [/受养人/, /家属/, /配偶/, /子女/] }
];

function textOf(item) {
  return [item.Title, item.Headline, item.ContentText, item.Summary, item.text, item.title]
    .filter(Boolean).join('\n');
}

function tag(text, table) {
  const out = [];
  for (const g of table) if (g.terms.some(re => re.test(text))) out.push(g.id);
  return out;
}

// 首个命中位置
function firstIndex(text, group) {
  let best = -1;
  for (const re of group.terms) {
    const m = text.match(re);
    if (m && m.index !== undefined && (best === -1 || m.index < best)) best = m.index;
  }
  return best;
}

// 扫描全部出现位置，分别给出立场词之后与之前的最近距离。
// 必须扫全部位置：长句里同一主题词会出现多次，只看首次会把主语判错。
function distances(text, group, at) {
  let after = Infinity, before = Infinity;
  for (const re of group.terms) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m;
    while ((m = g.exec(text)) !== null) {
      const d = m.index - at;
      if (d >= 0) { if (d < after) after = d; }
      else if (-d < before) before = -d;
      if (m.index === g.lastIndex) g.lastIndex++;
    }
  }
  return { after, before };
}

// 立场所指向的主题：取距立场词最近的主题词。
// 一句话里可能同时出现"缴税"和"户口"，但"不需要"只修饰其中一个；
// 不做这一步，就会把"不需要缴税"和"办证需要取消户口"判成互相矛盾。
function stanceTopic(sentence, stanceId) {
  const sg = STANCE.find(s => s.id === stanceId);
  const si = sg ? firstIndex(sentence, sg) : -1;
  if (si < 0) return null;
  // 中文「不需要 + 动宾」的宾语在立场词之后，故优先取后方主题；
  // 后方窗口内没有时，再退回前方。
  let bestAfter = null, dAfter = Infinity, bestBefore = null, dBefore = Infinity;
  for (const t of TOPICS) {
    const d = distances(sentence, t, si);
    if (d.after < dAfter) { dAfter = d.after; bestAfter = t.id; }
    if (d.before < dBefore) { dBefore = d.before; bestBefore = t.id; }
  }
  if (dAfter <= 40) return bestAfter;
  if (dBefore <= 30) return bestBefore;
  return null; // 立场词与任何主题都相距过远，无法确定它在谈什么
}

function splitSentences(text) {
  return text.split(/[。！？；\n\r]+/).map(s => s.trim()).filter(s => s.length > 0);
}

// 从一个条目中抽取所有带立场的主张
function claims(item, docIndex = 0) {
  const sentences = splitSentences(textOf(item));
  const out = [];
  sentences.forEach((s, i) => {
    const stances = tag(s, STANCE);
    if (stances.length === 0) return;
    let conditions = tag(s, CONDITIONS);
    // Inherit only a short explicit heading, never a previous independent claim.
    if (conditions.length === 0 && i > 0 && sentences[i-1].length<=45 && /[：:]$/.test(sentences[i-1]) && !tag(sentences[i-1],STANCE).length) conditions=tag(sentences[i-1],CONDITIONS);
    const topics = tag(s, TOPICS);
    const subject = stances.length === 1 ? stanceTopic(s, stances[0]) : null;
    out.push({ doc: docIndex, sentence: s.slice(0, 220), conditions, stances, topics, subject });
  });
  return out;
}

function opposed(a, b) {
  return OPPOSED.some(([x, y]) => (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x)));
}

// 互斥条件对：同一句里同时出现两者，说明这句在对比不同情形，
// 不能代表单一条件下的立场，必须退出分歧判定。
const MUTUALLY_EXCLUSIVE = [['fresh', 'returning']];

function straddlesConditions(conds) {
  return MUTUALLY_EXCLUSIVE.some(([x, y]) => conds.includes(x) && conds.includes(y));
}

// 历史/旧规表述：与现行规则比较会产生假分歧
const TEMPORAL = [/以前/, /此前/, /过去/, /旧规/, /原来/, /曾经/, /新规/, /改为/, /放宽/, /调整为/];

function isTemporal(text) {
  return TEMPORAL.some(re => re.test(text));
}

// 只在"条件可比"时才允许判定分歧
function conditionRelation(a, b) {
  if (a.length === 0 || b.length === 0) return 'unclear';
  if (straddlesConditions(a) || straddlesConditions(b)) return 'unclear';
  if (a.length===b.length && a.every(c=>b.includes(c))) return 'same';
  if (MUTUALLY_EXCLUSIVE.some(([x,y])=>(a.includes(x)&&b.includes(y))||(a.includes(y)&&b.includes(x)))) return 'different';
  return 'unclear';
}

function detect(items, opts = {}) {
  const all = [];
  items.slice(0,30).forEach((it, i) => all.push(...claims(it, i).slice(0,20)));

  const conflicts = [], conditional = [], unclear = [];
  const seen = new Set();
  for (let a = 0; a < all.length; a++) {
    for (let b = a + 1; b < all.length; b++) {
      const A = all[a], B = all[b];
      if (A.doc === B.doc) continue;                 // 同一篇内部不互判
      if (!opposed(A.stances, B.stances)) continue;
      if (A.stances.length > 1 || B.stances.length > 1) continue; // 单句同时含两种立场，无法判向
      // 主题不可比：立场必须指向同一主题，否则不是分歧
      if (!A.subject || !B.subject || A.subject !== B.subject) continue;
      const key = A.doc + '-' + B.doc + '-' + A.stances[0] + '-' + B.stances[0] + '-' + A.subject + '-' + A.conditions.join(',') + '-' + B.conditions.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const rec = {
        aDoc: A.doc, bDoc: B.doc,
        aText: A.sentence, bText: B.sentence,
        aConditions: A.conditions, bConditions: B.conditions,
        aStances: A.stances, bStances: B.stances
      };
      let rel = conditionRelation(A.conditions, B.conditions);
      if ((rel === 'same' || rel === 'different') && (isTemporal(A.sentence) || isTemporal(B.sentence))) {
        rel = 'unclear';
        rec.reason_hint = '其中一方含"以前/新规"等时间限定，可能描述的是不同时期的规则。';
      }
      if (rel === 'same') conflicts.push({ ...rec, kind: 'conflict', reason: '检测到相似条件及相反措辞，需阅读原文确认。' });
      else if (rel === 'different') conditional.push({ ...rec, kind: 'conditional', reason: '检测到不同适用条件，可能解释说法差异；请核对原文。' });
      else unclear.push({ ...rec, kind: 'unclear', reason: '未写明适用条件，无法判断是否可比，需人工阅读原文。' });
    }
  }
  return { conflicts, conditional, unclear, claimCount: all.length, checkpoint: opts.checkpoint || null };
}

module.exports = { detect, claims, CONDITIONS, STANCE };
