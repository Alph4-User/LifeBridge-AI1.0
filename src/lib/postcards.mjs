import {CITIES,drawPostcard,W,H} from './pixel-postcards.js'
// One source of truth: the city list lives in pixel-postcards.js, the deck derives its cards from it.
export const cards = CITIES.map(c => ({city:c.name, landmark:c.landmark, food:c.food.replace(/^配/,''), note:c.day}))

export function nightAt(date) {
  const hour = (date.getUTCHours()+8)%24
  return hour < 8 || hour >= 18
}

export function shuffled(ids, previous) {
  const bag = [...ids]
  for (let i=bag.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1))
    ;[bag[i],bag[j]]=[bag[j],bag[i]]
  }
  if(bag.length>1 && bag[0]===previous) {
    const j=1+Math.floor(Math.random()*(bag.length-1))
    ;[bag[0],bag[j]]=[bag[j],bag[0]]
  }
  return bag
}

export const SIZE={width:W,height:H}
const IDS=CITIES.map(c=>c.id)

// Detailed day and night scenes (see pixel-postcards.js); `frame` drives the small animations.
export function paint(canvas,id,night,frame=0) {
  if(canvas.width!==W)canvas.width=W
  if(canvas.height!==H)canvas.height=H
  drawPostcard(canvas.getContext('2d'),IDS[id]||'hk',night?'night':'day',frame)
}
