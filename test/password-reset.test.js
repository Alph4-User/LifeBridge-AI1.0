const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lb-reset-'))
process.env.LIFEBRIDGE_DATA_DIR=dir
delete process.env.SMTP_HOST;delete process.env.RESEND_API_KEY;delete process.env.PUBLIC_URL;delete process.env.MAIL_FROM
const server=require('../server')
const {closeAccountDatabase}=require('../lib/accounts')
const {buildMessage}=require('../lib/mailer')

test('forgot/reset password flow',async t=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const sent=[];const realFetch=globalThis.fetch
 t.after(async()=>{globalThis.fetch=realFetch;await new Promise(r=>server.close(r));closeAccountDatabase();fs.rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+server.address().port
 const post=(route,body)=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 // Without a mail service the request is refused honestly instead of pretending an email went out.
 const refused=await post('/api/account/forgot',{email:'a@example.com'})
 assert.equal(refused.status,503)
 process.env.RESEND_API_KEY='test-key';process.env.MAIL_FROM='LifeBridge <noreply@example.com>'
 globalThis.fetch=async(url,opts)=>{if(String(url).startsWith('https://api.resend.com/')){sent.push(JSON.parse(opts.body));return {ok:true,status:200}}return realFetch(url,opts)}
 const reg=await post('/api/account/register',{email:'a@example.com',password:'oldpassword1',confirmPassword:'oldpassword1'})
 assert.equal(reg.status,200)
 const cookie=reg.headers.get('set-cookie').split(';')[0]
 // Unknown and known addresses get the identical answer.
 const unknown=await post('/api/account/forgot',{email:'nobody@example.com'})
 const known=await post('/api/account/forgot',{email:'a@example.com'})
 assert.equal(unknown.status,200);assert.equal(known.status,200)
 assert.deepEqual(await unknown.json(),await known.json())
 await new Promise(r=>setTimeout(r,50))
 assert.equal(sent.length,1,'exactly one email, only for the registered address')
 assert.deepEqual(sent[0].to,['a@example.com'])
 const link=sent[0].text.match(/\?reset=([a-f0-9]{64})/)?.[1]
 assert.ok(link,'the emailed text contains the reset link')
 // Bad tokens and mismatched passwords are refused.
 assert.equal((await post('/api/account/reset',{token:'x',password:'newpassword1',confirmPassword:'newpassword1'})).status,400)
 assert.equal((await post('/api/account/reset',{token:link,password:'newpassword1',confirmPassword:'different123'})).status,400)
 assert.equal((await post('/api/account/reset',{token:link,password:'short',confirmPassword:'short'})).status,400)
 const ok=await post('/api/account/reset',{token:link,password:'newpassword1',confirmPassword:'newpassword1'})
 assert.equal(ok.status,200)
 // Token is single use, old password and old sessions stop working.
 assert.equal((await post('/api/account/reset',{token:link,password:'another1234',confirmPassword:'another1234'})).status,400)
 assert.equal((await post('/api/account/login',{email:'a@example.com',password:'oldpassword1'})).status,401)
 assert.equal((await post('/api/account/login',{email:'a@example.com',password:'newpassword1'})).status,200)
 const session=await (await fetch(base+'/api/account/session',{headers:{cookie}})).json()
 assert.equal(session.email,undefined)
})
test('reset mail is encoded as UTF-8',async t=>{
 const m=buildMessage({from:'a@b.com',to:'c@d.com',subject:'重置',text:'你好'})
 assert.match(m,/Subject: =\?UTF-8\?B\?/);assert.match(m,/Content-Transfer-Encoding: base64/)
})
