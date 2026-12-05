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
  db.exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL, profile TEXT); CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS password_resets (token TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL)')
  if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))")
  return db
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
const RESET_MINUTES = 30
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
  const profile=JSON.parse(user.profile || '{}').profile
  if(!validProfile(profile))return {status:403,error:'请先完成个人档案后使用 AI 顾问'}
  return {status:200,profile,userId:String(user.id)}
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
  const user = sessionUser(req)
  const view = u => ({ ...JSON.parse(u.profile || '{}'), email:u.email, role:u.role==='admin'?'admin':'user', petStorageId:digest('pet:'+u.id+':'+u.email).slice(0,24) })
  if (route === 'session' && req.method === 'GET') return json(res, 200, user ? view(user) : {})
  if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415, '请使用 JSON 请求')
  let body = ''
  for await (const part of req) {
    body += part
    if (Buffer.byteLength(body) > 8192) return fail(413, '请求过大')
  }
  const input = JSON.parse(body)
  const cookie = '; Path=/; HttpOnly; SameSite=Lax' + (process.env.NODE_ENV === 'production' ? '; Secure' : '')
  if (route === 'logout') {
    if (token) store.prepare('DELETE FROM sessions WHERE token=?').run(digest(token))
    res.setHeader('Set-Cookie', 'lb_session=; Max-Age=0' + cookie)
    return json(res, 200, {})
  }
  if (route === 'profile') {
    if (!user) return fail(401, '请重新登录')
    const { profile:p, answers } = input
    if (!p || (!cities.includes(p.work) && p.work!==notEmployed) || !cities.includes(p.home)) {
      return fail(400,'请重新选择工作城市（香港、深圳或尚未就业）及居住城市（香港或深圳）')
    }
    if (!validProfile(p)
      || !Array.isArray(answers) || answers.length!==5 || !answers.every(x=>typeof x==='string' && x.length<=100)) return fail(400,'资料格式有误')
    store.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify({profile:p,answers}),user.id)
    return json(res,200,{})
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
    const result=store.prepare('INSERT INTO users(email,salt,hash,profile) VALUES(?,?,?,?)').run(guestEmail,salt,hash,JSON.stringify(stored))
    const session=randomBytes(32).toString('hex')
    store.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
    store.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),result.lastInsertRowid,now+86400*1000)
    res.setHeader('Set-Cookie','lb_session='+session+'; Max-Age=86400'+cookie)
    return json(res,200,view({id:result.lastInsertRowid,email:guestEmail,role:'user',profile:JSON.stringify(stored)}))
  }
  const email=String(input.email || '').trim().toLowerCase(), password=input.password
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || typeof password!=='string' || password.length<8 || password.length>128) return fail(400,'请输入有效邮箱和 8–128 位密码')
  if (route==='register' && (typeof input.confirmPassword!=='string' || input.confirmPassword!==password)) return fail(400,'两次输入的密码不一致')
  let account=store.prepare('SELECT * FROM users WHERE email=?').get(email)
  const salt=route==='login' && account ? account.salt : randomBytes(16).toString('hex')
  const hash=await derive(password,salt,64)
  if (route==='register') {
    const result=store.prepare('INSERT INTO users(email,salt,hash) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING').run(email,salt,hash)
    if (!result.changes) return fail(409,'该邮箱已注册，请登录')
    account={id:result.lastInsertRowid,email,role:'user'}
  } else if (!account || !timingSafeEqual(hash,account.hash)) return fail(401,'邮箱或密码有误')
  const session=randomBytes(32).toString('hex')
  store.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
  store.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),account.id,now+week*1000)
  res.setHeader('Set-Cookie','lb_session='+session+'; Max-Age='+week+cookie)
  return json(res,200,view(account))
}
function resetBase(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '')
  // Never trust the Host header in production: a forged one would put an attacker's site in the emailed link.
  if (process.env.NODE_ENV === 'production') return ''
  return 'http://' + String(req.headers.host || 'localhost:3001').replace(/[^\w.:-]/g, '')
}
async function passwordRoutes(route, input, req, res, fail, json) {
  const now = Date.now()
  const ip = clientIp(req)
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key)
  const entry = attempts.get(ip) || { count: 0, until: now + 60000 }
  attempts.set(ip, entry)
  if (++entry.count > 20) return fail(429, '尝试次数过多，请稍后再试')
  const store = database()
  if (route === 'forgot') {
    const email = String(input.email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail(400, '请输入有效邮箱')
    // Same answer whether or not the address is registered, so this cannot be used to probe for accounts.
    const reply = () => json(res, 200, { ok: true, message: '如果该邮箱已注册，重置链接已发送，' + RESET_MINUTES + ' 分钟内有效。请检查收件箱和垃圾邮件。' })
    const { sendMail, mailConfigured } = require('./mailer')
    // Never pretend: without a mail service no email can leave, so say so instead of claiming it was sent.
    if (!mailConfigured()) return fail(503, '邮件服务还没有配置，暂时无法发送重置邮件。管理员需要在 .env 里设置 SMTP_HOST / SMTP_USER / SMTP_PASS（或 RESEND_API_KEY）。')
    const account = GUEST_EMAIL.test(email) ? null : store.prepare('SELECT id,email FROM users WHERE email=?').get(email)
    if (!account) return reply()
    const last = resetCooldown.get(email) || 0
    if (now - last < 60000) return reply()
    resetCooldown.set(email, now)
    if (resetCooldown.size > 5000) for (const [k, t] of resetCooldown) if (now - t > 60000) resetCooldown.delete(k)
    const token = randomBytes(32).toString('hex')
    store.prepare('DELETE FROM password_resets WHERE uid=? OR expires<=?').run(account.id, now)
    store.prepare('INSERT INTO password_resets VALUES(?,?,?)').run(digest(token), account.id, now + RESET_MINUTES * 60000)
    const base = resetBase(req)
    const link = base + '/?reset=' + token
    if (!base) console.error('[lifebridge] PUBLIC_URL 未设置，生产环境无法生成重置链接')
    else sendMail({
      to: account.email,
      subject: 'LifeBridge 重置密码',
      text: '你好，\n\n有人请求重置 LifeBridge 账号的密码。点击下面的链接设置新密码（' + RESET_MINUTES + ' 分钟内有效，只能使用一次）：\n\n' + link + '\n\n如果不是你本人操作，请忽略这封邮件，你的密码不会改变。\n',
    }).catch(e => console.error('[lifebridge] 重置邮件发送失败:', e?.message))
    return reply()
  }
  const token = String(input.token || '')
  const password = input.password
  if (!/^[a-f0-9]{64}$/.test(token)) return fail(400, '重置链接无效，请重新申请')
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return fail(400, '请输入 8–128 位的新密码')
  if (input.confirmPassword !== password) return fail(400, '两次输入的密码不一致')
  const row = store.prepare('SELECT uid FROM password_resets WHERE token=? AND expires>?').get(digest(token), now)
  if (!row) return fail(400, '重置链接已失效，请重新申请')
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64)
  store.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt, hash, row.uid)
  store.prepare('DELETE FROM password_resets WHERE uid=?').run(row.uid)
  store.prepare('DELETE FROM sessions WHERE uid=?').run(row.uid)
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
module.exports={purgeExpiredGuests,clientIp,accounts,advisorAccess,accountAccess,adminAccess,adminSummary,setAccountRole,closeAccountDatabase,database,sessionUser}
