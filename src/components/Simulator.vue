<script setup>
import {reactive,ref,computed,onMounted,onBeforeUnmount,watch,nextTick} from 'vue';import {api,fmt} from '../api.js';import FutureStage from './FutureStage.vue';
import CashFlow from './CashFlow.vue';
import CareerSelect from './CareerSelect.vue';
import ZhihuBudget from './ZhihuBudget.vue';
import {estimateDeductions} from '../tax.mjs';
import {loadLedger,saveLedger,monthlyAverage,validItem,moveLedgerEntry} from '../ledger.mjs';
import {BUDGET_FIELDS,currentPath,sharedPath,pathSalary as budgetSalary,comparisonPaths,defaultBudget,legacyWeight} from '../budget.mjs';
const emit=defineEmits(['result','save-about','save-preferences','workspace-saved']);const props=defineProps({answers:{type:Array,default:()=>[]},personalProfile:Object,stages:Array,goals:Array,savingProfile:Boolean,profileMessage:String,preferenceMessage:String,owner:{type:String,default:''}});
const stage=ref(''),goal=ref(''),career=ref(''),targetCareer=ref('');
const profile=computed(()=>({career:props.personalProfile?.career ?? props.answers[0],stage:props.personalProfile?.stage ?? '',goal:props.answers[3]}));
watch(()=>profile.value.stage,value=>{stage.value=value},{immediate:true});
const customGoalOption='custom';
const customGoal=ref('');
watch(()=>profile.value.goal,value=>{
  const custom=Boolean(value)&&!props.goals.includes(value);
  goal.value=custom?customGoalOption:(value||'');
  customGoal.value=custom?value:'';
},{immediate:true});
function saveAbout(){
  const selectedGoal=goal.value===customGoalOption?customGoal.value.trim():goal.value;
  emit('save-about',{stage:stage.value,goal:selectedGoal,career:career.value,targetCareer:targetCareer.value});
}
watch(()=>props.personalProfile?.career,value=>{career.value=value??''},{immediate:true});
watch(()=>props.personalProfile?.targetCareer,value=>{targetCareer.value=value??''},{immediate:true});
const pathLabels={
  hk:{name:'留港工作生活',sub:'香港工作 · 香港居住',currency:'HKD'},
  sz:{name:'深圳工作生活',sub:'深圳工作 · 深圳居住',currency:'RMB'},
  cross:{name:'跨境通勤',sub:'香港工作 · 深圳居住',currency:'HKD'}
};
const initialBudget=defaultBudget();
const paths=reactive(initialBudget.paths.map(p=>({...p,...pathLabels[p.id]})));
const keys={salary:'月薪',rent:'月租',other:'其他月支出',deductions:'税费及扣款',travel:'月通勤费用',rate:'汇率 RMB / 本币',minutes:'每日往返分钟'};const rows=ref([]),error=ref(''),busy=ref(false),dirty=ref(true);const leaders=computed(()=>rows.value.filter(r=>r.score===Math.max(...rows.value.map(row=>row.score))));
const balanceBarFullWidth=30000;
const calculatedPaths=ref([]);
const YEAR_KEY='lifebridge.yearsim.hidden'
const yearHidden=ref(false);try{yearHidden.value=localStorage.getItem(YEAR_KEY)==='1'}catch{}
function toggleYearSim(){yearHidden.value=!yearHidden.value;try{localStorage.setItem(YEAR_KEY,yearHidden.value?'1':'0')}catch{}}
const personal=props.personalProfile;
const currentId=currentPath(personal);
const sharedId=sharedPath(currentId);
const editedSalaries=reactive(new Set());
const offerDraft=ref(null),offerError=ref('');
function editOffer(path,input){
  offerDraft.value=input.value;
  if(input.value!==''&&input.validity.valid){
    path.salary=input.valueAsNumber;
    editedSalaries.add(path.id);
    offerError.value='';
  }
}
function validateOffer(input){
  offerError.value=input.value===''?'请填写月薪金额。':input.validity.valid?'':'请输入有效月薪金额。';
}
const factors=['每月结余','通勤时间','职业成长','长期身份规划'];
const initialWeight=legacyWeight(personal,props.answers);
const weights=ref(personal?.preferences?.weights.slice() ?? [initialWeight,100-initialWeight,0,0]);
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
const autoDeductions=reactive(initialBudget.autoDeductions);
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
  const rate=p.rate,salary=pathSalary(p)
  const tax=p.id==='sz'||!autoDeductions[p.id]?0:(deductionEstimate(p).parts.find(x=>x.label.startsWith('薪俸税'))?.amount||0)
  return {path:p.id,salary:(salary-(p.deductions||0))*rate,rent:p.id==='cross'?paths[1].rent:p.rent*rate,living:(p.other||0)*rate,hkTax:tax*rate,moving:p.id!==currentId,items:ledger,ledgerNet:ledgerNet(p.id)}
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
  return path.id===currentId||(path.id===sharedId&&!editedSalaries.has(path.id));
}
function salarySource(path){
  if(path.id===currentId)return '个人资料';
  if(path.id===sharedId)return editedSalaries.has(path.id)?'自定义假设':'沿用当前工资';
  return editedSalaries.has(path.id)?'自定义假设':'可编辑假设';
}
function pathSalary(path){return budgetSalary(path,paths,personal,[...editedSalaries])}
const referencePaths=computed(()=>paths.map(p=>({
  ...p,isCurrent:p.id===currentId,conversionRate:p.currency==='HKD'?p.rate:paths[0].rate,salary:pathSalary(p),rent:p.id==='hk'?p.rent:paths[1].rent
})));
function applyReference(id,values){
  const path=paths.find(p=>p.id===id);
  if(!path)return;
  if(id!==currentId&&values.salary!==undefined){
    path.salary=values.salary;
    editedSalaries.add(id);
    if(id===sharedId){offerDraft.value=String(values.salary);offerError.value=''}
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
const ledger=reactive([]);
function addLedgerItem(item){
  if(ledger.length>=60){syncNote.value='账本最多保存 60 笔，请先删除一笔';return}
  if(validItem(item))ledger.push(item)
}
function updateLedgerItem(i,delta){const it=ledger[i];if(!it||!Number.isFinite(delta))return;const next=it.amount+delta;if(next>=100&&next<=1e8)it.amount=next}
function moveLedgerItem(i,yearMonth){
  const next=moveLedgerEntry(ledger[i],yearMonth);
  if(next)ledger.splice(i,1,next);
}
function removeLedgerItem(i){if(i>=0&&i<ledger.length)ledger.splice(i,1)}
const goalSettings=reactive({name:'',amount:''});
const syncNote=ref('正在读取账号数据…'),erasing=ref(false),ready=ref(false),syncing=ref(false);
const blocked=ref(false),clearing=ref(false),legacyItems=ref([]),saveFailed=ref(false);
let version, careerVersion, pendingSave, lastSaved, hasSavedBudget=false, importedLegacy=false, saveTimer, eraseTimer, savingRequest, readingRequest;
function budgetSnapshot(){
  return {
    paths:paths.map(p=>({id:p.id,...Object.fromEntries(BUDGET_FIELDS.filter(k=>k in p).map(k=>[k,p[k]]))})),
    autoDeductions:{...autoDeductions},editedSalaries:[...editedSalaries]
  };
}
const defaults=budgetSnapshot();
function snapshot(){
  const budget=budgetSnapshot();
  const {name,amount}=goalSettings;
  return {
    budget:hasSavedBudget||JSON.stringify(budget)!==JSON.stringify(defaults)?budget:null,
    goal:name===''&&amount===''?null:{name,amount},
    items:JSON.parse(JSON.stringify(ledger))
  };
}
function applyWorkspace(data){
  const budget=data.budget||defaults;
  paths.forEach((p,i)=>Object.assign(p,budget.paths[i]));
  Object.assign(autoDeductions,budget.autoDeductions);
  const offer=budget.paths.find(p=>p.id===sharedId);
  offerDraft.value=offer&&budget.editedSalaries.includes(offer.id)?String(offer.salary):null;
  offerError.value='';
  editedSalaries.clear();
  budget.editedSalaries.forEach(id=>editedSalaries.add(id));
  syncDeductions();
  Object.assign(goalSettings,data.goal||{name:'',amount:''});
  ledger.splice(0,ledger.length,...data.items);
  hasSavedBudget=!!data.budget;
  importedLegacy=false;
  version=data.version;
  careerVersion=data.careerVersion;
  pendingSave=null;
  legacyItems.value=data.canImportLedger?loadLedger(ledgerOwner.value):[];
  lastSaved=JSON.stringify(snapshot());
}
function pullWorkspace(){
  if(!readingRequest)readingRequest=readWorkspace().finally(()=>{readingRequest=null});
  return readingRequest;
}
async function readWorkspace(){
  ready.value=false;blocked.value=false;saveFailed.value=false;clearTimeout(saveTimer);
  syncNote.value='正在读取账号数据…';
  try{
    const data=await api('/api/workspace');
    if(disposed)return;
    applyWorkspace(data);
    emit('workspace-saved',data.version);
    ready.value=true;
    syncNote.value=data.budget||data.goal||data.items.length?'已同步至账号，修改后自动保存':'预算、目标和账本将自动保存至账号';
    calculate();
  }catch(e){syncNote.value='读取账号数据失败：'+e.message}
}
function saveWorkspace(){
  if(!savingRequest)savingRequest=writeWorkspace().finally(()=>{savingRequest=null});
  return savingRequest;
}
async function flushWorkspace(){
  if(!ready.value)return true;
  while(pendingSave||JSON.stringify(snapshot())!==lastSaved){
    const inFlight=savingRequest;
    if(inFlight){await inFlight;continue}
    if(!await saveWorkspace())return false;
  }
  return true;
}
async function writeWorkspace(){
  clearTimeout(saveTimer);
  if(!ready.value||syncing.value||blocked.value||disposed)return;
  if(!pendingSave){
    const data=snapshot();
    if(JSON.stringify(data)===lastSaved)return;
    if(data.goal&&(!Number.isFinite(data.goal.amount)||data.goal.amount<=0||data.goal.amount>1e9)){
      syncNote.value='存钱目标需要有效金额，修改暂未保存';return;
    }
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    const requestId=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
    pendingSave={payload:{version,requestId,...data},snapshot:JSON.stringify(data)};
  }
  const attempt=pendingSave;
  syncing.value=true;saveFailed.value=false;syncNote.value='正在保存…';
  try{
    const saved=await api('/api/workspace',attempt.payload);
    if(disposed)return;
    pendingSave=null;
    version=saved.version;
    hasSavedBudget=!!saved.budget;
    lastSaved=attempt.snapshot;
    if(!saved.canImportLedger)legacyItems.value=[];
    if(importedLegacy&&saved.items.length){
      importedLegacy=false;
      saveLedger(ledgerOwner.value,[]);
    }
    syncNote.value='已自动保存至账号';
    emit('workspace-saved',saved.version);
    if(JSON.stringify(snapshot())!==lastSaved)saveTimer=setTimeout(saveWorkspace,250);
    return true;
  }catch(e){
    if(e.status && e.status<500)pendingSave=null;
    blocked.value=e.status===409;
    saveFailed.value=!blocked.value;
    syncNote.value=blocked.value?'其他设备已保存更新。请重新读取账号数据；本次修改尚未保存。':pendingSave?'保存结果尚未确认，请重试保存。':'修改暂未保存：'+e.message;
  }finally{syncing.value=false}
}
function importLegacy(){
  if(!ready.value||blocked.value||ledger.length||!legacyItems.value.length)return;
  importedLegacy=true;
  ledger.push(...legacyItems.value);
}
async function eraseMyData(){
  if(!ready.value||syncing.value||blocked.value)return;
  if(!erasing.value){erasing.value=true;eraseTimer=setTimeout(()=>{erasing.value=false},6000);return}
  clearTimeout(eraseTimer);clearTimeout(saveTimer);
  erasing.value=false;syncing.value=true;clearing.value=true;
  try{
    const cleared=await api('/api/my-data/erase',{version,careerVersion});
    if(disposed)return;
    saveLedger(ledgerOwner.value,[]);
    applyWorkspace(cleared);
    saveFailed.value=false;
    emit('workspace-saved',cleared.version);
    calculate();
    syncNote.value='已清空账号预算、存钱目标、账本和时间线';
  }catch(e){
    blocked.value=e.status===409||!e.status||e.status>=500;
    syncNote.value=e.status===409?e.message:blocked.value?'清空结果尚未确认，请重新读取账号数据。':'清空失败：'+e.message;
  }finally{syncing.value=false;clearing.value=false}

}
watch(()=>JSON.stringify(snapshot()),body=>{
  if(!ready.value||(!pendingSave&&body===lastSaved)||blocked.value)return;
  clearTimeout(saveTimer);
  saveFailed.value=false;
  syncNote.value='修改后自动保存…';
  saveTimer=setTimeout(saveWorkspace,450);
});
function warnUnsaved(event){
  if(ready.value&&(pendingSave||JSON.stringify(snapshot())!==lastSaved)){event.preventDefault();event.returnValue=''}
}
onMounted(()=>window.addEventListener('beforeunload',warnUnsaved));
onBeforeUnmount(()=>{
  clearTimeout(saveTimer);clearTimeout(eraseTimer);
  window.removeEventListener('beforeunload',warnUnsaved);
});
// Ledger items enter the comparison as their monthly average (RMB -> the path's own currency).
function ledgerNet(id){const {expense,income}=monthlyAverage(ledger,id);return income-expense}
function comparisonInput(){
  const budget=budgetSnapshot();
  return {
    paths:comparisonPaths(budget,personal,ledger).map((p,i)=>({...paths[i],...p})),
    request:{budget,items:ledger,preferences:preferences()}
  };
}
function beginBudgetGesture(control,mode){
  const input=comparisonInput();
  const settled=rows.value.length&&JSON.stringify(input.paths)===JSON.stringify(calculatedPaths.value);
  const before=settled?Promise.resolve(rows.value):api('/api/compare',input.request).then(r=>r.rows,()=>null);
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
  if(disposed||!ready.value)return;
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
    const r=await api('/api/compare',input.request);
    if(id!==requestId||disposed)return;
    rows.value=r.rows.map(row=>{
      const index=input.paths.findIndex(p=>p.id===row.id);
      const path=input.paths[index];
      return {...row,name:path.name,expense:path.salary*path.rate-row.monthly,wage:wages[index]};
    });
    calculatedPaths.value=input.paths;
    calculatedPreferences.value=input.request.preferences;
    dirty.value=false;
    for(const [control,operation] of pendingFeedback){
      operation.before.then(before=>{
        if(id!==requestId||disposed||pendingFeedback.get(control)!==operation)return;
        feedback.value[control.label]=describeBudgetChange(operation,before,r.rows);
        pendingFeedback.delete(control);
      });
    }
    emit('result',{rows:r.rows,profile:profile.value,preferences:input.request.preferences,factors,paths:input.paths});
  }catch(e){
    if(id!==requestId||disposed)return;
    error.value=e.message;rows.value=[];emit('result',null);
    for(const control of pendingFeedback.keys())feedback.value[control.label]='没算出来，检查一下预算里填的数字。';
    pendingFeedback.clear();
  }finally{if(id===requestId&&!disposed)busy.value=false}
}
watch([paths,weights,ratings,profile,editedSalaries],()=>{requestId++;dirty.value=true;busy.value=true;emit('result',null);clearTimeout(timer);timer=setTimeout(calculate,180)},{deep:true})
// Adding or removing a ledger item only changes the money numbers, so refresh them in the background: the page must not
// collapse into a "recalculating" state (that made it jump every time someone tapped + on the year theatre).
watch(ledger,()=>{requestId++;if(dirty.value||!rows.value.length){dirty.value=true;busy.value=true;emit('result',null);clearTimeout(timer);timer=setTimeout(calculate,180);return}clearTimeout(timer);timer=setTimeout(calculate,250)},{deep:true});
onMounted(()=>{
  const a=props.answers;
  const salary={'15,000 以下':13000,'15,000–20,000':17500,'20,000–30,000':25000,'30,000 以上':35000}[a[1]];
  if(salary&&!personal){paths[0].salary=salary;paths[2].salary=salary}
  pullWorkspace()
});
onBeforeUnmount(()=>{disposed=true;requestId++;clearTimeout(timer)});
function applyDecisionSuggestion(s){if(!ready.value||s?.path!=='cross'||s.field!=='minutes'||!Number.isInteger(s.value)||s.value<0||s.value>1440)return false;paths.find(p=>p.id==='cross').minutes=s.value;return true}
defineExpose({applyDecisionSuggestion,flushWorkspace});

</script><template><section id="sim" class="section"><p class="hint" role="status">{{syncNote}}</p>
<button v-if="!ready || blocked" class="secondary" type="button" :disabled="syncing" @click="pullWorkspace">{{blocked?'重新读取服务器版本（放弃本次修改）':'重试读取账号数据'}}</button>
<button v-else-if="saveFailed && !syncing" class="secondary" type="button" @click="saveWorkspace">重试保存</button>
<button v-if="ready && !blocked && legacyItems.length && !ledger.length" class="secondary" type="button" @click="importLegacy">导入此设备的旧账本（{{legacyItems.length}} 笔）</button>
<div :inert="!ready || clearing || undefined"><form v-if="personal" class="panel" @submit.prevent="saveAbout">
  <div class="panel-head"><h3>关于你</h3></div>
  <div class="profile-grid">
    <CareerSelect v-model="career" label="当前职业" :disabled="savingProfile"/>
    <CareerSelect v-model="targetCareer" label="目标职业" :disabled="savingProfile"/>
    <label>人生阶段<select v-model="stage" :disabled="savingProfile"><option value="">请选择</option><option v-for="item in stages" :key="item">{{item}}</option></select></label>
    <label>未来目标<select v-model="goal" :disabled="savingProfile"><option value="">请选择</option><option v-for="item in goals" :key="item">{{item}}</option><option :value="customGoalOption">自定义目标（手动填写）</option></select></label>
    <label v-if="goal===customGoalOption">自定义目标<input v-model="customGoal" maxlength="100" required pattern=".*\S.*" title="请输入你的未来目标" placeholder="例如：积累两年工作经验后回深圳发展" :disabled="savingProfile"></label>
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

  <p class="hint">预填预算是情境假设。请用你自己的金额和通勤时间替换；当前路径的工资来自账号档案。</p>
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
    @input="editOffer(p,$event.target)" @blur="validateOffer($event.target)">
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
  <p v-if="ledger.length" class="hint">周期条目按月平均计入这张账单。一次性条目在指定年月计入未来模拟。</p>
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
<p v-if="error" class="error" role="alert">{{error}}</p><p class="note">匹配分是这三条路之间的相对排名，不代表哪条路“好”。</p><details v-if="rows.length" class="budget-details"><summary>存钱目标 · 多久能存够一笔钱？</summary><FutureStage :rows="rows" :contexts="ledgerContexts" :goal="goalSettings"/></details><aside v-if="ready" class="privacy-note" aria-label="数据说明"><p><b>你填的数据怎么用</b>：预算、账本和存钱目标保存在账号里，用于比较和模拟。预算中的预填数字是可编辑的情境假设。财务数据不会随顾问请求发给知乎。</p><button v-if="ledgerOwner" :disabled="syncing||blocked" type="button" class="privacy-erase" :class="{ask:erasing}" @click="eraseMyData">{{erasing?'再点一次确认：删除预算、存钱目标、账本和时间线':'清空预算、目标、账本和时间线'}}</button></aside></div>

</section></template>
<style scoped>.year-sim{margin:26px 0 8px;scroll-margin-top:72px}.year-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.year-tabs button{display:flex;gap:6px;align-items:baseline;padding:8px 16px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:transparent;color:inherit;font:inherit;cursor:pointer}.year-tabs button[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:#fff}.year-tabs small{font-size:13px;opacity:.8}.year-tabs button:disabled{opacity:.55;cursor:default}#results{scroll-margin-top:72px}.year-sim-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}.year-sim-bar h3{margin:0;font-size:17px}
.privacy-note{margin:16px 0 4px;padding:12px 16px;border:2px dashed var(--line,#d8dfd8);border-radius:14px;font-size:15px;line-height:1.7;color:var(--muted,#5c6f64)}.privacy-note p{margin:0 0 8px}.privacy-note b{color:var(--ink,#25483a)}.privacy-sync{color:#438568;font-weight:700}.privacy-erase{padding:5px 14px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:14px;color:var(--muted,#5c6f64)}.privacy-erase.ask{border-color:#c8786f;color:#a24b42;font-weight:700}
</style>
