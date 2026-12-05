import {ref,onMounted,onBeforeUnmount} from 'vue'
import {nightAt} from './postcards.mjs'

// Theme mode is shared by every page: 'auto' follows Hong Kong time (08:00–18:00 is day),
// 'day' and 'night' are the user's manual choice and are remembered in this browser.
const KEY='lb-theme'
function readMode(){try{const v=localStorage.getItem(KEY);return v==='day'||v==='night'?v:'auto'}catch{return 'auto'}}
export const themeMode=ref(readMode())
const night=ref(false)
let timer,users=0

function sync(){
  clearTimeout(timer)
  const now=new Date()
  night.value=themeMode.value==='auto'?nightAt(now):themeMode.value==='night'
  document.documentElement.dataset.bayTheme=night.value?'dusk':'post'
  if(themeMode.value!=='auto')return
  // The next 08:00 or 18:00 in Hong Kong is 00:00 or 10:00 UTC.
  const next=new Date(now)
  if(now.getUTCHours()<10) next.setUTCHours(10,0,0,0)
  else next.setUTCHours(24,0,0,0)
  timer=setTimeout(sync,next-now)
}

export function setThemeMode(mode){
  themeMode.value=mode==='day'||mode==='night'?mode:'auto'
  try{themeMode.value==='auto'?localStorage.removeItem(KEY):localStorage.setItem(KEY,themeMode.value)}catch{}
  sync()
}

function fromOtherTab(e){if(e.key===KEY){themeMode.value=readMode();sync()}}

export function useBayTheme(){
  users++
  sync()
  onMounted(()=>{
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('pageshow',sync)
    window.addEventListener('storage',fromOtherTab)
  })
  onBeforeUnmount(()=>{
    document.removeEventListener('visibilitychange',sync)
    window.removeEventListener('pageshow',sync)
    window.removeEventListener('storage',fromOtherTab)
    if(--users===0){clearTimeout(timer);delete document.documentElement.dataset.bayTheme}
  })
  return night
}
