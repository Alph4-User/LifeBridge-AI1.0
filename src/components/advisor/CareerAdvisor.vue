<script setup>
import {ref,onMounted,onBeforeUnmount,watch} from 'vue'
import React from 'react'
import {createRoot} from 'react-dom/client'
import DecisionStudio from './DecisionStudio.jsx'
const props=defineProps({profile:{type:Object,default:null},initialQuestion:{type:String,default:''}})
const host=ref(null)
let root
function render(){
 if(root)root.render(React.createElement(DecisionStudio,{profile:props.profile?{...props.profile}:null,initialQuestion:props.initialQuestion}))
}
onMounted(()=>{root=createRoot(host.value);render()})
watch(()=>[props.profile,props.initialQuestion],render,{deep:true})
onBeforeUnmount(()=>{root?.unmount();root=null})
</script>
<template><div ref="host" class="lb-mount"></div></template>
