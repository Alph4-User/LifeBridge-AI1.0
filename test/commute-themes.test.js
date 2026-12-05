const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyze, checkpoint } = require('../lib/checkpoint');

test('commute themes count distinct answers, quote exact body text and ignore articles and comments', () => {
  const row = { Title:'通勤经验', ContentType:'Answer', origin:'知乎',
    Url:'https://www.zhihu.com/question/4/answer/88', ContentText:'早高峰排队，通常需要排队两次。' };
  const data = analyze('commute', {}, [row, {...row, Url:row.Url+'?x=1'},
    {...row,Url:'https://www.zhihu.com/question/4/answer/89', ContentText:'下班时也排队。', CommentInfoList:[{Content:'末班车'}]},
    {...row,Url:'https://zhuanlan.zhihu.com/p/20',ContentType:'Article',ContentText:'排队等末班车。'}]);
  const queue = data.themes.find(theme => theme.label === '过关排队');
  assert.equal(queue.answers.length, 2);
  assert.equal(queue.answers[0].quote, row.ContentText);
  assert.ok(queue.answers.every(answer => data.cards[answer.index].url));
  assert.ok(!data.themes.some(theme => theme.label === '末班车'));
});

for (const [topic, label, phrase] of [
  ['identity', '续签与延期', '辦理續簽時準備了文件。'],
  ['tax', '税收居民身份', '两地的税收居民身份要分别核对。']
]) {
  test(topic + ' groups distinct answers with verbatim excerpts and preserves policy cards', () => {
    const row = {Title:'经验', ContentType:'Answer', Url:'https://www.zhihu.com/question/1/answer/2', ContentText:phrase};
    const result = analyze(topic, {}, [row, {...row, Url:row.Url+'?x=1'},
      {...row, ContentType:'Article', Url:'https://zhuanlan.zhihu.com/p/8'}]);
    assert.deepEqual(result.themes.map(x => x.label), [label]);
    assert.deepEqual(result.themes[0].answers, [{index:0,quote:phrase,before:false,after:false}]);
    assert.ok(checkpoint(topic).themes.length);
    assert.ok(Array.isArray(result.rules));
    assert.deepEqual(analyze(topic, {}, []).themes, []);
  });
}

test('offline commute exposes themes', () => assert.ok(checkpoint('commute').themes.length));
