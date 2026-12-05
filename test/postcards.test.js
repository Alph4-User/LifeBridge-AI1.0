const test=require('node:test')
const assert=require('node:assert/strict')
test('湾区明信片在当地 08:00 和 18:00 切换',async()=>{
  const {nightAt}=await import('../src/lib/postcards.mjs')
  for(const [time,night] of [['07:59:59',true],['08:00:00',false],['17:59:59',false],['18:00:00',true],['00:00:00',true]]){
    assert.equal(nightAt(new Date('2026-12-05T'+time+'+08:00')),night)
  }
})
test('每袋包括全部城市，跨袋相邻两张不同',async()=>{
  const {shuffled}=await import('../src/lib/postcards.mjs')
  let previous=0
  for(let i=0;i<100;i++){
    const bag=shuffled([0,1,2],previous)
    assert.notEqual(bag[0],previous)
    assert.deepEqual([...bag].sort(),[0,1,2])
    previous=bag.at(-1)
  }
})
