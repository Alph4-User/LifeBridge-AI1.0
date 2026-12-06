'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {generate,normalize,deadlineQuotes,collect,prioritize}=require('../lib/career-timeline');
const {store}=require('../lib/career-store');
const {search,SearchError}=require('../lib/zhihu');
const today='2026-12-05', input={cities:['香港','深圳'],industry:'金融',jobType:'校园招聘',graduation:'2027-06-30',target:'',mode:'live'};
const fixture={Title:'香港金融2027届校园招聘',Url:'https://careers.hsbc.com/jobs/example',ContentText:'申请截止日期为2027年1月31日。'};
test('only explicit valid dates, reject guesses and ambiguity',()=>{
 assert.equal(deadlineQuotes(fixture.ContentText)[0].date,'2027-01-31');
 assert.equal(deadlineQuotes('网申开始：2027年1月1日')[0].event,'opening');
 assert.equal(deadlineQuotes('Application deadline: 31 January 2027')[0].date,'2027-01-31');
 assert.equal(deadlineQuotes('Apply by January 31, 2027')[0].date,'2027-01-31');
 for(const s of ['截止日期2027年2月30日','截止日期1月31日','往年申请截止日期为2027年1月31日','2026年12月1日至2027年1月31日截止'])assert.equal(deadlineQuotes(s).length,0);
});
test('employer-domain candidate is not a confirmed vacancy; city, cohort and host matter',()=>{
 const s=normalize(input,{},today);
 assert.equal(collect([fixture],'香港','global',s)[0].deadlineCandidate,true);
 assert.equal(collect([fixture],'深圳','global',s).length,0);
 for(const [item,source,settings] of [[{...fixture,Title:'香港金融2026届校园招聘'},'global',s],[fixture,'global',{...s,graduation:''}],[{...fixture,Url:'https://careers.hsbc.com.evil.test/jobs'},'global',s],[fixture,'zhihu',s],[{...fixture,ContentText:'申请截止日期为2026年1月31日。'},'global',s]])assert.equal(collect([item],'香港',source,settings)[0].deadlineCandidate,false);
 const both=collect([{...fixture,ContentText:'网申开始：2027年1月1日。申请截止日期为2027年1月31日。'}],'香港','global',s);
 assert.deepEqual(both.map(e=>e.event),['opening','deadline']);
 assert.ok(both.every(e=>e.deadlineCandidate));
 assert.equal(collect([{...fixture,ContentText:'截止日期2027年1月31日。截止日期2027年2月1日。'}],'香港','global',s)[0].deadlineCandidate,false);
 assert.throws(()=>normalize({...input,cities:['香港','深圳','广州']},{},today));
});
test('search request uses existing adapter, real endpoint shape, authorization and seconds timestamp (mock transport)',async()=>{
 const mock=async(url,options)=>{
  assert.equal(url.hostname,'developer.zhihu.com');
  assert.equal(url.pathname,'/api/v1/content/global_search');
  assert.equal(url.searchParams.get('Count'),'8');
  assert.equal(options.headers.Authorization,'Bearer test-secret');
  assert.match(options.headers['X-Request-Timestamp'],/^\d{10}$/);
  return Response.json({Code:0,Data:{Items:[fixture]}});
 };
 const r=await search('global','香港金融招聘',{key:'test-secret',fetcher:mock});
 assert.equal(r.items.length,1);
});
test('partial and full provider failures are truthful, offline never calls services',async()=>{
 let calls=0;
 const p=await generate(input,{}, {today,isConfigured:()=>true,searcher:async(kind)=>{calls++;if(kind==='zhihu')throw new SearchError('test');return {items:[fixture]}},ranker:async(s,t)=>[t[0].id]});
 assert.equal(calls,5);assert.equal(p.partial,true);assert.equal(p.evidence.filter(e=>e.deadlineCandidate).length,1);
 assert.ok(p.tasks.every(t=>t.kind==='personal'));
 const f=await generate(input,{}, {today,isConfigured:()=>true,searcher:async()=>{throw Error('offline')},ranker:()=>assert.fail('must not run')});
 assert.equal(f.partial,true);assert.equal(f.evidence.length,0);assert.equal(f.providers.at(-1).status,'skipped');
 const o=await generate({...input,mode:'offline'},{},{today,isConfigured:()=>false,searcher:()=>assert.fail('must not run')});
 assert.equal(o.providers.length,0);assert.equal(o.evidence.length,0);assert.ok(o.tasks.some(t=>t.title.includes('春季')));
 await assert.rejects(generate(input,{}, {today,isConfigured:()=>false}),/尚未配置/);
});
test('bilingual finance search retains relevant incomplete references without inventing deadlines',()=>{
 const s=normalize(input,{},today);
 const item={Title:'Hong Kong Management Trainee',Url:'https://careers.hsbc.com/example',ContentText:'Applications open for our early careers programme.'};
 assert.equal(collect([item],'香港','global',s)[0].matchLevel,'matched');
 const ref=collect([{...item,Title:'HSBC careers',ContentText:'Graduate programme'}],'香港','global',s)[0];
 assert.equal(ref.matchLevel,'reference');assert.equal(ref.deadlineCandidate,false);
});
test('Zhida may select only known task IDs, not invent dates or facts',async()=>{
 const tasks=[{id:'one',title:'准备简历',city:'全部'}];
 const fetcher=async(url,opts)=>{assert.equal(url,'https://developer.zhihu.com/v1/chat/completions');assert.equal(opts.headers.Authorization,'Bearer test-secret');assert.equal(JSON.parse(opts.body).model,'zhida-fast-1p5');return Response.json({choices:[{message:{content:'{"priorityIds":["one"]}'}}]})};
 assert.deepEqual(await prioritize(input,tasks,[],{key:'test-secret',fetcher}),['one']);
 await assert.rejects(prioritize(input,tasks,[],{key:'test-secret',fetcher:async()=>Response.json({choices:[{message:{content:'{"priorityIds":["made-up"]}'}}]})}));
});
test('server-side plan store isolates accounts, rejects old plan and invalid tasks',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const p=await generate({...input,mode:'offline'},{},{today}),s=store(db);
 s.save('1',p);assert.equal(s.get('2').plan,null);
 const id=p.tasks[0].id;assert.deepEqual(s.complete('1',{version:s.get('1').version,id,done:true,generatedAt:p.generatedAt}).progress,{[id]:true});
 assert.equal(s.get('2').plan,null);assert.throws(()=>s.complete('1',{version:s.get('1').version,id:'unknown',done:true,generatedAt:p.generatedAt}));
 assert.throws(()=>s.complete('1',{version:s.get('1').version,id,done:true,generatedAt:'old'}));
 assert.deepEqual(s.save('1',p).progress,{[id]:true});
 }finally{db.close()}
});
const {test:t2}=require('node:test');const a2=require('node:assert/strict');
t2('every shared career is accepted and has search terms',()=>{
  const {CAREERS,normalize,INDUSTRIES,CITIES,TYPES}=require('../lib/career-timeline');
  a2.ok(CAREERS.length>=30);
  for(const c of CAREERS){a2.ok(INDUSTRIES[c.name]?.length,c.name);a2.equal(normalize({cities:[CITIES[0]],industry:c.name,jobType:TYPES[0],mode:'offline'}).industry,c.name)}
});
test('keywordsOf pulls role, process, timing and skills out of a post', () => {
  const {keywordsOf}=require('../lib/career-timeline');
  const k=keywordsOf('2027届秋招开启，管培生岗位，网申后有笔试和群面，要求会 Python 和 SQL');
  for(const w of ['秋招','管培生','网申','笔试','Python'])assert.ok(k.includes(w),w);
  assert.ok(k.length<=8);
  assert.deepEqual(keywordsOf(''),[]);
});

test('job subtypes and recruiting season narrow the plan', () => {
  const a = require('node:assert/strict');
  const {normalize, preparation, TYPES, SEASONS} = require('../lib/career-timeline');
  const base = {cities:['香港'], industry:'金融', graduation:'', target:'', mode:'offline'};
  for (const t of ['暑期实习','日常实习','兼职']) a.ok(TYPES.includes(t));
  a.equal(normalize({...base, jobType:'暑期实习'}, {}, '2026-12-05').season, '全年');
  a.throws(() => normalize({...base, jobType:'校园招聘', season:'冬招'}, {}, '2026-12-05'));
  const keys = s => preparation(normalize({...base, jobType:'校园招聘', season:s}, {}, '2026-12-05')).map(t => t.id);
  const autumn = keys('秋招'), spring = keys('春招');
  a.ok(autumn.some(id => id.includes(':autumn')) && !autumn.some(id => id.includes(':spring')));
  a.ok(spring.some(id => id.includes(':spring')) && !spring.some(id => id.includes(':autumn')));
  const summer = preparation(normalize({...base, jobType:'暑期实习'}, {}, '2026-12-05')).map(t => t.id);
  a.ok(summer.some(id => id.includes(':summer')));
  const rolling = preparation(normalize({...base, jobType:'兼职'}, {}, '2026-12-05')).map(t => t.id);
  a.ok(rolling.some(id => id.includes(':rolling')));
  a.ok(SEASONS.includes('提前批'));
});
test('stage bonus is paid once per stage and never repeats after unchecking',async()=>{
 const db=new DatabaseSync(':memory:');try{
 const p=await generate({...input,mode:'offline'},{},{today}),s=store(db);s.save('1',p);
 const gen=p.generatedAt,ids=p.tasks.map(t=>t.id);let total=0,stages=[];
 for(const id of ids){const r=s.complete('1',{version:s.get('1').version,id,done:true,generatedAt:gen});if(r.milestone){stages.push(r.milestone.stage);total+=r.milestone.amount}}
 assert.deepEqual(stages,[25,50,75,100]);assert.equal(total,15);
 s.complete('1',{version:s.get('1').version,id:ids[0],done:false,generatedAt:gen});
 const again=s.complete('1',{version:s.get('1').version,id:ids[0],done:true,generatedAt:gen});
 assert.equal(again.milestone,null);
 }finally{db.close()}
});
test('smart reflow: finished tasks gather at today, the rest move up into earlier slots, deadlines are untouched', async () => {
  const { reflowTasks } = await import('../src/lib/reflow.mjs');
  const mk = (id, date) => ({ id, date, kind: 'personal' });
  const tasks = [mk('a', '2026-12-08'), mk('b', '2026-12-12'), mk('c', '2026-12-20'), mk('d', '2027-01-05'), { id: 'x', date: '2026-12-15', kind: 'deadline' }];
  const none = reflowTasks(tasks, {}, '2026-12-06');
  assert.deepEqual(Object.fromEntries(Object.entries(none).map(([k, v]) => [k, v.date])), { a: '2026-12-08', b: '2026-12-12', c: '2026-12-20', d: '2027-01-05' });
  const r = reflowTasks(tasks, { c: true }, '2026-12-06');
  assert.equal(r.c.date, '2026-12-06'); assert.equal(r.c.done, true); assert.equal(r.c.days, 14);
  assert.equal(r.a.date, '2026-12-08'); assert.equal(r.b.date, '2026-12-12');
  assert.equal(r.d.date, '2026-12-20'); assert.equal(r.d.days, 16, 'the later task moved forward into the slot freed by c');
  assert.equal(r.x, undefined, 'deadline nodes are not reflowed');
  const early = reflowTasks(tasks, { a: true }, '2026-12-06');
  assert.deepEqual(['b', 'c', 'd'].map(k => early[k].date), ['2026-12-08', '2026-12-12', '2026-12-20']);
  for (const v of Object.values(early)) assert.ok(v.date >= '2026-12-06');
});
