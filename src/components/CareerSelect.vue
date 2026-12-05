<script setup>
import {computed,ref} from 'vue'

const careers=[
  '学生','教师／教育从业者','医生','护士','会计','审计','金融／银行从业者',
  '行政／文员','软件工程师','数据分析师','AI 工程师','产品经理','设计师',
  '市场营销','销售／商务拓展','电商运营','人力资源','物流／供应链','餐饮／零售服务'
]
const props=defineProps({label:String,modelValue:{type:String,default:''},disabled:Boolean})
const emit=defineEmits(['update:modelValue'])
const manual=ref(false)
const selected=computed(()=>manual.value?'other':careers.includes(props.modelValue)
  ?props.modelValue:props.modelValue?'other':'')

function select(value){
  manual.value=value==='other'
  emit('update:modelValue',manual.value?'':value)
}
</script>

<template>
  <div>
    <label>{{label}}
      <select :value="selected" :disabled="disabled" @change="select($event.target.value)">
        <option value="">请选择</option>
        <option v-for="career in careers" :key="career">{{career}}</option>
        <option value="other">其他（手动填写）</option>
      </select>
    </label>
    <label v-if="selected==='other'">{{label}}（手动填写）
      <input :value="modelValue" :disabled="disabled" required maxlength="60" pattern=".*\S.*"
        @input="emit('update:modelValue',$event.target.value)">
    </label>
  </div>
</template>
