<script setup>
import Buddy from './Buddy.vue'
// Empty / loading / waiting states with 桥桥 instead of a bare line of grey text.
defineProps({mood:{type:String,default:'think'},title:String,text:String,size:{type:Number,default:60},compact:Boolean})
</script>
<template>
<div class="buddy-note" :class="{compact}" role="status"><Buddy :mood="mood" :size="compact?44:size"/><div><strong v-if="title">{{title}}</strong><p v-if="text">{{text}}</p><slot/></div></div>
</template>
<style scoped>
.buddy-note{display:flex;align-items:center;gap:18px;padding:18px 22px;margin:10px 0;border:2px dashed var(--pc-line,#25483a);border-radius:20px;background:linear-gradient(120deg,rgba(255,250,240,.9),rgba(201,159,84,.1))}
.buddy-note strong{display:block;font-size:17px;margin-bottom:4px;color:var(--pc-ink,#25483a)}.buddy-note p{margin:0;font-size:15.5px;line-height:1.6;color:var(--muted,#66766a)}
.buddy-note.compact{padding:10px 16px;gap:12px}.buddy-note.compact strong{font-size:15.5px;margin:0}
@media(max-width:520px){.buddy-note{flex-direction:column;text-align:center}}
</style>
