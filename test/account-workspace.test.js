'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');

test('account workspace survives a new login and database reopen, isolates users, and rejects stale writes after erase',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'lb-workspace-'));
 process.env.LIFEBRIDGE_DATA_DIR=dir;
 const server=require('../server');
 const {closeAccountDatabase}=require('../lib/accounts');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try {
  async function call(path,cookie,body){
   const headers={...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})};
   const response=await fetch(base+path,{headers,method:body===undefined?'GET':'POST',body:JSON.stringify(body)});
   return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const first={email:'budget-a@example.com',password:'Test-pass-123',confirmPassword:'Test-pass-123'};
  const a=(await call('/api/account/register',null,first)).cookie;
  const b=(await call('/api/account/register',null,{...first,email:'budget-b@example.com'})).cookie;
  const profile={tiles:{hidden:['age'],extra:[{id:'one',icon:'🧭',label:'实习',value:'数据分析',tone:'a'}]},age:'18–24 岁',career:'数据分析师',stage:'港校应届毕业生',work:'香港',home:'深圳',currency:'HKD',salary:30000};
  const registered=(await call('/api/account/session',a)).data;
  assert.equal((await call('/api/account/profile',a,{profile,answers:['','','','',''],version:registered.profileVersion})).status,200);
  assert.equal((await call('/api/account/profile',a,{profile,answers:['','','','',''],version:registered.profileVersion})).status,409);
  assert.equal((await call('/api/workspace')).status,401);
  const empty=(await call('/api/workspace',a)).data;
  assert.deepEqual(empty.items,[]);
  assert.equal(empty.budget,null);
  const paths=['hk','sz','cross'].map(id=>({id,salary:22000,...(id==='cross'?{}:{rent:4200}),other:1500,deductions:1000,travel:300,rate:1,minutes:70}));
  const oneOff={name:'游戏充值',amount:300,kind:'expense',freq:'once',paths:['cross'],yearMonth:'2027-08',source:'theatre-month'};
  const legacy=[{name:'旧学费',amount:700,kind:'expense',freq:'once',paths:['cross'],month:8},
    {name:'旧设备',amount:900,kind:'expense',freq:'once',paths:['cross'],month:8,year:1}];
  const snapshot={version:empty.version,budget:{paths,autoDeductions:{hk:false,sz:false,cross:false},editedSalaries:['sz']},goal:{name:'学费',amount:85000},items:[{name:'兼职',amount:400,kind:'income',freq:'monthly',paths:['cross']},oneOff,...legacy]};
  assert.equal((await call('/api/workspace',a,{...snapshot,goal:{name:'invalid',amount:-1}})).status,400);
  for (const invalid of [{yearMonth:'2027-13'},{yearMonth:'2027-8'},{yearMonth:'0000-08'},{kind:'expense',freq:'monthly'},{month:8},{year:1}]) {
   assert.equal((await call('/api/workspace',a,{...snapshot,items:[{...oneOff,...invalid}]})).status,400);
  }
  assert.equal((await call('/api/workspace',b,snapshot)).status,409);
  const withRetry={...snapshot,requestId:'test-save-1234567890'};
  const saved=await call('/api/workspace',a,withRetry);
  assert.equal(saved.status,200);
  assert.deepEqual(saved.data.items,snapshot.items);
  assert.deepEqual((await call('/api/workspace',a)).data.items,snapshot.items);

  // Retry after the commit succeeded but its response was lost.
  const retry=await call('/api/workspace',a,withRetry);
  assert.equal(retry.status,200);
  assert.deepEqual(retry.data,saved.data);
  assert.equal((await call('/api/workspace',a,{...withRetry,items:[]})).status,409);
  assert.equal((await call('/api/workspace',a,snapshot)).status,409);
  assert.deepEqual((await call('/api/workspace',b)).data.items,[]);
  closeAccountDatabase();
  const fresh=(await call('/api/account/login',null,first)).cookie;
  const savedProfile=(await call('/api/account/session',fresh)).data.profile;
  assert.equal(savedProfile.salary,30000);
  assert.deepEqual(savedProfile.tiles,profile.tiles);
  const restored=(await call('/api/workspace',fresh)).data;
  assert.deepEqual(restored,saved.data);
  assert.deepEqual(restored.items,snapshot.items);
  const {moveLedgerEntry}=require('../src/ledger.mjs');
  const moved=moveLedgerEntry(oneOff,'2028-01');
  const afterMove=await call('/api/workspace',fresh,{...restored,items:[restored.items[0],moved,...legacy]});
  assert.equal(afterMove.status,200);
  assert.deepEqual((await call('/api/workspace',a)).data.items,[restored.items[0],moved,...legacy]);

  const insight=await call('/api/decision/intelligence',fresh,{topic:'commute',mode:'offline'});
  const cross=insight.data.savedBudget.rows.find(row=>row.id==='cross');
  assert.equal(cross.monthly,23400);
  assert.equal(cross.hours,70*22/60);
  assert.equal(insight.data.savedBudget.goalAmount,85000);
  const preview=await call('/api/compare',fresh,{budget:snapshot.budget,items:snapshot.items});
  assert.equal(preview.data.rows.find(row=>row.id==='cross').monthly,cross.monthly);
  const reloadedSummary=await call('/api/workspace/analysis',fresh);
  assert.deepEqual(reloadedSummary.data.savedBudget,insight.data.savedBudget);
  const advisorModule=require('../lib/advisor');
  const originalAdvisor=advisorModule.advisor;
  try{
   advisorModule.advisor=async input=>({received:input});
   const advisor=await call('/api/advisor/chat',fresh,{messages:[{role:'user',content:'职业计划'}],profile:{career:'替换职业'},budget:snapshot.budget,items:snapshot.items});
   assert.deepEqual(advisor.data.received.profile,{career:profile.career,work:profile.work,home:profile.home});
   assert.equal(advisor.data.received.items,undefined);
   assert.equal(advisor.data.received.budget,undefined);
  }finally{advisorModule.advisor=originalAdvisor}
  const scaled=structuredClone(snapshot.budget);
  scaled.paths[2].rate=.0001;
  scaled.paths[1].rent=20000;
  assert.equal((await call('/api/compare',fresh,{budget:scaled,items:snapshot.items})).status,200);
  const timeline=(await call('/api/career/timeline',fresh)).data;
  const settings={cities:['香港','深圳'],industry:'其他/未确定',jobType:'校园招聘',season:'秋招',graduation:'2026-07-01',target:'产品经理'};
  assert.equal((await call('/api/career/draft',fresh,{...settings,version:timeline.version})).status,200);
  assert.equal((await call('/api/career/draft',fresh,{...settings,version:timeline.version})).status,409);
  const draft=(await call('/api/career/timeline',a)).data;
  assert.equal(draft.draft.target,'产品经理');
  assert.equal(draft.plan,null);
  const identity=await call('/api/decision/intelligence',a,{topic:'identity',mode:'offline'});
  assert.equal(identity.data.deadline.known,true);
  const savedPlan=await call('/api/career/timeline',a,{...settings,mode:'offline',version:draft.version});
  assert.equal(savedPlan.status,200);
  const task=savedPlan.data.plan.tasks[0];
  const progressRequest={id:task.id,done:true,generatedAt:savedPlan.data.plan.generatedAt,version:savedPlan.data.version};
  const beforeProgress=(await call('/api/workspace',fresh)).data;
  assert.equal((await call('/api/career/progress',a,progressRequest)).status,200);
  assert.equal((await call('/api/career/progress',fresh,{...progressRequest,done:false})).status,409);
  assert.equal((await call('/api/my-data/erase',fresh,{version:beforeProgress.version,careerVersion:beforeProgress.careerVersion})).status,409);
  assert.equal((await call('/api/career/timeline',fresh)).data.progress[task.id],true);
  await call('/api/account/profile',b,{profile,answers:['','','','','']});
  assert.equal((await call('/api/career/timeline',b)).data.draft,null);
  assert.equal((await call('/api/my-data/erase',a,{})).status,409);
  const latest=(await call('/api/workspace',a)).data;
  assert.equal((await call('/api/my-data/erase',a,{version:empty.version,careerVersion:latest.careerVersion})).status,409);
  assert.deepEqual((await call('/api/workspace',fresh)).data,latest);
  assert.equal((await call('/api/my-data/erase',a,{version:latest.version,careerVersion:latest.careerVersion})).status,200);
  assert.equal((await call('/api/workspace',a,withRetry)).status,409);
  const erased=(await call('/api/workspace',fresh)).data;
  assert.deepEqual(erased.items,[]);
  assert.equal(erased.canImportLedger,false);
  assert.equal((await call('/api/career/timeline',fresh)).data.plan,null);
  assert.equal((await call('/api/career/draft',fresh,{...settings,version:savedPlan.data.version})).status,409);
  assert.equal((await call('/api/workspace',fresh,{...snapshot,version:restored.version})).status,409);
  assert.equal((await call('/api/ledger',fresh,{items:restored.items})).status,409);
  assert.deepEqual((await call('/api/workspace',a)).data,erased);
 } finally {
  await new Promise(resolve=>server.close(resolve));
  closeAccountDatabase();
  rmSync(dir,{recursive:true,force:true});
 }
});

test('existing ledger database hydrates before any workspace write; backup includes committed WAL changes',async()=>{
 const {DatabaseSync}=require('node:sqlite');
 const {mkdirSync}=require('node:fs');
 const {backup}=require('../scripts/backup-sqlite');
 const {store}=require('../lib/account-workspace');
 const root=mkdtempSync(join(tmpdir(),'lb-backup-'));
 const source=join(root,'data'),backups=join(root,'archives');
 mkdirSync(source,{mode:0o700});mkdirSync(backups,{mode:0o700});
 const db=new DatabaseSync(join(source,'accounts.sqlite'));
 try{
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE user_ledger(uid INTEGER PRIMARY KEY, items TEXT NOT NULL, updated TEXT NOT NULL)');
  const items=[{name:'旧版记录',amount:255,kind:'expense',freq:'monthly',paths:['sz']}];
  db.prepare('INSERT INTO user_ledger VALUES(?,?,?)').run(1,JSON.stringify(items),'2026-12-01T00:00:00.000Z');
  const workspace=store(db);
  const previous=workspace.get(1);
  assert.deepEqual(previous.items,items);
  assert.equal(previous.canImportLedger,false);
  assert.equal(workspace.get(2).canImportLedger,true);
  const goalOnly=workspace.save(2,{...workspace.get(2),goal:{name:'应急金',amount:12000}});
  assert.equal(goalOnly.canImportLedger,true);
  const copy=new DatabaseSync(backup(source,backups),{readOnly:true});
  try{
   assert.deepEqual(JSON.parse(copy.prepare('SELECT items FROM user_ledger WHERE uid=1').get().items),items);
   assert.equal(JSON.parse(copy.prepare('SELECT goal FROM account_workspace WHERE uid=2').get().goal).amount,12000);
  }finally{copy.close()}
 }finally{
  db.close();rmSync(root,{recursive:true,force:true});
 }
});
