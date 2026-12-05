'use strict';
const {answerThemes}=require('./answer-themes');
const fs=require('node:fs'),path=require('node:path');
const {matchRules}=require('./rules'),{signals,isOfficialUrl}=require('./trust'),{detect}=require('./conflicts');
const snapshotDate='2026-12-03';
const fixtures={identity:['zhihu-iang','global-iang'],tax:['zhihu-tax','global-tax'],commute:['zhihu-commute']};
function checkpoint(name,profile={}){
 if(!Object.hasOwn(fixtures,name))throw Error('未知主题');
 const raw=fixtures[name].flatMap(f=>{const x=JSON.parse(fs.readFileSync(path.join(__dirname,'../fixtures',f+'.json'),'utf8'));return (x.Data?.Items||[]).map(it=>({...it,origin:f.startsWith('global')?'全网搜索':'知乎'}))});
 return analyze(name,profile,raw,{mode:'offline',date:snapshotDate});
}
function analyze(name,profile,raw,{mode='live',date=new Date().toISOString().slice(0,10)}={}){
 const seen=new Set();const items=raw.filter(it=>{if(typeof it.Title!=='string')return false;let k;try{const u=new URL(it.Url);u.hash='';for(const p of [...u.searchParams.keys()])if(p.startsWith('utm_'))u.searchParams.delete(p);k=u.href}catch{return false}if(seen.has(k))return false;seen.add(k);return true}).slice(0,30);
 const matched=matchRules(profile,name);
 const rules=[...matched.applicable,...matched.notApplicable].map(r=>({id:r.id,label:r.label,conclusion:r.conclusion,caveat:r.caveat,source:r.official,sourceName:r.officialName,sourceType:isOfficialUrl(r.official)?'政府网站（待核验）':'第三方解读',status:'静态规则，尚未独立核验',asOf:r.asOf,relation:r.undetermined?'待确认':matched.notApplicable.includes(r)?'不匹配日期条件':'匹配日期条件'}));
 const cards=items.map((it,i)=>{const s=signals(it,{today:date});return {index:i,title:it.Title.slice(0,300),excerpt:String(it.ContentText||it.Summary||'').slice(0,400),url:s.url,source:it.origin,sourceType:isOfficialUrl(s.url)?'政府域名（待核验）':'其他来源',signals:s,metadata:{contentId:typeof it.ContentID==='string'?it.ContentID:null,contentType:it.ContentType||null,commentCount:it.CommentCount??null,voteUpCount:it.VoteUpCount??null,authorityLevel:it.AuthorityLevel??null,rankingScore:it.RankingScore??null,createTime:it.CreateTime??null,comments:Array.isArray(it.CommentInfoList)?it.CommentInfoList.slice(0,5).map(x=>String(x?.Content||'').slice(0,600)):[]}}});
 const divergence=detect(items,{checkpoint:name});
 return {name,mode,snapshotDate:date,rules,cards,themes:answerThemes(name,items),divergence:{conflicts:divergence.conflicts.slice(0,12),conditional:divergence.conditional.slice(0,12),unclear:divergence.unclear.slice(0,12),claimCount:divergence.claimCount},notice:(mode==='live'?'实时检索摘要；':'离线检索快照；')+'关键词识别仅提示可能的差异，不证明结论正确。'};
}
module.exports={checkpoint,analyze,snapshotDate};
