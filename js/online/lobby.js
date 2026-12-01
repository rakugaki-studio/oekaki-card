'use strict';
/* =========================================================
   オンライン対戦：ランダムマッチ（2026-11-30 ユーザー「公開中継に待合室のチャンネルを作って、待っている人どうしを組み合わせる」）
   サーバーはなし。いつもの公開中継（OL_RELAYS）に、ゲームの版ごとに決まった「待合室」の宛先を1つ使う。
     1) 待っている人は 2秒ごとに「待っています」{k:'w',f:印,pk:公開鍵} を流す（名前・デッキは流さない）
     2) 自分より印が大きい人に申しこむ {k:'o',f,t,pk,iv,c}：部屋番号を作り、2人だけの鍵（ECDH P-256 → AES-GCM）で暗号化して送る。
        申しこみは「小さい印 → 大きい印」の向きだけ。いちばん大きい人は申しこまないで受けるだけなので、取り合いになっても必ずだれかが組める
     3) 申しこみを受けた人は、ほかに申しこんでいなければ「OK」{k:'a',f,t} を返して、その部屋に入る（席1）。申しこんだ人は OK を見て部屋を作る（席0）
     4) そこから先は 部屋番号の対戦とまったく同じ（relay.js の olLink・session.js）。20秒つながらなければ待合室にもどる
   待合室をのぞいている人がいても、部屋番号は読めない（申しこみの相手の秘密鍵がないと解けない）
   ========================================================= */
const OLB={on:false,me:'',priv:null,pk:'',links:[],peers:new Map(),offer:null,late:new Map(),failed:new Map(),done:false,tick:null,lastW:0,name:'',deck:null,deckI:0,msg:'',t0:0};
const OLB_WAIT=2000,OLB_SEEN=7000,OLB_OFFER=6000,OLB_ROOM=20000;
const olbB64=b=>btoa(String.fromCharCode(...b)),olbUnB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let olbTopicP=null;
function olbTopic(){
  if(!olbTopicP)olbTopicP=crypto.subtle.digest('SHA-256',OL_ENC.encode('lobby-v1|'+OL_VER)).then(h=>olHex(new Uint8Array(h).slice(0,16)));
  return olbTopicP;
}
// 申しこみの相手との鍵
async function olbKey(pkB64){
  const pub=await crypto.subtle.importKey('raw',olbUnB64(pkB64),{name:'ECDH',namedCurve:'P-256'},false,[]);
  return crypto.subtle.deriveKey({name:'ECDH',public:pub},OLB.priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function olbSend(o){const b=OL_ENC.encode(JSON.stringify(o));for(const l of OLB.links)l.pub(OLB.topic,b)}

// はじめる（入口のボタン）。again：つながらなかったので さがし直す
async function olbStart(again){
  if(OLB.on)return;
  if(!again){
    const deck=olDeckCards(DECKS[OL.deck]);
    if(deck.err){OL.msg=deck.err;render();const s=$('.deckscr');if(s)s.scrollTop=0;return}
    OL.name=olClean(OL.name,10);try{localStorage.setItem('tr_ol_name',OL.name)}catch(e){}
    OLB.name=OL.name||'プレイヤー';OLB.deck=deck;OLB.deckI=OL.deck;
  }
  Object.assign(OLB,{on:true,me:olRand(8),peers:new Map(),offer:null,late:new Map(),failed:new Map(),done:false,lastW:0,t0:Date.now()});
  OL.msg='';UI.screen='online';snd('tap');render();
  try{
    const kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
    OLB.priv=kp.privateKey;OLB.pk=olbB64(new Uint8Array(await crypto.subtle.exportKey('raw',kp.publicKey)));
    OLB.topic=await olbTopic();
  }catch(e){console.error('[lobby]',e);olbStop();OL.msg='このブラウザではランダムマッチを使えません。部屋番号で対戦してください。';render();return}
  if(!OLB.on)return;
  OLB.links=OL_RELAYS.map(u=>olMqtt(u,OLB.topic,olbRecv,olbStatus));
  OLB.tick=setInterval(olbTick,500);
}
function olbStop(bye){
  if(bye&&OLB.links.some(l=>l.up()))olbSend({k:'x',f:OLB.me});
  clearInterval(OLB.tick);OLB.tick=null;OLB.on=false;
  const ls=OLB.links;OLB.links=[];setTimeout(()=>{for(const l of ls)l.close()},800);   // 「OK」「出ます」を送りきってから切る
}
function olbTick(){
  if(!OLB.on||OLB.done)return;
  const now=Date.now(),up=OLB.links.some(l=>l.up());
  for(const[k,v]of OLB.peers)if(now-v.seen>OLB_SEEN)OLB.peers.delete(k);
  for(const[k,v]of OLB.failed)if(now-v>20000)OLB.failed.delete(k);
  for(const[k,v]of OLB.late)if(now-v.at>15000)OLB.late.delete(k);
  if(up&&now-OLB.lastW>=OLB_WAIT){OLB.lastW=now;olbSend({k:'w',f:OLB.me,pk:OLB.pk})}
  if(OLB.offer&&now-OLB.offer.at>OLB_OFFER){OLB.failed.set(OLB.offer.to,now);OLB.late.set(OLB.offer.to,OLB.offer);OLB.offer=null}
  if(up&&!OLB.offer){
    const c=[...OLB.peers.keys()].filter(k=>k>OLB.me&&!OLB.failed.has(k));
    if(c.length)olbOffer(c[olPick(c.length)]);
  }
  olbStatus();
}
async function olbOffer(to){
  const p=OLB.peers.get(to);if(!p)return;
  const code=Array.from({length:8},()=>OL_CHARS[olPick(OL_CHARS.length)]).join(''),o={to,code,at:Date.now()};OLB.offer=o;
  try{
    const key=await olbKey(p.pk),iv=crypto.getRandomValues(new Uint8Array(12));
    const c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:OL_ENC.encode(OLB.me+'>'+to)},key,OL_ENC.encode(code)));
    if(OLB.offer!==o||OLB.done)return;
    olbSend({k:'o',f:OLB.me,t:to,pk:OLB.pk,iv:olbB64(iv),c:olbB64(c)});
  }catch(e){OLB.failed.set(to,Date.now());if(OLB.offer===o)OLB.offer=null}
}
function olbRecv(bytes){
  if(!OLB.on||OLB.done||bytes.length>2000)return;
  let p;try{p=JSON.parse(OL_DEC.decode(bytes))}catch(e){return}
  const id=/^[0-9a-f]{16}$/;
  if(!p||typeof p!=='object'||!id.test(p.f)||p.f===OLB.me)return;
  if(p.k==='w'&&typeof p.pk==='string'&&p.pk.length<200){const o=OLB.peers.get(p.f);OLB.peers.set(p.f,{pk:p.pk,seen:Date.now()});if(!o)olbStatus();return}
  if(p.k==='x'){OLB.peers.delete(p.f);olbStatus();return}
  if(p.t!==OLB.me)return;
  if(p.k==='o'&&p.f<OLB.me&&!OLB.offer)olbAccept(p);   // 自分が申しこんでいる間は受けない（申しこんだ相手が OK したら置きざりになるので）
  else if(p.k==='a'){
    const o=OLB.offer&&OLB.offer.to===p.f?OLB.offer:!OLB.offer?OLB.late.get(p.f):null;   // 時間切れのあとに届いた OK も、まだだれとも組んでいなければ受ける
    if(o)olbMatched(0,o.code);
  }
}
async function olbAccept(p){
  if(typeof p.pk!=='string'||typeof p.iv!=='string'||typeof p.c!=='string'||p.c.length>200)return;
  let code='';
  try{
    const key=await olbKey(p.pk);
    code=olCodeRead(OL_DEC.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:olbUnB64(p.iv),additionalData:OL_ENC.encode(p.f+'>'+OLB.me)},key,olbUnB64(p.c))));
  }catch(e){return}
  if(!code||OLB.done||OLB.offer||!OLB.on)return;
  for(let i=0;i<2;i++)olbSend({k:'a',f:OLB.me,t:p.f});
  setTimeout(()=>{if(OLB.links.length)olbSend({k:'a',f:OLB.me,t:p.f})},400);
  olbMatched(1,code);
}
// 組めた：いつもの部屋へ（ランダムの印 R.rand）
function olbMatched(seat,code){
  if(OLB.done)return;OLB.done=true;
  olbStop(true);snd('card');
  olEnter(seat,code,OLB.name,OLB.deck);
  if(OL.R){OL.R.rand=true;olSave();render()}
}
// 部屋でつながらなかった・相手が出ていった：待合室にもどって さがし直す
function olbRestart(msg){
  if(OL.R)olExit('online');
  OL.deck=OLB.deckI;olbStart(true).then(()=>{OL.msg=msg||'';render()});
}
function olbCount(){const now=Date.now();let n=0;for(const v of OLB.peers.values())if(now-v.seen<=OLB_SEEN)n++;return n}
function olbState(){
  if(!OLB.links.length)return'準備しています…';
  if(!OLB.links.some(l=>l.up()))return Date.now()-OLB.t0>15000?'中継につながりません。ほかのWi-Fiやモバイル回線にすると、つながることがあります。':'中継につないでいます…';
  const n=olbCount();
  if(OLB.offer)return'相手が見つかりました。返事を待っています…';
  return n?`待っている人が ${n}人 います。組み合わせています…`:'待っている人をさがしています。ほかの人が「ランダムマッチ」を押すと、はじまります。';
}
function olbStatus(){const e=document.getElementById('olbstate'),s=olbState();if(e&&e.textContent!==s)e.textContent=s}
function olLobbyHTML(){
  return`<div class="deckscr olroom">
    <h2>ランダムマッチ</h2>
    ${OL.msg?`<p class="olmsg" role="status">${OL.msg}</p>`:''}
    <div class="olcard olwait"><span class="olspin" aria-hidden="true"><i></i><i></i><i></i></span><b>相手をさがしています</b></div>
    <p class="olstate" id="olbstate" role="status">${olbState()}</p>
    <p class="sub">${esc(OLB.name)}　／　${esc(OLB.deck?OLB.deck.name:'')}</p>
    ${typeof olRateLine==='function'?olRateLine():''}
    <p class="sub olhow">知らない人と対戦します。待合室には名前・デッキは流れません（相手には対戦がはじまってから名前が見えます）。</p>
    <div class="go"><button class="btn ghost" data-act="olbcancel">やめる</button></div>
  </div>`;
}

// ランダムの部屋：試合の前に相手がいなくなったら、同じ部屋で待たずに待合室へ
{const hostReset=olHostReset,peerLeft=olPeerLeft;
  olHostReset=function(msg){if(OL.R&&OL.R.rand){olbRestart('相手とつながらなかったので、もう一度さがしています。');return}hostReset(msg)};
  olPeerLeft=function(){const R=OL.R;if(R&&R.rand&&!R.game&&!R.gone){olbRestart('相手が出ていったので、もう一度さがしています。');return}peerLeft()};
}
// 組めたのに20秒つながらない（OK が届かなかった など）：待合室へ
setInterval(()=>{
  const R=OL.R,L=OL.link;
  if(R&&R.rand&&!R.game&&!R.mine&&!R.peer&&L&&L.age()>OLB_ROOM)olbRestart('相手とつながらなかったので、もう一度さがしています。');
},1000);
Object.assign(ACT,{
  olrandom(){olbStart(false)},
  olbcancel(){olbStop(true);OL.msg='';snd('tap');render()}
});
