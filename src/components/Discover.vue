<script setup>
import {showCoinNotice} from '../lib/coin-notice.js'
import {showCheer} from '../lib/companion.js'
import BuddyNote from './BuddyNote.vue'
import { computed, onMounted, ref } from 'vue'
import { api } from '../api.js'
import Relax from './Relax.vue'
const relax=ref(null)
function openRelax(){relax.value?.reveal()}
defineExpose({openRelax})
onMounted(()=>{if(location.hash==='#relax')openRelax()})
const props=defineProps({ account:String, profile:Object })
defineEmits(['login'])
const hot=ref(null), hotError=ref(''), hotBusy=ref(false), bay=ref(false)
const items=ref([]), more=ref(false), wallBusy=ref(false), wallError=ref(''), notice=ref('')
const text=ref(''),tag=ref('')
// Circles group people by situation. The profile picks a starting circle, but nothing is forced.
const circles=ref([]),circle=ref(''),postCircle=ref('')
const suggested=computed(()=>{const p=props.profile||{};return p.stage==='港校应届毕业生'?'hk-grads':p.work==='香港'&&p.home==='深圳'?'cross-border':p.work==='香港'?'hk-work':p.work==='深圳'?'sz-return':''})
const circleName=id=>circles.value.find(c=>c.id===id)?.name||''
const currentCircle=computed(()=>circles.value.find(c=>c.id===circle.value))
const feed=ref([]),feedBusy=ref(false),feedNote=ref('')
async function loadFeed(){
 feedBusy.value=true;feedNote.value=''
 try{const d=await api('/api/discover/zhihu'+(circle.value?'?circle='+circle.value:''));feed.value=d.items||[];if(!feed.value.length)feedNote.value='这个圈子暂时没有合适的知乎精选。'}
 catch{feed.value=[];feedNote.value='知乎精选暂时没拉到，稍后再来看看。'}finally{feedBusy.value=false}
}
const comments=ref({}),opened=ref({}),replyDraft=ref({}),replyTo=ref({}),title=ref('')
function rewardNotice(r,label){
 if(r?.wallet)showCoinNotice(r,{label})
 return r?.amount?' · +'+r.amount+' 金币，已到账':r?.reason==='limit'?' · 今日奖励已达上限':r?.reason==='short'?' · 少于 10 个字或者重复太多，这次没有金币':r?.reason==='already'?' · 重复内容不奖励':''
}
const initial=h=>String(h||'?').slice(0,2)
function avatarStyle(h){let n=0;for(const ch of String(h||''))n=(n*31+ch.charCodeAt(0))%360;return{background:'hsl('+n+' 38% 42%)'}}
const shown=row=>opened.value[row.id]?(comments.value[row.id]||[]):(row.preview||[])
async function loadComments(row,more=false){
 if(wallBusy.value)return
 wallBusy.value=true;wallError.value=''
 try{const old=more?comments.value[row.id]||[]:[],data=await api('/api/discover/comments?id='+row.id+(more&&old.length?'&after='+old.at(-1).id:''));comments.value[row.id]=[...old,...data.items];opened.value[row.id]=true}catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function toggleThread(row){if(opened.value[row.id]){opened.value[row.id]=false;return}await loadComments(row)}
function setReply(row,c){replyTo.value[row.id]=c;document.getElementById('reply-'+row.id)?.focus()}
async function sendReply(row){
 const text=(replyDraft.value[row.id]||'').trim()
 if(wallBusy.value||!text)return
 wallBusy.value=true;wallError.value='';notice.value=''
 try{
  const c=await api('/api/discover/comments',{id:row.id,text,replyTo:replyTo.value[row.id]?.id??null})
  row.commentCount=(row.commentCount||0)+1
  if(opened.value[row.id])comments.value[row.id]=[...(comments.value[row.id]||[]),c]
  else{const data=await api('/api/discover/comments?id='+row.id);comments.value[row.id]=data.items;opened.value[row.id]=true}
  replyDraft.value[row.id]='';replyTo.value[row.id]=null
  notice.value='回复已发布'+rewardNotice(c.reward,'回复已发布');showCheer({type:'answer'},{delay:c.reward?.wallet?900:300})
 }catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function delComment(row,c){
 if(!window.confirm('删除这条回复？'))return
 wallBusy.value=true;wallError.value=''
 try{await api('/api/discover/comments/delete',{id:c.id});comments.value[row.id]=(comments.value[row.id]||[]).filter(x=>x.id!==c.id);row.preview=(row.preview||[]).filter(x=>x.id!==c.id);row.commentCount=Math.max(0,(row.commentCount||1)-1)}
 catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
const filtered=computed(()=> (hot.value?.items || []).filter(item=>!bay.value || item.bayArea))
const visible=computed(()=>filtered.value)
function time(value){ return new Date(value).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) }
async function loadHot(){
  hotBusy.value=true;hotError.value=''
  try{hot.value=await api('/api/discover/hot')}catch(e){hotError.value=e.message}finally{hotBusy.value=false}
}
async function loadWall(append=false){
  wallBusy.value=true;wallError.value=''
  try{
    const cursor=append?'?before='+items.value.at(-1).id:''
    const data=await api('/api/discover/questions'+cursor+(circle.value?(cursor?'&':'?')+'circle='+circle.value:''))
    items.value=append?[...items.value,...data.items]:data.items
    more.value=data.items.length===20
  }catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function publish(){
  if(wallBusy.value || !text.value.trim())return
  wallBusy.value=true;wallError.value='';notice.value=''
  try{
    const row=await api('/api/discover/questions',{title:title.value.trim(),text:text.value.trim(),tag:tag.value,circle:postCircle.value})
    if(!circle.value||circle.value===row.circle)items.value.unshift(row);loadCircles();text.value='';title.value='';tag.value='';notice.value='已发布到 LifeBridge'+(row.circle?'「'+circleName(row.circle)+'」':'')+rewardNotice(row.reward,'帖子已发布');showCheer({type:'post'},{delay:row.reward?.wallet?900:300})
  }catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function withdraw(id){
  if(!window.confirm('撤回这个帖子？里面的回复会一起删除。'))return
  wallBusy.value=true;wallError.value='';notice.value=''
  try{await api('/api/discover/withdraw',{id});items.value=items.value.filter(q=>q.id!==id);notice.value='帖子已撤回。'}
  catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function loadCircles(){try{circles.value=(await api('/api/discover/circles')).items}catch{}}
async function pickCircle(id){if(circle.value===id)return;circle.value=id;postCircle.value=id||postCircle.value;loadFeed();await loadWall()}
async function like(row){
  if(!props.account||row.mine||wallBusy.value)return
  try{const r=await api('/api/discover/like',{id:row.id});row.liked=r.liked;row.likeCount=r.likeCount}catch(e){wallError.value=e.message}
}
onMounted(async()=>{loadHot();await loadCircles();postCircle.value=suggested.value;loadFeed();loadWall()})
</script>
<template>
<div class="discover forum-page">
  <Relax ref="relax" class="span-all"/>
  <section class="panel voice">
    <div class="heading"><h1>湾区人生圈</h1><span class="hint">同路人互相答疑、说说心里话</span></div>
    <p class="forum-lead">找工作的路上，大家都会焦虑。把你的情况说出来，也看看别人是怎么走过来的。</p>
    <div class="circle-bar" role="tablist" aria-label="选择圈子">
      <button type="button" role="tab" class="circle-chip" :aria-selected="circle===''" @click="pickCircle('')">全部</button>
      <button v-for="c in circles" :key="c.id" type="button" role="tab" class="circle-chip" :aria-selected="circle===c.id" @click="pickCircle(c.id)">{{c.name}}<small>{{c.posts}}</small></button>
    </div>
    <p v-if="currentCircle" class="circle-intro">{{currentCircle.intro}}</p>
    <form v-if="account" class="composer" @submit.prevent="publish">
      <input v-model="title" class="composer-title" maxlength="60" placeholder="标题（选填），比如：深圳到香港上班，早上几点出门最顺？">
      <textarea v-model="text" maxlength="1000" rows="4" required placeholder="说说你的情况、困惑或者经验……"></textarea>
      <div class="actions"><label>发到 <select v-model="postCircle"><option value="">不分圈子</option><option v-for="c in circles" :key="c.id" :value="c.id">{{c.name}}</option></select></label><label>话题 <select v-model="tag"><option value="">不选</option><option v-for="t in ['求职','通勤','住房','身份','税务','生活']" :key="t" :value="t">{{t}}</option></select></label><span class="count">{{text.length}}/1000</span>
        <button class="primary" :disabled="wallBusy||!text.trim()">发布帖子</button></div>
      <p class="hint">发帖 +5 金币（每天最多 2 次），回复别人 +3 金币（每天最多 3 次）。至少写 10 个字，重复内容不给金币。</p>
    </form>
    <button v-else class="primary" @click="$emit('login')">登录后发帖和回复</button>
    <section class="zh-feed" aria-label="来自知乎的暖心帖"><div class="zh-head"><h3>来自知乎 · 过来人的话</h3><span class="hint">{{circle?'和这个圈子有关的':'互相支持、互相打气的'}}</span></div>
      <BuddyNote v-if="feedBusy" compact mood="think" title="桥桥正在翻知乎…" text="找几条过来人说的暖心话"/><p v-else-if="feedNote" class="hint">{{feedNote}}</p>
      <ul v-if="feed.length" class="zh-list"><li v-for="f in feed" :key="f.url"><a :href="f.url" target="_blank" rel="noopener noreferrer"><span class="zh-tag">知乎</span><strong>{{f.title}}</strong><span v-if="f.excerpt" class="zh-ex">{{f.excerpt}}</span><small><template v-if="f.votes!=null">👍 {{f.votes}}</template><template v-if="f.comments!=null"> · 💬 {{f.comments}}</template> · 阅读原文 ↗</small></a></li></ul>
    </section>
    <h3>{{currentCircle?currentCircle.name+'里的帖子':'大家在聊'}}</h3>
    <p v-if="wallError" role="alert">{{wallError}} <button class="secondary" :disabled="wallBusy" @click="loadWall()">重新加载</button></p>
    <p v-if="notice" role="status">{{notice}}</p>
    <BuddyNote v-if="!items.length && !wallError" :class="{'wall-empty-note':!wallBusy && !currentCircle}" :mood="wallBusy?'think':'wave'" :title="wallBusy?'桥桥正在翻帖子…':currentCircle?'这个圈子还没有帖子':'这里还很安静'" :text="wallBusy?'':currentCircle?'你来发第一个吧，说说你的情况也行。':'你来说第一句吧，焦虑、迷茫、小开心都可以。'"/>
    <article v-for="row in items" :key="row.id" class="post">
      <header class="post-head"><span class="av" :style="avatarStyle(row.handle)" aria-hidden="true">{{initial(row.handle)}}</span><div><b>{{row.handle}}<span v-if="row.mine" class="op">我</span></b><div class="post-meta"><time :datetime="row.created">{{time(row.created)}}</time><span v-if="row.circle" class="circle-badge">{{circleName(row.circle)}}</span><span v-if="row.tag" class="tag-badge">{{row.tag}}</span></div></div></header>
      <h4 v-if="row.title" class="post-title">{{row.title}}</h4>
      <p class="post-body">{{row.text}}</p>
      <div class="post-actions">
        <button type="button" class="act" :class="{liked:row.liked}" :disabled="wallBusy||!account||row.mine" :title="row.mine?'自己的帖子':account?'觉得有帮助就点一下':'登录后可以点“有用”'" :aria-pressed="!!row.liked" @click="like(row)">👍 有用 {{row.likeCount||0}}</button>
        <button type="button" class="act" :disabled="wallBusy" @click="toggleThread(row)">💬 {{opened[row.id]?'收起讨论':(row.commentCount?row.commentCount+' 条回复':'写第一条回复')}}</button>
        <button v-if="row.mine" type="button" class="act danger" :disabled="wallBusy" @click="withdraw(row.id)">撤回</button>
      </div>
      <div v-if="shown(row).length" class="thread">
        <div v-for="c in shown(row)" :key="c.id" class="cm">
          <span class="av sm" :style="avatarStyle(c.handle)" aria-hidden="true">{{initial(c.handle)}}</span>
          <div class="cm-body">
            <div class="cm-head"><b>{{c.handle}}</b><span v-if="c.isAuthor" class="op">楼主</span><span v-if="c.mine" class="op me">我</span><time :datetime="c.created">{{time(c.created)}}</time></div>
            <p><span v-if="c.replyTo" class="at">回复 @{{c.replyTo.handle}}：</span>{{c.text}}</p>
            <div class="cm-actions"><button v-if="account" type="button" class="linkbtn" @click="opened[row.id]?setReply(row,c):toggleThread(row)">回复</button><button v-if="c.mine&&opened[row.id]" type="button" class="linkbtn" :disabled="wallBusy" @click="delComment(row,c)">删除</button></div>
          </div>
        </div>
        <button v-if="!opened[row.id]&&row.commentCount>(row.preview||[]).length" type="button" class="linkbtn" :disabled="wallBusy" @click="toggleThread(row)">查看全部 {{row.commentCount}} 条回复</button>
        <button v-if="opened[row.id]&&(comments[row.id]?.length||0)<row.commentCount" type="button" class="linkbtn" :disabled="wallBusy" @click="loadComments(row,true)">加载更多回复</button>
      </div>
      <form v-if="account&&(opened[row.id]||!row.commentCount)" class="reply-box" @submit.prevent="sendReply(row)">
        <p v-if="replyTo[row.id]" class="replying">回复 @{{replyTo[row.id].handle}} <button type="button" class="linkbtn" @click="replyTo[row.id]=null">取消</button></p>
        <textarea :id="'reply-'+row.id" v-model="replyDraft[row.id]" maxlength="1000" rows="2" :placeholder="replyTo[row.id]?'回复 @'+replyTo[row.id].handle+'…':'写下你的回复，说说你的经验或建议'"></textarea>
        <button class="primary" :disabled="wallBusy||!(replyDraft[row.id]||'').trim()">回复</button>
      </form>
      <button v-else-if="!account" type="button" class="linkbtn" @click="$emit('login')">登录后参与讨论</button>
    </article>
    <button v-if="more" class="secondary" :disabled="wallBusy" @click="loadWall(true)">更早的帖子</button>
  </section>
  <section class="panel trends side"><div class="side-in">
    <div class="heading"><h1>知乎热榜</h1><span v-if="hot" class="hint">{{hot.stale?'上次成功获取':'获取于'}} {{time(hot.updatedAt)}}</span></div>
    <div class="toolbar"><button v-for="v in [false,true]" :key="String(v)" class="secondary" :aria-pressed="bay===v" @click="bay=v">{{v?'湾区相关':'全站热榜'}}</button></div>
    <BuddyNote v-if="hotBusy" compact mood="think" title="桥桥正在取热榜…"/>
    <p v-if="hotError" role="alert">{{hotError}} <button class="secondary" @click="loadHot">重试</button></p>
    <p v-if="hot?.stale" class="hint">这次没刷新成功，先看上次的榜单。</p>
    <p v-if="bay" class="hint">标题或摘要里提到湾区城市的才会显示，数字是在知乎总榜的排名。</p>
    <div class="hot-scroll"><ol class="hot-list">
      <li v-for="row in visible" :key="row.rank">
        <span class="rank" :class="{top:row.rank<=3}">{{row.rank}}</span>
        <a :href="row.url" target="_blank" rel="noopener noreferrer">{{row.title}}</a>
      </li>
    </ol></div>
    <p v-if="hot && !visible.length">{{bay?'这一期热榜里没有跟湾区有关的话题。':'本期暂无话题。'}}</p>
    <p v-if="filtered.length>8" class="hot-foot">共 {{filtered.length}} 条 · 在框里上下滑动看全部</p>
  </div></section>
</div>
</template>
<style scoped>
.discover{max-width:1080px;margin:auto}.forum-page{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:20px;align-items:start}
.span-all{grid-column:1/-1}.side{position:sticky;top:16px}.discover .heading,.actions,.post-actions,.post-meta,.cm-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.discover .heading{justify-content:space-between}.discover h1{margin:0;font-size:clamp(26px,4vw,38px)}.discover h2{margin-top:0}.discover h3{margin:24px 0 8px}
.forum-lead{margin:6px 0 4px;color:var(--muted)}.hot-list{list-style:none;padding:0;margin:12px 0}.hot-list li{display:flex;gap:10px;align-items:baseline;border-top:1px solid var(--line,#d8dfd8);padding:10px 0;font-size:15.5px}.rank{font-variant-numeric:tabular-nums;font-weight:700;min-width:2ch;color:var(--muted)}.top{color:#b6582e}.hot-list a{font-weight:650;color:inherit;text-decoration:none}.hot-list a:hover{text-decoration:underline}.discover [aria-pressed=true]{outline:0}
.circle-bar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 6px}.circle-chip{padding:6px 13px;border-radius:99px;border:2px solid var(--line,#d8dfd8);background:transparent;color:inherit;cursor:pointer;font:inherit}.circle-chip small{margin-left:6px;opacity:.65}.circle-chip[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:var(--pc-on,#fff)}.circle-intro{margin:6px 0 14px;font-size:14.5px;color:var(--muted)}
.composer{display:grid;gap:10px;margin:14px 0;padding:14px;border:2px solid var(--line,#d8dfd8);border-radius:14px}.composer input,.composer textarea,.reply-box textarea{width:100%;box-sizing:border-box;font:inherit;padding:9px 11px;border:1px solid var(--line,#d8dfd8);border-radius:10px;background:var(--surface,#fff);color:inherit}.composer-title{font-weight:650}.actions .count{margin-left:auto;font-size:14px;color:var(--muted)}
.post{border-top:1px solid var(--line,#d8dfd8);padding:18px 0}.post-head{display:flex;gap:10px;align-items:center}.av{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;font-size:15.5px}.av.sm{width:30px;height:30px;font-size:14px}
.post-meta{font-size:14px;color:var(--muted);gap:8px}.circle-badge,.tag-badge{padding:1px 9px;border-radius:99px;background:rgba(47,107,82,.12);font-size:14px}.tag-badge{background:rgba(201,159,84,.18)}.op{margin-left:6px;padding:1px 7px;border-radius:6px;background:#c99f54;color:#fff;font-size:13px;font-weight:600}.op.me{background:#6b8f7f}
.post-title{margin:10px 0 4px;font-size:18px}.post-body{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 10px;line-height:1.75}
.post-actions{gap:8px}.act{padding:6px 12px;border:1px solid var(--line,#d8dfd8);border-radius:99px;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:14.5px}.act:hover:enabled{border-color:var(--pc-accent,#2f6b52)}.act.liked{background:rgba(47,107,82,.14);border-color:var(--pc-accent,#2f6b52)}.act.danger{margin-left:auto;color:#b94b40}.act:disabled{opacity:.55;cursor:default}
.thread{margin:12px 0 0 14px;padding:4px 0 4px 14px;border-left:3px solid var(--line,#d8dfd8);display:grid;gap:12px}.cm{display:flex;gap:10px}.cm-body{min-width:0;flex:1}.cm-head{font-size:14.5px;gap:6px}.cm-head time{color:var(--muted);font-size:14px;margin-left:auto}.cm p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7}.at{color:var(--pc-accent,#2f6b52);font-weight:600}.cm-actions{display:flex;gap:14px}
.linkbtn{background:none;border:0;padding:2px 0;color:var(--pc-accent,#2f6b52);cursor:pointer;font:inherit;font-size:14.5px;text-decoration:underline}.linkbtn:disabled{opacity:.5}
.reply-box{display:grid;gap:8px;margin:12px 0 0 14px}.reply-box .primary{justify-self:end}.replying{margin:0;font-size:14.5px;color:var(--muted)}
.zh-feed{margin:18px 0 4px}.zh-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}.zh-head h3{margin:0}.zh-list{list-style:none;margin:10px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.zh-list a{display:grid;gap:6px;height:100%;padding:12px 14px;border:2px solid var(--line,#d8dfd8);border-radius:14px;color:inherit;text-decoration:none;background:var(--surface,#fff);transition:transform .15s,border-color .15s}.zh-list a:hover{transform:translateY(-2px);border-color:#3d7bd9}.zh-tag{justify-self:start;padding:0 8px;border-radius:6px;background:#3d7bd9;color:#fff;font-size:13px;font-weight:700}.zh-list strong{font-size:15.5px;line-height:1.45}.zh-ex{font-size:14px;line-height:1.6;color:var(--muted)}.zh-list small{color:var(--muted);font-size:14px}
@media(max-width:900px){.forum-page{grid-template-columns:1fr}.side{position:static;order:2}}

/* The hot list is a fixed-size panel that scrolls inside itself, so the page layout never changes. */
.side{display:flex;flex-direction:column;height:calc(100vh - 32px);max-height:780px;min-height:420px;overflow:hidden}
.hot-scroll{flex:1;min-height:0;overflow-y:auto;margin:6px -8px 0 0;padding-right:8px;scrollbar-width:thin;scrollbar-color:#9db8a8 transparent;-webkit-mask-image:linear-gradient(#000 calc(100% - 22px),transparent);mask-image:linear-gradient(#000 calc(100% - 22px),transparent)}
.hot-list{margin:0!important}.hot-list li{align-items:center!important;padding:11px 6px!important;border-radius:10px;transition:background .15s}.hot-list li:hover{background:rgba(67,133,104,.1)}
.hot-list .rank{flex:none;width:28px;height:28px;display:grid;place-items:center;border-radius:9px;background:rgba(37,72,58,.08);font-size:15px;min-width:0}
.hot-list .rank.top{background:linear-gradient(135deg,#f4b860,#e0803d);color:#fff}
.hot-list a{font-size:16px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hot-foot{margin:8px 0 0;font-size:14px;color:var(--muted);text-align:center}
@media(max-width:900px){.side{height:560px;max-height:none}}

/* The hot list is exactly as tall as the posts column next to it (so the bottoms line up) and scrolls inside. */
.forum-page{align-items:stretch!important}
.side{position:relative!important;top:auto!important;height:auto!important;max-height:none!important;min-height:480px;padding:0!important;overflow:hidden}
.side-in{position:absolute;inset:0;padding:20px;display:flex;flex-direction:column;min-height:0}
@media(max-width:900px){.side{height:560px!important;min-height:0}}
:global(html[data-bay-theme="dusk"] .wall-empty-note > div > :is(strong,p)){color:#000}
</style>
