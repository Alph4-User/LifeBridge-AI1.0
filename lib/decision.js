'use strict';
// 现金流与通勤计算（沿用 v0.1 口径，保持可复算）+ 非财务因素分项。
//
// 评审指出：语言、职业成长、家人、社交圈只靠一个权重条代表是不够的。
// 这里把它们拆成用户自评的独立维度，并与财务结果**并列展示**而非加总，
// 避免把不可比的东西压成一个分数。

const ids = ['hk', 'sz', 'cross'];
const MIN_SAVINGS_GAP = 1000; // RMB per month
const MIN_COMMUTE_GAP = 10;   // hours per month

const NON_FINANCIAL = [
  { id: 'career', label: '职业成长机会' },
  { id: 'language', label: '语言与工作语言适应' },
  { id: 'family', label: '与家人的距离' },
  { id: 'social', label: '社交圈与归属感' },
  { id: 'identity', label: '身份与长期居留规划' }
];

function validPreferences(value) {
  const { weights, ratings } = value || {};
  return Array.isArray(weights) && weights.length === 4
    && weights.every(w => Number.isInteger(w) && w >= 0)
    && weights.reduce((sum, w) => sum + w, 0) === 100
    && Array.isArray(ratings) && ratings.length === 2
    && ratings.every((scores, i) => Array.isArray(scores) && scores.length === ids.length
      && scores.every(score => score === null ? weights[i + 2] === 0
        : Number.isInteger(score) && score >= 1 && score <= 5));
}

function compare({ paths, weight = 50, preferences } = {}, {derived=false} = {}) {
  if (!Array.isArray(paths) || paths.length !== 3 || new Set(paths.map(p => p.id)).size !== 3 || !paths.every(p => ids.includes(p.id))) {
    throw Error('需要三个不同方案');
  }
  if (!Number.isFinite(weight) || weight < 0 || weight > 100) throw Error('权重无效');

  if (preferences !== undefined && !validPreferences(preferences)) throw Error('偏好权重或自评无效');

  const rows = paths.map(p => {
    for (const k of ['salary', 'rent', 'other', 'deductions', 'travel', 'rate', 'minutes']) {
      // Currency conversion and up to 60 validated ledger entries can exceed the input-field cap.
      const max=derived&&['salary','rent','other','deductions'].includes(k)?1e14:1e8;
      if (typeof p[k] !== 'number' || !Number.isFinite(p[k]) || p[k] < 0 || p[k] > max) throw Error('无效输入: ' + k);
    }
    if (p.rate <= 0 || p.minutes > 1440) throw Error('汇率或时间无效');
    const monthly = (p.salary - p.rent - p.other - p.deductions - p.travel) * p.rate;
    return { id: p.id, monthly, yearly: monthly * 12, hours: p.minutes * 22 / 60 };
  });

  const ms = rows.map(r => r.monthly), hs = rows.map(r => r.hours);
  // Relative 0–1 scale across the three paths. Differences smaller than a meaningful gap
  // (¥1,000 a month, 10 commuting hours a month) are scaled against that gap around 0.5,
  // so ¥10 of difference no longer shows up as 0 vs 100 points.
  const norm = (v, a, gap) => {
    const lo = Math.min(...a), hi = Math.max(...a);
    if (hi - lo >= gap) return (v - lo) / (hi - lo);
    return 0.5 + (v - (hi + lo) / 2) / gap;
  };
  return rows.map(r => {
    const savings = norm(r.monthly, ms, MIN_SAVINGS_GAP), commute = 1 - norm(r.hours, hs, MIN_COMMUTE_GAP);
    if (!preferences) {
      return { ...r, score: Math.round(100 * (weight / 100 * savings + (1 - weight / 100) * commute)) };
    }
    const factors = [savings, commute, ...preferences.ratings.map(scores => {
      const rating = scores[ids.indexOf(r.id)];
      return rating === null ? null : (rating - 1) / 4;
    })];
    const points = preferences.weights.map((w, i) => w ? w * factors[i] : 0);
    const score = preferences.weights.slice(2).some(Boolean)
      ? Math.round(points.reduce((sum, point) => sum + point, 0))
      : Math.round(100 * (preferences.weights[0] / 100 * savings + (1 - preferences.weights[0] / 100) * commute));
    return { ...r, score, points };
  });
}

// 非财务因素：用户对每条路径逐项自评 1-5。不与钱加总，单独呈现强弱项。
function summarizeNonFinancial(ratings = {}) {
  const out = {};
  for (const pid of ids) {
    const r = (ratings && ratings[pid]) || {};
    const filled = NON_FINANCIAL.filter(f => typeof r[f.id] === 'number' && Number.isInteger(r[f.id]) && r[f.id]>=1 && r[f.id]<=5);
    const vals = filled.map(f => Math.min(5, Math.max(1, Number(r[f.id]))));
    const tied = vals.length > 0 && Math.max(...vals) === Math.min(...vals);
    out[pid] = {
      filledCount: filled.length,
      total: NON_FINANCIAL.length,
      items: filled.map((f, i) => ({ id: f.id, label: f.label, value: vals[i] })),
      tied,
      // 全部打分相同时不编造强弱项
      strongest: filled.length && !tied ? filled[vals.indexOf(Math.max(...vals))].label : null,
      weakest: filled.length && !tied ? filled[vals.indexOf(Math.min(...vals))].label : null,
      note: '自评值由用户填写，不参与财务评分，也不构成推荐。'
    };
  }
  return out;
}

module.exports = { compare, validPreferences, summarizeNonFinancial, NON_FINANCIAL };
