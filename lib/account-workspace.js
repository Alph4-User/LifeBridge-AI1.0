'use strict';
const {createHash,randomUUID}=require('node:crypto');
const {database}=require('./accounts');
const {store:ledgerStore,MAX_ITEMS}=require('./ledger-store');
const {validItem}=require('../src/ledger.mjs');
const {BUDGET_FIELDS,PATH_IDS,comparisonPaths,defaultBudget,legacyWeight}=require('../src/budget.mjs');
const {compare}=require('./decision');
const {SearchError}=require('./zhihu');

const amount=(value,max=1e8)=>Number.isFinite(value)&&value>=0&&value<=max;
function cleanBudget(value){
 if(value===null)return null;
 if(!Array.isArray(value?.paths)||value.paths.length!==3||
    typeof value.autoDeductions!=='object'||!value.autoDeductions||
    !Array.isArray(value.editedSalaries)||value.editedSalaries.some(id=>!PATH_IDS.includes(id)))throw new SearchError('预算格式无效',400);
 const paths=PATH_IDS.map(id=>{
  const row=value.paths.find(p=>p?.id===id);
  const fields=BUDGET_FIELDS.filter(key=>id!=='cross'||key!=='rent');
  if(!row||!fields.every(key=>amount(row[key]))||row.rate<0.0001||row.minutes>1440||
     typeof value.autoDeductions[id]!=='boolean')throw new SearchError('请检查预算金额、汇率和通勤时间',400);
  return {id,...Object.fromEntries(fields.map(key=>[key,row[key]]))};
 });
 return {paths,autoDeductions:Object.fromEntries(PATH_IDS.map(id=>[id,value.autoDeductions[id]])),
  editedSalaries:[...new Set(value.editedSalaries)]};
}

function cleanGoal(goal){
 if(goal===null)return null;
 if(typeof goal?.name!=='string'||goal.name.length>20||!amount(goal.amount,1e9)||goal.amount<=0)
  throw new SearchError('请检查存钱目标名称和金额',400);
 return {name:goal.name.trim(),amount:goal.amount};
}

function checkItems(items){
 if(!Array.isArray(items)||items.length>MAX_ITEMS||!items.every(validItem))
  throw new SearchError('请检查账本条目',400);
 return items;
}

function store(db=database()){
 const ledger=ledgerStore(db);
 const career=require('./career-store').store(db);
 const read=db.prepare('SELECT budget,goal,revision FROM account_workspace WHERE uid=?');
 const put=db.prepare('INSERT INTO account_workspace VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET budget=excluded.budget,goal=excluded.goal,revision=excluded.revision');
 function get(uid){
  const row=read.get(uid), {items,updated}=ledger.get(uid);
  return {budget:row?.budget?JSON.parse(row.budget):null,goal:row?.goal?JSON.parse(row.goal):null,
   items,careerVersion:career.version(uid),canImportLedger:updated===null,version:createHash('sha256').update(JSON.stringify([String(uid),row?.revision??null,updated,items])).digest('hex')};
 }
 function erase(uid,input){
  db.exec('BEGIN IMMEDIATE');
  try{
   const current=get(uid);
   if(input.version!==current.version||input.careerVersion!==current.careerVersion)
    throw new SearchError('其他设备已更新预算或时间线，请重新读取后再确认清空',409);
   ledger.clear(uid);
   db.prepare('DELETE FROM career_plans WHERE uid=?').run(uid);
   db.prepare('INSERT INTO career_drafts VALUES(?,NULL,?) ON CONFLICT(uid) DO UPDATE SET settings=NULL,revision=excluded.revision').run(uid,randomUUID());
   const cleared=get(uid);
   db.exec('COMMIT');
   return cleared;
  }catch(error){db.exec('ROLLBACK');throw error}
 }
 return {get,erase,save(uid,input){
  const budget=cleanBudget(input.budget),goal=cleanGoal(input.goal);
  checkItems(input.items);
  if(input.requestId!==undefined && (typeof input.requestId!=='string'||!/^[A-Za-z0-9-]{16,64}$/.test(input.requestId)))
   throw new SearchError('保存请求编号无效',400);
  // Only an exact retry of the most recent commit can receive its acknowledgement.
  const revision=input.requestId?createHash('sha256').update(JSON.stringify([String(uid),input.version,input.requestId,budget,goal,input.items])).digest('hex'):randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try{
   const current=get(uid);
   if(input.requestId && read.get(uid)?.revision===revision){
    db.exec('COMMIT');
    return current;
   }
   if(input.version!==current.version)throw new SearchError('其他设备已更新，请重新读取账号数据',409);
   put.run(uid,JSON.stringify(budget),JSON.stringify(goal),revision);
   if(JSON.stringify(current.items)!==JSON.stringify(input.items))ledger.write(uid,input.items);
   const saved=get(uid);
   db.exec('COMMIT');
   return saved;
  }catch(error){db.exec('ROLLBACK');throw error}
 }};
}

function compareBudget(budget,items,profile,preferences,weight){
 const paths=comparisonPaths(budget,profile,items);
 return compare({paths,preferences,weight},{derived:true});
}

function preview(input,profile){
 try{return compareBudget(cleanBudget(input.budget)||defaultBudget(),checkItems(input.items),profile,input.preferences)}
 catch(error){if(error instanceof SearchError)throw error;throw new SearchError(error.message,400)}
}

function budgetAnalysis(data,profile,answers){
 if(!data.budget&&!data.items.length&&!data.goal)return null;
 const rows=compareBudget(data.budget||defaultBudget(),data.items,profile,profile.preferences,legacyWeight(profile,answers));
 return {rows,goalAmount:data.goal?.amount??null};
}

module.exports={store,budgetAnalysis,preview};
