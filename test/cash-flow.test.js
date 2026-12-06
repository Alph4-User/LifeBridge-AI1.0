const test = require('node:test');
const assert = require('node:assert/strict');

test('一次性支出只影响发生月份的净额，并留在后续累计值中', async () => {
  const {projectCashFlow} = await import('../src/cash-flow.mjs');
  const rows = projectCashFlow(2500, {month:1, amount:6000});
  assert.equal(rows.length,12);
  assert.deepEqual(rows[0], {month:1, net:-3500, cumulative:-3500});
  assert.deepEqual(rows[1], {month:2, net:2500, cumulative:-1000});
  assert.deepEqual(rows[11], {month:12, net:2500, cumulative:24000});
  assert.equal(projectCashFlow(2500)[11].cumulative,30000);
  const fractional = projectCashFlow(2500.125, {month:12, amount:0.25});
  assert.equal(fractional[10].cumulative,27501.375);
  assert.equal(fractional[11].cumulative,30001.25);
});

test('情景推演默认对称，不确定区间按时间平方根变宽', async () => {
  const {projectPhasedForecast} = await import('../src/cash-flow.mjs');
  const rows = projectPhasedForecast(5000, 1000);
  assert.equal(rows[11].cumulative, 60000);
  // symmetric around the base line
  assert.equal(rows[11].high - rows[11].cumulative, rows[11].cumulative - rows[11].low);
  // ±1000 a month, independent: after 4 months ±2000, after 9 months ±3000 (not 4000 / 9000)
  assert.equal(Math.round(rows[3].high - rows[3].cumulative), 2000);
  assert.equal(Math.round(rows[8].high - rows[8].cumulative), 3000);
  // negative balance slopes down
  assert.ok(projectPhasedForecast(-800, 0)[11].cumulative < 0);
});

test('真实一年模拟：税单和年终钱让曲线拐弯，结果可复现', async () => {
  const {simulateYear} = await import('../src/life-sim.mjs');
  const ctx = {path:'hk', monthly:9000, salary:25000, rent:8000, living:5000, hkTax:600, moving:false};
  const a = simulateYear(ctx, {start:1}), b = simulateYear(ctx, {start:1});
  assert.deepEqual(a, b);                          // seeded: same input, same picture
  assert.equal(a.length, 12);
  assert.ok(a[0].net < 9000 - 4000 + 25000 * 1.6); // January: tax bill (75% of 7,200) out, bonus maybe in
  const noBonus = simulateYear(ctx, {start:1, params: (await import('../src/sim-params.mjs')).buildParams(
    (await import('../src/sim-params.mjs')).SIM_ENTRIES.map(e => e.id === 'hk.bonusShare' ? {...e, value:0} : e))});
  assert.ok(noBonus[0].net < 9000 - 4000);        // without a bonus the January tax bill pulls the month down
  assert.ok(a.every(r => r.low <= r.mid && r.mid <= r.high));
  const sz = simulateYear({path:'sz', monthly:6000, salary:15000, rent:4000, living:4000, moving:true}, {start:3});
  assert.ok(sz[0].net < 0 && sz[1].net > 6000);   // big first month, two rent-free months after
  assert.throws(() => simulateYear({monthly:NaN}));
});

test('每个模拟参数都有出处，没有出处的必须明说是设定或惯例', async () => {
  const {SIM_ENTRIES} = await import('../src/sim-params.mjs');
  for (const e of SIM_ENTRIES) {
    assert.ok(['sourced', 'rule', 'assumed', 'ref'].includes(e.status), e.id);
    if (e.status === 'sourced' || e.status === 'ref') {
      assert.ok(e.source?.url?.startsWith('https://'), e.id + ' needs a link');
      assert.match(e.source.date, /^20\d\d/, e.id + ' needs a date');
      assert.ok(e.source.publisher && e.source.title, e.id);
      assert.ok(e.verify?.needles?.length, e.id + ' needs something to verify');
    }
    assert.ok(e.note, e.id + ' needs a plain-language note');
  }
  assert.ok(SIM_ENTRIES.filter(e => e.status === 'assumed').length <= 3); // keep invented numbers few (spell length, spread, and the sample start values)
  for (const e of SIM_ENTRIES.filter(e => e.status === 'assumed' && !e.path)) assert.ok(e.display, e.id + ' needs text to show');
});

test('页面上的假设文字由真正使用的数字生成，没有第二套', async () => {
  const {SIM_ENTRIES, buildParams, assumptionLines} = await import('../src/sim-params.mjs');
  const changed = buildParams(SIM_ENTRIES.map(e => e.id === 'hk.raiseMean' ? {...e, value: 0.031} : e));
  assert.ok(assumptionLines(changed).some(l => l.includes('3.1%')));
  assert.ok(!assumptionLines().some(l => l.includes('3.1%')));
});

test('默认模型里不再有我们自己编的概率事件', async () => {
  const {simulateYear} = await import('../src/life-sim.mjs');
  const rows = simulateYear({path:'hk', monthly:9000, salary:25000, rent:8000, living:5000, hkTax:600, moving:false}, {start:1});
  const names = rows.flatMap(r => r.events.map(e => e.name)).join('|');
  for (const invented of ['暑假旅行', '黄金周', '双十一', '中秋', '春节回家']) assert.ok(!names.includes(invented), invented);
  // the only chance-based events are the ones with published rates
  assert.ok(rows.flatMap(r => r.events).filter(e => e.chance !== undefined).every(e => /年终|调薪/.test(e.name)));
});

test('一年平均失业月数 = 公布的失业率 × 12', async () => {
  const {simulateRuns} = await import('../src/life-sim.mjs');
  const {SIM_ENTRIES, buildParams} = await import('../src/sim-params.mjs');
  const off = id => ['bonusShare', 'raiseShare'].some(k => id.endsWith(k));
  const params = buildParams(SIM_ENTRIES.map(e => off(e.id) ? {...e, value: 0} : e));
  const salary = 10000, runs = 20000;
  const {totals} = simulateRuns({path:'hk', monthly:salary, salary, rent:0, hkTax:0, moving:false}, {runs, start:1, params});
  // monthly = salary, so a jobless month costs exactly `salary` of the 12 x salary
  const lost = totals[11].reduce((sum, v) => sum + (12 * salary - v), 0) / runs / salary;
  assert.ok(Math.abs(lost - 12 * params.work.hk.unemployment) < 0.06, 'got ' + lost);
});

test('深圳年终奖按单独计税规则扣税', async () => {
  const {szBonusTax} = await import('../src/life-sim.mjs');
  assert.equal(Math.round(szBonusTax(24000)), 24000 * .03);              // 2,000/month bracket: 3%
  assert.equal(Math.round(szBonusTax(60000)), Math.round(60000 * .1 - 210)); // 5,000/month: 10% - 210
  assert.equal(szBonusTax(0), 0);
});

test('搬家成本与页面写明的假设一致', async () => {
  const { simulateYear } = await import('../src/life-sim.mjs');
  const rent = 4000;
  const base = { path: 'sz', monthly: 6000, salary: 15000, rent, living: 4000, hkTax: 0 };
  const moved = simulateYear({ ...base, moving: true }, { start: 1 });
  const stayed = simulateYear({ ...base, moving: false }, { start: 1 });
  // 押一付三 = 1 month deposit + 0.5 month agent fee on top of the rent already budgeted
  assert.equal(Math.round(stayed[11].mid - moved[11].mid), rent * 1.5);
  // Hong Kong: 2 months deposit + 0.5 month agent fee
  const hk = { path: 'hk', monthly: 9000, salary: 25000, rent: 8000, living: 5000, hkTax: 600 };
  const d = simulateYear({ ...hk, moving: false }, { start: 1 })[11].mid - simulateYear({ ...hk, moving: true }, { start: 1 })[11].mid;
  assert.equal(Math.round(d), 8000 * 2.5);
});

test('虚线基准用页面显示的月结余，而不是扣掉账本后的数', async () => {
  const { simulateYear } = await import('../src/life-sim.mjs');
  const rows = simulateYear({ path: 'sz', monthly: 5000, baseline: 5600, salary: 15000, rent: 4000, living: 4000, hkTax: 0, moving: false });
  assert.equal(rows[11].baseline, 5600 * 12);
});

test('抽样出来的具体一年，和阴影带、中位线来自同一批模拟', async () => {
  const {simulateRuns, simulateYear} = await import('../src/life-sim.mjs');
  const ctx = {path:'hk', monthly:9000, salary:25000, rent:8000, living:5000, hkTax:600, moving:false};
  const raw = simulateRuns(ctx, {runs:400, start:1}), rows = simulateYear(ctx, {start:1});
  assert.equal(raw.totals.length, 12);
  assert.ok(raw.totals.every(m => m.length === 400));
  const finals = [...raw.totals[11]].sort((a, b) => a - b);
  assert.equal(Math.round((finals[199] + finals[200]) / 2), Math.round(rows[11].mid));
  // the paths really differ: some lives bend (jobless stretch / no bonus), not all one straight line
  const ends = new Set(raw.totals[11].map(v => Math.round(v / 1000)));
  assert.ok(ends.size > 20);
});
test('multi-year simulation: one year is unchanged, later years keep the raise and repeat taxes but not one-off costs', async () => {
  const { simulateRuns, simulateYear } = await import('../src/life-sim.mjs');
  const ctx = { path: 'hk', monthly: 9000, salary: 25000, rent: 8000, living: 5000, hkTax: 600, moving: true, items: [{ name: '学费', kind: 'expense', amount: 30000, freq: 'once', yearMonth: '2027-09', paths: ['hk'] }] };
  const one = simulateYear(ctx, { start: 1, startYear: 2027 }), three = simulateYear(ctx, { start: 1, startYear: 2027, years: 3 });
  assert.equal(one.length, 12); assert.equal(three.length, 36);
  three.slice(0, 12).forEach((r, i) => assert.ok(Math.abs(r.mid - one[i].mid) <= 3000 + Math.abs(one[i].mid) * .05, 'year 1 stays close when more years are asked for (random streams differ)'));
  assert.ok(three[35].mid > three[11].mid, 'three years save more than one');
  const raw = simulateRuns(ctx, { start: 1, startYear: 2027, years: 3 });
  const has = (i, k) => raw.typical[i].some(e => e.kind === k);
  assert.ok(has(0, 'tax') && has(12, 'tax') && has(24, 'tax'));
  assert.ok(has(0, 'move') && !has(12, 'move'));
  assert.equal(raw.typical[8].filter(e => e.own).length, 1);
  assert.equal(raw.typical[20].filter(e => e.own).length, 0);
  assert.equal(simulateYear(ctx, { start: 1, startYear: 2027, years: 9 }).length, 36);
});

test('月份卡事件保留频率、来源和原金额，同名条目各计一次', async () => {
  const {simulateRuns} = await import('../src/life-sim.mjs');
  const {PRESETS, monthPresetItem} = await import('../src/ledger.mjs');
  const preset = PRESETS.find(item => item.name === '游戏充值');
  const monthly = {...preset,paths:['cross']};
  const extra = monthPresetItem([monthly],preset,'cross','2027-08',()=>true);
  const income = {name:'稿费',kind:'income',amount:450,freq:'once',paths:['cross'],yearMonth:'2027-08'};
  const runs = simulateRuns({path:'cross',monthly:5000,items:[monthly,extra,income]}, {start:1,startYear:2027,runs:1});
  const events = i => runs.typical[i].map(e=>[e.name,e.amount,e.freq,e.source]);
  assert.deepEqual(events(7), [
    ['游戏充值',-300,'monthly',undefined],
    ['游戏充值',-300,'once','theatre-month'],
    ['稿费',450,'once',undefined]
  ]);
  assert.deepEqual(events(6), [['游戏充值',-300,'monthly',undefined]]);
  assert.deepEqual(events(8), events(6));
  assert.deepEqual(runs.nets.slice(6,9).flat(), [4700,4850,4700]);
});
