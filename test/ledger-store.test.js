'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {store,MAX_ITEMS}=require('../lib/ledger-store');
const item=(o={})=>({name:'聚餐娱乐',kind:'expense',amount:800,freq:'monthly',paths:['hk','sz'],...o});
test('账本按账号保存，读回来一样，别人看不到',async()=>{
 const s=store(new DatabaseSync(':memory:'));
 assert.deepEqual(s.get(1),{items:[],updated:null});
 const saved=await s.save(1,[item(),item({name:'换手机电脑',amount:6000,freq:'once',month:9})]);
 assert.equal(saved.items.length,2);
 assert.deepEqual(s.get(1).items,saved.items);
 assert.deepEqual(s.get(2).items,[]);
});
test('只存规范字段：多余的字段、非法条目都会被丢掉，数量有上限',async()=>{
 const s=store(new DatabaseSync(':memory:'));
 const r=await s.save(1,[{...item(),secret:'身份证号',id:99},item({amount:-5}),item({kind:'gift'}),item({paths:['mars']}),null,...Array.from({length:80},(_,i)=>item({name:'项'+i}))]);
 assert.equal(r.items.length,MAX_ITEMS);
 assert.ok(r.items.every(i=>!('secret' in i)&&!('id' in i)));
 await assert.rejects(()=>s.save(1,'不是数组'),/账本格式/);
});
test('再次保存是覆盖，不是追加；清空我的数据会删掉账本和时间线计划但保留账号',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE career_plans (uid INTEGER PRIMARY KEY, plan TEXT NOT NULL, progress TEXT NOT NULL)');
 db.prepare('INSERT INTO career_plans VALUES(1,?,?)').run('{}','{}');
 const s=store(db);
 await s.save(1,[item()]);await s.save(1,[item({name:'健身',amount:400})]);
 assert.deepEqual(s.get(1).items.map(i=>i.name),['健身']);
 const workspace=require('../lib/account-workspace').store(db);
 assert.deepEqual(workspace.erase(1,workspace.get(1)).items,[]);
 assert.deepEqual(s.get(1).items,[]);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM career_plans').get().n,0);
});

test('a delayed legacy save cannot repopulate a cleared ledger before workspace adoption', async()=>{
 const db=new DatabaseSync(':memory:');
 try {
  const ledger=store(db);
  await ledger.save(1,[item()]);
  const stale=ledger.get(1).items;
  await ledger.save(1,[]);
  await assert.rejects(ledger.save(1,stale),{status:409});
  assert.deepEqual(ledger.get(1).items,[]);
 } finally {db.close()}
});

test('账号账本 round-trip 保留习惯入口和指定模拟年，兼容旧条目',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const s=store(db);
  const items=[item(),item({source:'theatre-preset',paths:['hk','sz','cross']}),
   item({freq:'once',month:8,year:1,paths:['cross']})];
  s.write(1,items);
  assert.deepEqual(s.get(1).items,items);
 }finally{db.close()}
});
