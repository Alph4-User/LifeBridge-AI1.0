<script setup>
import {showCoinNotice} from '../lib/coin-notice.js'
import {showCheer} from '../lib/companion.js'
import { computed, onMounted, ref } from 'vue'
import { api } from '../api.js'
const props=defineProps({ account:String, profile:Object })
defineEmits(['login'])
const hot=ref(null), hotError=ref(''), hotBusy=ref(false), bay=ref(false), expanded=ref(false)
const items=ref([]), more=ref(false), wallBusy=ref(false), wallError=ref(''), notice=ref('')
const text=ref(''),tag=ref('')
// Circles group people by situation. The profile picks a starting circle, but nothing is forced.
const circles=ref([]),circle=ref(''),postCircle=ref('')
const suggested=computed(()=>{const p=props.profile||{};return p.stage==='港校应届毕业生'?'hk-grads':p.work==='香港'&&p.home==='深圳'?'cross-border':p.work==='香港'?'hk-work':p.work==='深圳'?'sz-return':''})
const circleName=id=>circles.value.find(c=>c.id===id)?.name||''
const currentCircle=computed(()=>circles.value.find(c=>c.id===circle.value))
const answers=ref({}),drafts=ref({}),opened=ref({})
function rewardNotice(r,label){
 if(r?.wallet)showCoinNotice(r,{label})
 return r?.amount?' · +'+r.amount+' 金币，已到账':r?.reason==='limit'?' · 今日奖励已达上限':r?.reason==='short'?' · 少于 10 个字或者重复太多，这次没有金币':r?.reason==='already'?' · 重复内容不奖励':''
}
async function loadAnswers(row,more=false){
 if(wallBusy.value)return
 if(!more&&opened.value[row.id]){opened.value[row.id]=false;return}
 wallBusy.value=true;wallError.value=''
 try{const old=answers.value[row.id]||[],data=await api('/api/discover/answers?id='+row.id+(more&&old.length?'&before='+old.at(-1).id:''));answers.value[row.id]=more?[...old,...data.items]:data.items;opened.value[row.id]=true}catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function answer(row){
 if(wallBusy.value||!drafts.value[row.id]?.trim())return
 wallBusy.value=true;wallError.value='';notice.value=''
 try{const a=await api('/api/discover/answers',{id:row.id,text:drafts.value[row.id].trim()});answers.value[row.id]=[a,...(answers.value[row.id]||[])];row.answerCount=(row.answerCount||0)+1;drafts.value[row.id]='';notice.value='回答已发布'+rewardNotice(a.reward,'回答已发布');showCheer({type:'answer'},{delay:a.reward?.wallet?900:300})}catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
const filtered=computed(()=> (hot.value?.items || []).filter(item=>!bay.value || item.bayArea))
const visible=computed(()=> expanded.value ? filtered.value : filtered.value.slice(0,10))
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
    const row=await api('/api/discover/questions',{text:text.value.trim(),tag:tag.value,circle:postCircle.value})
    if(!circle.value||circle.value===row.circle)items.value.unshift(row);loadCircles();text.value='';tag.value='';notice.value='已发布到 LifeBridge'+(row.circle?'「'+circleName(row.circle)+'」':'')+rewardNotice(row.reward,'帖子已发布');showCheer({type:'post'},{delay:row.reward?.wallet?900:300})
  }catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function withdraw(id){
  if(!window.confirm('从站内提问墙撤回这个问题？'))return
  wallBusy.value=true;wallError.value='';notice.value=''
  try{await api('/api/discover/withdraw',{id});items.value=items.value.filter(q=>q.id!==id);notice.value='问题已撤回。'}
  catch(e){wallError.value=e.message}finally{wallBusy.value=false}
}
async function loadCircles(){try{circles.value=(await api('/api/discover/circles')).items}catch{}}
async function pickCircle(id){if(circle.value===id)return;circle.value=id;postCircle.value=id||postCircle.value;await loadWall()}
async function like(row){
  if(!props.account||row.mine||wallBusy.value)return
  try{const r=await api('/api/discover/like',{id:row.id});row.liked=r.liked;row.likeCount=r.likeCount}catch(e){wallError.value=e.message}
}
onMounted(async()=>{loadHot();await loadCircles();postCircle.value=suggested.value;loadWall()})
</script>
<template>
<div class="discover">
  <section class="panel trends">
    <div class="heading"><h1>知乎热榜</h1><span v-if="hot" class="hint">{{hot.stale?'上次成功获取':'获取于'}} {{time(hot.updatedAt)}}</span></div>
    <div class="toolbar"><button v-for="v in [false,true]" :key="String(v)" class="secondary" :aria-pressed="bay===v" @click="bay=v;expanded=false">{{v?'湾区相关':'全站热榜'}}</button></div>
    <p v-if="hotBusy" role="status">正在获取知乎热榜…</p>
    <p v-if="hotError" role="alert">{{hotError}} <button class="secondary" @click="loadHot">重试</button></p>
    <p v-if="hot?.stale" class="hint">这次没刷新成功，先看上次的榜单。</p>
    <p v-if="bay" class="hint">标题或摘要里提到湾区城市的才会显示，数字是在知乎总榜的排名。</p>
    <ol class="hot-list">
      <li v-for="row in visible" :key="row.rank">
        <span class="rank" :class="{top:row.rank<=3}">{{row.rank}}</span>
        <a :href="row.url" target="_blank" rel="noopener noreferrer">{{row.title}}</a>
      </li>
    </ol>
    <p v-if="hot && !visible.length">{{bay?'这一期热榜里没有跟湾区有关的话题。':'本期暂无话题。'}}</p>
    <button v-if="filtered.length>10" class="secondary" @click="expanded=!expanded">{{expanded?'收起榜单':'查看全部 '+filtered.length+' 条'}}</button>
  </section>
  <section class="panel voice">
    <h2>湾区人生圈</h2>
    <p>按你的处境找到同路人：问问题、分享经验、给别人的帖子点个“有用”。</p>
    <div class="circle-bar" role="tablist" aria-label="选择圈子">
      <button type="button" role="tab" class="circle-chip" :aria-selected="circle===''" @click="pickCircle('')">全部</button>
      <button v-for="c in circles" :key="c.id" type="button" role="tab" class="circle-chip" :aria-selected="circle===c.id" @click="pickCircle(c.id)">{{c.name}}<small>{{c.posts}}</small></button>
    </div>
    <p v-if="currentCircle" class="circle-intro">{{currentCircle.intro}}</p>
    <form v-if="account" @submit.prevent="publish">
      <label>想说什么<textarea v-model="text" maxlength="240" rows="3" required placeholder="比如，住在深圳、每天到香港上班，哪一段路最花时间？"></textarea></label>
      <div class="actions"><label>发到 <select v-model="postCircle"><option value="">不分圈子</option><option v-for="c in circles" :key="c.id" :value="c.id">{{c.name}}</option></select></label><label>标签 <select v-model="tag"><option value="">不选标签</option><option v-for="name in ['求职','通勤','住房','身份','税务','生活']" :key="name">{{name}}</option></select></label>
        <button class="primary" :disabled="wallBusy||!text.trim()">发布到 LifeBridge</button></div>
      <p class="hint">发出去后所有访客都能看到。发帖 +5 金币（每天最多 2 次），回答别人 +3 金币（每天最多 3 次）。至少写 10 个字，重复内容不给金币。</p>
    </form>
    <button v-else class="primary" @click="$emit('login')">登录后提问</button>
    <h3>{{currentCircle?currentCircle.name+'里的帖子':'大家在聊'}}</h3>
    <p v-if="wallError" role="alert">{{wallError}} <button class="secondary" :disabled="wallBusy" @click="loadWall()">重新加载</button></p>
    <p v-if="notice" role="status">{{notice}}</p>
    <p v-if="!items.length && !wallError" class="hint">{{wallBusy?'正在加载…':currentCircle?'这个圈子还没有帖子，你来发第一个吧。':'还没有人发帖，你来说第一句吧。'}}</p>
    <article v-for="row in items" :key="row.id" class="question"><p>{{row.text}}</p>
      <div class="meta"><span v-if="row.circle" class="circle-badge">{{circleName(row.circle)}}</span><span v-if="row.tag">{{row.tag}}</span><time :datetime="row.created">{{time(row.created)}}</time><button type="button" class="secondary like-btn" :class="{liked:row.liked}" :disabled="wallBusy||!account||row.mine" :title="row.mine?'自己的帖子':account?'觉得有帮助就点一下':'登录后可以点“有用”'" :aria-pressed="!!row.liked" @click="like(row)">👍 有用 {{row.likeCount||0}}</button><button class="secondary" :disabled="wallBusy" @click="loadAnswers(row)">{{opened[row.id]?'收起回答':'查看 / 回答'}} · {{row.answerCount||0}}</button>
      <button v-if="row.mine" class="secondary" :disabled="wallBusy" @click="withdraw(row.id)">撤回我的问题</button></div>
      <section v-if="opened[row.id]" class="answer-panel"><p v-if="!answers[row.id]?.length" class="hint">暂无回答</p><div v-for="a in answers[row.id]" :key="a.id" class="answer-row"><p>{{a.text}}</p><small>{{a.mine?'我的回答':'社区成员'}} · {{time(a.created)}}</small></div><button v-if="(answers[row.id]?.length||0)<(row.answerCount||0)" type="button" class="secondary" :disabled="wallBusy" @click="loadAnswers(row,true)">更多回答</button><form v-if="account&&!row.mine&&!answers[row.id]?.some(a=>a.mine)" @submit.prevent="answer(row)"><label>我的回答<textarea v-model="drafts[row.id]" maxlength="1000" rows="3" required placeholder="说说你的经验或者建议"></textarea></label><button class="primary" :disabled="wallBusy||!drafts[row.id]?.trim()">发布回答 · +3 金币</button></form><button v-else-if="!account" class="secondary" @click="$emit('login')">登录后回答</button></section>
    </article>
    <button v-if="more" class="secondary" :disabled="wallBusy" @click="loadWall(true)">更早的问题</button>
  </section>
</div>
</template>
<style scoped>
.discover{max-width:960px;margin:auto}.discover .heading,.actions,.meta{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.discover h1{margin:0;font-size:clamp(28px,5vw,42px)}.discover h2{margin-top:0}.discover h3{margin:28px 0 8px}.hot-list{list-style:none;padding:0;margin:16px 0}.hot-list li,.question{border-top:1px solid var(--line,#d8dfd8);padding:13px 0}.hot-list li{display:flex;gap:12px;align-items:baseline}.rank{font-variant-numeric:tabular-nums;font-weight:700;min-width:2ch;color:var(--muted)}.top{color:#b6582e}.hot-list a{font-weight:650;color:inherit;text-decoration:none}.hot-list a:hover{text-decoration:underline}.discover [aria-pressed=true]{outline:2px solid currentColor}.voice textarea{display:block;width:100%;margin:6px 0 12px}.question p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 8px}.meta{justify-content:flex-start;color:var(--muted);font-size:.85rem}.meta button:last-of-type{margin-left:auto}.circle-bar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 6px}.circle-chip{padding:6px 13px;border-radius:99px;border:2px solid var(--line,#d8dfd8);background:transparent;color:inherit;cursor:pointer;font:inherit}.circle-chip small{margin-left:6px;opacity:.65}.circle-chip[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:var(--pc-on,#fff)}.circle-intro{margin:6px 0 14px;font-size:13px;color:var(--muted)}.circle-badge{padding:1px 9px;border-radius:99px;background:var(--paper,#f1f1ea);border:1px solid var(--line,#d8dfd8)}.like-btn.liked{background:var(--pc-accent,#2f6b52);color:var(--pc-on,#fff)}
.answer-panel{margin:12px 0 0 12px;padding:12px;border-left:2px solid #8ba6c6}.answer-row{padding:10px 0;border-bottom:1px solid var(--line)}.answer-row small{color:var(--muted)}.answer-panel form{margin-top:12px}</style>
