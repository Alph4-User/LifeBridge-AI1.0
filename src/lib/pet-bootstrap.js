import {accountFetch} from './account-fetch.js';
import './lifebridge-pet.js';
import * as scenery from './pet-scenery.js';

// One pet per document, shared local progress across both Vite pages.
export function mountLifeBridgePet(root = document.getElementById('app')) {
  if (!root || !window.LifeBridgePet) return () => {};
  window.__lifeBridgePetCleanup?.();
  const shell = root.querySelector('.v3');
  const nav = root.querySelector('.mobile-tabs');
  let pet, currentKey, generation=0, disposed=false, toastTimer;
  const toast=document.createElement('div');toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.hidden=true;toast.style.cssText='position:fixed;top:84px;right:16px;max-width:calc(100vw - 32px);z-index:2147483647;padding:14px 20px;border:1px solid #c8b37b;border-radius:12px;background:#fffaf0;color:#59471e;box-shadow:0 8px 28px #0002;font:600 15px system-ui;pointer-events:none';document.body.appendChild(toast);
  function notify(amount){if(!Number.isSafeInteger(amount)||amount<=0)return;toast.textContent='✦ +'+amount+' 金币 · 已到账成长钱包';toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true},4000);pet?.play('cheer');pet?.say('叮！+'+amount+' 金币',4000);}
  const keyFor=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id)?'lifebridge-pet-v1:'+id:'lifebridge-pet-v1';
  const sync = () => {
    if (!pet) return;
    pet.setSuspended(Boolean(shell?.hasAttribute('inert') || shell?.classList.contains('auth-landing')));
    pet.setTheme(shell?.classList.contains('dark') ? 'dark' : 'light');
    const inset = nav && getComputedStyle(nav).position === 'fixed' && nav.getClientRects().length
      ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top) : 0;
    pet.setBottomInset(inset);
  };
  const mount = (id,hasProfile=false) => {
    if(disposed)return;
    const key=keyFor(id);if(pet&&key===currentKey){pet.loadWallet();return;}
    pet?.destroy();currentKey=key;
    pet = window.LifeBridgePet.mount({
      path: 'hk', defaultName: '桥桥', storageKey: key,
      parent: document.body, background: root, theme: 'light',
      scenery,
      missionsEnabled:key!=='lifebridge-pet-v1',
      accountFetch,
      accountWallet:key!=='lifebridge-pet-v1',
      onRelaxNavigate:()=>{if(shell)window.dispatchEvent(new CustomEvent('lifebridge-open-relax'));else window.location.assign('/#relax');},
      onMissionNavigate:()=>{if(shell)window.dispatchEvent(new CustomEvent('lifebridge-open-decision'));else window.location.assign('/');}
    });
    sync();if(key!=='lifebridge-pet-v1')pet.loadWallet();
  };
  const observer = new MutationObserver(sync);
  if (shell) observer.observe(shell, { attributes: true, attributeFilter: ['class', 'inert'] });
  const resizeObserver = nav && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
  resizeObserver?.observe(nav);
  async function refreshAccount(){const id=++generation;try{const response=await accountFetch('/api/account/session',{cache:'no-store'});if(!response.ok)throw Error('session unavailable');const data=await response.json();if(id===generation)mount(data.petStorageId,!!data.profile)}catch{if(id===generation&&!pet)mount(null)}}
  const onAccount=event=>{generation++;mount(event.detail?.petStorageId,!!event.detail?.hasProfile)};
  const onPageShow=event=>{if(event.persisted)refreshAccount()};
  const onMission=event=>{if(pet&&currentKey!=='lifebridge-pet-v1')pet.completeMission(event.detail?.id)};
  const onOpenMissions=()=>pet?.openHome('missions');
  const onOpenWallet=()=>pet?.openHome('wallet');
  const onOpenCloset=()=>pet?.openHome('home');
  const onWalletRefresh=event=>{if(!pet||currentKey==='lifebridge-pet-v1')return;pet.loadWallet();if(event.detail?.noticeShown){if(event.detail.amount>0){pet.play('cheer');pet.say('叮！+'+event.detail.amount+' 金币',4000);}}else notify(event.detail?.amount);};
  window.addEventListener('lifebridge-wallet-refresh',onWalletRefresh);
  window.addEventListener('lifebridge-open-wallet',onOpenWallet);
  window.addEventListener('lifebridge-open-closet',onOpenCloset);
  window.addEventListener('lifebridge-account-changed',onAccount);
  window.addEventListener('lifebridge-mission-complete',onMission);
  window.addEventListener('lifebridge-open-missions',onOpenMissions);
  window.addEventListener('resize', sync);
  window.addEventListener('pageshow', onPageShow);
  refreshAccount();
  const cleanup = () => {
    disposed=true;generation++;clearTimeout(toastTimer);toast.remove();window.removeEventListener('lifebridge-wallet-refresh',onWalletRefresh);window.removeEventListener('lifebridge-open-wallet',onOpenWallet);window.removeEventListener('lifebridge-open-closet',onOpenCloset);window.removeEventListener('lifebridge-account-changed',onAccount);
    window.removeEventListener('lifebridge-mission-complete',onMission);window.removeEventListener('lifebridge-open-missions',onOpenMissions);
    observer.disconnect(); resizeObserver?.disconnect();
    window.removeEventListener('resize', sync);
    window.removeEventListener('pageshow', onPageShow);
    pet?.destroy(); pet = null;
    if (window.__lifeBridgePetCleanup === cleanup) delete window.__lifeBridgePetCleanup;
  };
  window.__lifeBridgePetCleanup = cleanup;
  return cleanup;
}
