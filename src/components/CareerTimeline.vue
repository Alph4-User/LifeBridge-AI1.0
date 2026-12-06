<script setup>
import {accountFetch} from '../lib/account-fetch.js';

import {bay as bayCities} from '../../lib/profile-cities.json'
import PetFace from './PetFace.vue'
import EventIcon from './EventIcon.vue'
import BuddyNote from './BuddyNote.vue'
import Buddy from './Buddy.vue'
import {showCoinNotice} from '../lib/coin-notice.js'
import {computed,nextTick,onMounted,onBeforeUnmount,ref,watch} from 'vue'
import {showCheer,dayQuote,quoteFor} from '../lib/companion.js'
import {reflowTasks} from '../lib/reflow.mjs'
import careerList from '../careers.json'
import roleOptions from '../career-role-options.json'
const props=defineProps({profile:Object,embedded:Boolean})
const quoteShift=ref(0),todayQuote=computed(()=>quoteShift.value?quoteFor(Math.floor(Date.now()/86400000)+quoteShift.value):dayQuote())
defineEmits(['back','ask'])
const cities=bayCities
// Same list as the decision assistant and the profile form (src/careers.json).
const baseIndustries=[...careerList.filter(c=>!c.profileOnly).map(c=>c.name),'其他/未确定']
const restoredIndustry=ref('')
const industries=computed(()=>restoredIndustry.value&&!baseIndustries.includes(restoredIndustry.value)?[...baseIndustries,restoredIndustry.value]:baseIndustries)
const jobTypes=['校园招聘','暑期实习','日常实习','兼职','社会招聘'],seasons=['全年','秋招','春招','暑期','提前批']
const JOB_HINT={校园招聘:'应届生的统一批次，分秋招、春招',暑期实习:'一般在暑假做，常在春季前后投递',日常实习:'学期中每周几天，滚动招聘',兼职:'part-time / 学生工，时间灵活',社会招聘:'有工作经验的岗位，全年都有'}
const career=String(props.profile?.targetCareer||props.profile?.career||'')
const defaultIndustry=baseIndustries.includes(career)?career:careerList.find(c=>!c.profileOnly&&career&&c.terms.some(t=>t.length>1&&career.toLowerCase().includes(t.toLowerCase())))?.name||'其他/未确定'
const firstCity=cities.includes(props.profile?.work)?props.profile.work:cities.includes(props.profile?.home)?props.profile.home:'香港'
const selected=ref([firstCity,firstCity==='香港'?'深圳':'香港']),industry=ref(defaultIndustry),jobType=ref(props.profile?.stage==='港校应届毕业生'?'校园招聘':'社会招聘'),season=ref('全年'),graduation=ref(''),target=ref('')
const targetGroups=computed(()=>[
 {label:'岗位',options:roleOptions[industry.value]||['项目助理','运营专员','管理培训生']},
 {label:'企业',options:['腾讯','比亚迪','香港交易所']}
])
const chosenTargets=computed(()=>target.value.split('、').map(text=>text.trim()).filter(Boolean))
function nextTarget(option){
 if(chosenTargets.value.includes(option))return chosenTargets.value.filter(text=>text!==option).join('、')
 return [target.value.trim(),option].filter(Boolean).join('、')
}
const plan=ref(null),progress=ref({}),loading=ref(true),busy=ref(false),saving=ref(false),error=ref(''),cityFilter=ref('全部')
const wallet=ref(null),rewardNotice=ref('')
const loaded=ref(false),conflict=ref(false),draftNotice=ref('');
let controller=null,sequence=0,version=null
async function loadWallet(){try{wallet.value=await request('/api/pet/wallet')}catch{wallet.value=null}}
const inputs=()=>({cities:[...selected.value],industry:industry.value,jobType:jobType.value,season:['校园招聘','暑期实习'].includes(jobType.value)?season.value:'全年',graduation:graduation.value,target:target.value.trim()})
const dirty=computed(()=>!!plan.value&&JSON.stringify(inputs())!==JSON.stringify(Object.fromEntries(Object.keys(inputs()).map(k=>[k,plan.value.settings[k]]))))
const doneCount=computed(()=>plan.value?.tasks.filter(t=>progress.value[t.id]).length||0)
const STAGES=[{at:25,coins:2},{at:50,coins:3},{at:75,coins:4},{at:100,coins:6}]
const RING=2*Math.PI*52
const nudge=computed(()=>{const n=plan.value?.tasks.length||0,d=doneCount.value;if(!n)return'';if(d>=n)return'全部完成，太棒了！可以去看看下一步的面试准备。';if(!d)return'先从最上面的「优先做」开始，勾掉第 1 项就有金币。';const left=n-d;return d/n>=.5?'已经过半，再完成 '+left+' 项就通关了！':'好的开始！再完成 1 项，桥桥就多给你鼓一次掌（还剩 '+left+' 项）。'})
const percent=computed(()=>plan.value?.tasks.length?Math.round(doneCount.value/plan.value.tasks.length*100):0)
const matching=e=>cityFilter.value==='全部'||e.city===cityFilter.value||e.city==='全部'
// Smart reflow: personal tasks have suggested dates, not fixed ones. Finished tasks gather at "today"; the unfinished ones keep
// their order but move up into the earliest slots, so finishing something early pulls everything behind it forward.
// Real recruiting dates (deadline nodes from the evidence) never move.
const reflow=computed(()=>reflowTasks(plan.value?.tasks,progress.value,plan.value?.settings?.today))
const movedUp=computed(()=>Object.entries(reflow.value).filter(([,v])=>!v.done&&v.days>0))
const doneEarly=computed(()=>(plan.value?.tasks||[]).filter(t=>reflow.value[t.id]?.done&&reflow.value[t.id].days>0))
const reflowNote=computed(()=>!movedUp.value.length||!doneEarly.value.length?'':'你提前做完了「'+doneEarly.value.at(-1).title+'」，桥桥把后面的 '+movedUp.value.length+' 项往前挪了，最多提前 '+Math.max(...movedUp.value.map(([,v])=>v.days))+' 天。')
const timelineBase=computed(()=>[...(plan.value?.tasks||[]).map(t=>reflow.value[t.id]?{...t,date:reflow.value[t.id].date,origDate:reflow.value[t.id].orig,early:reflow.value[t.id].days,wasDone:!!reflow.value[t.id].done}:t),...(plan.value?.evidence||[]).filter(e=>e.deadlineCandidate).map(e=>({...e,id:'e:'+e.id,kind:'deadline',detail:e.dateStatus}))].filter(matching).sort((a,b)=>a.date.localeCompare(b.date)))
// The rail adds a "today" node so it is obvious where the user is standing.
const timeline=computed(()=>{
 const rows=[...timelineBase.value]
 if(plan.value?.settings?.today)rows.push({id:'today',kind:'today',date:plan.value.settings.today,title:'今天',detail:'从这里往右，是接下来要做的事。',city:'全部'})
 return rows.sort((a,b)=>a.date.localeCompare(b.date)||(a.kind==='today'?-1:b.kind==='today'?1:0))
})
const track=ref(null)
const scrollTrack=dir=>track.value?.scrollBy({left:dir*Math.max(240,track.value.clientWidth*.8),behavior:'smooth'})
watch(()=>[plan.value?.generatedAt,cityFilter.value],async()=>{await nextTick();const el=track.value?.querySelector('[data-today]');if(el)track.value.scrollTo({left:Math.max(0,el.offsetLeft-12)})})
const cheered=new Set()
const evidence=computed(()=>(plan.value?.evidence||[]).filter(matching))
const CAT_ICON={'企业官网':'shield','社区经验':'write','网页资料':'spark'}
const evTab=ref('全部'),evMore=ref(false)
const evScore=e=>(e.matchLevel!=='reference'?4:0)+(e.kind==='employer'?2:0)+(e.deadlineCandidate?2:0)+(e.date?1:0)+(e.keywords?.length?1:0)
const evSorted=computed(()=>evidence.value.slice().sort((a,b)=>evScore(b)-evScore(a)))
const evBest=computed(()=>evSorted.value.slice(0,3))
const evTabs=computed(()=>{const by={};for(const e of evSorted.value.slice(3))by[e.category]=(by[e.category]||0)+1;return [['全部',evSorted.value.length-Math.min(3,evSorted.value.length)],...Object.entries(by)]})
const evRest=computed(()=>evSorted.value.slice(3).filter(e=>evTab.value==='全部'||e.category===evTab.value))
const evShown=computed(()=>evMore.value?evRest.value:evRest.value.slice(0,6))
const evDate=d=>d?d.slice(5).replace('-','/'):''
watch(()=>plan.value?.generatedAt,()=>{evTab.value='全部';evMore.value=false})
const priority=computed(()=>(plan.value?.tasks||[]).filter(t=>plan.value.priorityIds.includes(t.id)&&!progress.value[t.id]))
const successful=computed(()=>plan.value?.providers.filter(p=>p.provider!=='zhida'&&['ok','empty'].includes(p.status)).length||0)
const failed=computed(()=>plan.value?.providers.filter(p=>p.status==='failed'||p.retryFailed).length||0)
const retrieved=computed(()=>plan.value?.providers.reduce((n,p)=>n+(p.retrieved||0),0)||0)
const matched=computed(()=>plan.value?.evidence.filter(e=>e.matchLevel!=='reference').length||0)
const references=computed(()=>plan.value?.evidence.filter(e=>e.matchLevel==='reference').length||0)
const providerNames={global:'全网资料',zhihu:'知乎经验',zhida:'智能优先级'}
function toggleCity(c){if(selected.value.includes(c)){if(selected.value.length>1)selected.value=selected.value.filter(x=>x!==c)}else if(selected.value.length<2)selected.value=[...selected.value,c];else selected.value=[selected.value[0],c]}
async function request(path,body,signal){
 const r=await accountFetch(path,{credentials:'same-origin',cache:'no-store',signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'服务暂时不可用'),{status:r.status});return d
}
function apply(data,restore=false){
 plan.value=data.plan;progress.value=data.progress||{};version=data.version;cityFilter.value='全部'
 const s=data.draft||data.plan?.settings
 if(restore){
  selected.value=s?[...s.cities]:[firstCity,firstCity==='香港'?'深圳':'香港']
  restoredIndustry.value=s?.industry||''
  industry.value=s?.industry||defaultIndustry
  jobType.value=s?(jobTypes.includes(s.jobType)?s.jobType:'日常实习'):(props.profile?.stage==='港校应届毕业生'?'校园招聘':'社会招聘')
  season.value=s?.season||'全年';graduation.value=s?.graduation||'';target.value=s?.target||''
 }
}
async function load(){
 loading.value=true;loaded.value=false;error.value='';conflict.value=false;draftNotice.value=''
 const ctrl=new AbortController();controller=ctrl
 try{apply(await request('/api/career/timeline',undefined,ctrl.signal),true);loaded.value=true}
 catch(e){if(!ctrl.signal.aborted)error.value=e.message}
 finally{if(!ctrl.signal.aborted)loading.value=false;controller=null}
}
onMounted(()=>{loadWallet();load()})
async function saveDraft(){
 if(!loaded.value||saving.value||conflict.value)return
 saving.value=true;error.value='';draftNotice.value=''
 try{apply(await request('/api/career/draft',{...inputs(),version}));draftNotice.value='求职目标已保存到账号'}
 catch(e){error.value=e.message;conflict.value=e.status===409}
 finally{saving.value=false}
}
async function generate(mode){if(!loaded.value||conflict.value||busy.value||saving.value)return;error.value='';busy.value=true;const id=++sequence,ctrl=new AbortController();controller=ctrl;
 try{const data=await request('/api/career/timeline',{...inputs(),mode,version},ctrl.signal);if(id===sequence){apply(data);showCheer({type:'plan'})}}
 catch(e){if(id===sequence&&!ctrl.signal.aborted){error.value=e.message;conflict.value=e.status===409}}
 finally{if(id===sequence){busy.value=false;controller=null}}
}
function cancel(){sequence++;controller?.abort();controller=null;busy.value=false}
async function complete(t,done){if(saving.value||busy.value||dirty.value)return;saving.value=true;error.value='';try{const r=await request('/api/career/progress',{id:t.id,done,generatedAt:plan.value.generatedAt,version});version=r.version;progress.value=r.progress;if(r.reward?.wallet){wallet.value=r.reward.wallet;if(r.milestone){rewardNotice.value='闯过 '+r.milestone.stage+'% 关卡！额外 +'+r.milestone.amount+' 金币🎉';showCheer({type:'task',done:true,doneCount:doneCount.value,total:plan.value.tasks.length})}else rewardNotice.value=done?(r.reward.amount?'完成任务！+'+r.reward.amount+' 金币，已到账':r.reward.reason==='limit'?'任务已保存，今日4项奖励已领完':'任务已保存，不重复奖励'):'已取消完成状态，已发奖励不重复领取';showCoinNotice(r.reward,{label:done?'职业任务已完成':'任务状态已更新',cancelled:!done})}if(done&&!cheered.has(t.id)){cheered.add(t.id);showCheer({type:'task',done:true,doneCount:doneCount.value,total:plan.value.tasks.length})}}catch(e){error.value=e.message;conflict.value=e.status===409}finally{saving.value=false}}
onBeforeUnmount(()=>{sequence++;controller?.abort()})
function windowWallet(){window.dispatchEvent(new CustomEvent('lifebridge-open-wallet'))}
const fmt=date=>date.slice(5).replace('-',' / ')
</script>
<template>
<section class="ct" aria-label="职业规划">
 <div v-if="!embedded" class="ct-top"><button class="secondary" @click="$emit('back')">← 返回决策助手</button><span>CAREER COMPASS</span></div>
 <div class="ct-hero"><div><p class="ct-kicker">CAREER COMPASS · 从决定到行动</p><h1>我的职业规划</h1><p>按你想做的工作和想去的城市，排好求职准备，盯住招聘时间。</p></div><div class="ct-orbit" aria-hidden="true"><PetFace happy/></div></div>
 <div class="ct-stack">
  <section class="ct-card ct-settings">
   <h2>我的求职目标</h2><p v-if="profile" class="ct-muted">来自个人档案 · {{profile.stage||'职业探索'}} · {{career||'方向待定'}}</p>
   <fieldset :disabled="busy||saving||loading||!loaded||conflict">
    <div class="ct-form">
     <div class="ct-cities"><legend>就业城市（最多两个）</legend><div class="ct-chips"><button v-for="c in cities" :key="c" type="button" :aria-pressed="selected.includes(c)" @click="toggleCity(c)">{{c}}</button></div></div>
     <label>目标职业 / 行业<select v-model="industry"><option v-for="i in industries" :key="i">{{i}}</option></select></label>
     <div class="ct-cities"><legend>招聘类型</legend><div class="ct-chips"><button v-for="j in jobTypes" :key="j" type="button" :aria-pressed="jobType===j" @click="jobType=j">{{j}}</button></div><small class="ct-muted">{{JOB_HINT[jobType]}}</small></div>
     <div v-if="['校园招聘','暑期实习'].includes(jobType)" class="ct-cities"><legend>招聘季（缩小范围）</legend><div class="ct-chips"><button v-for="x in seasons" :key="x" type="button" :aria-pressed="season===x" @click="season=x">{{x}}</button></div></div>
     <label>毕业日期（可选）<input v-model="graduation" type="date"></label>
     <label>关注岗位 / 企业（可选）<input v-model="target" maxlength="50" placeholder="例如：产品经理、腾讯"></label>
     <div class="ct-cities ct-target-options">
      <div v-for="group in targetGroups" :key="group.label" role="group" :aria-label="group.label">
       <span>{{group.label}}</span>
       <div class="ct-chips"><button v-for="option in group.options" :key="option" type="button" :aria-pressed="chosenTargets.includes(option)" :disabled="nextTarget(option).length>50" @click="target=nextTarget(option)">{{option}}</button></div>
      </div>
     </div>
    </div>
    <p class="ct-muted">实时搜索只会发出城市、职业、招聘类型、毕业年份和你填的岗位或公司。别填姓名、电话这类个人信息。</p>
    <div class="ct-buttons"><button class="primary" @click="generate('live')">{{busy?'正在检索…':'联网搜一下再生成'}}</button><button class="secondary" @click="generate('offline')">只生成准备计划</button><button class="secondary" type="button" @click="saveDraft">保存求职目标</button></div>
   </fieldset>
   <button v-if="busy" type="button" class="secondary" @click="cancel">取消检索</button>
   <p v-if="dirty" class="ct-muted">可以先保存目标。重新生成后，时间线会用上这些设置。</p>
  <p v-if="draftNotice" role="status" class="ct-muted">{{draftNotice}}</p>
  <button v-if="!loading && (!loaded || conflict)" class="secondary" @click="load">{{conflict?'重新读取服务器版本（放弃本次修改）':'重试读取职业规划'}}</button>
  </section>
  <div class="ct-main">
   <BuddyNote v-if="loading" mood="think" title="桥桥正在翻你的计划…" text="马上就好"/>
   <p v-if="error" class="ct-error" role="alert">{{error}}。已有计划不受影响。</p>
   <BuddyNote v-if="busy" mood="think" title="桥桥正在帮你找招聘资料" text="分别搜你选的城市的公开资料和网友经验，再排出先做什么。没找到招聘公告，就不会编日期。"/>
   <div v-if="!plan&&!loading&&!busy" class="ct-card ct-empty"><Buddy mood="wave" :size="72"/><h2>下一站去哪，你说了算</h2><p>选好城市和行业，就能生成你的求职计划。也可以先不联网，把简历、面试和要盯的招聘排一排。</p></div>
   <template v-if="plan">
    <aside class="ct-card ct-warm" aria-label="今日一句"><button type="button" class="ct-warm-buddy" aria-label="点桥桥，换一句话" title="点我换一句" @click="quoteShift++"><Buddy :mood="quoteShift%2?'happy':'wave'" :size="52"/><span aria-hidden="true">{{['♡','✨','🌱','☕'][quoteShift%4]}}</span></button><p :key="quoteShift">{{todayQuote}}</p></aside>
    <div class="ct-card ct-progress"><div class="ct-quest">
      <div class="ct-ring" role="img" :aria-label="'完成率 '+percent+'%'"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="rg-bg"/><circle cx="60" cy="60" r="52" class="rg-fg" :stroke-dasharray="RING" :stroke-dashoffset="RING*(1-percent/100)" transform="rotate(-90 60 60)"/></svg><strong>{{percent}}<small>%</small></strong></div>
      <div class="ct-quest-main"><span class="ct-quest-tag"><EventIcon name="spark" :size="20" bare/> 求职闯关进度 · 自动保存</span>
       <h2>{{doneCount}} <i>/ {{plan.tasks.length}}</i> 项已完成</h2>
       <p class="ct-nudge">{{nudge}}</p>
       <div class="ct-hop"><span class="ct-hopper" :style="{left:'calc('+Math.min(percent,96)+'% - 14px)'}" aria-hidden="true"><Buddy :mood="percent>=100?'cheer':'happy'" :size="34"/></span><ol class="ct-steps" aria-hidden="true"><li v-for="(t,n) in plan.tasks" :key="t.id" :class="{on:progress[t.id]}"></li></ol>
        <ul class="ct-stages" aria-label="阶段奖励"><li v-for="g in STAGES" :key="g.at" :class="{got:percent>=g.at}" :style="{left:g.at+'%'}"><span>{{percent>=g.at?'✓':'🪙'}}</span><small>{{g.at}}% +{{g.coins}}</small></li></ul></div></div>
      <div class="ct-quest-buddy"><Buddy :mood="percent>=100?'cheer':doneCount?'happy':'wave'" :size="84"/></div></div>
     <div class="ct-reward"><span><EventIcon name="coin" :size="22" bare/> 成长钱包 <b>{{wallet?.balance??"—"}} 金币</b></span><span>今日职业奖励 <b>{{wallet?.today?.career?.used??"—"}} / 4</b></span><button class="secondary" @click="windowWallet()">查看钱包</button><p role="status">{{rewardNotice||"每项第一次完成 +1 金币，一天最多 4 项；反复勾不算。"}}</p></div>
     <p class="ct-muted">{{plan.settings.cities.join(' / ')}} · {{plan.settings.industry}} · {{plan.settings.jobType}}<template v-if="plan.settings.season&&plan.settings.season!=='全年'"> · {{plan.settings.season}}</template> · 生成于 {{plan.settings.today}}</p>
     <p class="ct-muted">{{plan.notice}}</p>
     <div v-if="plan.mode==='live'" class="ct-search-summary" role="status"><div><strong>{{retrieved}}</strong><small>搜到的条数（含重复）</small></div><div><strong>{{matched}}</strong><small>匹配资料</small></div><div><strong>{{references}}</strong><small>待核对参考</small></div></div><p v-if="plan.mode==='live'" class="ct-muted">{{successful}} 组搜索已响应<span v-if="failed"> · 部分服务失败</span>。{{!successful?'搜索没成功，点开看看原因。':!retrieved?'搜索成功了，但没有结果。':!matched?'找到一些资料，但没有完全对得上的，可以看看参考。':'找到了相关资料，招聘日期还是要自己核对。'}}</p>
     <details v-if="plan.providers.length"><summary>查看检索结果状态</summary><div v-for="(p,i) in plan.providers" :key="i" class="ct-service"><span>{{p.city||''}} {{providerNames[p.provider]}}</span><span>{{p.status==='ok'?'已响应':p.status==='empty'?'无结果':p.status==='skipped'?'未调用':'失败'}}{{p.retrieved!==undefined?' · '+p.retrieved+' 条':''}}</span><small v-if="p.matched!==undefined">匹配 {{p.matched}} · 待核对 {{p.references||0}}</small><small v-if="p.error">{{p.error}}</small><small v-for="(a,j) in p.attempts||[]" :key="j">{{a.query}} — {{a.error||((a.retrieved||0)+' 条')}}</small></div></details>
    </div>
    <div v-if="priority.length" class="ct-card ct-priority"><small>先做这几件事 · {{plan.prioritySource}}</small><h2>近期优先事项</h2><div v-for="t in priority" :key="t.id" class="ct-priority-row"><span>{{t.title}}</span><span>{{t.date}}</span></div></div>
    <div class="ct-card">
     <div class="ct-between"><h2>求职行动日历</h2><span class="ct-muted">{{timeline.length-1}} 个节点 · 左右滑动查看</span></div>
     <p v-if="reflowNote" class="ct-reflow" role="status"><Buddy mood="cheer" :size="34"/><span>{{reflowNote}}</span></p>
     <div class="ct-chips"><button v-for="c in ['全部',...plan.settings.cities]" :key="c" :aria-pressed="cityFilter===c" @click="cityFilter=c">{{c}}</button></div>
     <div class="ct-rail">
      <button type="button" class="ct-nav" aria-label="往前翻" @click="scrollTrack(-1)">‹</button>
      <ol ref="track" class="ct-track" tabindex="0" aria-label="求职行动时间线，可以左右滑动">
       <li v-for="t in timeline" :key="t.id" :class="[t.kind==='today'?'is-today':t.kind==='deadline'?'is-candidate':'is-task',{'is-done':progress[t.id]}]" :data-today="t.kind==='today'?'':null">
        <div class="ct-when"><b>{{t.kind==='today'?'今天':fmt(t.date)}}</b><small>{{t.kind==='today'?fmt(t.date):t.date.slice(0,4)}}</small></div>
        <span class="ct-dot" aria-hidden="true">{{progress[t.id]?'✓':''}}</span>
        <article v-if="t.kind!=='today'"><div class="ct-tags"><span>{{t.city==='全部'?'通用任务':t.city}}</span><span>{{t.kind==='deadline'?'招聘节点':'个人计划'}}</span></div><h3>{{t.title}}</h3><p v-if="t.kind==='personal'&&t.early>0" class="ct-moved" :class="{done:t.wasDone}">{{t.wasDone?'✓ 提前 '+t.early+' 天完成':'⏩ 已提前 '+t.early+' 天（原定 '+fmt(t.origDate)+'）'}}</p><p>{{t.detail}}</p>
         <label v-if="t.kind==='personal'" class="ct-check"><input type="checkbox" :checked="!!progress[t.id]" :disabled="busy||saving||dirty||conflict" @change="complete(t,$event.target.checked)"> 标记完成</label>
         <template v-else><div v-if="t.keywords?.length" class="ct-kw"><span v-for="k in t.keywords" :key="k">{{k}}</span></div><blockquote>{{t.quote}}</blockquote><a :href="t.url" target="_blank" rel="noopener noreferrer">查看企业原文 ↗</a></template>
        </article>
        <p v-else class="ct-today-note">{{t.detail}}</p>
       </li>
      </ol>
      <button type="button" class="ct-nav" aria-label="往后翻" @click="scrollTrack(1)">›</button>
     </div>
    </div>
    <div v-if="plan.mode==='live'" class="ct-card ct-ev">
     <div class="ct-ev-head"><div><h2>招聘资料与经验</h2><p class="ct-muted">搜到 {{evidence.length}} 条，先挑了最值得看的放在前面。</p></div><ul class="ct-ev-stats" aria-label="资料概况"><li><b>{{matched}}</b><small>条和你的条件吻合</small></li><li><b>{{evidence.filter(e=>e.kind==='employer').length}}</b><small>条来自企业官网</small></li><li><b>{{evidence.filter(e=>e.date).length}}</b><small>条带日期</small></li></ul></div>
     <BuddyNote v-if="!evidence.length" mood="sleep" title="这次没找到合适的资料" text="可以改改目标、换个城市，或者等会儿再试。准备计划照样能用。"/>
     <template v-if="evBest.length">
      <h3 class="ct-ev-sub"><span class="ct-star" aria-hidden="true">★</span>最值得先看</h3>
      <div class="ct-ev-best">
       <article v-for="(e,i) in evBest" :key="e.id" class="ct-evc best" :class="'cat-'+(CAT_ICON[e.category]||'spark')"><span class="ct-rank" aria-hidden="true">{{i+1}}</span><div class="ct-evc-top"><EventIcon :name="CAT_ICON[e.category]||'spark'" :size="30"/><div><b>{{e.category}}</b><small>{{e.matchLevel==='reference'?'检索方向 · ':''}}{{e.city}}</small></div></div><h4>{{e.title}}</h4><span v-if="e.date" class="ct-date-pill">{{evDate(e.date)}} · {{e.dateStatus}}</span><div v-if="e.keywords?.length" class="ct-kw"><span v-for="k in e.keywords.slice(0,5)" :key="k">{{k}}</span></div><details v-if="e.quote"><summary>摘录</summary><blockquote>{{e.quote}}</blockquote></details><a :href="e.url" target="_blank" rel="noopener noreferrer">看原文 ↗</a></article>
      </div>
     </template>
     <template v-if="evSorted.length>3">
      <div class="ct-ev-tabs" role="tablist" aria-label="按来源筛选"><button v-for="[name,n] in evTabs" :key="name" type="button" role="tab" :aria-selected="evTab===name" @click="evTab=name;evMore=false">{{name}}<small>{{n}}</small></button></div>
      <div class="ct-ev-grid">
       <article v-for="e in evShown" :key="e.id" class="ct-evc" :class="'cat-'+(CAT_ICON[e.category]||'spark')"><div class="ct-evc-top"><EventIcon :name="CAT_ICON[e.category]||'spark'" :size="24"/><small>{{e.category}} · {{e.city}}</small></div><h4>{{e.title}}</h4><span v-if="e.date" class="ct-date-pill">{{evDate(e.date)}}</span><div v-if="e.keywords?.length" class="ct-kw"><span v-for="k in e.keywords.slice(0,3)" :key="k">{{k}}</span></div><a :href="e.url" target="_blank" rel="noopener noreferrer">看原文 ↗</a></article>
      </div>
      <button v-if="evRest.length>6" type="button" class="secondary ct-ev-more" @click="evMore=!evMore">{{evMore?'收起':'再看 '+(evRest.length-6)+' 条'}}</button>
     </template>
    </div>
    <div class="ct-card ct-next"><h2>还有想问的？</h2><p>求职时碰到具体问题，可以直接问职业顾问。</p><button class="secondary" @click="$emit('ask','我计划在'+plan.settings.cities.join('或')+'寻找'+plan.settings.industry+'的'+plan.settings.jobType+'机会，请结合我的背景建议下一步准备。')">继续问 AI ↗</button></div>
   </template>
  </div>
 </div>
</section>
</template>
<style scoped>
.ct{max-width:1160px;margin:0 auto 48px;color:var(--ink,#243630)}.ct-top,.ct-between,.ct-priority-row,.ct-service{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.ct-top span,.ct-kicker{font-size:13px;letter-spacing:.12em;font-weight:750;color:var(--muted,#66766a)}.ct-hero{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:clamp(22px,4vw,44px);background:#1f5348;color:#f7f5e8;border-radius:22px;margin:16px 0 24px;overflow:hidden}.ct-hero h1{margin:8px 0;font-size:clamp(29px,4.5vw,48px);line-height:1.15;letter-spacing:-.045em}.ct-hero p{margin:7px 0;color:#d6e7d8}.ct-orbit{font-size:clamp(56px,11vw,126px);color:#d3c38d;line-height:1}.ct-layout{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:20px;align-items:start}.ct-main{display:grid;gap:16px;min-width:0}.ct-card{background:var(--surface,#fff);border:1px solid var(--line,#d5ded5);border-radius:17px;padding:clamp(16px,2.5vw,24px);min-width:0}.ct-card h2{margin:0 0 8px;font-size:20px;letter-spacing:-.025em}.ct-card h3{margin:7px 0;font-size:17px}.ct-muted,.ct-card small{color:var(--muted,#66766a);font-size:14px;line-height:1.6}.ct-settings fieldset{border:0;margin:0;padding:0;min-width:0}.ct-settings legend{font-size:14.5px;font-weight:650;margin:16px 0 8px}.ct-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px}.ct-chips button{background:var(--paper,#f5f5ef);color:var(--ink,#243630);border:1px solid var(--line,#d5ded5);border-radius:30px;padding:7px 11px;font:inherit;font-size:14px;cursor:pointer}.ct-chips button[aria-pressed=true]{background:#245c4d;color:#fff;border-color:#245c4d}.ct-settings label{display:grid;gap:5px;margin:14px 0;font-weight:600;font-size:14.5px}.ct-settings input,.ct-settings select{width:100%;box-sizing:border-box;padding:9px 10px;color:var(--ink,#243630);background:var(--paper,#f5f5ef);border:1px solid var(--line,#d5ded5);border-radius:9px;font:inherit}.ct-buttons{display:grid;gap:8px}.ct-buttons button{width:100%}.ct-empty{padding:45px 22px;text-align:center}.ct-symbol{font-size:36px;color:#438568}.ct-progress h2{font-size:26px}.ct-progress strong{font-size:30px;color:var(--accent,#438568)}.ct-bar{height:8px;border-radius:8px;background:var(--paper,#e4e9df);overflow:hidden;margin:16px 0}.ct-bar div{height:100%;background:#438568;border-radius:8px}.ct-priority{border-left:4px solid #b4a16d}.ct-priority-row,.ct-service{padding:9px 0;border-bottom:1px solid var(--line,#d5ded5);font-size:14.5px}.ct-priority-row span:last-child{font-variant-numeric:tabular-nums;color:var(--muted,#66766a)}.ct-timeline{list-style:none;padding:0;margin:16px 0 0}.ct-timeline li{display:grid;grid-template-columns:64px minmax(0,1fr);gap:16px;position:relative;padding:0 0 18px}.ct-timeline li:last-child{padding-bottom:0}.ct-date{display:flex;flex-direction:column;font-size:15.5px;font-variant-numeric:tabular-nums;color:var(--ink,#243630);padding-top:14px}.ct-timeline article{border-left:2px solid #8ab49e;background:var(--paper,#f5f5ef);border-radius:0 10px 10px 0;padding:14px;overflow-wrap:anywhere}.ct-timeline .candidate article{border-left-color:#c99f54}.ct-timeline .completed article{opacity:.73}.ct-tags{display:flex;gap:5px;flex-wrap:wrap}.ct-tags span{font-size:13px;color:var(--muted,#66766a);border:1px solid var(--line,#d5ded5);border-radius:15px;padding:3px 7px}.ct-timeline p,.ct-evidence p{margin:6px 0;font-size:15.5px}.ct-check{display:flex;align-items:center;gap:6px;font-size:14.5px;margin-top:10px}.ct-check input{width:auto;accent-color:#438568}.ct-evidence{border-top:1px solid var(--line,#d5ded5);padding:15px 0;overflow-wrap:anywhere}.ct summary{cursor:pointer;color:var(--muted,#66766a);font-size:14.5px}.ct a{color:var(--ink,#245c4d);text-decoration:underline;font-size:14.5px;display:inline-block;margin-top:8px}.ct blockquote{font-size:14.5px;border-left:2px solid var(--line,#d5ded5);margin:8px 0;padding:8px 10px;white-space:pre-wrap;overflow-wrap:anywhere}.ct-error{padding:12px;background:var(--paper,#f5f5ef);color:#b94b40;border-radius:10px}.ct-next p{margin:6px 0 14px}@media(max-width:820px){.ct-layout{grid-template-columns:1fr}.ct-orbit{font-size:56px}.ct-settings{position:static}.ct-timeline li{grid-template-columns:50px minmax(0,1fr);gap:8px}.ct-top span{font-size:12px}}@media(prefers-reduced-motion:reduce){.ct *{scroll-behavior:auto}}
.ct{margin-top:32px}.ct-hero{height:auto;min-height:160px;align-items:center;flex-wrap:nowrap}.ct-hero>div:first-child{min-width:0}.ct-orbit{flex:none}.ct-settings legend{float:none;width:100%;padding:0}.ct-settings label{display:flex;flex-direction:column;align-items:stretch;gap:4px}.ct-settings input,.ct-settings select{margin:0;max-width:100%;min-width:0}.ct-date{white-space:nowrap;line-height:1.4;align-items:flex-start}.ct-timeline li{align-items:start;grid-template-columns:76px minmax(0,1fr)}.ct-check{justify-content:flex-start;line-height:1.5}.ct-check input{margin:0;flex:none}.ct-completion{display:grid;text-align:right;line-height:1.3}.ct-search-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}.ct-search-summary>div{padding:10px;background:var(--paper);border-radius:9px;display:grid;gap:3px;min-width:0}.ct-search-summary strong{font-size:23px}.ct-search-summary small{overflow-wrap:anywhere}.ct-service{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}.ct-service small{grid-column:1/-1;overflow-wrap:anywhere}.ct-priority-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}.ct-priority-row span:last-child{white-space:nowrap}@media(max-width:480px){.ct-hero{min-height:0;padding:20px}.ct-orbit{font-size:36px}.ct-timeline li{grid-template-columns:60px minmax(0,1fr);gap:7px}.ct-date{font-size:14px}.ct-search-summary{gap:4px}.ct-search-summary>div{padding:7px}.ct-search-summary strong{font-size:19px}}
.ct-reward{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px;margin-bottom:16px;border:1px solid var(--line);border-radius:10px;background:var(--paper);font-size:14.5px}.ct-reward p{width:100%;margin:0;color:var(--muted)}.ct-reward b{color:#5279a6}.ct-orbit{width:clamp(72px,11vw,130px)}
.ct-orbit :deep(.pet-face){width:100%}

.ct .ct-stack{display:grid;gap:16px;min-width:0}
.ct-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px 18px;align-items:end;margin-top:10px}
.ct-cities{grid-column:1/-1;min-width:0}.ct-cities legend{float:none;width:100%;padding:0;margin:0 0 6px;font-size:14.5px;font-weight:650}.ct-cities .ct-chips{margin:0}
.ct-buttons{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.ct-rail{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px;align-items:start;margin-top:10px}
.ct-nav{align-self:center;width:34px;height:34px;padding:0;border-radius:50%;border:2px solid var(--line,#d5ded5);background:var(--surface,#fff);color:var(--ink,#243630);font-size:20px;line-height:1;cursor:pointer}
.ct-nav:hover{border-color:var(--pc-accent,#2f6b52)}
.ct-track{display:flex;margin:0;padding:6px 2px 14px;list-style:none;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin;min-width:0}
.ct-track:focus-visible{outline:2px solid var(--pc-accent,#2f6b52);outline-offset:2px}
.ct-track>li{position:relative;flex:0 0 244px;display:flex;flex-direction:column;align-items:stretch;scroll-snap-align:start;padding-right:14px;box-sizing:border-box}
.ct-track>li::before{content:"";position:absolute;left:0;right:0;top:56px;height:3px;background:var(--line,#d5ded5)}
.ct-track>li.is-done::before{background:var(--pc-accent,#2f6b52)}
.ct-when{height:44px;display:flex;flex-direction:column;justify-content:flex-end;line-height:1.25}
.ct-when b{font-size:18px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.ct-when small{color:var(--muted,#66766a);font-size:14px}
.ct-dot{position:relative;z-index:1;display:grid;place-items:center;width:22px;height:22px;margin:3px 0 12px;box-sizing:border-box;border-radius:50%;border:3px solid var(--pc-accent,#2f6b52);background:var(--surface,#fff);color:var(--pc-on,#fff);font-size:14px;font-weight:700}
.ct-track>li.is-done .ct-dot{background:var(--pc-accent,#2f6b52)}
.ct-track>li.is-candidate .ct-dot{border-style:dashed;border-color:#b4691f}
.ct-track>li.is-today .ct-dot{width:26px;height:26px;margin:1px 0 10px -2px;background:#b4691f;border-color:#b4691f;box-shadow:0 0 0 4px #b4691f33}
.ct-track>li.is-today .ct-when b{color:#b4691f}
.ct-track>li>article{flex:1;margin:0;padding:13px 14px;border:1px solid var(--line,#d5ded5);border-radius:13px;background:var(--paper,#f5f5ef);min-width:0;overflow-wrap:anywhere}
.ct-track>li.is-done>article{opacity:.72}
.ct-track>li.is-candidate>article{border-style:dashed}
.ct-track>li>article h3{margin:6px 0 4px}.ct-track>li>article p{margin:0 0 8px;font-size:14.5px;line-height:1.6}
.ct-track>li>article blockquote{margin:6px 0;padding-left:9px;border-left:3px solid var(--line,#d5ded5);font-size:14px;color:var(--muted,#66766a)}
.ct-today-note{margin:0;font-size:14px;line-height:1.6;color:var(--muted,#66766a)}
.ct-tags{display:flex;gap:6px;flex-wrap:wrap}.ct-tags span{font-size:13px;padding:1px 7px;border:1px solid var(--line,#d5ded5);border-radius:99px;color:var(--muted,#66766a)}
@media(max-width:640px){.ct-nav{display:none}.ct-rail{grid-template-columns:minmax(0,1fr)}.ct-track>li{flex-basis:78vw}.ct-form{grid-template-columns:minmax(0,1fr)}}
.ct-warm{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-left:4px solid #c99f54}.ct-warm p{flex:1;min-width:200px;margin:0;font-size:16px;line-height:1.7}.ct-warm-mark{font-size:22px;color:#c99f54}
.ct-kw{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.ct-kw span{font-size:14px;padding:3px 10px;border-radius:99px;background:rgba(36,92,77,.1);color:#245c4d;font-weight:600}

.ct-ev-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}.ct-ev-head h2{margin:0 0 4px}
.ct-ev-stats{list-style:none;display:flex;gap:10px;margin:0;padding:0}.ct-ev-stats li{display:grid;justify-items:center;padding:8px 14px;border:2px solid var(--line,#d8dfd8);border-radius:14px;background:var(--surface,#fff);min-width:92px}.ct-ev-stats b{font-size:24px;line-height:1.1;color:#2f7d55}.ct-ev-stats small{font-size:14px;color:var(--muted)}
.ct-ev-sub{display:flex;align-items:center;gap:8px;margin:18px 0 10px;font-size:17px}.ct-star{color:#d1a23a;font-size:20px}
.ct-ev-best{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}
.ct-evc{position:relative;display:flex;flex-direction:column;gap:8px;padding:14px 16px;border:2px solid var(--line,#d8dfd8);border-radius:18px;background:var(--surface,#fff);box-shadow:0 3px 0 rgba(37,72,58,.1);transition:transform .15s,box-shadow .15s;overflow:hidden}.ct-evc::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:var(--cat,#8fb59f)}
.ct-evc:hover{transform:translateY(-3px) rotate(-.4deg);box-shadow:0 9px 16px rgba(37,72,58,.15)}
.cat-shield{--cat:#438568}.cat-write{--cat:#4a8ab8}.cat-spark{--cat:#c99f54}
.ct-evc.best{background:linear-gradient(180deg,#fffdf4,var(--surface,#fff));border-color:var(--cat)}
.ct-rank{position:absolute;right:12px;top:12px;width:26px;height:26px;display:grid;place-items:center;border-radius:50%;background:var(--cat);color:#fff;font-weight:800;font-size:15.5px}
.ct-evc-top{display:flex;align-items:center;gap:10px}.ct-evc-top b{display:block;font-size:15.5px}.ct-evc-top small{font-size:14px;color:var(--muted)}
.ct-evc h4{margin:0;font-size:16px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ct-evc.best h4{font-size:17px;-webkit-line-clamp:3}
.ct-date-pill{align-self:flex-start;padding:3px 12px;border-radius:99px;background:#fdecc8;color:#8a5a12;font-weight:700;font-size:14.5px}
.ct-evc .ct-kw{margin:0}.ct-evc a{margin-top:auto;align-self:flex-start;font-weight:700;font-size:15.5px;color:var(--cat);text-decoration:none}.ct-evc a:hover{text-decoration:underline}
.ct-evc details summary{cursor:pointer;font-size:14.5px;color:var(--muted)}.ct-evc blockquote{margin:6px 0 0;font-size:14.5px;line-height:1.6}
.ct-ev-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 12px}.ct-ev-tabs button{display:inline-flex;gap:6px;align-items:center;padding:6px 14px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:15.5px}.ct-ev-tabs button[aria-selected=true]{background:#2f7d55;border-color:#2f7d55;color:#fff}.ct-ev-tabs small{opacity:.75}
.ct-ev-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.ct-ev-more{margin:14px auto 0;display:block}
@media(prefers-reduced-motion:reduce){.ct-evc{transition:none}.ct-evc:hover{transform:none}}

/* readable progress banner */
.ct-progress{padding:0;overflow:hidden;border:0;background:linear-gradient(120deg,#1f5348,#2f6b52 60%,#5b8d5f);color:#fff7e6;box-shadow:0 10px 26px rgba(31,83,72,.25)}
.ct-quest{display:flex;align-items:center;gap:22px;padding:24px 26px 16px;flex-wrap:wrap}
.ct-ring{position:relative;width:132px;height:132px;flex:none}.ct-ring svg{width:100%;height:100%}.rg-bg{fill:none;stroke:rgba(255,255,255,.22);stroke-width:12}.rg-fg{fill:none;stroke:#ffd777;stroke-width:12;stroke-linecap:round;transition:stroke-dashoffset .6s}
.ct-ring strong{position:absolute;inset:0;display:grid;place-items:center;font-size:40px;font-weight:900;color:#fff;line-height:1}.ct-ring strong small{font-size:18px;color:#ffe9b0;margin-left:2px;display:inline}
.ct-quest-main{flex:1;min-width:240px}.ct-quest-tag{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.16);padding:5px 14px;border-radius:99px;font-size:16px;font-weight:700;color:#ffe9b0}
.ct-progress .ct-quest-main h2{font-size:clamp(30px,4vw,42px);margin:10px 0 4px;color:#fff;line-height:1.1}.ct-quest-main h2 i{font-style:normal;font-size:.6em;color:#cfe3d2;font-weight:700}
.ct-nudge{margin:4px 0 12px;font-size:18px;font-weight:700;color:#fff7e6}
.ct-steps{list-style:none;margin:0;padding:0;display:flex;gap:6px}.ct-steps li{flex:1;height:12px;max-width:44px;border-radius:99px;background:rgba(255,255,255,.22)}.ct-steps li.on{background:#ffd777;box-shadow:0 0 8px rgba(255,215,119,.7)}
.ct-progress .ct-reward{margin:0;border-radius:0;background:rgba(0,0,0,.16);color:#fff7e6;font-size:17px;padding:14px 26px}.ct-progress .ct-reward b{color:#ffd777;font-size:18px}.ct-progress .ct-reward p{color:#d8ead9;font-size:15.5px;margin:0;flex-basis:100%}
.ct-progress .ct-muted{color:#d8ead9;font-size:15.5px;margin:0;padding:10px 26px}.ct-progress .ct-muted:last-child{padding-bottom:18px}
.ct-warm-buddy{position:relative;flex:none;border:0;background:#fff3d6;border-radius:50%;width:68px;height:68px;display:grid;place-items:center;cursor:pointer;transition:transform .2s}.ct-warm-buddy:hover{transform:rotate(-8deg) scale(1.06)}.ct-warm-buddy span{position:absolute;right:-4px;top:-4px;font-size:18px}.ct-warm p{font-size:19px;animation:ctq .4s}@keyframes ctq{from{opacity:0;transform:translateY(4px)}}
.ct-hop{position:relative;padding-top:40px;padding-bottom:36px;max-width:420px}.ct-hop .ct-steps{max-width:none}.ct-hop .ct-steps li{max-width:none}
.ct-hopper{position:absolute;top:0;transition:left .6s cubic-bezier(.3,1.4,.5,1);animation:ct-hop 1s ease-in-out infinite;pointer-events:none}
@keyframes ct-hop{0%,100%{transform:translateY(0)}45%{transform:translateY(-10px) rotate(-6deg)}}
.ct-stages{list-style:none;margin:0;padding:0}.ct-stages li{position:absolute;top:56px;transform:translateX(-50%);text-align:center;font-size:15.5px;color:#cfe3d2;white-space:nowrap}.ct-stages li:last-child{transform:translateX(-85%)}.ct-stages small{display:block;font-size:14.5px!important;color:inherit}.ct-stages .got{color:#ffd777;font-weight:800}
@media(prefers-reduced-motion:reduce){.ct-hopper{animation:none}}
.ct-reflow{display:flex;align-items:center;gap:10px;margin:8px 0 4px;padding:10px 14px;border-radius:14px;background:rgba(255,215,119,.28);border:2px solid #e8c15a;font-size:16px;font-weight:650}
.ct-moved{display:inline-block;margin:4px 0!important;padding:2px 10px;border-radius:99px;background:rgba(244,184,96,.25);color:#8a4f12;font-size:14px!important;font-weight:700}.ct-moved.done{background:rgba(67,133,104,.18);color:#2d6a50}
.ct-target-options{display:grid;gap:8px}
.ct-target-options [role=group]{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
@media(min-width:768px){
 .ct-main>.ct-card:not(.ct-progress){margin-inline:16px}
 .ct-progress .ct-search-summary{margin-inline:16px}
}
</style>
