const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PassThrough}=require('node:stream');

async function startAccountServer(t){
 const dir=mkdtempSync(join(tmpdir(),'lb-switch-'));
 process.env.LIFEBRIDGE_DATA_DIR=dir;
 const server=require('../server');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve));
  require('../lib/accounts').closeAccountDatabase();
  rmSync(dir,{recursive:true,force:true});
 });
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,cookie='',context,body)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(context===undefined?{}:{'X-LB-Page':context}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const credentials=email=>({email,password:'Test-pass-123',confirmPassword:'Test-pass-123'});
 const auth=async(path,cookie,context,email)=>{
  const r=await call('/api/account/'+path,cookie,context,credentials(email));
  assert.equal(r.status,200);
  return {context:r.headers.get('X-LB-Page'),cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};
 };
 return {server,base,call,auth};
}

test('Chinese text survives a split upload in the saved profile and advisor input',async t=>{
 const {server,base,auth,call}=await startAccountServer(t);
 const email='profile-reader@example.com';
 const first=await auth('register','','anonymous',email);
 async function postSplit(path,data,word){
  const bytes=Buffer.from(JSON.stringify(data));
  const split=bytes.indexOf(word)+1;
  assert.ok(split>0);
  const received=Promise.withResolvers();
  server.once('request',req=>req.once('data',received.resolve));
  const body=new PassThrough();
  const reply=fetch(base+path,{method:'POST',duplex:'half',body,headers:{
   cookie:first.cookie,'X-LB-Page':first.context,'Content-Type':'application/json'
  }});
  body.write(bytes.subarray(0,split));
  await received.promise;
  body.end(bytes.subarray(split));
  const r=await reply;
  assert.equal(r.status,200);
  return r.json();
 }
 const profile={age:'18–24 岁',work:'香港',home:'深圳',career:'数据分析师',currency:'HKD',salary:30000};
 await postSplit('/api/account/profile',{profile,answers:['','','','','']},profile.career);
 const fresh=await auth('login','','anonymous',email);
 const read=await call('/api/account/session',fresh.cookie,fresh.context);
 assert.deepEqual((await read.json()).profile,profile);

 const messages=[{role:'user',content:'想了解跨境通勤'}];
 t.mock.method(require('../lib/advisor'),'advisor',async input=>({messages:input.messages}));
 const result=await postSplit('/api/advisor/chat',{messages},'跨');
 assert.deepEqual(result.messages,messages);
 const oversized=await call('/api/account/profile',fresh.cookie,fresh.context,{
  profile:{...profile,career:'职'.repeat(6000)},answers:['','','','','']
 });
 assert.equal(oversized.status,413);
});

test('page sessions isolate account switches and rotate on a fresh login',async t=>{
  const {call,auth}=await startAccountServer(t);
  const a=await auth('register','','anonymous','switch-a@example.com');
  assert.ok(a.context);
  const blank=await (await call('/api/workspace',a.cookie,a.context)).json();
  const data={...blank,goal:{name:'甲的目标',amount:11111}};
  const savedA=await (await call('/api/workspace',a.cookie,a.context,data)).json();
  assert.equal(savedA.goal.amount,11111);
  const b=await auth('register',a.cookie,a.context,'switch-b@example.com');
  assert.notEqual(a.context,b.context);
  for(const [path,body] of [['/api/account/session'],['/api/workspace'],['/api/workspace/analysis'],['/api/account/logout',{}],['/api/career/draft',{}],['/api/workspace',{}]]){
   const response=await call(path,b.cookie,a.context,body);
   assert.equal(response.status,409,path);
   assert.equal(response.headers.get('X-LB-Session-Changed'),'1');
  }
  assert.equal((await call('/api/account/session',b.cookie)).status,409);
  assert.equal((await (await call('/api/account/session',b.cookie,b.context)).json()).email,'switch-b@example.com');
  const otherBrowser=await auth('login','','anonymous','switch-a@example.com');
  const remote=await (await call('/api/workspace',otherBrowser.cookie,otherBrowser.context)).json();
  assert.equal(remote.goal.amount,11111);
  assert.equal((await call('/api/my-data/erase',otherBrowser.cookie,otherBrowser.context,{version:remote.version,careerVersion:remote.careerVersion})).status,200);
  assert.equal((await (await call('/api/workspace',b.cookie,b.context)).json()).goal,null);
  const again=await auth('login',b.cookie,b.context,'switch-a@example.com');
  assert.notEqual(again.context,a.context);
  assert.equal((await call('/api/workspace',again.cookie,a.context)).status,409);
  assert.equal((await call('/api/workspace',again.cookie,again.context,{...data,version:savedA.version})).status,409);
  const cleared=await (await call('/api/workspace',again.cookie,again.context)).json();
  assert.equal(cleared.goal,null);
  assert.equal(cleared.canImportLedger,false);
  assert.equal((await call('/api/workspace',a.cookie,a.context)).status,409);
});

test('delayed workspace requests cannot write after logout and a fresh login to A',async t=>{
 const {server,base,call,auth}=await startAccountServer(t);
 const emailA='delay-a@example.com',emailB='delay-b@example.com';
 const first=await auth('register','','anonymous',emailA);
 const other=await auth('register','','anonymous',emailB);
 const secondDevice=await auth('login','','anonymous',emailA);
 const read=async session=>{
  const r=await call('/api/workspace',session.cookie,session.context);
  assert.equal(r.status,200);
  return r.json();
 };
 const beforeB=await read(other);
 const initial=await read(first);
 assert.deepEqual(await read(secondDevice),initial);
 const oldSave={...initial,goal:{name:'旧目标',amount:12345},requestId:'first-login-save-A'};
 const headers={cookie:first.cookie,'X-LB-Page':first.context,'Content-Type':'application/json'};
 const endpoint=base+'/api/workspace';
 const json=JSON.stringify(oldSave);
 const delayed=new Request(endpoint,{method:'POST',headers,body:json});

 // Let the handler receive the first chunk while A's original login is still active.
 const started=Promise.withResolvers();
 server.once('request',req=>req.once('data',started.resolve));
 const upload=new PassThrough();
 const partial=fetch(endpoint,{method:'POST',headers,body:upload,duplex:'half'});
 upload.write(json.slice(0,1));
 try{
  await started.promise;
  assert.deepEqual(await read(first),initial);
  assert.equal((await call('/api/account/logout',first.cookie,first.context,{})).status,200);
  const b=await auth('login','','anonymous',emailB);
  assert.equal((await call('/api/account/logout',b.cookie,b.context,{})).status,200);
  const again=await auth('login','','anonymous',emailA);
  assert.notEqual(again.context,first.context);
  const saved=await call('/api/workspace',again.cookie,again.context,{
   ...await read(again),goal:{name:'新目标',amount:33333},requestId:'second-login-save-A'
  });
  assert.equal(saved.status,200);
  const latest=await saved.json();
  assert.equal(latest.goal.amount,33333);

  upload.end(json.slice(1));
  const replies=[
   ['entire request delayed',await fetch(delayed)],
   ['body delayed',await partial],
   ['browser now using new login cookie',await call('/api/workspace',again.cookie,first.context,oldSave)]
  ];
  for(const [timing,reply] of replies){
   assert.equal(reply.status,409,timing);
   assert.equal(reply.headers.get('X-LB-Session-Changed'),'1',timing);
  }
  // Another device still has a valid login, but its workspace version is old.
  const staleVersion=await call('/api/workspace',secondDevice.cookie,secondDevice.context,oldSave);
  assert.equal(staleVersion.status,409);
  assert.equal(staleVersion.headers.has('X-LB-Session-Changed'),false);
  assert.deepEqual(await read(again),latest);
  assert.deepEqual(await read(other),beforeB);
 }finally{
  upload.destroy();
  await partial.catch(()=>{});
 }
});
