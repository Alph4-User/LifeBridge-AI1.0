export const cards = [
  {city:'香港', landmark:'维多利亚港 · 中环天际线', food:'蛋挞', note:'寄自香港，天星小轮刚靠岸'},
  {city:'深圳', landmark:'深圳湾 · 平安金融中心', food:'南山荔枝', note:'寄自深圳，湾边风很舒服'},
  {city:'广州', landmark:'珠江 · 广州塔', food:'虾饺', note:'寄自广州，早茶才刚开市'}
]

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

import {drawPostcard,W,H} from './pixel-postcards.js'
export const SIZE={width:W,height:H}
const IDS=['hk','sz','gz']

// Detailed day and night scenes (see pixel-postcards.js); `frame` drives the small animations.
export function paint(canvas,id,night,frame=0) {
  if(canvas.width!==W)canvas.width=W
  if(canvas.height!==H)canvas.height=H
  drawPostcard(canvas.getContext('2d'),IDS[id]||'hk',night?'night':'day',frame)
}
