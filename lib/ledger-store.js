'use strict';
const {database}=require('./accounts');
const {validItem}=require('../src/ledger.mjs');
const {randomUUID}=require('node:crypto');
const MAX_ITEMS=60;
function store(db=database()){
 db.exec('CREATE TABLE IF NOT EXISTS user_ledger (uid INTEGER PRIMARY KEY, items TEXT NOT NULL, updated TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS account_workspace (uid INTEGER PRIMARY KEY, budget TEXT, goal TEXT, revision TEXT NOT NULL)');
 function get(uid){
  const row=db.prepare('SELECT items,updated FROM user_ledger WHERE uid=?').get(uid);
  if(!row)return {items:[],updated:null};
  const items=JSON.parse(row.items);
  if(!Array.isArray(items))throw new Error('Invalid saved ledger');
  return {items,updated:row.updated};
 }
 function write(uid,items){
  const clean=items.filter(validItem).slice(0,MAX_ITEMS).map(i=>({name:i.name.trim(),kind:i.kind,amount:i.amount,freq:i.freq,...(i.month!==undefined?{month:i.month}:{}),...(i.source!==undefined?{source:i.source}:{}),...(i.year!==undefined?{year:i.year}:{}),...(i.yearMonth!==undefined?{yearMonth:i.yearMonth}:{}),paths:[...new Set(i.paths)]}));
  const updated=new Date().toISOString();
  db.prepare('INSERT INTO user_ledger(uid,items,updated) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET items=excluded.items,updated=excluded.updated').run(uid,JSON.stringify(clean),updated);
  return {items:clean,updated};
 }
 return {get,write,
  async save(uid,items){
   if(!Array.isArray(items))throw Object.assign(new Error('账本格式不对'),{status:400});
   db.exec('BEGIN IMMEDIATE');
   try{
    // Legacy requests carry no revision. An existing empty row records an explicit clear.
    const previous=get(uid);
    if((previous.updated!==null && previous.items.length===0) ||
       db.prepare('SELECT 1 FROM account_workspace WHERE uid=?').get(uid))
     throw Object.assign(new Error('请刷新页面后保存账本'),{status:409});
    const result=write(uid,items);
    db.exec('COMMIT');
    return result;
   }catch(error){db.exec('ROLLBACK');throw error}
  },
  clear(uid){
   write(uid,[]);
   db.prepare('INSERT INTO account_workspace(uid,revision) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET budget=NULL,goal=NULL,revision=excluded.revision').run(uid,randomUUID());
  }};
}
module.exports={store,MAX_ITEMS};
