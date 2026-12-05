<script setup>
import {ref,reactive,onMounted,onBeforeUnmount} from 'vue'
import {cards,paint,shuffled,SIZE} from '../lib/postcards.mjs'
import {CITIES} from '../lib/pixel-postcards.js'
const all=cards.map((_,i)=>i), bag=reactive(shuffled(all,-1)), current=ref(bag.shift()), history=ref([])
const props=defineProps({night:{type:Boolean,required:true}})
// ~8 frames a second for water shimmer, boats and stars; paused when hidden or reduced motion.
const frame=ref(0)
let raf=0,last=0
function tick(now){raf=requestAnimationFrame(tick);if(reduced.value||document.hidden||now-last<125)return;last=now;frame.value++}
const reduced=ref(false), playing=ref(false)
let media,rotation
function schedule(){
  clearTimeout(rotation)
  if(playing.value && !reduced.value && !document.hidden) rotation=setTimeout(next,4000)
}
function show(i){
  if(i!==current.value){history.value.push(current.value);current.value=i}
  schedule()
}
function next(){if(!bag.length)bag.push(...shuffled(all,current.value));show(bag.shift())}
function choose(i){
  if(i!==current.value){
    bag.splice(0,bag.length,...shuffled(all.filter(n=>n!==i),i))
    show(i)
  }
}
function previous(){
  if(!history.value.length)return
  const last=current.value
  current.value=history.value.pop()
  const rest=all.filter(i=>i!==last && i!==current.value)
  bag.splice(0,bag.length,last,...rest);schedule()
}
function remix(){bag.splice(0,bag.length,...shuffled(all,current.value));next()}
function toggle(){playing.value=!playing.value;schedule()}
function motion(){reduced.value=media.matches;playing.value=!media.matches;schedule()}
onMounted(()=>{media=matchMedia('(prefers-reduced-motion: reduce)');media.addEventListener('change',motion);document.addEventListener('visibilitychange',schedule);motion();raf=requestAnimationFrame(tick)})
onBeforeUnmount(()=>{cancelAnimationFrame(raf);clearTimeout(rotation);media.removeEventListener('change',motion);document.removeEventListener('visibilitychange',schedule)})
const vScene={mounted:(el,b)=>paint(el,...b.value),updated:(el,b)=>paint(el,...b.value)}
</script>
<template>
  <section aria-label="城市明信片" class="pc-deck">
    <figure>
      <div class="pc-art"><Transition name="pc-dissolve"><canvas :key="current" v-scene="[current,night,frame]" :width="SIZE.width" :height="SIZE.height" role="img" :aria-label="cards[current].city+'，'+cards[current].landmark+'，'+cards[current].food"/></Transition></div>
      <figcaption><div><h2>{{cards[current].city}}</h2><small>{{cards[current].landmark}}（配{{cards[current].food}}）</small></div><span class="pc-stamp">大湾区<br>邮资已付</span></figcaption>
      <p class="pc-sign">—— {{night?CITIES[current].night:cards[current].note}} · 生活桥邮局</p>
    </figure>
    <div class="pc-controls">
      <button aria-label="上一张" :disabled="!history.length" @click="previous">‹ 上一张</button>
      <button class="pc-dot" v-for="(card,i) in cards" :key="card.city" :aria-label="'查看'+card.city" :aria-pressed="current===i" @click="choose(i)"></button>
      <button aria-label="下一张" @click="next">下一张 ›</button>
      <button @click="remix">⤨ 洗牌</button><button :disabled="reduced" @click="toggle">{{reduced?'手动轮换':playing?'暂停':'自动播放'}}</button>
    </div>
    <p class="pc-remaining">本轮剩余：{{bag.length?bag.map(i=>cards[i].city).join(' → '):'本轮已寄完'}}</p>
    <small class="pc-credit">参考图署名：imma bunni　像素风景：LifeBridge</small>
  </section>
</template>
