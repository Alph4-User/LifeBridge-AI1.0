const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lb-admin-'))
process.env.LIFEBRIDGE_DATA_DIR=dir
const server=require('../server')
const {setAccountRole,closeAccountDatabase}=require('../lib/accounts')
test('admin access is enforced on the server and role changes affect existing sessions',async t=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(async()=>{
  await new Promise(r=>server.close(r))
  closeAccountDatabase()
  fs.rmSync(dir,{recursive:true,force:true})
 })
 const base='http://127.0.0.1:'+server.address().port
 const req=(route,cookie,body)=>fetch(base+route,{headers:{...(cookie?{cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})})
 const endpoints=[['/api/admin/summary',undefined],['/api/health/zhihu',{}],['/api/evidence',[]]]
 for(const [route,body] of endpoints)assert.equal((await req(route,null,body)).status,401)
 const email='operator@example.test',password='test-password-2026'
 const registration=await req('/api/account/register',null,{email,password,confirmPassword:password,role:'admin'})
 assert.equal(registration.status,200)
 assert.equal((await registration.json()).role,'user')
 const cookie=registration.headers.get('set-cookie').split(';')[0]
 for(const [route,body] of endpoints)assert.equal((await req(route,cookie,body)).status,403)
 setAccountRole(email,'admin')
 const session=await (await req('/api/account/session',cookie)).json()
 assert.equal(session.role,'admin')
 const summary=await req('/api/admin/summary',cookie)
 assert.equal(summary.status,200)
 assert.equal((await summary.json()).counts.admins,1)
 setAccountRole(email,'user')
 assert.equal((await req('/api/admin/summary',cookie)).status,403)
 assert.equal((await (await req('/api/account/session',cookie)).json()).role,'user')
})
