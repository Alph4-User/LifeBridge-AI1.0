<script setup>
import {computed,reactive,ref,watch} from 'vue'
const props=defineProps({tiles:{type:Array,default:()=>[]},owner:{type:String,default:''},saved:Object,persist:{type:Function,required:true}})
const key=()=> 'lifebridge.mytiles.v1.'+(props.owner||'local')
function oldCards(){
  try{return JSON.parse(localStorage.getItem(key())||'null')}catch{return null}
}
const legacy=ref(oldCards())
const state=reactive({hidden:[],extra:[]})
const pending=ref(false),message=ref('')
watch(()=>props.saved,data=>{
  state.hidden=[...(data?.hidden||[])]
  state.extra=[...(data?.extra||[])]
},{immediate:true})
async function save(){
  if(pending.value)return
  pending.value=true;message.value=''
  try{
    await props.persist({hidden:[...state.hidden],extra:[...state.extra]})
    message.value='档案卡片已保存到账号'
  }catch(error){message.value=error.message}
  finally{pending.value=false}
}
async function importCards(){
  if(props.saved||!legacy.value||pending.value)return
  state.hidden=Array.isArray(legacy.value.hidden)?legacy.value.hidden:[]
  state.extra=Array.isArray(legacy.value.extra)?legacy.value.extra.slice(0,24):[]
  await save()
}
const TONES=['a','b','c','d','e','f','g','h']
const shown=computed(()=>props.tiles.filter(t=>!state.hidden.includes(t.k)))
const hiddenTiles=computed(()=>props.tiles.filter(t=>state.hidden.includes(t.k)))
function hide(k){if(pending.value)return;if(!state.hidden.includes(k))state.hidden.push(k);save()}
function restore(k){if(pending.value)return;state.hidden=state.hidden.filter(x=>x!==k);save()}
function removeExtra(id){if(pending.value)return;state.extra=state.extra.filter(x=>x.id!==id);save()}
// People often do not know what is worth writing down about themselves, so the "+" panel offers what
// others in a similar position commonly have. These are prompts to pick from, not claims about the person.
const GROUPS=[
 {t:'证书 / 考试',items:[
  {icon:'🎓',label:'CFA',hint:'金融投资方向，全球通用，在海外或国内都能考',ph:'比如：准备 Level 1 / 已过 Level 2'},
  {icon:'📒',label:'CPA（国内）',hint:'注册会计师，国内会计 / 审计方向认可度高',ph:'比如：已过 2 科'},
  {icon:'📒',label:'HKICPA / ACCA',hint:'想在香港或海外做会计、审计时常见',ph:'比如：ACCA 已过 4 门'},
  {icon:'📊',label:'FRM',hint:'风险管理方向',ph:'比如：计划明年考'},
  {icon:'⚖️',label:'法考 / 律师资格',hint:'法律方向',ph:'比如：备考中'},
  {icon:'🗣️',label:'雅思 / 托福',hint:'想出国读书或工作时常见',ph:'比如：雅思 7.0'},
  {icon:'📚',label:'教师资格证',hint:'教育方向',ph:'比如：已拿到'},
  {icon:'🧭',label:'PMP / 软考',hint:'项目管理 / IT 方向',ph:'比如：报名中'}]},
 {t:'经历',items:[
  {icon:'🧑‍💻',label:'实习',hint:'哪家公司、做了什么',ph:'比如：互联网公司运营实习 3 个月'},
  {icon:'🏆',label:'比赛 / 奖项',hint:'竞赛、奖学金、黑客松',ph:'比如：知乎黑客松'},
  {icon:'🌍',label:'交换 / 留学',hint:'国外或港澳台经历',ph:'比如：交换一学期'},
  {icon:'🤝',label:'志愿 / 社团',hint:'组织经历',ph:'比如：学生会部长'},
  {icon:'🛠️',label:'项目作品',hint:'做过的项目、作品集',ph:'比如：个人网站 / 小程序'},
  {icon:'✍️',label:'写作 / 创作',hint:'写文章、写歌、做视频等',ph:'比如：知乎有 2k 关注'}]},
 {t:'技能 / 语言',items:[
  {icon:'💻',label:'Python / SQL',hint:'数据与开发常见',ph:'比如：能做数据分析'},
  {icon:'📈',label:'Excel / 建模',hint:'金融、咨询常见',ph:'比如：会做财务模型'},
  {icon:'🗨️',label:'粤语 / 英语',hint:'在大湾区找工作常见',ph:'比如：粤语日常交流'},
  {icon:'🎤',label:'演讲 / 沟通',hint:'面试和工作都用得上',ph:'比如：做过校内演讲'}]},
 {t:'生活状态',items:[
  {icon:'🏠',label:'有房贷 / 租房',hint:'每月固定支出',ph:'比如：租房，每月 9000'},
  {icon:'👨‍👩‍👧',label:'要照顾家人',hint:'会影响选城市',ph:'比如：每月给家里 1000'},
  {icon:'💰',label:'副业收入',hint:'兼职、稿费、创作等',ph:'比如：每月约 800'},
  {icon:'📈',label:'投资理财',hint:'定投、基金、股票',ph:'比如：每月定投 1000'},
  {icon:'💍',label:'计划结婚 / 买房',hint:'大额计划',ph:'比如：两年内'}]}]
const open=ref(false),pick=ref(null),value=ref(''),customLabel=ref('')
function choose(it){pick.value=it;value.value='';customLabel.value=''}
function chooseCustom(){pick.value={icon:'✨',label:'',hint:'写一件你觉得重要的事',ph:'比如：我养了一只猫'};value.value='';customLabel.value=''}
const canAdd=computed(()=>!pending.value&&pick.value&&(pick.value.label||customLabel.value.trim())&&state.extra.length<24)
function add(){
  if(!canAdd.value)return
  const label=(pick.value.label||customLabel.value).trim().slice(0,16)
  state.extra.push({id:Date.now().toString(36)+state.extra.length,icon:pick.value.icon,label,value:value.value.trim().slice(0,40),tone:TONES[(state.extra.length+3)%TONES.length]})
  save();pick.value=null;value.value='';customLabel.value=''
}
const have=computed(()=>new Set(state.extra.map(x=>x.label)))
</script>
<template>
<div class="my-tiles">
  <p v-if="message" class="hint" role="status">{{message}}</p>
  <button v-if="message && message!=='档案卡片已保存到账号'" type="button" class="secondary" :disabled="pending" @click="save">重试保存档案卡片</button>
  <button v-if="!saved && legacy && (legacy.extra?.length || legacy.hidden?.length)" type="button" class="secondary" :disabled="pending" @click="importCards">导入此设备的旧档案卡片</button>
  <ul class="me-tiles" aria-label="我的情况">
    <li v-for="t in shown" :key="t.k" :class="['tone-'+t.tone,{wide:t.wide}]"><span class="me-icon" aria-hidden="true">{{t.icon}}</span><small>{{t.label}}</small><strong>{{t.value}}</strong><button type="button" class="mt-x" :aria-label="'隐藏 '+t.label" title="先不显示这一项" @click="hide(t.k)">×</button></li>
    <li v-for="x in state.extra" :key="x.id" :class="['tone-'+x.tone,'mt-extra']"><span class="me-icon" aria-hidden="true">{{x.icon}}</span><small>{{x.label}}</small><strong>{{x.value}}</strong><button type="button" class="mt-x" :aria-label="'删除 '+x.label" title="删除" @click="removeExtra(x.id)">×</button></li>
    <li class="mt-plus"><button type="button" :aria-expanded="open" @click="open=!open"><span aria-hidden="true">＋</span><small>加一项</small></button></li>
  </ul>
  <p v-if="hiddenTiles.length" class="mt-hidden">已隐藏：<button v-for="t in hiddenTiles" :key="t.k" type="button" @click="restore(t.k)">{{t.label}} · 显示</button></p>
  <section v-if="open" class="mt-panel" aria-label="加一项我的情况">
    <p class="mt-lead">不确定写什么？看看和你相似的人常有的，点一个就行（这些只是常见选项，不代表你应该有）。</p>
    <div v-for="g in GROUPS" :key="g.t" class="mt-group"><h4>{{g.t}}</h4><div class="mt-chips"><button v-for="it in g.items" :key="it.label" type="button" :class="{on:pick&&pick.label===it.label,done:have.has(it.label)}" :title="it.hint" @click="choose(it)">{{it.icon}} {{it.label}}</button></div></div>
    <div class="mt-group"><button type="button" class="mt-custom" @click="chooseCustom">✨ 都不是，我自己写</button></div>
    <form v-if="pick" class="mt-form" @submit.prevent="add">
      <p v-if="pick.hint" class="mt-hint">{{pick.icon}} {{pick.label||'自己写'}}：{{pick.hint}}</p>
      <input v-if="!pick.label" v-model="customLabel" maxlength="16" placeholder="这一项叫什么（如：养猫）" aria-label="名称">
      <input v-model="value" maxlength="40" :placeholder="pick.ph" aria-label="具体情况">
      <button class="primary" type="submit" :disabled="!canAdd">加上</button><button class="secondary" type="button" @click="pick=null">取消</button>
    </form>
    <p class="mt-note">这些只保存在这台浏览器里，用来让“我的情况”更完整；工资、城市、职业等核心资料请在“修改资料”里改。</p>
  </section>
</div>
</template>
<style scoped>
.me-tiles li .mt-x{position:absolute;right:6px;bottom:6px;width:22px;height:22px;border:0;border-radius:50%;background:rgba(0,0,0,.06);color:var(--muted,#66766a);cursor:pointer;opacity:0;transition:opacity .15s;line-height:1}
.me-tiles li:hover .mt-x,.me-tiles li:focus-within .mt-x{opacity:1}
@media(hover:none){.me-tiles li .mt-x{opacity:.7}}
.me-tiles .mt-plus{display:grid;place-items:center;border-style:dashed;background:transparent;box-shadow:none}.me-tiles .mt-plus::before{display:none}
.mt-plus button{display:grid;place-items:center;gap:2px;width:100%;height:100%;min-height:80px;border:0;background:none;cursor:pointer;color:var(--accent,#438568)}.mt-plus button span{font-size:34px;line-height:1}.mt-plus small{color:inherit}
.mt-plus:hover{background:rgba(67,133,104,.08)}
.mt-hidden{margin:8px 0 0;font-size:14px;color:var(--muted,#66766a)}.mt-hidden button{margin:0 6px 0 0;padding:2px 10px;border:2px dashed var(--line,#d8dfd8);border-radius:99px;background:none;cursor:pointer;font-size:14px}
.mt-panel{margin-top:12px;padding:14px;border:2px solid var(--line,#d8dfd8);border-radius:16px;background:var(--surface,#fff)}
.mt-lead,.mt-note,.mt-hint{margin:0 0 8px;font-size:14.5px;color:var(--muted,#66766a);line-height:1.6}.mt-note{margin:10px 0 0;font-size:14px}
.mt-group h4{margin:10px 0 6px;font-size:14.5px}.mt-chips{display:flex;gap:6px;flex-wrap:wrap}
.mt-chips button,.mt-custom{padding:5px 12px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:var(--surface,#fff);cursor:pointer;font-size:14.5px}
.mt-chips button.on{border-color:var(--accent,#438568);background:rgba(67,133,104,.12)}.mt-chips button.done{opacity:.55}.mt-custom{border-style:dashed}
.mt-form{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.mt-form .mt-hint{flex-basis:100%;margin:0}.mt-form input{flex:1;min-width:150px}
</style>
