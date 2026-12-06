<script setup>
import {computed,nextTick,onBeforeUnmount,ref} from 'vue'
import PetFace from './PetFace.vue'
import {quoteFor,showCheer} from '../lib/companion.js'
// 乔乔解压角: a breathing guide and a "pop your worries" game. Nothing here is stored or sent anywhere.
const open=ref(false),tab=ref('breath'),heading=ref(null)
async function reveal(){
  open.value=true
  await nextTick()
  heading.value?.scrollIntoView({block:'center'})
  heading.value?.focus({preventScroll:true})
}
defineExpose({reveal})
// ---- breathing: in 4s, hold 2s, out 6s ----
const STEPS=[{key:'in',label:'慢慢吸气',ms:4000,scale:1.28},{key:'hold',label:'停一停',ms:2000,scale:1.28},{key:'out',label:'缓缓呼气',ms:6000,scale:.82}]
const running=ref(false),stepIndex=ref(2),rounds=ref(0)
let timer,ticker
const remain=ref(0)
function startTick(ms){clearInterval(ticker);remain.value=Math.round(ms/1000);ticker=setInterval(()=>{if(remain.value>1)remain.value--},1000)}
const step=computed(()=>STEPS[stepIndex.value])
function next(){
  stepIndex.value=(stepIndex.value+1)%STEPS.length
  if(stepIndex.value===0&&rounds.value<999)rounds.value++
  startTick(STEPS[stepIndex.value].ms);timer=setTimeout(next,STEPS[stepIndex.value].ms)
}
function startBreath(){if(running.value)return;running.value=true;rounds.value=0;stepIndex.value=0;startTick(STEPS[0].ms);timer=setTimeout(next,STEPS[0].ms)}
function stopBreath(){running.value=false;clearTimeout(timer);clearInterval(ticker);const done=rounds.value;stepIndex.value=2;if(done>=2)showCheer({type:'relax',kind:'breath',rounds:done},{delay:200})}
onBeforeUnmount(()=>{clearTimeout(timer);clearInterval(ticker)})
// ---- worry bubbles ----
const POOL=['简历没回音','面试好紧张','不知道选哪个','别人都比我强','怕被拒绝','时间不够用','房租好贵','一个人在异乡','爸妈会不会担心','offer 比较不过来','深圳还是香港','要不要考证','英语不够好','被 HR 已读不回','加班太多','存款数字太小','怕选错','不知道自己适合什么','同学都上岸了','简历没亮点','笔试没把握','群面怕冷场','要不要读研','户口 / 签证问题','通勤太久','没有人商量','怕年龄太大','转行会不会晚','实习没转正','工资谈不拢','睡不好','总是拖延','怕让别人失望','社交好累','钱不够花','未来看不清','今天又没进展','手机刷太久','比较焦虑','什么都想要']
const HUES=[350,24,48,96,160,196,226,268,310]
const rnd=(a,b)=>a+Math.random()*(b-a)
function makeBubble(id,text,left,top){return {id,text,popped:false,left,top,size:Math.round(rnd(88,118)),hue:HUES[Math.floor(Math.random()*HUES.length)],dur:+rnd(3.2,6).toFixed(1),dx:Math.round(rnd(-14,14)),delay:+rnd(0,1.6).toFixed(2)}}
function makeRound(){
  const pick=[...POOL].sort(()=>Math.random()-.5).slice(0,12),out=[]
  pick.forEach((t,i)=>{const c=i%4,r=Math.floor(i/4);out.push(makeBubble(i,t,Math.max(0,Math.min(78,c*25+rnd(-2,3))),Math.max(0,Math.min(70,r*33+rnd(-2,3)))))})
  return out
}
const bubbles=ref(makeRound())
const popped=ref(0),said=ref(''),worry=ref(''),seq=ref(100)
function pop(b){
  if(b.popped)return
  b.popped=true;popped.value++;said.value=quoteFor(popped.value*3+b.id)
  if(bubbles.value.every(x=>x.popped))showCheer({type:'relax',kind:'bubbles'},{delay:600})
}
function addWorry(){
  const t=worry.value.trim().slice(0,14);if(!t)return
  bubbles.value.push(makeBubble(seq.value++,t,rnd(2,76),rnd(2,68)));worry.value=''
}
function reset(){popped.value=0;said.value='';bubbles.value=makeRound();seq.value=100}
const left=computed(()=>bubbles.value.filter(b=>!b.popped).length)
</script>
<template>
<section class="relax panel" aria-label="乔乔解压角">
  <button type="button" ref="heading" class="relax-head" :aria-expanded="open" @click="open=!open">
    <span class="relax-face" aria-hidden="true"><PetFace happy/></span>
    <span class="relax-copy"><strong>乔乔解压角</strong><small>焦虑的时候，来这里待一会儿。呼吸、戳破烦恼，都不会记录任何内容。</small></span>
    <span class="relax-go">{{open?'收起':'进来坐坐'}}</span>
  </button>
  <div v-if="open" class="relax-body">
    <div class="relax-tabs" role="tablist"><button type="button" role="tab" :aria-selected="tab==='breath'" @click="tab='breath'">🌬 跟我呼吸</button><button type="button" role="tab" :aria-selected="tab==='bubble'" @click="tab='bubble'">🫧 戳破烦恼</button></div>
    <div v-if="tab==='breath'" class="breath">
      <div class="orb-wrap" :class="[running?'ph-'+step.key:'ph-idle']" :key="'w'+running"><i v-for="n in 3" :key="'r'+n+stepIndex+rounds" class="wave" :class="{go:running}" :style="{animationDuration:(running?step.ms:3000)+'ms',animationDelay:(n-1)*(running?step.ms/6:900)+'ms',animationDirection:running&&step.key==='out'?'reverse':'normal'}"></i><svg v-if="running" class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" class="ring-bg"/><circle :key="'c'+stepIndex+'-'+rounds" cx="60" cy="60" r="55" class="ring-fg" :style="{animationDuration:step.ms+'ms'}"/></svg><div class="orb" :class="{on:running,idle:!running}" :style="{transform:running?'scale('+step.scale+')':'',transitionDuration:(running?step.ms:600)+'ms'}"><span class="orb-face"><PetFace :happy="running"/></span></div><b v-if="running" class="count" aria-hidden="true">{{remain}}</b><em v-for="d in 6" :key="'d'+d" class="spark" :class="{go:running}" :style="{'--a':(d*60)+'deg',animationDelay:(d*.4)+'s'}" aria-hidden="true"></em></div>
      <p class="cue" role="status" aria-live="polite">{{running?step.label:'准备好了就开始，跟着圆圈一起慢慢呼吸'}}</p>
      <p v-if="running" class="hint">已经完整呼吸了 {{rounds}} 轮 · 想停就停</p>
      <button type="button" class="primary" @click="running?stopBreath():startBreath()">{{running?'休息一下':'开始呼吸'}}</button>
    </div>
    <div v-else class="bubbles">
      <p class="hint">把让你烦的事戳破它。也可以写一个自己的烦恼，只在这个页面里，不会保存。</p>
      <div class="field"><button v-for="b in bubbles" :key="b.id" type="button" class="bub" :class="{gone:b.popped}" :style="{left:b.left+'%',top:b.top+'%','--s':b.size+'px','--h':b.hue,'--dur':b.dur+'s','--dx':b.dx+'px',animationDelay:b.delay+'s'}" :disabled="b.popped" :aria-label="b.popped?'已戳破':'戳破：'+b.text" @click="pop(b)">{{b.popped?'✦':b.text}}</button></div>
      <p v-if="said" class="said" role="status"><span class="said-face"><PetFace happy/></span>{{said}}</p>
      <form class="add" @submit.prevent="addWorry"><input v-model="worry" maxlength="14" placeholder="写下一个烦恼，比如：怕面试冷场"><button class="secondary" :disabled="!worry.trim()">放进泡泡</button><button type="button" class="secondary" @click="reset">换一批新泡泡</button></form>
      <p class="hint">已戳破 {{popped}} 个烦恼 · 还剩 {{left}} 个<template v-if="!left"> · 全部戳完啦，点「换一批新泡泡」再来</template></p>
    </div>
  </div>
</section>
</template>
<style scoped>
.relax{margin-bottom:20px;padding:0;overflow:hidden;background:linear-gradient(120deg,var(--surface,#fff),rgba(107,143,184,.14));border:2px solid var(--line,#d8dfd8)}
.relax-head{display:flex;align-items:center;gap:14px;width:100%;padding:16px 20px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.relax-face{flex:none;width:52px;height:50px;padding:4px;border:3px solid var(--pc-line,#25483a);border-radius:14px;background:var(--pc-paper,#fffaf0);display:grid;place-items:center}
.relax-copy{flex:1;display:grid;gap:3px}.relax-copy strong{font-size:17px}.relax-copy small{color:var(--muted);font-size:14.5px;line-height:1.5}
.relax-go{padding:7px 16px;border-radius:99px;background:var(--pc-accent,#2f6b52);color:#fff;font-size:14.5px;white-space:nowrap}
.relax-head:focus-visible{outline:3px solid var(--accent,#2f6b52);outline-offset:-3px}
.relax-body{padding:6px 20px 20px;border-top:2px dashed var(--line,#d8dfd8)}
.relax-tabs{display:flex;gap:8px;margin:12px 0}.relax-tabs button{padding:7px 14px;border:2px solid var(--line,#d8dfd8);border-radius:99px;background:transparent;color:inherit;font:inherit;cursor:pointer}.relax-tabs button[aria-selected=true]{background:var(--pc-accent,#2f6b52);border-color:var(--pc-accent,#2f6b52);color:#fff}
.breath{display:grid;justify-items:center;gap:10px;text-align:center}.orb-wrap{width:190px;height:190px;display:grid;place-items:center}
.orb{width:130px;height:130px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#fff7e0,#cfe3d8 60%,#9fc4b3);box-shadow:0 0 40px rgba(107,170,150,.45);transition-property:transform;transition-timing-function:ease-in-out}
.orb-face{width:54px;height:51px;display:grid;place-items:center}
.cue{margin:0;font-size:20px;font-weight:650;min-height:30px}.hint{margin:0;color:var(--muted);font-size:14.5px}
.field{background:linear-gradient(180deg,#eaf3ff,#fdf0f6 55%,#fff7e0)!important;position:relative;height:380px;margin:8px 0;border-radius:16px;background:linear-gradient(180deg,rgba(107,143,184,.08),rgba(107,143,184,.2));overflow:hidden}
.bub{position:absolute;width:var(--s,112px);height:var(--s,112px);border-radius:50%;display:grid;place-items:center;padding:12px;font:inherit;font-size:15px;font-weight:600;line-height:1.3;text-align:center;color:hsl(var(--h),45%,22%);border:2px solid hsla(var(--h),65%,62%,.8);background:radial-gradient(circle at 30% 26%,hsla(var(--h),100%,98%,.97),hsla(var(--h),85%,80%,.75) 70%);box-shadow:inset -6px -8px 14px hsla(var(--h),80%,70%,.35),0 6px 14px hsla(var(--h),60%,50%,.18);cursor:pointer;animation:float var(--dur,4s) ease-in-out infinite;transition:transform .12s}
.bub::before{content:'';position:absolute;left:18%;top:14%;width:22%;height:14%;border-radius:50%;background:rgba(255,255,255,.85);transform:rotate(-30deg)}
.bub:hover:enabled{transform:scale(1.07)}.bub.gone{animation:pop .45s ease-out forwards;pointer-events:none}
.said{display:flex;align-items:center;gap:10px;margin:8px 0;padding:10px 14px;border-radius:14px;background:var(--surface,#fff);border:2px solid var(--line,#d8dfd8);line-height:1.6}.said-face{flex:none;width:34px;height:32px;display:grid;place-items:center}
.add{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.add input{flex:1;min-width:180px;padding:8px 11px;border:1px solid var(--line,#d8dfd8);border-radius:10px;font:inherit;background:var(--surface,#fff);color:inherit}
@keyframes float{0%,100%{transform:translate(0,0)}25%{transform:translate(var(--dx,0),-10px)}50%{transform:translate(0,-16px)}75%{transform:translate(calc(var(--dx,0)*-1),-6px)}}@keyframes pop{0%{transform:scale(1);opacity:1}40%{transform:scale(1.35);opacity:.9}100%{transform:scale(1.6);opacity:0}}
@media(max-width:560px){.field{height:420px}.bub{width:calc(var(--s,100px)*.78);height:calc(var(--s,100px)*.78);font-size:13.5px;padding:6px}}@media(prefers-reduced-motion:reduce){.bub{animation:none}.orb{transition:none}}
@media(max-width:520px){.relax-go{display:none}.bub{width:92px;height:92px;font-size:14px}}
.orb-wrap{position:relative;width:260px;height:260px;display:grid;place-items:center}.orb-wrap>*{grid-area:1/1}
.orb-wrap .orb{position:relative;z-index:2;width:140px;height:140px}
.ph-in .orb{background:radial-gradient(circle at 35% 30%,#fffbe8,#ffe3a6 58%,#f4b860);box-shadow:0 0 54px rgba(244,184,96,.6)}
.ph-hold .orb{background:radial-gradient(circle at 35% 30%,#fff3f6,#ffcfe0 58%,#f29bb8);box-shadow:0 0 54px rgba(242,155,184,.55)}
.ph-out .orb{background:radial-gradient(circle at 35% 30%,#f2fff8,#bfe8d4 58%,#7fc3a8);box-shadow:0 0 54px rgba(127,195,168,.6)}
.orb.idle{animation:idleBeat 3.2s ease-in-out infinite}@keyframes idleBeat{0%,100%{transform:scale(.96)}50%{transform:scale(1.06)}}
.wave{position:absolute;width:150px;height:150px;border-radius:50%;border:3px solid rgba(107,170,150,.4);opacity:0;animation:wave 3s ease-out infinite}.wave.go{animation-timing-function:ease-in-out;animation-iteration-count:1;animation-fill-mode:both}
.ph-in .wave{border-color:rgba(244,184,96,.55)}.ph-hold .wave{border-color:rgba(242,155,184,.5)}
@keyframes wave{0%{transform:scale(.8);opacity:.65}100%{transform:scale(1.7);opacity:0}}
.ring{position:absolute;width:232px;height:232px;transform:rotate(-90deg)}.ring circle{fill:none;stroke-width:5}.ring-bg{stroke:rgba(107,170,150,.18)}.ring-fg{stroke:#438568;stroke-linecap:round;stroke-dasharray:346;stroke-dashoffset:346;animation:ringfill linear forwards}
@keyframes ringfill{to{stroke-dashoffset:0}}
.count{position:absolute;z-index:3;bottom:14px;font-size:30px;font-weight:900;color:#2d6a50;font-variant-numeric:tabular-nums}
.spark{position:absolute;width:12px;height:12px;border-radius:50%;background:#ffd777;opacity:.0;transform:rotate(var(--a)) translateY(-118px)}.spark.go{animation:sparkle 2.4s ease-in-out infinite}
@keyframes sparkle{0%,100%{opacity:0;transform:rotate(var(--a)) translateY(-118px) scale(.4)}50%{opacity:.95;transform:rotate(calc(var(--a) + 40deg)) translateY(-122px) scale(1)}}
.cue{font-size:24px!important}
@media(prefers-reduced-motion:reduce){.orb.idle,.wave,.spark.go{animation:none}}
/* night mode: the pond, the bubbles and the breathing orb follow the theme */
.v3.dark .field,[data-postcard=dusk] .field{background:linear-gradient(180deg,#16263b,#241f3d 55%,#2f2a2a)!important}
.v3.dark .bub,[data-postcard=dusk] .bub{color:hsl(var(--h),70%,92%);border-color:hsla(var(--h),70%,70%,.75);background:radial-gradient(circle at 30% 26%,hsla(var(--h),80%,78%,.55),hsla(var(--h),65%,45%,.4) 72%);box-shadow:inset -6px -8px 14px hsla(var(--h),70%,30%,.5),0 0 18px hsla(var(--h),80%,60%,.35)}
.v3.dark .bub::before,[data-postcard=dusk] .bub::before{background:rgba(255,255,255,.55)}
.v3.dark .count,[data-postcard=dusk] .count{color:#ffe9b0}
.v3.dark .ring-bg,[data-postcard=dusk] .ring-bg{stroke:rgba(255,255,255,.16)}.v3.dark .ring-fg,[data-postcard=dusk] .ring-fg{stroke:#ffd777}
.v3.dark .cue,.v3.dark .said,[data-postcard=dusk] .cue,[data-postcard=dusk] .said{color:#f1ead8}
.v3.dark .said,[data-postcard=dusk] .said{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.18)}
.v3.dark .ph-idle .orb,[data-postcard=dusk] .ph-idle .orb{box-shadow:0 0 40px rgba(159,196,179,.35)}
</style>
