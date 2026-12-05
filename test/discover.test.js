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

test('圈子：按人群分组发帖和筛选，未知圈子被拒绝', () => {
  const db = new DatabaseSync(':memory:');
  const wall = questionWall(db);
  wall.publish(1, {text:'毕业后留港还是回深圳，大家怎么选？', circle:'hk-grads'});
  wall.publish(2, {text:'每天过关通勤的同学，几点出门最顺？', circle:'cross-border'});
  wall.publish(3, {text:'没选圈子的一般问题，大家都能看到'});
  assert.equal(wall.list(null).length, 3);                                  // "全部" shows everything
  assert.deepEqual(wall.list(null, undefined, 'hk-grads').map(r => r.circle), ['hk-grads']);
  assert.equal(wall.list(null, undefined, 'cross-border').length, 1);
  assert.throws(() => wall.list(null, undefined, 'nope'), e => e.status === 400);
  assert.throws(() => wall.publish(4, {text:'随便写一个不存在的圈子', circle:'nope'}), e => e.status === 400);
  const counts = Object.fromEntries(wall.circles().map(c => [c.id, c.posts]));
  assert.equal(counts['hk-grads'], 1); assert.equal(counts['study'], 0);
  assert.equal(wall.circles().length, 6);
  db.close();
});

test('“有用”：登录才能点，每人一次可取消，不能给自己点，撤回帖子一并清掉', () => {
  const db = new DatabaseSync(':memory:');
  const wall = questionWall(db);
  const post = wall.publish(1, {text:'深圳到香港上班的第一个月要准备什么？', circle:'cross-border'});
  assert.throws(() => wall.like(null, post.id), e => e.status === 401);
  assert.throws(() => wall.like(1, post.id), e => e.status === 400);       // own post
  assert.throws(() => wall.like(2, 999), e => e.status === 404);
  assert.deepEqual(wall.like(2, post.id), {liked:true, likeCount:1});
  assert.deepEqual(wall.like(3, post.id), {liked:true, likeCount:2});
  assert.equal(wall.list(2)[0].liked, true);
  assert.equal(wall.list(null)[0].liked, false);
  assert.equal(wall.list(null)[0].likeCount, 2);
  assert.deepEqual(wall.like(2, post.id), {liked:false, likeCount:1});      // second tap takes it back
  wall.withdraw(1, post.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wall_likes').get().n, 0);
  db.close();
});

test('旧数据库没有 circle 列时会自动升级，旧帖子仍可见', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE wall_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT NOT NULL, tag TEXT NOT NULL, created TEXT NOT NULL)");
  db.prepare("INSERT INTO wall_questions(uid,text,tag,created) VALUES(5,'旧版本发的帖子','求职','2026-12-01T00:00:00Z')").run();
  const wall = questionWall(db);
  assert.equal(wall.list(null)[0].circle, '');
  assert.equal(wall.list(null)[0].likeCount, 0);
  db.close();
});
