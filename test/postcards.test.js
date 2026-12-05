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

test('鸡汤：每次鼓励都带一句温暖的话，同一个数字同一句，任务鼓励停留更久', async () => {
  const {cheerFor, quoteFor, dayQuote, QUOTES} = await import('../src/lib/companion.js');
  assert.ok(QUOTES.length >= 20 && new Set(QUOTES).size === QUOTES.length);
  assert.equal(quoteFor(3), quoteFor(3 + QUOTES.length));
  assert.ok(QUOTES.every(q => q.length <= 40 && !/[!！]{2}/.test(q)));      // short and calm, no shouting
  for (const ev of [{type:'task',done:true,doneCount:2,total:8},{type:'post'},{type:'answer'},{type:'plan'},{type:'relax',kind:'bubbles'},{type:'relax',kind:'breath'}]) {
    const c = cheerFor(ev);
    assert.ok(c.quote && QUOTES.includes(c.quote), JSON.stringify(ev));
  }
  assert.equal(typeof dayQuote(new Date('2026-12-06')), 'string');
});

test('companion guide lines greet, tip and suggest rest, and are marked as mutable guides', async () => {
  const assert = (await import('node:assert/strict')).default
  const {cheerFor} = await import('../src/lib/companion.js')
  const morning = cheerFor({type:'welcome', hour:8, returning:false})
  assert.equal(morning.guide, true); assert.match(morning.title, /早上好/)
  assert.match(cheerFor({type:'welcome', hour:23, returning:true}).title, /晚上好/)
  assert.match(cheerFor({type:'welcome', hour:2}).title, /这么晚/)
  for (const page of ['decision','career','chat','discover']) assert.ok(cheerFor({type:'page', page}).message.length > 8)
  assert.equal(cheerFor({type:'page', page:'nowhere'}), null)
  assert.equal(cheerFor({type:'idle'}).guide, true)
  assert.equal(cheerFor({type:'task', done:true, doneCount:1, total:3}).guide, undefined) // real cheers are never mutable
})
