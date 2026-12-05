const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lb-guest-'))
process.env.LIFEBRIDGE_DATA_DIR=dir
const server=require('../server')
const {closeAccountDatabase}=require('../lib/accounts')

test('guest entry creates a ready-to-use demo account without registration',async t=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(async()=>{await new Promise(r=>server.close(r));closeAccountDatabase();fs.rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port
 const post=(route,body,cookie)=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)})
 const res=await post('/api/account/guest',{})
 assert.equal(res.status,200)
 const data=await res.json()
 assert.equal(data.guest,true)
 assert.equal(data.role,'user')
 assert.equal(data.profile.work,'香港')
 assert.match(data.email,/@guest\.lifebridge\.invalid$/)
 const cookie=res.headers.get('set-cookie').split(';')[0]
 assert.match(res.headers.get('set-cookie'),/Max-Age=86400/)
 // The sample profile passes the same validation as a real one, so the decision tools open.
 const brief=await post('/api/decision/intelligence',{topic:'commute',mode:'offline'},cookie)
 assert.equal(brief.status,200)
 // Two guests never share an account.
 const other=await (await post('/api/account/guest',{})).json()
 assert.notEqual(other.email,data.email)
})

test('游客账号过期后连同数据一起清理，在用的游客和真实用户不受影响', () => {
  const {DatabaseSync} = require('node:sqlite');
  const {purgeExpiredGuests} = require('../lib/accounts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT, hash BLOB, profile TEXT);
    CREATE TABLE sessions (token TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE wall_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, text TEXT);
    CREATE TABLE wall_answers (id INTEGER PRIMARY KEY AUTOINCREMENT, question INTEGER NOT NULL, uid INTEGER NOT NULL);
    CREATE TABLE career_plans (uid INTEGER PRIMARY KEY, plan TEXT)`);
  const now = 1_800_000_000_000, add = (id, email) => db.prepare('INSERT INTO users(id,email) VALUES(?,?)').run(id, email);
  add(1, 'guest-aaaaaaaaaaaaaaaa@guest.lifebridge.invalid'); // expired guest
  add(2, 'guest-bbbbbbbbbbbbbbbb@guest.lifebridge.invalid'); // guest still in use
  add(3, 'real@example.com');                                // a real person
  add(4, 'guest-not-a-real-guest@evil.example');             // looks similar, is not a guest
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('t2', 2, now + 1000);
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('t1', 1, now - 1000);
  db.prepare('INSERT INTO wall_questions(uid,text) VALUES(1,?),(3,?)').run('游客发的帖', '真人发的帖');
  db.prepare('INSERT INTO wall_answers(question,uid) VALUES(1,3),(2,1),(2,3)').run();
  db.prepare('INSERT INTO career_plans VALUES(1,?),(3,?)').run('{}', '{}');
  assert.equal(purgeExpiredGuests(db, now), 1);
  assert.deepEqual(db.prepare('SELECT id FROM users ORDER BY id').all().map(r => r.id), [2, 3, 4]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE uid=1').get().n, 0);
  assert.deepEqual(db.prepare('SELECT uid FROM wall_questions').all().map(r => r.uid), [3]);
  assert.deepEqual(db.prepare('SELECT uid FROM career_plans').all().map(r => r.uid), [3]);
  assert.deepEqual(db.prepare('SELECT question,uid FROM wall_answers').all().map(r => r.uid), [3]); // orphan answer on the removed post is gone too
  assert.equal(purgeExpiredGuests(db, now), 0);
  db.close();
});
