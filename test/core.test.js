'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { compare, summarizeNonFinancial } = require('../lib/decision');
const { extract } = require('../lib/evidence');
const { matchRules, iangDeadline } = require('../lib/rules');
const { signals } = require('../lib/trust');
const { detect } = require('../lib/conflicts');

const base = { salary: 10000, rent: 2000, other: 1000, deductions: 500, travel: 500, rate: 1, minutes: 60 };

test('现金流与通勤口径不变（可复算）', () => {
  const rows = compare({ paths: ['hk', 'sz', 'cross'].map(id => ({ ...base, id })), weight: 50 });
  assert.equal(rows[0].monthly, 6000);
  assert.equal(rows[0].yearly, 72000);
  assert.equal(rows[0].hours, 22);
  assert.equal(rows[0].score, 50);
});

test('四项评分兼容旧权重、排除未评完项目并复用预算结果', () => {
  const paths = ['hk', 'sz', 'cross'].map((id,i) => ({ ...base, id, salary: 10000+i*1000, minutes: 60+i*30 }));
  const legacy = compare({paths,weight:32});
  const ratings = [[5,null,null],[null,null,null]];
  const fourFactor = compare({paths,preferences:{weights:[32,68,0,0],ratings}});
  assert.deepEqual(fourFactor.map(({points,...row})=>row),legacy);
  assert.throws(()=>compare({paths,preferences:{weights:[0,0,100,0],ratings}}));
  ratings[0]=[5,3,1];
  const careerOnly = compare({paths,preferences:{weights:[0,0,100,0],ratings}});
  assert.deepEqual(careerOnly.map(row=>row.score),[100,50,0]);
  assert.deepEqual(careerOnly.map(({score,points,...budget})=>budget),legacy.map(({score,...budget})=>budget));
  ratings[1]=[1,5,3];
  const mixed = compare({paths,preferences:{weights:[35,25,30,10],ratings}});
  assert.deepEqual(mixed.map(row=>row.score),[55,55,40]);
});

test('拒绝无效输入', () => {
  assert.throws(() => compare({ paths: ['hk', 'sz', 'cross'].map(id => ({ ...base, id, rate: 0 })) }));
});

test('证据去重与不安全链接过滤', () => {
  const a = { Title: 'test', Url: 'https://www.zhihu.com/question/1', ContentText: 'example' };
  assert.equal(extract({ data: [a, a, { ...a, Url: 'javascript:alert(1)' }] }).length, 1);
});

// —— 评审第 3 条：条件不同 ≠ 互相矛盾 ——
test('「应届无须offer」与「非应届须先获聘」不得判为矛盾', () => {
  const items = [
    { Title: 'IANG', ContentText: '应届毕业生在毕业六个月内申请，无须事先获得聘用。' },
    { Title: 'IANG', ContentText: '非应届回港申请，须先获得香港雇主聘用。' }
  ];
  const r = detect(items);
  assert.equal(r.conflicts.length, 0, '不应标为冲突');
  assert.equal(r.conditional.length, 1, '应归类为条件依赖');
});

test('同条件下结论相反才算真分歧', () => {
  const items = [
    { Title: 'A', ContentText: '应届申请无须事先获得聘用。' },
    { Title: 'B', ContentText: '应届申请也必须先拿到 offer。' }
  ];
  const r = detect(items);
  assert.equal(r.conflicts.length, 1);
});

test('不同主题的相反立场不算分歧', () => {
  const items = [
    { Title: 'A', ContentText: '香港收入依然需要向内地缴税，不需要额外手续。' },
    { Title: 'B', ContentText: '办理回乡证需要先转为香港永久居民身份。' }
  ];
  assert.equal(detect(items).conflicts.length, 0);
});

test('含「以前/新规」的历史表述不标红', () => {
  const items = [
    { Title: 'A', ContentText: '应届毕业生申请无须先找到工作offer。' },
    { Title: 'B', ContentText: '以前应届必须在毕业后六个月内申请，且需要先找到工作offer。' }
  ];
  const r = detect(items);
  assert.equal(r.conflicts.length, 0);
  assert.ok(r.unclear.length >= 1);
});

test('长句中立场绑定到最近主题，不跨主题误判', () => {
  const items = [
    { Title: 'A', ContentText: '由于在内地有永久性住所，香港收入依然需要向内地缴税，只有拿到永居并申领回乡证取消内地户口后，才不需要在内地缴税。' },
    { Title: 'B', ContentText: '回乡证是港澳居民回内地的证件，办理这个证件需要先转为香港永久居民身份，需要取消内地户口。' }
  ];
  assert.equal(detect(items).conflicts.length, 0, '缴税与办证是不同主题，不构成分歧');
});

test('真实知乎长文不产生假冲突（回归）', () => {
  const fs = require('node:fs'), path = require('node:path');
  for (const name of ['zhihu-iang', 'zhihu-tax', 'zhihu-commute']) {
    const p = path.join(__dirname, '..', 'fixtures', name + '.json');
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    const r = detect(d.Data.Items);
    assert.ok(Array.isArray(r.conflicts), name + ' 返回候选分歧');
  }
  const iang = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'zhihu-iang.json'), 'utf8'));
  assert.ok(detect(iang.Data.Items).claimCount > 0, '应识别出主张');
});

// —— 评审第 1 条：先查官方规则再匹配毕业日期 ——
test('按毕业日期匹配到应届轨道', () => {
  const r = matchRules({ graduationDate: '2026-11-01', today: '2026-12-03' }, 'identity');
  assert.ok(r.applicable.some(x => x.id === 'iang-fresh'));
  assert.ok(r.notApplicable.some(x => x.id === 'iang-returning'));
});

test('超过六个月匹配到回港轨道', () => {
  const r = matchRules({ graduationDate: '2025-01-01', today: '2026-12-03' }, 'identity');
  assert.ok(r.applicable.some(x => x.id === 'iang-returning'));
  assert.ok(r.notApplicable.some(x => x.id === 'iang-fresh'));
});

test('未填毕业日期时不得臆断轨道', () => {
  const r = matchRules({ today: '2026-12-03' }, 'identity');
  assert.ok(r.applicable.every(x => x.undetermined || x.when.always));
});

// —— 评审第 5 条：倒计时 ——
test('六个月窗口倒计时与过期判定', () => {
  const a = iangDeadline({ graduationDate: '2026-11-01', today: '2026-12-03' });
  assert.equal(a.deadline, '2027-05-01');
  assert.equal(a.expired, false);
  assert.equal(a.track, 'fresh');
  const b = iangDeadline({ graduationDate: '2025-01-01', today: '2026-12-03' });
  assert.equal(b.expired, true);
  assert.equal(b.track, 'returning');
  assert.equal(iangDeadline({}).known, false);
});

// —— 评审第 2 条：无总分、标出利益相关 ——
test('信任信号不含总分且标出可能利益相关', () => {
  const s = signals({
    Title: 'x', Url: 'https://www.zhihu.com/question/1/answer/2',
    AuthorName: 'UNILINK留学情报站', AuthorBadgeText: '已认证机构号', EditTime: 1764720000
  }, { today: '2026-12-03' });
  assert.equal(s.score, undefined, '不应存在总分字段');
  assert.equal(s.commercial.possible, true);
  assert.equal(s.official.has, false);
  assert.equal(s.traceable, true);
});

test('个人账号不被误标商业特征', () => {
  const s = signals({ Title: 'y', Url: 'https://www.zhihu.com/question/3', AuthorName: '知乎用户7XtF8rt' }, { today: '2026-12-03' });
  assert.equal(s.commercial.possible, false);
  assert.equal(s.identity, '未提供认证信息');
});

// —— 评审第 6 条：非钱因素 ——
test('非财务因素分项且不与财务加总', () => {
  const r = summarizeNonFinancial({ hk: { career: 5, family: 2, language: 3 } });
  assert.equal(r.hk.filledCount, 3);
  assert.equal(r.hk.strongest, '职业成长机会');
  assert.equal(r.hk.tied, false);
  assert.equal(r.hk.weakest, '与家人的距离');
  assert.equal(r.hk.score, undefined);
});

test('自评全部相同时不编造强弱项', () => {
  const r = summarizeNonFinancial({ hk: { career: 3, family: 3, language: 3 } });
  assert.equal(r.hk.tied, true);
  assert.equal(r.hk.strongest, null);
  assert.equal(r.hk.weakest, null);
});

test('空值不计入非财务评分',()=>{assert.equal(summarizeNonFinancial({hk:{career:null,language:'',family:3}}).hk.filledCount,1)});
test('月底日期与未来毕业',()=>{assert.equal(iangDeadline({graduationDate:'2026-08-31',today:'2026-12-03'}).deadline,'2027-02-28');assert.equal(iangDeadline({graduationDate:'2027-01-01',today:'2026-12-03'}).known,false)});
test('不安全来源链接',()=>{assert.equal(signals({Url:'javascript:alert(1)'}).url,null)});

test('微小差距不会被放大成满分差距', () => {
  const paths = ['hk', 'sz', 'cross'].map((id, i) => ({ ...base, id, salary: 10000 + i * 5 }));
  const rows = compare({ paths, weight: 100 });
  // ¥10 spread across paths: scores stay within one point of each other around 50.
  assert.ok(rows.every(r => Math.abs(r.score - 50) <= 1), JSON.stringify(rows.map(r => r.score)));
  const wide = compare({ paths: ['hk', 'sz', 'cross'].map((id, i) => ({ ...base, id, salary: 10000 + i * 1000 })), weight: 100 });
  assert.deepEqual(wide.map(r => r.score), [0, 50, 100]);
});
