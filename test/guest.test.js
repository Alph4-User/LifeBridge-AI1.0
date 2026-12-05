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
