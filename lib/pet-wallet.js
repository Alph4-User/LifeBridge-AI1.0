'use strict';
const {createHash}=require('node:crypto');
const {SearchError}=require('./zhihu');
const RULES={profile:{amount:10,limit:1},career:{amount:1,limit:4},post:{amount:5,limit:2},answer:{amount:3,limit:3},milestone:{amount:0,limit:4}};
const CATALOG=[{id:'bow',name:'蝴蝶结',price:5,type:'decoration'},{id:'glasses',name:'圆框眼镜',price:8,type:'decoration'},{id:'scarf',name:'围巾',price:10,type:'decoration'},{id:'crown',name:'小皇冠',price:15,type:'decoration'},{id:'dance',name:'跳舞',price:8,type:'action'},{id:'wink',name:'爱心眨眼',price:5,type:'action'}];
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const fingerprint=s=>createHash('sha256').update(String(s).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')).digest('hex');
function wallet(db){
 db.exec("CREATE TABLE IF NOT EXISTS pet_ledger(uid INTEGER NOT NULL,kind TEXT NOT NULL,ref TEXT NOT NULL,delta INTEGER NOT NULL,day TEXT NOT NULL,created TEXT NOT NULL,PRIMARY KEY(uid,kind,ref)); CREATE TABLE IF NOT EXISTS pet_inventory(uid INTEGER NOT NULL,item TEXT NOT NULL,PRIMARY KEY(uid,item)); CREATE TABLE IF NOT EXISTS pet_equipment(uid INTEGER PRIMARY KEY,item TEXT);");
 const balance=uid=>Number(db.prepare('SELECT COALESCE(SUM(delta),0) AS n FROM pet_ledger WHERE uid=?').get(uid).n);
 const count=(uid,kind)=>Number(db.prepare('SELECT COUNT(*) AS n FROM pet_ledger WHERE uid=? AND kind=? AND day=? AND delta>0').get(uid,kind,day()).n);
 const state=uid=>({balance:balance(uid),catalog:CATALOG,owned:db.prepare('SELECT item FROM pet_inventory WHERE uid=?').all(uid).map(r=>r.item),equipped:db.prepare('SELECT item FROM pet_equipment WHERE uid=?').get(uid)?.item||null,today:Object.fromEntries(Object.keys(RULES).map(k=>[k,{used:count(uid,k),...RULES[k]}])),history:db.prepare('SELECT kind,delta,created FROM pet_ledger WHERE uid=? ORDER BY rowid DESC LIMIT 20').all(uid)});
 function atomic(fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}
 function grant(uid,kind,ref,bonus){const rule=RULES[kind];if(!rule)throw Error('Unknown reward');if(db.prepare('SELECT 1 FROM pet_ledger WHERE uid=? AND kind=? AND ref=?').get(uid,kind,ref))return {amount:0,reason:'already',wallet:state(uid)};if(count(uid,kind)>=rule.limit)return {amount:0,reason:'limit',wallet:state(uid)};db.prepare('INSERT INTO pet_ledger VALUES(?,?,?,?,?,?)').run(uid,kind,ref,bonus||rule.amount,day(),new Date().toISOString());return {amount:bonus||rule.amount,reason:'earned',wallet:state(uid)}}
 function buy(uid,id){return atomic(()=>{const item=CATALOG.find(x=>x.id===id);if(!item)throw new SearchError('商品不存在',400);if(db.prepare('SELECT 1 FROM pet_inventory WHERE uid=? AND item=?').get(uid,id))return state(uid);if(balance(uid)<item.price)throw new SearchError('金币不足',409);db.prepare('INSERT INTO pet_inventory VALUES(?,?)').run(uid,id);db.prepare('INSERT INTO pet_ledger VALUES(?,?,?,?,?,?)').run(uid,'purchase',id,-item.price,day(),new Date().toISOString());return state(uid)})}
 function equip(uid,id){if(id!==null&&(!CATALOG.some(x=>x.id===id&&x.type==='decoration')||!db.prepare('SELECT 1 FROM pet_inventory WHERE uid=? AND item=?').get(uid,id)))throw new SearchError('尚未拥有该装饰',403);db.prepare('INSERT INTO pet_equipment VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET item=excluded.item').run(uid,id);return state(uid)}
 return {state,grant,atomic,buy,equip};
}
module.exports={wallet,fingerprint,RULES};
