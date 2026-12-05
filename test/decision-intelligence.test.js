'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {detect}=require('../lib/conflicts');
const {synthesize}=require('../lib/knowledge-synthesis');
const {advisor}=require('../lib/advisor');
const {intelligence}=require('../lib/decision-intelligence');
const {once}=require('node:events');
const server=require('../server');
test('IANG application stages are conditional rather than contradictory',()=>{
 const items=[{ContentText:'应届毕业生不需要提前取得工作 offer。'},{ContentText:'非应届毕业生必须先拿到工作 offer。'}];
 const r=detect(items);
 assert.equal(r.conflicts.length,0);
 assert.equal(r.conditional.length,1);
 const same=detect([items[0],{ContentText:'应届毕业生必须先拿到工作 offer。'}]);
 assert.equal(same.conflicts.length,1);
});
test('A previous independent claim cannot supply missing eligibility context',()=>{
 const r=detect([{ContentText:'应届毕业生在香港。申请时无需提前取得工作 offer。'},{ContentText:'应届毕业生必须先拿到工作 offer。'}]);
 assert.equal(r.conflicts.length,0);
});
test('reject IANG quota citation taken from ASSG',async()=>{
 const plan={topic:'iang',terms:['iang','聘用'],question:'IANG是否有配额'};
 const evidence=[{id:'a',title:'年度报告',grade:'A',url:'https://www.immd.gov.hk/a',snippet:'ASSG 第二代計劃不設配額，無須事先獲得聘用。IANG 非本地畢業生可申請。'}];
 const fetcher=async()=>Response.json({choices:[{message:{content:JSON.stringify({claims:[{text:'IANG不设配额',passages:[1]}]})}}]});
 await assert.rejects(synthesize(plan,evidence,{key:'test',fetcher}));
});
test('commercial evidence does not enter synthesis',async()=>{
 await assert.rejects(synthesize({question:'通勤',terms:['通勤']},[{id:'d',grade:'D',url:'https://example.org',snippet:'通勤时间'}],{key:'test',fetcher:()=>assert.fail('should not call model')}));
});
test('total retrieval failure and empty results do not generate advice',async()=>{
 for(const searcher of [async()=>{throw Error('offline')},async()=>({items:[]})]){
  await assert.rejects(advisor({messages:[{role:'user',content:'IANG'}]},{key:'test',searcher,fetcher:()=>assert.fail('should not call model')}));
 }
});
test('offline intelligence reflects profile and never calls external search',async()=>{
 const profile={career:'金融',work:'香港',home:'深圳'};
 const r=await intelligence({topic:'commute',mode:'offline'},profile,{explorer:()=>assert.fail('offline must not search')});
 assert.equal(r.paths.find(x=>x.id==='cross').current,true);
 assert.equal(r.simulationSuggestion.field,'minutes');
 assert.equal(r.mode,'offline');
});
test('live intelligence keeps provider failure and citation boundaries',async()=>{
 const r=await intelligence({topic:'identity',mode:'live',graduationDate:'2026-09-01'},{career:'金融',work:'香港',home:'深圳'},{explorer:async()=>({mode:'live',partial:true,providers:{zhihu:{status:'failed'},global:{status:'ok'}},evidence:[{id:'a',title:'资料',grade:'A',url:'https://www.immd.gov.hk/a',snippet:'摘要'}],answer:{claims:[{text:'已知引用',citations:[{evidenceId:'a',quote:'摘要'}]},{text:'未知引用',citations:[{evidenceId:'missing',quote:'无'}]}]}})});
 assert.equal(r.partial,true);
 assert.equal(r.claims.length,1);
 assert.ok(r.rules.every(x=>x.verification.includes('未实时核验')));
});
test('paid API entry points require an account; health is not a live claim',async t=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 for(const path of ['/api/decision/intelligence','/api/health/zhihu','/api/advisor/chat']){
  const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(r.status,401);
 }
 const h=await(await fetch(base+'/api/health')).json();
 assert.equal(h.connectivity,'not-tested');
});
