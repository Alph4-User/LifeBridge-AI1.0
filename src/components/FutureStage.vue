<script setup>
import {computed,toRefs} from 'vue'
import {simulateYear} from '../life-sim.mjs'
import {simParams,loadSimParams,simulationStart} from '../lib/sim-store.js'

// 存钱目标：回答“这条路多久能存够”。开销和收入的增减统一在“未来一年模拟”里做，这里不再重复。
// 月结余已经由 Simulator 把账本折算进去，所以这里直接用 rows 的结果。
const props=defineProps({rows:{type:Array,default:()=>[]},contexts:{type:Object,default:()=>({})},goal:{type:Object,required:true}})
const names={hk:'留在香港',sz:'回到深圳',cross:'跨境生活'}

const GOALS=[
  {name:'三个月应急金',amount:60000},
  {name:'读研第一年学费',amount:150000},
  {name:'租房押金 + 中介',amount:30000},
  {name:'回家机票和过年',amount:8000},
  {name:'攒出一笔首付',amount:600000}
]
const {amount:goal,name:goalName}=toRefs(props.goal)
function useGoal(g){goal.value=g.amount;goalName.value=g.name}

const money=n=>(n<0?'−':'')+'¥'+Math.abs(Math.round(n)).toLocaleString('zh-CN')
const valid=computed(()=>Number.isFinite(goal.value)&&goal.value>0&&goal.value<=1e9)
// Year 1 comes from the same simulation as the 12-month view (bonus, tax bills, moving,
// one-off ledger items), so the two screens never disagree. After month 12 we extrapolate
// with the steady monthly balance, which deliberately excludes one-off items.
loadSimParams()
const plans=computed(()=>props.rows.filter(r=>Number.isFinite(r.monthly)).map(r=>{
  const ctx=props.contexts?.[r.id]
  const year=ctx?simulateYear({path:r.id,salary:0,rent:0,living:0,hkTax:0,moving:false,...ctx,
    monthly:r.monthly-(ctx.ledgerNet||0),baseline:r.monthly},{...simulationStart,params:simParams.value,years:3}):[]
  const firstYear=year.length?year[11].mid:r.monthly*12
  let months=null
  if(valid.value){
    const hit=year.findIndex(m=>m.mid>=goal.value)
    if(hit>=0)months=hit+1
    else if(r.monthly>0&&year.length)months=year.length+Math.ceil((goal.value-year.at(-1).mid)/r.monthly)
    else if(r.monthly>0)months=12+Math.ceil((goal.value-firstYear)/r.monthly)
  }
  const when=months?new Date(Date.now()+months*30.44*86400000):null
  return {id:r.id,monthly:r.monthly,firstYear,months,
    when:when?when.getFullYear()+' 年 '+(when.getMonth()+1)+' 月':null,
    reachable:months!==null&&months<=120}
}))
const fastest=computed(()=>{const ok=plans.value.filter(p=>p.months);return ok.length?Math.min(...ok.map(p=>p.months)):0})
const widest=computed(()=>Math.max(1,...plans.value.map(p=>p.months||0)))

</script>

<template>
<section class="future-budget" aria-label="存钱目标">
 <div class="fb-goal">
  <div class="fb-ledger-head"><h3>想存的那笔钱</h3><p>填一个目标金额，看看三条路各要多久。</p></div>
  <div class="fb-presets">
   <button v-for="g in GOALS" :key="g.name" type="button" :aria-pressed="goalName===g.name && goal===g.amount" @click="useGoal(g)">{{g.name}}</button>
  </div>
  <div class="fb-goal-input">
   <label>目标名称<input v-model.trim="goalName" maxlength="20" placeholder="比如：应急金"></label>
   <label>目标金额（¥）<input v-model.number="goal" type="number" min="1" max="1000000000" step="any" inputmode="decimal"></label>
  </div>
  <p v-if="!valid" class="error" role="status">请填一个大于 0 的目标金额。</p>
  <ul v-else class="fb-plans">
   <li v-for="p in plans" :key="p.id" :class="{best:p.months&&p.months===fastest}">
    <div class="fb-plan-head"><strong>{{names[p.id]}}</strong>
     <span v-if="p.reachable"><b>{{p.months}}</b> 个月，到 {{p.when}}</span>
     <span v-else-if="p.months">要 {{Math.round(p.months/12)}} 年以上</span>
     <span v-else class="fb-never">这条路每月存不下钱，先调预算</span></div>
    <div class="fb-plan-bar"><i :style="{width:(p.months?Math.min(100,p.months/widest*100):100)+'%'}" :class="{none:!p.months}"></i></div>
    <small>每月预算能存 {{money(p.monthly)}} · 模拟第一年实际约 {{money(p.firstYear)}}</small>
   </li>
  </ul>
  <p class="fb-note">前 3 年用的是和上面“未来一年模拟”同一套模拟（含年终奖、税单、搬家、你加进去的开销和收入）；第 37 个月起按每月预算匀速推算，不含投资收益和通胀。想增减开销或收入，去上面的小剧场里加。</p>
 </div>
</section>
</template>

<style scoped>
.future-budget{padding:4px 0;color:var(--ink);min-width:0}
.fb-ledger-head h3{margin:0;font-size:18px}
.fb-ledger-head p{margin:4px 0 12px;font-size:14.5px;color:var(--muted);line-height:1.6}
.fb-presets{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.fb-presets button,.fb-paths button{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:6px 10px;font-size:14.5px;cursor:pointer;font-family:inherit}
.fb-presets button[aria-pressed=true],.fb-paths button[aria-pressed=true]{background:var(--accent);color:var(--button-text,#fff);border-color:var(--accent)}
.fb-empty{font-size:14.5px;color:var(--muted)}
.fb-item{display:grid;grid-template-columns:minmax(0,1.4fr) repeat(3,minmax(0,.8fr));gap:8px 10px;align-items:end;padding:12px;margin-bottom:8px;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
.fb-item.bad{border-style:dashed}
.fb-item label{display:flex;flex-direction:column;gap:4px;font-size:14px;color:var(--muted);min-width:0}
.fb-item input,.fb-item select{margin:0;min-height:38px}
.fb-paths{grid-column:1/-1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:14px;color:var(--muted)}
.fb-paths button{padding:4px 12px}
.fb-item-foot{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;font-size:14.5px}
.fb-remove{background:none;border:0;color:var(--muted);text-decoration:underline;cursor:pointer;font:inherit}
.fb-total{font-size:14.5px;color:var(--muted)}
.fb-goal{margin-top:22px;padding-top:16px;border-top:2px dashed var(--line)}
.fb-goal-input{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-bottom:14px}
.fb-goal-input label{display:flex;flex-direction:column;gap:4px;font-size:14px;color:var(--muted)}
.fb-plans{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.fb-plans li{padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
.fb-plans li.best{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.fb-plan-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}
.fb-plan-head b{font-size:20px}
.fb-never{color:var(--muted);font-size:14.5px}
.fb-plan-bar{height:8px;margin:8px 0 6px;border-radius:999px;background:color-mix(in srgb,var(--line) 60%,transparent);overflow:hidden}
.fb-plan-bar i{display:block;height:100%;background:var(--cf-main,#5279a6)}
.fb-plan-bar i.none{background:var(--cf-low,#b77d80);opacity:.5}
.fb-plans small,.fb-note{font-size:14px;color:var(--muted)}
.fb-note{margin:12px 0 0;line-height:1.6}
@media(max-width:640px){.fb-item{grid-template-columns:1fr 1fr}.fb-name{grid-column:1/-1}.fb-goal-input{grid-template-columns:1fr}}
</style>
