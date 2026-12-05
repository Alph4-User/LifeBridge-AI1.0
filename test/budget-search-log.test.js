const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {once}=require('node:events')

test('budget searches persist one privacy-safe summary with the preview counts',async t=>{
 const {describeBudgetSearch}=await import('../src/lib/budget-search-summary.js')
 assert.equal(describeBudgetSearch({status:'empty',retrievedCount:0}),'可用结果为 0，未记录过滤详情')
 assert.equal(describeBudgetSearch({status:'empty',returnedCount:0}),'知乎未返回结果')
 assert.equal(describeBudgetSearch({status:'read_only',retrievedCount:1,reasons:[]}),
  '找到 1 条案例，全部仅供阅读，未提取到符合条件的月度金额')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lb-budget-log-'))
 process.env.LIFEBRIDGE_DATA_DIR=dir
 process.env.ZHIHU_API_KEY=''
 process.env.LIFEBRIDGE_USER_RPM='20'
 process.env.LIFEBRIDGE_GLOBAL_RPM='50'
 const server=require('../server')
 const {database,setAccountRole,closeAccountDatabase}=require('../lib/accounts')
 const log=require('../lib/budget-search-log')
 const realFetch=global.fetch
 let upstreamCalls=0
 let reply
 global.fetch=async (url,options)=>{
  assert.equal(new URL(url).hostname,'developer.zhihu.com')
  upstreamCalls++
  return reply(url,options)
 }
 t.after(async()=>{
  global.fetch=realFetch
  await new Promise(resolve=>server.close(resolve))
  closeAccountDatabase()
  fs.rmSync(dir,{recursive:true,force:true})
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 const request=(route,cookie,body)=>realFetch(base+route,{
  headers:{...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},
  ...(body?{method:'POST',body:JSON.stringify(body)}:{})
 })
 async function register(email){
  const password='mock-password-2026'
  const res=await request('/api/account/register',null,{email,password,confirmPassword:password})
  assert.equal(res.status,200)
  return res.headers.get('set-cookie').split(';')[0]
 }
 const adminEmail='admin@example.test'
 const admin=await register(adminEmail)
 const user=await register('reader@example.test')
 setAccountRole(adminEmail,'admin')
 const route='/api/admin/budget-search-logs'
 assert.equal((await request(route)).status,401)
 assert.equal((await request(route,user)).status,403)
 async function read(){
  const res=await request(route,admin)
  assert.equal(res.status,200)
  return (await res.json()).records
 }
 const input={path:'sz',career:'测试保密职业',salary:29173,email:adminEmail}
 let total=0
 async function search(status,outcome,counts=[null,null,null]){
  const response=await request('/api/zhihu/budget',user,input)
  assert.equal(response.status,status)
  const body=await response.json()
  const records=await read()
  assert.equal(records.length,++total)
  const [record]=records
  assert.equal(record.status,outcome)
  assert.equal(record.path,'sz')
  assert.equal(new Date(record.time).toISOString(),record.time)
  assert(record.ms>=0)
  assert.deepEqual([record.retrievedCount,record.referenceCount,record.fillableCount],counts)
  if(status===200)assert.deepEqual(counts,[body.retrievedCount,body.references.length,body.cases.length])
  return record
 }

 await search(503,'not_configured')
 assert.equal(upstreamCalls,0)
 process.env.ZHIHU_API_KEY='mock-secret'
 reply=()=>Response.json({privateError:'mock-raw-error'},{status:429})
 await search(429,'rate_limited')
 reply=()=>Response.json({privateError:'mock-raw-error'},{status:500})
 await search(502,'upstream_failed')
 reply=()=>{throw new DOMException('mock-timeout','TimeoutError')}
 await search(502,'upstream_failed')
 const results=(...Items)=>()=>Response.json({Code:0,Data:{Items}})
 reply=()=>Response.json({Code:0,Data:{Items:[],EmptyReason:'指定时间范围内未找到匹配内容。测试保密职业 mock-secret'}})
 const empty=await search(200,'empty',[0,0,0])
 assert.equal(empty.returnedCount,0)
 assert.equal(empty.emptyReason,'指定时间范围内没有匹配内容')
 reply=results({Title:'失败链接',Url:'not-a-url'},{Title:'不安全链接',Url:'ftp://example.test'},{Title:'缺少链接'})
 const filtered=await search(200,'filtered',[0,0,0])
 assert.equal(filtered.returnedCount,3)
 assert.deepEqual(filtered.filterCounts,{missingLink:1,invalidLink:2,duplicate:0,invalidItem:0,overLimit:0})
 const post={Title:'深圳案例',Url:'https://www.zhihu.com/question/1/answer/2'}
 const reference={...post,ContentText:'月租人民币 3000/年。帖子私密正文。'}
 reply=results(reference,reference)
 const readOnly=await search(200,'read_only',[1,1,0])
 assert.deepEqual(readOnly.reasons,['金额周期与月度字段不一致'])
 reply=results({...reference,ContentText:'深圳租房感受。'})
 assert.deepEqual((await search(200,'read_only',[1,1,0])).reasons,['未提取到符合条件的月度金额'])
 const fillable={...post,Url:post.Url+'0',ContentText:'月薪到手人民币 12000。月租人民币 4000。其他月支出人民币 1500。'}
 reply=results(reference,fillable,fillable)
 const preview=await search(200,'preview_ready',[2,1,1])
 assert.deepEqual(preview.fields,['salary','rent','other'])
 assert.equal(preview.returnedCount,3)
 assert.equal(preview.filterCounts.duplicate,1)
 assert.deepEqual(preview.reasons,['金额周期与月度字段不一致'])
 // The server reads its configured limit at startup. Exhaust that existing allowance.
 const remaining=20-upstreamCalls
 for(let i=0;i<remaining;i++)await search(200,'preview_ready',[2,1,1])
 await search(429,'rate_limited')
 assert.equal(upstreamCalls,20)
 const saved=await read()
 const serialized=JSON.stringify(saved)
 for(const privateText of [adminEmail,'测试保密职业','29173','mock-secret','mock-raw-error','帖子私密正文','12000',post.Url]){
  assert(!serialized.includes(privateText))
 }
 closeAccountDatabase()
 assert.deepEqual(await read(),saved)
 for(let i=0;i<101;i++)log.append({...empty,ms:i})
 const retained=await read()
 assert.equal(retained.length,100)
 assert.deepEqual(retained.map(record=>record.ms),Array.from({length:100},(_,i)=>100-i))
 assert.equal(database().prepare('SELECT COUNT(*) AS count FROM budget_search_logs').get().count,100)
 database().exec(`CREATE TRIGGER reject_budget_log BEFORE INSERT ON budget_search_logs
  BEGIN SELECT RAISE(ABORT, 'mock database failure'); END;`)
 const response=await request('/api/zhihu/budget',admin,input)
 assert.equal(response.status,200)
 assert.equal((await response.json()).cases.length,1)
 assert.deepEqual(await read(),retained)
 for(const example of [empty,readOnly,preview])t.diagnostic(JSON.stringify(example))
})
