'use strict';
// "我的账本" kept with the account, so it follows the user to another device.
// What is stored: the items the user typed (name, kind, amount, frequency, month, path) and a timestamp.
// What is not: ID numbers, bank details, employer names. Used only to draw the simulation; never sent to Zhihu.
const {database}=require('./accounts');
const MAX_ITEMS=60;
let validator;
async function validItemFn(){return validator??=(await import('../src/ledger.mjs')).validItem}
function store(db=database()){
 db.exec('CREATE TABLE IF NOT EXISTS user_ledger (uid INTEGER PRIMARY KEY, items TEXT NOT NULL, updated TEXT NOT NULL)');
 const get=uid=>{
  const row=db.prepare('SELECT items,updated FROM user_ledger WHERE uid=?').get(uid);
  if(!row)return {items:[],updated:null};
  try{const items=JSON.parse(row.items);return {items:Array.isArray(items)?items:[],updated:row.updated}}catch{return {items:[],updated:row.updated}}
 };
 return {get,
  async save(uid,items){
   if(!Array.isArray(items))throw Object.assign(new Error('账本格式不对'),{status:400});
   const ok=await validItemFn();
   // Keep only well-formed items and rebuild them field by field, so nothing unexpected is stored.
   const clean=items.filter(ok).slice(0,MAX_ITEMS).map(i=>({name:String(i.name).trim().slice(0,20),kind:i.kind,amount:Math.round(Number(i.amount)),freq:i.freq,...(i.month!==undefined?{month:i.month}:{}),paths:[...i.paths]}));
   const updated=new Date().toISOString();
   db.prepare('INSERT INTO user_ledger(uid,items,updated) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET items=excluded.items,updated=excluded.updated').run(uid,JSON.stringify(clean),updated);
   return {items:clean,updated};
  },
  // "Delete my data": the ledger and the saved timeline plan go; coins and the account stay.
  erase(uid){
   db.prepare('DELETE FROM user_ledger WHERE uid=?').run(uid);
   try{db.prepare('DELETE FROM career_plans WHERE uid=?').run(uid)}catch{}
   return {ok:true};
  }};
}
module.exports={store,MAX_ITEMS};
