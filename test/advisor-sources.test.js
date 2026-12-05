const { test } = require('node:test');
const assert = require('node:assert/strict');
const { advisor } = require('../lib/advisor');

test('advisor returns ranking metadata on original citation numbers using its existing searches', async () => {
  const dates = 1700000000;
  let searches = 0;
  const result = await advisor({ messages: [{ role: 'user', content: '通勤' }] }, {
    key: 'test',
    searcher: async kind => {
      searches++;
      return { items: [kind === 'zhihu' ? {
        Title: '通勤经验', Url: 'https://www.zhihu.com/question/1/answer/9', ContentText: '通勤',
        ContentType: 'Answer', AuthorName: '小李', VoteUpCount: 21, EditTime: dates, origin: '知乎'
      } : { Title: 'Other', ContentText: 'Different topic', Url: 'https://example.org/2', origin: '全网搜索' }] };
    },
    fetcher: async () => Response.json({choices:[{message:{content:'参考 [2] [1]'}}]})
  });
  assert.equal(searches, 2);
  assert.deepEqual(result.cards.map(c => c.index), [1, 2]);
  assert.equal(result.cards[0].highlighted, true);
  assert.equal(result.cards[0].votes, 21);
  assert.equal(result.cards[1].ranking.relevance, 0);
  assert.equal(result.cards[1].votes, null);
});

test('advisor charges the real upstream call count before any search runs', async () => {
  let searches = 0, charged = null;
  await advisor({ messages: [{ role: 'user', content: '律师' }], navigator: { career: '律师', cities: ['香港', '深圳', '广州'], dimension: '综合比较' } }, {
    key: 'test',
    charge: cost => { assert.equal(searches, 0); charged = cost; },
    searcher: async () => { searches++; return { items: [{ Title: 'T' + searches, Url: 'https://www.zhihu.com/question/' + searches, ContentText: '律师', origin: '知乎' }] }; },
    fetcher: async () => Response.json({ choices: [{ message: { content: 'ok' } }] })
  });
  assert.equal(charged, searches + 1);
  assert.ok(searches > 3);
  // A rejected charge (rate limit) stops the request before any upstream call.
  searches = 0;
  await assert.rejects(advisor({ messages: [{ role: 'user', content: '通勤' }] }, {
    key: 'test', charge: () => { throw new Error('limited'); },
    searcher: async () => { searches++; return { items: [] }; }
  }), /limited/);
  assert.equal(searches, 0);
});
