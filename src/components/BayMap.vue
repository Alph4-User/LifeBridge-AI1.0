<script setup>
import {ref,onMounted,onBeforeUnmount,watch} from 'vue'
import {drawBayMap,CITIES,px,MAP_W,MAP_H} from '../lib/bay-map.js'

// Pixel map of the 11 Greater Bay Area cities; highlights the chosen work and home cities.
const props=defineProps({work:String,home:String,night:Boolean})
const canvas=ref(null)
let frame=0,raf=0,last=0
const reduced=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function paint(){const g=canvas.value?.getContext('2d');if(g)drawBayMap(g,{night:props.night,work:props.work,home:props.home,frame})}
function tick(now){raf=requestAnimationFrame(tick);if(document.hidden||now-last<160)return;last=now;frame++;paint()}
const labels=CITIES.map(c=>{const [x,y]=px(c.lon,c.lat);return {...c,left:(x+.5)/MAP_W*100,top:(y+.5)/MAP_H*100}})
watch(()=>[props.work,props.home,props.night],paint)
onMounted(()=>{paint();if(!reduced)raf=requestAnimationFrame(tick)})
onBeforeUnmount(()=>cancelAnimationFrame(raf))
</script>

<template>
<figure class="bay-map" :class="{night}">
  <div class="bay-map-frame">
    <canvas ref="canvas" :width="MAP_W" :height="MAP_H" role="img"
      :aria-label="'粤港澳大湾区地图'+(work?'，工作地：'+work:'')+(home?'，居住地：'+home:'')"></canvas>
    <span v-for="c in labels" :key="c.name" class="bay-map-label" :class="['at-'+c.label,{on:c.name===work||c.name===home}]"
      :style="{left:c.left+'%',top:c.top+'%'}" aria-hidden="true">{{c.name}}</span>
    <span class="bay-map-sea" aria-hidden="true">南 海</span>
    <span class="bay-map-compass" aria-hidden="true">N<br>↑</span>
  </div>
  <figcaption>
    <span><i class="flag"></i>工作地{{work&&CITIES.some(c=>c.name===work)?'：'+work:''}}</span>
    <span><i class="house"></i>居住地{{home&&CITIES.some(c=>c.name===home)?'：'+home:''}}</span>
  </figcaption>
</figure>
</template>

<style scoped>
.bay-map{margin:0;--ink:var(--pc-ink,#25483a);--sub:var(--pc-sub,#5d7a6c);--paper:var(--pc-paper,#fffaf0);--line:var(--pc-line,#25483a)}
.bay-map-frame{position:relative;border:3px solid var(--line);border-radius:6px;overflow:hidden;aspect-ratio:160/112;background:#7fc3dc}
.bay-map.night .bay-map-frame{background:#0a1322}
.bay-map canvas{display:block;width:100%;height:100%;image-rendering:pixelated}
.bay-map-label{position:absolute;font-size:clamp(10px,1vw,12px);line-height:1;color:var(--ink);white-space:nowrap;pointer-events:none;
  text-shadow:1px 0 var(--paper),-1px 0 var(--paper),0 1px var(--paper),0 -1px var(--paper)}
.bay-map-label.on{font-weight:800;font-size:clamp(11px,1.15vw,14px)}
.at-r{transform:translate(7px,-50%)}.at-l{transform:translate(calc(-100% - 7px),-50%)}
.at-t{transform:translate(-50%,calc(-100% - 6px))}.at-b{transform:translate(-50%,7px)}
.bay-map-sea{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);font-size:13px;letter-spacing:.4em;color:#ffffffb0}
.bay-map-compass{position:absolute;right:8px;top:8px;font-size:12px;line-height:1.1;text-align:center;color:var(--ink);background:var(--paper);border:2px solid var(--line);border-radius:4px;padding:3px 5px}
.bay-map figcaption{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:14px;color:var(--sub)}
.bay-map figcaption span{display:inline-flex;align-items:center;gap:6px}
.bay-map i{display:inline-block;width:10px;height:10px}
.bay-map .flag{background:linear-gradient(90deg,var(--ink) 0 2px,#d9453f 2px)}
.bay-map.night .flag{background:linear-gradient(90deg,var(--ink) 0 2px,#ff8a7a 2px)}
.bay-map .house{background:#2f6b52;clip-path:polygon(50% 0,100% 45%,85% 45%,85% 100%,15% 100%,15% 45%,0 45%)}
.bay-map.night .house{background:#c9d4e6}
</style>
