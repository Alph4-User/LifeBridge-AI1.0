'use strict';
const {randomUUID}=require('node:crypto');
const {SearchError}=require('./zhihu');
const {database}=require('./accounts');
const {wallet,fingerprint}=require('./pet-wallet');
function store(db=database()){
 db.exec('CREATE TABLE IF NOT EXISTS career_plans (uid INTEGER PRIMARY KEY, plan TEXT NOT NULL, progress TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS career_drafts (uid INTEGER PRIMARY KEY, settings TEXT, revision TEXT NOT NULL)');
 const draftRow=db.prepare('SELECT settings,revision FROM career_drafts WHERE uid=?');
 function get(uid){
  const row=db.prepare('SELECT plan,progress FROM career_plans WHERE uid=?').get(uid);
  const draft=draftRow.get(uid);
  return {plan:row?JSON.parse(row.plan):null,progress:row?JSON.parse(row.progress):{},
   draft:draft?.settings?JSON.parse(draft.settings):null,version:draft?.revision??null};
 }
 function change(uid,version,operation){
  db.exec('BEGIN IMMEDIATE');
  try{
   const old=get(uid);
   if(version!==undefined&&version!==old.version)throw new SearchError('其他设备已更新职业规划，请重新读取',409);
   operation(old);
   const saved=get(uid);
   db.exec('COMMIT');
   return saved;
  }catch(error){db.exec('ROLLBACK');throw error}
 }
 function writeDraft(uid,settings){
  db.prepare('INSERT INTO career_drafts VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET settings=excluded.settings,revision=excluded.revision')
   .run(uid,JSON.stringify(settings),randomUUID());
 }
 return {get,version(uid){return draftRow.get(uid)?.revision??null},
  saveDraft(uid,settings,version){return change(uid,version,()=>writeDraft(uid,settings))},
  save(uid,plan,version){return change(uid,version,old=>{
   const progress={};
   for(const t of plan.tasks)if(old.progress[t.id]===true)progress[t.id]=true;
   db.prepare('INSERT INTO career_plans(uid,plan,progress) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET plan=excluded.plan,progress=excluded.progress').run(uid,JSON.stringify(plan),JSON.stringify(progress));
   writeDraft(uid,plan.settings);
  })},
  complete(uid,input){
   const w=wallet(db);
   return w.atomic(()=>{
   const {plan,progress,version}=get(uid);
   if(input.version!==version)throw new SearchError('任务进度已更新，请重新读取职业规划',409);
   if(!plan||input.generatedAt!==plan.generatedAt)throw new SearchError('计划已经更新，请刷新后重试',409);
   const task=plan.tasks.find(t=>t.id===input.id);
   if(typeof input.done!=='boolean'||!task)throw new SearchError('任务无效',400);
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
   let nextVersion=version;
   if(input.done!==wasDone){
    nextVersion=randomUUID();
    db.prepare('INSERT INTO career_drafts(uid,revision) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET revision=excluded.revision').run(uid,nextVersion);
   }
   return {progress,reward,milestone,version:nextVersion};
  });
 }};
}
module.exports={store};
