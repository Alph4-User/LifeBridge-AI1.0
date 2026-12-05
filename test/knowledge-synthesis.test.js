'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { synthesize } = require('../lib/knowledge-synthesis');
const { explore } = require('../lib/knowledge');

const evidence = [{ id: 'source-a', title: '通勤实测', grade: 'C', url: 'https://example.org/1', snippet: '早高峰通勤用时较长。' }];
const plan = { question: '通勤多久？', terms: ['通勤'] };
function model(content) {
  return async (url, options) => {
    assert.equal(url, 'https://developer.zhihu.com/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'zhida-fast-1p5');
    assert.equal(body.stream, false);
    assert.match(body.messages[1].content, /早高峰通勤/);
    return Response.json({ choices: [{ message: { content } }] });
  };
}

test('Zhida claims resolve to exactly the retrieved passage and source', async () => {
  const content = JSON.stringify({ claims: [{ text: '受访者早高峰用时较长。', passages: [1, 1] }] });
  const claims = await synthesize(plan, evidence, { fetcher: model(content), key: 'unit-test' });
  assert.deepEqual(claims[0].citations, [{ evidenceId: 'source-a', quote: evidence[0].snippet }]);
});

test('malformed, empty, uncited or unknown references reject the entire synthesis', async () => {
  for (const content of ['bad', '{"claims":[]}', ...[[], [0], ['1'], [1, 99]].map(passages =>
    JSON.stringify({ claims: [{ text: '通勤情况', passages }] }))]) {
    await assert.rejects(synthesize(plan, evidence, { fetcher: model(content), key: 'unit-test' }));
  }
});

test('a model outage retains live sources and labels the extractive fallback', async () => {
  const result = await explore({ question: '通勤' }, {
    isConfigured: () => true, searcher: async () => ({ items: [{ Title: '通勤', ContentText: '早高峰通勤用时较长。', Url: evidence[0].url }] }),
    generate: async () => { throw new Error('private upstream details'); }
  });
  assert.equal(result.mode, 'live');
  assert.equal(result.answer.method, 'extractive');
  assert.ok(result.answer.notice);
  assert.equal(result.evidence.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /private upstream/);
});
