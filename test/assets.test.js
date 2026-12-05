const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..','src','assets');
test('every font file stays small enough for a first visit on a slow connection',()=>{
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.woff2'))){
    const kb=fs.statSync(path.join(dir,f)).size/1024;
    assert.ok(kb<=600,f+' is '+Math.round(kb)+' KB; subset it (pyftsubset) instead of shipping the whole font');
  }
});
test('the rounded font is split by unicode-range so the first paint only needs the core file',()=>{
  const css=fs.readFileSync(path.join(__dirname,'..','src','rounded.css'),'utf8');
  assert.match(css,/bay-rounded-core\.woff2/);assert.match(css,/bay-rounded-more\.woff2/);
  assert.equal((css.match(/unicode-range/g)||[]).length,2);
  assert.doesNotMatch(css,/bay-rounded\.woff2/);
});
