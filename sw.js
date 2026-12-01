'use strict';
/* ---- ネットなしでも遊べるように（2026-12-01 ユーザー「ホーム画面に追加して、ネットなしでも遊べるように」）----
   service worker：ゲームのファイルをスマホの中にとっておき、ネットがないときはそれを使う。
   ・はじめて開いたとき：index.html に書いてある js・css と アイコンを ぜんぶ とっておく（BGM は鳴らしたときに）
   ・ネットがあるとき：いつも新しいファイルを取りに行き（とっておく物も新しくする）、4秒たっても来なければ とっておいた物
     → 公開しなおせば、次に開いたときから新しい版になる
   ・BGM（mp3）：とっておいた物を先に使う。audio は「ここからここまで」（Range）で読むので、その形で返す（iPhone はこの形でないと鳴らない）
   ・フォント（Google Fonts）：とっておいた物を使いながら、うらで新しくする
   ・オンライン対戦の中継（WebSocket）は ここを通らない。ネットがないとつながらない
   file:// で開いたときは使われない（service worker は https か localhost だけ） */
const SW_CACHE='oekaki-v1';
const SW_FIX=['./','index.html','manifest.webmanifest','og.png','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(SW_CACHE);
    let list=SW_FIX.slice();
    try{const h=await (await fetch('index.html',{cache:'no-cache'})).text();
      for(const m of h.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g))list.push(m[1])}catch(_){}
    // 1つ取れなくても ほかはとっておく
    await Promise.all([...new Set(list)].map(u=>fetch(u,{cache:'no-cache'}).then(r=>{if(r.ok)return c.put(u,r)}).catch(()=>{})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==SW_CACHE&&k.startsWith('oekaki-'))await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    if(/\.mp3$/.test(url.pathname)){e.respondWith(swAudio(req,url));return}
    e.respondWith(swNetFirst(req));return;
  }
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname))e.respondWith(swStale(req));
});
// ネット優先（4秒で とっておいた物へ）
async function swNetFirst(req){
  const c=await caches.open(SW_CACHE),key=req.mode==='navigate'?'index.html':req;
  const net=fetch(req).then(r=>{if(r.ok&&r.type==='basic')c.put(key,r.clone());return r});
  const kept=await c.match(key,{ignoreSearch:req.mode==='navigate'});
  if(!kept)return net;
  return Promise.race([net.catch(()=>kept),new Promise(res=>setTimeout(()=>res(kept),4000))]);
}
// とっておいた物を使いながら、うらで新しくする（フォント）
async function swStale(req){
  const c=await caches.open(SW_CACHE),kept=await c.match(req);
  const net=fetch(req).then(r=>{if(r.ok||r.type==='opaque')c.put(req,r.clone());return r}).catch(()=>kept);
  return kept||net;
}
// BGM：まるごと とっておき、Range の分だけ 206 で返す
async function swAudio(req,url){
  const c=await caches.open(SW_CACHE),key=url.pathname;
  let kept=await c.match(key);
  if(!kept){
    // まだなら、まるごと取ってとっておく（取れなければ ふつうに読む）
    try{const r=await fetch(url.href);if(r.ok&&r.status===200){await c.put(key,r.clone());kept=r}else return fetch(req)}catch(_){return fetch(req)}
  }
  const buf=await kept.clone().arrayBuffer(),n=buf.byteLength,range=req.headers.get('range');
  const type=kept.headers.get('content-type')||'audio/mpeg';
  const m=range&&/bytes=(\d*)-(\d*)/.exec(range);
  if(!m)return new Response(buf,{status:200,headers:{'Content-Type':type,'Content-Length':String(n),'Accept-Ranges':'bytes'}});
  let a=m[1]===''?Math.max(0,n-(+m[2])):+m[1],b=m[1]===''||m[2]===''?n-1:Math.min(n-1,+m[2]);
  if(a>=n)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${n}`}});
  return new Response(buf.slice(a,b+1),{status:206,headers:{'Content-Type':type,'Content-Length':String(b-a+1),'Content-Range':`bytes ${a}-${b}/${n}`,'Accept-Ranges':'bytes'}});
}
