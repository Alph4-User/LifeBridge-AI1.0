<script setup>
import {ref,computed,onMounted,onBeforeUnmount,nextTick} from 'vue'
import JourneyIntro from './components/JourneyIntro.vue'
import {showGuide} from './lib/companion.js'
import {api} from './api.js'
import profileCities from '../lib/profile-cities.json'
import {useBayTheme} from './lib/bay-theme.js'
import ThemeSwitch from './components/ThemeSwitch.vue'
import MyTiles from './components/MyTiles.vue'
import Buddy from './components/Buddy.vue'
import PostcardDeck from './components/PostcardDeck.vue'
import BayMap from './components/BayMap.vue'
import {demo} from './postcard-preview.js'
import './postcard.css'
const dark=useBayTheme(),nickname=ref('')
import CareerAdvisor from './components/advisor/CareerAdvisor.vue'
import Simulator from './components/Simulator.vue'
import Discover from './components/Discover.vue'
import CareerTimeline from './components/CareerTimeline.vue'
import Evidence from './components/Evidence.vue'
import ActionPlan from './components/ActionPlan.vue'
import DecisionIntelligence from './components/DecisionIntelligence.vue'
import CareerSelect from './components/CareerSelect.vue'
const stages=['港校应届毕业生','工作 1–3 年','职业转型','正在找工作']

const role=ref('user'),guest=ref(false),storageId=ref('');
const debugMode=computed(()=>role.value==='admin'&&new URLSearchParams(window.location.search).get('debug')==='1');
const tabs=computed(()=>[['home','首页'],['decision','决策助手'],['career','职业规划'],['chat','问 AI'],['discover','发现'],...(debugMode.value?[['sources','来源（调试）']]:[])]);
const questions=[
 {title:'目前的经济压力如何？',options:['压力较小','需要尽快经济独立','希望积累储蓄','暂不确定']},
 {title:'现阶段你最在意什么？',options:['收入与成长','生活质量','长期身份规划','离家人近']},
 {title:'每天往返通勤能接受多久？',options:['30 分钟以内','1 小时以内','1–2 小时','2 小时以上']}
]
const answers=ref(Array(5).fill('')),profile=ref(null)
const aboutMessage=ref(''), preferenceMessage=ref('')
const email=ref(''),password=ref(''),confirmPassword=ref(''),account=ref(''),mode=ref('login'),message=ref(''),messageOk=ref(false),busy=ref(true),resetCode=ref(''),cooldown=ref(0)
function documentFocusTab(){ document.querySelector('.auth-modes [aria-selected=true]')?.focus() }
function switchAuthMode(next) {
  if (mode.value === next) return
  mode.value = next
  message.value = password.value = confirmPassword.value = ''
  messageOk.value = false
}
const profileVersion=ref(null)
function enter(data,animate=false){
  profileVersion.value=data.profileVersion
  account.value=data.email||''
  role.value=data.role==='admin'?'admin':'user'
  guest.value=!!data.guest
  storageId.value=data.petStorageId||''
  window.dispatchEvent(new CustomEvent('lifebridge-account-changed',{detail:{petStorageId:data.petStorageId||null,hasProfile:!!data.profile}}))
  profile.value=data.profile||null
  answers.value=data.answers||Array(5).fill('')
  if(account.value && debugMode.value){go('sources');return}
  if(account.value && (pendingPage.value==='discover'||page.value==='discover')){pendingPage.value='';go('discover');return}
  if(account.value) profile.value?finish(animate):start()
  if(account.value)showGuide({type:'welcome',hour:new Date().getHours(),returning:!!data.profile},{delay:1600})
}
onMounted(async()=>{
  if(demo){busy.value=false;return}
  try{enter(await api('/api/account/session'))}catch{message.value='暂时连不上账号服务，请稍后再试'}finally{busy.value=false}
})
async function authenticate(){
  if(demo){message.value='这只是样稿，资料不会真的提交。';return}
  if(mode.value==='register'&&password.value!==confirmPassword.value){message.value='两次输入的密码不一致';return}
  busy.value=true;message.value=''
  try{
    const data=await api('/api/account/'+mode.value,{email:email.value,password:password.value,...(mode.value==='register'?{confirmPassword:confirmPassword.value}:{})})
    password.value='';confirmPassword.value='';enter(data,true)
  }catch(e){message.value=e.message}finally{busy.value=false}
}
function openForgot(){mode.value='forgot';message.value='';messageOk.value=false;password.value=confirmPassword.value=''}
let cooldownTimer=0
function startCooldown(){cooldown.value=60;clearInterval(cooldownTimer);cooldownTimer=setInterval(()=>{if(--cooldown.value<=0)clearInterval(cooldownTimer)},1000)}
function backToLogin(){resetCode.value='';mode.value='login';password.value=confirmPassword.value=''}
async function sendForgot(){
  busy.value=true;message.value='';messageOk.value=false
  try{const r=await api('/api/account/forgot',{email:email.value});message.value=r.message||'验证码已发送，10 分钟内有效';messageOk.value=true;mode.value='reset';resetCode.value='';startCooldown()}catch(e){message.value=e.message}finally{busy.value=false}
}
async function resendCode(){if(cooldown.value>0||busy.value)return;await sendForgot()}
async function submitReset(){
  if(password.value!==confirmPassword.value){message.value='两次输入的密码不一致';messageOk.value=false;return}
  busy.value=true;message.value='';messageOk.value=false
  try{const r=await api('/api/account/reset',{email:email.value,code:resetCode.value,password:password.value,confirmPassword:confirmPassword.value});resetCode.value='';password.value=confirmPassword.value='';mode.value='login';message.value=r.message||'密码已重置，请用新密码登录';messageOk.value=true}catch(e){message.value=e.message}finally{busy.value=false}
}
async function tryGuest(){
  busy.value=true;message.value=''
  try{enter(await api('/api/account/guest',{}),true)}catch(e){message.value=e.message}finally{busy.value=false}
}
const salaryLabel=v=>(salaryBands.find(b=>b.value===v)?.label)||(v>0?Math.round(v).toLocaleString('zh-CN'):'')
const profileTiles=computed(()=>{
  const p=profile.value;if(!p)return []
  const jobless=p.work==='尚未就业'
  const crossing=!jobless&&p.work!==p.home
  const tiles=[
    {k:'stage',icon:'◎',label:'现阶段',value:p.stage||(jobless?'求职中':'在职'),tone:'a'},
    {k:'career',icon:'▣',label:jobless?'目标职业':'职业',value:(jobless?p.targetCareer:p.career)||p.career||'未填',tone:'b'},
    {k:'age',icon:'◔',label:'年龄',value:p.age||'未填',tone:'c'},
    {k:'route',icon:'⇄',label:crossing?'每天跨境':'工作与居住',value:jobless?p.home+'居住':crossing?p.home+' → '+p.work:p.work+' · 本地',tone:'d',wide:true},
    {k:'pay',icon:'¤',label:'月薪（'+({HKD:'港币',RMB:'人民币',USD:'美元'}[p.currency]||p.currency)+'）',value:jobless?'暂无收入':salaryLabel(p.salary)||'未填',tone:'e'}
  ]
  const [pressure,priority,commute]=answers.value.slice(2,5)
  if(priority)tiles.push({k:'priority',icon:'★',label:'最在意',value:priority,tone:'f'})
  if(pressure)tiles.push({k:'pressure',icon:'♢',label:'经济状态',value:pressure,tone:'g'})
  if(commute)tiles.push({k:'commute',icon:'⏱',label:'通勤上限',value:commute,tone:'h'})
  return tiles
})
const draft=ref(null), draftAnswers=ref([])
const {cities,notEmployed}=profileCities
const workOptions=[...cities,notEmployed]
const legacyFields=ref([])
const salaryBands=[
  {value:0,label:'暂无收入'},
  {value:2500,label:'5,000 以下'},
  {value:7500,label:'5,000 – 10,000'},
  {value:12500,label:'10,000 – 15,000'},
  {value:17500,label:'15,000 – 20,000'},
  {value:22500,label:'20,000 – 25,000'},
  {value:27500,label:'25,000 – 30,000'},
  {value:35000,label:'30,000 – 40,000'},
  {value:45000,label:'40,000 – 50,000'},
  {value:62500,label:'50,000 – 75,000'},
  {value:87500,label:'75,000 – 100,000'},
  {value:100000,label:'100,000 及以上'}
]
function formatSalary(value){return Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2})}
const workspaceVersion=ref(null);
const simulator=ref(null);function applyDecisionSuggestion(s,report){report(Boolean(simulator.value?.applyDecisionSuggestion(s)))}
function askFromIntelligence(text){question.value=text;go('chat')}
function completeMission(id){if(account.value)window.dispatchEvent(new CustomEvent('lifebridge-mission-complete',{detail:{id}}))}
function acceptDecision(result){decision.value=result;if(result?.rows?.length===3&&new Set(result.rows.map(r=>r.id)).size===3&&result.rows.every(r=>Number.isFinite(r.monthly)&&Number.isFinite(r.score)))completeMission('compare')}
const openDecisionFromPet=()=>go('decision');
const discoverView=ref(null)
async function openRelaxFromPet(){go('discover');await nextTick();discoverView.value?.openRelax()}
onMounted(()=>window.addEventListener('lifebridge-open-relax',openRelaxFromPet))
onBeforeUnmount(()=>window.removeEventListener('lifebridge-open-relax',openRelaxFromPet))
onMounted(()=>window.addEventListener('lifebridge-open-decision',openDecisionFromPet));
onBeforeUnmount(()=>window.removeEventListener('lifebridge-open-decision',openDecisionFromPet));
// After a long quiet stretch of reading, the companion suggests a short break (at most twice per visit).
let idleTimer=0
const IDLE_EVENTS=['pointerdown','keydown','scroll']
function armIdle(){clearTimeout(idleTimer);idleTimer=setTimeout(()=>{if(account.value&&!document.hidden)showGuide({type:'idle'});armIdle()},180000)}
onMounted(()=>{IDLE_EVENTS.forEach(e=>window.addEventListener(e,armIdle,{passive:true}));armIdle()})
onBeforeUnmount(()=>{clearTimeout(idleTimer);IDLE_EVENTS.forEach(e=>window.removeEventListener(e,armIdle))})
const visitedDecision=ref(false);const page=ref(['#discover','#relax'].includes(location.hash)?'discover':'home'),revision=ref(0),decision=ref(null),evidence=ref({items:[],mode:'未导入'})
const question=ref(''),reply=ref(''),topic=ref('留港还是回深圳？');function openQuestion(){go('chat')}
const pendingPage=ref(''),accountMenu=ref(null)
const accountName=computed(()=>account.value.split('@')[0]||'访客')
const avatarLetter=computed(()=>Array.from(accountName.value)[0]?.toUpperCase()||'?')
function closeAccountMenu(){if(accountMenu.value)accountMenu.value.open=false}
function editAccount(){closeAccountMenu();pendingPage.value=['decision','career','chat','discover','home','sources'].includes(page.value)?page.value:'decision';start()}
function cancelProfile(){const target=profile.value?(pendingPage.value||'decision'):'home';pendingPage.value='';go(target)}
function dismissAccountMenu(e){if(accountMenu.value&&!accountMenu.value.contains(e.target))closeAccountMenu()}
function escapeAccountMenu(e){if(e.key==='Escape'&&accountMenu.value?.open){closeAccountMenu();accountMenu.value.querySelector('summary')?.focus()}}
onMounted(()=>{document.addEventListener('pointerdown',dismissAccountMenu);document.addEventListener('keydown',escapeAccountMenu)})
onBeforeUnmount(()=>{document.removeEventListener('pointerdown',dismissAccountMenu);document.removeEventListener('keydown',escapeAccountMenu)})
function go(p){
  closeAccountMenu();
  if(p==='home' && account.value){
    if(!profile.value){start();return}
    p='decision'
  }
  if(p==='sources'&&!debugMode.value)p='home';
  if((p==='chat'||p==='decision'||p==='career')&&(!account.value||!profile.value)){
    pendingPage.value=p
    if(account.value){start();return}
    p='home'
    message.value='登录并填好个人资料后，就能使用'+(pendingPage.value==='chat'?' AI 职业与政策顾问':pendingPage.value==='career'?'职业规划':'个人决策')
  }
  if(p==='decision')visitedDecision.value=true
  page.value=p;window.scrollTo({top:0,behavior:'instant'})
  if(account.value&&['decision','career','chat','discover'].includes(p))showGuide({type:'page',page:p},{delay:1400})
}
const steps=[{id:'me',n:'1',t:'我的情况'},{id:'results',n:'2',t:'比较三种生活'},{id:'year-sim',n:'3',t:'一年模拟'},{id:'insight',n:'4',t:'个人洞察'},{id:'next',n:'5',t:'行动与问 AI'}]
const activeStep=ref('me')
function jump(id){activeStep.value=id;document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'})}
function start(){
  message.value=''
  draft.value={stage:'',targetCareer:'',...(profile.value ?? {age:'',career:answers.value[0],salary:'',currency:'HKD',work:'',home:''})}
  legacyFields.value=[]
  if(profile.value){
    if(!workOptions.includes(profile.value.work)){
      draft.value.work=''
      legacyFields.value.push('工作城市')
    }
    if(!cities.includes(profile.value.home)){
      draft.value.home=''
      legacyFields.value.push('居住城市')
    }
  }
  draftAnswers.value=[...answers.value]
  go('wizard')
}
const journeyOpen=ref(false)
const decisionHeading=ref(null)
function finish(animate=true){
  decision.value=null;revision.value++
  const target=pendingPage.value||'decision'
  pendingPage.value=''
  message.value=''
  go(target)
  journeyOpen.value=animate!==false
}
async function endJourney(){journeyOpen.value=false;await nextTick();if(page.value==='decision')decisionHeading.value?.focus({preventScroll:true})}
async function saveProfile(){
  if(simulator.value && !await simulator.value.flushWorkspace()){
    message.value='预算还有修改未保存。请先回到比较页面处理保存状态。'
    return
  }
  const value=draft.value
  const next={...value,career:value.career.trim(),targetCareer:value.targetCareer.trim(),salary:value.work==='尚未就业'?0:value.salary}
  if(await persistProfile(next,draftAnswers.value))finish()
}
async function saveAbout({stage,goal,career,targetCareer}){
  const prefs=[...answers.value]
  prefs[3]=goal
  aboutMessage.value=''
  if(await persistProfile({...profile.value,stage,career:career.trim(),targetCareer:targetCareer.trim()},prefs))aboutMessage.value='资料已保存'
  else if(message.value){aboutMessage.value=message.value;message.value=''}
}
async function savePreferences(preferences){
  preferenceMessage.value=''
  if(await persistProfile({...profile.value,preferences},answers.value))preferenceMessage.value='生活偏好已保存'
  else if(message.value){preferenceMessage.value=message.value;message.value=''}
}
async function persistProfile(next,prefs){
  if(busy.value)return false
  busy.value=true;message.value=''
  try{
    const saved=await api('/api/account/profile',{profile:next,answers:prefs,version:profileVersion.value})
    profileVersion.value=saved.profileVersion
    profile.value=saved.profile;answers.value=saved.answers;completeMission('profile')
    return true
  }catch(e){message.value=e.message;return false}finally{busy.value=false}
}
async function saveProfileDetails(details){
  if(await persistProfile({...profile.value,...details},answers.value))return
  const error=message.value
  message.value=''
  throw Error(error||'暂时无法保存档案')
}
async function saveTiles(tiles){await saveProfileDetails({tiles})}
async function saveGraduationDate(graduationDate){await saveProfileDetails({graduationDate})}
async function logout(){
  if(busy.value)return
  busy.value=true;message.value=''
  try{if(simulator.value && !await simulator.value.flushWorkspace())throw Error('预算仍有未保存的修改，请先处理保存状态');await api('/api/account/logout',{});window.location.reload()}catch(e){message.value=e.message}finally{busy.value=false}
}
function ask(){if(!question.value.trim())return;reply.value='实时 AI 和知乎搜索还没接上。可以先比比三条路的收入、房租和通勤，再去确认工作和居留资格。这段只是演示提示，不是 AI 写的，也不是真人经验。'}
</script>
<template>
<div class="v3" :data-postcard="dark ? 'dusk' : 'post'" :class="{dark, 'auth-landing':page==='home', 'advisor-active': page === 'chat'}" :inert="journeyOpen || undefined">
<header v-show="page!=='home'" class="topnav lb-topnav">
  <a class="brand" href="#home" @click.prevent="go('home')"><span class="logo">↗</span><div>LifeBridge<em>AI</em><small>湾区人生决策</small></div></a>
  <nav aria-label="主导航"><button v-for="t in tabs" :key="t[0]" :class="{active:page===t[0]}" :aria-current="page===t[0]?'page':undefined" @click="go(t[0])">{{t[1]}}</button></nav>
  <div class="lb-account-tools">
    <ThemeSwitch class="lb-theme-switch"/>
    <a v-if="role==='admin'" class="lb-admin-link" href="/admin">管理入口</a>
    <details v-if="account" ref="accountMenu" class="lb-account-menu">
      <summary :aria-label="'个人账户：'+accountName"><span class="lb-avatar" aria-hidden="true">{{avatarLetter}}</span><span class="lb-account-copy"><strong>{{accountName}}</strong><small>{{role==='admin'?'管理员':'个人资料'}}</small></span><span class="lb-chevron" aria-hidden="true">⌄</span></summary>
      <div class="lb-account-pop"><div class="lb-account-identity"><strong>{{accountName}}</strong><small>{{account}}</small></div><button type="button" :disabled="busy" @click="editAccount">修改资料</button><a v-if="role==='admin'" href="/admin">管理入口 ↗</a><button class="lb-signout" type="button" :disabled="busy" @click="logout">退出登录</button><small v-if="message && page!=='home'" role="status">{{message}}</small></div>
    </details>
    <button v-else class="lb-guest-login" :disabled="busy" @click="go('home')"><span class="lb-avatar" aria-hidden="true">◎</span><span>登录</span></button>
  </div>
</header>
<main><p v-if="message&&page!=='home'" class="error" role="alert">{{message}}</p>
<section v-if="page==='home'" class="auth-spread" aria-labelledby="auth-title">
  <div class="auth-copy">
    <ThemeSwitch class="home-theme-switch"/>
    <h1 id="auth-title">我的三种人生</h1>
    <p class="pc-subtitle">用我的工资、房租和通勤时间，比较留港、回深圳和跨境生活。</p>
    <div class="auth-envelope">
    <div v-if="mode==='login'||mode==='register'" class="auth-modes" role="tablist" aria-label="账号操作" @keydown.left.prevent="switchAuthMode(mode==='login'?'register':'login');$nextTick(()=>documentFocusTab())" @keydown.right.prevent="switchAuthMode(mode==='login'?'register':'login');$nextTick(()=>documentFocusTab())">
      <button id="login-tab" role="tab" aria-controls="auth-panel" type="button" :aria-selected="mode==='login'" :tabindex="mode==='login'?0:-1" :disabled="busy" @click="switchAuthMode('login')">登录</button>
      <button id="register-tab" role="tab" aria-controls="auth-panel" type="button" :aria-selected="mode==='register'" :tabindex="mode==='register'?0:-1" :disabled="busy" @click="switchAuthMode('register')">注册</button>
    </div>
    <p v-if="message" :class="{error:!demo&&!messageOk,ok:messageOk}" role="status">{{message}}</p>
<form v-if="mode==='forgot'" class="auth-reset" @submit.prevent="sendForgot"><h3>忘记密码</h3><p class="hint">输入注册时用的邮箱，我们会发一个 6 位验证码到邮箱。</p><label>邮箱<input type="email" placeholder="you@example.com" autocomplete="email" v-model.trim="email" required></label><div class="toolbar"><button class="primary" :disabled="busy">发送验证码</button><button class="secondary" type="button" :disabled="busy" @click="backToLogin">返回登录</button></div></form>
<form v-else-if="mode==='reset'" class="auth-reset" @submit.prevent="submitReset"><h3>输入验证码，设置新密码</h3><label>邮箱<input type="email" autocomplete="email" v-model.trim="email" required></label><label>6 位验证码<input type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="邮件里的 6 位数字" autocomplete="one-time-code" v-model.trim="resetCode" required></label><label>新密码<input type="password" placeholder="至少 8 位" autocomplete="new-password" v-model="password" minlength="8" maxlength="128" required></label><label>确认新密码<input type="password" placeholder="请再次输入" autocomplete="new-password" v-model="confirmPassword" minlength="8" maxlength="128" required></label><div class="toolbar"><button class="primary" :disabled="busy||!/^\d{6}$/.test(resetCode)||password.length<8||password!==confirmPassword">重置密码</button><button class="secondary" type="button" :disabled="busy||cooldown>0" @click="resendCode">{{cooldown>0?'重新发送（'+cooldown+'s）':'重新发送验证码'}}</button><button class="secondary" type="button" :disabled="busy" @click="backToLogin">返回登录</button></div></form>
<form v-else id="auth-panel" role="tabpanel" :aria-labelledby="mode==='login'?'login-tab':'register-tab'" @submit.prevent="authenticate">
<label v-if="demo && mode==='register'">昵称<input v-model.trim="nickname" autocomplete="off" required maxlength="60"></label>
<div class="field-grid"><label>邮箱<input type="email" placeholder="you@example.com" autocomplete="email" v-model.trim="email" required></label><label>密码<input type="password" placeholder="至少 8 位" v-model="password" :autocomplete="mode==='login'?'current-password':'new-password'" minlength="8" maxlength="128" required></label><label v-if="!demo && mode==='register'" class="confirm-password-field">确认密码<input type="password" v-model="confirmPassword" autocomplete="new-password" minlength="8" maxlength="128" required placeholder="请再次输入密码" :aria-invalid="confirmPassword.length>0 && password!==confirmPassword" aria-describedby="confirm-password-status"><small id="confirm-password-status" aria-live="polite" v-if="confirmPassword.length" :class="password===confirmPassword?'password-match':'password-mismatch'">{{password===confirmPassword?'✓ 两次密码一致':'两次输入的密码不一致'}}</small></label></div>
<div class="toolbar"><button class="primary" :disabled="busy || (mode==='register' && (password.length<8 || (!demo && password!==confirmPassword)))">{{mode==='login'?'登录':'注册并填写资料'}}</button><button v-if="!demo" class="secondary guest-entry" type="button" :disabled="busy" @click="tryGuest">游客体验（免注册）</button></div><p v-if="mode==='login'" class="forgot-row"><button v-if="mode==='login'" class="link-button forgot-link" type="button" :disabled="busy" @click="openForgot">忘记密码？</button></p><p v-if="!demo" class="hint">游客会先用一份示例资料，之后随时可以在“修改资料”里换成你自己的。登录状态保留一天。</p></form>
    </div>
  </div>
  <PostcardDeck :night="dark"/>
</section>
<section v-else-if="page==='wizard'" class="wizard panel profile-wizard">
  <aside class="profile-scene">
    <div class="profile-edition"><span>↗</span> LIFEBRIDGE <small>01 / PROFILE</small></div>
    <div class="profile-scene-copy"><p>GREATER BAY AREA</p><h2>下一站，<br>你的生活。</h2><span>从你现在的真实情况出发，看看几种不同的未来。</span></div>
    <BayMap class="profile-map" :work="draft?.work" :home="draft?.home" :night="dark"/>
    <div class="profile-scene-foot"><div><strong>11</strong><span>湾区城市</span></div><div><strong>03</strong><span>生活情境</span></div></div>
    <small class="profile-map-note">按真实位置画的示意图，海岸线有简化</small>
  </aside>
  <div class="profile-form">
  <div class="profile-form-head"><span>个人档案 / PERSONAL PROFILE</span><h1>填写我的情况</h1><p>填一下你在哪工作、住在哪、大概挣多少，后面的比较都从这里算起。</p></div>
<form @submit.prevent="saveProfile">
  <div class="field-grid">
    <label>年龄段<select v-model="draft.age" required><option disabled value="">请选择</option><option v-for="age in ['18 岁以下','18–24 岁','25–34 岁','35–44 岁','45 岁及以上']" :key="age">{{age}}</option></select></label>
    <CareerSelect v-model="draft.career" label="当前职业"/>
    <CareerSelect v-model="draft.targetCareer" label="目标职业"/>
    <label>工作城市<select v-model="draft.work" required>
      <option disabled value="">请选择</option><option v-for="city in workOptions" :key="city">{{city}}</option>
    </select></label>
    <label>居住城市<select v-model="draft.home" required>
      <option disabled value="">请选择</option><option v-for="city in cities" :key="city">{{city}}</option>
    </select></label>
    <template v-if="draft.work!=='尚未就业'">
      <label>月薪区间<select v-model.number="draft.salary" required aria-label="月薪区间（预算按中间值算）">
        <option disabled value="">请选择</option>
        <option v-for="band in salaryBands" :key="band.value" :value="band.value">{{band.label}}</option>
        <option v-if="draft.salary!=='' && !salaryBands.some(band=>band.value===draft.salary)" :value="draft.salary">原月薪 {{formatSalary(draft.salary)}}</option>
      </select><small class="hint">预算按区间的中间值算（10 万以上按 10 万算）。</small></label>
      <label>币种<select v-model="draft.currency"><option value="HKD">港币（HKD）</option><option value="RMB">人民币（RMB）</option><option value="USD">美元（USD）</option></select></label>
    </template>
    <label>人生阶段（选填）<select v-model="draft.stage"><option value="">请选择</option><option v-for="stage in stages" :key="stage">{{stage}}</option></select></label>
    <label v-for="(q,i) in questions" :key="q.title">{{q.title}}（选填）<select v-model="draftAnswers[i+2]"><option value="">请选择</option><option v-for="value in q.options" :key="value">{{value}}</option><option v-if="i===1 && answers[3] && !q.options.includes(answers[3])" :value="answers[3]">{{answers[3]}}</option></select></label>
  </div>
  <p v-if="legacyFields.length" class="profile-model-note" role="status">旧档案中的{{legacyFields.join('和')}}现在已经没有这个选项了，请重新选一个再保存。</p>
  <p v-if="draft.work==='深圳' && draft.home==='香港'" class="profile-model-note">你现在的工作地和居住地，不在这三条路线里。</p>
  <p class="hint profile-privacy">资料会存在你的账号里。</p>
  <div class="wizard-actions"><button class="secondary" type="button" @click="cancelProfile">返回</button><button class="primary" type="submit" :disabled="busy">保存并查看三路径</button></div>
</form>
</div>
</section>
<div v-show="page==='decision'"><div class="section-title head-with-buddy"><div><h2 ref="decisionHeading" tabindex="-1">{{topic}}</h2></div><Buddy class="head-buddy" mood="wave" :size="46" row say="选一条路，我陪你把一年算清楚"/></div><nav class="step-nav" aria-label="决策页分步导航"><button v-for="st in steps" :key="st.id" type="button" :class="{on:activeStep===st.id}" @click="jump(st.id)"><b>{{st.n}}</b>{{st.t}}</button></nav><div v-if="profile" id="me" class="panel"><h3>我的情况<small v-if="guest" class="hint"> · 这是游客示例资料，可以在账号菜单的“修改资料”里换成你自己的</small></h3><MyTiles :tiles="profileTiles" :owner="storageId" :saved="profile.tiles" :persist="saveTiles" /></div><div v-else-if="answers.some(Boolean)" class="panel"><h3>我的情况</h3><p>{{answers.filter(Boolean).join(' · ')}}</p><p class="hint">下面的数字先按你选的薪资区间和偏好填好了，实际工资和开销都可以在下面改。</p></div><Simulator ref="simulator" v-if="visitedDecision" :owner="storageId" :key="revision" :answers="answers" :personal-profile="profile" :stages="stages" :goals="questions[1].options" :saving-profile="busy" :profile-message="aboutMessage" :preference-message="preferenceMessage" @save-about="saveAbout" @save-preferences="savePreferences" @result="acceptDecision" @workspace-saved="workspaceVersion=$event"/><DecisionIntelligence v-if="visitedDecision" :key="revision" :personal-profile="profile" :workspace-version="workspaceVersion" :save-graduation="saveGraduationDate" :debug-mode="debugMode" @apply-suggestion="applyDecisionSuggestion" @ask="askFromIntelligence" @mission="completeMission"/><div class="toolbar"><button class="primary" @click="question=topic;openQuestion()">继续问 AI</button></div><ActionPlan :decision="decision" :evidence="evidence"/>
<section v-if="account&&profile" class="lb-career-next" aria-label="下一步职业规划"><div class="lb-career-next-copy"><small>下一步 · CAREER COMPASS</small><h2>想清楚了，就开始准备</h2><p>看看你想去的城市和行业都在招什么人，排一张自己的求职时间表。去哪里不用现在就定。</p></div><button type="button" class="primary lb-career-next-button" @click="go('career')">进入职业规划 <span aria-hidden="true">→</span></button></section></div>
<CareerTimeline v-if="page==='career'&&account&&profile" :profile="profile" embedded @ask="askFromIntelligence"/>
<CareerAdvisor
      v-if="account && profile"
      v-show="page === 'chat'"
      :profile="profile"
      :initial-question="question"
    />

<Discover ref="discoverView" v-if="page==='discover'" :key="account" :account="account" :profile="profile" @login="pendingPage='discover';go('home')"/>
<div v-if="debugMode" v-show="page==='sources'"><Evidence @evidence="evidence=$event"/><div class="panel"><h3>你的数据与隐私</h3><p>你的资料存在我们自己的服务器上；导入的资料和计算也只在我们的后端处理。</p></div></div>
</main><footer v-if="page!=='home'" class="buddy-footer"><Buddy mood="sleep" :size="26"/><span>这里的内容来自公开资料和你填的信息，只供参考，不算法律、移民、税务或理财建议。</span></footer>
<nav v-show="page!=='home'" class="mobile-tabs lb-mobile-tabs" :style="{gridTemplateColumns: 'repeat('+tabs.length+',minmax(0,1fr))'}" aria-label="手机导航"><button v-for="t in tabs" :key="t[0]" :class="{active:page===t[0]}" :aria-current="page===t[0]?'page':undefined" @click="go(t[0])">{{t[1]}}</button></nav>
</div>
<JourneyIntro v-if="journeyOpen" :profile="profile" @complete="endJourney"/>
</template>

<style scoped>
.v3 .profile-wizard{max-width:1100px;width:100%;display:grid;grid-template-columns:minmax(250px,.72fr) minmax(0,1.28fr);padding:0;margin:24px auto 36px;overflow:hidden;border-radius:22px;border:1px solid var(--line);box-shadow:0 16px 48px #173a2c0a}
.profile-scene{position:relative;isolation:isolate;background:radial-gradient(ellipse at 100% 20%,#426f61 0%,transparent 56%),linear-gradient(150deg,#153b35,#102c28 75%);color:#f0f7ee;padding:clamp(24px,3vw,40px);display:flex;flex-direction:column;justify-content:space-between;gap:24px;min-width:0}
.profile-scene::before{content:"";position:absolute;inset:0;z-index:-1;opacity:.3;background:repeating-linear-gradient(125deg,transparent 0 40px,#ffffff0c 41px,transparent 42px 80px)}
.profile-edition{display:flex;align-items:center;gap:9px;font-size:14px;font-weight:700;letter-spacing:.08em}
.profile-edition>span{width:29px;height:29px;display:grid;place-items:center;border:1px solid #a7d8c78a;border-radius:8px;color:#b7decf;font-size:19px}
.profile-edition small{margin-left:auto;font-size:11px;color:#b6d3c8;letter-spacing:.09em}
.profile-scene-copy p{font-size:12px;letter-spacing:.2em;font-weight:600;color:#b5dbce;margin:0 0 14px}
.profile-scene-copy h2{font-size:clamp(35px,4vw,52px);font-weight:650;line-height:1.18;letter-spacing:-.055em;color:#f1f5e9;margin:0 0 16px}
.profile-scene-copy>span{font-size:14.5px;line-height:1.7;color:#ccdfd7}
.profile-map{width:100%;height:auto;display:block;overflow:visible}
.profile-scene-foot{display:grid;grid-template-columns:1fr 1fr;gap:20px;border-top:1px solid #c5ded233;padding-top:16px}
.profile-scene-foot>div{display:flex;flex-direction:column;gap:3px}
.profile-scene-foot strong{font-size:42px;line-height:1;letter-spacing:-.055em;font-weight:600;color:#e7f0d7;font-variant-numeric:tabular-nums}
.profile-scene-foot span,.profile-map-note{font-size:13px;color:#c4dad0}
.profile-map-note{font-size:12px;margin-top:-14px}
.profile-form{padding:clamp(24px,3.4vw,44px);min-width:0}
.profile-form-head>span{font-size:12px;font-weight:700;letter-spacing:.12em;color:var(--muted)}
.v3 .profile-wizard .profile-form h1{margin:10px 0 7px;font-size:clamp(28px,3vw,38px);letter-spacing:-.04em}
.profile-form-head>p{font-size:14.5px;color:var(--muted);margin:0 0 24px;line-height:1.65}
.profile-form .field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 16px;align-items:start}
.profile-form .field-grid>label{min-width:0;display:flex;flex-direction:column;font-size:14.5px;font-weight:650;line-height:1.5;color:var(--muted);margin:0}
.v3 .profile-form .field-grid select,.v3 .profile-form .field-grid input{width:100%;margin:6px 0 0;min-height:46px;border-radius:9px;font-size:15.5px;padding:10px 12px}
.profile-form .field-grid .hint{font-size:12px;font-weight:400;margin:4px 0 0;line-height:1.5}
.profile-model-note{border-left:2px solid var(--accent);padding:8px 12px;font-size:14px;color:var(--muted);background:var(--paper);margin:16px 0 0;line-height:1.6}
.profile-privacy{margin:20px 0 14px;font-size:14px}
.profile-form .wizard-actions{padding-top:14px;border-top:1px solid var(--line);gap:10px}
.profile-form .wizard-actions button{min-height:46px}
@media(max-width:800px){.v3 .profile-wizard{grid-template-columns:minmax(0,1fr);margin:12px auto 28px}.profile-scene{padding:22px;gap:12px}.profile-scene-copy h2{font-size:32px;margin:0 0 8px}.profile-scene-copy h2 br{display:none}.profile-scene-copy p{margin-bottom:8px}.profile-map{display:none}.profile-scene-foot{display:flex;gap:28px;padding-top:12px}.profile-scene-foot>div{flex-direction:row;align-items:baseline;gap:7px}.profile-scene-foot strong{font-size:25px}.profile-map-note{display:none}.profile-form{padding:22px}}
@media(max-width:460px){.profile-form .field-grid{grid-template-columns:minmax(0,1fr);gap:12px}.profile-form{padding:18px}.profile-form .wizard-actions{flex-wrap:nowrap}}
.confirm-password-field{grid-column:1/-1}
.confirm-password-field small{display:block;margin-top:5px;font-size:14px;font-weight:500}
.password-match{color:#26704f}.password-mismatch{color:#a52b36}
.v3.dark .password-match{color:#9bddb5}.v3.dark .password-mismatch{color:#ffb3ba}
.confirm-password-field input[aria-invalid=true]{border-color:#a52b36}
/* Navigation-only styles: avoid changing shared component CSS. */
.v3 .lb-topnav{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:clamp(8px,1.5vw,20px);height:auto;min-height:76px;padding:10px max(20px,calc((100vw - 1440px)/2));overflow:visible}
.v3 .lb-topnav .brand{white-space:nowrap;flex-shrink:0}
.v3 .lb-topnav nav{display:flex;justify-content:center;align-items:center;gap:4px;min-width:0;flex-wrap:wrap;overflow:visible}
.v3 .lb-topnav nav button{padding:9px clamp(7px,1vw,15px);font-size:15.5px;white-space:nowrap}
.lb-account-tools{display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0}
.lb-admin-link{white-space:nowrap;color:var(--muted);font-size:14px;padding:6px}
.v3 .lb-account-tools .theme-toggle{min-width:40px;width:40px;height:40px;min-height:40px;padding:0}
.lb-account-menu{position:relative;min-width:0}
.lb-account-menu summary,.lb-guest-login{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none;padding:4px 7px;border:1px solid var(--line);border-radius:28px;background:var(--surface);color:var(--ink);min-height:44px}
.lb-account-menu summary::-webkit-details-marker{display:none}
.lb-account-menu summary:hover,.lb-guest-login:hover{border-color:var(--accent)}
.lb-avatar{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:50%;background:#dce9dc;color:#245c4d;font-size:16px;font-weight:750}
.lb-account-copy{display:grid;text-align:left;gap:1px;min-width:0;max-width:100px;line-height:1.25}
.lb-account-copy strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-account-copy small,.lb-chevron{font-size:13px;color:var(--muted)}
.lb-account-pop{position:absolute;top:calc(100% + 9px);right:0;width:min(252px,calc(100vw - 32px));background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 35px #102c2826;padding:7px;z-index:50;display:grid;gap:2px}
.lb-account-identity{display:grid;gap:4px;padding:12px;border-bottom:1px solid var(--line);min-width:0;overflow-wrap:anywhere}
.lb-account-identity small{font-size:13px;color:var(--muted)}
.lb-account-pop button,.lb-account-pop a{display:block;text-align:left;background:none;border:0;border-radius:8px;color:var(--ink);padding:11px 12px;font-size:15.5px;cursor:pointer}
.lb-account-pop button:hover,.lb-account-pop a:hover{background:var(--paper)}
.lb-account-pop .lb-signout{color:#b05243}
.v3.dark .lb-account-pop .lb-signout{color:#f0ad9d}
.v3 .lb-mobile-tabs button{white-space:normal;line-height:1.25;min-width:0}
@media(max-width:1120px){.lb-account-tools .lb-account-copy,.lb-account-tools .lb-chevron{display:none}.v3 .lb-topnav nav button{font-size:14.5px;padding:8px}.lb-admin-link{display:none}.lb-guest-login span:last-child{display:block}.v3 .lb-topnav{gap:8px}}
@media(max-width:760px){.v3 .lb-topnav{display:flex;justify-content:space-between;min-height:64px;padding:8px 14px;flex-wrap:nowrap}.v3 .lb-topnav nav{display:none}.lb-account-tools{gap:6px}.v3 .lb-mobile-tabs button{font-size:14px;padding:8px 2px}.lb-account-tools .lb-admin-link{display:block;font-size:13px;padding:3px}.lb-avatar{width:32px;height:32px;flex-basis:32px}.v3 .lb-account-tools .theme-toggle{width:34px;min-width:34px;height:34px;min-height:34px}}
@media(max-width:365px){.lb-account-tools .lb-admin-link{display:none}.v3 .lb-topnav .brand{font-size:18px}.v3 .lb-topnav{padding-inline:10px}.v3 .lb-mobile-tabs button{font-size:13px}}
.lb-career-next{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;margin:28px 0 36px;padding:clamp(20px,3vw,32px);background:var(--surface);border:1px solid var(--line);border-left:4px solid #709b79;border-radius:16px}.lb-career-next-copy{flex:1 1 300px;min-width:0}.lb-career-next-copy small{font-size:13px;letter-spacing:.1em;font-weight:700;color:var(--muted)}.lb-career-next-copy h2{font-size:clamp(22px,3vw,30px);line-height:1.3;margin:8px 0}.lb-career-next-copy p{margin:0;color:var(--muted);line-height:1.65;font-size:15.5px}.lb-career-next-button{flex-shrink:0;white-space:nowrap}@media(max-width:600px){.lb-career-next-button{width:100%}}
</style>
