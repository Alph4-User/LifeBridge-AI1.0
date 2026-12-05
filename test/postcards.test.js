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

test('桥桥的鼓励：第一项、过半、全部完成、取消勾选', async () => {
  const {cheerFor} = await import('../src/lib/companion.js');
  assert.equal(cheerFor({type:'task', done:true, doneCount:1, total:8}).title, '第一步迈出去啦');
  assert.equal(cheerFor({type:'task', done:true, doneCount:4, total:8}).title, '已经过半了');
  assert.equal(cheerFor({type:'task', done:true, doneCount:8, total:8}).title, '全部完成啦！');
  assert.equal(cheerFor({type:'task', done:false, doneCount:3, total:8}), null);   // un-ticking is never cheered
  const mid = [2, 3, 5, 6, 7].map(n => cheerFor({type:'task', done:true, doneCount:n, total:9}).message);
  assert.ok(new Set(mid).size >= 4);                                               // not the same sentence every time
  assert.ok(cheerFor({type:'post'}) && cheerFor({type:'answer'}) && cheerFor({type:'plan'}));
  assert.equal(cheerFor({type:'unknown'}), null);
  assert.equal(cheerFor(null), null);
});
