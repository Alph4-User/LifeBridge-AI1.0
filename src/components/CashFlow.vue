<script setup>
import {accountFetch} from '../lib/account-fetch.js';

import {computed,onMounted,reactive,ref} from 'vue'
import {PRESETS,FREQUENCIES,habitPresetIndex,habitPresetItem,monthPresetItem} from '../ledger.mjs'
import EventIcon from './EventIcon.vue'
import {simulateYear,simulateRuns} from '../life-sim.mjs'
import {assumptionLines} from '../sim-params.mjs'
import {simState,simParams,loadSimParams,simulationStart} from '../lib/sim-store.js'
import {fmt} from '../api.js'
import {simulationMonth} from '../sim-calendar.mjs'

// One realistic year for a single path. Everything the user can change lives in
// "我的账本" (Simulator), so this view only shows what that year looks like.
const props=defineProps({result:Object,busy:Boolean,error:String,context:Object,inline:Boolean})
const emit=defineEmits(['back','add-item','remove-item','update-item','move-item'])
const money=value=>(value<0?'−':'')+'¥'+fmt(Math.abs(value))
const axis=v=>Math.abs(v)>=10000?(v/10000).toLocaleString('zh-CN',{maximumFractionDigits:1})+'万':Math.round(v).toLocaleString('zh-CN')

function chart(rows,key,extra=[]){
 const values=rows.map(r=>r[key]),lo=Math.min(0,...values,...extra),hi=Math.max(0,...values,...extra),span=hi-lo||1;
 const y=v=>20+(hi-v)/span*128,x=i=>62+i*37;
 return {zero:y(0),y,x,points:values.map((v,i)=>({x:x(i),y:y(v),v})),ticks:Array.from({length:5},(_,i)=>({value:lo+(hi-lo)*i/4,y:y(lo+(hi-lo)*i/4)})).filter((t,i)=>hi!==lo||i===0)};
}

// The numbers come from the backend (/api/sim-params); see lib/sim-store.js.
const entries=computed(()=>simState.entries),asOf=computed(()=>simState.asOf),served=computed(()=>simState.served),params=simParams
onMounted(loadSimParams)
const assumptions=computed(()=>assumptionLines(params.value))
const STATUS={sourced:'公布数据',rule:'规则 / 惯例',assumed:'我们的设定',ref:'仅对照，未用'}
const valueText=e=>e.display?e.display:Array.isArray(e.value)?e.value.join('–')+' 倍':/Months$|^hk\.moving$|^sz\.moving$/.test(e.id)?e.value+(e.id.endsWith('moving')?' 个月房租':' 个月'):(e.value*100).toFixed(1).replace(/\.0$/,'')+'%'
const checks=ref({}),checking=ref(false),checkError=ref(''),checkedAt=ref('')
const CHECK={confirmed:'已联网确认',not_found:'没搜到原文',error:'核对失败'}
async function verifyOnline(){checking.value=true;checkError.value='';try{const r=await accountFetch('/api/sim-params/verify',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'核对失败');checks.value=Object.fromEntries(d.results.map(x=>[x.id,x]));checkedAt.value=d.checkedAt}catch(e){checkError.value=e.message||'核对失败'}finally{checking.value=false}}
const horizon=ref(0),HORIZONS=[0,1,2]
const dateForMonth=cal=>simulationMonth(simulationStart,horizon.value*12+(cal-simulationStart.start+12)%12).yearMonth
const needsDate=it=>it.freq==='once'&&!it.yearMonth
const simAll=computed(()=>props.result?simulateYear({path:props.result.id,salary:0,rent:0,living:0,hkTax:0,moving:false,...(props.context||{}),monthly:props.result.monthly-(props.context?.ledgerNet||0),baseline:props.result.monthly},{...simulationStart,params:params.value,years:3}):[])
const sim=computed(()=>simAll.value.slice(horizon.value*12,horizon.value*12+12).map((r,i)=>({...r,month:i+1})))
const yearEnds=computed(()=>HORIZONS.map(h=>simAll.value[h*12+11]).filter(Boolean))
// Three concrete years drawn from the same 400 simulated ones: someone gets the bonus, someone has a
// jobless stretch, someone's raise comes late. They show how a single real year bends; the band and the
// median line summarise all 400.
const sampleSet=ref(0)
const simCtx=()=>({path:props.result.id,salary:0,rent:0,living:0,hkTax:0,moving:false,...(props.context||{}),monthly:props.result.monthly-(props.context?.ledgerNet||0),baseline:props.result.monthly})
const rawAll=computed(()=>props.result?simulateRuns(simCtx(),{runs:400,...simulationStart,params:params.value,years:3}):null)
const rawRuns=computed(()=>{const a=rawAll.value;if(!a)return null;const o=horizon.value*12,cut=x=>x.slice(o,o+12);return {months:cut(a.months),typical:cut(a.typical),totals:cut(a.totals),nets:cut(a.nets),marks:cut(a.marks)}})
const sampleRuns=computed(()=>{
 const raw=rawRuns.value;if(!raw)return []
 return [0,1,2].map(k=>{
  const run=(sampleSet.value*3+k)*131%400,totals=raw.totals.map(m=>m[run])
  return {totals,months:raw.months.map((cal,i)=>({cal,net:raw.nets[i][run],kinds:[...new Set([...(raw.typical[i].filter(e=>e.kind&&!e.bonus&&!e.raise).map(e=>e.kind)),...raw.marks[i][run]])],items:[...raw.typical[i].filter(e=>(e.kind||e.own)&&!e.bonus&&!e.raise).map(e=>({kind:e.kind||'own',name:e.name,amount:e.amount,freq:e.freq,source:e.source})),...raw.marks[i][run].map(k=>({kind:k,name:''}))].filter((x,j,a)=>x.kind==='own'||a.findIndex(y=>y.kind===x.kind&&y.name===x.name)===j)}))}
 })
})
const samples=computed(()=>sampleRuns.value.map(r=>r.totals))
// ---- picture view: icons instead of paragraphs ----
const KIND={tax:{icon:'tax',label:'交税'},move:{icon:'home',label:'搬家'},bonus:{icon:'bonus',label:'花红'},raise:{icon:'raise',label:'加薪'},jobless:{icon:'moon',label:'待业'},own:{icon:'bag',label:'我的开销'}}
const OWN_ICONS=[[/稿|写作|创作|歌|视频|博客/,'write'],[/游戏|充值|氪/,'game'],[/会员|订阅/,'sub'],[/投资|理财|定投|基金|股票|炒股/,'invest'],[/旅|机票|航班|出游|度假/,'plane'],[/学费|考试|培训|课程|考研|雅思|托福|留学|报班|考证/,'study'],[/医|药|牙|体检|看病/,'med'],[/结婚|婚|戒指/,'ring'],[/车|驾|油费|保养/,'car'],[/手机|电脑|平板|相机|数码/,'phone'],[/装修|家具|家电|沙发|床/,'home'],[/家里|家人|赡养|探亲|父母/,'heart'],[/租|押金|房/,'home'],[/礼|红包|份子|生日/,'gift'],[/保险|社保|公积金/,'shield'],[/宠物|猫|狗/,'paw'],[/兼职|收入|副业|退税|奖/,'coin'],[/购物|买|衣|包/,'bag']]
function iconOf(it){if(it.kind!=='own')return KIND[it.kind]?.icon||'spark';for(const [re,ic] of OWN_ICONS)if(re.test(it.name))return ic;return KIND.own.icon}
function labelOf(it){return it.kind==='own'&&it.name?it.name:(KIND[it.kind]?.label||'')}
// What the person wants to see: every kind of event, and their own markers, can be switched off or added.
// Kept in this browser only (try/catch: storage can be unavailable).
const PREF_KEY='lifebridge.theatre.v1'
function loadPref(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||'{}')}catch{return {}}}
const pref0=loadPref()
const hiddenKinds=ref(Array.isArray(pref0.hidden)?pref0.hidden:[])
const theatreOff=ref(!!pref0.off)
function savePref(){try{localStorage.setItem(PREF_KEY,JSON.stringify({hidden:hiddenKinds.value,off:theatreOff.value}))}catch{}}
function toggleKind(k){hiddenKinds.value=hiddenKinds.value.includes(k)?hiddenKinds.value.filter(x=>x!==k):[...hiddenKinds.value,k];savePref()}
function toggleTheatre(){theatreOff.value=!theatreOff.value;savePref()}
// Habits (shopping, top-ups, investing, side income, writing, songs…) go into the real ledger, so they change the simulated money.
const monthTrack=ref(null),pickerTrack=ref(null)
const slide=(el,dir)=>el?.scrollBy({left:dir*Math.max(240,el.clientWidth*.8),behavior:'smooth'})
const ledgerItems=computed(()=>props.context?.items||[])
const presetItem=p=>habitPresetIndex(ledgerItems.value,p)
const presetOn=p=>presetItem(p)>=0
const overMonth=ref(0),menuMonth=ref(0),dragNote=ref('')
const pathNames={hk:'留港工作生活',sz:'深圳工作生活',cross:'跨境通勤'}
const signedMoney=amount=>(amount<0?'−':'+')+'¥'+fmt(Math.abs(amount))
const itemMoney=it=>signedMoney(it.kind==='expense'?-it.amount:it.amount)
function scope(it){
  const frequency=it.freq==='once'?(it.yearMonth?it.yearMonth+' 一次':'待确认年月'+(it.month?'（原填 '+it.month+' 月）':'')):FREQUENCIES[it.freq]?.label
  return frequency+' · '+(new Set(it.paths).size===3?'三条路径':it.paths.map(id=>pathNames[id]).join('、'))
}
function addPreset(item,note){
  if(ledgerItems.value.length>=60){dragNote.value='账本最多保存 60 笔，请先删除一笔';return}
  emit('add-item',item)
  dragNote.value=note
}
function dragPreset(e,p){e.dataTransfer?.setData('text/plain','p:'+p.name);if(e.dataTransfer)e.dataTransfer.effectAllowed='copyMove'}
let draggedItem
function dragMine(e,it){
  draggedItem=ledgerItems.value[it.i]
  e.dataTransfer?.setData('text/plain','i:'+it.i)
  if(e.dataTransfer)e.dataTransfer.effectAllowed='move'
}
function dropOn(e,cal){
  overMonth.value=0
  const t=e.dataTransfer?.getData('text/plain')||''
  if(t.startsWith('p:')){
    const p=PRESETS.find(x=>x.name===t.slice(2))
    if(p)placePreset(p,cal)
  }else if(t.startsWith('i:')&&draggedItem){
    const it=myItems.value.find(x=>ledgerItems.value[x.i]===draggedItem)
    if(it)moveMine(it,cal)
  }
  draggedItem=undefined
}
function placePreset(p,cal){
  menuMonth.value=0
  const path=props.result.id
  const date=dateForMonth(cal)
  const item=monthPresetItem(ledgerItems.value,p,path,date,(monthly,amount)=>
    window.confirm('已有每月 ¥'+fmt(monthly)+'，'+date+' 再加一次 ¥'+fmt(amount)+'？'))
  if(!item){dragNote.value='已取消，本月金额未变';return}
  addPreset(item,'已加入'+pathNames[path]+' · '+date+' 一次 · '+itemMoney(item))
}
function moveMine(it,cal){
  if(it.freq==='monthly'){dragNote.value='「'+it.name+'」是每月的，不用挪';return}
  const date=dateForMonth(cal)
  if(needsDate(it)&&!window.confirm('将旧账本中的「'+it.name+'」指定为 '+date+' 的一次性记录？'))return
  setItemDate(it,date)
}
function setItemDate(it,date){
  emit('move-item',it.i,date)
  dragNote.value='「'+it.name+'」已设为 '+(it.freq==='once'?date:Number(date.slice(5))+' 月')
}
function togglePreset(p){
  const at=presetItem(p)
  if(at>=0){emit('remove-item',at);dragNote.value='已从三条路径移除 · '+p.name;return}
  const frequency=p.freq==='monthly'?'/月':p.freq==='quarterly'?'/季':' 一次'
  const item=habitPresetItem(ledgerItems.value,p,(existing,amount)=>
    window.confirm('三条路径已有「'+p.name+'」'+FREQUENCIES[p.freq].label+'合计 ¥'+existing.toLocaleString('zh-CN',{maximumFractionDigits:20})+'，要额外新增一笔 ¥'+fmt(amount)+' 吗？'),p.freq==='once'?dateForMonth(p.month):undefined)
  if(!item){dragNote.value='已取消，账本金额未变';return}
  addPreset(item,'已加入三条路径 · '+p.name+' '+(p.kind==='income'?'+':'')+'¥'+fmt(p.amount)+frequency)
}
const stepOf=a=>a>=10000?2000:a>=3000?1000:a>=1000?500:100
const showHabitForm=ref(false)
const draft=reactive({kind:'expense',name:'',amount:1000,freq:'monthly',month:new Date().getMonth()+1})
const FREQ_LIST=Object.entries(FREQUENCIES).map(([k,v])=>({k,label:v.label}))
function usePreset(p){draft.kind=p.kind;draft.name=p.name;draft.amount=p.amount;draft.freq=p.freq;if(p.month)draft.month=p.month}
const draftOk=computed(()=>draft.name.trim().length>0&&Number(draft.amount)>0&&Number(draft.amount)<=1e8)
function addHabit(){if(!draftOk.value)return;const item={name:draft.name.trim().slice(0,20),kind:draft.kind,amount:Math.round(Number(draft.amount)),freq:draft.freq,paths:['hk','sz','cross']};if(draft.freq==='once')item.yearMonth=dateForMonth(draft.month);else if(draft.freq!=='monthly')item.month=Number(draft.month);emit('add-item',item);draft.name=''}
const myItems=computed(()=>(props.context?.items||[]).map((it,i)=>({...it,i,icon:iconOf({kind:'own',name:it.name}),times:scope(it)})))
function visibleItems(m){
  return m.items.filter(it=>!hiddenKinds.value.includes(it.kind)).map(it=>({
    icon:iconOf(it),label:labelOf(it),k:it.kind,amount:it.amount,
    frequency:it.freq==='once'?(it.source==='theatre-month'?'本月额外':'一次性'):FREQUENCIES[it.freq]?.label
  }))
}
const showSamples=ref(true),showFlat=ref(false)
const midLow=computed(()=>{const r=sim.value;if(!r.length)return null;let b=r[0];for(const x of r)if(x.mid<b.mid)b=x;return b.mid<(r[11]?.mid??0)*0.85||b.mid<0?b:null})
const pickYear=ref(0)
const year=computed(()=>sampleRuns.value[pickYear.value])
const budget=computed(()=>props.result?.monthly||0)
function barH(m){const b=budget.value||1;return Math.max(6,Math.min(100,Math.round(m.net/(b*1.6)*100)))}
function tone(m){return m.kinds.includes('jobless')||m.net<0?'bad':m.net>=budget.value*1.3?'great':'ok'}
const shortMoney=v=>(v<0?'−':'+')+(Math.abs(v)>=10000?(Math.abs(v)/10000).toFixed(1)+'万':Math.round(Math.abs(v)/100)/10+'k')
const yearSummary=computed(()=>{
 const y=year.value;if(!y)return null
 let low={v:Infinity,m:0};y.totals.forEach((v,i)=>{if(v<low.v)low={v,m:y.months[i].cal}})
 return {end:y.totals[11],low,jobless:y.months.filter(m=>m.kinds.includes('jobless')).length}
})
const jobPct=computed(()=>{const raw=rawRuns.value;if(!raw)return 0;let n=0;for(let r=0;r<400;r++)if(raw.marks.some(m=>m[r].includes('jobless')))n++;return Math.round(n/400*100)})
const simMonth=ref(1)
const simFocus=computed(()=>sim.value[simMonth.value-1])
const simChart=computed(()=>chart([{mid:0},...sim.value],'mid',[...sim.value.flatMap(r=>[r.low,r.high,r.baseline]),...samples.value.flat()]))
const simLine=key=>['62,'+simChart.value.zero,...sim.value.map(r=>simChart.value.x(r.month)+','+simChart.value.y(r[key]))].join(' ')
const samplePoints=path=>['62,'+simChart.value.zero,...path.map((v,i)=>simChart.value.x(i+1)+','+simChart.value.y(v))].join(' ')
const simBand=computed(()=>simLine('high')+' '+sim.value.slice().reverse().map(r=>simChart.value.x(r.month)+','+simChart.value.y(r.low)).join(' ')+' 62,'+simChart.value.zero)
const simNets=computed(()=>chart(sim.value,'net'))
const simEvents=computed(()=>sim.value.flatMap(r=>r.events.map(e=>({...e,month:r.month,cal:r.cal}))))
const chips=computed(()=>{
 const out=[],ev=simEvents.value,by=k=>ev.filter(e=>e.kind===k)
 if(by('tax').length)out.push({k:'tax',text:by('tax').map(e=>e.cal+'月').join('、')})
 const bo=by('bonus')[0];if(bo)out.push({k:'bonus',text:bo.cal+'月 · '+Math.round((bo.chance??1)*100)+'% 有'})
 const ra=by('raise')[0];if(ra)out.push({k:'raise',text:ra.cal+'月 · '+Math.round((ra.chance??1)*100)+'% 有'})
 if(by('move').length)out.push({k:'move',text:by('move')[0].cal+'月'})
 if(ev.some(e=>e.kind==='own'))out.push({k:'own',text:'已计入'})
 if(sim.value.length&&jobPct.value>0)out.push({k:'jobless',text:'约 '+jobPct.value+'% 的年份会碰到'})
 return out
})
const yearLabel=m=>m+'月'
</script>

<template>
  <div class="panel cash-flow" :aria-busy="busy">
    <button v-if="!inline" type="button" class="secondary" @click="emit('back')">返回三种生活的账单</button>
    <h2 id="cash-flow-title" tabindex="-1">{{result?.name}} · 接下来这一年</h2>
    <p>从下个月开始，按你的预算和这一年会碰到的事推演 · 人民币</p>
    <p v-if="busy" class="note" role="status">预算改了，正在重新算…</p>
    <p v-else-if="error" class="error" role="alert">{{error}}</p>
    <template v-else-if="result">
      <section class="cf-overview" aria-label="真实一年的存款走势">
        <div class="cf-heading"><div><small>A REAL YEAR / 真实的一年</small><h3>{{horizon===0?'未来 12 个月累计存款':'第 '+(horizon+1)+' 年末累计存款'}}</h3><div class="cf-horizon" role="tablist" aria-label="看第几年"><button v-for="h in HORIZONS" :key="h" type="button" role="tab" :aria-selected="horizon===h" :class="{on:horizon===h}" @click="horizon=h;simMonth=1;menuMonth=0"><b>第 {{h+1}} 年</b><small v-if="yearEnds[h]">年末约 {{shortMoney(yearEnds[h].mid)}}</small></button></div><p v-if="horizon" class="cf-lead">从这一年开始，累计里已经包含前面几年的结余；一次性的花销（比如搬家、学费）只算在发生的那一年，加薪会保留下来。</p><p class="cf-lead">图里的线 = 到每个月为止，扣掉所有开销后，你一共能攒下多少钱。线越往上越好，掉到 0 以下说明在倒贴。</p></div></div>
        <ul class="cf-chips" aria-label="这一年会遇到的事"><li v-for="c in chips" :key="c.k" :class="'k-'+c.k"><EventIcon :name="KIND[c.k].icon" :size="26"/><b>{{KIND[c.k].label}}</b><small>{{c.text}}</small></li></ul>
        <div class="cf-scenario-results"><div><small>顺利的话</small><b class="cf-optimistic">{{money(sim[11].high)}}</b></div><div><small>一般情况</small><b>{{money(sim[11].mid)}}</b></div><div><small>不太顺的话</small><b class="cf-conservative">{{money(sim[11].low)}}</b></div></div>
        <svg class="cf-chart cf-forecast" viewBox="0 0 610 212" role="img" :aria-label="'一年累计存款：一般情况 '+money(sim[11].mid)+'，范围 '+money(sim[11].low)+' 到 '+money(sim[11].high)">
          <g v-for="(t,i) in simChart.ticks" :key="i"><line x1="62" x2="506" :y1="t.y" :y2="t.y" class="cf-grid"/><text x="54" :y="t.y+4" text-anchor="end">{{axis(t.value)}}</text></g>
          <text x="4" y="12" class="cf-axis-title">累计存款（元）</text>
          <polygon :points="simBand" class="cf-band"/>
          <line x1="62" x2="506" :y1="simChart.zero" :y2="simChart.zero" class="cf-zero"/>
          <template v-if="showSamples"><polyline v-for="(path,i) in samples" :key="'s'+sampleSet+'-'+i" :points="samplePoints(path)" :class="['cf-sample cf-sample-'+i,{'cf-sample-dim':i!==pickYear}]"/></template>
          <polyline v-if="showFlat" :points="simLine('baseline')" class="cf-bound cf-flat"/>
          <polyline :points="simLine('high')" class="cf-bound cf-high"/>
          <polyline :points="simLine('low')" class="cf-bound cf-low"/>
          <polyline :points="simLine('mid')" class="cf-line"/>
          <g class="cf-end-labels" aria-hidden="true">
            <text :x="512" :y="simChart.y(sim[11].high)+4" class="cf-optimistic">顺利 {{axis(sim[11].high)}}</text>
            <text :x="512" :y="Math.min(Math.max(simChart.y(sim[11].mid)+4,simChart.y(sim[11].high)+16),simChart.y(sim[11].low)-8)" class="cf-end-mid">一般 {{axis(sim[11].mid)}}</text>
            <text :x="512" :y="simChart.y(sim[11].low)+4" class="cf-conservative">不顺 {{axis(sim[11].low)}}</text>
          </g>
          <g v-if="midLow" aria-hidden="true"><circle :cx="simChart.x(midLow.month)" :cy="simChart.y(midLow.mid)" r="5" class="cf-low-ring"/><text :x="simChart.x(midLow.month)" :y="simChart.y(midLow.mid)+18" text-anchor="middle" class="cf-low-text">最紧的时候</text></g>
          <line :x1="simChart.x(simMonth)" :x2="simChart.x(simMonth)" y1="20" y2="148" class="cf-focus-line"/>
          <g v-for="row in sim" :key="row.month">
            <circle :cx="simChart.x(row.month)" :cy="simChart.y(row.mid)" :r="row.month===simMonth?4.5:(row.events.length?3.2:2)" :class="['cf-dot',{'cf-dot-event':row.events.length}]"/>
            <text v-if="row.events.length" :x="simChart.x(row.month)" :y="simChart.y(row.mid)-9" text-anchor="middle" :class="row.events[0].amount<0?'cf-down':'cf-up'" class="cf-event-mark">{{row.events[0].amount<0?'▼':'▲'}}</text>
            <rect :x="simChart.x(row.month)-17" y="20" width="34" height="128" fill="transparent" class="cf-hit" @click="simMonth=row.month" @pointerenter="simMonth=row.month"><title>{{yearLabel(row.cal)}}：一般情况累计 {{money(row.mid)}}{{row.events.length?'（'+row.events.map(e=>e.name).join('、')+'）':''}}</title></rect>
            <text :x="simChart.x(row.month)" y="166" text-anchor="middle">{{yearLabel(row.cal)}}</text>
          </g>
        </svg>
        <ul class="cf-legend2" aria-label="图例：每条线是什么意思">
          <li><svg viewBox="0 0 28 10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" class="cf-line"/></svg><b>一般情况</b>：把每月收入、开销、花红、交税都算进去，最可能的走势</li>
          <li><svg viewBox="0 0 28 10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" class="cf-high"/></svg><b class="cf-optimistic">顺利</b>：运气好（比如拿到花红、没有待业）的上限</li>
          <li><svg viewBox="0 0 28 10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" class="cf-low"/></svg><b class="cf-conservative">不顺</b>：运气差（比如没花红、待业几个月）的下限</li>
          <li><svg viewBox="0 0 28 10" aria-hidden="true"><rect x="0" y="1" width="28" height="8" class="cf-band-key"/></svg><b>浅色带</b>：大部分情况会落在这个范围里</li>
          <li><b class="cf-down">▼</b> / <b class="cf-up">▲</b> 这个月有大额支出（交税、搬家）/ 有进账（花红、加薪），鼠标放上去看详情</li>
        </ul>
        <div class="cf-toggles"><label><input type="checkbox" v-model="showSamples"> 显示“随机抽的三种一年”（颜色对应下面小剧场）</label><label><input type="checkbox" v-model="showFlat"> 显示“只按每月预算算”的虚线</label><button type="button" class="secondary cf-redraw" @click="sampleSet++">再抽三种</button></div>
        <section v-if="year" class="cf-theatre" aria-label="一年小剧场">
          <div class="cf-theatre-head"><h4>一年小剧场</h4><div class="cf-years" role="tablist"><button v-for="n in 3" :key="n" type="button" role="tab" :aria-selected="pickYear===n-1" :class="'y'+(n-1)" @click="pickYear=n-1">第 {{n}} 种一年</button></div><button type="button" class="secondary cf-hide" @click="toggleTheatre">{{theatreOff?'展开':'收起'}}</button></div>
          <template v-if="!theatreOff">
          <section class="cf-picker" aria-label="加进这一年的事"><div class="cf-picker-head"><b>往这一年里加点你的生活</b><small>点上方卡片，按标注频率加入三条路径。只想加某个月？拖到该月，或点月份上的「＋」。</small><span class="cf-arrows"><button type="button" aria-label="向左滑" @click="slide(pickerTrack,-1)">‹</button><button type="button" aria-label="向右滑" @click="slide(pickerTrack,1)">›</button></span></div>
          <ul ref="pickerTrack" class="cf-picker-track"><li v-for="p in PRESETS" :key="p.name"><button type="button" draggable="true" :class="[p.kind,{on:presetOn(p)}]" :aria-pressed="presetOn(p)" title="点一下直接加入；也可以拖到下面某个月份" @dragstart="dragPreset($event,p)" @click="togglePreset(p)"><EventIcon :name="iconOf({kind:'own',name:p.name})" :size="46"/><b>{{p.name}}</b><small>{{p.kind==='income'?'+':'−'}}{{p.amount}}{{p.freq==='monthly'?' /月':p.freq==='quarterly'?' /季':' 一次'}}</small><span class="cf-tick" aria-hidden="true">{{presetOn(p)?'✓':'＋'}}</span></button></li><li><button type="button" class="cf-own" @click="showHabitForm=!showHabitForm"><EventIcon name="spark" :size="46"/><b>自己写</b><small>名字、金额都能填</small></button></li></ul>
          <form v-if="showHabitForm" class="cf-mark-form" @submit.prevent="addHabit"><select v-model="draft.kind" aria-label="花钱还是进账"><option value="expense">花钱</option><option value="income">进账</option></select><input v-model="draft.name" maxlength="20" placeholder="比如：写歌收入 / 健身" aria-label="名称"><label class="cf-amt">¥<input v-model.number="draft.amount" type="number" min="1" max="100000000" step="1" aria-label="金额（元）"></label><select v-model="draft.freq" aria-label="多久一次"><option v-for="f in FREQ_LIST" :key="f.k" :value="f.k">{{f.label}}</option></select><select v-if="draft.freq!=='monthly'" v-model.number="draft.month" aria-label="哪个月"><option v-for="n in 12" :key="n" :value="n">{{n}} 月</option></select><button class="primary" type="submit" :disabled="!draftOk">加进模拟</button></form>
          <p v-if="myItems.some(needsDate)" class="hint">旧版一次性记录缺少实际年份，确认年月后才会计入模拟。</p>
          <ul v-if="myItems.length" class="cf-my-marks" aria-label="已加进模拟的事"><li v-for="it in myItems" :key="it.i" :class="it.kind" draggable="true" title="可以拖到别的月份" @dragstart="dragMine($event,it)"><EventIcon :name="it.icon" :size="26"/><span>{{it.name}}</span><button type="button" class="cf-step" :aria-label="'减少 '+it.name" @click="emit('update-item',it.i,-stepOf(it.amount))">−</button><b>{{it.kind==='income'?'+':'−'}}{{it.amount}}</b><button type="button" class="cf-step" :aria-label="'增加 '+it.name" @click="emit('update-item',it.i,stepOf(it.amount))">＋</button><small>{{it.times}}</small><form v-if="needsDate(it)" @submit.prevent="setItemDate(it,$event.currentTarget.elements.date.value)"><input type="month" name="date" required :aria-label="'指定 '+it.name+' 的实际年月'"><button type="submit">确认年月</button></form><button type="button" class="cf-x" :aria-label="'删除 '+it.name+' · '+it.times" @click="emit('remove-item',it.i)">×</button></li></ul><p v-if="dragNote" class="cf-drag-note" role="status">{{dragNote}}</p></section>
          <div class="cf-filter" aria-label="想看哪些事件"><span>时间线上显示：</span><button v-for="(v,k) in KIND" :key="k" type="button" :class="{off:hiddenKinds.includes(k)}" :aria-pressed="!hiddenKinds.includes(k)" @click="toggleKind(k)"><EventIcon :name="v.icon" :size="18"/> {{v.label}}</button></div>
          <div class="cf-track-wrap"><button type="button" class="cf-nav l" aria-label="向前几个月" @click="slide(monthTrack,-1)">‹</button><button type="button" class="cf-nav r" aria-label="向后几个月" @click="slide(monthTrack,1)">›</button>
          <ol ref="monthTrack" class="cf-months"><li v-for="(m,i) in year.months" :key="i" :class="['t-'+tone(m),{'is-over':overMonth===m.cal}]" @dragover.prevent="overMonth=m.cal" @dragleave="overMonth===m.cal&&(overMonth=0)" @drop.prevent="dropOn($event,m.cal)"><span class="cf-m-label" :title="dateForMonth(m.cal)">{{m.cal}}月</span><button type="button" class="cf-m-add" :aria-label="'往 '+dateForMonth(m.cal)+' 加一件事'" :aria-expanded="menuMonth===m.cal" @mousedown.prevent @click.stop="menuMonth=menuMonth===m.cal?0:m.cal">＋</button><span class="cf-m-icons">
            <i v-for="(it,n) in visibleItems(m)" :key="n" :class="'k-'+it.k">
              <EventIcon :name="it.icon" :size="34"/>
              <template v-if="it.k==='own'">
                <em>{{it.label}}</em>
                <span class="cf-m-entry"><span>· {{it.frequency}}</span> <u :class="it.amount<0?'neg':'pos'">{{signedMoney(it.amount)}}</u></span>
              </template>
              <template v-else>
                <em :title="it.label">{{it.label}}</em>
                <u v-if="it.amount" :class="it.amount<0?'neg':'pos'">{{shortMoney(it.amount)}}</u>
              </template>
            </i>
            <i v-if="!visibleItems(m).length" class="cf-calm" aria-hidden="true">·</i>
          </span><span class="cf-m-bar" aria-hidden="true"><b :style="{height:barH(m)+'%'}"></b></span><span class="cf-m-net">{{shortMoney(m.net)}}</span></li></ol></div>
          <div v-if="menuMonth" class="cf-m-panel" role="group" :aria-label="'放进 '+menuMonth+' 月'"><b>放进 {{dateForMonth(menuMonth)}}：</b><button v-for="p in PRESETS" :key="p.name" type="button" :class="p.kind" @mousedown.prevent @click="placePreset(p,menuMonth)"><EventIcon :name="iconOf({kind:'own',name:p.name})" :size="22"/>{{p.name}}</button><button type="button" class="cf-m-close" aria-label="关闭" @mousedown.prevent @click="menuMonth=0">×</button></div>
          <div v-if="yearSummary" class="cf-end"><span><EventIcon name="coin" :size="18"/> 年底共存 <b>{{money(yearSummary.end)}}</b></span><span><EventIcon name="tax" :size="18"/> 最低点 <b>{{money(yearSummary.low.v)}}</b>（{{yearSummary.low.m}}月）</span><span v-if="yearSummary.jobless"><EventIcon name="moon" :size="18"/> 待业 <b>{{yearSummary.jobless}}</b> 个月</span></div>
          </template>
        </section>
        <div v-if="simFocus" class="cf-month-panel">
          <div class="cf-month-head"><strong>{{yearLabel(simFocus.cal)}}</strong><label>看哪个月 <select v-model.number="simMonth"><option v-for="r in sim" :key="r.month" :value="r.month">{{yearLabel(r.cal)}}</option></select></label></div>
          <div class="cf-month-values"><div><small>这个月一般能存</small><b>{{money(simFocus.net)}}</b><small>预算是 {{money(result.monthly)}}</small></div><div><small>到这个月累计</small><b>{{money(simFocus.mid)}}</b><small>{{money(simFocus.low)}} ~ {{money(simFocus.high)}}</small></div></div>
          <ul v-if="simFocus.events.length" class="cf-month-events"><li v-for="(e,i) in simFocus.events" :key="i">{{e.name}}：{{e.amount<0?'−':'+'}}{{money(Math.abs(e.amount))}}<small v-if="e.chance"> （调查里约 {{Math.round(e.chance*100)}}% 的公司有）</small></li></ul>
        </div>
        <details class="cf-details"><summary>这一年会碰到什么？（模拟用了哪些假设）</summary>
          <ul class="cf-assumptions"><li v-for="(e,i) in simEvents" :key="i"><b>{{yearLabel(e.cal)}}</b> {{e.name}}：{{e.amount<0?'−':'+'}}{{money(Math.abs(e.amount))}}<small v-if="e.chance"> · 调查里约 {{Math.round(e.chance*100)}}% 的公司有</small></li></ul>
          <ul class="cf-assumptions"><li v-for="a in assumptions" :key="a">{{a}}</li></ul>
          <h4 class="cf-src-title">每个数字从哪来 <small>（数据整理于 {{asOf}}{{served?'':'，当前用的是随页面打包的版本'}}）</small></h4>
          <ul class="cf-sources">
            <li v-for="e in entries" :key="e.id" :class="'cf-src-'+e.status">
              <div><b>{{e.label}}</b> <span class="cf-src-value">{{valueText(e)}}</span> <em class="cf-src-tag">{{STATUS[e.status]}}</em></div>
              <small v-if="e.source"><a :href="e.source.url" target="_blank" rel="noopener noreferrer">{{e.source.publisher}} · {{e.source.date}}</a></small>
              <small>{{e.note}}</small>
              <small v-if="checks[e.id]" :class="'cf-check-'+checks[e.id].status">{{CHECK[checks[e.id].status]}}<template v-if="checks[e.id].url"> · <a :href="checks[e.id].url" target="_blank" rel="noopener noreferrer">{{checks[e.id].title}}</a></template><template v-if="checks[e.id].error"> · {{checks[e.id].error}}</template></small>
            </li>
          </ul>
          <p><button type="button" class="secondary" :disabled="checking" @click="verifyOnline">{{checking?'正在联网核对…':'联网核对这些数字'}}</button> <small v-if="checkedAt">上次核对：{{new Date(checkedAt).toLocaleString('zh-CN')}}</small></p>
          <p v-if="checkError" class="error" role="alert">{{checkError}}</p>
          <p class="hint">“已联网确认”只表示全网搜索返回的页面里能找到这个数字，不表示它适合你个人；“没搜到原文”不代表数据错了，可能只是这次没搜到，点链接可以直接看原文。这张图是按公布的行业统计推演的示意，不是对你个人的预测。你自己的开销请在“我的账本”里记。</p>
        </details>
      </section>
      <section class="cf-overview" aria-label="每个月进出">
        <h4>每个月能存多少（一般情况）</h4>
        <p class="cf-caption"><b>每个月单月存下多少</b>：绿柱＝这个月存下了钱，红柱＝这个月倒亏（比如交税、搬家那个月）。点柱子可以看那个月的详情。</p>
        <svg class="cf-chart" viewBox="0 0 540 184" role="img" aria-label="十二个月每月净存款柱状图，负值在零线以下">
          <g v-for="(t,i) in simNets.ticks" :key="i"><line x1="51" x2="480" :y1="t.y" :y2="t.y" class="cf-grid"/><text x="45" :y="t.y+4" text-anchor="end">{{axis(t.value)}}</text></g>
          <line x1="51" x2="480" :y1="simNets.zero" :y2="simNets.zero" class="cf-zero"/>
          <g v-for="(p,i) in simNets.points" :key="i"><rect :x="p.x-11" :y="Math.min(p.y,simNets.zero)" width="22" :height="Math.abs(p.y-simNets.zero)" rx="2" :class="['cf-bar',{'cf-negative':p.v<0,'cf-selected':simMonth===i+1}]" @click="simMonth=i+1"/><text :x="p.x" y="171" text-anchor="middle">{{sim[i].cal}}</text></g>
        </svg>
        <p class="hint">每根柱子是那个月的中位数；想加自己的开销或收入，用上面“往这一年里加点你的生活”，图会一起重算。</p>
      </section>
      <details class="cf-details"><summary>看 12 个月的详细数字</summary>
      <table class="cash-flow-table">
        <thead><tr><th scope="col">月份</th><th scope="col">这个月一般能存</th><th scope="col">累计（一般）</th><th scope="col">累计范围</th><th scope="col">这个月的事</th></tr></thead>
        <tbody>
          <tr v-for="row in sim" :key="row.month">
            <th scope="row">{{yearLabel(row.cal)}}</th><td>{{money(row.net)}}</td><td>{{money(row.mid)}}</td><td>{{money(row.low)}} ~ {{money(row.high)}}</td><td>{{row.events.map(e=>e.name).join('、')||'—'}}</td>
          </tr>
        </tbody>
      </table></details>
    </template>
  </div>
</template>

<style scoped>
.cf-overview{margin:24px 0 12px;padding:clamp(12px,3vw,24px);border:1px solid var(--line);border-radius:14px;background:var(--surface);min-width:0}.cf-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.cf-heading small{font-size:12px;letter-spacing:.1em;color:var(--muted)}.cf-heading h3{margin:4px 0;font-size:22px}
.cf-flat{stroke:var(--muted);stroke-width:1;stroke-dasharray:2 5;opacity:.7;fill:none}
.cf-flat-key{opacity:.7}
.cf-sample{fill:none;stroke-width:1.2;opacity:.85}.cf-sample-0{stroke:#b4691f}.cf-sample-1{stroke:#2f7d6b}.cf-sample-2{stroke:#8a5aa8}
.cf-lead{margin:4px 0 0;color:var(--muted);font-size:14.5px;line-height:1.6}.cf-axis-title{font-size:12px;fill:var(--muted)}.cf-end-labels text{font-size:13px;font-weight:700}.cf-end-mid{fill:var(--ink,#25483a)}.cf-sample-dim{opacity:.25;stroke-width:1}.cf-low-ring{fill:none;stroke:#b94b40;stroke-width:2}.cf-low-text{font-size:12px;fill:#b94b40;font-weight:700}.cf-legend2{list-style:none;margin:10px 0 4px;padding:0;display:grid;gap:5px;font-size:14px;color:var(--muted)}.cf-legend2 li{display:flex;gap:8px;align-items:center}.cf-legend2 svg{width:28px;height:10px;flex:none}.cf-legend2 line{stroke-width:2.2}.cf-band-key{fill:rgba(82,121,166,.22)}.cf-toggles{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:6px 0;font-size:14px}.cf-caption{margin:12px 0 4px;font-size:14.5px;color:var(--muted)}.cf-sample-key{color:#b4691f}.cf-redraw{padding:2px 8px;font-size:14px;margin-left:6px}
.cf-chart .cf-event-mark{font-size:11px}
.cf-dot-event{stroke-width:1.5}
.cf-month-events{margin:10px 0 0;padding-left:18px;font-size:14.5px;line-height:1.7}
.cf-assumptions{margin:8px 0;padding-left:18px;font-size:14.5px;line-height:1.7;color:var(--ink)}
.cf-assumptions small{color:var(--muted)}
.cf-src-title{margin:14px 0 6px}.cf-src-title small{font-weight:400;color:var(--muted)}
.cf-sources{list-style:none;margin:0 0 8px;padding:0;font-size:14.5px;line-height:1.6}
.cf-sources li{padding:7px 0;border-top:1px dashed var(--line,#8884)}
.cf-sources small{display:block;color:var(--muted)}
.cf-src-value{font-variant-numeric:tabular-nums;font-weight:700}
.cf-src-tag{font-style:normal;font-size:13px;padding:1px 6px;border:1px solid currentColor;border-radius:3px;opacity:.8}
.cf-src-assumed .cf-src-tag{color:#b4691f;opacity:1}
.cf-check-confirmed{color:#2f7d4f!important}.cf-check-not_found,.cf-check-error{color:#b4691f!important}
.cf-explain{margin:8px 0 4px;color:var(--muted);font-size:14.5px;line-height:1.6}.cf-heading label{min-width:110px}.cf-readout{display:flex;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--line);font-size:14.5px;font-variant-numeric:tabular-nums}.cf-readout b{color:var(--ink)}.cf-overview h4{margin:20px 0 0;font-size:15.5px;font-weight:650}.cf-chart{display:block;width:100%;max-width:800px;height:auto;margin:0 auto;overflow:visible}.cf-chart text{font-size:13px;fill:var(--muted);font-variant-numeric:tabular-nums}.cf-grid{stroke:var(--line);stroke-width:1;stroke-dasharray:3 4}.cf-zero{stroke:var(--muted);stroke-width:1;opacity:.55}.cf-area{fill:var(--cf-soft,#8ba6c6);opacity:.12}.cf-line{fill:none;stroke:var(--cf-main,#5279a6);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}.cf-dot{fill:var(--cf-main,#5279a6);stroke:var(--surface);stroke-width:1}.cf-bar{fill:var(--cf-soft,#8ba6c6);opacity:.8}.cf-negative{fill:var(--cf-low,#b77d80)}.cf-selected{stroke:var(--ink);stroke-width:1.2;opacity:1}.cf-details{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:16px 0}.cf-details summary{cursor:pointer;font-weight:600;color:var(--ink)}.cash-flow .cash-flow-table{font-size:15.5px}@media(max-width:480px){.cf-overview{padding:10px}.cf-chart text{font-size:14.5px}.cf-readout{font-size:14px;gap:8px}}

.cf-events{margin:20px 0;border:1px solid var(--line);border-radius:12px;padding:16px}.cf-events summary{font-weight:700;cursor:pointer}.cf-event{padding:12px 0;border-bottom:1px solid var(--line)}.cf-event-toggle{display:flex;align-items:center;gap:9px;flex-wrap:wrap;color:var(--ink);font-size:15.5px}.cf-event-toggle input{width:18px;height:18px;margin:0;accent-color:var(--cf-main,#5279a6);flex:none}.cf-event-toggle small{color:var(--muted);font-size:13px}.cf-event-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:10px}.cf-event-fields input,.cf-event-fields select{width:100%;min-width:0}.cf-risk{margin-top:12px;padding:12px;background:color-mix(in srgb,var(--surface) 94%,var(--cf-soft,#8ba6c6));border-radius:8px}.cf-risk>label+label{display:block;margin-top:10px}.cf-scenario-results{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:14px}.cf-scenario-results div{display:grid;gap:4px;padding:10px;border:1px solid var(--line);border-radius:8px;min-width:0}.cf-scenario-results small{font-size:13px;color:var(--muted)}.cf-scenario-results b{font-size:clamp(12px,2vw,18px);overflow-wrap:anywhere}.cf-band{fill:var(--cf-soft,#8ba6c6);opacity:.2}.cf-bound{fill:none;stroke:var(--cf-soft,#8ba6c6);stroke-width:1.2;stroke-dasharray:3 4}.cf-baseline{fill:none;stroke:var(--muted);stroke-width:1.5;stroke-dasharray:5 4;opacity:.75}.cf-event-ring{fill:none;stroke:var(--cf-main,#5279a6);stroke-width:1.3}.cf-chart .cf-down{fill:var(--cf-low,#b77d80);font-weight:800;font-size:17px}.cf-chart .cf-up{fill:var(--cf-main,#5279a6);font-weight:800;font-size:17px}.cf-legend,.cf-markers{display:flex;gap:12px;flex-wrap:wrap;font-size:14px;color:var(--muted);justify-content:center}.cf-markers button{border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);font-size:14px;padding:5px 8px;cursor:pointer}.cf-markers{margin-top:10px}@media(max-width:650px){.cf-event-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}
.cf-chart .cf-high{stroke:var(--cf-high,#7197c5);stroke-width:1.8}.cf-chart .cf-low{stroke:var(--cf-low,#b77d80);stroke-width:1.8}.cf-optimistic{color:var(--cf-main,#5279a6)}.cf-conservative{color:var(--cf-low,#b77d80)}.cf-sensitivity{display:grid;gap:5px;margin:16px 0 4px;max-width:320px}.cf-chart .cf-phase-name{font-size:12px;fill:var(--muted)}.cf-focus-line{stroke:var(--cf-main,#5279a6);stroke-width:1;stroke-dasharray:3 3;opacity:.6}.cf-hit{cursor:crosshair}.cf-month-panel{margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}.cf-month-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}.cf-month-head label{display:flex;align-items:center;gap:8px;font-size:14px}.cf-month-values{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.cf-month-values div{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}.cf-month-values small{font-size:13px;color:var(--muted)}.cf-month-values b{font-size:clamp(12px,2vw,17px)}.cf-phase-editor{margin-top:12px}.cf-phase-row{display:grid;grid-template-columns:minmax(55px,.8fr) repeat(3,minmax(0,1fr));gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}.cf-phase-row strong{font-size:14.5px}.cf-phase-row small{display:block;font-weight:400;color:var(--muted);font-size:13px}.cf-phase-row label{font-size:13px;min-width:0}.cf-phase-row input{width:100%;min-width:0;padding:6px;font-size:14.5px;box-sizing:border-box}@media(max-width:480px){.cf-phase-row{grid-template-columns:repeat(3,minmax(0,1fr))}.cf-phase-row strong{grid-column:1/-1}.cf-phase-row small{display:inline;margin-left:6px}.cf-chart .cf-phase-name{font-size:14px}}.cf-chips{list-style:none;display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px;padding:0}.cf-chips li{display:flex;align-items:center;gap:6px;padding:6px 12px;border:2px solid var(--pc-line,#25483a);border-radius:12px;background:var(--pc-paper,#fffaf0);box-shadow:3px 3px 0 var(--postal-shadow,rgba(37,72,58,.15));font-size:14.5px}.cf-chips li span{font-size:18px}.cf-chips small{color:var(--muted)}
.cf-theatre{margin:16px 0;padding:14px;border:2px solid var(--pc-line,#25483a);border-radius:16px;background:linear-gradient(180deg,var(--pc-paper,#fffaf0),rgba(201,159,84,.1));box-shadow:4px 4px 0 var(--postal-shadow,rgba(37,72,58,.15))}
.cf-theatre-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.cf-theatre h4{margin:0;font-size:17px}.cf-years{display:flex;gap:6px}.cf-years button{padding:5px 12px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:transparent;color:inherit;font:inherit;font-size:14.5px;cursor:pointer}.cf-years button[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:#fff}
.cf-months{list-style:none;margin:12px 0 8px;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.cf-months li{display:grid;justify-items:center;gap:2px;padding:8px 4px 6px;border:2px solid var(--line,#d8dfd8);border-radius:12px;background:var(--surface,#fff);text-align:center;transition:transform .15s}.cf-months li:hover{transform:translateY(-3px) rotate(-1deg)}
.cf-months .t-great{background:rgba(67,133,104,.16);border-color:#438568}.cf-months .t-bad{background:rgba(185,75,64,.12);border-color:#b94b40}
.cf-m-label{font-size:13px;color:var(--muted)}.cf-m-icons{display:flex;flex-direction:column;align-items:center;gap:2px;min-height:44px;font-size:24px;line-height:1.1}.cf-m-icons i{font-style:normal;display:flex;flex-direction:column;align-items:center}.cf-m-icons em{font-style:normal;font-size:12px;color:var(--muted);max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cf-m-icons u{text-decoration:none;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink,#25483a)}.cf-chips .ev-icon{margin-right:2px}.cf-calm{color:var(--muted);font-size:20px}.cf-m-bar{display:flex;align-items:flex-end;width:100%;height:22px;border-bottom:2px solid var(--line,#d8dfd8)}.cf-m-bar b{display:block;width:60%;margin:0 auto;border-radius:4px 4px 0 0;background:#8fb59f}.t-great .cf-m-bar b{background:#438568}.t-bad .cf-m-bar b{background:#c8786f}.cf-filter{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0 0;font-size:14px}.cf-filter button{padding:3px 10px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:14px}.cf-filter button.off{opacity:.45;text-decoration:line-through}.cf-filter .cf-add{border-style:dashed}.cf-mark-form{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0}.cf-mark-form small{flex-basis:100%;color:var(--muted)}.cf-my-marks{list-style:none;display:flex;gap:6px;flex-wrap:wrap;padding:0;margin:8px 0 0;font-size:14px}.cf-my-marks li{padding:2px 8px;border:2px dashed var(--line,#d8dfd8);border-radius:99px}.cf-my-marks button{border:0;background:none;cursor:pointer;color:var(--muted)}.cf-presets{display:flex;gap:6px;flex-wrap:wrap;flex-basis:100%}.cf-presets button{padding:3px 10px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:14px}.cf-presets .income{border-color:#438568}.cf-amt{display:flex;align-items:center;gap:2px}.cf-amt input{width:90px}.cf-my-marks .income{border-color:#438568}.cf-hide{padding:4px 12px;font-size:14px}.cf-m-net{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.cf-end{display:flex;gap:14px;flex-wrap:wrap;font-size:14.5px}.cf-end b{font-variant-numeric:tabular-nums}
.cf-years .y0[aria-selected=true]{background:#b4691f;border-color:#b4691f}
@media(max-width:560px){.cf-months{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){.cf-months li{transition:none}}

/* year theatre: larger type, clearer tiles */
.cf-theatre{padding:20px 20px 16px;border-radius:20px}
.cf-theatre h4{font-size:21px}
.cf-years button{padding:8px 18px;font-size:16px;border-radius:99px}
.cf-hide{font-size:15.5px;padding:7px 16px}
.cf-filter{gap:8px;margin:14px 0 4px;font-size:15.5px}
.cf-filter>span{font-weight:700}
.cf-filter button{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;font-size:15.5px;border-radius:99px}
.cf-filter button:hover{border-color:var(--accent,#438568)}
.cf-months{grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:12px;margin:16px 0 12px}
.cf-months li{position:relative;gap:6px;padding:14px 8px 10px;border-radius:18px;overflow:hidden;box-shadow:0 3px 0 rgba(37,72,58,.1);background:linear-gradient(180deg,var(--surface,#fff),rgba(255,250,240,.7))}
.cf-months li::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:#8fb59f}
.cf-months .t-great::before{background:#438568}.cf-months .t-bad::before{background:#c8786f}
.cf-months li:hover{transform:translateY(-4px);box-shadow:0 8px 14px rgba(37,72,58,.16)}
.cf-m-label{font-size:15.5px;font-weight:700;color:var(--ink,#25483a);padding:2px 10px;border-radius:99px;background:rgba(37,72,58,.08)}
.cf-m-icons{min-height:76px;gap:6px;justify-content:center;font-size:inherit}
.cf-m-icons i{gap:2px}
.cf-m-icons .ev-icon{width:42px!important;height:42px!important}
.cf-m-icons .ev-icon svg{width:26px;height:26px}
.cf-m-icons em{font-size:14.5px;font-weight:600;color:var(--ink,#25483a);max-width:104px}
.cf-m-icons u{font-size:14.5px;font-weight:800}
.cf-m-icons u.neg{color:#b94b40}.cf-m-icons u.pos{color:#2f7d55}
.cf-calm{font-size:26px;color:#b5c4ba}
.cf-m-bar{height:30px;border-bottom-width:3px}
.cf-m-bar b{width:46%;border-radius:6px 6px 0 0}
.cf-m-net{font-size:16px;font-weight:800;padding:2px 10px;border-radius:99px;background:rgba(37,72,58,.07)}
.t-great .cf-m-net{background:rgba(67,133,104,.2);color:#2a6a4b}.t-bad .cf-m-net{background:rgba(185,75,64,.15);color:#a23a31}
.cf-end{gap:10px;font-size:16px;margin-top:6px}
.cf-end span{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border:2px solid var(--line,#d8dfd8);border-radius:14px;background:var(--surface,#fff)}
.cf-end b{font-size:17px}
.cf-mark-form{font-size:15.5px;gap:8px}.cf-mark-form input,.cf-mark-form select{font-size:15.5px;min-height:38px}
.cf-presets button{font-size:15.5px;padding:5px 14px;display:inline-flex;align-items:center;gap:6px}
.cf-my-marks{font-size:15.5px}.cf-my-marks li{padding:4px 12px;display:inline-flex;align-items:center;gap:6px}
@media(max-width:560px){.cf-months{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.cf-theatre{padding:14px 12px}}

/* theatre v2: a swipeable strip of big months and a swipeable shelf of things to add */
.cf-months{display:flex;grid-template-columns:none;gap:14px;overflow-x:auto;scroll-snap-type:x proximity;padding:8px 4px 16px;margin:6px 0 10px;scrollbar-width:thin}
.cf-months li{flex:0 0 168px;scroll-snap-align:start;padding:18px 10px 12px;border-radius:22px}
.cf-m-label{font-size:17px;padding:3px 14px}
.cf-m-icons{min-height:112px;gap:8px}
.cf-m-icons .ev-icon{width:60px!important;height:60px!important}.cf-m-icons .ev-icon svg{width:36px;height:36px}
.cf-m-icons em{font-size:16px;max-width:140px}.cf-m-icons u{font-size:16px}
.cf-m-icons .k-own{width:100%;min-width:0;text-align:center;line-height:1.3}
.cf-m-icons .k-own em{max-width:100%;white-space:normal;overflow-wrap:anywhere}
.cf-m-entry{max-width:100%;font-size:14px;color:var(--ink,#25483a)}
.cf-m-entry > *{display:inline-block;white-space:nowrap}
:global(html[data-bay-theme="dusk"] .cf-m-entry > u){color:inherit!important}

.cf-calm{font-size:34px}.cf-m-bar{height:40px}.cf-m-net{font-size:18px;padding:3px 14px}
.cf-track-wrap{position:relative}
.cf-nav{position:absolute;top:42%;z-index:2;width:38px;height:38px;border-radius:50%;border:2px solid var(--pc-line,#25483a);background:var(--pc-paper,#fffaf0);font-size:22px;line-height:1;cursor:pointer;box-shadow:2px 2px 0 rgba(37,72,58,.15)}.cf-nav.l{left:-10px}.cf-nav.r{right:-10px}
.cf-picker{margin:14px 0 6px;padding:14px;border:2px dashed var(--pc-line,#25483a);border-radius:20px;background:linear-gradient(120deg,rgba(255,250,240,.9),rgba(201,159,84,.1))}
.cf-picker-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px}.cf-picker-head b{font-size:17px}.cf-picker-head small{color:var(--muted);font-size:14.5px;flex:1}
.cf-arrows{display:flex;gap:6px}.cf-arrows button{width:32px;height:32px;border-radius:50%;border:2px solid var(--pc-line,#25483a);background:var(--surface,#fff);cursor:pointer;font-size:18px;line-height:1}
.cf-picker-track{list-style:none;margin:0;padding:4px 2px 10px;display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin}
.cf-picker-track li{flex:0 0 132px;scroll-snap-align:start}
.cf-picker-track button{position:relative;display:grid;justify-items:center;gap:4px;width:100%;padding:14px 8px 12px;border:2px solid var(--line,#d8dfd8);border-radius:18px;background:var(--surface,#fff);cursor:pointer;box-shadow:0 3px 0 rgba(37,72,58,.1);transition:transform .15s,box-shadow .15s}
.cf-picker-track button:hover{transform:translateY(-3px);box-shadow:0 8px 14px rgba(37,72,58,.15)}
.cf-picker-track b{font-size:16px}.cf-picker-track small{font-size:14px;color:var(--muted)}
.cf-picker-track .income small{color:#2f7d55}.cf-picker-track .expense small{color:#b94b40}
.cf-picker-track .on{border-color:#438568;background:rgba(67,133,104,.14)}
.cf-tick{position:absolute;right:8px;top:8px;width:24px;height:24px;display:grid;place-items:center;border-radius:50%;background:rgba(37,72,58,.08);font-size:15.5px;font-weight:800}.cf-picker-track .on .cf-tick{background:#438568;color:#fff}
.cf-own{border-style:dashed!important}
.cf-my-marks li{gap:8px;padding:4px 8px 4px 10px}.cf-my-marks .cf-step,.cf-my-marks .cf-x{width:24px;height:24px;border-radius:50%;background:rgba(37,72,58,.08);color:var(--ink,#25483a);font-size:16px;line-height:1}.cf-my-marks .cf-x{background:rgba(185,75,64,.14);color:#b94b40}.cf-my-marks small{color:var(--muted)}
@media(max-width:560px){.cf-months li{flex-basis:148px}.cf-nav{display:none}}
.cf-months li{position:relative}.cf-months li.is-over{outline:3px dashed #438568;outline-offset:-3px;background:rgba(67,133,104,.14);transform:scale(1.02)}
.cf-m-add{position:absolute;right:8px;top:8px;width:30px;height:30px;border-radius:50%;border:2px solid #438568;background:#fff;color:#438568;font-size:18px;font-weight:800;line-height:1;cursor:pointer}.cf-m-add:hover,.cf-m-add[aria-expanded=true]{background:#438568;color:#fff}
.cf-m-menu{position:absolute;z-index:6;top:42px;left:50%;transform:translateX(-50%);width:176px;max-height:260px;overflow:auto;padding:8px;border-radius:16px;background:#fffdf6;border:2px solid #25483a;box-shadow:0 12px 24px rgba(37,72,58,.22);display:grid;gap:4px}
.cf-m-menu button{display:flex;align-items:center;gap:8px;text-align:left;padding:8px 10px;border:0;border-radius:10px;background:transparent;font-size:16px;cursor:pointer}.cf-m-menu button:hover{background:rgba(67,133,104,.16)}
.cf-drag-note{margin:8px 2px 0;font-size:15px;color:#2f7d55;font-weight:700}.cf-picker-track button[draggable=true]{cursor:grab}.cf-my-marks li[draggable=true]{cursor:grab}
.cf-months li{overflow:visible!important;min-height:310px}.cf-m-menu{max-height:230px}
.cf-horizon{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.cf-horizon button{display:grid;gap:2px;padding:10px 20px;border:2px solid var(--line,#d8dfd8);border-radius:16px;background:var(--surface,#fff);cursor:pointer;text-align:left}.cf-horizon button b{font-size:18px}.cf-horizon button small{font-size:14px;color:var(--muted)}.cf-horizon .on{border-color:#438568;background:rgba(67,133,104,.14);box-shadow:0 3px 0 rgba(37,72,58,.12)}
.cf-months li{min-height:0!important}
.cf-m-panel{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:2px 0 12px;padding:10px 12px;border:2px solid #438568;border-radius:16px;background:rgba(67,133,104,.08)}.cf-m-panel b{font-size:16px}.cf-m-panel button{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);font-size:15px;cursor:pointer}.cf-m-panel button:hover{border-color:#438568}.cf-m-panel .cf-m-close{margin-left:auto;width:32px;height:32px;padding:0;justify-content:center;border-radius:50%}
:global(html[data-bay-theme="dusk"] .cf-picker-head > b),
:global(html[data-bay-theme="dusk"] .cf-picker-head > small){color:#000000!important}
:global(html[data-bay-theme="dusk"] .cf-picker-head > small){background:rgba(255,250,240,.34);border-radius:6px;padding:3px 6px}
:global(html[data-bay-theme="dusk"] .cash-flow .cf-my-marks > li){background:var(--pc-bg);color:var(--pc-ink)}
:global(html[data-bay-theme="dusk"] #app .v3 .cash-flow .cf-my-marks small){color:var(--pc-ink)}
</style>