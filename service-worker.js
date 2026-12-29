const CACHE='anki-v1-11';
const CORE=['./','./index.html','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./decks/index.json'];
const APP_MARK='<meta name="anki-app"';
const scope=()=>new URL(self.registration.scope);
const coreUrls=CORE.map(p=>new URL(p,self.registration.scope).href);
function isHtml(response){return (response.headers.get('content-type')||'').includes('text/html')}
// Cache the app shell, deck list, every deck file and the images the decks use.
function isCached(url){const base=scope().pathname;return coreUrls.some(u=>new URL(u).pathname===url.pathname)||url.pathname.startsWith(base+'decks/')||url.pathname.startsWith(base+'icons/')}
async function okToCache(response){
 if(!response.ok||response.redirected)return false;
 return !isHtml(response)||(await response.clone().text()).includes(APP_MARK);
}
async function refresh(request){
 const response=await fetch(request);
 if(await okToCache(response))await (await caches.open(CACHE)).put(request,response.clone());
 return response;
}
function deckAssets(deck){
 const imageKeys=(deck.fields||[]).filter(f=>f.type==='image').map(f=>f.key),out=new Set();
 for(const card of deck.cards||[])for(const k of imageKeys){const v=card[k];if(typeof v==='string'&&v&&!v.startsWith('data:')&&!/^[a-z]+:/i.test(v))out.add(v)}
 return [...out];
}
// Download the whole app past the browser cache. Nothing is stored until every required file has arrived.
async function download(){
 const files=new Map();
 const get=async(path,required)=>{
  const request=new Request(new URL(path,self.registration.scope),{cache:'reload'});
  try{const response=await fetch(request);if(!(await okToCache(response)))throw Error('bad response: '+path);files.set(request.url,new Response(await response.clone().arrayBuffer(),{status:response.status,headers:response.headers}));return response}
  catch(error){if(required)throw error;return null}
 };
 const [list]=await Promise.all(['./decks/index.json',...CORE.filter(p=>p!=='./decks/index.json')].map(p=>get(p,true)));
 await Promise.all(((await list.json()).decks||[]).map(async d=>{
  const deck=await (await get('./decks/'+d.file,true)).json();
  await Promise.all(deckAssets(deck).map(p=>get('./'+p.replace(/^\.\//,''),false)));
 }));
 return files;
}
async function same(a,b){if(!a)return false;const x=new Uint8Array(await a.arrayBuffer()),y=new Uint8Array(await b.clone().arrayBuffer());return x.length===y.length&&x.every((v,i)=>v===y[i])}
// Bring this version's copies in line with the site, also when CACHE was not raised.
async function sync(){
 const files=await download(),cache=await caches.open(CACHE),changed=[];
 for(const [url,response] of files)if(!(await same(await cache.match(url),response)))changed.push([url,response]);
 await Promise.all(changed.map(([url,response])=>cache.put(url,response)));
 return changed.length;
}
self.addEventListener('message',e=>{const port=e.ports[0],type=e.data?.type;if(!port)return;
 if(type==='version')port.postMessage({ok:true,version:CACHE});
 if(type==='sync')e.waitUntil(sync().then(changed=>port.postMessage({ok:true,version:CACHE,changed}),()=>port.postMessage({ok:false})));
});
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const files=await download(),cache=await caches.open(CACHE);
 await Promise.all([...files].map(([url,response])=>cache.put(url,response)));
 await self.skipWaiting();
})())});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('kanbun-memorize-')||k.startsWith('anki-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==self.location.origin||!isCached(url))return;
 // Local copy first. Refresh it in the background without reloading the screen.
 const network=refresh(e.request);e.waitUntil(network.then(()=>{},()=>{}));
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE),cached=await cache.match(e.request,{ignoreSearch:true});
  if(cached)return cached;
  try{return await network}catch(error){if(e.request.mode==='navigate'){const home=await cache.match('./index.html');if(home)return home}throw error}
 })());
});
