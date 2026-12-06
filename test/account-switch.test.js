const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');

test('page sessions isolate account switches and rotate on a fresh login',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'lb-switch-'));
 process.env.LIFEBRIDGE_DATA_DIR=dir;
 const server=require('../server');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,cookie='',context,body)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(context===undefined?{}:{'X-LB-Page':context}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const credentials=email=>({email,password:'Test-pass-123',confirmPassword:'Test-pass-123'});
 const auth=async(path,cookie,context,email)=>{
  const r=await call('/api/account/'+path,cookie,context,credentials(email));
  assert.equal(r.status,200);
  return {context:r.headers.get('X-LB-Page'),cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};
 };
 try{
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
 }finally{
  await new Promise(resolve=>server.close(resolve));
  require('../lib/accounts').closeAccountDatabase();
  rmSync(dir,{recursive:true,force:true});
 }
});
