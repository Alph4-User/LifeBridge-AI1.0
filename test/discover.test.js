const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { hotListReader, questionWall } = require('../lib/discover');

test('热榜共用请求，保留名次，服务异常时标明缓存', async () => {
  let calls = 0, now = 1, fail = false;
  const read = hotListReader(async () => {
    calls++;
    if (fail) throw Error();
    return [{Title:'',Url:'x'}, {Title:'深圳通勤', Url:'https://www.zhihu.com/question/42'}];
  }, () => now);
  const [first] = await Promise.all([read(), read()]);
  assert.equal(first.items[0].rank, 2);
  assert.equal(first.items[0].bayArea, true);
  await read(); assert.equal(calls, 1);
  now += 3600000; fail = true;
  assert.equal((await read()).stale, true);
});

test('问题公开、仅作者可以撤回，列表不公开账号', () => {
  const db = new DatabaseSync(':memory:');
  const wall = questionWall(db);
  assert.throws(() => wall.publish(null, {text:'游客提问'}));
  assert.throws(() => wall.publish(7, {text:'  '}));
  const row = wall.publish(7,{text:'深圳通勤多久？',tag:'通勤'});
  assert.equal(wall.list(7)[0].mine,true);
  assert.equal(wall.list(null)[0].mine,false);
  assert.equal(wall.list(9)[0].uid,undefined);
  assert.throws(() => wall.withdraw(9,row.id));
  wall.withdraw(7,row.id);
  assert.deepEqual(wall.list(null),[]);
  db.close();
});

test('提问墙限制同一账号短时间内连续发帖', () => {
  const db = new DatabaseSync(':memory:');
  const wall = questionWall(db);
  for (let i = 0; i < 5; i++) wall.publish(3, {text:'问题 '+i});
  assert.throws(() => wall.publish(3, {text:'第六个'}), e => e.status === 429);
  // Other accounts are not affected.
  assert.equal(wall.publish(4, {text:'别人的问题'}).mine, true);
  db.close();
});
