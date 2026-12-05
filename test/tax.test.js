const test = require('node:test');
const assert = require('node:assert/strict');

test('Hong Kong estimate: MPF plus salaries tax at 2026/27 allowance', async () => {
  const { hongKongDeductions } = await import('../src/tax.mjs');
  // 25,000/month: MPF 1,250; net 285,000 - 145,000 = 140,000 -> 1,000 + 3,000 + 4,000 = 8,000/yr
  const r = hongKongDeductions(25000);
  assert.equal(r.parts[0].amount, 1250);
  assert.equal(r.parts[1].amount, 666.67);
  assert.equal(r.monthly, 1916.67);
  // Below the MPF minimum and the allowance: nothing deducted.
  assert.equal(hongKongDeductions(7000).monthly, 0);
  // MPF caps at 1,500; very high income switches to the 15% standard rate.
  const high = hongKongDeductions(500000);
  assert.equal(high.parts[0].amount, 1500);
  // standard rate: 15% on the first 5M of net income, 16% above
  assert.equal(high.parts[1].amount, Math.round((5000000 * 0.15 + 982000 * 0.16) / 12 * 100) / 100);
});

test('Shenzhen estimate: personal social insurance, housing fund and IIT', async () => {
  const { shenzhenDeductions } = await import('../src/tax.mjs');
  // 18,000/month: 1,440 + 360 + 36 + 900 = 2,736 social; taxable 216,000 - 60,000 - 32,832 = 123,168
  const r = shenzhenDeductions(18000);
  assert.equal(r.parts.slice(0, 4).reduce((s, p) => s + p.amount, 0), 2736);
  assert.equal(r.parts[4].amount, Math.round((36000 * 0.03 + (123168 - 36000) * 0.10) / 12 * 100) / 100);
  assert.equal(r.monthly, 3552.4);
  // Contributions use the floor base even on a low salary; no IIT below the threshold.
  const low = shenzhenDeductions(4000);
  assert.equal(low.parts.at(-1).amount, 0);
  assert.ok(low.monthly > 0);
  assert.equal(shenzhenDeductions(0).monthly, 0);
});

test('path estimate picks the right system and currency', async () => {
  const { estimateDeductions } = await import('../src/tax.mjs');
  assert.equal(estimateDeductions('hk', 25000).currency, 'HKD');
  assert.equal(estimateDeductions('cross', 25000).monthly, estimateDeductions('hk', 25000).monthly);
  assert.match(estimateDeductions('cross', 25000).note, /内地税收居民/);
  assert.equal(estimateDeductions('sz', 18000).currency, 'RMB');
});
