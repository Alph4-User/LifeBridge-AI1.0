'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
// Exercise the actual standalone pet ledger without requiring a Canvas DOM.
const pet=fs.readFileSync(path.join(__dirname,'../src/lib/lifebridge-pet.js'),'utf8');
const body=pet.slice(pet.indexOf('  var MISSIONS = ['),pet.indexOf('  function renderMissions(){'));
const instantiate=new Function('o','S','localStorage','refreshUI','renderMissions','homeOpen','say','play','emit',body+'\nreturn {completeMission,totalPoints,missionPoints,lvl,readMissions,missionDone};');
function fixture(){
 const data=new Map();
 const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const noop=()=>{};
 return (key,points=0,enabled=true,storage=store)=>instantiate({storageKey:key,missionsEnabled:enabled},{pts:points},storage,noop,noop,false,noop,noop,noop);
}
test('mission rewards are idempotent across reloads and tabs and isolated by account',()=>{
 const make=fixture(),a=make('a',7),tab=make('a',7),b=make('b',7);
 assert.equal(a.completeMission('profile'),true);
 assert.equal(a.totalPoints(),10);
 assert.equal(a.completeMission('profile'),false);
 assert.equal(tab.completeMission('profile'),false);
 assert.equal(tab.totalPoints(),10);
 assert.equal(make('a',7).totalPoints(),10);
 assert.equal(b.totalPoints(),7);
 assert.equal(b.completeMission('profile'),true);
 for(const id of ['compare','policy','action'])assert.equal(a.completeMission(id),true);
 assert.equal(a.missionPoints(),15);
 assert.equal(a.totalPoints(),22);
 assert.equal(a.lvl(),5);
});
test('guest, unknown task, and storage failure do not award coins',()=>{
 const make=fixture(),guest=make('guest',7,false),a=make('a');
 assert.equal(guest.completeMission('profile'),false);
 assert.equal(guest.totalPoints(),7);
 assert.equal(a.completeMission('unknown'),false);
 const fail=make('fail',0,true,{getItem:()=>null,setItem:()=>{throw Error('quota')}});
 assert.equal(fail.completeMission('profile'),false);
 assert.equal(fail.totalPoints(),0);
});
