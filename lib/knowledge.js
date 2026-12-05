'use strict';
const { createHash } = require('node:crypto');
const { search, configured, SearchError } = require('./zhihu');
const { isOfficialUrl, signals } = require('./trust');
const { synthesize } = require('./knowledge-synthesis');
const { detect } = require('./conflicts');
const examples = require('../fixtures/knowledge-demo.json');

const topics = [
  { id: 'iang', match: /iang|留港.*就业|回港.*就业|非本地.*毕业|應屆|应届/i,
    terms: ['IANG', '非本地毕业生', '非本地畢業生', 'offer', '聘用'], hosts: ['immd.gov.hk'] },
  { id: 'tax', match: /税|稅|tax/i, terms: ['税收居民', '报税', '薪俸税', 'tax'],
    hosts: ['ird.gov.hk', 'chinatax.gov.cn', 'shenzhen.chinatax.gov.cn'] },
  { id: 'commute', match: /通勤|口岸|commut/i, terms: ['通勤', '口岸', '跨境', 'commute'],
    hosts: ['td.gov.hk', 'mtr.com.hk'] }
];

function clean(value, max) {
  return typeof value === 'string'
    ? value.normalize('NFKC').replace(/<[^>]*>/g, ' ').replace(/[^\S\r\n]+/g, ' ').trim().slice(0, max)
    : '';
}

function segment(value) {
  const stop = /^(请问|想知道|我想|帮我|能否|一下|是否|怎么|如何|什么|是不是|需要|可以|吗|呢|the|is|a|to|how|what)$/i;
  return Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(value))
    .filter(({ isWordLike, segment }) => isWordLike && segment.length > 1 && !stop.test(segment))
    .map(({ segment }) => segment.toLowerCase());
}

function planQuery(input) {
  if (!input || typeof input.question !== 'string' || input.question.length > 400 ||
      !input.question.trim() || (input.previousQuestion !== undefined &&
      (typeof input.previousQuestion !== 'string' || input.previousQuestion.length > 400))) {
    throw new SearchError('问题须为 1–400 字，上一问最多 400 字。', 400);
  }
  const question = clean(input.question, 400);
  if (!question) throw new SearchError('请输入可检索的问题。', 400);
  const contextual = /^(那|那么|如果|这种|它|还有|what about|and\b)/i.test(question) &&
    Boolean(input.previousQuestion?.trim());
  const context = contextual ? clean(input.previousQuestion, 400) : '';
  const topic = topics.find(candidate => candidate.match.test(question)) ||
    topics.find(candidate => candidate.match.test(context));
  const keywords = [...new Set([
    ...Array.from(question.matchAll(/(?:非)?[应應][届屆]/g), match => match[0]), ...segment(question), ...segment(context).slice(0, 8), ...(topic?.terms || []).map(word => word.toLowerCase())
  ])].slice(0, 22);
  const stem = (keywords.join(' ') || question).slice(0, 175).trim();
  const hosts = (topic?.hosts || []).flatMap(host => [host, 'www.' + host]);
  return {
    question, topic: topic?.id || 'general', contextual: Boolean(context),
    terms: keywords,
    queries: { zhihu: stem + ' 经验', global: stem + (hosts.length ? ' 官方' : '') },
    globalFilter: hosts.length ? '(' + hosts.map(host => 'host=="' + host + '"').join(' OR ') + ')' : null
  };
}

function canonicalUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|gclid|fbclid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    return url.href;
  } catch {
    return null;
  }
}

function rankEvidence(items, terms, mock = false, keepUnmatched = false) {
  const unique = new Map();
  for (const item of items) {
    const url = mock ? null : canonicalUrl(item.Url);
    const title = clean(item.Title, 300);
    const snippet = clean(item.ContentText, 4200);
    if ((!mock && !url) || (!title && !snippet)) continue;
    const key = url || item.id;
    const origin = clean(item.origin, 40) || '未知渠道';
    const author = clean(item.AuthorName, 120) || null;
    const metadata = signals(item);
    const commercial = metadata.commercial.possible || /付费咨询|立即预约|扫码咨询|商业推广|赞助内容/.test(snippet);
    const host = url && new URL(url).hostname;
    const official = Boolean(url && isOfficialUrl(url));
    const community = Boolean(host && (host === 'zhihu.com' || host.endsWith('.zhihu.com')));
    const grade = mock ? 'mock' : commercial ? 'D' : official ? 'A' : community ? 'C' : 'B';
    const hits = terms.filter(term => title.toLowerCase().includes(term) || snippet.toLowerCase().includes(term));
    if (!keepUnmatched && terms.length && hits.length === 0) continue;
    const titleHits = hits.filter(term => title.toLowerCase().includes(term));
    const relevance = titleHits.length * 4 + hits.length * 2;
    const date = metadata.dated.date || null;
    const votes = Number.isInteger(item.VoteUpCount) && item.VoteUpCount >= 0 ? item.VoteUpCount : null;
    const isCommunity = community || (mock && origin === '模拟知乎');
    const isAnswer = isCommunity && (/^answer$/i.test(item.ContentType) || (url && new URL(url).pathname.includes('/answer/')));
    const highlighted = Boolean(isAnswer && !commercial && titleHits.length && snippet && author && date && votes >= 10);
    const quality = ({ A: 5, B: 2, C: 1, D: -2, mock: 0 })[grade] + Number(Boolean(author)) + Number(Boolean(date));
    const previous = unique.get(key);
    const origins = [...new Set([...(previous?.origins || []), origin])].sort();
    const total = relevance + quality;
    if (previous && previous.ranking.total >= total) {
      previous.origins = origins;
      continue;
    }
    unique.set(key, {
      id: 'e-' + createHash('sha256').update(key).digest('hex').slice(0, 16),
      votes, highlighted, isCommunity, timestamp: date ? Number(item.EditTime || item.CreateTime || item.editTime) : null,
      title: title || '无标题', snippet, url, author, date, grade, commercial, origins,
      ranking: { relevance, quality, total, hits, titleHits }
    });
  }
  return [...unique.values()].sort((a, b) =>
    b.ranking.total - a.ranking.total || b.ranking.relevance - a.ranking.relevance || a.id.localeCompare(b.id));
}

function makeAnswer(evidence, terms) {
  const excerpts = evidence.flatMap(source => {
    if (!source.snippet) return [];
    const sentences = source.snippet.split(/[\n。！？；]+/).map(line => line.trim()).filter(Boolean);
    const score = line => terms.filter(term => line.toLowerCase().includes(term)).length;
    const sentence = sentences.reduce((best, line) => score(line) > score(best) ? line : best, sentences[0] || '');
    return sentence ? [{ evidenceId: source.id, text: sentence.slice(0, 300) }] : [];
  }).slice(0, 3);
  return {
    method: 'extractive',
    text: excerpts.length ? '以下是与问题相关的检索片段。请结合来源、日期和适用条件阅读。'
      : '目前缺少可用于回答的相关摘要。可补充地区、对象或时间后再查。',
    excerpts
  };
}

async function explore(input, { isConfigured = configured, searcher = search, generate = synthesize, onLive = () => {}, signal } = {}) {
  const plan = planQuery(input);
  const requested = input.mode === undefined ? 'auto' : input.mode;
  if (!['auto', 'live', 'mock'].includes(requested)) throw new SearchError('未知检索模式。', 400);
  const mock = requested === 'mock' || (requested === 'auto' && !isConfigured());
  const warnings = ['排序分数用于检索导航。来源分级反映出处与可见信号。搜索摘要需要回到原文核对。'];
  let rows = [];
  let partial = false;
  const providers = {};
  if (mock) {
    rows = examples[plan.topic] || [];
    providers.zhihu = providers.global = { status: 'skipped', count: 0 };
    warnings.unshift(requested === 'mock'
      ? '当前为离线演示。所有样例都是虚构数据，仅用于展示交互。'
      : '未配置知乎密钥，已进入离线演示。所有样例都是虚构数据，仅用于展示交互。');
    if (!rows.length) warnings.push('该主题没有离线样例。可试用 IANG、跨境报税或跨境通勤。');
  } else {
    if (!isConfigured()) throw new SearchError('尚未配置知乎 Access Secret。', 503);
    await onLive();
    const kinds = ['zhihu', 'global'];
    const results = await Promise.allSettled(kinds.map(async kind => searcher(kind, plan.queries[kind], {
      count: 8, signal, ...(kind === 'global' && plan.globalFilter ? { filter: plan.globalFilter } : {})
    })));
    if (results.every(result => result.status === 'rejected')) {
      const throttled = results.some(result => result.reason instanceof SearchError && result.reason.status === 429);
      throw new SearchError(throttled ? '搜索服务额度或频率受限。' : '知乎及全网搜索均失败，请检查服务权限或连接。', throttled ? 429 : 502);
    }
    results.forEach((result, index) => {
      const kind = kinds[index];
      if (result.status === 'rejected') {
        partial = true;
        providers[kind] = { status: 'failed', count: 0 };
      } else {
        const { items } = result.value;
        rows.push(...items);
        providers[kind] = { status: items.length ? 'ok' : 'empty', count: items.length };
      }
    });
    if (partial) warnings.push('有一路检索失败，当前结果的覆盖范围有限。');
    if (plan.globalFilter && providers.global.status === 'empty') warnings.push('定向全网检索未返回结果，需另行核对相关机构原文。');
  }

  const evidence = rankEvidence(rows, plan.terms, mock);
  const report = detect(evidence.map(item => ({ title: item.title, text: item.snippet })));
  const comparisons = [...report.conflicts, ...report.conditional, ...report.unclear].slice(0, 12)
    .map(({ aDoc, bDoc, aText, bText, kind, reason, reason_hint }) => ({
      kind, reason: reason_hint || reason,
      excerpts: [{ evidenceId: evidence[aDoc].id, text: aText }, { evidenceId: evidence[bDoc].id, text: bText }]
    }));
  if (!comparisons.length) warnings.push('有限的文本规则未标出差异，仍需核对原文，尤其是时间和适用对象。');
  if (!mock && !evidence.some(item => item.grade === 'A')) warnings.push('当前结果中缺少识别到的政府来源。');
  let answer = makeAnswer(evidence, plan.terms);
  if (input.synthesis !== false && !mock && evidence.some(source => source.snippet && source.url)) {
    try {
      const claims = await generate(plan, evidence, {
        previousQuestion: plan.contextual ? input.previousQuestion : undefined, signal
      });
      answer = { method: 'zhida', text: '', excerpts: [], claims };
    } catch (error) {
      const reason = error instanceof SearchError ? error.message : '知乎直答未返回可核对引用的回答。';
      answer.notice = reason + '以下展示检索摘录。';
    }
  }
  return { mode: mock ? 'mock' : 'live', plan, partial, providers, evidence, answer, comparisons, warnings };
}

async function handleExplore(req, res, json, onLive, signal) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 8192) {
      req.resume();
      return json(res, 413, { error: '请求过大。' });
    }
    chunks.push(chunk);
  }
  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return json(res, 400, { error: '请输入有效的 JSON。' });
  }
  return json(res, 200, await explore(input, { onLive, signal }));
}

module.exports = { explore, handleExplore, planQuery, rankEvidence, segment };
