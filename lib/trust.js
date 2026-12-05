'use strict';
// 信任信号：不打总分，不排名。只并列陈列四个可独立核对的事实标签。
// 设计约束（来自评审）：
//  1) 不给总分——总分会把"认证机构号"奖励成高可信，而机构可能有商业利益。
//  2) "可追溯"对所有知乎规范链接都是满分，没有区分度，故不作为评分项，
//     只作为链接是否可点的布尔事实。
//  3) 增加"可能利益相关"标记，明确提示而非惩罚。

// 可能存在商业利益的账号特征（出现在作者名或签名中）。
// 这是启发式提示，不是对机构的事实指控。
const COMMERCIAL_HINTS = [
  '留学', '移民', '中介', '咨询', '顾问', '规划师', '机构', '教育科技',
  '择校', '留学申请', '移民服务', '律所', '税务师',
  '事务所', '升学', '招生'
];

const OFFICIAL_DOMAINS = [
  'immd.gov.hk', 'ird.gov.hk', 'gov.hk', 'gov.cn', 'chinatax.gov.cn'
];

function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}}
function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

function isOfficialUrl(url) {
  const h = hostOf(url);
  return OFFICIAL_DOMAINS.some(d => h === d || h.endsWith('.' + d));
}

// 返回四个并列标签 + 一个 boolean。调用方按原样展示，不聚合。
function signals(item, opts = {}) {
  const today = opts.today ? new Date(opts.today + 'T00:00:00Z') : new Date();

  // 1. 作者身份：展示原始字段，不转成分数
  const name = item.AuthorName || item.authorName || '';
  const badge = item.AuthorBadgeText || item.authorBadge || '';
  const headline = item.Headline || item.AuthorSignature || '';
  let identity;
  if (badge) identity = badge;
  else if (name) identity = '未提供认证信息';
  else identity = '作者信息缺失';

  // 2. 发布/编辑时间：展示日期与距今天数，不转成分数
  const ts = item.EditTime || item.CreateTime || item.editTime || null;
  let dated = { known: false, text: '时间未知' };
  if (ts) {
    const d = new Date(Number(ts) * 1000);
    if (!Number.isNaN(d.getTime())) {
      const days = Math.floor((today - d) / 86400000);
      dated = {
        known: true,
        date: d.toISOString().slice(0, 10),
        days,
        text: d.toISOString().slice(0, 10) + (days >= 0 ? `（${days} 天前）` : '')
      };
    }
  }

  // 3. 是否有官方依据：由调用方传入已匹配的官方规则链接
  const official = opts.officialRule
    ? { has: true, name: opts.officialRule.officialName, url: opts.officialRule.official, asOf: opts.officialRule.asOf }
    : { has: false, text: '无官方依据对应' };

  // 4. 是否可能利益相关
  const blob = (name + ' ' + badge + ' ' + headline).toLowerCase();
  const hit = COMMERCIAL_HINTS.filter(k => blob.includes(k.toLowerCase()));
  const commercial = {
    possible: hit.length > 0,
    basis: hit.slice(0, 3),
    text: hit.length > 0 ? '可能利益相关（账号含商业服务特征）' : '未发现明显商业特征'
  };

  return {
    identity,
    author: name || null,
    headline: headline ? String(headline).slice(0, 120) : null,
    dated,
    official,
    commercial,
    traceable: Boolean(safeUrl(item.Url || item.url)),
    url: safeUrl(item.Url || item.url),
    disclaimer: '以上为来源属性，非实时验证，不代表内容真实性。'
  };
}

module.exports = { signals, isOfficialUrl, COMMERCIAL_HINTS };
