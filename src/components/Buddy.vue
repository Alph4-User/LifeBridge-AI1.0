<script setup>
import PetFace from './PetFace.vue'
// 桥桥 as a small companion that can sit in any empty corner: waves, thinks, sleeps or cheers.
// Decorative only (aria-hidden) unless `say` is given, which is shown as a speech bubble.
defineProps({mood:{type:String,default:'happy'},size:{type:Number,default:56},say:{type:String,default:''},row:Boolean})
</script>
<template>
<span class="buddy" :class="['m-'+mood,{row}]" :style="{'--s':size+'px'}">
  <span class="buddy-body" aria-hidden="true">
    <span class="buddy-glow"></span>
    <span class="buddy-face"><PetFace :happy="mood!=='think'&&mood!=='sleep'"/></span>
    <span v-if="mood==='think'" class="buddy-dots"><i></i><i></i><i></i></span>
    <span v-if="mood==='sleep'" class="buddy-z">z<small>z</small></span>
    <template v-if="mood==='happy'||mood==='cheer'||mood==='wave'"><span class="buddy-spark s1">✦</span><span class="buddy-spark s2">✧</span></template>
    <span v-if="mood==='wave'" class="buddy-hand"></span>
  </span>
  <span v-if="say" class="buddy-say">{{say}}</span>
</span>
</template>
<style scoped>
.buddy{display:inline-flex;align-items:center;gap:10px;flex-direction:column}.buddy.row{flex-direction:row}
.buddy-body{position:relative;display:grid;place-items:center;width:calc(var(--s)*1.25);height:calc(var(--s)*1.25);flex:none}
.buddy-glow{position:absolute;inset:6%;border-radius:50%;background:radial-gradient(circle,rgba(255,214,120,.6),rgba(255,214,120,0) 70%)}
.buddy-face{position:relative;width:var(--s);padding:calc(var(--s)*.08);border:3px solid var(--pc-line,#25483a);border-radius:calc(var(--s)*.26);background:var(--pc-paper,#fffaf0);box-shadow:3px 3px 0 var(--postal-shadow,rgba(37,72,58,.2));animation:bd-bob 2.8s ease-in-out infinite}
.m-sleep .buddy-face{animation:bd-breathe 4s ease-in-out infinite;filter:saturate(.7)}
.buddy-spark{position:absolute;color:#d1a23a;font-size:calc(var(--s)*.26);animation:bd-twinkle 2.2s ease-in-out infinite}.s1{right:0;top:2%}.s2{left:0;bottom:12%;animation-delay:.9s}
.buddy-dots{position:absolute;right:-4%;top:-6%;display:flex;gap:3px;padding:4px 7px;border-radius:99px;background:var(--pc-paper,#fffaf0);border:2px solid var(--pc-line,#25483a)}.buddy-dots i{width:5px;height:5px;border-radius:50%;background:var(--pc-line,#25483a);animation:bd-dot 1.2s ease-in-out infinite}.buddy-dots i:nth-child(2){animation-delay:.2s}.buddy-dots i:nth-child(3){animation-delay:.4s}
.buddy-z{position:absolute;right:-2%;top:-4%;font-weight:800;color:#6a5aa8;font-size:calc(var(--s)*.3);animation:bd-float 2.6s ease-in-out infinite}.buddy-z small{font-size:.7em}
.buddy-hand{position:absolute;right:-2%;bottom:20%;width:calc(var(--s)*.2);height:calc(var(--s)*.2);border-radius:50%;background:var(--pc-paper,#fffaf0);border:3px solid var(--pc-line,#25483a);transform-origin:20% 100%;animation:bd-wave 1.4s ease-in-out infinite}
.buddy-say{position:relative;max-width:220px;padding:8px 12px;border:2px solid var(--pc-line,#25483a);border-radius:14px;background:var(--pc-paper,#fffaf0);font-size:14.5px;line-height:1.5;color:var(--pc-ink,#25483a)}
.buddy.row .buddy-say::before{content:"";position:absolute;left:-7px;top:50%;width:10px;height:10px;margin-top:-5px;background:inherit;border-left:2px solid var(--pc-line,#25483a);border-bottom:2px solid var(--pc-line,#25483a);transform:rotate(45deg)}
@keyframes bd-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes bd-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
@keyframes bd-twinkle{0%,100%{opacity:.3;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}
@keyframes bd-dot{0%,100%{opacity:.3;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}
@keyframes bd-float{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-6px);opacity:1}}
@keyframes bd-wave{0%,100%{transform:rotate(0)}50%{transform:rotate(24deg) translateY(-3px)}}
@media(prefers-reduced-motion:reduce){.buddy-face,.buddy-spark,.buddy-dots i,.buddy-z,.buddy-hand{animation:none}}
</style>
