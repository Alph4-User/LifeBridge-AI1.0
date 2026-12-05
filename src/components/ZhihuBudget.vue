<script setup>
import {computed,ref,watch} from 'vue'
import {api} from '../api.js'
import {describeBudgetSearch} from '../lib/budget-search-summary.js'

const props=defineProps({paths:Array,career:String,targetCareer:String,stage:String})
const emit=defineEmits(['apply'])
const selected=ref('')
const path=computed(()=>props.paths.find(p=>p.id===selected.value))
const searchCareer=computed(()=>!path.value?'':path.value.isCurrent?props.career:props.targetCareer||props.career)
const response=ref(null),index=ref(0),basis=ref(''),busy=ref(false),message=ref('')
let requestId=0
const item=computed(()=>response.value?.cases[index.value])
const salaryBasis=computed(()=>item.value?.fields.salary?.basis)
const needsBasis=computed(()=>!path.value?.isCurrent&&salaryBasis.value==='unknown')
const usedBasis=computed(()=>salaryBasis.value==='unknown'?basis.value:salaryBasis.value)
const labels={salary:'月薪',rent:'月租',other:'其他月支出',deductions:'税费及扣款'}
const basisLabels={gross:'税前',net:'到手',unknown:'原帖未说明'}
const currency=(key)=>key==='rent'&&path.value.id!=='hk'?'RMB':path.value.currency
const money=(amount,unit)=>unit+' '+amount.toLocaleString('zh-CN',{maximumFractionDigits:2})

watch([selected,searchCareer,()=>props.stage],()=>{
  requestId++
  response.value=null
  busy.value=false
  message.value=''
})
watch(item,()=>{basis.value='';message.value=''})

async function search(){
  if(!path.value||!searchCareer.value||busy.value)return
  const id=++requestId
  busy.value=true
  response.value=null
  message.value=''
  try{
    const result=await api('/api/zhihu/budget',{path:selected.value,career:searchCareer.value,stage:props.stage})
    if(id===requestId){index.value=0;response.value=result}
  }catch(error){
    if(id===requestId)message.value=error.message
  }finally{
    if(id===requestId)busy.value=false
  }
}

const preview=computed(()=>{
  if(!item.value||!path.value)return []
  const rows=Object.entries(labels).map(([key,label])=>{
    const source=item.value.fields[key]
    const unit=currency(key)
    let value=path.value[key]
    let change=false
    let note='沿用当前预算'
    if(key==='salary'&&path.value.isCurrent){
      note=source
        ?'仅供对照：原帖 '+money(source.amount,source.currency)+'（'+basisLabels[source.basis]+'） · '+source.evidence
        :'沿用个人资料工资'
      return {key,label:'月薪（个人资料）',value,unit,change,note}
    }
    if(source){
      const converted=source.currency===unit?source.amount:unit==='RMB'
        ?source.amount*path.value.conversionRate:source.amount/path.value.conversionRate
      if(Number.isFinite(converted)&&converted>=0&&converted<=1e8){
        value=Math.round(converted*100)/100
        change=true
        note='原帖：'+money(source.amount,source.currency)+' · '+source.evidence
      }else{
        note='当前汇率下无法带入，沿用当前预算'
      }
    }
    return {key,label,value,unit,change,note}
  })
  if(usedBasis.value==='net'&&rows.find(row=>row.key==='salary').change){
    Object.assign(rows.find(row=>row.key==='deductions'),{value:0,change:true,note:'用的是到手工资，这里就不再扣税了'})
  }
  return rows
})
const sharesRent=computed(()=>path.value?.id!=='hk'&&preview.value.some(row=>row.key==='rent'&&row.change))

function apply(){
  if(!path.value||(needsBasis.value&&!basis.value))return
  const values=Object.fromEntries(preview.value.filter(row=>row.change).map(row=>[row.key,row.value]))
  if(!Object.keys(values).length)return
  emit('apply',path.value.id,values)
  message.value='已应用到'+path.value.name+'，正在更新预算结果。'
}
</script>

<template>
  <div class="zhihu-budget">
    <h3>用知乎案例填预算</h3>
    <form class="toolbar" @submit.prevent="search">
      <label>检索路径<select v-model="selected" required>
        <option value="">请选择</option>
        <option v-for="p in paths" :key="p.id" :value="p.id">{{p.name}}{{p.isCurrent?' · 我的现状':''}}</option>
      </select></label>
      <button class="secondary" :disabled="busy||!selected||!searchCareer">{{busy?'检索中…':'检索知乎案例'}}</button>
    </form>
    <p class="hint">检索职业：{{searchCareer||(selected?'先在「关于你」里存好你的职业':'请先选择检索路径')}}。搜索只用你的职业、人生阶段和城市。</p>
    <p v-if="message" role="status">{{message}}</p>
    <template v-if="response">
      <p class="hint">实际关键词：{{response.query}}</p>
      <p role="status"><strong>{{describeBudgetSearch(response)}}</strong></p>
      <template v-if="response.cases.length">
        <label>参考案例<select v-model.number="index">
          <option v-for="(candidate,i) in response.cases" :key="candidate.url" :value="i">{{candidate.title}}</option>
        </select></label>
        <p><a :href="item.url" target="_blank" rel="noopener noreferrer">查看知乎原帖 ↗</a>
          · {{item.date?item.dateType+'日期 '+item.date:'原帖日期未提供'}}</p>
        <p v-if="salaryBasis&&!path.isCurrent">工资口径：{{basisLabels[salaryBasis]}}</p>
        <label v-if="needsBasis">原帖没说是税前还是到手，确认后再用
          <select v-model="basis">
            <option value="">请选择工资口径</option><option value="gross">按税前工资试算</option><option value="net">按到手工资试算</option>
          </select>
        </label>
        <ul class="budget-source-list">
          <li v-for="row in preview" :key="row.key">
            <strong>{{row.label}}：{{typeof row.value==='number'?money(row.value,row.unit):'沿用输入'}}</strong>
            <small>{{row.note}}</small>
          </li>
        </ul>
        <p v-if="path.isCurrent" class="hint">别人的工资只是拿来比一比。用到你现在这条路上时，只会带入房租或其他开销，工资和税费还是用你自己的。</p>
        <p v-else class="hint">其余预算输入沿用当前值。</p>
        <p v-if="sharesRent" class="note">“深圳工作生活”和“跨境通勤”用的是同一个深圳房租，改了两张卡都会变。</p>
        <button class="primary" type="button" :disabled="needsBasis&&!basis||!preview.some(row=>row.change)"
          @click="apply">应用到此路径</button>
      </template>
      <details v-if="response.references.length" class="budget-references">
        <summary>查看仅供参考的原帖（{{response.references.length}}）</summary>
        <article v-for="source in response.references" :key="source.url" class="evidence-row">
          <h4><a :href="source.url" target="_blank" rel="noopener noreferrer">{{source.title}} ↗</a></h4>
          <p>{{source.excerpt || '没有摘要，点标题看原文。'}}</p>
        </article>
      </details>
    </template>
  </div>
</template>
