const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');

async function openPage(t, handleRequest) {
  const document=Object.assign(new EventTarget(), {
    cookie:'lb_view=login-A', documentElement:{}, body:{replaceChildren(){}},
    createElement:()=>({append(){}})
  });
  globalThis.document=document;
  globalThis.window=new EventTarget();
  t.after(()=>{delete globalThis.document;delete globalThis.window});
  t.mock.method(globalThis,'fetch',async (path,options)=>{
    if(path==='/api/account/context')return Response.json({context:'login-A'});
    return handleRequest(path,options);
  });
  const url=pathToFileURL(require.resolve('../src/lib/account-fetch.js'));
  url.searchParams.set('test',t.name);
  const {accountFetch}=await import(url);
  return {document,accountFetch};
}

const save={method:'POST',body:'{}'};
const sessionChanged={code:'SESSION_CHANGED',status:401};

for(const status of [200,409]){
  test('discard delayed workspace response body after account switch, HTTP '+status,async t=>{
    let body;
    const stream=new ReadableStream({start(controller){body=controller}});
    const {document,accountFetch}=await openPage(t,()=>new Response(stream,{status}));
    const response=await accountFetch('/api/workspace',save);
    const pending=response.json();
    document.cookie='lb_view=login-B';
    body.enqueue(new TextEncoder().encode(JSON.stringify(status===200?{version:'saved-A'}:{error:'conflict-A'})));
    body.close();
    await assert.rejects(pending,sessionChanged);
  });
}

test('discard a save when the browser receives the headers after switching accounts',async t=>{
  const started=Promise.withResolvers(),reply=Promise.withResolvers();
  const {accountFetch,document}=await openPage(t,()=>{
    started.resolve();
    return reply.promise;
  });
  const pending=accountFetch('/api/workspace',save);
  await started.promise;
  document.cookie='lb_view=login-B';
  reply.resolve(Response.json({version:'saved-A'}));
  await assert.rejects(pending,sessionChanged);
});

test('a response body interrupted after switching accounts reports a session change',async t=>{
  let body;
  const stream=new ReadableStream({start(controller){body=controller}});
  const {accountFetch,document}=await openPage(t,()=>new Response(stream));
  const response=await accountFetch('/api/workspace',save);
  const pending=response.json();
  document.cookie='lb_view=login-B';
  body.error(new TypeError('connection interrupted'));
  await assert.rejects(pending,sessionChanged);
});

for(const switchAccount of [false,true]){
  test('connection lost before save acknowledgement, switchAccount='+switchAccount,async t=>{
    const started=Promise.withResolvers(),reply=Promise.withResolvers();
    const {accountFetch,document}=await openPage(t,()=>{
      started.resolve();
      return reply.promise;
    });
    const pending=accountFetch('/api/workspace',save);
    await started.promise;
    if(switchAccount)document.cookie='lb_view=login-B';
    const networkError=new TypeError('connection interrupted');
    reply.reject(networkError);
    await assert.rejects(pending,switchAccount?sessionChanged:error=>error===networkError);
  });
}

test('a logout can read its own acknowledgement while an earlier save is discarded',async t=>{
  const {document,accountFetch}=await openPage(t,(path,options)=>{
    assert.equal(options.headers.get('X-LB-Page'),'login-A');
    if(path==='/api/account/logout'){
      document.cookie='lb_view=anonymous';
      return Response.json({ok:true},{headers:{'X-LB-Page':'anonymous'}});
    }
    return Response.json({version:'saved-A'});
  });
  const first=await accountFetch('/api/workspace',save);
  assert.deepEqual(await first.json(),{version:'saved-A'});
  const second=await accountFetch('/api/workspace',save);
  const logout=await accountFetch('/api/account/logout',save);
  assert.deepEqual(await logout.json(),{ok:true});
  await assert.rejects(second.json(),sessionChanged);
});

for(const delay of ['headers','body']){
  test('returning to A keeps the new save when old '+delay+' arrive',async t=>{
    const started=Promise.withResolvers(),release=Promise.withResolvers();
    let activeLogin='login-A';
    let controller;
    const {document,accountFetch}=await openPage(t,async(path,options)=>{
      assert.equal(options.headers.get('X-LB-Page'),activeLogin);
      const logins={A:'second-login-A',B:'login-B'};
      if(path==='/api/account/logout'||path==='/api/account/login'){
        activeLogin=path.endsWith('/logout')?'anonymous':logins[JSON.parse(options.body).email];
        document.cookie='lb_view='+activeLogin;
        return Response.json({ok:true},{headers:{'X-LB-Page':activeLogin}});
      }
      assert.equal(path,'/api/workspace');
      if(activeLogin==='second-login-A')return Response.json({version:'new-save'});
      assert.equal(activeLogin,'login-A');
      if(delay==='body')return new Response(new ReadableStream({start(stream){controller=stream}}));
      started.resolve();
      await release.promise;
      return Response.json({version:'old-save'});
    });

    let visibleVersion;
    async function saveVersion(){
      const response=await accountFetch('/api/workspace',save);
      const pending=response.json();
      if(delay==='body'&&activeLogin==='login-A')started.resolve();
      visibleVersion=(await pending).version;
    }
    const oldSave=saveVersion();
    await started.promise;
    for(const email of ['B','A']){
      await (await accountFetch('/api/account/logout',save)).json();
      await (await accountFetch('/api/account/login',{method:'POST',body:JSON.stringify({email})})).json();
    }
    await saveVersion();
    assert.equal(visibleVersion,'new-save');

    if(delay==='headers')release.resolve();
    else{
      controller.enqueue(new TextEncoder().encode(JSON.stringify({version:'old-save'})));
      controller.close();
    }
    await assert.rejects(oldSave,sessionChanged);
    assert.equal(visibleVersion,'new-save');
    // Rejecting the old receipt must leave the current login usable.
    const current=await accountFetch('/api/workspace');
    assert.equal((await current.json()).version,'new-save');
  });
}
