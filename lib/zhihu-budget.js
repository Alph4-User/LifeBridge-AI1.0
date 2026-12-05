'use strict';

const {SearchError}=require('./zhihu');
const cities={hk:['香港','香港'],sz:['深圳','深圳'],cross:['香港','深圳']};
const stages=['港校应届毕业生','工作 1–3 年','职业转型','正在找工作'];
const moneyUnit='(?:HKD|HK\\$|港币|港元|RMB|CNY|人民币)';
const number='(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?';
const money=new RegExp(`(?:${moneyUnit}\\s*${number}(?:\\s*万)?|${number}(?:\\s*万)?\\s*(?:元\\s*)?${moneyUnit})`,'gi');
const approxOrRange=/大约|左右|以上|以下|至少|区间|起步|(?:约|近)\s*(?:HKD|HK\$|港币|港元|RMB|CNY|人民币|\d)|\d\s*(?:—|–|-|~|～|至|到)\s*(?:HKD|HK\$|港币|港元|RMB|CNY|人民币)?\s*\d/i;
const labels={
  salary:/月薪|每月工资|月工资|每月薪资/,
  rent:/月租|每月房租|每月租金/,
  other:/其他月支出|其他月开销|每月其他(?:开销|支出)/
};

function budgetPath(path){return typeof path==='string'&&Object.hasOwn(cities,path)?path:null;}

function budgetQuery({path,career,stage}={}){
  if(!budgetPath(path)||typeof career!=='string'||!career.trim()||career.length>60
    || /[@\r\n\d]{4,}|[@\r\n]/.test(career))throw new SearchError('请选择备选路径，并填写有效的检索职业',400);
  if(stage && !stages.includes(stage))throw new SearchError('请选择有效的人生阶段',400);
  const [work,home]=cities[path];
  return [career.trim(),stage,work+'工作',home+'居住','月薪 月租 实际开销'].filter(Boolean).join(' ');
}

function budgetCases(items,path,reasons){
  const results=[];
  for(const item of items){
    const url=new URL(item.Url);
    if(url.hostname!=='zhihu.com'&&!url.hostname.endsWith('.zhihu.com')){
      reasons?.add('来源不是知乎帖子');
      continue;
    }
    const text=[item.Title,item.ContentText].join('\n');
    if(!cities[path].every(city=>text.includes(city))){
      reasons?.add('帖子未明确提及所选路径的城市');
      continue;
    }
    const fields={};
    for(const [key,label] of Object.entries(labels)){
      const matches=new Map();
      for(const sentence of text.split(/[。；;！!？?\n，]/)){
        const offset=sentence.search(label);
        if(offset<0)continue;
        if(approxOrRange.test(sentence)){
          reasons?.add('金额为估算或区间');
          continue;
        }
        const tail=sentence.slice(offset).replace(label,'').trim();
        const found=[...tail.matchAll(money)];
        if(found.length!==1)continue;
        const prefix=tail.slice(0,found[0].index);
        const suffix=tail.slice(found[0].index+found[0][0].length);
        if(/^\s*[／/]\s*[日天年]/.test(suffix))reasons?.add('金额周期与月度字段不一致');
        if(!/^(?:[\s:：=为是]|税前|税后|到手|实发|实际|含税)*$/.test(prefix)
          || /^(?:\d|[.,]\d|\s*(?:[kK]\b|[／/]\s*[日天年]))/.test(suffix))continue;
        const literal=found[0][0];
        const amount=Number(literal.match(new RegExp(number))?.[0].replaceAll(',',''))*(literal.includes('万')?10000:1);
        if(!Number.isFinite(amount)||amount<0||amount>1e8)continue;
        const currency=/HKD|HK\$|港币|港元/i.test(literal)?'HKD':'RMB';
        const net=/税后|到手|实发/.test(sentence),gross=/税前/.test(sentence);
        const basis=net===gross?'unknown':net?'net':'gross';
        matches.set([amount,currency,key==='salary'?basis:''].join('/'),{amount,currency,basis,evidence:sentence.trim().slice(0,150)});
      }
      if(matches.size===1)fields[key]=matches.values().next().value;
      if(matches.size>1)reasons?.add('同一字段有多组不同金额或口径');
    }
    if(!Object.keys(fields).length)continue;
    const epoch=item.CreateTime||item.EditTime;
    const date=epoch?new Date(epoch<1e12?epoch*1000:epoch):null;
    results.push({title:item.Title,url:item.Url,date:date&&Number.isFinite(+date)?date.toISOString().slice(0,10):null,
      dateType:item.CreateTime?'发布':'更新',fields});
  }
  return results;
}
// search() supplies URL-validated, deduplicated items from this request.
function budgetResults(items,path,reasons){
  const cases=budgetCases(items,path,reasons);
  const eligibleUrls=new Set(cases.map(candidate=>candidate.url));
  const references=items.filter(item=>!eligibleUrls.has(item.Url)).map(item=>({
    title:item.Title || '无标题资料',url:item.Url,excerpt:(item.ContentText || '').slice(0,400)
  }));
  return {retrievedCount:items.length,cases,references};
}
// Upstream explanations can contain private text. Keep only recognized, fixed summaries.
function budgetEmptyReason(value){
  const reason=value.slice(0,240);
  if(/时间范围内|所选时间范围|指定时间范围/.test(reason))return '指定时间范围内没有匹配内容';
  if(/关键词过于具体|关键词太具体|关键词过窄/.test(reason))return '关键词范围过窄';
  if(/收录|索引/.test(reason))return '知乎索引暂无匹配内容';
  if(/没有匹配|无匹配|未找到|没有找到|暂无相关|no (?:matching )?results/i.test(reason))return '未找到匹配内容';
  return reason.trim()?'知乎提供的说明无法安全显示':'';
}
module.exports={budgetEmptyReason,budgetPath,budgetQuery,budgetCases,budgetResults};
