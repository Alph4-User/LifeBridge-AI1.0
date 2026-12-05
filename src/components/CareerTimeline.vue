<script setup>
import PetFace from './PetFace.vue'
import {showCoinNotice} from '../lib/coin-notice.js'
import {computed,onMounted,onBeforeUnmount,ref} from 'vue'
const props=defineProps({profile:Object,embedded:Boolean})
defineEmits(['back','ask'])
const cities=['香港','深圳','广州','珠海','澳门','东莞','佛山','中山','惠州','江门','肇庆']
const industries=['互联网/科技','金融','制造/工程','咨询/专业服务','其他/未确定']
const jobTypes=['校园招聘','实习','社会招聘']
const career=String(props.profile?.targetCareer||props.profile?.career||'')
const defaultIndustry=/金融|银行|券商|保险|投资|资管|财务/.test(career)?'金融':/互联网|科技|软件|计算机|程序|产品|数据|IT/i.test(career)?'互联网/科技':/咨询|审计|法律/.test(career)?'咨询/专业服务':/制造|工程|机械|电子|供应链/.test(career)?'制造/工程':'其他/未确定'
const firstCity=cities.includes(props.profile?.work)?props.profile.work:cities.includes(props.profile?.home)?props.profile.home:'香港'
const selected=ref([firstCity,firstCity==='香港'?'深圳':'香港']),industry=ref(defaultIndustry),jobType=ref(props.profile?.stage==='港校应届毕业生'?'校园招聘':'社会招聘'),graduation=ref(''),target=ref('')
const plan=ref(null),progress=ref({}),loading=ref(true),busy=ref(false),saving=ref(false),error=ref(''),cityFilter=ref('全部')
const wallet=ref(null),rewardNotice=ref('')
let controller=null,sequence=0
async function loadWallet(){try{wallet.value=await request('/api/pet/wallet')}catch{wallet.value=null}}
const inputs=()=>({cities:[...selected.value],industry:industry.value,jobType:jobType.value,graduation:graduation.value,target:target.value.trim()})
const dirty=computed(()=>!!plan.value&&JSON.stringify(inputs())!==JSON.stringify(Object.fromEntries(Object.keys(inputs()).map(k=>[k,plan.value.settings[k]]))))
const doneCount=computed(()=>plan.value?.tasks.filter(t=>progress.value[t.id]).length||0)
const percent=computed(()=>plan.value?.tasks.length?Math.round(doneCount.value/plan.value.tasks.length*100):0)
const matching=e=>cityFilter.value==='全部'||e.city===cityFilter.value||e.city==='全部'
const timeline=computed(()=>[...(plan.value?.tasks||[]),...(plan.value?.evidence||[]).filter(e=>e.deadlineCandidate).map(e=>({...e,id:'e:'+e.id,kind:'deadline',detail:e.dateStatus}))].filter(matching).sort((a,b)=>a.date.localeCompare(b.date)))
const evidence=computed(()=>(plan.value?.evidence||[]).filter(matching))
const priority=computed(()=>(plan.value?.tasks||[]).filter(t=>plan.value.priorityIds.includes(t.id)&&!progress.value[t.id]))
const successful=computed(()=>plan.value?.providers.filter(p=>p.provider!=='zhida'&&['ok','empty'].includes(p.status)).length||0)
const failed=computed(()=>plan.value?.providers.filter(p=>p.status==='failed'||p.retryFailed).length||0)
const retrieved=computed(()=>plan.value?.providers.reduce((n,p)=>n+(p.retrieved||0),0)||0)
const matched=computed(()=>plan.value?.evidence.filter(e=>e.matchLevel!=='reference').length||0)
const references=computed(()=>plan.value?.evidence.filter(e=>e.matchLevel==='reference').length||0)
const providerNames={global:'全网资料',zhihu:'知乎经验',zhida:'智能优先级'}
function toggleCity(c){if(selected.value.includes(c)){if(selected.value.length>1)selected.value=selected.value.filter(x=>x!==c)}else if(selected.value.length<2)selected.value=[...selected.value,c];else selected.value=[selected.value[0],c]}
async function request(path,body,signal){
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const d=await r.json();if(!r.ok)throw Error(d.error||'服务暂时不可用');return d
}
function apply(data,restore=false){plan.value=data.plan;progress.value=data.progress||{};cityFilter.value='全部';if(restore&&data.plan){const s=data.plan.settings;selected.value=[...s.cities];industry.value=s.industry;jobType.value=s.jobType;graduation.value=s.graduation;target.value=s.target}}
onMounted(async()=>{loadWallet();const ctrl=new AbortController();controller=ctrl;try{apply(await request('/api/career/timeline',undefined,ctrl.signal),true)}catch(e){if(!ctrl.signal.aborted)error.value=e.message}finally{if(!ctrl.signal.aborted)loading.value=false;controller=null}})
async function generate(mode){if(loading.value||busy.value||saving.value)return;error.value='';busy.value=true;const id=++sequence,ctrl=new AbortController();controller=ctrl;
 try{const data=await request('/api/career/timeline',{...inputs(),mode},ctrl.signal);if(id===sequence)apply(data)}
 catch(e){if(id===sequence&&!ctrl.signal.aborted)error.value=e.message}
 finally{if(id===sequence){busy.value=false;controller=null}}
}
function cancel(){sequence++;controller?.abort();controller=null;busy.value=false}
async function complete(t,done){if(saving.value||busy.value||dirty.value)return;saving.value=true;error.value='';try{const r=await request('/api/career/progress',{id:t.id,done,generatedAt:plan.value.generatedAt});progress.value=r.progress;if(r.reward?.wallet){wallet.value=r.reward.wallet;rewardNotice.value=done?(r.reward.amount?'完成任务！+'+r.reward.amount+' 金币，已到账':r.reward.reason==='limit'?'任务已保存，今日4项奖励已领完':'任务已保存，不重复奖励'):'已取消完成状态，已发奖励不重复领取';showCoinNotice(r.reward,{label:done?'职业任务已完成':'任务状态已更新',cancelled:!done})}}catch(e){error.value=e.message}finally{saving.value=false}}
onBeforeUnmount(()=>{sequence++;controller?.abort()})
function windowWallet(){window.dispatchEvent(new CustomEvent('lifebridge-open-wallet'))}
const fmt=date=>date.slice(5).replace('-',' / ')
</script>
<template>
<section class="ct" aria-label="职业规划">
 <div v-if="!embedded" class="ct-top"><button class="secondary" @click="$emit('back')">← 返回决策助手</button><span>CAREER COMPASS</span></div>
 <div class="ct-hero"><div><p class="ct-kicker">CAREER COMPASS · 从决定到行动</p><h1>我的职业规划</h1><p>按你想做的工作和想去的城市，排好求职准备，盯住招聘时间。</p></div><div class="ct-orbit" aria-hidden="true"><PetFace happy/></div></div>
 <div class="ct-layout">
  <aside class="ct-card ct-settings">
   <h2>我的求职目标</h2><p v-if="profile" class="ct-muted">来自个人档案 · {{profile.stage||'职业探索'}} · {{career||'方向待定'}}</p>
   <fieldset :disabled="busy||saving||loading">
    <legend>就业城市（最多两个）</legend><div class="ct-chips"><button v-for="c in cities" :key="c" type="button" :aria-pressed="selected.includes(c)" @click="toggleCity(c)">{{c}}</button></div>
    <label>目标行业<select v-model="industry"><option v-for="i in industries" :key="i">{{i}}</option></select></label>
    <label>招聘类型<select v-model="jobType"><option v-for="j in jobTypes" :key="j">{{j}}</option></select></label>
    <label>毕业日期（可选）<input v-model="graduation" type="date"></label>
    <label>关注岗位 / 企业（可选）<input v-model="target" maxlength="50" placeholder="例如：产品经理、腾讯"></label>
    <p class="ct-muted">实时搜索只会发出城市、行业、招聘类型、毕业年份和你填的岗位或公司。别填姓名、电话这类个人信息。</p>
    <div class="ct-buttons"><button class="primary" @click="generate('live')">{{busy?'正在检索…':'联网搜一下再生成'}}</button><button class="secondary" @click="generate('offline')">只生成准备计划</button></div>
   </fieldset>
   <button v-if="busy" class="secondary" @click="cancel">取消检索</button>
   <p v-if="dirty" class="ct-muted">目标改了，要重新生成，存好的计划才会更新。</p>
  </aside>
  <div class="ct-main">
   <p v-if="loading" role="status">正在加载你的职业计划…</p>
   <p v-if="error" class="ct-error" role="alert">{{error}}。已有计划不受影响。</p>
   <div v-if="busy" class="ct-card" role="status"><strong>正在寻找招聘相关资料</strong><p>会分别搜你选的城市的公开资料和网友经验，再排出先做什么。没找到招聘公告，就不会编日期。</p></div>
   <div v-if="!plan&&!loading&&!busy" class="ct-card ct-empty"><div class="ct-symbol">↗</div><h2>下一站去哪，你说了算</h2><p>选好城市和行业，就能生成你的求职计划。也可以先不联网，把简历、面试和要盯的招聘排一排。</p></div>
   <template v-if="plan">
    <div class="ct-card ct-progress"><div class="ct-reward"><span>成长钱包 <b>{{wallet?.balance??"—"}} 金币</b></span><span>今日职业奖励 {{wallet?.today?.career?.used??"—"}} / 4</span><button class="secondary" @click="windowWallet()">查看钱包</button><p role="status">{{rewardNotice||"每项第一次完成 +1 金币，一天最多 4 项；反复勾不算。"}}</p></div>
     <div class="ct-between"><div><small>准备任务进度 · 已保存到账户</small><h2>{{doneCount}} / {{plan.tasks.length}} 项完成</h2></div><div class="ct-completion"><strong>{{percent}}%</strong><small>个人任务完成率</small></div></div>
     <div class="ct-bar" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100"><div :style="{width:percent+'%'}"></div></div>
     <p class="ct-muted">{{plan.settings.cities.join(' / ')}} · {{plan.settings.industry}} · {{plan.settings.jobType}} · 生成于 {{plan.settings.today}}</p>
     <p class="ct-muted">{{plan.notice}}</p>
     <div v-if="plan.mode==='live'" class="ct-search-summary" role="status"><div><strong>{{retrieved}}</strong><small>搜到的条数（含重复）</small></div><div><strong>{{matched}}</strong><small>匹配资料</small></div><div><strong>{{references}}</strong><small>待核对参考</small></div></div><p v-if="plan.mode==='live'" class="ct-muted">{{successful}} 组搜索已响应<span v-if="failed"> · 部分服务失败</span>。{{!successful?'搜索没成功，点开看看原因。':!retrieved?'搜索成功了，但没有结果。':!matched?'找到一些资料，但没有完全对得上的，可以看看参考。':'找到了相关资料，招聘日期还是要自己核对。'}}</p>
     <details v-if="plan.providers.length"><summary>查看检索结果状态</summary><div v-for="(p,i) in plan.providers" :key="i" class="ct-service"><span>{{p.city||''}} {{providerNames[p.provider]}}</span><span>{{p.status==='ok'?'已响应':p.status==='empty'?'无结果':p.status==='skipped'?'未调用':'失败'}}{{p.retrieved!==undefined?' · '+p.retrieved+' 条':''}}</span><small v-if="p.matched!==undefined">匹配 {{p.matched}} · 待核对 {{p.references||0}}</small><small v-if="p.error">{{p.error}}</small><small v-for="(a,j) in p.attempts||[]" :key="j">{{a.query}} — {{a.error||((a.retrieved||0)+' 条')}}</small></div></details>
    </div>
    <div v-if="priority.length" class="ct-card ct-priority"><small>先做这几件事 · {{plan.prioritySource}}</small><h2>近期优先事项</h2><div v-for="t in priority" :key="t.id" class="ct-priority-row"><span>{{t.title}}</span><span>{{t.date}}</span></div></div>
    <div class="ct-card">
     <div class="ct-between"><h2>求职行动日历</h2><span class="ct-muted">{{timeline.length}} 个节点</span></div>
     <div class="ct-chips"><button v-for="c in ['全部',...plan.settings.cities]" :key="c" :aria-pressed="cityFilter===c" @click="cityFilter=c">{{c}}</button></div>
     <p class="ct-muted">你的任务日期只是建议；公司摘要里的日期也不一定是截止日，点原文确认。</p>
     <ol class="ct-timeline">
      <li v-for="t in timeline" :key="t.id" :class="{completed:progress[t.id],candidate:t.kind==='deadline'}">
       <div class="ct-date"><b>{{fmt(t.date)}}</b><small>{{t.date.slice(0,4)}}</small></div>
       <article><div class="ct-tags"><span>{{t.city==='全部'?'通用任务':t.city}}</span><span>{{t.kind==='deadline'?'招聘日期待核实':'个人计划'}}</span></div><h3>{{t.title}}</h3><p>{{t.detail}}</p>
        <label v-if="t.kind==='personal'" class="ct-check"><input type="checkbox" :checked="!!progress[t.id]" :disabled="busy||saving||dirty" @change="complete(t,$event.target.checked)"> 标记完成</label>
        <template v-else><blockquote>{{t.quote}}</blockquote><a :href="t.url" target="_blank" rel="noopener noreferrer">核对企业原文 ↗</a></template>
       </article>
      </li>
     </ol>
    </div>
    <div v-if="plan.mode==='live'" class="ct-card"><h2>招聘资料与经验</h2><p class="ct-muted">这里只放这次搜到的资料。往年的日期、非官方说法、没写清是哪一届的，都不能当成确定的申请时间。</p><p v-if="!evidence.length" class="ct-muted">没找到合适的资料，可以改改目标或者等会儿再试。准备计划照样能用。</p>
     <article v-for="e in evidence" :key="e.id" class="ct-evidence"><small>{{e.matchLevel==='reference'?'检索方向：':''}}{{e.city}} · {{e.category}}</small><h3>{{e.title}}</h3><p v-if="e.matchNote" class="ct-muted">{{e.matchNote}}</p><p v-if="e.date">{{e.date}} · {{e.dateStatus}}</p><details v-if="e.quote"><summary>查看摘要依据</summary><blockquote>{{e.quote}}</blockquote></details><a :href="e.url" target="_blank" rel="noopener noreferrer">查看原文 ↗</a></article>
    </div>
    <div class="ct-card ct-next"><h2>还有想问的？</h2><p>求职时碰到具体问题，可以直接问职业顾问。</p><button class="secondary" @click="$emit('ask','我计划在'+plan.settings.cities.join('或')+'寻找'+plan.settings.industry+'的'+plan.settings.jobType+'机会，请结合我的背景建议下一步准备。')">继续问 AI ↗</button></div>
   </template>
  </div>
 </div>
</section>
</template>
<style scoped>
.ct{max-width:1160px;margin:0 auto 48px;color:var(--ink,#243630)}.ct-top,.ct-between,.ct-priority-row,.ct-service{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.ct-top span,.ct-kicker{font-size:11px;letter-spacing:.12em;font-weight:750;color:var(--muted,#66766a)}.ct-hero{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:clamp(22px,4vw,44px);background:#1f5348;color:#f7f5e8;border-radius:22px;margin:16px 0 24px;overflow:hidden}.ct-hero h1{margin:8px 0;font-size:clamp(29px,4.5vw,48px);line-height:1.15;letter-spacing:-.045em}.ct-hero p{margin:7px 0;color:#d6e7d8}.ct-orbit{font-size:clamp(56px,11vw,126px);color:#d3c38d;line-height:1}.ct-layout{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:20px;align-items:start}.ct-main{display:grid;gap:16px;min-width:0}.ct-card{background:var(--surface,#fff);border:1px solid var(--line,#d5ded5);border-radius:17px;padding:clamp(16px,2.5vw,24px);min-width:0}.ct-card h2{margin:0 0 8px;font-size:20px;letter-spacing:-.025em}.ct-card h3{margin:7px 0;font-size:16px}.ct-muted,.ct-card small{color:var(--muted,#66766a);font-size:12px;line-height:1.6}.ct-settings fieldset{border:0;margin:0;padding:0;min-width:0}.ct-settings legend{font-size:13px;font-weight:650;margin:16px 0 8px}.ct-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px}.ct-chips button{background:var(--paper,#f5f5ef);color:var(--ink,#243630);border:1px solid var(--line,#d5ded5);border-radius:30px;padding:7px 11px;font:inherit;font-size:12px;cursor:pointer}.ct-chips button[aria-pressed=true]{background:#245c4d;color:#fff;border-color:#245c4d}.ct-settings label{display:grid;gap:5px;margin:14px 0;font-weight:600;font-size:13px}.ct-settings input,.ct-settings select{width:100%;box-sizing:border-box;padding:9px 10px;color:var(--ink,#243630);background:var(--paper,#f5f5ef);border:1px solid var(--line,#d5ded5);border-radius:9px;font:inherit}.ct-buttons{display:grid;gap:8px}.ct-buttons button{width:100%}.ct-empty{padding:45px 22px;text-align:center}.ct-symbol{font-size:36px;color:#438568}.ct-progress h2{font-size:26px}.ct-progress strong{font-size:30px;color:var(--accent,#438568)}.ct-bar{height:8px;border-radius:8px;background:var(--paper,#e4e9df);overflow:hidden;margin:16px 0}.ct-bar div{height:100%;background:#438568;border-radius:8px}.ct-priority{border-left:4px solid #b4a16d}.ct-priority-row,.ct-service{padding:9px 0;border-bottom:1px solid var(--line,#d5ded5);font-size:13px}.ct-priority-row span:last-child{font-variant-numeric:tabular-nums;color:var(--muted,#66766a)}.ct-timeline{list-style:none;padding:0;margin:16px 0 0}.ct-timeline li{display:grid;grid-template-columns:64px minmax(0,1fr);gap:16px;position:relative;padding:0 0 18px}.ct-timeline li:last-child{padding-bottom:0}.ct-date{display:flex;flex-direction:column;font-size:14px;font-variant-numeric:tabular-nums;color:var(--ink,#243630);padding-top:14px}.ct-timeline article{border-left:2px solid #8ab49e;background:var(--paper,#f5f5ef);border-radius:0 10px 10px 0;padding:14px;overflow-wrap:anywhere}.ct-timeline .candidate article{border-left-color:#c99f54}.ct-timeline .completed article{opacity:.73}.ct-tags{display:flex;gap:5px;flex-wrap:wrap}.ct-tags span{font-size:11px;color:var(--muted,#66766a);border:1px solid var(--line,#d5ded5);border-radius:15px;padding:3px 7px}.ct-timeline p,.ct-evidence p{margin:6px 0;font-size:14px}.ct-check{display:flex;align-items:center;gap:6px;font-size:13px;margin-top:10px}.ct-check input{width:auto;accent-color:#438568}.ct-evidence{border-top:1px solid var(--line,#d5ded5);padding:15px 0;overflow-wrap:anywhere}.ct summary{cursor:pointer;color:var(--muted,#66766a);font-size:13px}.ct a{color:var(--ink,#245c4d);text-decoration:underline;font-size:13px;display:inline-block;margin-top:8px}.ct blockquote{font-size:13px;border-left:2px solid var(--line,#d5ded5);margin:8px 0;padding:8px 10px;white-space:pre-wrap;overflow-wrap:anywhere}.ct-error{padding:12px;background:var(--paper,#f5f5ef);color:#b94b40;border-radius:10px}.ct-next p{margin:6px 0 14px}@media(max-width:820px){.ct-layout{grid-template-columns:1fr}.ct-orbit{font-size:56px}.ct-settings{position:static}.ct-timeline li{grid-template-columns:50px minmax(0,1fr);gap:8px}.ct-top span{font-size:10px}}@media(prefers-reduced-motion:reduce){.ct *{scroll-behavior:auto}}
.ct{margin-top:32px}.ct-hero{height:auto;min-height:160px;align-items:center;flex-wrap:nowrap}.ct-hero>div:first-child{min-width:0}.ct-orbit{flex:none}.ct-settings legend{float:none;width:100%;padding:0}.ct-settings label{display:flex;flex-direction:column;align-items:stretch;gap:4px}.ct-settings input,.ct-settings select{margin:0;max-width:100%;min-width:0}.ct-date{white-space:nowrap;line-height:1.4;align-items:flex-start}.ct-timeline li{align-items:start;grid-template-columns:76px minmax(0,1fr)}.ct-check{justify-content:flex-start;line-height:1.5}.ct-check input{margin:0;flex:none}.ct-completion{display:grid;text-align:right;line-height:1.3}.ct-search-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}.ct-search-summary>div{padding:10px;background:var(--paper);border-radius:9px;display:grid;gap:3px;min-width:0}.ct-search-summary strong{font-size:23px}.ct-search-summary small{overflow-wrap:anywhere}.ct-service{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}.ct-service small{grid-column:1/-1;overflow-wrap:anywhere}.ct-priority-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}.ct-priority-row span:last-child{white-space:nowrap}@media(max-width:480px){.ct-hero{min-height:0;padding:20px}.ct-orbit{font-size:36px}.ct-timeline li{grid-template-columns:60px minmax(0,1fr);gap:7px}.ct-date{font-size:12px}.ct-search-summary{gap:4px}.ct-search-summary>div{padding:7px}.ct-search-summary strong{font-size:19px}}
.ct-reward{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px;margin-bottom:16px;border:1px solid var(--line);border-radius:10px;background:var(--paper);font-size:13px}.ct-reward p{width:100%;margin:0;color:var(--muted)}.ct-reward b{color:#5279a6}.ct-orbit{width:clamp(72px,11vw,130px)}
.ct-orbit :deep(.pet-face){width:100%}
</style>
