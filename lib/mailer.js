// Minimal mail sender with no dependencies.
// 1) SMTP over implicit TLS (port 465): SMTP_HOST, SMTP_PORT (default 465), SMTP_USER, SMTP_PASS, MAIL_FROM (default SMTP_USER)
//    works with QQ mail, 163 mail, Gmail app passwords, most company mailboxes.
// 2) Resend HTTP API: RESEND_API_KEY, MAIL_FROM.
// With neither configured, mailConfigured() is false and callers fall back to logging the message.
const tls = require('node:tls')
const env = name => String(process.env[name] || '').trim()

const SAFE_ADDRESS = /^[^\s@<>"\r\n]+@[^\s@<>"\r\n]+\.[^\s@<>"\r\n]+$/

function mailConfigured() {
  return Boolean((env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASS')) || env('RESEND_API_KEY'))
}
function fromAddress() {
  return env('MAIL_FROM') || env('SMTP_USER') || ''
}
function bareAddress(value) {
  return String(value).match(/<([^<>]+)>\s*$/)?.[1] || String(value).trim()
}
const b64 = value => Buffer.from(value, 'utf8').toString('base64')
function encodeHeader(value) { return /^[\x20-\x7e]*$/.test(value) ? value : '=?UTF-8?B?' + b64(value) + '?=' }

function buildMessage({ from, to, subject, text }) {
  const body = b64(text).replace(/(.{76})/g, '$1\r\n')
  return [
    'From: ' + from,
    'To: ' + to,
    'Subject: ' + encodeHeader(subject),
    'Date: ' + new Date().toUTCString(),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
  ].join('\r\n')
}

function smtpSend({ host, port, user, pass, from }, { to, subject, text }) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host })
    let buffer = '', waiting = null, settled = false
    const finish = (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      socket.destroy()
      err ? reject(err) : resolve()
    }
    const timer = setTimeout(() => finish(new Error('SMTP 超时：连不上 ' + host + ':' + port + '，检查网络、端口或是否被防火墙拦截')), 15000)
    socket.setEncoding('utf8')
    socket.on('error', finish)
    socket.on('close', () => finish(new Error('SMTP 连接被关闭（端口或加密方式不对？465 端口用直连加密）')))
    socket.on('data', chunk => {
      buffer += chunk
      const lines = buffer.split('\r\n')
      const complete = lines.slice(0, -1)
      const last = complete.at(-1)
      // A reply ends at a line shaped "250 text" (space after the code); "250-text" continues it.
      if (last && /^\d{3} /.test(last) && waiting) {
        buffer = lines.at(-1)
        const done = waiting
        waiting = null
        done(complete.join('\n'))
      }
    })
    const reply = () => new Promise(r => { waiting = r })
    const expect = async (codes) => {
      const text = await reply()
      if (!codes.includes(text.slice(0, 3))) throw new Error('SMTP 拒绝：' + text.split('\n').at(-1).slice(0, 120))
    }
    const send = line => socket.write(line + '\r\n')
    ;(async () => {
      await expect(['220'])
      send('EHLO lifebridge'); await expect(['250'])
      send('AUTH LOGIN'); await expect(['334'])
      send(b64(user)); await expect(['334'])
      send(b64(pass)); await expect(['235']).catch(e => { throw new Error(e.message + '（登录失败：SMTP_PASS 要填“授权码”，不是邮箱密码；SMTP_USER 要是完整邮箱地址）') })
      send('MAIL FROM:<' + bareAddress(from) + '>'); await expect(['250'])
      send('RCPT TO:<' + bareAddress(to) + '>'); await expect(['250', '251'])
      send('DATA'); await expect(['354'])
      send(buildMessage({ from, to, subject, text }).replace(/^\./gm, '..') + '\r\n.'); await expect(['250'])
      send('QUIT')
      finish()
    })().catch(finish)
  })
}

async function resendSend({ from }, { to, subject, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error('邮件服务返回 ' + res.status)
}

async function sendMail({ to, subject, text }) {
  if (!SAFE_ADDRESS.test(to) || /[\r\n]/.test(subject)) throw new Error('邮件地址或标题无效')
  const from = fromAddress()
  if (!from) throw new Error('未配置发件人 MAIL_FROM')
  if (env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASS')) {
    return smtpSend({
      host: env('SMTP_HOST'),
      port: Number(env('SMTP_PORT')) || 465,
      user: env('SMTP_USER'),
      pass: env('SMTP_PASS').replace(/\s+/g, ''),
      from,
    }, { to, subject, text })
  }
  if (env('RESEND_API_KEY')) return resendSend({ from }, { to, subject, text })
  throw new Error('未配置邮件服务')
}

module.exports = { sendMail, mailConfigured, buildMessage, fromAddress }
