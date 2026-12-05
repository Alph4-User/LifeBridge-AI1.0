<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {drawPetFace,FACE_W,FACE_H} from '../lib/pixel-face.js'
// 桥桥's pixel face as a decorative icon; blinks now and then.
const props=defineProps({happy:Boolean})
const canvas=ref(null)
let timer
function paint(blink=false){const g=canvas.value?.getContext('2d');if(g)drawPetFace(g,{blink,happy:props.happy})}
onMounted(()=>{
  paint()
  if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    timer=setInterval(()=>{paint(true);setTimeout(()=>paint(false),160)},3600)
})
onBeforeUnmount(()=>clearInterval(timer))
</script>
<template><canvas ref="canvas" class="pet-face" :width="FACE_W" :height="FACE_H" aria-hidden="true"></canvas></template>
<style scoped>.pet-face{display:block;width:100%;height:auto;aspect-ratio:18/17;image-rendering:pixelated}</style>
