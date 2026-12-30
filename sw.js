// Guarda la app en el móvil para que abra rápido y funcione sin conexión.
const V='ds-v38';
const FILES=['./','index.html','score.js','foods.js','who.js','manifest.json','elefante-180.png','elefante-192.png','elefante-512.png','img/ajustes.webp','img/animo1.webp','img/animo2.webp','img/animo3.webp','img/animo4.webp','img/animo5.webp','img/coca.webp','img/comida.webp','img/comidas.webp','img/dientes.webp','img/habitos.webp','img/hoy.webp','img/kopi.webp','img/latte.webp','img/ninos.webp','img/pasos.webp','img/peso.webp','img/tendencias.webp','img/zero.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(e.request.mode==='navigate'||/\.(html|js)$/.test(u.pathname)&&!u.pathname.includes('/lib/')||u.pathname.endsWith('/')){
    e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));return;
  }
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(e.request,c))}return res})));
});
// Avisos: los manda GitHub Actions desde el repo privado (Web Push).
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(_){d={body:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.title||'Daily Score',{body:d.body||'',icon:'elefante-192.png',badge:'elefante-192.png',tag:d.tag||'ds',data:{url:d.url||'./#hoy'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=new URL((e.notification.data&&e.notification.data.url)||'./#hoy',self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c){c.navigate&&c.navigate(url).catch(()=>{});return c.focus()}}return self.clients.openWindow(url)}));
});
