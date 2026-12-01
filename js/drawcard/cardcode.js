'use strict';
/* ---- カードのコード（2026-11-24 ユーザー指示）----
   作ったカードに8文字のコード（例 K7Q2-M9XA）をつけ、ほかの人がそのコードでカードをもらえるようにする。
   ・カードの中身はオンライン対戦と同じ形（olPack）。コードから作った鍵で暗号化（AES-GCM）し、宛先の名前もコードから作る
   ・オンライン対戦と同じ公開中継3つに「置いておく」（MQTT の retain。relay.js の pub(…,keep)）
   ・もらう人は同じ宛先から受け取り、olUnpack で1項目ずつ確かめてから自分のカード（MY）に入れる
   中継は他人のサーバーなので、置いたものが消えることがある。作った人が「コード」をひらくたびに同じコードで置きなおす。
   カードを消したら、自分が作ったコードの置き場所も消す（もらったカードを消しても、作った人のコードは消さない） */
const CC_ABC='23456789ABCDEFGHJKMNPQRSTUVWXYZ';   // まぎらわしい 0 O 1 I L はつかわない
const CC_WAIT=10000;                               // 中継の返事を待つ時間
const ccShow=c=>c.slice(0,4)+'-'+c.slice(4);
function ccNew(){let s='';for(let i=0;i<8;i++)s+=CC_ABC[olPick(CC_ABC.length)];return s}
// 入力をそろえる（全角・小文字・ハイフンやすきま）。正しくなければ ''
function ccNorm(s){
  s=String(s||'').normalize('NFKC').toUpperCase().replace(/[\s\-‐－ー_・.]/g,'');
  return new RegExp(`^[${CC_ABC}]{8}$`).test(s)?s:'';
}
// コード → 鍵と宛先（同じコードならだれが作っても同じ）
async function ccKeys(code){
  const base=await crypto.subtle.importKey('raw',OL_ENC.encode(code),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:OL_ENC.encode('card-code-v1'),iterations:150000},base,512));
  return{key:await crypto.subtle.importKey('raw',bits.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),topic:olHex(bits.slice(32,48))+'/c'};
}
const CC_AAD=OL_ENC.encode('card-code');
// 中継3つにつないで fn(つながった中継, 届いた中身) を呼ぶ。done() で全部切る
function ccOpen(topic,onUp,onData){
  const L=[],seen=new Set();
  OL_RELAYS.forEach((u,i)=>{L[i]=olMqtt(u,topic,b=>onData(i,b),()=>{if(L[i]&&L[i].up()&&!seen.has(i)){seen.add(i);onUp(i,L[i])}})});
  const t=setInterval(()=>{const now=Date.now();for(const l of L)l.check(now)},1000);
  return()=>{clearInterval(t);for(const l of L)l.close()};
}
const ccSame=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
// 置く。返り値は置けた中継の数（自分あての返事で、中継が受け取ったことを確かめる）
async function ccPut(code,json){
  const{key,topic}=await ccKeys(code);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const enc=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:CC_AAD},key,OL_ENC.encode(json)));
  const msg=new Uint8Array(12+enc.length);msg.set(iv);msg.set(enc,12);
  return new Promise(res=>{
    const ok=new Set();let end=null,grace=null;
    const fin=()=>{if(!end)return;clearTimeout(tm);clearTimeout(grace);const e=end;end=null;setTimeout(e,300);ccPut.last=[...ok];res(ok.size)};
    // 1か所に置けたら、ほかはあと少しだけ待つ（返事をしない中継を最後まで待たない）
    end=ccOpen(topic,(i,l)=>l.pub(topic,msg,true),(i,b)=>{if(ccSame(b,msg)){ok.add(i);if(ok.size===OL_RELAYS.length)fin();else if(!grace)grace=setTimeout(fin,2500)}});
    const tm=setTimeout(fin,CC_WAIT);
  });
}
// 受け取る。返り値は中身の文字列（なければ null）
async function ccGet(code){
  const{key,topic}=await ccKeys(code);
  return new Promise(res=>{
    let end=null,got=false;
    const fin=v=>{if(!end)return;clearTimeout(tm);const e=end;end=null;e();res(v)};
    end=ccOpen(topic,()=>{},async(i,b)=>{
      if(got||b.length<29||b.length>OL_PACKET)return;
      try{const t=OL_DEC.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:CC_AAD},key,b.slice(12)));got=true;fin(t)}
      catch(e){}   // 鍵がちがう・こわれている
    });
    const tm=setTimeout(()=>fin(null),CC_WAIT);
  });
}
// 置いたものを消す（空の中身で置く）。待たずに裏で
async function ccDrop(code){
  const{topic}=await ccKeys(code);
  const end=ccOpen(topic,(i,l)=>l.pub(topic,new Uint8Array(0),true),()=>{});
  setTimeout(end,6000);
}

/* ---- 画面 ---- */
function ccBox(html){const el=$('#modal');el.className='show';el.innerHTML=`<div class="mbox share ccbox">${html}</div>`;return el}
function ccClose(){const el=$('#modal');el.className='';el.innerHTML='';el.onclick=null}
// 作ったカードのコードを出す（なければ作る）。ひらくたびに中継へ置きなおす
async function ccShareCard(d){
  const j=olPack(d.id);
  if(!j||!olUnpack(j)){await modal('<h3>このカードはコードにできません</h3><p class="sub">前の版で作ったカードで、今のルールに合わない数字になっています。</p>',[['OK','x','pri']]);return}
  if(!d.code){d.code=ccNew();rkSave()}
  const el=ccBox(`<h3>カードのコード</h3>
    <div class="dbig ccard">${cardHTML(d.id,{cls:'big'})}</div>
    <div class="ccode" id="ccode">${ccShow(d.code)}</div>
    <p class="shmsg" id="ccmsg">コードでもらえるように、中継に置いています…</p>
    <div class="mbtns"><button class="btn" data-cc="copy">コードをコピー</button><button class="btn pri" data-cc="x">とじる</button></div>`);
  snd('open');
  const msg=t=>{const m=$('#ccmsg');if(m)m.innerHTML=t};
  el.onclick=async e=>{
    const b=e.target.closest('[data-cc]');if(!b)return;snd('tap');
    if(b.dataset.cc==='x'){ccClose();return}
    try{await navigator.clipboard.writeText(ccShow(d.code));b.textContent='コピーしました'}
    catch(err){b.textContent='コードを長押しでコピー'}
  };
  const n=await ccPut(d.code,JSON.stringify({v:1,c:j}));
  if(!$('#ccode'))return;
  msg(n?`このコードを教えると、相手はタイトルの「作ったカード」→「コードで読みこむ」から、このカードをもらえます。<br><small>公開の中継（${n}か所）に、コードで鍵をかけて置きました。中継は他人のサーバーなので、しばらくすると消えることがあります。そのときはここをもう一度ひらくと置きなおします。</small>`
    :'中継に置けませんでした。ネットにつながっているか確かめて、もう一度ひらいてください。');
}
// コードを入れてカードをもらう
function ccImport(){
  const el=ccBox(`<h3>コードで読みこむ</h3>
    <p class="sub">友だちから教えてもらった8文字のコードを入れると、そのカードがもらえます。</p>
    <input class="ccin" id="ccin" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="例：K7Q2-M9XA" aria-label="カードのコード">
    <p class="shmsg" id="ccmsg"></p>
    <div class="mbtns"><button class="btn ghost" data-cc="x">やめる</button><button class="btn pri" data-cc="go">読みこむ</button></div>`);
  snd('open');
  const inp=$('#ccin'),msg=t=>{const m=$('#ccmsg');if(m)m.innerHTML=t};
  let busy=false,temp=null;
  const drop=()=>{if(temp){rkUnregister(temp.id);rkCssSync();temp=null}};
  async function go(){
    if(busy)return;const code=ccNorm(inp.value);
    if(!code){msg('コードは「K7Q2-M9XA」のような8文字です（0・O・1・I・L は使いません）。');return}
    busy=true;const gb=el.querySelector('[data-cc="go"]');gb.disabled=true;gb.textContent='さがしています…';msg('中継からカードをさがしています（10秒ほど）…');
    const t=await ccGet(code);
    busy=false;if(!$('#ccin'))return;gb.disabled=false;gb.textContent='読みこむ';
    if(t==null){msg('見つかりませんでした。コードがちがうか、置いたカードが消えています。作った人に、そのカードの「コード」をもう一度ひらいてもらってください。');return}
    let w=null;try{w=JSON.parse(t)}catch(e){}
    const u=w&&typeof w.c==='string'?olUnpack(w.c):null;
    if(!u||!u.d){msg('読みこめないカードでした（ゲームの版がちがうのかもしれません）。');return}
    const id='g'+u.id.slice(1);
    if(MY.some(x=>x.id===id||x.code===code)){msg('このカードはもう持っています。');return}
    temp=Object.assign(u.d,{id,code,gift:1,nv:4,stv:2});
    rkRegister(temp);rkCssSync();snd('reveal');
    el.innerHTML=`<div class="mbox share ccbox"><h3>このカードをもらいますか？</h3><div style="margin-top:10px">${detailHTML(id,null)}</div>
      <div class="mbtns"><button class="btn ghost" data-cc="x">やめる</button><button class="btn pri" data-cc="take">もらう</button></div></div>`;
  }
  el.onclick=async e=>{
    const b=e.target.closest('[data-cc]');if(!b)return;snd('tap');
    if(b.dataset.cc==='x'){drop();ccClose();return}
    if(b.dataset.cc==='go'){go();return}
    if(b.dataset.cc==='take'&&temp){
      const d=temp;temp=null;MY.push(d);
      if(!rkSave()){MY.pop();rkUnregister(d.id);rkCssSync();ccClose();await modal('<h3>保存できませんでした</h3><p class="sub">ブラウザの保存領域がいっぱいか、保存が止められています。古いカードを消すと入るかもしれません。</p>',[['OK','x','pri']]);return}
      snd('save');rkSyncDeck();ccClose();UI.screen='atelier';render();
    }
  };
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
  setTimeout(()=>inp.focus(),50);
}
