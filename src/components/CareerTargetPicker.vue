<script setup>
import {computed,ref,watch} from 'vue'
import roles from '../career-role-catalog.json'
import companies from '../career-company-catalog.json'

const props=defineProps({industry:String})
const target=defineModel({type:String,required:true})
const mode=ref('岗位'),category=ref(''),query=ref('')
const jobMode=computed(()=>mode.value==='岗位')
const categories=computed(()=>Object.keys(jobMode.value?roles:companies))
watch([mode,()=>props.industry],()=>{
 query.value=''
 category.value=jobMode.value
  ?Object.keys(roles).find(key=>Object.hasOwn(roles[key],props.industry))||categories.value[0]
  :categories.value[0]
},{immediate:true})
const results=computed(()=>{
 const term=query.value.trim().toLowerCase()
 const sections=[]
 for(const key of term?categories.value:[category.value]){
  const groups=jobMode.value?roles[key]:{[key]:companies[key]}
  for(const [label,options] of Object.entries(groups)){
   const matches=options.filter(name=>[key,label,name].some(value=>value.toLowerCase().includes(term)))
   if(matches.length)sections.push({key:key+'/'+label,label,options:matches})
  }
 }
 return sections
})
const selected=computed(()=>target.value.split('、').map(s=>s.trim()).filter(Boolean))
function nextValue(name){
 if(selected.value.includes(name))return selected.value.filter(s=>s!==name).join('、')
 return [target.value.trim(),name].filter(Boolean).join('、')
}
function browse(key){category.value=key;query.value=''}
</script>

<template>
 <div class="picker">
  <div class="tools">
   <div class="modes" role="group" aria-label="意向类型">
    <button v-for="name in ['岗位','企业']" :key="name" type="button" :aria-pressed="mode===name" @click="mode=name">选{{name}}</button>
   </div>
   <input v-model="query" type="search" :aria-label="'搜索'+mode" :placeholder="jobMode?'搜索岗位，如 Python、商业分析':'搜索企业名称或行业'">
  </div>
  <div class="catalog">
   <label class="mobile-category">{{mode}}分类
    <select :value="query.trim()?'':category" @change="browse($event.target.value)">
     <option v-if="query.trim()" value="" disabled>全部分类搜索中</option>
     <option v-for="key in categories" :key="key">{{key}}</option>
    </select>
   </label>
   <div class="categories" role="group" :aria-label="mode+'分类'">
    <button v-for="key in categories" :key="key" type="button" :aria-pressed="!query.trim()&&key===category" @click="browse(key)">{{key}}</button>
   </div>
   <div class="results" :key="mode+'|'+category+'|'+query" :aria-label="mode+'选项'">
    <div v-for="section in results" :key="section.key" class="section">
     <strong>{{section.label}}</strong>
     <div :class="jobMode?'jobs':'companies'">
      <button v-for="name in section.options" :key="name" type="button" :aria-pressed="selected.includes(name)" :disabled="nextValue(name).length>50" @click="target=nextValue(name)">
       <span>{{name}}</span><small v-if="!jobMode">{{section.label}}</small>
      </button>
     </div>
    </div>
    <p v-if="!results.length" role="status">未找到匹配项，可在「关注岗位 / 企业」中手动填写。</p>
   </div>
  </div>
  <small v-if="target.length>=45" role="status">已填 {{target.length}} / 50 字</small>
 </div>
</template>

<style scoped>
.picker{grid-column:1/-1;min-width:0;border:1px solid var(--line);border-radius:12px;background:var(--surface);overflow:hidden}
.tools{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px;border-bottom:1px solid var(--line)}
.tools input{min-width:0;flex:1 1 180px;max-width:420px}
.modes,.jobs{display:flex;gap:6px;flex-wrap:wrap}
.picker button{background:transparent;color:var(--ink);border:1px solid transparent;text-align:start;border-radius:7px;padding:7px 10px;cursor:pointer;font:inherit}
.picker button:hover,.picker button:focus-visible{border-color:var(--pc-accent)}
.picker button[aria-pressed=true]{background:var(--pc-accent);color:var(--pc-on);font-weight:700}
.picker button:disabled{opacity:.5;cursor:default}
.catalog{display:grid;grid-template-columns:minmax(140px,22%) minmax(0,1fr)}
.categories,.results{max-height:320px;overflow:auto;padding:10px}
.mobile-category{display:none}
.categories{display:flex;flex-direction:column;gap:3px;border-inline-end:1px solid var(--line);background:var(--paper)}
.results{padding:4px 16px}
.section{padding:12px 0}.section+.section{border-top:1px solid var(--line)}
.section strong{display:block;margin-bottom:7px;color:var(--muted);font-size:.9em}
.companies{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.companies button{display:grid;gap:4px;border-color:var(--line);padding:12px}
.companies small{font-size:.78em}.picker>small{display:block;padding:4px 12px}
@media(max-width:640px){
 .catalog{grid-template-columns:minmax(0,1fr)}
 .categories{display:none}
 .mobile-category{display:grid;gap:4px;padding:10px 12px;border-bottom:1px solid var(--line)}
 .results{max-height:260px}
}
</style>
