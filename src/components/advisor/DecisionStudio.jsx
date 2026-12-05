import { expandCitations } from './citations.mjs';
import React,{useState,useEffect,useRef} from 'react';
import './studio.css';
import {drawPetFace,FACE_W,FACE_H} from '../../lib/pixel-face.js';
function PetFace(){const ref=useRef(null);useEffect(()=>{const g=ref.current?.getContext('2d');if(!g)return;drawPetFace(g);if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const t=setInterval(()=>{drawPetFace(g,{blink:true});setTimeout(()=>drawPetFace(g),160)},3600);return()=>clearInterval(t)},[]);return <canvas ref={ref} width={FACE_W} height={FACE_H} style={{width:'46px',height:'auto',imageRendering:'pixelated'}}/>}
import AnswerSources from './AnswerSources.jsx';
import careerList from '../../careers.json';
const jobs=careerList.filter(c=>!c.profileOnly).map(c=>c.name);
const cities=['香港','深圳','珠海','澳门','广州','佛山','惠州','东莞','中山','江门','肇庆'];
const modes=['综合比较','法律法规与执业资格','最新人才与产业政策','地区差异与职业发展','就业权益与跨境合规'];
function safe(s){try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}}
function parse(raw){try{const o=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));if(typeof o?.summary!=='string')return null;const strs=(v,n)=>Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,n):[];const columns=strs(o.columns,4);return {...o,columns,rows:Array.isArray(o.rows)?o.rows.filter(r=>Array.isArray(r)&&r.length===columns.length&&r.every(x=>typeof x==='string')).slice(0,4):[],policies:Array.isArray(o.policies)?o.policies.filter(p=>p&&['title','region','date','detail'].every(k=>typeof p[k]==='string')).slice(0,3):[],actions:strs(o.actions,3),risks:strs(o.risks,2)}}catch{return null}}
function CiteText({value,refs=[]}){return expandCitations(value).split(/(\[\d+\])/g).map((s,i)=>{const m=/^\[(\d+)\]$/.exec(s);const url=m&&safe(refs.find(x=>x.index===Number(m[1]))?.url);return url?<a key={i} href={url} target="_blank" rel="noreferrer">{s}</a>:<React.Fragment key={i}>{m?'[来源待核实]':s}</React.Fragment>})}
function Report({item}){const b=item.brief;const t=value=><CiteText value={value} refs={item.refs}/>;return <article className="lb-report">
<header><span className="lb-kicker">DECISION BRIEF</span><h2>{item.nav?.career||'职业咨询'}</h2><p>{item.nav?.cities.join(' / ')||item.question}</p></header>
{item.partial&&<p className="lb-warning">有几项没搜到，资料可能不全。</p>}
{!item.refs.length&&<p className="lb-warning">这次没拿到来源，重要的结论请自己核实。</p>}
{!b?<div className="lb-section"><h3>原始回答（没能整理成表格）</h3><p className="lb-raw">{t(item.content)}</p></div>:<>
<div className="lb-summary"><span>01 / 核心结论</span><p>{t(b.summary)}</p></div>
{b.columns.length>1&&b.rows.length>0&&<section className="lb-section"><h3>02 / 关键差异</h3><div className="lb-table" tabIndex={0} aria-label="地区比较表"><table><thead><tr>{b.columns.map((v,i)=><th key={i} scope="col">{v}</th>)}</tr></thead><tbody>{b.rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{t(v)}</td>)}</tr>)}</tbody></table></div></section>}
{!!b.policies.length&&<section className="lb-section"><h3>03 / 政策与法规</h3><div className="lb-policies">{b.policies.map((p,i)=><article key={i}><span className="lb-tag">{p.region}</span><h4>{p.title}</h4><small>{p.date}</small><p>{t(p.detail)}</p></article>)}</div></section>}
<div className="lb-bottom">{!!b.actions.length&&<section className="lb-section"><h3>下一步行动</h3><ol>{b.actions.map((x,i)=><li key={i}>{t(x)}</li>)}</ol></section>}{!!b.risks.length&&<section className="lb-section"><h3>限制与待核实</h3><ul>{b.risks.map((x,i)=><li key={i}>{t(x)}</li>)}</ul></section>}</div></>}
<AnswerSources item={item}/></article>}
export default function DecisionStudio({profile,initialQuestion}){
 const [career,setCareer]=useState(profile?.career||''),[selected,setSelected]=useState(['香港','深圳','珠海']),[mode,setMode]=useState(modes[0]),[question,setQuestion]=useState(initialQuestion||''),[reports,setReports]=useState([]),[history,setHistory]=useState([]),[nav,setNav]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[stage,setStage]=useState(''),[active,setActive]=useState(0),[more,setMore]=useState(false);
 const request=useRef(null),lock=useRef(false),output=useRef(null);
 const [panelWidth,setPanelWidth]=useState(300),[collapsed,setCollapsed]=useState(false);
 const layout=useRef(null);
 function resize(e){
  if(e.button!==0)return;
  e.preventDefault();
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function drag(e){
  if(!e.currentTarget.hasPointerCapture(e.pointerId)||!layout.current)return;
  const rect=layout.current.getBoundingClientRect();
  setPanelWidth(Math.round(Math.max(230,Math.min(480,rect.width*.44,e.clientX-rect.left))));
 }
 function keyResize(e){
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  setPanelWidth(w=>Math.max(230,Math.min(480,e.key==='Home'?230:e.key==='End'?480:w+(e.key==='ArrowRight'?20:-20))));
 }
 useEffect(()=>{if(profile?.career)setCareer(old=>old||profile.career)},[profile?.career]);useEffect(()=>{if(initialQuestion)setQuestion(initialQuestion)},[initialQuestion]);useEffect(()=>()=>request.current?.abort(),[]);
 function toggle(city){setSelected(old=>old.includes(city)?old.filter(x=>x!==city):old.length<3?[...old,city]:old)}
 async function run(text,navigator,newSession=false){
  text=text.trim();if(!text||lock.current)return;lock.current=true;setBusy(true);setError('');setStage('在搜知乎和官方资料……');const ctrl=new AbortController();request.current=ctrl;
  const previous=reports[active];
  const next=[...(newSession?[]:(previous?.messages||history)),{role:'user',content:text}].slice(-20);
  try{
   const res=await fetch('/api/advisor/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:ctrl.signal,body:JSON.stringify({stream:true,navigator,messages:next,profile:profile?{career:profile.career,work:profile.work,home:profile.home}:null})});
   if(!res.ok){const d=await res.json();throw Error(d.error||'请求失败')}
   if(!res.body)throw Error('这个浏览器不支持边收边显示');
   const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='',raw='',refs=[],partial=false,done=false;
   try{while(!done){const chunk=await reader.read();buffer+=decoder.decode(chunk.value,{stream:!chunk.done});let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trimEnd();buffer=buffer.slice(i+1);if(!line.startsWith('data:'))continue;const e=JSON.parse(line.slice(5));if(e.type==='sources'){refs=Array.isArray(e.cards)?e.cards:[];partial=!!e.partial;setStage('在整理差异和政策……')}if(e.type==='delta')raw+=e.content;if(e.type==='error')throw Error(e.message);if(e.type==='done')done=true}if(chunk.done)break}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
   if(!done||!raw.trim())throw Error('回答没有完整收到');
   const brief=parse(raw);const item={question:text,nav:navigator,content:raw,brief,refs,partial,messages:[...next,{role:'assistant',content:(brief?JSON.stringify(brief):raw).slice(0,8000)}].slice(-20)};
   setReports(old=>[item,...old].slice(0,30));setActive(0);setHistory(item.messages);setNav(navigator);setQuestion('');if(output.current)output.current.scrollTop=0; if(window.innerWidth<=800)setTimeout(()=>output.current?.scrollIntoView({block:'start',behavior:'smooth'}),100);
  }catch(e){setError(e.name==='AbortError'?'已经停了':e.message||'请求失败')}finally{lock.current=false;request.current=null;setBusy(false);setStage('')}
 }
 function generate(){if(!career.trim()||!selected.length)return;const n={career:career.trim(),cities:[...selected],dimension:mode};run('请比较'+n.career+'在'+n.cities.join('、')+'的'+n.dimension+'，给出关键差异、最新政策及具体行动。',n,true)}
 const item=reports[active];
 return <section className="lb-studio">
 <div className="lb-hero"><div><span className="lb-kicker">LIFEBRIDGE / CAREER INTELLIGENCE</span><h1>大湾区职业咨询台</h1><p>职业发展 · 政策法规 · 跨境机会</p></div><div className="lb-bay" aria-hidden="true"><svg viewBox="0 0 260 164" role="presentation"><defs><linearGradient id="lbSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfe5e8"/><stop offset="1" stopColor="#9cc7cf"/></linearGradient></defs><rect x="2" y="2" width="256" height="160" rx="22" className="lb-bay-land"/><path className="lb-bay-sea" d="M120 6 C124 26 118 40 124 58 C112 76 96 90 80 118 L74 156 Q74 160 80 160 L238 160 Q258 160 258 140 L258 118 L196 124 C176 112 160 92 146 66 C140 46 134 24 132 6 Z" fill="url(#lbSea)"/><path className="lb-bay-wave" d="M96 140 q8 -5 16 0 t16 0 M150 146 q8 -5 16 0 t16 0"/><path className="lb-bay-route r1" d="M170 82 Q182 96 190 111"/><path className="lb-bay-route r2" d="M170 82 Q132 70 86 100"/><path className="lb-bay-route r3" d="M190 111 Q140 140 86 102"/><g className="lb-pin gz"><circle cx="126" cy="16" r="3.4"/><text x="136" y="20">广州</text></g><g className="lb-pin sz"><circle cx="170" cy="82" r="6"/><text x="180" y="80">深圳</text></g><g className="lb-pin hk"><circle cx="190" cy="111" r="6"/><text x="200" y="124">香港</text></g><g className="lb-pin zh"><circle cx="86" cy="100" r="6"/><text x="16" y="94">珠海</text></g><g className="lb-pin mo"><circle cx="94" cy="118" r="2.6"/><text x="30" y="124">澳门</text></g></svg></div></div>
 <div ref={layout} className={"lb-layout"+(collapsed?" lb-collapsed":"")} style={{"--lb-panel":panelWidth+"px"}}><aside className="lb-controls"><div className="lb-kicker">01 / EXPLORE</div><h2>选择你的方向</h2><label>职业方向<input list="lb-jobs" value={career} maxLength={80} onChange={e=>setCareer(e.target.value)} placeholder="搜索或输入职业" disabled={busy}/><datalist id="lb-jobs">{jobs.map(j=><option key={j} value={j}/>)}</datalist></label><div className="lb-field">对比城市 <small>{selected.length}/3</small></div><div className="lb-chips">{[...new Set([...cities.slice(0,3),...selected,...(more?cities:[])])].map(c=><button key={c} type="button" aria-pressed={selected.includes(c)} className={selected.includes(c)?'on':''} disabled={busy||(!selected.includes(c)&&selected.length>=3)} onClick={()=>toggle(c)}>{c}</button>)}<button type="button" onClick={()=>setMore(!more)}>{more?'收起':'更多城市 +'}</button></div><div className="lb-field">关注维度</div><div className="lb-modes">{modes.map(m=><button key={m} type="button" aria-pressed={mode===m} className={mode===m?'on':''} disabled={busy} onClick={()=>setMode(m)}>{m}<span>›</span></button>)}</div><button className="lb-primary" disabled={busy||!career.trim()||!selected.length} onClick={generate}>生成决策简报 <span>↗</span></button><p className="lb-note">实时搜知乎 · 优先看官方资料<br/>职业和城市会发给知乎。</p>{reports.length>1&&<div className="lb-history"><h3>历史简报</h3>{reports.map((r,i)=><button key={i} className={active===i?'on':''} onClick={()=>setActive(i)}>{r.nav?.career||r.question} · {r.nav?.cities.join('/')||'咨询'}</button>)}</div>}</aside>
 {!collapsed&&<div className="lb-divider" role="separator" aria-label="调整侧栏宽度" aria-orientation="vertical" aria-valuemin={230} aria-valuemax={480} aria-valuenow={panelWidth} tabIndex={0} onPointerDown={resize} onPointerMove={drag} onKeyDown={keyResize} onDoubleClick={()=>setPanelWidth(300)}><span/></div>}
 <section className="lb-results" ref={output} aria-busy={busy}><div className="lb-resultbar"><div className="lb-result-title"><button className="lb-sidebar-toggle" type="button" aria-expanded={!collapsed} onClick={()=>setCollapsed(x=>!x)}>{collapsed?"展开筛选":"收起筛选"}</button><span className="lb-kicker">02 / YOUR BRIEF</span></div><button type="button" disabled={busy} onClick={()=>{setReports([]);setHistory([]);setNav(null);setError('');setActive(0)}}>新对话</button></div>{busy&&<div className="lb-progress" role="status"><span className="lb-spinner"/>{stage}<button onClick={()=>request.current?.abort()}>停止</button></div>}{error&&<p className="lb-warning" role="alert">{error}</p>}{item?<Report item={item}/>:<div className="lb-empty"><span className="lb-compass" aria-hidden="true"><PetFace/></span><h2>选一个职业，看看在几座城市分别会怎样。</h2><p>选好方向和城市，给你一份简短的城市对比、政策条件和下一步建议。</p><div className="lb-preview">{['地区差异','最新政策','行动建议'].map((x,i)=><div key={x}><small>0{i+1}</small><strong>{x}</strong></div>)}</div></div>}
 <form className="lb-follow" onSubmit={e=>{e.preventDefault();run(question,item?item.nav:nav,false)}}><label htmlFor="lb-question">{item?'继续追问':'直接咨询'}</label><div><textarea id="lb-question" rows={2} maxLength={200} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="比如：我的证书在这几座城市认不认？"/><button className="lb-primary" disabled={busy||!question.trim()}>发送 ↗</button></div></form><p className="lb-note">由知乎直答生成，政策和法律问题以官方原文为准。</p></section></div></section>
}
