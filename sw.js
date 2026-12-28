// Static assets only. The application keeps all user data in browser storage.
'use strict';
const PREFIX='tim-shell:'+self.registration.scope+':';
const VERSION='v1-0-rc17-web-02c66d9d24507485';
const CACHE=PREFIX+VERSION;
const FILES={
  "index.html": "6879203054ddea079ad272b1678af7b606e37c447d2392fcfff090dae418df19",
  "manifest.webmanifest": "a52a017877182540dcd39145b2d643907c24e9e180345c3249f496d61eb742f6",
  "icon-192.png": "a13acab35928117dfc3f6b9983bc3867434142943c4ba51df52d588372cfdfb7",
  "icon-512.png": "e8910c3e38ed3ead8318ac5775ac826bfe1504fc71c7f06347f75e08819e0cb7"
};
const url=name=>new URL(name,self.registration.scope).href;
const SHELL=new Map(Object.keys(FILES).map(name=>[url(name),name]));
async function verifyInstall(){
 const responses=await Promise.all(Object.entries(FILES).map(async ([name,digest])=>{
  const href=url(name);
  const res=await fetch(href+'?tim='+VERSION,{mode:'same-origin',cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
  if(res.status!==200)throw Error('File unavailable: '+name);
  const hash=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer());
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==digest)throw Error('Inconsistent file: '+name);
  return [href,res];
 }));
 const existed=await caches.has(CACHE);
 const c=await caches.open(CACHE);
 try {for(const [href,res] of responses)await c.put(href,res)}
 catch(e){if(!existed)await caches.delete(CACHE);throw e}
}
// Activate only a complete, verified release. Never navigate or reload another tab.
self.addEventListener('install',e=>e.waitUntil(verifyInstall().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||r.headers.has('range'))return;
 let href=r.url;
 if(r.mode==='navigate'){
  const u=new URL(href);u.search='';u.hash='';
  if(u.href!==self.registration.scope&&u.href!==url('index.html'))return;
  href=url('index.html');
 }
 if(!SHELL.has(href))return;
 e.respondWith(caches.open(CACHE).then(c=>c.match(href,{ignoreVary:true})).catch(()=>undefined).then(res=>res||fetch(r)));
});
self.addEventListener('message',e=>{
 if(e.data!=='tim-check-static'||!e.ports[0])return;
 e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  const assets=await Promise.all([...SHELL.keys()].map(href=>c.match(href,{ignoreVary:true})));
  e.ports[0].postMessage(assets.every(Boolean)?VERSION:'');
 })().catch(()=>e.ports[0].postMessage('')));
});
