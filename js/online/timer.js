'use strict';
/* ---- オンラインの持ち時間（2026-12-01 ユーザー「オンラインの持ち時間」）----
   ランダムマッチで相手が止まると ずっと待つことになるので、決めることごとに持ち時間をつける。
   ・自分のターン90秒、ガード・かばうの返事20秒、最初の手札の引き直し30秒（OLT_SEC）
   ・ターンの時計は、相手がガードを考えているあいだは止まり、もどったら続きから
   ・時間切れは 自分の端末が自分で手を打つ（ターンを終える・ガードしない・引き直さない）。
     手を決めるのはいつも その人だけ という今の通信の決まり（session.js）を変えないため。相手の時計は表示するだけ
     （相手の端末が止まった・切れたときは、今までどおり「通信が切れています」→ 勝敗なしでぬけられる）
   ・ターンの時間切れが OLT_AFK 回つづくと 降参する（席をはなれた人を待たせつづけない）
   ・表示：画面の上のまん中に小さく「のこり 45秒」。10秒を切ると赤くなる（12_online.css の #oltimer） */
const OLT_SEC={turn:90,guard:20,mull:30},OLT_AFK=3;   // 秒（テストのときは小さくする）
const OLT={key:'',left:0,last:0,afk:0,saved:null,fired:'',expiring:false,el:null};
// いま、だれが何を決める番か → {key, who:'me'|'op', sec}。決めることがなければ null
function oltNow(){
  const M=OL.M;if(!M||!OL.R||OL.R.bad||!S||S.winner!=null||UI.mode!=='net'||UI.screen!=='game')return null;
  const me=M.seat,ops=OL.R.game?OL.R.game.ops.length:0;
  if(S.phase==='setup'){
    if(!M.mull[me])return{key:'m',who:'me',sec:OLT_SEC.mull};
    if(!M.mull[1-me])return{key:'m',who:'op',sec:OLT_SEC.mull};
    return null;
  }
  if(M.pend)return{key:'g'+ops,who:M.pend.p===me?'op':'me',sec:OLT_SEC.guard};
  return{key:'t'+S.turnNo,who:S.cur===me?'me':'op',sec:OLT_SEC.turn};
}
function oltTick(){
  const now=Date.now(),dt=OLT.last?Math.min(5000,now-OLT.last):0;OLT.last=now;
  const n=oltNow();
  if(!n){oltShow(null);OLT.key='';if(!OL.M)OLT.afk=0;return}
  const k=n.who+n.key;
  if(k!==OLT.key){
    if(OLT.key[1]==='t')OLT.saved={key:OLT.key,left:OLT.left};   // ターンの のこり（ガードの返事のあと続きから）
    OLT.left=n.key[0]==='t'&&OLT.saved&&OLT.saved.key===k?OLT.saved.left:n.sec*1000;
    OLT.key=k;
  }else OLT.left-=dt;
  oltShow(n);
  if(n.who==='me'&&OLT.left<=0&&OLT.fired!==k){OLT.fired=k;oltExpire(n)}
}
// 時間切れ：自分の手を打つ
function oltExpire(n){
  const M=OL.M;if(!M)return;
  OLT.expiring=true;
  try{
    olCloseModal();UI.sheet=UI.tgt=null;UI.atk=[];OL.q=[];clearTimeout(OL.qT);OL.qT=null;
    if(n.key==='m'){olDo({k:'mull',u:[]});return}
    if(n.key[0]==='g'){olDo({k:'guard',y:false,c:null});return}
    // ターン：手札が多ければ、多い分を うしろから捨てて終える
    OLT.afk++;
    if(OLT.afk>=OLT_AFK){olDo({k:'quit'});oltToast('時間切れが'+OLT_AFK+'回つづいたので、降参になりました');return}
    const pl=S.pl[M.seat],x=pl.hand.length-HANDMAX,u=x>0?pl.hand.slice(-x).map(c=>c.uid):[];
    if(!olDo({k:'end',u}))render();
    oltToast(OLT_AFK-OLT.afk===1?'時間切れでターンを終えました。次も時間切れだと降参になります':'時間切れでターンを終えました');
  }finally{OLT.expiring=false}
}
// まん中の帯の「第〇ターン」の下（render.js の #oltm）に出す。帯がアタックの相手えらびなどで別の形のときは、画面の上に浮かべる
function oltShow(n){
  OLT.shown=n;
  let fl=OLT.el;
  if(!fl){fl=OLT.el=document.createElement('div');fl.id='oltimer';fl.setAttribute('role','timer');fl.hidden=true;document.body.appendChild(fl)}
  const slot=document.getElementById('oltm');
  const put=(el,on,txt,c)=>{if(el.hidden===on)el.hidden=!on;if(!on)return;if(el.textContent!==txt)el.textContent=txt;if(el.className!==c)el.className=c};
  if(!n){put(fl,false);if(slot)put(slot,false);return}
  const s=Math.max(0,Math.ceil(OLT.left/1000)),txt=(n.who==='me'?'のこり ':'相手 ')+s+'秒',c=(n.who==='me'?'me':'op')+(s<=10?' low':'');
  if(slot){put(slot,true,txt,'oltm '+c);put(fl,false)}else put(fl,true,txt,c);
}
function oltToast(msg){
  const t=document.createElement('div');t.className='olttoast';t.textContent=msg;document.body.appendChild(t);
  setTimeout(()=>t.remove(),3500);
}
setInterval(oltTick,250);
// 描きなおすと帯も作りなおされるので、すぐ入れなおす
if(typeof render==='function'){const oltRender0=render;render=function(){oltRender0.apply(this,arguments);try{if(OLT.shown!==undefined)oltShow(oltNow()&&OLT.shown)}catch(e){}}}
// 自分で手を打ったら「席をはなれていない」ので数えなおす（時間切れで打った手はのぞく）
if(typeof olDo==='function'){const oltDo0=olDo;olDo=function(m){const r=oltDo0.apply(this,arguments);if(r&&m&&m.k!=='quit'&&!OLT.expiring)OLT.afk=0;return r}}
