const {test}=require('node:test')
const assert=require('node:assert/strict')
const {clientIp}=require('../lib/accounts')

const req=(forwarded)=>({headers:forwarded===undefined?{}:{'x-forwarded-for':forwarded},socket:{remoteAddress:'10.0.0.1'}})

test('client IP ignores X-Forwarded-For unless TRUST_PROXY is set',t=>{
 const old=process.env.TRUST_PROXY
 t.after(()=>{if(old===undefined)delete process.env.TRUST_PROXY;else process.env.TRUST_PROXY=old})
 delete process.env.TRUST_PROXY
 assert.equal(clientIp(req('1.2.3.4')),'10.0.0.1')
 process.env.TRUST_PROXY='1'
 // The proxy appends the real client last; a spoofed left-most value is ignored.
 assert.equal(clientIp(req('6.6.6.6, 1.2.3.4')),'1.2.3.4')
 assert.equal(clientIp(req()),'10.0.0.1')
})
