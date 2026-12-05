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
  const once = [{ name: '换手机', kind: 'expense', amount: 6000, freq: 'once', month: 9, paths: ['sz'] }];
  // the steady rate used by the comparison and by any projection past one year
  assert.deepEqual(monthlyAverage(once, 'sz'), { expense: 0, income: 0 });
  // but it still happens, exactly once, in its own month
  assert.equal(itemsInMonth(once, 'sz', 9).length, 1);
  assert.equal(itemsInMonth(once, 'sz', 9)[0].amount, -6000);
  assert.equal(itemsInMonth(once, 'sz', 8).length, 0);
  // recurring items are unchanged
  assert.equal(monthlyAverage([{ name: '健身', kind: 'expense', amount: 400, freq: 'monthly', paths: ['sz'] }], 'sz').expense, 400);
  assert.equal(monthlyAverage([{ name: '探亲', kind: 'expense', amount: 1500, freq: 'quarterly', paths: ['sz'] }], 'sz').expense, 500);
});
