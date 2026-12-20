import {applicationState} from '../application-state.js';
import {createEmptyWorkshop} from './model.js';
import {mergeWorkshop} from './merge-workshop.js';

const CACHED_USER_KEY='escandador.workshop.v1:cachedUserId';

function readCachedWorkshop(userId){
 const key=`escandador.workshop.v1:${userId}`;
 const revRaw=localStorage.getItem(key+':rev');
 const cachedDataRaw=localStorage.getItem(key);
 if(revRaw===null||!/^\d+$/.test(revRaw)||!cachedDataRaw)return null;
 try{
  const parsed=JSON.parse(cachedDataRaw);
  if(parsed&&typeof parsed==='object'&&Array.isArray(parsed.contests))return {revision:Number(revRaw),data:parsed};
 }catch{}
 return null;
}

export async function openWorkshopStore({debounceMs=6000}={}){
 let user=null,otherSessions=0,sync=null,data=createEmptyWorkshop(),revision=0;
 const cachedUserId=localStorage.getItem(CACHED_USER_KEY);
 const cached=cachedUserId?readCachedWorkshop(cachedUserId):null;
 const params=new URLSearchParams({bootstrap:'1'});
 if(cached){params.set('revision',String(cached.revision));params.set('uid',cachedUserId);}

 let usedBootstrap=false;
 const bootstrapResponse=await fetch('/api/workshop?'+params.toString(),{cache:'no-store'});
 if(bootstrapResponse.ok){
  const payload=await bootstrapResponse.json().catch(()=>null);
  if(payload&&Object.prototype.hasOwnProperty.call(payload,'user')){
   usedBootstrap=true;
   user=payload.user||null;
   otherSessions=Number(payload.otherSessions)||0;
   sync=payload.sync||null;
   if(user){
    revision=Number(payload.revision)||0;
    if(payload.unchanged&&String(user.id)===cachedUserId&&cached){
     data=cached.data;
    }else if(payload.data){
     data=payload.data;
    }else{
     const r=await fetch('/api/workshop',{cache:'no-store',headers:{'X-Workshop-Owner':String(user.id)}});const result=await r.json();if(!r.ok)throw Error(result.error);data=result.data;revision=result.revision;
    }
   }
  }
 }
 if(!usedBootstrap){
  const response=await fetch('/api/auth/me',{cache:'no-store'});
  if(!response.ok)throw Error('No se pudo conectar con tu taller.');
  const authPayload=await response.json();
  user=authPayload.user||null;
  otherSessions=Number(authPayload.otherSessions)||0;
  if(user){const r=await fetch('/api/workshop',{cache:'no-store',headers:{'X-Workshop-Owner':String(user.id)}});const result=await r.json();if(!r.ok)throw Error(result.error);data=result.data;revision=result.revision;}
 }

 const key=`escandador.workshop.v1:${user?.id||'guest'}`;
 if(user){
  try{
   localStorage.setItem(key,JSON.stringify(data));
   localStorage.setItem(key+':rev',String(revision));
   localStorage.setItem(CACHED_USER_KEY,String(user.id));
  }catch{}
 }else{
  try{localStorage.removeItem(CACHED_USER_KEY);data=JSON.parse(localStorage.getItem(key))||data;}catch{}
 }

 const bootstrap={user,otherSessions,sync};
 const runtime=applicationState.runtime.workshopPersistence={user,key,revision,baseline:structuredClone(data),queue:Promise.resolve(),pending:null,error:null};
 applicationState.runtime.workshopBootstrap=bootstrap;
 const status=()=>{
  const node=document.querySelector('#workshop-save-status');if(!node)return;
  const cloud=applicationState.workshop?.cloudSync;
  const error=runtime.error?.message||(user&&cloud?.status==='error'?cloud.message:'');
  const waiting=Boolean(runtime.pending||(user&&cloud?.status!=='ready'));
  const detail=error?'Pendiente de guardar: '+error:waiting?'Sincronizando poemas y taller…':user?'Guardado en tu cuenta':'Sin cuenta · poemas en este navegador';
  node.textContent=error?'Pendiente':waiting?'Guardando…':user?'Guardado':'Local';node.title=detail;node.setAttribute('aria-label',detail);node.dataset.state=error?'error':waiting?'saving':user?'saved':'local';
 };
 let flushing=null,debounceTimer=null;
 function clearDebounce(){if(debounceTimer!==null){clearTimeout(debounceTimer);debounceTimer=null;}}
 function flush(options={}){
  clearDebounce();
  if(flushing)return flushing;
  flushing=flushSnapshot(options).finally(()=>{flushing=null;});
  return flushing;
 }
 function scheduleFlush(){
  clearDebounce();
  if(debounceMs<=0){
   runtime.queue=runtime.queue.catch(()=>{}).then(()=>flush());
   runtime.queue.catch(()=>{});
   return;
  }
  debounceTimer=setTimeout(()=>{
   debounceTimer=null;
   if(!user||!runtime.pending)return;
   runtime.queue=runtime.queue.catch(()=>{}).then(()=>flush());
   runtime.queue.catch(()=>{});
  },debounceMs);
 }
 async function flushSnapshot({keepalive=false}={}){
  if(!user||!runtime.pending)return;const snapshot=runtime.pending;
  try{
   let upload=snapshot;
   for(let attempt=0;attempt<4;attempt++){
    const serialized=JSON.stringify({owner:user.id,revision:runtime.revision,data:upload});
    const useKeepalive=keepalive&&new TextEncoder().encode(serialized).byteLength<=60000;
    const r=await fetch('/api/workshop',{method:'PUT',headers:{'Content-Type':'application/json'},body:serialized,...(useKeepalive?{keepalive:true}:{})}),result=await r.json();
    if(r.status===409&&attempt<3){
     const latestResponse=await fetch('/api/workshop',{cache:'no-store',headers:{'X-Workshop-Owner':String(user.id)}}),latest=await latestResponse.json();if(!latestResponse.ok)throw Error(latest.error||'No se pudo actualizar el taller.');
     upload=mergeWorkshop(runtime.baseline,upload,latest.data);runtime.revision=latest.revision;runtime.baseline=structuredClone(latest.data);continue;
    }
    if(!r.ok)throw Error(result.error||'No se pudo guardar.');
    runtime.revision=result.revision;runtime.error=null;
    const current=runtime.pending===snapshot?upload:mergeWorkshop(snapshot,runtime.pending,upload);
    Object.keys(data).forEach(k=>delete data[k]);Object.assign(data,structuredClone(current));
    localStorage.setItem(key,JSON.stringify(data));
    localStorage.setItem(key+':rev',String(runtime.revision));
    localStorage.setItem(CACHED_USER_KEY,String(user.id));
    runtime.baseline=structuredClone(upload);
    if(runtime.pending===snapshot){runtime.pending=null;localStorage.removeItem(key+':pending');}
    else{runtime.pending=structuredClone(current);localStorage.setItem(key+':pending',JSON.stringify({revision:runtime.revision,data:current}));scheduleFlush();}
    break;
   }
  }
  catch(error){runtime.error=error;throw error;}finally{status();}
 }
 function save(value){
  localStorage.setItem(key,JSON.stringify(value));
  if(!user){status();return;}
  const nextJson=JSON.stringify(value);
  if(!runtime.error&&nextJson===JSON.stringify(runtime.baseline)){
   clearDebounce();runtime.pending=null;localStorage.removeItem(key+':pending');status();return;
  }
  if(!runtime.error&&runtime.pending&&nextJson===JSON.stringify(runtime.pending)){status();return;}
  runtime.pending=structuredClone(value);
  localStorage.setItem(key+':pending',JSON.stringify({revision:runtime.revision,data:value}));
  scheduleFlush();
  status();
 }
 async function settle(){
  clearDebounce();
  await runtime.queue.catch(()=>{});
  while(user&&runtime.pending&&!runtime.error){await flush();}
 }
 const flushOnHide=()=>{
  if(user&&runtime.pending&&(!globalThis.document||globalThis.document.visibilityState==='hidden')){
   clearDebounce();
   flush({keepalive:true}).catch(()=>{});
  }
 };
 globalThis.addEventListener?.('pagehide',()=>{if(user&&runtime.pending){clearDebounce();flush({keepalive:true}).catch(()=>{});}});
 globalThis.document?.addEventListener?.('visibilitychange',flushOnHide);
 const recovery=localStorage.getItem(key+':pending');
 if(user&&recovery){try{const draft=JSON.parse(recovery);if(draft.revision===revision){data=draft.data;save(data);}else runtime.error=Error('Hay un borrador pendiente y cambios en otra sesión. Descargá la copia local antes de reemplazarla.');}catch{}}
 return {user,key,data,bootstrap,save,status,flush:settle,pendingBackup:()=>localStorage.getItem(key+':pending')};
}
