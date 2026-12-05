const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lb-reset-'))
process.env.LIFEBRIDGE_DATA_DIR=dir
for(const k of ['SMTP_HOST','RESEND_API_KEY','PUBLIC_URL','MAIL_FROM','LIFEBRIDGE_DEV_CODES'])delete process.env[k]
process.env.TRUST_PROXY='1'
let ipn=0
const server=require('../server')
const {closeAccountDatabase}=require('../lib/accounts')
const {buildMessage}=require('../lib/mailer')

before(async()=>{server.listen(0,'127.0.0.1');await once(server,'listening')})
after(async()=>{await new Promise(r=>server.close(r));closeAccountDatabase();fs.rmSync(dir,{recursive:true,force:true})})

test('forgot password with an emailed 6-digit code',async t=>{
 const sent=[];const realFetch=globalThis.fetch
 t.after(()=>{globalThis.fetch=realFetch})
 const base='http://127.0.0.1:'+server.address().port
 const post=(route,body)=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json','x-forwarded-for':'10.0.0.'+(++ipn)},body:JSON.stringify(body)})
 // Without a mail service the request is refused honestly instead of pretending an email went out.
 assert.equal((await post('/api/account/forgot',{email:'a@example.com'})).status,503)
 process.env.RESEND_API_KEY='test-key';process.env.MAIL_FROM='LifeBridge <noreply@example.com>'
 globalThis.fetch=async(url,opts)=>{if(String(url).startsWith('https://api.resend.com/')){sent.push(JSON.parse(opts.body));return {ok:true,status:200}}return realFetch(url,opts)}
 const reg=await post('/api/account/register',{email:'a@example.com',password:'oldpassword1',confirmPassword:'oldpassword1'})
 assert.equal(reg.status,200)
 const cookie=reg.headers.get('set-cookie').split(';')[0]
 const unknown=await post('/api/account/forgot',{email:'nobody@example.com'})
 const known=await post('/api/account/forgot',{email:'a@example.com'})
 assert.equal(unknown.status,200);assert.equal(known.status,200)
 assert.deepEqual(await unknown.json(),await known.json())          // same answer either way
 await new Promise(r=>setTimeout(r,50))
 assert.equal(sent.length,1,'one email, only for the registered address')
 assert.deepEqual(sent[0].to,['a@example.com'])
 const code=sent[0].text.match(/\b(\d{6})\b/)[1]
 assert.match(sent[0].subject,new RegExp(code))
 const reset=(c,pw='newpassword1',confirm=pw,email='a@example.com')=>post('/api/account/reset',{email,code:c,password:pw,confirmPassword:confirm})
 assert.equal((await reset('abc')).status,400)
 assert.equal((await reset(code,'newpassword1','different123')).status,400)
 assert.equal((await reset(code,'short')).status,400)
 const wrong=code==='000000'?'111111':'000000'
 assert.equal((await reset(wrong)).status,400)                       // wrong code
 assert.equal((await reset(code,'newpassword1','newpassword1','nobody@example.com')).status,400)
 assert.equal((await reset(code)).status,200)
 assert.equal((await reset(code,'another1234')).status,400)          // single use
 assert.equal((await post('/api/account/login',{email:'a@example.com',password:'oldpassword1'})).status,401)
 assert.equal((await post('/api/account/login',{email:'a@example.com',password:'newpassword1'})).status,200)
 const session=await (await fetch(base+'/api/account/session',{headers:{cookie}})).json()
 assert.equal(session.email,undefined)                                // old sessions are signed out
})
test('code locks after too many wrong tries',async t=>{
 const {accounts}=require('../lib/accounts')
 const d2=fs.mkdtempSync(path.join(os.tmpdir(),'lb-reset2-'))
 const db=require('../lib/accounts').database()
 const uid=db.prepare("INSERT INTO users(email,email_key,salt,hash) VALUES('b@example.com','b@example.com','s',x'00')").run().lastInsertRowid
 const crypto=require('node:crypto'),digest=v=>crypto.createHash('sha256').update(v).digest('hex')
 db.prepare('INSERT INTO password_codes(uid,hash,expires,attempts) VALUES(?,?,?,0)').run(uid,digest('code:'+uid+':123456'),Date.now()+600000)
 const base='http://127.0.0.1:'+server.address().port
 const post=body=>fetch(base+'/api/account/reset',{method:'POST',headers:{'Content-Type':'application/json','x-forwarded-for':'10.0.0.'+(++ipn)},body:JSON.stringify(body)})
 for(let i=0;i<5;i++)assert.equal((await post({email:'b@example.com',code:'000001',password:'newpassword1',confirmPassword:'newpassword1'})).status,400)
 const locked=await post({email:'b@example.com',code:'123456',password:'newpassword1',confirmPassword:'newpassword1'})
 assert.equal(locked.status,400)                                       // even the right code no longer works
 assert.match((await locked.json()).error,/太多/)
 fs.rmSync(d2,{recursive:true,force:true})
})
test('a mailbox cannot register twice (case, spaces, +tag, full-width, gmail dots)',async t=>{
 const base='http://127.0.0.1:'+server.address().port
 const reg=email=>fetch(base+'/api/account/register',{method:'POST',headers:{'Content-Type':'application/json','x-forwarded-for':'10.0.0.'+(++ipn)},body:JSON.stringify({email,password:'password123',confirmPassword:'password123'})})
 assert.equal((await reg('Dup@Example.com')).status,200)
 for(const e of ['dup@example.com','  DUP@example.com ','dup+x@example.com','ｄup@example.com'])assert.equal((await reg(e)).status,409,e)
 assert.equal((await reg('first.last@gmail.com')).status,200)
 assert.equal((await reg('firstlast@gmail.com')).status,409)
 assert.equal((await reg('first.last+job@googlemail.com')).status,409)
 assert.equal((await reg('not an email')).status,400)
})
test('reset mail is encoded as UTF-8',()=>{
 const m=buildMessage({from:'a@b.com',to:'c@d.com',subject:'验证码',text:'你好'})
 assert.match(m,/Subject: =\?UTF-8\?B\?/);assert.match(m,/Content-Transfer-Encoding: base64/)
})
