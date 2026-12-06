<script setup>
import {accountFetch} from '../lib/account-fetch.js';

import BudgetServiceRecords from './BudgetServiceRecords.vue'
import {useBayTheme} from '../lib/bay-theme.js'
useBayTheme()
import {computed,ref,onMounted} from 'vue'
import {diagnosticLabels,diagnosticResult} from '../lib/zhihu-diagnostics.js'
const session=ref(null),summary=ref(null),diagnostics=ref(null),busy=ref(false),loading=ref(true),error=ref(''),email=ref(''),password=ref('')
async function request(path,body){
 const res=await accountFetch(path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
 const data=await res.json();if(!res.ok)throw Error(data.error||'请求失败');return data
}
const summaryLoading=ref(false)
const keyStatus=computed(()=>{
 if(summaryLoading.value)return '读取中'
 if(summary.value?.zhihuConfigured===true)return '已配置'
 if(summary.value?.zhihuConfigured===false)return '未配置'
 return '暂时无法读取'
})
async function loadSummary(){
 const currentSession=session.value
 summaryLoading.value=true
 summary.value=null
 try{
  const data=await request('/api/admin/summary')
  if(session.value===currentSession)summary.value=data
 }catch{
  // An unavailable overview leaves the configuration state unknown.
 }finally{
  if(session.value===currentSession)summaryLoading.value=false
 }
}
async function refresh(){
 session.value=await request('/api/account/session')
 summary.value=null
 diagnostics.value=null
 if(session.value.role==='admin')void loadSummary()
}
onMounted(async()=>{try{await refresh()}catch(e){error.value=e.message}finally{loading.value=false}})
async function login(){busy.value=true;error.value='';try{await request('/api/account/login',{email:email.value,password:password.value});password.value='';await refresh()}catch(e){error.value=e.message}finally{busy.value=false}}
async function logout(){busy.value=true;error.value='';try{await request('/api/account/logout',{});await refresh()}catch(e){error.value=e.message}finally{busy.value=false}}
async function check(){busy.value=true;error.value='';diagnostics.value=null;try{diagnostics.value=await request('/api/health/zhihu',{})}catch(e){error.value=e.message}finally{busy.value=false}}
</script>
<template>
<div class="console">
<header class="console-top"><a href="/">← 返回 LifeBridge</a><span>管理控制台</span></header>
<main>
<h1>LifeBridge Console</h1><p class="sub">系统状态、服务检测和使用概况</p>
<p v-if="error" role="alert" class="alert">{{error}}</p>
<p v-if="loading">正在检查登录状态…</p>
<template v-else-if="session?.role==='admin'">
<div class="identity"><span>管理员 · {{session.email}}</span><button :disabled="busy" @click="logout">退出登录</button></div>
<div v-if="summary" class="metrics"><article><small>注册账号</small><strong>{{summary.counts.users}}</strong></article><article><small>已保存档案</small><strong>{{summary.counts.profiles}}</strong></article><article><small>管理员账号</small><strong>{{summary.counts.admins}}</strong></article></div>
<section><h2>知乎服务诊断</h2><p class="sub">密钥配置状态：{{keyStatus}}。点检测会用掉真实额度。</p><button v-if="keyStatus==='暂时无法读取'" :disabled="busy" @click="loadSummary">重试</button><button class="primary" :disabled="busy" @click="check">{{busy?'正在检测…':'检测三项知乎 API'}}</button><p v-if="diagnostics" class="sub">检测时间：{{diagnostics.checkedAt}}</p><div v-for="(p,k) in diagnostics?.providers||{}" :key="k" class="service"><strong>{{diagnosticLabels[k]||k}}</strong><span :class="p.status==='ok'?'ok':'alert'">{{diagnosticResult(k,p)}} · {{p.ms}} ms</span></div></section>
<BudgetServiceRecords :key="session.email"/>
<section v-if="summary"><h2>系统配置（只读）</h2><p>单账号请求上限：{{summary.limits.userRpm}} 次/分钟</p><p>团队请求上限：{{summary.limits.globalRpm}} 次/分钟</p><p>静态资料日期：{{summary.snapshotDate}}</p></section>
<section><h2>证据检查</h2><p class="sub">用管理员身份回到决策页，可以看这次搜索的完整资料和导入的来源。看不到别人的私人资料。</p><a class="primary link" href="/?debug=1">进入证据调试视图 ↗</a></section>
</template>
<template v-else>
<section v-if="session?.email"><h2>当前账号没有管理员权限</h2><p>请使用已授权的管理员账号登录。</p><button :disabled="busy" @click="logout">退出当前账号</button></section>
<section v-else><h2>管理员登录</h2><form @submit.prevent="login"><label>邮箱<input v-model="email" type="email" autocomplete="username" required></label><label>密码<input v-model="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128"></label><button class="primary" :disabled="busy">{{busy?'登录中…':'登录管理控制台'}}</button></form></section>
</template>
</main></div>
</template>
<style scoped>
.console{min-height:100vh;background:#f6f5ef;color:#243630;font:15px/1.65 system-ui,sans-serif}.console-top{display:flex;justify-content:space-between;gap:12px;padding:18px clamp(16px,5vw,64px);border-bottom:1px solid #d5ddd4}.console main{max-width:960px;margin:auto;padding:28px 18px 64px}.console h1{font-size:clamp(30px,5vw,44px);margin:8px 0}.console h2{font-size:19px;margin:0 0 12px}.sub{color:#56685c}.console section,.metrics article{background:#fff;border:1px solid #d5ddd4;border-radius:16px;padding:20px;margin:16px 0}.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.metrics strong{display:block;font-size:30px}.identity,.service{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.service{padding:12px 0;border-bottom:1px solid #e0e5dc}.console button,.console :deep(.records button),.link{border:1px solid #c9d5ca;background:white;border-radius:10px;padding:10px 16px;color:#245c4d;cursor:pointer;font:inherit}.console .primary{background:#245c4d;color:#fff;border-color:#245c4d}.console button:disabled,.console :deep(.records button:disabled){opacity:.5;cursor:wait}.console label{display:grid;gap:6px;margin:14px 0}.console input{font:inherit;padding:12px;border:1px solid #c9d5ca;border-radius:10px;width:100%;box-sizing:border-box}.console form{max-width:420px}.console a{color:#245c4d}.console .link{display:inline-block;text-decoration:none}.ok{color:#24744d}.alert{color:#a33d31}@media(max-width:500px){.metrics{grid-template-columns:1fr}.metrics article{margin:0}}
</style>
