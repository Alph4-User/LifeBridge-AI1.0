'use strict';
const {explore}=require('./knowledge');
const {checkpoint}=require('./checkpoint');
const {iangDeadline}=require('./rules');
const {SearchError}=require('./zhihu');
const TOPICS={
 identity:{label:'留港身份',query:'IANG 非本地毕业生 应届 非应届 聘用 申请条件',paths:['hk','cross'],actions:['核对是否属于合资格非本地毕业生','确认毕业证明日期、申请类别及雇主聘用条件','向入境处核实当前申请规则']},
 tax:{label:'跨境税务',query:'深港跨境工作 税收居民 薪俸税 税收抵免',paths:['hk','sz','cross'],actions:['记录实际居住及工作地点和天数','确认收入来源及已缴税款','向两地税务机关核实申报与抵免条件']},
 commute:{label:'跨境通勤',query:'香港工作 深圳居住 跨境通勤 口岸 每日往返时间',paths:['cross'],actions:['记录住址到办公室的完整往返时间','分别测试高峰与非高峰通勤','比较通勤成本、睡眠和工作制度']}
};
function makeBrief(input,profile,raw,staticData,deadline){
 const t=TOPICS[input.topic], live=raw?.mode==='live';
 const evidence=raw?.evidence||[], ids=new Set(evidence.map(x=>x.id));
 const sources=evidence.map(({id,title,url,grade,author,date,commercial,snippet,origins})=>({id,title,url,grade,author,date,commercial,snippet,origins}));
 const officialEvidence=sources.filter(s=>s.grade==='A'&&s.snippet).slice(0,4).map(s=>({sourceId:s.id,text:s.snippet.slice(0,360),date:s.date,verification:'政府域名检索摘要；现行有效性和政策主体仍需核对'}));
 const excerpts=(raw?.answer?.excerpts||[]).filter(e=>ids.has(e.evidenceId));
 const claims=(raw?.answer?.claims||[]).filter(c=>c.citations?.length&&c.citations.every(x=>ids.has(x.evidenceId))).map(c=>({...c,verification:c.verification||'检索摘要，尚未核验'}));
 const experiences=sources.filter(s=>s.grade==='C'&&!s.commercial&&s.snippet).slice(0,6).map(s=>{
  const sentences=s.snippet.split(/[。！？\n]+/).map(x=>x.trim()).filter(Boolean);
  const terms=raw?.plan?.terms||[];
  const score=x=>terms.reduce((n,k)=>n+Number(x.toLowerCase().includes(k)),0);
  const quote=sentences.sort((a,b)=>score(b)-score(a))[0]?.slice(0,240)||s.snippet.slice(0,240);
  return {sourceId:s.id,quote,context:'作者实际处境与适用条件需回原文确认'};
 });
 const currentId={'香港/香港':'hk','深圳/深圳':'sz','香港/深圳':'cross'}[profile.work+'/'+profile.home];
 const paths=[{id:'hk',name:'留港工作生活'},{id:'sz',name:'深圳工作生活'},{id:'cross',name:'跨境通勤'}].map(p=>({...p,
  impact:t.paths.includes(p.id)?(input.topic==='identity'?(deadline?.known?(deadline.expired?'六个月日期节点已过，优先核实非应届申请条件；不代表不具备资格。':'按静态规则尚在六个月窗口，优先核实应届资格及递交条件。'):'需先核实香港就业及居留资格'):input.topic==='tax'?'需核实税务居民、所得来源及申报义务':'需验证实际通勤时间和成本'):'本主题未直接判定该路径，继续比较职业和生活条件',
  relevant:t.paths.includes(p.id),current:p.id===currentId,status:'待核实'}));
 const rules=staticData.rules.map(r=>({...r,verification:'静态规则 · 仅作条件提示，未实时核验'}));
 const currentContext=currentId==='cross'?'你目前的工作与居住地跨境。':currentId==='hk'?'你目前在香港工作和生活。':currentId==='sz'?'你目前在深圳工作和生活。':'你的城市组合不在三条基准路径内，以下只作假设比较。';
 const summary=input.topic==='identity'?(deadline?.known?'已计算毕业日期节点，但日期条件不等于签证资格。':'先确认毕业日期与合资格课程，再比较留港机会。'):input.topic==='tax'?'先确认税务居民身份及实际收入来源，再估算税后收入。':'先验证门到门通勤时间，再比较跨境生活的实际收益。';
 return {topic:input.topic,title:t.label,mode:live?'live':'offline',summary,currentContext,profile:{career:profile.targetCareer||profile.career,work:profile.work,home:profile.home,stage:profile.stage||''},deadline,rules,paths,claims,excerpts,officialEvidence,experiences,sources,comparisons:(raw?.comparisons||[]).slice(0,6),providers:raw?.providers||{},partial:!!raw?.partial,notice:raw?.answer?.notice||'',warnings:[...(raw?.warnings||[]),'官方域名和引用存在不等于原文支持或现行有效。政策适用资格须核实。'],actions:[...(input.topic==='identity'&&!deadline?.known?['补充有效的毕业证明日期']:[]),...(input.topic==='commute'&&currentId==='cross'?['用当前住所及实际办公室地址记录一次工作日往返']:[]),...t.actions].map((text,i)=>({id:input.topic+'-'+i,text,sourceIds:[],basis:'通用核实步骤，不是已确认的政策结论'})),simulationSuggestion:input.topic==='commute'?{path:'cross',field:'minutes',label:'输入你实测的每日往返分钟数'}:null};
}
async function intelligence(input,profile,{explorer=explore,signal}={}){
 if(!input||!Object.hasOwn(TOPICS,input.topic)||!['offline','live'].includes(input.mode))throw new SearchError('决策主题或模式无效',400);
 if(input.graduationDate!==undefined&&typeof input.graduationDate!=='string')throw new SearchError('毕业日期格式无效',400);
 if(input.question!==undefined&&(typeof input.question!=='string'||input.question.length>200))throw new SearchError('关键词最多200字',400);
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 const today=parts.year+'-'+parts.month+'-'+parts.day;
 const context={graduationDate:input.graduationDate,today};
 const staticData=checkpoint(input.topic,context),deadline=input.topic==='identity'?iangDeadline(context):null;
 let raw=null;
 if(input.mode==='live'){
  const t=TOPICS[input.topic];
  const question=(t.query+' '+[profile.work,profile.home,profile.targetCareer||profile.career,input.question||''].filter(Boolean).join(' ')).slice(0,400);
  raw=await explorer({question,mode:'live',synthesis:true},{signal});
 }
 return makeBrief(input,profile,raw,staticData,deadline);
}
module.exports={intelligence,makeBrief,TOPICS};
