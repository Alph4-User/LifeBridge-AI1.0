<script setup>
import {themeMode,setThemeMode} from '../lib/bay-theme.js'
const options=[['auto','◐','自动'],['day','☀','白天'],['night','☾','夜晚']]
</script>

<template>
<div class="theme-switch" role="radiogroup" aria-label="白天或夜晚模式" title="自动：按香港时间，08:00–18:00 为白天">
  <button v-for="[value,icon,label] in options" :key="value" type="button" role="radio"
    :aria-checked="themeMode===value" @click="setThemeMode(value)">
    <span aria-hidden="true">{{icon}}</span><span class="ts-label">{{label}}</span>
  </button>
</div>
</template>

<style scoped>
.theme-switch{display:inline-flex;gap:2px;padding:3px;border:2px solid currentColor;border-radius:999px;font-size:14.5px;line-height:1}
.theme-switch button{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:inherit;font:inherit;padding:6px 10px;border-radius:999px;cursor:pointer;opacity:.75}
.theme-switch button[aria-checked=true]{background:var(--pc-accent,#2f6b52);color:var(--pc-on,#fffaf0);opacity:1}
.theme-switch button:focus-visible{outline:3px solid #2f6b52;outline-offset:2px}
.lb-theme-switch{font-size:14px}
@media(max-width:1120px){.lb-theme-switch .ts-label{display:none}}
@media(max-width:560px){.theme-switch button{padding:6px 8px}}
</style>
