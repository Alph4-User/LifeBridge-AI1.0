<script setup>
import {computed,onMounted,onBeforeUnmount,ref} from 'vue'
import {paint} from '../lib/postcards.mjs'
import {useBayTheme} from '../lib/bay-theme.js'

// Shown right after sign-in (or guest entry): three postcards are dealt onto the table and the
// one that matches the user's current work/home city gets a "你在这里" postmark.
const props=defineProps({profile:{type:Object,default:null}})
const emit=defineEmits(['complete'])
const night=useBayTheme()
const routes=[
 {id:'hk',name:'留港工作生活',sub:'香港工作 · 香港居住',scene:[0]},
 {id:'sz',name:'深圳工作生活',sub:'深圳工作 · 深圳居住',scene:[1]},
 {id:'cross',name:'跨境通勤',sub:'香港工作 · 深圳居住',scene:[0,1]}
]
const matched=computed(()=>({'香港/香港':'hk','深圳/深圳':'sz','香港/深圳':'cross'})[[props.profile?.work,props.profile?.home].join('/')])
const chosen=computed(()=>routes.find(r=>r.id===matched.value))
const stage=ref('enter'),skip=ref(null)
let timers=[],finished=false

// Cross-border card: left half Hong Kong, right half Shenzhen.
function drawRoute(canvas,route){
  if(!canvas)return
  paint(canvas,route.scene[0],night.value)
  if(route.scene.length>1){
    const other=document.createElement('canvas')
    paint(other,route.scene[1],night.value)
    const g=canvas.getContext('2d'),half=canvas.width/2
    g.drawImage(other,half,0,half,canvas.height,half,0,half,canvas.height)
    g.fillStyle=night.value?'#f2c48d':'#25483a'
    for(let y=0;y<canvas.height;y+=4)g.fillRect(half,y,1,2)
  }
}
const vRoute={mounted:(el,b)=>drawRoute(el,b.value),updated:(el,b)=>drawRoute(el,b.value)}

function finish(){if(finished)return;finished=true;timers.forEach(clearTimeout);emit('complete')}
onMounted(()=>{
 skip.value?.focus({preventScroll:true})
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
 timers.push(setTimeout(()=>stage.value='select',1100),setTimeout(()=>stage.value='exit',2700),setTimeout(finish,3200))
})
onBeforeUnmount(()=>timers.forEach(clearTimeout))
</script>

<template>
<Teleport to="body">
 <section class="jr" :class="[stage,{'has-match':chosen,night}]" role="dialog" aria-modal="true" aria-label="找到你现在走的这条路" @keydown.esc.prevent="finish" @keydown.tab.prevent="skip?.focus()">
  <div class="jr-content">
   <p class="jr-label">生活桥邮局 · 三张明信片</p>
   <h1>{{stage==='enter'?'你的三种人生':chosen?'你现在在这条路上':'看看你的三种可能'}}</h1>
   <div class="jr-deck">
    <article v-for="(r,i) in routes" :key="r.id" class="jr-card" :class="{chosen:matched===r.id}" :style="{'--i':i,'--tilt':(i-1)*3+'deg'}">
     <div class="jr-pic"><canvas v-route="r" width="160" height="100" aria-hidden="true"></canvas></div>
     <div class="jr-cap"><div><h2>{{r.name}}</h2><p>{{r.sub}}</p></div><span class="jr-stamp" aria-hidden="true">0{{i+1}}</span></div>
     <span v-if="matched===r.id" class="jr-postmark">你在这里</span>
    </article>
   </div>
   <p class="jr-caption">{{chosen?'这是你现在的生活，另外两条路也帮你算好了':'你现在的情况不在这三条路里，直接看完整比较'}}</p>
  </div>
  <button ref="skip" type="button" class="jr-skip" @click="finish">跳过 →</button>
 </section>
</Teleport>
</template>

<style scoped>
.jr{--bg:var(--pc-bg,#f4efe2);--paper:var(--pc-paper,#fffaf0);--ink:var(--pc-ink,#25483a);--sub:var(--pc-sub,#5d7a6c);--line:var(--pc-line,#25483a);--accent:var(--pc-accent,#2f6b52);--shadow:#25483a26;
  position:fixed;inset:0;z-index:10000;display:grid;place-items:center;overflow:hidden;padding:clamp(16px,4vw,48px);
  background:var(--bg);color:var(--ink);font-family:"ZCOOL KuaiLe","Bay Rounded","YouYuan","PingFang SC",sans-serif}
.jr.night{--shadow:#0008}
/* faint dotted "table" so the cards feel like they're lying on something */
.jr::before{content:"";position:absolute;inset:0;z-index:-1;background-image:radial-gradient(color-mix(in srgb,var(--line) 14%,transparent) 1px,transparent 1px);background-size:22px 22px}
.jr-content{width:min(1000px,100%);text-align:center}
.jr-label{margin:0;font-size:15.5px;letter-spacing:.2em;color:var(--sub)}
.jr h1{margin:10px 0 clamp(20px,4vw,40px);font-size:clamp(28px,4.4vw,52px);letter-spacing:2px;line-height:1.2}
.jr-deck{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(10px,2.4vw,28px)}
.jr-card{position:relative;min-width:0;text-align:left;background:var(--paper);border:3px solid var(--line);border-radius:12px;padding:clamp(8px,1vw,12px);
  box-shadow:6px 6px 0 var(--shadow);transform:rotate(var(--tilt));
  animation:deal .55s cubic-bezier(.2,.9,.25,1.15) backwards;animation-delay:calc(var(--i)*120ms);
  transition:transform .6s cubic-bezier(.2,.85,.2,1),opacity .45s ease,filter .45s ease}
.jr-pic{border:3px solid var(--line);aspect-ratio:8/5;overflow:hidden;background:#000}
.jr-pic canvas{display:block;width:100%;height:100%;image-rendering:pixelated}
.jr-cap{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;margin-top:8px}
.jr-card h2{margin:0;font-size:clamp(14px,1.9vw,22px);line-height:1.25}
.jr-card p{margin:2px 0 0;font-size:clamp(11px,1.2vw,14px);color:var(--sub)}
.jr-stamp{flex:none;display:grid;place-items:center;width:clamp(30px,3.4vw,42px);height:clamp(34px,3.9vw,48px);border:2px dashed var(--line);font-size:clamp(11px,1.2vw,14px);color:var(--sub);transform:rotate(5deg)}
/* round postmark that thumps onto the matched card */
.jr-postmark{position:absolute;top:clamp(18px,3vw,34px);right:clamp(10px,2vw,22px);display:grid;place-items:center;width:clamp(58px,7vw,86px);aspect-ratio:1;border-radius:50%;
  border:3px double var(--accent);color:var(--accent);background:color-mix(in srgb,var(--paper) 70%,transparent);font-size:clamp(12px,1.4vw,16px);letter-spacing:1px;transform:rotate(-14deg) scale(2.2);opacity:0}
.select .jr-postmark,.exit .jr-postmark{animation:stamp .38s .15s cubic-bezier(.3,1.6,.5,1) forwards}
.has-match.select .jr-card:not(.chosen),.has-match.exit .jr-card:not(.chosen){opacity:.35;filter:saturate(.4);transform:rotate(var(--tilt)) translateY(14px) scale(.94)}
.has-match.select .chosen,.has-match.exit .chosen{z-index:2;transform:rotate(0) translateY(-10px) scale(1.08)}
.jr-caption{margin:clamp(20px,4vw,36px) 0 0;color:var(--sub);font-size:clamp(13px,1.4vw,16px)}
.exit{animation:fade-out .5s ease forwards}
.jr-skip{position:absolute;top:16px;right:20px;min-height:44px;padding:8px 16px;border:3px solid var(--line);border-radius:999px;background:var(--paper);color:var(--ink);font:inherit;font-size:16px;cursor:pointer;box-shadow:0 3px 0 var(--shadow)}
.jr-skip:active{transform:translateY(3px);box-shadow:none}
.jr-skip:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
@keyframes deal{from{opacity:0;transform:translateY(60px) rotate(calc(var(--tilt) * -3)) scale(.9)}to{opacity:1;transform:rotate(var(--tilt))}}
@keyframes stamp{to{opacity:1;transform:rotate(-14deg) scale(1)}}
@keyframes fade-out{to{opacity:0}}
@media(max-width:600px){
  .jr-deck{grid-template-columns:1fr;max-width:340px;margin:0 auto;gap:10px}
  .jr-card{display:grid;grid-template-columns:110px minmax(0,1fr);gap:10px;align-items:center;transform:none}
  .jr-cap{margin:0}
  .jr-stamp{display:none}
  .jr-postmark{top:50%;right:10px;transform:translateY(-50%) rotate(-14deg) scale(2.2)}
  @keyframes stamp{to{opacity:1;transform:translateY(-50%) rotate(-14deg) scale(1)}}
  .has-match.select .jr-card:not(.chosen),.has-match.exit .jr-card:not(.chosen){transform:scale(.96)}
  .has-match.select .chosen,.has-match.exit .chosen{transform:scale(1.03)}
}
@media(prefers-reduced-motion:reduce){.jr,.jr *{animation:none!important;transition:none!important}.jr-postmark{opacity:1;transform:rotate(-14deg)}}
</style>
