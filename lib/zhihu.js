'use strict';
const endpoints={zhihu:'zhihu_search',global:'global_search'};
class SearchError extends Error{constructor(message,status=502){super(message);this.status=status}}
function configured(){return Boolean(process.env.ZHIHU_API_KEY?.trim())}
async function search(kind,query,{count=8,sortBy,filter,searchDB='all',fetcher=globalThis.fetch,key=process.env.ZHIHU_API_KEY,signal}={}){
 if(!Object.hasOwn(endpoints,kind))throw new SearchError('未知搜索类型',400);
 if(typeof query!=='string'||!query.trim()||query.length>200)throw new SearchError('搜索关键词须为1–200字',400);
 if(!Number.isInteger(count)||count<1||count>(kind==='zhihu'?10:20))throw new SearchError('搜索数量无效',400);
 if(!key?.trim())throw new SearchError('尚未配置知乎 Access Secret',503);
 const url=new URL('https://developer.zhihu.com/api/v1/content/'+endpoints[kind]);
 url.searchParams.set('Query',query.trim());url.searchParams.set('Count',String(count));
 if(kind==='zhihu'&&sortBy!==undefined){
  const m=typeof sortBy==='string'&&/^(CommentCount|VoteUpCount|EditTime|CreateTime)(?::(asc|desc|none)?(?::\((\d*),(\d*)\))?)?$/i.exec(sortBy);
  if(!m||!['CommentCount','VoteUpCount','EditTime','CreateTime'].includes(m[1])||(m[3]&&m[4]&&BigInt(m[3])>BigInt(m[4])))throw new SearchError('SortBy 参数无效',400);
  url.searchParams.set('SortBy',sortBy);
 }
 if(kind==='global'){
  if(!['all','realtime','static'].includes(searchDB))throw new SearchError('SearchDB 参数无效',400);
  url.searchParams.set('SearchDB',searchDB);
  if(filter!==undefined){if(typeof filter!=='string'||!filter.trim()||filter.length>500)throw new SearchError('Filter 参数无效',400);url.searchParams.set('Filter',filter)}
 }
 let response;
 try{response=await fetcher(url,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+key.trim(),'X-Request-Timestamp':String(Math.floor(Date.now()/1000)),'Content-Type':'application/json'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)})}catch{throw new SearchError('知乎接口连接失败或超时')}
 if(!response.ok)throw new SearchError(response.status===401||response.status===403?'知乎鉴权失败，请核对密钥及权限':response.status===429?'知乎接口请求过多或额度受限':'知乎接口暂不可用',response.status===429?429:502);
 let raw;try{raw=await response.json()}catch{throw new SearchError('知乎返回格式异常')}
 if(raw?.Code!==0){
  const errors={10001:['知乎请求参数错误',400],20001:['知乎鉴权失败，请核对密钥及系统时间',502],30001:['知乎接口频率受限',429],90001:['知乎服务内部错误',502]};
  const [message,status]=errors[raw?.Code]||['知乎接口未返回成功结果，请检查权限或额度',502];throw new SearchError(message,status);
 }
 if(!Array.isArray(raw?.Data?.Items))throw new SearchError('知乎返回格式异常');
 const clean=v=>typeof v==='string'?v.replace(/<\/?em>/gi,'').slice(0,6000):'';
 const seen=new Set(),items=[];
 const filterCounts={missingLink:0,invalidLink:0,duplicate:0,invalidItem:0,overLimit:Math.max(0,raw.Data.Items.length-count)};
 for(const item of raw.Data.Items.slice(0,count)){
  if(!item){filterCounts.invalidItem++;continue}
  if(typeof item.Url!=='string'||!item.Url.trim()){filterCounts.missingLink++;continue}
  if(typeof item.Title!=='string'){filterCounts.invalidItem++;continue}
  let url;
  try{url=new URL(item.Url)}catch{filterCounts.invalidLink++;continue}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password){filterCounts.invalidLink++;continue}
  if(seen.has(url.href)){filterCounts.duplicate++;continue}
  seen.add(url.href);
  items.push({Title:clean(item.Title).slice(0,300),ContentText:clean(item.ContentText),Url:url.href,ContentID:typeof item.ContentID==='string'?item.ContentID:null,ContentType:clean(item.ContentType),AuthorName:clean(item.AuthorName),AuthorBadgeText:clean(item.AuthorBadgeText),Headline:clean(item.Headline).slice(0,240),AuthorAvatar:clean(item.AuthorAvatar),AuthorBadge:clean(item.AuthorBadge),CommentCount:Number.isInteger(item.CommentCount)?item.CommentCount:null,VoteUpCount:Number.isInteger(item.VoteUpCount)?item.VoteUpCount:null,AuthorityLevel:clean(item.AuthorityLevel),RankingScore:Number.isFinite(item.RankingScore)?item.RankingScore:null,CreateTime:Number.isFinite(item.CreateTime)?item.CreateTime:null,CommentInfoList:Array.isArray(item.CommentInfoList)?item.CommentInfoList.slice(0,5).map(c=>({Content:clean(c?.Content).slice(0,600)})).filter(c=>c.Content):[],EditTime:Number.isFinite(item.EditTime)?item.EditTime:null,origin:kind==='zhihu'?'知乎':'全网搜索'});
 }
 return {items,returnedCount:raw.Data.Items.length,filterCounts,hasMore:raw.Data.HasMore===true,searchHashId:clean(raw.Data.SearchHashId),emptyReason:clean(raw.Data.EmptyReason)};
}
module.exports={search,configured,SearchError};