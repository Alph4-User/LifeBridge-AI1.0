<script setup>
import {reactive,ref,computed,onMounted,onBeforeUnmount,watch,nextTick} from 'vue';import {api,fmt} from '../api.js';import FutureStage from './FutureStage.vue';
import CashFlow from './CashFlow.vue';
import CareerSelect from './CareerSelect.vue';
import ZhihuBudget from './ZhihuBudget.vue';
import {estimateDeductions} from '../tax.mjs';
import {loadLedger,saveLedger,monthlyAverage,validItem} from '../ledger.mjs';
const emit=defineEmits(['result','save-about','save-preferences']);const props=defineProps({answers:{type:Array,default:()=>[]},personalProfile:Object,stages:Array,goals:Array,savingProfile:Boolean,profileMessage:String,preferenceMessage:String,owner:{type:String,default:''}});
const stage=ref(''),goal=ref(''),career=ref(''),targetCareer=ref('');
const profile=computed(()=>({career:props.personalProfile?.career ?? props.answers[0],stage:props.personalProfile?.stage ?? '',goal:props.answers[3]}));
watch(()=>profile.value.stage,value=>{stage.value=value},{immediate:true});
watch(()=>profile.value.goal,value=>{goal.value=value},{immediate:true});
watch(()=>props.personalProfile?.career,value=>{career.value=value??''},{immediate:true});
watch(()=>props.personalProfile?.targetCareer,value=>{targetCareer.value=value??''},{immediate:true});
const paths=reactive([{id:'hk',name:'留港工作生活',sub:'香港工作 · 香港居住',currency:'HKD',salary:25000,rent:9000,other:5500,deductions:1800,travel:600,rate:.92,minutes:60},{id:'sz',name:'深圳工作生活',sub:'深圳工作 · 深圳居住',currency:'RMB',salary:18000,rent:3500,other:4000,deductions:1800,travel:400,rate:1,minutes:50},{id:'cross',name:'跨境通勤',sub:'香港工作 · 深圳居住',currency:'HKD',salary:25000,other:4800,deductions:1800,travel:2400,rate:.92,minutes:180}]);const keys={salary:'月薪',rent:'月租',other:'其他月支出',deductions:'税费及扣款',travel:'月通勤费用',rate:'汇率 RMB / 本币',minutes:'每日往返分钟'};const rows=ref([]),error=ref(''),busy=ref(false),dirty=ref(true);const leaders=computed(()=>rows.value.filter(r=>r.score===Math.max(...rows.value.map(row=>row.score))));
const balanceBarFullWidth=30000;
const calculatedPaths=ref([]);
const YEAR_KEY='lifebridge.yearsim.hidden'
const yearHidden=ref(false);try{yearHidden.value=localStorage.getItem(YEAR_KEY)==='1'}catch{}
function toggleYearSim(){yearHidden.value=!yearHidden.value;try{localStorage.setItem(YEAR_KEY,yearHidden.value?'1':'0')}catch{}}
const personal=props.personalProfile;
const currentId={'香港/香港':'hk','深圳/深圳':'sz','香港/深圳':'cross'}[[personal?.work,personal?.home].join('/')];
const usdRate=7.2; // Budget assumption in RMB per USD.
const hkRate=paths[0].rate;
const sharedId={hk:'cross',cross:'hk'}[currentId];
const customOffer=ref(null);
const editedSalaries=reactive(new Set());
const offerDraft=ref(null),offerError=ref('');
function editOffer(input){
  offerDraft.value=input.value;
  if(input.value!==''&&input.validity.valid){
    customOffer.value=input.valueAsNumber;
    offerError.value='';
  }
}
function validateOffer(input){
  offerError.value=input.value===''?'请填写月薪金额。':input.validity.valid?'':'请输入有效月薪金额。';
}
const factors=['每月结余','通勤时间','职业成长','长期身份规划'];
const savedWeight=personal?.weight;
const legacyWeight=Number.isInteger(savedWeight)&&savedWeight>=0&&savedWeight<=100?savedWeight:(props.answers[3]==='生活质量'?25:
  ['希望积累储蓄','需要尽快经济独立'].includes(props.answers[2])?75:50);
const weights=ref(personal?.preferences?.weights.slice() ?? [legacyWeight,100-legacyWeight,0,0]);
const ratings=ref(personal?.preferences?.ratings.map(scores=>scores.slice()) ??
  [[null,null,null],[null,null,null]]);
const missing=(index)=>paths.filter((_,i)=>ratings.value[index][i]===null).map(p=>p.name);
function changeWeight(index,value){
  const others=weights.value.map((w,i)=>({i,w})).filter(({i})=>
    i!==index&&(i<2||missing(i-2).length===0));
  const total=others.reduce((sum,{w})=>sum+w,0);
  const shares=others.map(({i,w})=>({i,share:(100-value)*(total?w/total:1/others.length)}));
  const next=weights.value.map(()=>0);
  next[index]=value;
  for(const {i,share} of shares)next[i]=Math.floor(share);
  const leftover=100-next.reduce((sum,w)=>sum+w,0);
  shares.sort((a,b)=>(b.share%1)-(a.share%1)).slice(0,leftover).forEach(({i})=>next[i]++);
  weights.value=next;
}
function changeRating(factor,path,value){
  ratings.value[factor][path]=value===''?null:Number(value);
  if(value===''&&weights.value[factor+2])changeWeight(factor+2,0);
}
// Tax and mandatory deductions follow the salary automatically until the user types their own value.
const autoDeductions=reactive({hk:true,sz:true,cross:true});
const deductionEstimate=p=>estimateDeductions(p.id,pathSalary(p));
function syncDeductions(){
  for(const p of paths)if(autoDeductions[p.id]){
    const next=Math.round(deductionEstimate(p).monthly);
    if(p.deductions!==next)p.deductions=next;
  }
}
function useEstimate(p){autoDeductions[p.id]=true;syncDeductions()}
function deductionHint(p){
  const e=deductionEstimate(p);
  return (autoDeductions[p.id]?'自动估算：':'估算参考：')+e.parts.map(x=>x.label+' '+fmt(x.amount)).join('，')+'。'+e.note;
}
watch(()=>paths.map(p=>pathSalary(p)),syncDeductions,{immediate:true});
// What the one-year simulation needs to know about a path, all in RMB per month.
function cashContext(id){
  const p=paths.find(x=>x.id===id);if(!p)return null
  const rate=p.currency==='HKD'?p.rate:1,salary=pathSalary(p)
  const tax=p.id==='sz'||!autoDeductions[p.id]?0:(deductionEstimate(p).parts.find(x=>x.label.startsWith('薪俸税'))?.amount||0)
  return {path:p.id,salary:(salary-(p.deductions||0))*rate,rent:p.id==='hk'?p.rent*rate:paths[1].rent,living:(p.other||0)*rate,hkTax:tax*rate,moving:p.id!==currentId,items:ledger,ledgerNet:ledgerFor(p).net}
}
const ledgerContexts=computed(()=>Object.fromEntries(paths.map(p=>[p.id,cashContext(p.id)])));
function preferences(){
  return {weights:[...weights.value],ratings:ratings.value.map(scores=>[...scores])};
}
function reason(row){
  const input=calculatedPreferences.value;
  const main=input.weights.indexOf(Math.max(...input.weights));
  const path=paths.findIndex(p=>p.id===row.id);
  const facts=[`月结余 ¥${fmt(row.monthly)}`,`每月通勤 ${row.hours.toFixed(1)} 小时`,
    `职业成长自评 ${input.ratings[0][path]}/5`,`长期身份规划自评 ${input.ratings[1][path]}/5`];
  return `${factors[main]}是你最看重的几项之一（${input.weights[main]}%），这条路${facts[main]}，这一项拿到 ${Number(row.points[main].toFixed(1))} 分。`;
}
const calculatedPreferences=ref(null);

function usesProfileSalary(path){
  return path.id===currentId||(path.id===sharedId&&customOffer.value===null);
}
function salarySource(path){
  if(path.id===currentId)return '个人资料';
  if(path.id===sharedId)return customOffer.value===null?'沿用当前工资':'自定义假设';
  return editedSalaries.has(path.id)?'自定义假设':'可编辑假设';
}
function pathSalary(path){
  if(!usesProfileSalary(path))return path.id===sharedId?customOffer.value:path.salary;
  if(personal.currency==='USD')return personal.salary*usdRate/(path.currency==='HKD'?path.rate:1);
  if(personal.currency===path.currency)return personal.salary;
  return path.currency==='HKD'?personal.salary/path.rate:personal.salary*hkRate;
}
const referencePaths=computed(()=>paths.map(p=>({
  ...p,isCurrent:p.id===currentId,conversionRate:p.currency==='HKD'?p.rate:paths[0].rate,salary:pathSalary(p),rent:p.id==='hk'?p.rent:paths[1].rent
})));
function applyReference(id,values){
  const path=paths.find(p=>p.id===id);
  if(!path)return;
  if(id!==currentId&&values.salary!==undefined){
    if(id===sharedId){
      customOffer.value=values.salary;
      offerDraft.value=String(values.salary);
      offerError.value='';
    }else{
      path.salary=values.salary;
      editedSalaries.add(id);
    }
  }
  if(values.rent!==undefined)(id==='hk'?path:paths[1]).rent=values.rent;
  if(values.other!==undefined)path.other=values.other;
  if(id!==currentId&&values.deductions!==undefined){autoDeductions[id]=false;path.deductions=values.deductions;}
}
function salaryText(amount,currency){
  return ({HKD:'HK$ ',RMB:'¥ ',USD:'US$ '}[currency]||'')+amount.toLocaleString('zh-CN',{maximumFractionDigits:2});
}
const current=computed(()=>rows.value.find(r=>r.id===currentId));
const orderedRows=computed(()=>current.value
  ?[current.value,...rows.value.filter(r=>r.id!==currentId)]
  :rows.value);
const detailId=ref(null);
const detailResult=computed(()=>rows.value.find(row=>row.id===detailId.value));
// The year simulation is always on the page: it starts on the user's current path (or the best match) and the tabs switch it.
watch([rows,dirty],()=>{
  if(dirty.value||!rows.value.length)return
  if(!rows.value.some(r=>r.id===detailId.value))detailId.value=(rows.value.find(r=>r.id===currentId)||leaders.value[0]||rows.value[0]).id
},{immediate:true});
async function openCashFlow(id){
  if(dirty.value||busy.value)return;
  detailId.value=id;
  await nextTick();
  document.getElementById('year-sim')?.scrollIntoView({behavior:'smooth',block:'start'});
}
async function closeCashFlow(){
  const id=detailId.value;
  detailId.value=null;
  await nextTick();
  document.getElementById('cash-flow-button-'+id)?.focus();
}
function comparison(row){
  const savings=Math.round(row.monthly-current.value.monthly);
  const hours=Number((row.hours-current.value.hours).toFixed(1));
  const action=row.id===sharedId?(row.id==='hk'?'搬到香港住':'搬到深圳住'):'改走'+row.name;
  const money=savings?`${savings>0?'多存':'少存'} ¥${fmt(Math.abs(savings))}`:'结余持平';
  const commute=hours?`${hours>0?'多':'少'}通勤 ${Math.abs(hours)} 小时`:'通勤时间持平';
  const join=savings&&hours&&Math.sign(savings)===Math.sign(hours)?'，但':'，';
  return `${action}，预计每月${money}${join}${commute}。`;
}
const conditionTab=ref('budget');
const conditionTabs=[['budget','预算假设'],['preferences','个人偏好'],['zhihu','知乎案例填预算']];
function navigateConditions(event){
  const index=conditionTabs.findIndex(([id])=>id===conditionTab.value);
  const last=conditionTabs.length-1;
  const next={
    ArrowLeft:(index+last)%conditionTabs.length,
    ArrowRight:(index+1)%conditionTabs.length,
    Home:0,
    End:last
  }[event.key];
  if(next===undefined)return;
  const [target]=conditionTabs[next];
  event.preventDefault();
  conditionTab.value=target;
  event.currentTarget.querySelector('#condition-tab-'+target).focus();
}
const budgetControls=[
  {label:'香港月租',path:0,key:'rent',unit:'HK$',max:25000,step:1,page:500},
  {label:'深圳月租',path:1,key:'rent',unit:'¥',max:25000,step:1,page:500},
  {label:'跨境每日往返时间',path:2,key:'minutes',unit:'分钟',max:360,step:10,page:60}
];
const feedback=ref({});
const pendingFeedback=new Map();
let gesture;
const controlValue=control=>paths[control.path][control.key];
const formatNumber=value=>value.toLocaleString('zh-CN',{maximumFractionDigits:2});
const controlText=(control,value)=>control.key==='rent'
  ?control.unit+formatNumber(value):formatNumber(value)+' 分钟';

// "我的账本": the user's own extra items, shared by the comparison, the 12-month view and the goal.
const ledgerOwner=computed(()=>props.owner||'');
const ledger=reactive(loadLedger(ledgerOwner.value));
function addLedgerItem(item){if(validItem(item)&&ledger.length<60)ledger.push(item)}
function updateLedgerItem(i,delta){const it=ledger[i];if(!it||!Number.isFinite(delta))return;const next=it.amount+delta;if(next>=100&&next<=1e8)it.amount=next}
function moveLedgerItem(i,month){const it=ledger[i];if(!it||it.freq==='monthly'||!Number.isInteger(month)||month<1||month>12)return;it.month=month}
function removeLedgerItem(i){if(i>=0&&i<ledger.length)ledger.splice(i,1)}
// Signed-in users: the ledger also lives on the server, so it follows the account to other devices.
// Local copy stays as a fallback; guests without an account only ever use this browser.
const syncNote=ref(''),erasing=ref(false);let lastSynced='',pushTimer=null,pulled=false;
const snapshot=()=>JSON.stringify(ledger);
async function pullLedger(owner){
  pulled=false;clearTimeout(pushTimer);syncNote.value='';
  if(!owner)return;
  try{
    const r=await api('/api/ledger');
    if(owner!==ledgerOwner.value)return;
    const remote=(r.items||[]).filter(validItem);
    if(remote.length)ledger.splice(0,ledger.length,...remote);
    else if(ledger.length)await api('/api/ledger',{items:JSON.parse(snapshot())});
    lastSynced=snapshot();pulled=true;syncNote.value='已保存在你的账号里';
  }catch{syncNote.value='暂时没连上服务器，先存在这台设备里'}
}
function pushLedger(owner){
  if(!owner||!pulled||snapshot()===lastSynced)return;
  clearTimeout(pushTimer);
  pushTimer=setTimeout(async()=>{
    const body=snapshot();
    try{await api('/api/ledger',{items:JSON.parse(body)});lastSynced=body;syncNote.value='已保存在你的账号里'}catch{syncNote.value='暂时没连上服务器，先存在这台设备里'}
  },800);
}
async function eraseMyData(){
  if(!erasing.value){erasing.value=true;setTimeout(()=>{erasing.value=false},6000);return}
  erasing.value=false;
  try{await api('/api/my-data/erase',{});ledger.splice(0,ledger.length);lastSynced=snapshot();syncNote.value='已清空：账本和时间线计划都删掉了'}catch{syncNote.value='清空失败，请稍后再试'}
}
watch(ledger,()=>{saveLedger(ledgerOwner.value,ledger);pushLedger(ledgerOwner.value)},{deep:true});
// switching account in the same browser must not show someone else's ledger
watch(ledgerOwner,owner=>{ledger.splice(0,ledger.length,...loadLedger(owner));pullLedger(owner)});
onMounted(()=>{pullLedger(ledgerOwner.value)});
onBeforeUnmount(()=>clearTimeout(pushTimer));
// Ledger items enter the comparison as their monthly average (RMB -> the path's own currency).
function ledgerFor(p){const {expense,income}=monthlyAverage(ledger,p.id),rate=p.currency==='HKD'?p.rate:1;return {expense:expense/rate,income:income/rate,net:income-expense}}
function comparisonInput(){
  return {
    paths:paths.map(p=>{const l=ledgerFor(p);return {
      ...p,
      salary:pathSalary(p)+l.income,
      other:p.other+l.expense,
      // The compare API expects rent in the same currency as the path salary.
      rent:p.id==='cross'?paths[1].rent/p.rate:p.rent
    }}),
    preferences:preferences()
  };
}
function beginBudgetGesture(control,mode){
  const input=comparisonInput();
  const settled=rows.value.length&&JSON.stringify(input.paths)===JSON.stringify(calculatedPaths.value);
  const before=settled?Promise.resolve(rows.value):api('/api/compare',input).then(r=>r.rows,()=>null);
  gesture={control,mode,start:controlValue(control),before};
}
function endBudgetGesture(control){
  if(gesture?.control===control)gesture=undefined;
}
function updateBudget(control,value){
  if(value===controlValue(control))return;
  const isolated=gesture?.control!==control;
  if(isolated)beginBudgetGesture(control,'input');
  pendingFeedback.set(control,{...gesture,value});
  feedback.value[control.label]='正在计算本次调整…';
  paths[control.path][control.key]=value;
  if(isolated)endBudgetGesture(control);
}
function budgetKeyDown(control,event){
  if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End','PageUp','PageDown'].includes(event.key))return;
  if(!event.repeat||gesture?.control!==control)beginBudgetGesture(control,'keyboard');
  if(event.key==='PageUp'||event.key==='PageDown'){
    event.preventDefault();
    const value=Math.round(controlValue(control))+(event.key==='PageUp'?control.page:-control.page);
    updateBudget(control,Math.max(0,Math.min(Math.max(control.max,controlValue(control)),value)));
  }
}
function setRent(path,event){
  const input=event.target;
  if(Number.isFinite(input.valueAsNumber)){
    const rent=Math.round(Math.max(0,input.valueAsNumber)*100)/100;
    path.rent=rent;
    if(input.valueAsNumber!==rent)input.value=rent;
  }else if(event.type==='change'){
    input.value=path.rent;
  }
}
function describeBudgetChange(operation,before,after){
  const {control,start,value}=operation;
  const delta=value-start;
  if(delta===0)return control.label+'已经改回调整前的数字。';
  if(!before)return '预算已经更新，找不回调整前的结果了。';
  const difference=(id,key)=>after.find(r=>r.id===id)[key]-before.find(r=>r.id===id)[key];
  if(control.key==='minutes'){
    const hours=difference('cross','hours');
    return `每天${delta<0?'少':'多'}通勤 ${Math.abs(delta)} 分钟，每月约${hours<0?'省':'多花'} ${formatNumber(Math.abs(hours))} 小时。`;
  }
  const saving=amount=>{
    const rounded=Math.round(amount);
    return rounded===0?'结余持平':`${rounded>0?'多存':'少存'} ¥${fmt(Math.abs(rounded))}`;
  };
  const lead=`${control.label}${delta>0?'上调':'下调'} ${controlText(control,Math.abs(delta))}，`;
  if(control.path===0)return lead+`留港每月${saving(difference('hk','monthly'))}。`;
  const sz=saving(difference('sz','monthly')),cross=saving(difference('cross','monthly'));
  return lead+(sz===cross?`深圳工作和跨境通勤每月都${sz}。`:`深圳工作每月${sz}，跨境通勤每月${cross}。`);
}
let timer,requestId=0;let disposed=false;
async function calculate(){
  if(disposed)return;
  clearTimeout(timer);
  const id=++requestId;
  busy.value=true;error.value='';
  try{
    const input=comparisonInput();
    const wages=paths.map(p=>({
      source:salarySource(p),
      amount:usesProfileSalary(p)?personal.salary:pathSalary(p),
      currency:usesProfileSalary(p)?personal.currency:p.currency
    }));
    const r=await api('/api/compare',input);
    if(id!==requestId||disposed)return;
    rows.value=r.rows.map(row=>{
      const index=input.paths.findIndex(p=>p.id===row.id);
      const path=input.paths[index];
      return {...row,name:path.name,expense:path.salary*path.rate-row.monthly,wage:wages[index]};
    });
    calculatedPaths.value=input.paths;
    calculatedPreferences.value=input.preferences;
    dirty.value=false;
    for(const [control,operation] of pendingFeedback){
      operation.before.then(before=>{
        if(id!==requestId||disposed||pendingFeedback.get(control)!==operation)return;
        feedback.value[control.label]=describeBudgetChange(operation,before,r.rows);
        pendingFeedback.delete(control);
      });
    }
    emit('result',{rows:r.rows,profile:profile.value,preferences:input.preferences,factors,paths:input.paths});
  }catch(e){
    if(id!==requestId||disposed)return;
    error.value=e.message;rows.value=[];emit('result',null);
    for(const control of pendingFeedback.keys())feedback.value[control.label]='没算出来，检查一下预算里填的数字。';
    pendingFeedback.clear();
  }finally{if(id===requestId&&!disposed)busy.value=false}
}
watch([paths,weights,ratings,profile,customOffer,editedSalaries],()=>{requestId++;dirty.value=true;busy.value=true;emit('result',null);clearTimeout(timer);timer=setTimeout(calculate,180)},{deep:true})
// Adding or removing a ledger item only changes the money numbers, so refresh them in the background: the page must not
// collapse into a "recalculating" state (that made it jump every time someone tapped + on the year theatre).
watch(ledger,()=>{if(dirty.value||!rows.value.length){requestId++;dirty.value=true;busy.value=true;emit('result',null);clearTimeout(timer);timer=setTimeout(calculate,180);return}clearTimeout(timer);timer=setTimeout(calculate,250)},{deep:true});
onMounted(()=>{
  const a=props.answers;
  const salary={'15,000 以下':13000,'15,000–20,000':17500,'20,000–30,000':25000,'30,000 以上':35000}[a[1]];
  if(salary&&!personal){paths[0].salary=salary;paths[2].salary=salary}
  calculate()
});
onBeforeUnmount(()=>{disposed=true;requestId++;clearTimeout(timer)});
function applyDecisionSuggestion(s){if(s?.path!=='cross'||s.field!=='minutes'||!Number.isInteger(s.value)||s.value<0||s.value>1440)return false;paths.find(p=>p.id==='cross').minutes=s.value;return true}
defineExpose({applyDecisionSuggestion});

</script><template><section id="sim" class="section"><div><form v-if="personal" class="panel" @submit.prevent="emit('save-about',{stage,goal,career,targetCareer})">
  <div class="panel-head"><h3>关于你</h3></div>
  <div class="profile-grid">
    <CareerSelect v-model="career" label="当前职业" :disabled="savingProfile"/>
    <CareerSelect v-model="targetCareer" label="目标职业" :disabled="savingProfile"/>
    <label>人生阶段<select v-model="stage" :disabled="savingProfile"><option value="">请选择</option><option v-for="item in stages" :key="item">{{item}}</option></select></label>
    <label>未来目标<select v-model="goal" :disabled="savingProfile"><option value="">请选择</option><option v-for="item in goals" :key="item">{{item}}</option></select></label>
  </div>
  <p v-if="profileMessage" :class="profileMessage==='资料已保存'?'hint':'error'" role="status">{{profileMessage}}</p>
  <div class="toolbar"><button class="secondary" :disabled="savingProfile">保存关于你</button></div>
</form>
<section class="panel live-controls" aria-labelledby="conditions-title">
  <h3 id="conditions-title">调整比较条件</h3>
  <div class="toolbar" role="tablist" aria-labelledby="conditions-title" @keydown="navigateConditions">
    <button v-for="[id,label] in conditionTabs" :id="'condition-tab-'+id" :key="id"
      type="button" role="tab" :aria-selected="conditionTab===id" :aria-controls="'condition-panel-'+id"
      :tabindex="conditionTab===id?0:-1" :class="conditionTab===id?'primary':'secondary'"
      @click="conditionTab=id">{{label}}</button>
  </div>
  <div class="condition-panels">
    <div id="condition-panel-budget" role="tabpanel" aria-labelledby="condition-tab-budget"
      v-show="conditionTab==='budget'">

  <div class="live-grid budget-sliders">
    <div v-for="control in budgetControls" :key="control.label">
      <label>{{control.label}} <strong>{{controlText(control,controlValue(control))}}</strong>
        <input type="range" min="0" :max="Math.ceil(Math.max(control.max,controlValue(control)))"
          :step="control.step" :value="controlValue(control)" :aria-label="control.label"
          @pointerdown="beginBudgetGesture(control,'pointer')"
          @pointerup="endBudgetGesture(control)" @change="gesture?.mode==='pointer'&&endBudgetGesture(control)" @pointercancel="endBudgetGesture(control)"
          @keydown="budgetKeyDown(control,$event)" @keyup="endBudgetGesture(control)"
          @blur="endBudgetGesture(control)"
          @input="updateBudget(control,$event.target.valueAsNumber)">
      </label>
      <p v-if="feedback[control.label]" class="hint budget-feedback" role="status">{{feedback[control.label]}}</p>
    </div>
  </div>
  <p v-if="answers[4]" class="hint">你的通勤偏好：{{answers[4]}}。实际要通勤多久，最好自己走一趟确认。</p>
<details class="budget-details"><summary>更多工资与开销</summary>
<p v-if="personal?.currency==='USD'" class="hint">美元工资按 1 美元 = 7.2 人民币粗算，不是实时汇率。</p>
<div class="scenario-grid"><article v-for="(p,i) in paths" :key="p.id" class="panel scenario"><div class="scenario-top"><span class="index">0{{i+1}}</span><span class="currency">{{p.currency}} · {{salarySource(p)}}</span></div><h3>{{p.name}}</h3><p>{{p.sub}}</p><p v-if="p.id==='cross'" class="hint">这张卡的工资和开销按港币填，只有深圳月租按人民币；换算后统一用人民币比较。</p><div class="field-grid"><label v-for="(label,key) in keys" :key="key">{{key==='salary'?('月薪（'+p.currency+'）'):key==='rent'?(p.id==='hk'?'香港月租（港币）':'深圳月租（人民币） · 两条深圳居住方案共用'):['other','deductions','travel'].includes(key)?(label+'（'+(p.currency==='HKD'?'港币':'人民币')+'）'):label}}<input v-if="key==='rent'" :value="(p.id==='hk'?p:paths[1]).rent" type="number" min="0" step="0.01"
  @input="setRent(p.id==='hk'?p:paths[1],$event)" @change="setRent(p.id==='hk'?p:paths[1],$event)"><input v-else-if="key==='salary'&&p.id===currentId" :value="pathSalary(p).toFixed(2)" readonly><template v-else-if="key==='salary'&&p.id===sharedId">
  <input type="number" min="0" max="100000000" step="0.01" :value="offerDraft ?? Number(pathSalary(p).toFixed(2))"
    :aria-invalid="Boolean(offerError)" :aria-describedby="offerError?'shared-offer-error':undefined"
    @input="editOffer($event.target)" @blur="validateOffer($event.target)">
  <span v-if="offerError" id="shared-offer-error" class="error" role="status">{{offerError}}</span>
</template><input v-else-if="key==='salary'" v-model.number="p.salary" type="number" min="0" step="0.01"
  @input="Number.isFinite($event.target.valueAsNumber)&&$event.target.valueAsNumber>=0&&editedSalaries.add(p.id)">
<input v-else v-model.number="p[key]"  type="number" :min="key==='rate'?0.0001:0" :step="key==='rate'?0.01:1" @input="key==='deductions'&&(autoDeductions[p.id]=false)"><small v-if="key==='deductions'" class="hint deduction-hint">{{deductionHint(p)}} <button v-if="!autoDeductions[p.id]" type="button" class="secondary" @click.prevent="useEstimate(p)">用估算值</button></small></label></div></article></div></details>
    </div>
    <div id="condition-panel-preferences" role="tabpanel" aria-labelledby="condition-tab-preferences"
      v-show="conditionTab==='preferences'">
    <p>权重是你有多看重这件事；自评是你觉得每条路在这件事上表现怎样，1 分最差，5 分最好。</p>
    <div class="field-grid">
      <label v-for="(name,i) in factors" :key="name">{{i===1?'少通勤的重要程度':name+'权重'}} <strong>{{weights[i]}}%</strong>
        <input type="range" min="0" max="100" step="1" :aria-label="i===1?'少通勤的重要程度':name+'权重'" :value="weights[i]"
          :disabled="savingProfile||(i>=2&&missing(i-2).length>0)"
          @input="changeWeight(i,Number($event.target.value))">
      </label>
    </div>
    <div v-for="(name,i) in factors.slice(2)" :key="name">
      <h3>{{name}} · 个人自评</h3>
      <p v-if="i===1" class="hint">这条路跟你长期想在哪里定居，合不合得来。</p>
      <p v-if="missing(i).length" class="hint">还需评价：{{missing(i).join('、')}}。三条路都打完分，才能调这一项的权重。</p>
      <div class="profile-grid">
        <label v-for="(p,j) in paths" :key="p.id">{{p.name}}
          <select :aria-label="name+' '+p.name" :value="ratings[i][j] ?? ''" :disabled="savingProfile"
            @change="changeRating(i,j,$event.target.value)">
            <option value="">暂不评价</option><option v-for="score in 5" :key="score" :value="score">{{score}} 分</option>
          </select>
        </label>
      </div>
    </div>
    <div class="toolbar"><button class="secondary" :disabled="savingProfile" @click="emit('save-preferences',preferences())">保存生活偏好</button></div>
    <p v-if="preferenceMessage" role="status">{{preferenceMessage}}</p>
    </div>
    <div id="condition-panel-zhihu" role="tabpanel" aria-labelledby="condition-tab-zhihu"
      v-show="conditionTab==='zhihu'">
      <ZhihuBudget :paths="referencePaths" :career="personalProfile?.career" :target-career="personalProfile?.targetCareer"
        :stage="personalProfile?.stage" @apply="applyReference"/>
    </div>
  </div>
</section>
<div v-if="rows.length" id="results" class="results" :aria-busy="dirty">
  <div class="panel-head"><h3>三种生活的账单</h3><span>{{dirty?'预算还在更新，好了以后就能看未来 12 个月':'金额都换算成人民币'}}</span></div>
  <p v-if="current" class="note" aria-live="polite">以{{current.name}}为现状基准，目前每月结余 ¥{{fmt(current.monthly)}}，通勤 {{current.hours.toFixed(1)}} 小时。</p>
  <p v-else-if="personal" class="note" role="status">你现在的工作地和居住地，不在这三条路线里</p>
  <p v-if="ledger.length" class="hint">已经把你在小剧场里加的 {{ledger.length}} 笔算进去了（按每月平均）。在“未来一年模拟”里加减，这里会跟着变。</p>
  <div class="scenario-grid">
    <article v-for="r in orderedRows" :key="r.id" class="panel result" :class="{best:leaders.includes(r)}">
      <div class="panel-head">
        <strong>{{r.name}}</strong>
        <div class="result-tags">
          <span class="tag">{{r.wage.source}}</span>
          <span v-if="r.id===currentId" class="tag">我的现状</span>
          <span v-if="leaders.includes(r)" class="tag">{{leaders.length>1?'并列最高':'综合匹配分最高'}}</span>
        </div>
      </div>
      <p>月薪 {{salaryText(r.wage.amount,r.wage.currency)}}</p>
      <small>月结余 / 人民币</small><div class="money">¥{{fmt(r.monthly)}}</div>
      <div class="bar"><i :class="{negative:r.monthly<0}" :style="{width:Math.min(100,Math.abs(r.monthly)/balanceBarFullWidth*100)+'%'}"></i></div>
      <div class="result-grid"><div><small>月支出 / 人民币</small><b>¥{{fmt(r.expense)}}</b></div><div><small>每月通勤</small><b>{{r.hours.toFixed(1)}} 小时</b></div></div>
      <p v-if="current&&r.id!==currentId">{{comparison(r)}}</p>
      <div class="score"><span>综合匹配分</span><b>{{r.score}} / 100</b></div>
      <p>{{reason(r)}}</p>
      <button :id="'cash-flow-button-'+r.id" type="button" class="secondary" :disabled="dirty||busy"
        @click="openCashFlow(r.id)">看这一年 ↓</button>
    </article>
  </div>
</div>
<p v-else-if="!error" class="note" role="status">正在算你的预算…</p>
<section v-if="rows.length" id="year-sim" class="year-sim" aria-label="未来一年模拟">
  <div class="year-sim-bar"><h3>🎲 未来一年模拟</h3><button type="button" class="secondary" @click="toggleYearSim">{{yearHidden?'显示这个模块':'隐藏这个模块'}}</button></div>
  <template v-if="!yearHidden">
  <div class="year-tabs" role="tablist" aria-label="选一条路看这一年"><button v-for="r in orderedRows" :key="r.id" type="button" role="tab" :aria-selected="detailId===r.id" :disabled="dirty||busy" @click="detailId=r.id">{{r.name}}<small v-if="r.id===currentId">现状</small></button></div>
  <CashFlow v-if="detailId&&detailResult" :key="detailId" inline :result="detailResult" :context="cashContext(detailId)" :busy="dirty&&!error" :error="error" @add-item="addLedgerItem" @remove-item="removeLedgerItem" @update-item="updateLedgerItem" @move-item="moveLedgerItem"/>
  </template>
</section>
<p v-if="error" class="error" role="alert">{{error}}</p><p class="note">匹配分是这三条路之间的相对排名，不代表哪条路“好”。</p><details v-if="rows.length" class="budget-details"><summary>存钱目标 · 多久能存够一笔钱？</summary><FutureStage :rows="rows" :contexts="ledgerContexts"/></details><aside v-if="rows.length" class="privacy-note" aria-label="数据说明"><p><b>你填的数据怎么用</b>：工资、房租和“我的账本”只用来画上面的模拟图，不会发给知乎，也不会给别人看。登录后账本保存在你的账号里，换设备也能接着用；没登录只存在这台浏览器里。我们不需要也不会存身份证号、银行卡号这类信息，请不要填。<span v-if="syncNote" class="privacy-sync"> · {{syncNote}}</span></p><button v-if="ledgerOwner" type="button" class="privacy-erase" :class="{ask:erasing}" @click="eraseMyData">{{erasing?'再点一次确认：删除我保存的账本和时间线计划':'清空我保存的数据'}}</button></aside></div>

</section></template>
<style scoped>.year-sim{margin:26px 0 8px;scroll-margin-top:72px}.year-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.year-tabs button{display:flex;gap:6px;align-items:baseline;padding:8px 16px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:transparent;color:inherit;font:inherit;cursor:pointer}.year-tabs button[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:#fff}.year-tabs small{font-size:13px;opacity:.8}.year-tabs button:disabled{opacity:.55;cursor:default}#results{scroll-margin-top:72px}.year-sim-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}.year-sim-bar h3{margin:0;font-size:17px}
.privacy-note{margin:16px 0 4px;padding:12px 16px;border:2px dashed var(--line,#d8dfd8);border-radius:14px;font-size:15px;line-height:1.7;color:var(--muted,#5c6f64)}.privacy-note p{margin:0 0 8px}.privacy-note b{color:var(--ink,#25483a)}.privacy-sync{color:#438568;font-weight:700}.privacy-erase{padding:5px 14px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:14px;color:var(--muted,#5c6f64)}.privacy-erase.ask{border-color:#c8786f;color:#a24b42;font-weight:700}
</style>
