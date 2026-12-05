const test=require('node:test'),assert=require('node:assert/strict');const {search}=require('../lib/zhihu');
test('official endpoint and safe links',async()=>{
 const r=await search('zhihu','港硕 留港',{key:'mock-secret',fetcher:async(url,opts)=>{
 assert.equal(url.pathname,'/api/v1/content/zhihu_search');assert.equal(url.searchParams.get('Query'),'港硕 留港');assert.equal(opts.headers.Authorization,'Bearer mock-secret');assert.match(opts.headers['X-Request-Timestamp'],/^\d+$/);
 return {ok:true,json:async()=>({Code:0,Data:{Items:[{Title:'A',ContentText:'<em>例</em>',Url:'https://www.zhihu.com/answer/1',ContentID:'12345678901234567890'},{Title:'unsafe',Url:'javascript:alert(1)'}]}})};
 }});
 assert.equal(r.items.length,1);assert.equal(r.items[0].ContentText,'例');assert.equal(r.items[0].ContentID,'12345678901234567890');
});
test('global endpoint',async()=>{await search('global','税务',{count:20,key:'mock',fetcher:async(url)=>{assert.equal(url.pathname,'/api/v1/content/global_search');assert.equal(url.searchParams.get('Count'),'20');return {ok:true,json:async()=>({Code:0,Data:{Items:[]}})}}});await assert.rejects(search('zhihu','x',{count:11,key:'mock'}))});
test('explicit errors',async()=>{await assert.rejects(search('zhihu','x',{key:''}),/尚未配置/);await assert.rejects(search('zhihu','x',{key:'mock',fetcher:async()=>({ok:false,status:401})}),/鉴权失败/);await assert.rejects(search('zhihu','x',{key:'mock',fetcher:async()=>({ok:true,json:async()=>({Code:1})})}),/未返回成功/)});
test('official filter and sorting are encoded',async()=>{
 await search('global','IANG',{key:'mock',filter:'host=="www.immd.gov.hk"',searchDB:'static',fetcher:async(u)=>{assert.equal(u.searchParams.get('Filter'),'host=="www.immd.gov.hk"');assert.equal(u.searchParams.get('SearchDB'),'static');return {ok:true,json:async()=>({Code:0,Data:{Items:[]}})}}});
 await search('zhihu','IANG',{key:'mock',sortBy:'EditTime:desc',fetcher:async(u)=>{assert.equal(u.searchParams.get('SortBy'),'EditTime:desc');return {ok:true,json:async()=>({Code:0,Data:{Items:[]}})}}});
 await assert.rejects(search('zhihu','x',{key:'mock',sortBy:'VoteUpCount:asc:(100,10)'}),/SortBy/);
});
test('business error codes',async()=>{for(const [code,message] of [[10001,/参数错误/],[20001,/鉴权失败/],[30001,/频率受限/],[90001,/内部错误/]])await assert.rejects(search('zhihu','x',{key:'mock',fetcher:async()=>({ok:true,json:async()=>({Code:code})})}),message)});
