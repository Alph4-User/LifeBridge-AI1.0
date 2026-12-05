'use strict';
const {SearchError}=require('./zhihu');
const {database}=require('./accounts');
const {wallet,fingerprint}=require('./pet-wallet');
function store(db=database()){
 db.exec('CREATE TABLE IF NOT EXISTS career_plans (uid INTEGER PRIMARY KEY, plan TEXT NOT NULL, progress TEXT NOT NULL)');
 const get=uid=>{const row=db.prepare('SELECT plan,progress FROM career_plans WHERE uid=?').get(uid);return row?{plan:JSON.parse(row.plan),progress:JSON.parse(row.progress)}:{plan:null,progress:{}}};
 return {get,save(uid,plan){
  const old=get(uid),progress={};
  for(const t of plan.tasks)if(old.progress[t.id]===true)progress[t.id]=true;
  db.prepare('INSERT INTO career_plans(uid,plan,progress) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET plan=excluded.plan,progress=excluded.progress').run(uid,JSON.stringify(plan),JSON.stringify(progress));
  return {plan,progress};
 },complete(uid,input){
  const {plan,progress}=get(uid);
  if(!plan||input.generatedAt!==plan.generatedAt)throw new SearchError('计划已经更新，请刷新后重试',409);
  if(typeof input.done!=='boolean'||!plan.tasks.some(t=>t.id===input.id))throw new SearchError('任务无效',400);
  const w=wallet(db),task=plan.tasks.find(t=>t.id===input.id);
  return w.atomic(()=>{
   const wasDone=progress[input.id]===true;
   if(input.done)progress[input.id]=true;else delete progress[input.id];
   db.prepare('UPDATE career_plans SET progress=? WHERE uid=?').run(JSON.stringify(progress),uid);
   // Task identity is independent of regeneration dates and search settings.
   const key=fingerprint(task.title+'|'+task.city);
   const reward=input.done&&!wasDone?w.grant(uid,'career',key):{amount:0,reason:'already',wallet:w.state(uid)};
   // Stage bonus: once per user per stage, ever (so regenerating plans cannot farm it).
   let milestone=null;
   if(input.done&&!wasDone){
    const total=plan.tasks.length,done=plan.tasks.filter(t=>progress[t.id]).length,pct=Math.floor(done/total*100);
    const STAGES=[[25,2],[50,3],[75,4],[100,6]];
    for(const [at,coins] of STAGES){
     if(pct<at)continue;
     const g=w.grant(uid,'milestone','stage'+at,coins);
     if(g.amount){milestone={stage:at,amount:g.amount};reward.wallet=g.wallet}
    }
   }
   return {progress,reward,milestone};
  });
 }};
}
module.exports={store};
