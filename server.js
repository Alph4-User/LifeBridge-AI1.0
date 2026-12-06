if(typeof process.loadEnvFile==='function'){try{process.loadEnvFile()}catch(e){if(e.code!=='ENOENT')throw e}}
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');const {compare}=require('./lib/decision'),{extract}=require('./lib/evidence');const {summarizeNonFinancial}=require('./lib/decision'),{iangDeadline}=require('./lib/rules'),{checkpoint,analyze,snapshotDate}=require('./lib/checkpoint'),{search,configured,SearchError}=require('./lib/zhihu');const root=path.join(__dirname,'dist');const COMMIT=(()=>{try{return require('node:child_process').execFileSync('git',['rev-parse','--short','HEAD'],{cwd:__dirname,stdio:['ignore','pipe','ignore'],timeout:2000}).toString().trim()}catch{return 'no-git'}})();const BUILD='v9-'+COMMIT+'-'+(()=>{try{return fs.statSync(path.join(__dirname,'dist','index.html')).mtime.toISOString().slice(0,16)}catch{return 'no-dist'}})();const port=Number(process.env.PORT||3000);
const {budgetEmptyReason,budgetPath,budgetQuery,budgetResults}=require('./lib/zhihu-budget');
const liveTopics={identity:'香港 非本地毕业生 IANG 应届 非应届 工作 offer',tax:'香港 深圳 跨境工作 个人所得税 税收居民',commute:'香港工作 深圳居住 跨境通勤 经验'};
const officialFilters={identity:'(host=="immd.gov.hk" OR host=="www.immd.gov.hk")',tax:'(host=="ird.gov.hk" OR host=="www.ird.gov.hk" OR host=="chinatax.gov.cn" OR host=="www.chinatax.gov.cn" OR host=="shenzhen.chinatax.gov.cn")',commute:'(host=="td.gov.hk" OR host=="www.td.gov.hk" OR host=="mtr.com.hk" OR host=="www.mtr.com.hk")'};
// Per-account fairness plus a project-wide configurable budget; one request may fan out.
let calls=[];const byUser=new Map();
const globalLimit=Math.max(1,Number(process.env.LIFEBRIDGE_GLOBAL_RPM)||30);
const userLimit=Math.max(1,Number(process.env.LIFEBRIDGE_USER_RPM)||6);
// cost = number of upstream Zhihu calls this request will make; the per-user limit counts requests,
// the global budget counts upstream calls so fan-out cannot silently exhaust the shared quota.
function limit(userId,cost=1){const now=Date.now();calls=calls.filter(t=>now-t<60000);
 for(const [id,ts] of byUser){const active=ts.filter(t=>now-t<60000);if(active.length)byUser.set(id,active);else byUser.delete(id)}
 const own=byUser.get(userId)||[];
 if(own.length>=userLimit)throw new SearchError('你的实时请求频率过高，请一分钟后再试',429);
 if(calls.length+cost>globalLimit)throw new SearchError('团队实时服务暂时繁忙，请稍后再试',429);
 own.push(now);byUser.set(userId,own);for(let i=0;i<cost;i++)calls.push(now)
}
function requireAccount(req){const a=require('./lib/accounts').accountAccess(req);if(a.status!==200)throw new SearchError(a.error,a.status);return a}
async function readJson(req,max=8192){let size=0;const parts=[];for await(const chunk of req.iterator({destroyOnReturn:false})){size+=chunk.length;if(size>max){req.resume();throw new SearchError('请求过大',413)}parts.push(chunk)}try{const value=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value}catch{throw new SearchError('请求格式有误',400)}}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
const {checkPage}=require('./lib/accounts');
const publicReads=new Set(['/api/account/context','/api/version','/api/health','/api/sim-params']);
const server=http.createServer(async(req,res)=>{const controller=new AbortController(),signal=controller.signal;res.once('close',()=>{if(!res.writableEnded)controller.abort()});try{const url=new URL(req.url,'http://localhost');
if(url.pathname.startsWith('/api/')&&!(req.method==='GET'&&publicReads.has(url.pathname))&&!checkPage(req,res,json))return;
if(req.method==='GET'&&url.pathname==='/admin/'){res.writeHead(308,{Location:'/admin'+url.search});return res.end()}if(url.pathname.startsWith('/api/discover/'))return await require('./lib/discover').discover(req,res,url,json);if(url.pathname.startsWith('/api/account/'))return await require('./lib/accounts').accounts(req,res,url.pathname.slice('/api/account/'.length),json);if(req.method==='GET'&&url.pathname==='/api/version')return json(res,200,{build:BUILD,commit:COMMIT,features:['discover-forum','relax','year-theatre','code-reset','account-workspace']});if(req.method==='GET'&&url.pathname==='/api/health')return json(res,200,{ok:true,mode:configured()?'live-configured':'offline-snapshot',zhihuConfigured:configured(),connectivity:'not-tested',snapshotDate});if(req.method==='POST'&&url.pathname==='/api/advisor/chat'){
 const access=require('./lib/accounts').advisorAccess(req);if(access.status!==200)return json(res,access.status,{error:access.error});
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>180000)return json(res,413,{error:'请求过大'})}
 const input=JSON.parse(body);if(!input||typeof input!=='object'||Array.isArray(input))return json(res,400,{error:'请求格式有误'});const request={stream:input.stream,messages:input.messages,navigator:input.navigator,profile:{career:access.profile.career,work:access.profile.work,home:access.profile.home}};const charge=cost=>limit(access.userId,cost);const {advisor}=require('./lib/advisor');
 if(input.stream!==true)return json(res,200,await advisor(request,{signal,charge}));
 const emit=event=>{if(res.destroyed)throw new Error('client disconnected');if(!res.headersSent)res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});res.write('data: '+JSON.stringify(event)+'\n\n')};
 try{await advisor(request,{onEvent:emit,signal,charge});emit({type:'done'});res.end()}catch(e){if(res.destroyed)return;if(!res.headersSent)throw e;emit({type:'error',message:e instanceof SearchError?e.message:'知乎直答连接中断'});res.end()}return;
}
if(url.pathname.startsWith('/api/pet/')){
 const {database,sessionUser,advisorAccess}=require('./lib/accounts');
 const access=requireAccount(req),uid=access.userId,w=require('./lib/pet-wallet').wallet(database());
 if(req.method==='GET'&&url.pathname==='/api/pet/wallet'){
  // Existing valid profiles also qualify once, without trusting client events.
  if(advisorAccess(req).status===200)w.atomic(()=>w.grant(uid,'profile','first'));
  return json(res,200,w.state(uid));
 }
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,405,{error:'请求方式无效'});
 const input=await readJson(req);
 if(url.pathname==='/api/pet/buy')return json(res,200,w.buy(uid,input.item));
 if(url.pathname==='/api/pet/equip')return json(res,200,w.equip(uid,input.item));
 return json(res,404,{error:'未知操作'});
}
if(req.method==='GET'&&url.pathname==='/api/workspace/analysis'){
 const access=require('./lib/accounts').advisorAccess(req);
 if(access.status!==200)return json(res,access.status,{error:access.error});
 const {store,budgetAnalysis}=require('./lib/account-workspace');
 return json(res,200,{savedBudget:budgetAnalysis(store().get(access.userId),access.profile,access.answers)});
}
if(url.pathname==='/api/workspace'){
 const uid=requireAccount(req).userId,workspace=require('./lib/account-workspace').store();
 if(req.method==='GET')return json(res,200,workspace.get(uid));
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,405,{error:'请求方式无效'});
 const input=await readJson(req,32000);
 if(!checkPage(req,res,json))return;
 return json(res,200,workspace.save(uid,input));
}
if(url.pathname==='/api/ledger'||url.pathname==='/api/my-data/erase'){
 const uid=requireAccount(req).userId,ledgers=require('./lib/ledger-store').store();
 if(req.method==='GET'&&url.pathname==='/api/ledger')return json(res,200,ledgers.get(uid));
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,405,{error:'请求方式无效'});
 const input=await readJson(req,24000);
 if(!checkPage(req,res,json))return;
 if(url.pathname==='/api/my-data/erase')return json(res,200,require('./lib/account-workspace').store().erase(uid,input));
 try{return json(res,200,await ledgers.save(uid,input.items))}catch(e){if(e.status===400||e.status===409)throw new SearchError(e.message,e.status);throw e}
}
if(url.pathname==='/api/career/timeline'||url.pathname==='/api/career/progress'||url.pathname==='/api/career/draft'){
 const access=require('./lib/accounts').advisorAccess(req);
 if(access.status!==200)return json(res,access.status,{error:access.error});
 const {store}=require('./lib/career-store'),career=store();
 if(req.method==='GET'&&url.pathname==='/api/career/timeline')return json(res,200,career.get(access.userId));
 if(req.method!=='POST')return json(res,405,{error:'请求方法不支持'});
 const input=await readJson(req);
 if(!checkPage(req,res,json))return;
 if(url.pathname==='/api/career/progress')return json(res,200,career.complete(access.userId,input));
 const timeline=require('./lib/career-timeline');
 const version=input.version??null;
 if(version!==career.get(access.userId).version)
  throw new SearchError('其他设备已更新职业规划，请重新读取',409);
 if(url.pathname==='/api/career/draft'){
  const settings=timeline.normalize({...input,mode:'offline'},access.profile);
  return json(res,200,career.saveDraft(access.userId,settings,version));
 }
 timeline.normalize(input,access.profile);
 if(input.mode==='live')limit(access.userId,2);
 const plan=await timeline.generate(input,access.profile,{signal});
 if(signal.aborted||res.destroyed||!checkPage(req,res,json))return;
 return json(res,200,career.save(access.userId,plan,version));
}
if(req.method==='POST'&&url.pathname==='/api/decision/intelligence'){
 const access=require('./lib/accounts').advisorAccess(req);if(access.status!==200)return json(res,access.status,{error:access.error});
 const input=await readJson(req);if(input.mode==='live')limit(access.userId,3);
 const {intelligence}=require('./lib/decision-intelligence');
 const workspace=require('./lib/account-workspace');
 const savedBudget=workspace.budgetAnalysis(workspace.store().get(access.userId),access.profile,access.answers);
  if(input.topic==='identity'&&input.graduationDate===undefined){
  const career=require('./lib/career-store').store().get(access.userId);
  input.graduationDate=access.profile.graduationDate||(career.draft||career.plan?.settings)?.graduation;
 }
 return json(res,200,{...await intelligence(input,access.profile,{signal}),savedBudget});
}
if(req.method==='GET'&&url.pathname==='/api/admin/summary'){
 const result=require('./lib/accounts').adminSummary(req);
 if(result.status!==200)return json(res,result.status,{error:result.error});
 return json(res,200,{counts:result.counts,zhihuConfigured:configured(),snapshotDate,limits:{userRpm:userLimit,globalRpm:globalLimit}});
}
if(req.method==='POST'&&url.pathname==='/api/health/zhihu'){
 const access=require('./lib/accounts').adminAccess(req);
 if(access.status!==200)return json(res,access.status,{error:access.error});
 limit(access.userId,3);
 if(!configured())throw new SearchError('尚未配置知乎 Access Secret',503);
 const key=process.env.ZHIHU_API_KEY.trim();
 const checks=[['zhihu',()=>search('zhihu','IANG',{count:1,signal})],['global',()=>search('global','IANG',{count:1,signal})],['zhida',async()=>{
 const response=await fetch('https://developer.zhihu.com/v1/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','X-Request-Timestamp':String(Math.floor(Date.now()/1000))},body:JSON.stringify({model:'zhida-fast-1p5',messages:[{role:'user',content:'只回答 OK'}],stream:false}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
 if(!response.ok)throw new SearchError('知乎直答 HTTP '+response.status,response.status);
 const data=await response.json().catch(()=>{throw new SearchError('知乎直答返回格式异常')});
 const reply=data?.choices?.[0]?.message?.content;
 if(typeof reply!=='string'||!reply.trim())throw new SearchError('知乎直答未返回有效回复');
 return {};
 }]];
 const providers=Object.fromEntries(await Promise.all(checks.map(async ([name,run])=>{const start=Date.now();try{const data=await run();return [name,{status:'ok',count:data.returnedCount,ms:Date.now()-start}]}catch(e){return [name,{status:'failed',error:e instanceof SearchError?e.message:'连接失败或超时',ms:Date.now()-start}]}})));
 return json(res,200,{ok:Object.values(providers).every(p=>p.status==='ok'),checkedAt:new Date().toISOString(),providers});
}
if(req.method==='GET'&&url.pathname==='/api/sim-params')return json(res,200,await require('./lib/sim-verify').publicParams());
if(req.method==='POST'&&url.pathname==='/api/sim-params/verify'){
 const user=requireAccount(req);
 if(!configured())throw new SearchError('尚未配置知乎 Access Secret，无法联网核对',503);
 const body=await readJson(req).catch(e=>{if(e instanceof SearchError)throw e;return {}})||{};
 const ids=Array.isArray(body.ids)?body.ids.filter(x=>typeof x==='string').slice(0,8):undefined;
 const sv=require('./lib/sim-verify');
 limit(user.userId,Math.min(ids?.length||sv.MAX_CHECKS,sv.MAX_CHECKS));
 return json(res,200,await sv.verify({ids,searcher:(kind,q,o)=>search(kind,q,o),signal}));
}
if(req.method==='POST'&&url.pathname==='/api/knowledge/explore'){
 return await require('./lib/knowledge').handleExplore(req,res,json,()=>limit(requireAccount(req).userId,3),signal);
}
if(req.method==='GET'&&url.pathname==='/api/admin/budget-search-logs'){
 const access=require('./lib/accounts').adminAccess(req);
 if(access.status!==200)return json(res,access.status,{error:access.error});
 return json(res,200,{records:require('./lib/budget-search-log').recent()});
}
if(req.method==='POST'&&url.pathname==='/api/zhihu/budget'){
 const started=Date.now();
 const record={time:new Date(started).toISOString(),path:null,status:'invalid_request',
  retrievedCount:null,referenceCount:null,fillableCount:null,fields:[],reasons:[]};
 let preview;
 try{
  const input=await readJson(req);
  record.path=budgetPath(input.path);
  const query=budgetQuery(input);
  record.status='not_configured';
  if(!configured())throw new SearchError('尚未配置知乎 Access Secret',503);
  record.status='unauthorized';
  const {userId}=requireAccount(req);
  record.status='rate_limited';
  limit(userId);
  record.status='upstream_failed';
  const result=await search('zhihu',query,{count:8,signal});
  record.returnedCount=result.returnedCount;
  record.filterCounts=result.filterCounts;
  record.retrievedCount=result.items.length;
  record.status='preview_failed';
  const reasons=new Set();
  const budget=budgetResults(result.items,input.path,reasons);
  record.referenceCount=budget.references.length;
  record.fillableCount=budget.cases.length;
  if(budget.references.length)record.reasons=reasons.size?[...reasons]:['未提取到符合条件的月度金额'];
  if(budget.cases.length){
   record.status='preview_ready';
   record.fields=[...new Set(budget.cases.flatMap(candidate=>Object.keys(candidate.fields)))];
  }else if(budget.retrievedCount){
   record.status='read_only';
  }else if(record.returnedCount){
   record.status='filtered';
  }else{
   record.status='empty';
   record.emptyReason=budgetEmptyReason(result.emptyReason);
  }
  const {status,returnedCount,filterCounts,referenceCount,fillableCount,fields,reasons:referenceReasons,emptyReason}=record;
  preview={query,...budget,status,returnedCount,filterCounts,referenceCount,fillableCount,fields,reasons:referenceReasons,emptyReason};
 }catch(error){
  if(record.status==='upstream_failed'&&error instanceof SearchError&&error.status===429)record.status='rate_limited';
  throw error;
 }finally{
  record.ms=Date.now()-started;
  try{require('./lib/budget-search-log').append(record)}
  catch{console.warn('预算检索服务记录写入失败')}
 }
 return json(res,200,preview);
}
if(req.method==='POST'&&url.pathname==='/api/zhihu/checkpoint'){
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>8192)return json(res,413,{error:'请求过大'})}
 const input=JSON.parse(body)||{};const name=input.name||'identity';if(!Object.hasOwn(liveTopics,name))return json(res,400,{error:'未知主题'});
 if(!configured())throw new SearchError('尚未配置知乎 Access Secret',503);limit(requireAccount(req).userId,2);
 const query=input.query===undefined?liveTopics[name]:input.query;
 const [community,global]=await Promise.allSettled([search('zhihu',query,{count:10,signal}),search('global',query,{count:10,filter:officialFilters[name],searchDB:'all',signal})]);
 if(community.status==='rejected'&&global.status==='rejected')throw community.reason;
 const raw=[community,global].flatMap(r=>r.status==='fulfilled'?r.value.items:[]);
 const data=analyze(name,{graduationDate:input.graduationDate,today:new Date().toISOString().slice(0,10)},raw);
 return json(res,200,{...data,searchMeta:{zhihu:community.status==='fulfilled'?{searchHashId:community.value.searchHashId,emptyReason:community.value.emptyReason,count:community.value.items.length}:null,global:global.status==='fulfilled'?{count:global.value.items.length,filter:officialFilters[name]}:null},partial:community.status==='rejected'||global.status==='rejected',searchStatus:{zhihu:community.status==='fulfilled'?'success':'failed',global:global.status==='fulfilled'?'success':'failed'}});
}
if(req.method==='GET'&&url.pathname==='/api/checkpoint')return json(res,200,checkpoint(url.searchParams.get('name')||'identity',{graduationDate:url.searchParams.get('graduationDate'),today:new Date().toISOString().slice(0,10)}));if(req.method==='GET'&&url.pathname==='/api/deadline')return json(res,200,iangDeadline({graduationDate:url.searchParams.get('graduationDate'),today:new Date().toISOString().slice(0,10)}));if(req.method==='POST'&&['/api/compare','/api/evidence','/api/non-financial'].includes(url.pathname)){if(url.pathname==='/api/evidence'){const access=require('./lib/accounts').adminAccess(req);if(access.status!==200)return json(res,access.status,{error:access.error})}else{const access=require('./lib/accounts').accountAccess(req);if(access.status!==200)return json(res,access.status,{error:access.error})}let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>2e6){return json(res,413,{error:'文件过大'})}}const input=JSON.parse(body);if(!input||typeof input!=='object')return json(res,400,{error:'请求格式有误'});if(url.pathname==='/api/compare'&&Object.hasOwn(input,'budget')){
 const access=require('./lib/accounts').advisorAccess(req);
 if(access.status!==200)return json(res,access.status,{error:access.error});
 return json(res,200,{rows:require('./lib/account-workspace').preview(input,access.profile)});
}if(url.pathname==='/api/non-financial')return json(res,200,{summary:summarizeNonFinancial(input.ratings)});return json(res,200,url.pathname.endsWith('compare')?{rows:compare(input)}:{items:extract(input)})}if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/admin'||url.pathname==='/index.html'||url.pathname==='/knowledge.html'||url.pathname==='/lifebridge-postcard-demo.html'||/^\/assets\/[a-zA-Z0-9_.-]+$/.test(url.pathname))){const file=['/','/admin'].includes(url.pathname)?'index.html':url.pathname.slice(1);const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};const full=path.join(root,file);if(!fs.existsSync(full))return json(res,404,{error:'Build missing or asset not found; run npm run build'});res.writeHead(200,{'Content-Type':(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(full))}json(res,404,{error:'Not found'})}catch(e){if(res.destroyed||res.writableEnded)return;if(res.headersSent){res.end();return}if(e instanceof SearchError)return json(res,e.status,{error:e.message});
 // Validation code throws plain Error(...) and JSON.parse throws SyntaxError: those are input problems.
 // Anything else (TypeError, database errors with a code, ...) is our bug: log it and say so honestly.
 const inputFault=e instanceof SyntaxError||(e?.constructor===Error&&!e.code);
 if(!inputFault)console.error('[lifebridge]',req.method,req.url,e);
 json(res,inputFault?400:500,{error:inputFault?'请求处理失败，请检查输入':'服务器内部错误，请稍后再试'})}});if(require.main===module){server.on('error',e=>{if(e.code==='EADDRINUSE'){console.error('\n端口 '+port+' 已被另一个旧的 LifeBridge 进程占用，浏览器看到的会是旧版本！\n请在占用它的终端按 Ctrl+C 关掉，或换端口运行：PORT=3100 npm start\n');process.exit(1)}throw e});server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('LifeBridge '+BUILD+'  http://localhost:'+port+'  （浏览器打开 /api/version 可核对版本）'))}module.exports=server;
