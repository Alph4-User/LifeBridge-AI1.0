<script setup>
import {computed,onBeforeUnmount,ref} from 'vue'
import PetFace from './PetFace.vue'
import {quoteFor,showCheer} from '../lib/companion.js'
// 乔乔解压角: a breathing guide and a "pop your worries" game. Nothing here is stored or sent anywhere.
const open=ref(false),tab=ref('breath')
// ---- breathing: in 4s, hold 2s, out 6s ----
const STEPS=[{key:'in',label:'慢慢吸气',ms:4000,scale:1.28},{key:'hold',label:'停一停',ms:2000,scale:1.28},{key:'out',label:'缓缓呼气',ms:6000,scale:.82}]
const running=ref(false),stepIndex=ref(2),rounds=ref(0)
let timer
const step=computed(()=>STEPS[stepIndex.value])
function next(){
  stepIndex.value=(stepIndex.value+1)%STEPS.length
  if(stepIndex.value===0&&rounds.value<999)rounds.value++
  timer=setTimeout(next,STEPS[stepIndex.value].ms)
}
function startBreath(){if(running.value)return;running.value=true;rounds.value=0;stepIndex.value=0;timer=setTimeout(next,STEPS[0].ms)}
function stopBreath(){running.value=false;clearTimeout(timer);const done=rounds.value;stepIndex.value=2;if(done>=2)showCheer({type:'relax',kind:'breath',rounds:done},{delay:200})}
onBeforeUnmount(()=>clearTimeout(timer))
// ---- worry bubbles ----
const PRESET=['简历没回音','面试好紧张','不知道选哪个','别人都比我强','怕被拒绝','时间不够用']
const bubbles=ref(PRESET.map((t,i)=>({id:i,text:t,popped:false,left:6+(i%3)*32+(i>2?6:0),top:i>2?54:8,delay:i*.35})))
const popped=ref(0),said=ref(''),worry=ref(''),seq=ref(PRESET.length)
function pop(b){
  if(b.popped)return
  b.popped=true;popped.value++;said.value=quoteFor(popped.value*3+b.id)
  if(bubbles.value.every(x=>x.popped))showCheer({type:'relax',kind:'bubbles'},{delay:600})
}
function addWorry(){
  const t=worry.value.trim().slice(0,14);if(!t)return
  const n=bubbles.value.length
  bubbles.value.push({id:seq.value++,text:t,popped:false,left:4+(n*29)%64,top:(n%2)*46+6,delay:0});worry.value=''
}
function reset(){popped.value=0;said.value='';bubbles.value=PRESET.map((t,i)=>({id:i,text:t,popped:false,left:6+(i%3)*32+(i>2?6:0),top:i>2?54:8,delay:i*.35}));seq.value=PRESET.length}
</script>
<template>
<section class="relax panel" aria-label="乔乔解压角">
  <button type="button" class="relax-head" :aria-expanded="open" @click="open=!open">
    <span class="relax-face" aria-hidden="true"><PetFace happy/></span>
    <span class="relax-copy"><strong>乔乔解压角</strong><small>焦虑的时候，来这里待一会儿。呼吸、戳破烦恼，都不会记录任何内容。</small></span>
    <span class="relax-go">{{open?'收起':'进来坐坐'}}</span>
  </button>
  <div v-if="open" class="relax-body">
    <div class="relax-tabs" role="tablist"><button type="button" role="tab" :aria-selected="tab==='breath'" @click="tab='breath'">🌬 跟我呼吸</button><button type="button" role="tab" :aria-selected="tab==='bubble'" @click="tab='bubble'">🫧 戳破烦恼</button></div>
    <div v-if="tab==='breath'" class="breath">
      <div class="orb-wrap"><div class="orb" :class="{on:running}" :style="{transform:'scale('+(running?step.scale:1)+')',transitionDuration:(running?step.ms:600)+'ms'}"><span class="orb-face"><PetFace :happy="running"/></span></div></div>
      <p class="cue" role="status" aria-live="polite">{{running?step.label:'准备好了就开始，跟着圆圈一起慢慢呼吸'}}</p>
      <p v-if="running" class="hint">已经完整呼吸了 {{rounds}} 轮 · 想停就停</p>
      <button type="button" class="primary" @click="running?stopBreath():startBreath()">{{running?'休息一下':'开始呼吸'}}</button>
    </div>
    <div v-else class="bubbles">
      <p class="hint">把让你烦的事戳破它。也可以写一个自己的烦恼，只在这个页面里，不会保存。</p>
      <div class="field"><button v-for="b in bubbles" :key="b.id" type="button" class="bub" :class="{gone:b.popped}" :style="{left:b.left+'%',top:b.top+'%',animationDelay:b.delay+'s'}" :disabled="b.popped" :aria-label="b.popped?'已戳破':'戳破：'+b.text" @click="pop(b)">{{b.popped?'✦':b.text}}</button></div>
      <p v-if="said" class="said" role="status"><span class="said-face"><PetFace happy/></span>{{said}}</p>
      <form class="add" @submit.prevent="addWorry"><input v-model="worry" maxlength="14" placeholder="写下一个烦恼，比如：怕面试冷场"><button class="secondary" :disabled="!worry.trim()">放进泡泡</button><button type="button" class="secondary" @click="reset">重新来</button></form>
      <p class="hint">已戳破 {{popped}} 个烦恼</p>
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
.field{position:relative;height:210px;margin:8px 0;border-radius:16px;background:linear-gradient(180deg,rgba(107,143,184,.08),rgba(107,143,184,.2));overflow:hidden}
.bub{position:absolute;width:112px;height:112px;border-radius:50%;display:grid;place-items:center;padding:12px;font:inherit;font-size:14.5px;line-height:1.3;text-align:center;color:var(--ink,#243630);border:2px solid rgba(107,143,184,.6);background:radial-gradient(circle at 30% 28%,rgba(255,255,255,.95),rgba(190,215,238,.65));cursor:pointer;animation:float 4s ease-in-out infinite;transition:transform .12s}
.bub:hover:enabled{transform:scale(1.07)}.bub.gone{animation:pop .45s ease-out forwards;pointer-events:none}
.said{display:flex;align-items:center;gap:10px;margin:8px 0;padding:10px 14px;border-radius:14px;background:var(--surface,#fff);border:2px solid var(--line,#d8dfd8);line-height:1.6}.said-face{flex:none;width:34px;height:32px;display:grid;place-items:center}
.add{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.add input{flex:1;min-width:180px;padding:8px 11px;border:1px solid var(--line,#d8dfd8);border-radius:10px;font:inherit;background:var(--surface,#fff);color:inherit}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}@keyframes pop{0%{transform:scale(1);opacity:1}40%{transform:scale(1.35);opacity:.9}100%{transform:scale(1.6);opacity:0}}
@media(prefers-reduced-motion:reduce){.bub{animation:none}.orb{transition:none}}
@media(max-width:520px){.relax-go{display:none}.bub{width:92px;height:92px;font-size:14px}}
</style>
