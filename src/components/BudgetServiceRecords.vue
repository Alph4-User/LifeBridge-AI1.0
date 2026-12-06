<script setup>
import {accountFetch} from '../lib/account-fetch.js';

import {onMounted,ref} from 'vue'
import {describeBudgetSearch} from '../lib/budget-search-summary.js'

const records=ref([])
const loading=ref(true)
const error=ref(false)
const paths={hk:'留港工作生活',sz:'深圳工作生活',cross:'跨境通勤'}
const dateTime=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'medium',hour12:false})

async function load(){
  loading.value=true
  error.value=false
  try{
    const response=await accountFetch('/api/admin/budget-search-logs',{cache:'no-store'})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!Array.isArray(data.records))throw Error()
    records.value=data.records.sort((a,b)=>b.time.localeCompare(a.time))
  }catch{
    error.value=true
  }finally{
    loading.value=false
  }
}
onMounted(load)
</script>

<template>
  <section class="records" aria-labelledby="records-title">
    <div class="records-header">
      <h2 id="records-title">最近服务记录</h2>
      <button type="button" :disabled="loading" @click="load">{{error?'重试读取记录':'刷新记录'}}</button>
    </div>
    <p v-if="loading" class="records-meta" role="status">正在读取记录…</p>
    <p v-else-if="error" class="records-error" role="alert">暂时无法读取服务记录，请重试。</p>
    <p v-else-if="!records.length" class="records-meta">还没有预算检索记录</p>
    <ol v-if="records.length" class="records-list">
      <li v-for="(record,index) in records" :key="index">
        <div class="records-meta record-details">
          <time :datetime="record.time">{{dateTime.format(new Date(record.time))}}</time>
          <span>知乎预算检索</span>
          <span>{{paths[record.path]||'路径未知'}}</span>
          <span>{{record.ms}} ms</span>
        </div>
        <p>{{describeBudgetSearch(record)}}</p>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.records-header,.record-details{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 16px}
.records-header{justify-content:space-between}
.records-header h2{margin:0}
.records-meta{color:var(--pc-ink,#56685c);font-size:15.5px}
.records-error{color:var(--pc-ink,#a33d31);font-weight:600}
.records-list{list-style:none;padding:0;margin:12px 0 0}
.records-list li{border-top:1px solid var(--pc-line,#e0e5dc);padding:12px 0;overflow-wrap:anywhere}
.records-list li:last-child{padding-bottom:0}
.records-list p{margin:4px 0 0}
.record-details{font-variant-numeric:tabular-nums}
</style>
