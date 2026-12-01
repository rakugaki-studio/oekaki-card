'use strict';
/* =========================================================
   みんなのランキング表（2026-11-30 ユーザー「みんなとくらべるランキング表も作って」）
   サーバーはなし。公開中継（OL_RELAYS）の「置いておける伝言」（MQTT の retain）を使う。
     ・のせる人は 宛先 <OL_LB_ROOT>/<自分の印> に {v,id,n:名前,r:レート,w,l,d,t:時刻} を置く（レート rate.js）
     ・ランキングを開いた人は <OL_LB_ROOT>/+ を読み、置いてある伝言を全部集めて並べる
   ・のせるかどうかは自分で決める（最初はのせない）。やめると空の伝言を置いて消す
   ・うその点数を置かれるのは防げない（サーバーがないため）。おかしな数字・悪いことばの名前ははじく。30日更新のない人は出さない
   ========================================================= */
const OL_LB_KEY='tr_ol_lb',OL_LB_DAYS=30,OL_LB_SHOW=50;
const OL_LB={on:false,links:[],list:new Map(),t0:0,tick:null,root:''};
let olLbRootP=null;
function olLbRoot(){
  if(!olLbRootP)olLbRootP=crypto.subtle.digest('SHA-256',OL_ENC.encode('ranking-v1|oekaki-card-battle')).then(h=>olHex(new Uint8Array(h).slice(0,16)));
  return olLbRootP;
}
function olLbMe(){
  let o=null;try{o=JSON.parse(localStorage.getItem(OL_LB_KEY)||'null')}catch(e){}
  if(!o||!/^[0-9a-f]{16}$/.test(o.id||'')){o={id:olRand(8),on:false};olLbSave(o)}   // 印は作ったらすぐ保存（呼ぶたびにちがう印にならないように）
  return o;
}
function olLbSave(o){try{localStorage.setItem(OL_LB_KEY,JSON.stringify(o))}catch(e){}}
function olLbEntry(){const me=olLbMe(),r=olRateGet();return{v:1,id:me.id,n:olClean(OL.name||'',10)||'プレイヤー',r:r.r,w:r.w,l:r.l,d:r.d,t:Date.now()}}
// 届いた伝言を確かめる（おかしな数字ははじく）
function olLbOK(e){
  return e&&e.v===1&&/^[0-9a-f]{16}$/.test(e.id)&&typeof e.n==='string'&&olInt(e.r,0,4000)&&olInt(e.w,0,100000)&&olInt(e.l,0,100000)&&olInt(e.d||0,0,100000)
    &&Number.isFinite(e.t)&&e.t<=Date.now()+86400000&&Date.now()-e.t<=OL_LB_DAYS*86400000
    &&Math.abs(e.r-OL_RATE0)<=40*(e.w+e.l+(e.d||0))+40;   // 試合の数のわりにレートが離れすぎている伝言は出さない
}
function olLbRecv(bytes){
  if(!bytes.length||bytes.length>2000)return;
  let e;try{e=JSON.parse(OL_DEC.decode(bytes))}catch(x){return}
  if(e&&e.v===1&&e.del===1&&/^[0-9a-f]{16}$/.test(e.id)){if(OL_LB.list.delete(e.id))olLbDraw();return}   // のせるのをやめた人（いま開いている表からも消す）
  if(!olLbOK(e))return;
  const o=OL_LB.list.get(e.id);if(o&&o.t>=e.t)return;
  OL_LB.list.set(e.id,{id:e.id,n:olClean(e.n,10)||'プレイヤー',r:e.r,w:e.w,l:e.l,d:e.d||0,t:e.t});
  olLbDraw();
}
// 中継につなぐ（ランキングを見る・自分を置く）
async function olLbOpen(){
  if(OL_LB.links.length)return;
  OL_LB.root=await olLbRoot();OL_LB.t0=Date.now();
  OL_LB.links=OL_RELAYS.map(u=>olMqtt(u,OL_LB.root+'/+',olLbRecv,()=>{olLbDraw();olLbPushIfOn()}));
}
function olLbClose(){const ls=OL_LB.links;OL_LB.links=[];setTimeout(()=>{for(const l of ls)l.close()},900)}
// 自分を置く（のせているときだけ）。空の伝言で消す
let olLbPushed=0;
function olLbPushIfOn(){const me=olLbMe();if(me.on&&Date.now()-olLbPushed>3000)olLbPut(olLbEntry());else if(!me.on&&me.del&&olLbPut(null)){me.del=false;olLbSave(me)}}   // del：やめたのにまだ消せていない
function olLbPut(entry){
  const me=olLbMe(),b=entry?OL_ENC.encode(JSON.stringify(entry)):new Uint8Array(0);let n=0;
  const tomb=entry?null:OL_ENC.encode(JSON.stringify({v:1,id:me.id,del:1}));
  for(const l of OL_LB.links)if(l.up()){l.pub(OL_LB.root+'/'+me.id,b,true);if(tomb)l.pub(OL_LB.root+'/'+me.id,tomb,false);n++}   // 置いてある伝言を空にして消し、開いている人には「消しました」を送る
  if(n){olLbPushed=Date.now();if(entry)olLbRecv(b);else OL_LB.list.delete(me.id)}
  return n;
}
// ランダムマッチが終わったら（rate.js の olRateEnd のあと）：のせていれば置きなおす。つないでいなければ少しだけつなぐ
async function olLbAfterGame(){
  if(!olLbMe().on)return;
  const opened=!OL_LB.links.length;if(opened)await olLbOpen();
  for(let i=0;i<20&&!olLbPut(olLbEntry());i++)await sleep(400);
  if(opened&&!OL_LB.on)olLbClose();
}

/* ---- 画面（オンライン対戦の入口の「みんなのランキング」）---- */
function olLbHTML(){
  const me=olLbMe(),mine=olRateGet();
  return`<div class="deckscr olroom ollb">
    <h2>みんなのランキング</h2>
    <p class="sub olhow">ランダムマッチのレートの順です。「自分ものせる」にした人だけが出ます。</p>
    <div class="olcard ollbme"><div>${olRateBadge(mine.r)}<b>${esc(olClean(OL.name||'',10)||'プレイヤー')}</b> <span class="rv">${mine.r}</span></div>
      <button class="btn ${me.on?'':'pri'}" data-act="ollbtoggle">${me.on?'のせるのをやめる':'自分ものせる'}</button>
      <p class="sub">${me.on?'名前とレート・勝敗が、このゲームを遊んでいるだれにでも見えています。':'のせると、名前（オンライン対戦の名前）とレート・勝敗が、だれにでも見えるようになります。本当の名前は書かないでね。'}</p></div>
    <p class="olstate" id="ollbst" role="status">${olLbState()}</p>
    <ol class="ollist" id="ollist">${olLbRows()}</ol>
    <div class="go"><button class="btn ghost" data-act="ollbback">もどる</button></div>
  </div>`;
}
function olLbState(){
  if(!OL_LB.links.length)return'準備しています…';
  if(!OL_LB.links.some(l=>l.up()))return Date.now()-OL_LB.t0>15000?'中継につながりません。ほかのWi-Fiやモバイル回線にすると、つながることがあります。':'中継につないでいます…';
  return OL_LB.list.size?`${OL_LB.list.size}人`:(Date.now()-OL_LB.t0<5000?'読みこんでいます…':'まだだれものせていません');
}
function olLbRows(){
  const me=olLbMe().id,L=[...OL_LB.list.values()].sort((a,b)=>b.r-a.r||b.w-a.w||a.t-b.t).slice(0,OL_LB_SHOW);
  return L.map((e,i)=>{const nm=typeof rkBadName==='function'&&rkBadName(e.n)?'（名前をかくしました）':e.n;
    return`<li class="${e.id===me?'me':''}"><span class="no">${i+1}</span>${olRateBadge(e.r)}<span class="nm">${esc(nm)}</span><b>${e.r}</b><small>${e.w}勝${e.l}敗</small></li>`}).join('');
}
function olLbDraw(){
  if(!OL_LB.on)return;
  const s=document.getElementById('ollbst'),l=document.getElementById('ollist');
  if(s){const t=olLbState();if(s.textContent!==t)s.textContent=t}
  if(l){const h=olLbRows();if(l.innerHTML!==h)l.innerHTML=h}
}
Object.assign(ACT,{
  async ollb(){OL.name=olClean(OL.name,10);try{localStorage.setItem('tr_ol_name',OL.name)}catch(e){}
    OL_LB.on=true;snd('tap');render();await olLbOpen();clearInterval(OL_LB.tick);OL_LB.tick=setInterval(olLbDraw,1000);olLbDraw()},
  ollbback(){OL_LB.on=false;clearInterval(OL_LB.tick);olLbClose();snd('tap');render()},
  ollbtoggle(){
    const me=olLbMe();me.on=!me.on;snd('tap');
    if(me.on){me.del=false;olLbPut(olLbEntry())}else me.del=!olLbPut(null);   // やめたら空の伝言で消す（つながっていなければ、つながったときに消す）
    olLbSave(me);
    const y=$('.deckscr')?$('.deckscr').scrollTop:0;render();const d=$('.deckscr');if(d)d.scrollTop=y;
  }
});
