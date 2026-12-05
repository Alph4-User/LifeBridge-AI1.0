'use strict';
// 官方规则表：每条规则声明「条件 → 结论」，用于把"说法不同"还原为"条件不同"。
// 规则内容来自官方页面，但本文件是人工摘录的静态快照，不是实时抓取。
// 任何结论都必须携带 official 链接与 asOf 日期，供用户自行核对。

const RULES = [
  {
    id: 'iang-fresh',
    checkpoint: 'identity',
    label: 'IANG · 应届',
    // 条件：毕业日起 6 个月内递交
    when: { withinMonthsOfGraduation: 6 },
    conclusion: '毕业日起六个月内递交申请，无须事先获得聘用。',
    official: 'https://www.immd.gov.hk/hks/faq/non-local-graduates-return-employment-arrangement.html',
    officialName: '香港入境事务处 · 非本地毕业生留港/回港就业安排 FAQ',
    asOf: '2026-12-03'
  },
  {
    id: 'iang-returning',
    checkpoint: 'identity',
    label: 'IANG · 非应届（回港）',
    when: { afterMonthsOfGraduation: 6 },
    conclusion: '毕业超过六个月后申请，须已获得香港雇主聘用。',
    official: 'https://www.immd.gov.hk/hks/faq/non-local-graduates-return-employment-arrangement.html',
    officialName: '香港入境事务处 · 非本地毕业生留港/回港就业安排 FAQ',
    asOf: '2026-12-03'
  },
  {
    id: 'tax-residence',
    checkpoint: 'tax',
    label: '内地税收居民判定',
    when: { always: true },
    conclusion:
      '内地税收居民按「境内有住所」（因户籍、家庭、经济利益关系而习惯性居住）或「无住所但一个纳税年度内累计居住满 183 天」判定；被认定为内地税收居民的，就全球所得在内地申报。香港身份或永居本身不自动改变这一判定。',
    caveat:
      '能否适用内地与香港的避免双重征税安排、已缴税款如何抵免、是否需要补税，必须向税务机关或专业人士核实。本工具不做个人税务判定。',
    official: 'https://www.allbrightlaw.com/SH/CN/10475/328d16c0e7a219c9.aspx',
    officialName: '第三方解读：锦天城 · 跨境个人所得税居民判定分析',
    asOf: '2026-12-03'
  },
  {
    id: 'tax-qianhai-scope',
    checkpoint: 'tax',
    label: '前海/南沙优惠的适用对象',
    when: { always: true },
    conclusion:
      '前海、南沙等区域的个人所得税优惠，其公开实施办法针对的是「香港居民」等特定身份群体，不等于内地户籍的港校毕业生自动适用。',
    caveat: '是否符合某项区域优惠，须按该办法原文的身份与任职条件逐条核对，并向当地税务机关确认。',
    official: 'https://www.allbrightlaw.com/SH/CN/10475/328d16c0e7a219c9.aspx',
    officialName: '第三方解读：锦天城 · 跨境个人所得税居民判定分析',
    asOf: '2026-12-03'
  }
];

// 按用户档案匹配适用规则。返回 {applicable, notApplicable}，
// 让 UI 能同时展示"对你适用的"和"对别人适用但对你不适用的"——
// 后者正是社区里看起来"互相矛盾"的那些说法的来源。
function matchRules(profile, checkpoint) {
  const months = monthsSinceGraduation(profile);
  const pool = RULES.filter(r => !checkpoint || r.checkpoint === checkpoint);
  const applicable = [];
  const notApplicable = [];
  for (const r of pool) {
    let ok;
    if (r.when.always) ok = null;
    else if (months === null) ok = null; // 未填毕业日期，无法判定
    else if (typeof r.when.withinMonthsOfGraduation === 'number') ok = iangDeadline(profile).track === 'fresh';
    else if (typeof r.when.afterMonthsOfGraduation === 'number') ok = iangDeadline(profile).track === 'returning';
    else ok = null;
    if (ok === true) applicable.push(r);
    else if (ok === false) notApplicable.push(r);
    else { applicable.push({ ...r, undetermined: true }); }
  }
  return { applicable, notApplicable, monthsSinceGraduation: months };
}

function monthsSinceGraduation(profile) {
  const g = profile && profile.graduationDate;
  if (!g) return null;
  const d = new Date(g + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10)!==g) return null;
  const now = profile.today ? new Date(profile.today + 'T00:00:00Z') : new Date();
  if (!Number.isFinite(now.getTime()) || now < d) return null;
  return (now - d) / (1000 * 60 * 60 * 24 * 30.4375);
}

// IANG 六个月窗口倒计时。只做日期算术，不判定签证资格。
function iangDeadline(profile) {
  const g = profile && profile.graduationDate;
  if (!g) return { known: false, reason: '未填写毕业日期' };
  const d = new Date(g + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10)!==g) return { known: false, reason: '毕业日期无效' };
  const deadline = new Date(d.getTime());
  const day=d.getUTCDate(); deadline.setUTCDate(1); deadline.setUTCMonth(deadline.getUTCMonth()+6); const last=new Date(Date.UTC(deadline.getUTCFullYear(),deadline.getUTCMonth()+1,0)).getUTCDate(); deadline.setUTCDate(Math.min(day,last));
  const today = profile.today ? new Date(profile.today + 'T00:00:00Z') : new Date();
  if (!Number.isFinite(today.getTime())) return {known:false,reason:'日期无效'};
  today.setUTCHours(0,0,0,0);
  if(today<d)return {known:false,reason:'尚未毕业，暂不判断申请轨道'};
  const daysLeft = Math.round((deadline - today) / 86400000);
  return {
    known: true,
    deadline: deadline.toISOString().slice(0, 10),
    daysLeft,
    expired: daysLeft < 0,
    track: daysLeft >= 0 ? 'fresh' : 'returning',
    note: daysLeft >= 0
      ? '在此日期前递交，按官方 FAQ 无须事先获得聘用。'
      : '已超过毕业后六个月，按官方 FAQ 须先获得香港雇主聘用。',
    official: 'https://www.immd.gov.hk/hks/faq/non-local-graduates-return-employment-arrangement.html',
    disclaimer: '日期由毕业日推算，仅作提醒；实际受理以入境事务处为准。'
  };
}

module.exports = { RULES, matchRules, iangDeadline, monthsSinceGraduation };
