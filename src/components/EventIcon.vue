<script setup>
import {computed} from 'vue'
const props=defineProps({name:{type:String,default:'spark'},size:{type:Number,default:34},bare:Boolean})
// Hand-drawn line icons (24px grid) in one style, so every event reads the same way on every device
// instead of depending on the platform's emoji font.
const PATHS={
 tax:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
 home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
 bonus:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 9c4 3 10 3 14 0"/><circle cx="12" cy="12.5" r="2.2"/>',
 raise:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
 moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
 plane:'<path d="M21 3L3 11l7 3 3 7z"/><path d="M10 14L21 3"/>',
 study:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>',
 med:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/>',
 car:'<path d="M4 16v-4l2-5h12l2 5v4z"/><path d="M4 12h16"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>',
 phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
 gift:'<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M12 9v11M3 13.5h18"/><path d="M12 9C9 8 8 4 10.5 4S12 7 12 9zM12 9c3-1 4-5 1.5-5S12 7 12 9z"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 paw:'<circle cx="7" cy="10" r="1.8"/><circle cx="12" cy="7" r="1.8"/><circle cx="17" cy="10" r="1.8"/><path d="M8 17c0-3 2-4.5 4-4.5s4 1.5 4 4.5c0 2-2 2-4 1.5-2 .5-4 .5-4-1.5z"/>',
 coin:'<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.8h4a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4h4"/>',
 bag:'<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
 game:'<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="16" cy="11.5" r=".9"/><circle cx="18.5" cy="13.5" r=".9"/>',
 sub:'<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
 invest:'<path d="M4 20V4M4 20h16"/><path d="M8 15l3-4 3 2 5-6"/>',
 ring:'<circle cx="12" cy="15" r="6"/><path d="M9.5 6.5L12 3l2.5 3.5-2.5 2z"/>',
 write:'<path d="M4 20l1-4L17 4l3 3L8 19z"/><path d="M14 7l3 3"/>',
 heart:'<path d="M12 20s-8-5-8-10a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 5-8 10-8 10z"/>',
 spark:'<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>'
}
// colour per icon: warm for money going out, green for money coming in, blue/purple for life events
const TONE={tax:['#b6582e','#fbe9dd'],home:['#b6582e','#fbe9dd'],bonus:['#c43d35','#fde4e1'],raise:['#2f7d55','#dff1e6'],moon:['#6a5aa8','#e8e4f6'],plane:['#2f7aa8','#dcecf6'],study:['#6a5aa8','#e8e4f6'],med:['#c43d35','#fde4e1'],car:['#5b6b78','#e6ebef'],phone:['#5b6b78','#e6ebef'],gift:['#c9583f','#fbe3dc'],shield:['#2f7d55','#dff1e6'],paw:['#a8742f','#f6ead6'],coin:['#2f7d55','#dff1e6'],bag:['#b6582e','#fbe9dd'],game:['#6a5aa8','#e8e4f6'],sub:['#2f7aa8','#dcecf6'],invest:['#2f7d55','#dff1e6'],ring:['#c9583f','#fbe3dc'],write:['#2f7d55','#dff1e6'],heart:['#c43d35','#fde4e1'],spark:['#a8742f','#f6ead6']}
const key=computed(()=>PATHS[props.name]?props.name:'spark')
const tone=computed(()=>TONE[key.value])
</script>
<template>
<span class="ev-icon" :class="{bare}" :style="{width:size+'px',height:size+'px',background:bare?'none':tone[1],color:tone[0]}" aria-hidden="true"><svg viewBox="0 0 24 24" :width="bare?size:size*0.62" :height="bare?size:size*0.62" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" v-html="PATHS[key]"></svg></span>
</template>
<style scoped>
.ev-icon{display:inline-grid;place-items:center;border-radius:30%;border:2px solid currentColor;flex:none;vertical-align:middle}
.ev-icon.bare{border:0;border-radius:0}
</style>
