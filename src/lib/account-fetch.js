const markerHeader='X-LB-Page';
const changeKey='lifebridge.login.changed';
let context,initializing,locked=false,changing=false;
const changed=()=>Object.assign(new Error('登录状态已变更，请重新打开页面'),{code:'SESSION_CHANGED',status:401});
const cookieMarker=()=>document.cookie.match(/(?:^|;\s*)lb_view=([^;]+)/)?.[1];

function lock(){
  if(locked)return;
  locked=true;
  document.documentElement.hidden=false;
  window.__lifeBridgePetCleanup?.();
  const notice=document.createElement('main');
  const text=document.createElement('p');
  text.textContent='登录状态已变更，此页面已停止显示账号数据。';
  const open=document.createElement('button');
  open.textContent='重新打开当前会话';
  open.onclick=()=>location.reload();
  notice.append(text,open);
  document.body.replaceChildren(notice);
}

function checkCookie(){
  if(context!==undefined&&!changing&&cookieMarker()!==context)lock();
}

function assertCurrent(expected){
  if(locked||context!==expected)throw changed();
  if(cookieMarker()!==expected){
    if(!changing)lock();
    throw changed();
  }
}

function accountResponse(response,expected){
  return {
    ok:response.ok,status:response.status,body:response.body,
    async json(){
      // Headers can arrive in one login and the rest of the response in another.
      try{return await response.json()}finally{assertCurrent(expected)}
    }
  };
}
window.addEventListener('storage',event=>{if(event.key===changeKey)checkCookie()});
window.addEventListener('focus',checkCookie);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCookie()});
window.addEventListener('pagehide',event=>{if(event.persisted)document.documentElement.hidden=true});
window.addEventListener('pageshow',async event=>{
  if(!event.persisted)return;
  checkCookie();
  if(!locked&&context&&context!=='anonymous'){
    try{
      const response=await accountFetch('/api/account/context');
      if(!response.ok||(await response.json()).context!==context)lock();
    }catch{lock()}
  }
  document.documentElement.hidden=false;
});
window.addEventListener('beforeunload',event=>{if(locked)event.stopImmediatePropagation()},true);

async function initialize(){
  const response=await fetch('/api/account/context',{cache:'no-store'});
  if(!response.ok)throw Error('暂时无法确认登录状态，请重试');
  const data=await response.json();
  context=data.context;
  checkCookie();
}

// Each document keeps the login it was opened for. Never adopt a different tab's cookie.
export async function accountFetch(path,options={}){
  if(context===undefined){
    initializing??=initialize().finally(()=>{initializing=null});
    await initializing;
  }
  checkCookie();
  if(locked)throw changed();
  const sent=context;
  const transition=/^\/api\/account\/(login|register|guest|logout)$/.test(path);
  if(transition&&changing)throw Error('正在切换账号，请稍候');
  if(transition)changing=true;
  try{
    const headers=new Headers(options.headers);
    headers.set(markerHeader,sent);
    const response=await fetch(path,{...options,headers,cache:'no-store'}).catch(error=>{
      assertCurrent(sent);
      throw error;
    });
    if(locked||context!==sent)throw changed();
    const next=transition&&response.ok&&response.headers.get(markerHeader);
    if(next&&cookieMarker()===next){
      context=next;
      try{localStorage.setItem(changeKey,String(performance.timeOrigin+performance.now()))}catch{}
      if(sent!=='anonymous'&&next!=='anonymous'){lock();location.reload();throw changed()}
    }else if(response.headers.get('X-LB-Session-Changed')||cookieMarker()!==sent){
      if(transition||!changing)lock();
      throw changed();
    }
    return accountResponse(response,context);
  }finally{if(transition)changing=false}
}
