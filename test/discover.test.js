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

test('论坛：多人回复、作者可回复、回复某条评论，昵称不暴露账号', () => {
  const db = new DatabaseSync(':memory:');
  const wall = questionWall(db);
  const post = wall.publish(1, {title:'回深圳还是留香港', text:'毕业后留港还是回深圳，大家怎么选？', circle:'hk-grads'});
  assert.equal(post.title, '回深圳还是留香港');
  assert.match(post.handle, /^\S+·[0-9a-f]{2}$/);
  assert.throws(() => wall.comment(null, {id:post.id, text:'游客回复'}), e => e.status === 401);
  const a = wall.comment(2, {id:post.id, text:'我选留港，租房压力大但机会多一些'});
  assert.equal(a.isAuthor, false); assert.equal(a.mine, true);
  const b = wall.comment(1, {id:post.id, text:'谢谢！那你怎么处理房租？', replyTo:a.id});     // the author may reply
  assert.equal(b.isAuthor, true);
  assert.equal(b.replyTo.id, a.id); assert.equal(b.replyTo.handle, a.handle);
  wall.comment(2, {id:post.id, text:'合租，一个房间大概六七千港币'});               // same person, second reply
  const thread = wall.comments(null, post.id);
  assert.deepEqual(thread.map(c => c.id), [a.id, b.id, thread[2].id]);              // oldest first
  assert.equal(thread[0].uid, undefined);
  assert.equal(wall.comments(null, post.id, b.id).length, 1);
  const row = wall.list(null)[0];
  assert.equal(row.commentCount, 3); assert.equal(row.preview.length, 2);
  assert.throws(() => wall.comment(3, {id:post.id, text:'回复不存在的评论', replyTo:999}), e => e.status === 404);
  assert.throws(() => wall.comment(3, {id:999, text:'帖子不存在'}), e => e.status === 404);
  assert.throws(() => wall.deleteComment(3, a.id), e => e.status === 404);
  wall.deleteComment(2, a.id);
  assert.equal(wall.comments(null, post.id).length, 2);
  wall.withdraw(1, post.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wall_comments').get().n, 0);
  db.close();
});

test('旧的单条回答会迁移成评论', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE wall_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT NOT NULL, tag TEXT NOT NULL, created TEXT NOT NULL)");
  db.exec("CREATE TABLE wall_answers (id INTEGER PRIMARY KEY AUTOINCREMENT, question INTEGER NOT NULL, uid INTEGER NOT NULL, text TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(question,uid))");
  db.prepare("INSERT INTO wall_questions(uid,text,tag,created) VALUES(5,'旧帖子','求职','2026-12-01T00:00:00Z')").run();
  db.prepare("INSERT INTO wall_answers(question,uid,text,created) VALUES(1,6,'旧回答','2026-12-01T01:00:00Z')").run();
  const wall = questionWall(db);
  assert.equal(wall.comments(null, 1)[0].text, '旧回答');
  assert.equal(wall.list(null)[0].commentCount, 1);
  db.close();
});

test('知乎精选：按圈子取帖，只留知乎链接、短摘要，缓存30分钟，失败时沿用上一份', async () => {
  const { zhihuFeedReader } = require('../lib/discover');
  let calls = 0, now = 1, fail = false, lastQuery = '';
  const read = zhihuFeedReader(async (kind, q) => {
    calls++; lastQuery = q;
    if (fail) throw Error('boom');
    return { items: [
      { Title: '毕业半年没找到工作，我是怎么走出来的', ContentText: '很长的正文'.repeat(60), Url: 'https://www.zhihu.com/question/1', VoteUpCount: 120, CommentCount: 9 },
      { Title: '外站文章', ContentText: 'x', Url: 'https://evil.example/zhihu.com' },
      { Title: '', ContentText: '', Url: 'https://www.zhihu.com/question/2' }
    ] };
  }, () => now);
  const first = await read('hk-grads');
  assert.equal(first.items.length, 1);
  assert.match(lastQuery, /香港毕业生/);
  assert.ok(first.items[0].excerpt.length <= 111 && first.items[0].excerpt.endsWith('…'));
  assert.equal(first.items[0].votes, 120);
  await read('hk-grads'); assert.equal(calls, 1);                // cached
  now += 31 * 60000; fail = true;
  assert.equal((await read('hk-grads')).stale, true);             // keeps the last good list
  await assert.rejects(read('nope'), e => e.status === 400);
  await assert.rejects(read('study'), e => e.status === 502 || e.message);   // no cache yet and upstream down
});
