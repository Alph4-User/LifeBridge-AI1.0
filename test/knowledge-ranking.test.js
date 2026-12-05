const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rankEvidence, explore } = require('../lib/knowledge');

test('answer quality requires multiple visible signals and distinguishes missing votes', () => {
  const base = { Title: '香港通勤', ContentText: '通勤', Url: 'https://www.zhihu.com/question/1/answer/1',
    ContentType: 'Answer', AuthorName: '陈同学', EditTime: 1700000000, VoteUpCount: 20 };
  const rank = overrides => rankEvidence([{ ...base, ...overrides }], ['通勤'])[0];
  assert.ok(rank({}).highlighted);
  assert.equal(rank({ VoteUpCount: undefined }).votes, null);
  assert.equal(rank({ VoteUpCount: 0 }).votes, 0);
  assert.equal(rank({ ContentText: '通勤。扫码咨询' }).highlighted, false);
  assert.equal(rank({ ContentType: 'Article', Url: 'https://zhuanlan.zhihu.com/p/1' }).highlighted, false);
});

test('ranking-only search does not call the paid synthesis service', async () => {
  let calls = 0;
  const r = await explore({ question: '通勤', synthesis: false }, {
    isConfigured: () => true,
    generate: async () => { calls++; },
    searcher: async () => ({ items: [{ Title: '通勤', ContentText: '通勤路线', Url: 'https://example.org/1' }] })
  });
  assert.equal(calls, 0);
  assert.equal(r.evidence.length, 1);
});
