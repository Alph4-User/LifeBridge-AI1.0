<script setup>
import {computed,ref} from 'vue'

import careerList from '../careers.json'
const careers=careerList.map(c=>c.name)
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
