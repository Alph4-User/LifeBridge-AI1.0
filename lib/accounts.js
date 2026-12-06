const {cities,notEmployed}=require('./profile-cities.json')
const { validPreferences } = require('./decision')
const { DatabaseSync } = require('node:sqlite')
const { randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto')
const derive = require('node:util').promisify(scrypt)
const fs = require('node:fs')
const path = require('node:path')

let db
function database() {
  if (db) return db
  const dir = process.env.LIFEBRIDGE_DATA_DIR || path.join(__dirname, '../data')
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  db = new DatabaseSync(path.join(dir, 'accounts.sqlite'))
  db.exec('PRAGMA busy_timeout=3000')
  db.exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL, profile TEXT); CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS password_codes (uid INTEGER PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)')
  if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))")
  // email_key is the canonical form of an address (no +tag, no gmail dots) so one mailbox cannot register twice.
  if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='email_key')) db.exec('ALTER TABLE users ADD COLUMN email_key TEXT')
  for (const u of db.prepare('SELECT id,email FROM users WHERE email_key IS NULL').all()) db.prepare('UPDATE users SET email_key=? WHERE id=?').run(emailKey(u.email), u.id)
  db.exec('CREATE INDEX IF NOT EXISTS users_email_key ON users(email_key)')
  return db
}
function normalizeEmail(value) {
  const e = String(value || '').normalize('NFKC').trim().toLowerCase()
  return e.length <= 254 && /^[a-z0-9._%+\-]+@[a-z0-9\-]+(\.[a-z0-9\-]+)*\.[a-z]{2,}$/.test(e) ? e : ''
}
function emailKey(email) {
  const [local, domain] = String(email).split('@')
  if (!domain) return String(email)
  let l = local.split('+')[0]
  if (domain === 'gmail.com' || domain === 'googlemail.com') l = l.replace(/\./g, '')
  return l + '@' + (domain === 'googlemail.com' ? 'gmail.com' : domain)
}
function closeAccountDatabase() {
  db?.close()
  db = undefined
}
// Sample profile for guest demo accounts: a fresh HKU-style graduate weighing all three paths.
const GUEST_PROFILE = { age:'18–24 岁', career:'数据分析师', stage:'港校应届毕业生', work:'香港', home:'深圳', currency:'HKD', salary:27500 }
const digest = value => createHash('sha256').update(value).digest('hex')
const week = 604800
const attempts = new Map()
const resetCooldown = new Map()
// Behind a reverse proxy every request shares the proxy's socket address.
// Only when TRUST_PROXY is set, take the client address the trusted proxy appended
// (the right-most X-Forwarded-For entry); clients cannot spoof that entry.
function clientIp(req) {
  if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean)
    if (forwarded.length) return forwarded.at(-1)
  }
  return req.socket.remoteAddress
}
function sessionToken(req) {
  return (req.headers.cookie || '').match(/(?:^|;\s*)lb_session=([a-f0-9]{64})(?:;|$)/)?.[1]
}
function sessionUser(req) {
  const token=sessionToken(req)
  return token ? database().prepare('SELECT users.* FROM sessions JOIN users ON uid=id WHERE token=? AND expires>?').get(digest(token), Date.now()) : null
}
// A page marker identifies one login, but cannot authenticate a request.
const pageMarker=token=>token?digest('lifebridge-page:'+token):'anonymous'
function activeMarker(req){
  const token=sessionToken(req)
  const live=token && database().prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(digest(token),Date.now())
  return pageMarker(live?token:null)
}
const viewCookie=(value,maxAge)=>'lb_view='+value+'; Path=/; SameSite=Lax; Max-Age='+maxAge+(process.env.NODE_ENV==='production'?'; Secure':'')
function checkPage(req,res,json){
  const expected=req.headers['x-lb-page']
  if(expected===undefined&&!/(?:^|;\s*)lb_view=/.test(req.headers.cookie||''))return true
  if(expected===activeMarker(req))return true
  res.setHeader('X-LB-Session-Changed','1')
  json(res,409,{error:'登录状态已变更，请重新打开页面'})
  return false
}
function sessionCookies(req,res,token,age,attributes){
  const cookies=['lb_session='+(token||'')+'; Max-Age='+age+attributes]
  if(req.headers['x-lb-page']!==undefined || req.headers.origin){
    const marker=pageMarker(token)
    cookies.push(viewCookie(marker,token?age:604800))
    res.setHeader('X-LB-Page',marker)
  }
  res.setHeader('Set-Cookie',cookies)
}
function validTiles(tiles) {
  return tiles && Array.isArray(tiles.hidden) && tiles.hidden.length<=32 &&
    tiles.hidden.every(key=>typeof key==='string'&&key.length<=32) &&
    Array.isArray(tiles.extra) && tiles.extra.length<=24 &&
    tiles.extra.every(tile=>tile && Object.keys(tile).length===5 &&
      ['id','icon','label','value','tone'].every(key=>typeof tile[key]==='string') &&
      tile.id.length<=40 && tile.icon.length<=12 && tile.label.trim() && tile.label.length<=16 &&
      tile.value.length<=40 && /^[a-h]$/.test(tile.tone))
}
function validGraduationDate(date) {
  if(date==='')return true
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false
  const parsed=new Date(date)
  return Number.isFinite(parsed.valueOf())&&parsed.toISOString().slice(0,10)===date
}
const profileVersion = (uid,raw) => digest(JSON.stringify([String(uid),raw||'']))
function validProfile(p) {
  if (!p || typeof p.career !== 'string' || p.career.length > 60) return false
  if (p.targetCareer !== undefined && (typeof p.targetCareer !== 'string' || p.targetCareer.length > 60)) return false
  if (!p.career.trim() && (!(p.stage === '正在找工作' || p.work === '尚未就业') || !p.targetCareer?.trim())) return false
  if (p.stage !== undefined && (typeof p.stage !== 'string' || p.stage.length > 60)) return false
  if (p.preferences !== undefined && !validPreferences(p.preferences)) return false
  return ['age','home','work'].every(k => typeof p[k]==='string' && p[k].trim() && p[k].length<=60)
    && ['HKD','RMB','USD'].includes(p.currency) && Number.isFinite(p.salary) && p.salary>=0 && p.salary<=92000000
}
function advisorAccess(req) {
  const user=sessionUser(req)
  if(!user)return {status:401,error:'请先登录或注册后使用 AI 顾问'}
  const {profile,answers}=JSON.parse(user.profile || '{}')
  if(!validProfile(profile))return {status:403,error:'请先完成个人档案后使用 AI 顾问'}
  return {status:200,profile,answers,userId:String(user.id)}
}
const GUEST_EMAIL = /^guest-[0-9a-f]{16}@guest\.lifebridge\.invalid$/
/**
 * Demo guests are throwaway accounts: once their one-day session is gone nobody can log back in
 * (the password is random and never shown). Remove them and everything stored under their id, so
 * the database does not grow with every judge who clicks "游客体验".
 */
function purgeExpiredGuests(db, now = Date.now()) {
  const guests = db.prepare("SELECT id,email FROM users WHERE email LIKE 'guest-%@guest.lifebridge.invalid'").all()
    .filter(u => GUEST_EMAIL.test(u.email) && !db.prepare('SELECT 1 FROM sessions WHERE uid=? AND expires>?').get(u.id, now))
  if (!guests.length) return 0
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('users','sessions')").all()
    .map(t => t.name).filter(name => db.prepare('PRAGMA table_info("' + name.replace(/"/g, '') + '")').all().some(c => c.name === 'uid'))
  db.exec('BEGIN')
  try {
    for (const g of guests) {
      for (const t of tables) db.prepare('DELETE FROM "' + t + '" WHERE uid=?').run(g.id)
      db.prepare('DELETE FROM sessions WHERE uid=?').run(g.id)
      db.prepare('DELETE FROM users WHERE id=?').run(g.id)
    }
    // answers and likes that pointed at posts that no longer exist
    const has = n => db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(n)
    if (has('wall_answers') && has('wall_questions')) db.exec('DELETE FROM wall_answers WHERE question NOT IN (SELECT id FROM wall_questions)')
    if (has('wall_likes') && has('wall_questions')) db.exec('DELETE FROM wall_likes WHERE question NOT IN (SELECT id FROM wall_questions)')
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  return guests.length
}
let lastPurge = 0
const guestAttempts = new Map()
const GUEST_PER_HOUR = 60

async function accounts(req, res, route, json) {
  const fail = (code, error) => json(res, code, { error })
  const store = database()
  const token = sessionToken(req)
  if(route==='context'&&req.method==='GET'){
    const context=activeMarker(req)
    const marker=(req.headers.cookie||'').match(/(?:^|;\s*)lb_view=([^;]+)/)?.[1]
    if(marker!==context)res.setHeader('Set-Cookie',viewCookie(context,week))
    return json(res,200,{context})
  }
  const user = sessionUser(req)
  const view = u => ({ ...JSON.parse(u.profile || '{}'), email:u.email, profileVersion:profileVersion(u.id,u.profile), role:u.role==='admin'?'admin':'user', petStorageId:digest('pet:'+u.id+':'+u.email).slice(0,24) })
  if (route === 'session' && req.method === 'GET') return json(res, 200, user ? view(user) : {})
  if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415, '请使用 JSON 请求')
  let body = ''
  const maxBody=route==='profile'?16384:8192
  for await (const part of req) {
    body += part
    if (Buffer.byteLength(body) > maxBody) return fail(413, '请求过大')
  }
  if(!checkPage(req,res,json))return
  const input = JSON.parse(body)
  const cookie = '; Path=/; HttpOnly; SameSite=Lax' + (process.env.NODE_ENV === 'production' ? '; Secure' : '')
  if (route === 'logout') {
    if (token) store.prepare('DELETE FROM sessions WHERE token=?').run(digest(token))
    sessionCookies(req,res,null,0,cookie)
    return json(res, 200, {})
  }
  if (route === 'profile') {
    if (!user) return fail(401, '请重新登录')
    const { profile:p, answers } = input || {}
    if (!p || (!cities.includes(p.work) && p.work!==notEmployed) || !cities.includes(p.home)) {
      return fail(400,'请重新选择工作城市（香港、深圳或尚未就业）及居住城市（香港或深圳）')
    }
    if ((p.tiles!==undefined&&!validTiles(p.tiles)) || (p.graduationDate!==undefined&&!validGraduationDate(p.graduationDate)) || !validProfile(p)
      || !Array.isArray(answers) || answers.length!==5 || !answers.every(x=>typeof x==='string' && x.length<=100)) return fail(400,'资料格式有误')
    if ((user.profile || input.version!==undefined) && input.version!==profileVersion(user.id,user.profile)) return fail(409,'其他设备已修改档案，请刷新后重试')
    const allowed=['age','career','targetCareer','stage','work','home','currency','salary','weight','preferences','tiles','graduationDate']
    const current=JSON.parse(user.profile||'{}')
    const details=Object.fromEntries(allowed.filter(key=>Object.hasOwn(p,key)).map(key=>[key,p[key]]))
    if(details.tiles)details.tiles={hidden:details.tiles.hidden,extra:details.tiles.extra}
    else if(current.profile?.tiles)details.tiles=current.profile.tiles
    if(details.preferences)details.preferences={weights:details.preferences.weights,ratings:details.preferences.ratings}
    if(!Object.hasOwn(details,'graduationDate')&&current.profile?.graduationDate!==undefined)
      details.graduationDate=current.profile.graduationDate
    const raw=JSON.stringify({profile:details,answers,...(current.guest?{guest:true}:{})})
    const saved=store.prepare('UPDATE users SET profile=? WHERE id=? AND profile IS ?').run(raw,user.id,user.profile)
    if(!saved.changes)return fail(409,'其他设备已修改档案，请刷新后重试')
    return json(res,200,{profile:details,answers,profileVersion:profileVersion(user.id,raw)})
  }
  if (route === 'forgot' || route === 'reset') return passwordRoutes(route, input, req, res, fail, json)
  if (!['login','register','guest'].includes(route)) return fail(404,'未知操作')
  const ip=clientIp(req), now=Date.now()
  for (const [key,entry] of attempts) if (entry.until<=now) attempts.delete(key)
  const entry=attempts.get(ip) || {count:0,until:now+60000}
  attempts.set(ip,entry)
  if (++entry.count>20) return fail(429,'尝试次数过多，请稍后再试')
  if (route==='guest') {
    // A shared network (a classroom, a judging room) may create many guests, so the cap is per hour and generous.
    for (const [key,g] of guestAttempts) if (g.until<=now) guestAttempts.delete(key)
    const g=guestAttempts.get(ip) || {count:0,until:now+3600000}
    guestAttempts.set(ip,g)
    if (++g.count>GUEST_PER_HOUR) return fail(429,'这个网络今天创建的游客账号太多了，请稍后再试，或者直接注册')
    if (now-lastPurge>600000) { lastPurge=now; try { purgeExpiredGuests(store, now) } catch (e) { console.error('guest cleanup failed:', e?.message) } }
    // One-click demo: a throwaway account with a sample profile, so judges can try
    // every feature without registering. The session lasts one day; the password is
    // random and never returned, so nobody can log back into it.
    const guestEmail='guest-'+randomBytes(8).toString('hex')+'@guest.lifebridge.invalid'
    const salt=randomBytes(16).toString('hex')
    const hash=await derive(randomBytes(32).toString('hex'),salt,64)
    const stored={profile:GUEST_PROFILE,answers:['', '', '需要尽快经济独立', '收入与成长', '1–2 小时'],guest:true}
    const result=store.prepare('INSERT INTO users(email,email_key,salt,hash,profile) VALUES(?,?,?,?,?)').run(guestEmail,guestEmail,salt,hash,JSON.stringify(stored))
    const session=randomBytes(32).toString('hex')
    store.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
    store.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),result.lastInsertRowid,now+86400*1000)
    if(token)store.prepare('DELETE FROM sessions WHERE token=?').run(digest(token))
    sessionCookies(req,res,session,86400,cookie)
    return json(res,200,view({id:result.lastInsertRowid,email:guestEmail,role:'user',profile:JSON.stringify(stored)}))
  }
  const email=normalizeEmail(input.email), password=input.password
  if (!email || typeof password!=='string' || password.length<8 || password.length>128) return fail(400,'请输入有效邮箱和 8–128 位密码')
  if (route==='register' && (typeof input.confirmPassword!=='string' || input.confirmPassword!==password)) return fail(400,'两次输入的密码不一致')
  let account=store.prepare('SELECT * FROM users WHERE email=? OR lower(email)=?').get(email, email)
  const salt=route==='login' && account ? account.salt : randomBytes(16).toString('hex')
  const hash=await derive(password,salt,64)
  if(!checkPage(req,res,json))return
  if (route==='register') {
    const key=emailKey(email)
    if (store.prepare('SELECT 1 FROM users WHERE email_key=? OR email=?').get(key,email)) return fail(409,'该邮箱已注册，请直接登录；忘记密码可以用验证码重置')
    const result=store.prepare('INSERT INTO users(email,email_key,salt,hash) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING').run(email,key,salt,hash)
    if (!result.changes) return fail(409,'该邮箱已注册，请直接登录；忘记密码可以用验证码重置')
    account={id:result.lastInsertRowid,email,role:'user'}
  } else if (!account || !timingSafeEqual(hash,account.hash)) return fail(401,'邮箱或密码有误')
  const session=randomBytes(32).toString('hex')
  store.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
  store.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),account.id,now+week*1000)
  if(token)store.prepare('DELETE FROM sessions WHERE token=?').run(digest(token))
  sessionCookies(req,res,session,week,cookie)
  return json(res,200,view(account))
}
const CODE_MINUTES = 10, CODE_TRIES = 5
async function passwordRoutes(route, input, req, res, fail, json) {
  const now = Date.now()
  const ip = clientIp(req)
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key)
  const entry = attempts.get(ip) || { count: 0, until: now + 60000 }
  attempts.set(ip, entry)
  if (++entry.count > 20) return fail(429, '尝试次数过多，请稍后再试')
  const store = database()
  const email = normalizeEmail(input.email)
  if (!email) return fail(400, '请输入有效邮箱')
  if (route === 'forgot') {
    const { sendMail, mailConfigured } = require('./mailer')
    const devCodes = process.env.LIFEBRIDGE_DEV_CODES === '1'
    // Never pretend: without a mail service no email can leave, so say so instead of claiming it was sent.
    if (!mailConfigured() && !devCodes) return fail(503, '邮件服务还没有配置，暂时无法发送验证码。管理员需要在 .env 里设置 SMTP_HOST / SMTP_USER / SMTP_PASS（或 RESEND_API_KEY）。')
    // Same answer whether or not the address is registered, so this cannot be used to probe for accounts.
    const reply = () => json(res, 200, { ok: true, message: mailConfigured() ? '如果该邮箱已注册，验证码已发送，' + CODE_MINUTES + ' 分钟内有效。请检查收件箱和垃圾邮件。' : '开发模式：验证码已打印在服务器终端里。' })
    const account = GUEST_EMAIL.test(email) ? null : store.prepare('SELECT id,email FROM users WHERE email_key=? OR email=?').get(emailKey(email), email)
    if (!account) return reply()
    const last = resetCooldown.get(email) || 0
    if (now - last < 60000) return reply()
    resetCooldown.set(email, now)
    if (resetCooldown.size > 5000) for (const [k, t] of resetCooldown) if (now - t > 60000) resetCooldown.delete(k)
    const code = String(require('node:crypto').randomInt(0, 1000000)).padStart(6, '0')
    store.prepare('DELETE FROM password_codes WHERE expires<=?').run(now)
    store.prepare('INSERT INTO password_codes(uid,hash,expires,attempts) VALUES(?,?,?,0) ON CONFLICT(uid) DO UPDATE SET hash=excluded.hash,expires=excluded.expires,attempts=0').run(account.id, digest('code:' + account.id + ':' + code), now + CODE_MINUTES * 60000)
    if (!mailConfigured()) console.log('[lifebridge] 开发模式验证码 ' + account.email + ' : ' + code)
    else sendMail({
      to: account.email,
      subject: 'LifeBridge 验证码：' + code,
      text: '你好，\n\n你正在重置 LifeBridge 账号的密码，验证码是：\n\n    ' + code + '\n\n' + CODE_MINUTES + ' 分钟内有效，只能使用一次。如果不是你本人操作，请忽略这封邮件，你的密码不会改变。\n',
    }).catch(e => console.error('[lifebridge] 验证码邮件发送失败:', e?.message))
    return reply()
  }
  const code = String(input.code || '').trim()
  const password = input.password
  if (!/^\d{6}$/.test(code)) return fail(400, '请输入 6 位数字验证码')
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return fail(400, '请输入 8–128 位的新密码')
  if (input.confirmPassword !== password) return fail(400, '两次输入的密码不一致')
  const bad = '验证码不对或已过期，请重新获取'
  const account = store.prepare('SELECT id FROM users WHERE email_key=? OR email=?').get(emailKey(email), email)
  const row = account && store.prepare('SELECT hash,expires,attempts FROM password_codes WHERE uid=?').get(account.id)
  if (!row || row.expires <= now) return fail(400, bad)
  if (row.attempts >= CODE_TRIES) { store.prepare('DELETE FROM password_codes WHERE uid=?').run(account.id); return fail(400, '输错次数太多，请重新获取验证码') }
  const given = Buffer.from(digest('code:' + account.id + ':' + code), 'hex'), want = Buffer.from(row.hash, 'hex')
  if (!timingSafeEqual(given, want)) { store.prepare('UPDATE password_codes SET attempts=attempts+1 WHERE uid=?').run(account.id); return fail(400, bad) }
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64)
  store.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt, hash, account.id)
  store.prepare('DELETE FROM password_codes WHERE uid=?').run(account.id)
  store.prepare('DELETE FROM sessions WHERE uid=?').run(account.id)
  return json(res, 200, { ok: true, message: '密码已重置，请用新密码登录。' })
}

function accountAccess(req){const user=sessionUser(req);return user?{status:200,userId:String(user.id)}:{status:401,error:'请先登录后使用实时服务'}}
function adminAccess(req){
 const user=sessionUser(req)
 if(!user)return {status:401,error:'请先登录管理员账号'}
 if(user.role!=='admin')return {status:403,error:'需要管理员权限'}
 return {status:200,userId:String(user.id)}
}
function adminSummary(req){
 const access=adminAccess(req);if(access.status!==200)return access
 const store=database()
 const counts=store.prepare("SELECT COUNT(*) AS users, SUM(CASE WHEN role='admin' THEN 1 ELSE 0 END) AS admins, SUM(CASE WHEN profile IS NOT NULL THEN 1 ELSE 0 END) AS profiles FROM users").get()
 return {status:200,counts:{users:Number(counts.users),admins:Number(counts.admins||0),profiles:Number(counts.profiles||0)}}
}
// Explicit offline operator command only. Never grant a role from a web request.
function setAccountRole(email,role){
 if(!['user','admin'].includes(role))throw Error('Invalid role')
 const store=database();const normalized=String(email).trim().toLowerCase()
 const result=store.prepare('UPDATE users SET role=? WHERE email=?').run(role,normalized)
 if(!result.changes)throw Error('Account not found; register first')
 return role
}
module.exports={checkPage,purgeExpiredGuests,clientIp,accounts,advisorAccess,accountAccess,adminAccess,adminSummary,setAccountRole,closeAccountDatabase,database,sessionUser}
