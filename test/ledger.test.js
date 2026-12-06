const test = require('node:test');
const assert = require('node:assert/strict');

test('一年账本：额外开销按频率折成一年，并只影响选中的路线', async () => {
  const { applyLedger, yearlyEffect } = await import('../src/ledger.mjs');
  const rows = [{ id: 'hk', yearly: 60000 }, { id: 'sz', yearly: 90000 }, { id: 'cross', yearly: 70000 }];
  const items = [
    { name: '回家探亲', kind: 'expense', amount: 1500, freq: 'quarterly', paths: ['hk', 'cross'] },
    { name: '聚餐', kind: 'expense', amount: 800, freq: 'monthly', paths: ['hk', 'sz', 'cross'] },
    { name: '年终奖', kind: 'income', amount: 15000, freq: 'yearly', paths: ['sz'] },
    { name: '', kind: 'expense', amount: 999, freq: 'monthly', paths: ['hk'] } // invalid: ignored
  ];
  assert.equal(yearlyEffect(items[0]), -6000);
  const [hk, sz, cross] = applyLedger(rows, items);
  assert.deepEqual(hk, { id: 'hk', base: 60000, spend: 15600, earn: 0, total: 44400, count: 2 });
  assert.deepEqual(sz, { id: 'sz', base: 90000, spend: 9600, earn: 15000, total: 95400, count: 2 });
  assert.equal(cross.total, 70000 - 6000 - 9600);
});

test('一年账本：保存和读取只保留有效条目', async () => {
  const { saveLedger, loadLedger } = await import('../src/ledger.mjs');
  const mem = new Map(), storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  saveLedger('a@b.c', [{ name: '旅行', kind: 'expense', amount: 8000, freq: 'yearly', paths: ['sz'] }, { name: 'x', kind: 'bad' }], storage);
  assert.equal(loadLedger('a@b.c', storage).length, 1);
  assert.equal(loadLedger('other', storage).length, 0);
  mem.set('lb-ledger:broken', '{not json');
  assert.deepEqual(loadLedger('broken', storage), []);
});

test('一次性支出不会变成永久的每月开销', async () => {
  const { monthlyAverage, itemsInMonth } = await import('../src/ledger.mjs');
  const once = [{ name: '换手机', kind: 'expense', amount: 6000, freq: 'once', yearMonth: '2027-09', paths: ['sz'] }];
  // the steady rate used by the comparison and by any projection past one year
  assert.deepEqual(monthlyAverage(once, 'sz'), { expense: 0, income: 0 });
  // but it still happens, exactly once, in its own month
  assert.equal(itemsInMonth(once, 'sz', 9, '2027-09').length, 1);
  assert.equal(itemsInMonth(once, 'sz', 9, '2027-09')[0].amount, -6000);
  assert.equal(itemsInMonth(once, 'sz', 8, '2027-08').length, 0);
  // recurring items are unchanged
  assert.equal(monthlyAverage([{ name: '健身', kind: 'expense', amount: 400, freq: 'monthly', paths: ['sz'] }], 'sz').expense, 400);
  assert.equal(monthlyAverage([{ name: '探亲', kind: 'expense', amount: 1500, freq: 'quarterly', paths: ['sz'] }], 'sz').expense, 500);
});

test('小剧场上方卡保留频率，指定月份加笔独立于同名习惯和其他路径', async () => {
  const {PRESETS, PATH_IDS, habitPresetIndex, theatrePresetItem, monthPresetItem, itemsInMonth, monthlyAverage} = await import('../src/ledger.mjs');
  const preset = name => PRESETS.find(item => item.name === name);
  const game = preset('游戏充值');
  const habit = theatrePresetItem(game);
  assert.deepEqual([habit.amount, habit.freq, habit.paths], [300, 'monthly', PATH_IDS]);
  assert.equal(theatrePresetItem(preset('回家探亲')).freq, 'quarterly');
  assert.equal(theatrePresetItem(preset('换手机电脑'), {yearMonth:'2027-09'}).freq, 'once');

  const items = [habit];
  const addInAugust = confirm => monthPresetItem(items, game, 'cross', '2027-08', confirm);
  assert.equal(addInAugust((monthly, amount) => {
    assert.deepEqual([monthly, amount], [300, 300]);
    return false;
  }), null);
  assert.equal(itemsInMonth(items, 'cross', 8, '2027-08').length, 1);
  const temporary = addInAugust(() => true);
  assert.deepEqual([temporary.freq, temporary.yearMonth, temporary.paths], ['once', '2027-08', ['cross']]);
  items.push(temporary);
  const amounts = (path, month) => itemsInMonth(items, path, month, month === 8 ? '2027-08' : '2027-09').map(item => item.amount);
  assert.deepEqual(amounts('cross', 8), [-300, -300]);
  assert.deepEqual(amounts('cross', 9), [-300]);
  assert.deepEqual(amounts('hk', 8), [-300]);
  assert.deepEqual(amounts('sz', 8), [-300]);
  assert.equal(monthlyAverage(items, 'cross').expense, 300);

  items.splice(items.indexOf(temporary), 1);
  assert.deepEqual(amounts('cross', 8), [-300]);
  items.push(temporary);
  items.splice(habitPresetIndex(items, game), 1);
  assert.deepEqual(amounts('cross', 8), [-300]);
  assert.equal(habitPresetIndex(items, game), -1);
  assert.equal(habitPresetIndex([{...habit,source:undefined}], game), -1);
  assert.deepEqual(amounts('sz', 8), []);

  const income = monthPresetItem(items, preset('兼职收入'), 'sz', '2027-08',
    () => assert.fail('没有同名月度收入，无需确认'));
  items.push(income);
  assert.deepEqual(amounts('sz', 8), [1000]);
  assert.deepEqual(amounts('sz', 9), []);
});

test('月份单笔只改变指定模拟年的当月及后续累计', async () => {
  const {PRESETS, monthPresetItem} = await import('../src/ledger.mjs');
  const {simulateYear} = await import('../src/life-sim.mjs');
  const expense = monthPresetItem([], PRESETS.find(p => p.name === '游戏充值'), 'cross', '2028-08');
  const context = {path:'cross',monthly:5000};
  const options = {start:1,startYear:2027,years:3};
  const baseline = simulateYear(context,options);
  const adjusted = simulateYear({...context,items:[expense]},options);
  assert.deepEqual(adjusted.map((row,i)=>row.net-baseline[i].net),
    baseline.map((_,i)=>i===19?-300:0));
  assert.deepEqual(adjusted.map((row,i)=>row.mid-baseline[i].mid),
    baseline.map((_,i)=>i>=19?-300:0));
});

test('旧账本同名三路径月度习惯按实际金额确认，取消和移除保留原条目', async () => {
  const {PRESETS, PATH_IDS, loadLedger, habitPresetIndex, habitPresetItem, monthlyAverage} = await import('../src/ledger.mjs');
  const preset = PRESETS.find(item => item.name === '游戏充值');
  const snapshot = items => [items.length, ...PATH_IDS.map(path => monthlyAverage(items, path).expense)];

  for (const amount of [300, 450]) {
    const old = {...preset, amount, paths: ['cross', 'hk', 'sz']};
    const custom = {name:'自建支出', kind:'expense', amount:50, freq:'monthly', paths:['hk']};
    const items = loadLedger('fixture', {getItem: () => JSON.stringify([old, custom])});
    assert.deepEqual(snapshot(items), [2, amount + 50, amount, amount]);
    assert.equal(habitPresetIndex(items, preset), -1);

    let confirmations = 0;
    const confirm = accepted => (existing, added) => {
      confirmations++;
      assert.deepEqual([existing, added], [amount, 300]);
      return accepted;
    };
    assert.equal(habitPresetItem(items, preset, confirm(false)), null);
    assert.equal(confirmations, 1);
    assert.deepEqual(items, [old, custom]);
    assert.deepEqual(snapshot(items), [2, amount + 50, amount, amount]);

    const extra = habitPresetItem(items, preset, confirm(true));
    assert.equal(confirmations, 2);
    items.push(extra);
    assert.deepEqual(snapshot(items), [3, amount + 350, amount + 300, amount + 300]);
    const index = habitPresetIndex(items, preset);
    assert.equal(index, 2);
    assert.equal(items.splice(index, 1)[0], extra);
    assert.deepEqual(items, [old, custom]);
    assert.deepEqual(snapshot(items), [2, amount + 50, amount, amount]);
  }
});

test('8 月同名一次性和单路径月度支出不触发三路径习惯确认', async () => {
  const {PRESETS, PATH_IDS, habitPresetIndex, habitPresetItem, itemsInMonth, monthlyAverage} = await import('../src/ledger.mjs');
  const preset = PRESETS.find(item => item.name === '游戏充值');
  const once = {...preset, freq:'once', yearMonth:'2027-08', paths:[...PATH_IDS]};
  const singlePath = {...preset, paths:['cross']};
  const items = [once, singlePath];
  const snapshot = () => [items.length, ...PATH_IDS.map(path => monthlyAverage(items, path).expense)];
  assert.deepEqual(snapshot(), [2, 0, 0, 300]);

  items.push(habitPresetItem(items, preset, () => assert.fail('无需确认')));
  assert.deepEqual(snapshot(), [3, 300, 300, 600]);
  assert.deepEqual([8, 9].map(month => itemsInMonth(items, 'cross', month, month === 8 ? '2027-08' : '2027-09').length), [3, 2]);
  items.splice(habitPresetIndex(items, preset), 1);
  assert.deepEqual(items, [once, singlePath]);
  assert.deepEqual(snapshot(), [2, 0, 0, 300]);
  assert.deepEqual([8, 9].map(month => itemsInMonth(items, 'cross', month, month === 8 ? '2027-08' : '2027-09').length), [2, 1]);
});

test('固定港时：一次性记录跨刷新仍留在原年月，跨年移动与旧记录确认改写实际年月', async () => {
  const {nextSimulationStart, simulationMonth} = await import('../src/sim-calendar.mjs');
  const {simulateRuns} = await import('../src/life-sim.mjs');
  const {PRESETS, monthPresetItem, moveLedgerEntry, validItem} = await import('../src/ledger.mjs');
  const at = date => nextSimulationStart(new Date(date));
  const december = at('2026-12-15T00:00:00Z');
  const july = at('2027-07-31T15:59:59Z');
  const august = at('2027-07-31T16:00:00Z');
  assert.deepEqual(december, {start:1,startYear:2027});
  assert.deepEqual(july, {start:8,startYear:2027});
  assert.deepEqual(august, {start:9,startYear:2027});
  const preset = PRESETS.find(item => item.name === '游戏充值');
  const created = monthPresetItem([], preset, 'cross', simulationMonth(december, 7).yearMonth);
  assert.deepEqual(created, {...preset,freq:'once',paths:['cross'],yearMonth:'2027-08',source:'theatre-month'});
  const monthly = {...preset,paths:['cross']};
  const quarterly = {...monthly,freq:'quarterly',month:8};
  const charges = (items, start, seed = 7) => simulateRuns({path:'cross',monthly:5000,items},
    {...start,seed,years:3,runs:3}).typical.map(events => events.filter(e => e.own).map(e => e.amount));

  for (const seed of [7, 8, 9]) {
    assert.deepEqual(charges([created], december, seed).flatMap((amounts,i) => amounts.length ? [[i,...amounts]] : []), [[7,-300]]);
  }
  assert.deepEqual(charges([created,monthly,quarterly], july)[0], [-300,-300,-300]);
  assert.deepEqual(charges([created,monthly,quarterly], august), charges([monthly,quarterly], august));
  assert.deepEqual(charges([created], august)[11], []);
  const moved = moveLedgerEntry(created, simulationMonth(august, 4).yearMonth);
  assert.equal(moved.yearMonth,'2028-01');
  assert.deepEqual(charges([moved], august)[4], [-300]);
  assert.deepEqual(charges([moved], july)[0], []);
  assert.equal(moveLedgerEntry(quarterly,'2028-01').month,1);

  for (const legacy of [{month:8},{month:8,year:1}]) {
    const item = {...monthly,...legacy,freq:'once'};
    assert.ok(validItem(item));
    assert.equal(charges([item],december).flat().length,0);
    assert.deepEqual(moveLedgerEntry(item,'2027-08'), {...monthly,freq:'once',yearMonth:'2027-08'});
  }
});
