// npm run check:mail -- 收件邮箱@example.com
// Sends one real test email with the settings in .env and prints the exact error if it fails.
try { process.loadEnvFile() } catch {}
const { sendMail, mailConfigured, fromAddress } = require('../lib/mailer')
const to = process.argv[2]
const mask = v => v ? v.slice(0, 2) + '***' + v.slice(-2) : '(空)'
;(async () => {
  console.log('SMTP_HOST =', (process.env.SMTP_HOST || '').trim() || '(空)')
  console.log('SMTP_PORT =', (process.env.SMTP_PORT || '').trim() || '(空，默认 465)')
  console.log('SMTP_USER =', (process.env.SMTP_USER || '').trim() || '(空)')
  console.log('SMTP_PASS =', mask((process.env.SMTP_PASS || '').trim()), '(只显示首尾，长度 ' + (process.env.SMTP_PASS || '').trim().length + ')')
  console.log('RESEND_API_KEY =', (process.env.RESEND_API_KEY || '').trim() ? '已填' : '(空)')
  console.log('发件人 =', fromAddress() || '(空)')
  if (!mailConfigured()) { console.error('\n❌ 邮件没配置完整：需要 SMTP_HOST、SMTP_USER、SMTP_PASS 三项都有值（或 RESEND_API_KEY）。检查 .env 里这几行是不是被 # 注释了、等号后面有没有填。'); process.exit(1) }
  if (!to) { console.error('\n请带上收件邮箱：npm run check:mail -- 你的邮箱@qq.com'); process.exit(1) }
  try {
    await sendMail({ to, subject: 'LifeBridge 邮件测试', text: '收到这封邮件说明 LifeBridge 的邮件配置成功了。验证码：123456（这只是测试）' })
    console.log('\n✅ 发送成功，请去', to, '的收件箱（和垃圾箱）查收。')
  } catch (e) { console.error('\n❌ 发送失败：' + e.message); process.exit(1) }
})()
