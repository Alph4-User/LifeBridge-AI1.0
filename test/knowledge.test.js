'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { explore, planQuery, rankEvidence } = require('../lib/knowledge');
const server = require('../server');

test('plans separate searches and resolves short follow-ups only with prior questions', () => {
  const plan = planQuery({ question: '那非应届呢？', previousQuestion: 'IANG 要先拿到 offer 吗？' });
  assert.equal(plan.topic, 'iang');
  assert.match(plan.queries.zhihu, /非应届/);
  assert.match(plan.queries.global, /IANG/i);
  assert.notEqual(plan.queries.zhihu, plan.queries.global);
  assert.equal(planQuery({ question: 'Python 怎么读取 CSV？' }).topic, 'general');
  assert.throws(() => planQuery({ question: ' ' }), { status: 400 });
});

test('canonicalizes, deduplicates, discards unsafe links and ranks by explainable signals', () => {
  const plan = planQuery({ question: 'Python CSV' });
  const source = { Title: 'Python CSV', ContentText: 'Python CSV has a reader.' };
  const data = rankEvidence([
    { ...source, Url: 'https://example.org/csv?utm_source=x#top', origin: '知乎' },
    { ...source, Url: 'https://example.org/csv', origin: '全网搜索' },
    { ...source, Url: 'javascript:alert(1)' },
    { ...source, Url: 'https://user@example.org/csv' },
    { ...source, Url: 'https://immd.gov.hk.evil.example/csv', AuthorName: '咨询顾问' },
    { ...source, Url: 'https://immd.gov.hk/csv' },
    { Title: 'Other topic', ContentText: 'Flowers.', Url: 'https://gov.hk/flowers' }
  ], plan.terms);
  assert.equal(data.length, 3);
  assert.equal(data[0].grade, 'A');
  assert.equal(data[1].url, 'https://example.org/csv');
  assert.deepEqual(data[1].origins, ['全网搜索', '知乎'].sort());
  assert.equal(data[2].grade, 'D');
  assert.equal(data[0].ranking.total, data[0].ranking.relevance + data[0].ranking.quality);
});

test('mock data is explicit, links citations and separates disagreements from conditions', async () => {
  const result = await explore({ question: 'IANG 要先拿到 offer 吗？', mode: 'mock' }, {
    isConfigured: () => true,
    searcher: () => assert.fail('mock must never use credentials')
  });
  assert.equal(result.mode, 'mock');
  assert.ok(result.comparisons.some(item => item.kind === 'conflict'));
  assert.ok(result.comparisons.some(item => item.kind === 'conditional'));
  assert.ok(result.answer.excerpts.every(item => result.evidence.some(source => source.id === item.evidenceId)));
  assert.ok(result.evidence.every(item => item.url === null && item.grade === 'mock'));
  const missing = await explore({ question: 'Python CSV' }, { isConfigured: () => false });
  assert.equal(missing.mode, 'mock');
  assert.deepEqual(missing.evidence, []);
});

test('live partial, empty and total failure never inject demo evidence', async () => {
  const calls = [];
  const result = await explore({ question: '香港跨境通勤要多久？' }, {
    isConfigured: () => true,
    searcher: async (kind, query, options) => {
      calls.push({ kind, query, options });
      if (kind === 'zhihu') throw new Error('internal detail');
      return { items: [], emptyReason: 'no results' };
    }
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1].options.filter, /td\.gov\.hk/);
  assert.equal(result.mode, 'live');
  assert.equal(result.partial, true);
  assert.deepEqual(result.evidence, []);
  assert.equal(result.providers.global.status, 'empty');
  assert.equal(result.providers.zhihu.status, 'failed');
  assert.doesNotMatch(JSON.stringify(result), /internal detail/);
  await assert.rejects(explore({ question: 'Python CSV', mode: 'live' }, {
    isConfigured: () => false
  }), { status: 503 });
  await assert.rejects(explore({ question: 'Python CSV' }, {
    isConfigured: () => true, searcher: async () => { throw new Error('upstream'); }
  }), { status: 502 });
});

test('HTTP contract accepts mock, rejects malformed or oversized input and preserves health', async t => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = body => fetch(base + '/api/knowledge/explore', { method: 'POST', body });
  const response = await post(JSON.stringify({ question: '跨境通勤多久？', mode: 'mock' }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).mode, 'mock');
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post('x'.repeat(8193))).status, 413);
  assert.equal((await fetch(base + '/api/health')).status, 200);
});
