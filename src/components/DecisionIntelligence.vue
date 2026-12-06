<script setup>
import {accountFetch} from '../lib/account-fetch.js';

import {diagnosticLabels,diagnosticResult} from '../lib/zhihu-diagnostics.js'
import {ref,computed,onMounted,onBeforeUnmount,watch} from 'vue'
const props=defineProps({personalProfile:Object,workspaceVersion:String,saveGraduation:{type:Function,required:true},debugMode:Boolean})
const emit=defineEmits(['apply-suggestion','ask','mission'])
const topics={identity:'留港身份',tax:'跨境税务',commute:'跨境通勤'}
const tabs={overview:'决策概览',policy:'政策条件',experience:'知乎经验',action:'行动清单'}
const topic=ref('identity'),tab=ref('overview'),graduation=ref(''),question=ref(''),data=ref(null),busy=ref(false),error=ref(''),done=ref({}),minutes=ref(''),applied=ref('')
const savedBudget=ref(null),summaryError=ref(''),graduationNote=ref(''),savingGraduation=ref(false)
const pathNames={hk:'留港',sz:'深圳',cross:'跨境'}
let summaryRequest
const diagnostics=ref(null),checking=ref(false)
const openedOfficial=ref(false),reviewed=ref(false),actionConfirmed=ref(false)
const allActionsDone=computed(()=>!!data.value?.actions?.length&&data.value.actions.every(a=>done.value[a.id]))
function confirmPolicy(){if(!openedOfficial.value||reviewed.value)return;reviewed.value=true;emit('mission','policy')}
function confirmActions(){if(!allActionsDone.value||actionConfirmed.value)return;actionConfirmed.value=true;emit('mission','action')}
let request=null,seq=0
async function checkApi(){checking.value=true;diagnostics.value=null;try{const r=await accountFetch('/api/health/zhihu',{method:'POST'});const d=await r.json();if(!r.ok)throw Error(d.error||'检测失败');diagnostics.value=d}catch(e){diagnostics.value={error:e.message}}finally{checking.value=false}}
function stop(){seq++;request?.abort();request=null;busy.value=false}
const profile= computed(()=>props.personalProfile||{})
const sourceMap=computed(()=>Object.fromEntries((data.value?.sources||[]).map(s=>[s.id,s])))
const validMinutes=computed(()=>minutes.value!==''&&Number.isInteger(Number(minutes.value))&&Number(minutes.value)>=0&&Number(minutes.value)<=1440)
async function load(live=false){
 request?.abort();const id=++seq,ctrl=new AbortController();request=ctrl
 busy.value=true;error.value='';data.value=null;applied.value='';openedOfficial.value=false;reviewed.value=false;actionConfirmed.value=false;done.value={}
 try{
 const res=await accountFetch('/api/decision/intelligence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:topic.value,mode:live?'live':'offline',question:question.value}),signal:ctrl.signal})
 const result=await res.json();if(!res.ok)throw Error(result.error||'请求失败')
 if(id===seq)data.value=result
 }catch(e){if(id===seq&&e.name!=='AbortError')error.value=e.message}
 finally{if(id===seq){busy.value=false;request=null}}
}
function selectTopic(key){topic.value=key;question.value='';tab.value='overview';load()}
function apply(){
 if(!validMinutes.value)return
 emit('apply-suggestion',{path:'cross',field:'minutes',value:Number(minutes.value)},accepted=>{
  applied.value=accepted?'已应用到跨境预算，正在重新计算。':'预算还未读取，请稍后重试。'
 })
}
async function saveGraduation(){
 savingGraduation.value=true;graduationNote.value=''
 try{
  await props.saveGraduation(graduation.value)
  graduationNote.value='毕业日期已保存到账号'
 }catch(e){graduationNote.value=e.message}
 finally{savingGraduation.value=false}
}
async function refreshSummary(){
 summaryRequest?.abort()
 const ctrl=new AbortController()
 summaryRequest=ctrl
 try{
  const response=await accountFetch('/api/workspace/analysis',{signal:ctrl.signal})
  if(!response.ok)throw Error('暂时无法读取已保存的财务估算')
  const result=await response.json()
  if(!ctrl.signal.aborted){savedBudget.value=result.savedBudget;summaryError.value=''}
 }catch(e){
  if(!ctrl.signal.aborted){savedBudget.value=null;summaryError.value=e.message}
 }
}
function ask(){emit('ask','按我的情况，再帮我看看'+topics[topic.value]+'有哪些条件和风险，下一步该做什么。')}
onMounted(()=>{load();refreshSummary()})
onBeforeUnmount(()=>{seq++;request?.abort();summaryRequest?.abort()})
watch(()=>profile.value.graduationDate,value=>{graduation.value=value||''},{immediate:true})
watch(()=>[profile.value.work,profile.value.home,profile.value.career,profile.value.targetCareer,profile.value.stage,profile.value.graduationDate],()=>load())
watch([()=>props.workspaceVersion,()=>props.personalProfile],()=>refreshSummary())
</script>
<template>
<section id="insight" class="panel di" aria-labelledby="di-title">
 <div class="di-header"><div><span class="di-kicker">DECISION INTELLIGENCE / 决策情报</span><h2 id="di-title">这件事，对我有什么影响？</h2><p>把政策、知乎上的经验和你自己的情况放在一起看。先看结论，有疑问再翻原文。</p></div><span class="di-emblem" aria-hidden="true">↗</span></div>
 <div class="di-profile"><span v-if="profile.stage">{{profile.stage}}</span><span>{{profile.targetCareer||profile.career||'职业待补充'}}</span><span>{{profile.work}}工作 · {{profile.home}}居住</span></div>
 <div class="di-topics"><button v-for="(label,key) in topics" :key="key" type="button" class="secondary" :aria-pressed="topic===key" @click="selectTopic(key)">{{label}}</button></div>
 <div class="di-search"><label v-if="topic==='identity'">毕业证明日期（选填）<input type="date" v-model="graduation" :disabled="savingGraduation" @change="saveGraduation"></label><label>补充关心的问题<input v-model="question" maxlength="200" placeholder="例如：工作聘用条件、口岸选择"></label><button class="primary" :disabled="busy" @click="load(true)">实时查一下 ↗</button></div>
 <p class="hint">实时查询会把你的职业、工作和居住城市、问题发给知乎；离线模式不联网。</p>
 <div v-if="busy" class="di-status" role="status">正在查资料…… <button class="secondary" @click="stop">停止</button></div>
 <div v-if="error" role="alert" class="error">{{error}} <button class="secondary" @click="load(false)">先看离线资料</button></div>
 <p v-if="graduationNote" class="hint" role="status">{{graduationNote}}</p>
 <p v-if="summaryError" class="hint" role="status">{{summaryError}} <button type="button" class="secondary" @click="refreshSummary">重试</button></p>
 <p v-if="savedBudget" class="hint">账号财务估算（含情境假设） · <span v-for="row in savedBudget.rows" :key="row.id">{{pathNames[row.id]}} ¥{{Math.round(row.monthly).toLocaleString('zh-CN')}} / 月 · </span><span v-if="savedBudget.goalAmount">存钱目标 ¥{{savedBudget.goalAmount.toLocaleString('zh-CN')}}</span></p>
 <template v-if="data">
 <div class="di-status"><strong>{{data.mode==='live'?'实时查到的 · 原文请自己核对':'离线资料'}}</strong><span v-if="data.partial">有些资料没拿到</span><span v-if="debugMode && data.mode==='live'">知乎 {{data.providers.zhihu?.status||'未知'}} / 全网 {{data.providers.global?.status||'未知'}}</span></div>
 <div class="di-tabs" role="group" aria-label="决策情报视图"><button v-for="(label,key) in tabs" :key="key" :aria-pressed="tab===key" @click="tab=key">{{label}}</button></div>
 <div v-if="tab==='overview'" class="di-body"><div class="di-summary"><span>当前优先事项</span><h3>{{data.summary}}</h3><p>针对 {{data.profile.career||'你的职业'}} · {{data.profile.work}} / {{data.profile.home}} 要去确认的事，不代表你有没有资格。</p><p>{{data.currentContext}}</p></div><div class="di-paths"><article v-for="p in data.paths" :key="p.id"><small>{{p.current?'当前路径 · ':''}}{{p.relevant?'本主题相关':'间接相关'}}</small><h3>{{p.name}}</h3><p>{{p.impact}}</p></article></div><h3 v-if="data.claims.length">检索材料中的要点</h3><article v-for="(claim,i) in data.claims" :key="i" class="di-claim"><p>{{claim.text}}</p><small>{{claim.verification}}</small><details><summary>查看依据</summary><div v-for="(c,j) in claim.citations" :key="j"><blockquote>{{c.quote}}</blockquote><a v-if="sourceMap[c.evidenceId]?.url" :href="sourceMap[c.evidenceId].url" target="_blank" rel="noopener noreferrer">{{sourceMap[c.evidenceId].title}} ↗</a></div></details></article><p v-if="data.notice" class="hint">{{data.notice}}</p><p v-if="!data.claims.length" class="hint">暂时没有能对上原文的 AI 结论。下面的政策条件和行动建议，可以当作待确认清单。</p><article v-for="(ex,i) in data.excerpts" :key="i" class="di-claim"><small>原文摘录，不是 AI 的结论</small><blockquote>{{ex.text}}</blockquote><a v-if="sourceMap[ex.evidenceId]?.url" :href="sourceMap[ex.evidenceId].url" target="_blank" rel="noopener noreferrer">{{sourceMap[ex.evidenceId].title}} ↗</a></article></div>
 <div v-else-if="tab==='policy'" class="di-body"><div v-if="data.deadline?.known" class="di-summary"><span>日期只是参考，不代表你能不能申请</span><strong class="di-count">{{Math.abs(data.deadline.daysLeft)}} 天</strong><p>{{data.deadline.expired?'已超过':'距离'}}毕业满六个月的日子 {{data.deadline.deadline}}</p></div><p v-else-if="topic==='identity'">{{data.deadline?.reason||'填上毕业日期，就能算出关键日子。'}}</p><div class="di-paths" v-if="data.rules.length"><article v-for="r in data.rules" :key="r.id"><small>{{r.relation}} · 待核验</small><h3>{{r.label}}</h3><p>{{r.conclusion}}</p><p v-if="r.caveat" class="hint">{{r.caveat}}</p><small>{{r.verification}}</small><a :href="r.source" target="_blank" rel="noopener noreferrer" @click="r.sourceType.includes('政府网站')&&(openedOfficial=true)">核对{{r.sourceType}} ↗</a></article></div><p v-else>这个话题没有现成的政策条件，请看实时查到的资料和官方原文。</p><details v-if="data.officialEvidence.length" class="di-sources"><summary>查看相关官方资料（{{data.officialEvidence.length}}）</summary><p class="hint">查到政府网站的页面，不等于就是最新政策。旧报告和没写日期的资料，不能直接拿来判断资格。</p><article v-for="e in data.officialEvidence" :key="e.sourceId" class="di-claim"><small>{{e.date||"日期未知"}} · {{e.verification}}</small><h3>{{sourceMap[e.sourceId]?.title}}</h3><p>{{e.text}}</p><a :href="sourceMap[e.sourceId]?.url" target="_blank" rel="noopener noreferrer" @click="openedOfficial=true">核对官方原文 ↗</a></article></details><p v-if="data.mode==='live'&&!data.officialEvidence.length" class="hint">暂时没找到官方资料，一切以官方最新规定为准。</p><div v-if="openedOfficial" class="di-claim"><p>请在官方页面上自己确认政策内容和适用条件。勾选领奖只代表你看过，不代表我们核实了政策。</p><button class="secondary" :disabled="reviewed" @click="confirmPolicy">{{reviewed?'已记录核对任务':'我已阅读并核对官方原文'}}</button></div></div>
 <div v-else-if="tab==='experience'" class="di-body"><h3>不同人的经历与条件</h3><p class="hint">这里只放看起来不是广告的知乎摘录。这些是个人经历，不是统计结果，作者的情况也不一定跟你一样。</p><article v-for="item in data.experiences" :key="item.sourceId" class="di-claim"><small>{{sourceMap[item.sourceId]?.author||'作者未知'}} · {{sourceMap[item.sourceId]?.date||'日期未知'}}</small><blockquote>{{item.quote}}</blockquote><p class="hint">{{item.context}}</p><a :href="sourceMap[item.sourceId]?.url" target="_blank" rel="noopener noreferrer">查看原回答 ↗</a></article><p v-if="!data.experiences.length">暂时没找到合适的个人经验。可以试试实时搜索，或者把问题问得具体一点。</p><h3 v-if="data.comparisons.length">说法为什么不同？</h3><article v-for="(c,i) in data.comparisons" :key="i" class="di-claim"><strong>{{c.kind==='conditional'?'可能是适用条件不同':c.kind==='conflict'?'说法相反，待确认':'条件尚不清楚'}}</strong><div class="di-pair"><div v-for="(ex,j) in c.excerpts" :key="j"><p>{{ex.text}}</p><a v-if="sourceMap[ex.evidenceId]?.url" :href="sourceMap[ex.evidenceId].url" target="_blank" rel="noopener noreferrer">原文 ↗</a></div></div><small>{{c.reason}}</small></article></div>
 <div v-else class="di-body"><h3>下一步怎么做</h3><label v-for="a in data.actions" :key="a.id" class="di-action"><input type="checkbox" v-model="done[a.id]"><span>{{a.text}}<small>{{a.basis}}</small></span></label><div class="toolbar"><button class="secondary" :disabled="!allActionsDone||actionConfirmed" @click="confirmActions">{{actionConfirmed?'已记录行动任务':'确认已完成本组行动'}}</button></div><p class="hint">做完了再勾；同一个任务只奖励一次。</p><form v-if="data.simulationSuggestion" class="di-claim" @submit.prevent="apply"><h3>回到人生模拟器</h3><label>你的实测每日往返分钟数<input v-model="minutes" type="number" min="0" max="1440" step="1" required></label><p class="hint">只用你自己实测的数字，不会拿别人的经验来填。</p><button class="primary" :disabled="!validMinutes">确认并重新计算</button><p v-if="applied" role="status">{{applied}}</p></form><button class="secondary" @click="ask">带着这个问题继续问 AI ↗</button></div>
 <details v-if="debugMode" class="di-sources"><summary>API 测一下连不连得上</summary><p class="hint">点了会真的调用三个服务，用掉一点额度；不会显示密钥。</p><button class="secondary" :disabled="checking" @click="checkApi">{{checking?'检测中…':'检测三项知乎 API'}}</button><p v-if="diagnostics?.error" class="error">{{diagnostics.error}}</p><p v-for="(result,name) in diagnostics?.providers||{}" :key="name">{{diagnosticLabels[name]||name}} · {{diagnosticResult(name,result)}} · {{result.ms}} ms</p></details><details v-if="debugMode" class="di-sources"><summary>原始资料和核对说明（{{data.sources.length}} 条）</summary><p v-for="w in data.warnings" :key="w" class="hint">{{w}}</p><article v-for="s in data.sources" :key="s.id" class="di-claim"><small>{{s.grade==='A'?'政府域名 · 待核验':s.commercial?'可能商业相关':s.grade==='C'?'知乎经验':'其他网页'}} · {{s.date||'日期未知'}}</small><h3>{{s.title}}</h3><p>{{s.snippet.slice(0,600)}}</p><a :href="s.url" target="_blank" rel="noopener noreferrer">查看原文 ↗</a></article></details>
 </template>
</section>
</template>
<style scoped>
.di{margin:24px 0;padding:clamp(16px,3vw,30px)}.di-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.di-kicker{font-size:13px;letter-spacing:.12em;color:var(--muted);font-weight:700}.di-header h2{font-size:clamp(24px,3vw,34px);letter-spacing:-.04em;margin:8px 0}.di-header p{color:var(--muted);margin:0 0 16px}.di-emblem{font-size:34px;color:var(--accent)}.di-profile,.di-topics,.di-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.di-profile span{background:var(--paper);border:1px solid var(--line);padding:5px 10px;border-radius:24px;font-size:14px}.di button[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);font-weight:700}.di-search{display:flex;align-items:end;flex-wrap:wrap;gap:10px}.di-search label{flex:1;min-width:170px;margin:0}.di-status{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:14px 0;font-size:14px;color:var(--muted)}.di-tabs{border-bottom:1px solid var(--line);padding-bottom:10px}.di-tabs button{flex:1;min-width:90px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);cursor:pointer}.di-body{display:grid;gap:14px}.di-summary{background:var(--paper);border-left:3px solid var(--accent);padding:16px;border-radius:12px}.di-summary span,.di-claim small,.di-paths small{font-size:14px;color:var(--muted)}.di-summary h3,.di-summary p,.di-paths h3,.di-claim p{margin:6px 0}.di-paths{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px}.di-paths article,.di-claim{border:1px solid var(--line);padding:16px;border-radius:12px;min-width:0;overflow-wrap:anywhere}.di-count{display:block;font-size:36px}.di-claim blockquote{margin:10px 0;padding:10px 12px;border-left:2px solid var(--line);background:var(--paper);font-size:15.5px}.di a{color:var(--ink);text-decoration:underline;font-size:14.5px;display:inline-block;margin-top:8px}.di-pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.di-pair>div{background:var(--paper);padding:10px;border-radius:8px}.di-action{display:flex;align-items:flex-start;gap:10px;border-bottom:1px solid var(--line);padding:12px 0}.di-action input{flex:none;margin-top:4px}.di-action small{display:block;font-size:13px;margin-top:4px}.di-sources{margin-top:24px;border-top:1px solid var(--line);padding-top:12px}.di summary{cursor:pointer;font-weight:650;padding:8px 0}@media(max-width:600px){.di-pair{grid-template-columns:1fr}.di-search{display:grid}.di-tabs button{min-width:40%}}
</style>
