const test = require('node:test');
const assert = require('node:assert/strict');
const {verify, publicParams, MAX_CHECKS} = require('../lib/sim-verify');

test('参数接口带出处，且不暴露内部检索词', async () => {
  const p = await publicParams();
  assert.ok(p.entries.length > 10);
  const raise = p.entries.find(e => e.id === 'hk.raiseMean');
  assert.equal(raise.value, 0.028);
  assert.match(raise.source.url, /^https:\/\//);
  assert.ok(p.entries.every(e => !('verify' in e)));
});

test('联网核对：原文里找得到数字才算 confirmed，找不到就明说', async () => {
  const searcher = async (kind, query) => ({
    items: query.includes('92.6')
      ? [{Title: '2026 年薪酬调查', ContentText: '92.6% 的公司加薪', Url: 'https://example.org/a'}]
      : [{Title: '无关结果', ContentText: '没有数字', Url: 'https://example.org/b'}]
  });
  const out = await verify({ids: ['hk.raiseShare', 'hk.raiseMean'], searcher});
  assert.equal(out.checked, 2);
  assert.equal(out.results.find(r => r.id === 'hk.raiseShare').status, 'confirmed');
  assert.equal(out.results.find(r => r.id === 'hk.raiseShare').url, 'https://example.org/a');
  assert.equal(out.results.find(r => r.id === 'hk.raiseMean').status, 'not_found');
});

test('联网核对：检索出错只影响那一项，不改任何数值', async () => {
  const out = await verify({ids: ['hk.raiseShare', 'sz.raiseMean'], searcher: async (k, q) => { if (q.includes('92.6')) throw new Error('额度受限'); return {items: []}; }});
  assert.equal(out.results.find(r => r.id === 'hk.raiseShare').status, 'error');
  assert.equal(out.results.find(r => r.id === 'sz.raiseMean').status, 'not_found');
  const p = await publicParams();
  assert.equal(p.entries.find(e => e.id === 'hk.raiseShare').value, 0.926);
});

test('一次最多核对 MAX_CHECKS 项，避免耗尽接口额度', async () => {
  let calls = 0;
  const out = await verify({searcher: async () => { calls++; return {items: []}; }});
  assert.ok(calls <= MAX_CHECKS && out.checked === calls);
});
