'use strict';
/* ---------- ドラッグで召喚・アタック（2026-11-30 ユーザー「バトル中モンスターを召喚やアタックするときドラッグでできるように」）----------
   ・手札のモンスターをつまんで、光った自分の場に落とす → 召喚（入れ替え召喚も同じ）
   ・自分のモンスターをつまむと矢印が出る。光った相手に落とす → アタック（メインフェイズなら、落としたときにバトルへ進む）
   ・タップの操作はそのまま使える（少し動かしたときだけドラッグになる）。出せる場所・相手は タップのときと同じ UI.tgt で光らせる
   ・オンライン対戦も humanDo / humanAttack を通るので同じ */
const DRG={on:null,eatClick:0};
const DRG_MOVE=9;   // これだけ動いたらドラッグ（それより小さいとタップ）

// メインフェイズで、バトルへ進めばアタックできるモンスター
function drgMainReady(p,i){const m=S.pl[p].lane[i];return S.phase==='main'&&S.cur===p&&canBattle(S)&&!!m&&!fresh(S,p,i)&&!m.attacked&&m.stun!==S.turnNo}
function drgCanStart(){return UI.screen==='game'&&S&&myTurn()&&!UI.busy&&!document.querySelector('#modal.show')&&!(UI.tgt&&UI.tgt.atk==null&&!UI.tgt.drag)}

document.addEventListener('pointerdown',e=>{
  if(DRG.on||(e.pointerType==='mouse'&&e.button!==0)||!drgCanStart())return;
  const p=S.cur;
  const hw=e.target.closest('.hand .hcw[data-act="hand"]');
  if(hw){
    if(S.phase!=='main')return;
    const uid=+hw.dataset.uid,c=S.pl[p].hand.find(x=>x.uid===uid);
    if(!c||D(c).type==='t'||cardCheck(S,p,c))return;
    DRG.on={kind:'sum',uid,el:hw,x0:e.clientX,y0:e.clientY,id:e.pointerId,go:false};return;
  }
  const sl=e.target.closest('.lane [data-act="slot"]');
  if(sl&&+sl.dataset.p===p&&p===viewer()){const i=+sl.dataset.s;
    if(canAttack(S,p,i)||drgMainReady(p,i))DRG.on={kind:'atk',i,el:sl,x0:e.clientX,y0:e.clientY,id:e.pointerId,go:false};
  }
});
document.addEventListener('pointermove',e=>{
  const g=DRG.on;if(!g||e.pointerId!==g.id)return;
  if(!g.go){
    if(Math.hypot(e.clientX-g.x0,e.clientY-g.y0)<DRG_MOVE)return;
    // 手札は横に動かしたときはスクロールにまかせる（たてに動かしたときだけ場へ持っていく）
    if(g.kind==='sum'&&e.pointerType!=='mouse'&&Math.abs(e.clientX-g.x0)>Math.abs(e.clientY-g.y0)*1.3){DRG.on=null;return}
    if(!drgCanStart()){DRG.on=null;return}
    drgBegin(g,e);
  }
  if(!g.go)return;
  e.preventDefault();
  drgFollow(g,e.clientX,e.clientY);
},{passive:false});
document.addEventListener('pointerup',e=>{const g=DRG.on;if(!g||e.pointerId!==g.id)return;DRG.on=null;if(g.go)drgDrop(g,e.clientX,e.clientY)});
document.addEventListener('pointercancel',e=>{const g=DRG.on;if(!g||e.pointerId!==g.id)return;DRG.on=null;if(g.go)drgEnd(g,true)});
// ドラッグのあとの click（手札のくわしい画面・場のモンスターのタップ）は通さない
document.addEventListener('click',e=>{if(Date.now()<DRG.eatClick){e.stopPropagation();e.preventDefault()}},true);
// ドラッグ中に画面がスクロールしないように（iPhone の Safari は touch-action だけでは止まらないことがある）。
// 2026-11-30：いつも見張ると、絵をかくときの指の動きにも毎回はさまって線がおくれるので、ドラッグしているあいだだけつける
const drgNoScroll=e=>{if(DRG.on&&DRG.on.go)e.preventDefault()};

function drgBegin(g,e){
  const p=S.cur;g.go=true;UI.sheet=null;
  const r0=g.el.getBoundingClientRect();g.cx=r0.left+r0.width/2;g.cy=r0.top+r0.height/2;
  if(g.kind==='sum'){
    // つまんだカードの写し（指についてくる）。startTarget が描き直すと もとのカードが消えるので、先に測って写す
    const card=g.el.querySelector('.card'),r=(card||g.el).getBoundingClientRect(),gh=document.createElement('div');
    gh.className='drgcard';
    // 手札のカードは .hand の --hz で zoom している（05_game.css）。写しも同じ大きさにする
    if(card){const k=card.cloneNode(true),hz=parseFloat(getComputedStyle(card).zoom)||1;k.classList.remove('no','ok');k.style.zoom=hz;gh.appendChild(k)}
    g.dx=e.clientX-r.left;g.dy=e.clientY-r.top;g.gh=gh;document.body.appendChild(gh);drgFollowGhost(g,e.clientX,e.clientY);
    const c=S.pl[p].hand.find(x=>x.uid===g.uid),ss=sumSlots(S,p),prev={};
    for(const s of ss.slots){const n=previewLinks(p,c.id,s);if(n)prev[p+'-'+s]=`共鳴 ${n}`}
    startTarget(ss.rep?'入れ替え召喚：出す場所に落とす（そこのモンスターは捨て札へ。ゲージはたまらない）':`${esc(D(c).sn)}を出す場所に落とす`,ss.slots.map(s=>[p,s]),(pp,s)=>humanDo({k:'summon',uid:g.uid,s}),prev);
  }else{
    const i=g.i,ts=atkTargets(S,p,i),prev={};
    for(const t of ts)prev[(1-p)+'-'+t]=atkLabel(p,i,t);
    startTarget(`${esc(D(S.pl[p].lane[i]).sn)}のアタック：相手に落とす`,ts.map(t=>[1-p,t]),(pp,t)=>drgAttack(i,t),prev);
    UI.tgt.atk=i;
    // 矢印
    const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('class','drgarrow');
    sv.innerHTML='<path class="a0"/><path class="a1"/><path class="ah"/>';g.sv=sv;document.body.appendChild(sv);
  }
  UI.tgt.drag=true;render();document.body.classList.add('dragging');snd('tap');
  document.addEventListener('touchmove',drgNoScroll,{passive:false});
}
function drgFollowGhost(g,x,y){if(g.gh)g.gh.style.transform=`translate(${x-g.dx}px,${y-g.dy}px) rotate(-4deg)`}
function drgFollow(g,x,y){
  drgFollowGhost(g,x,y);
  if(g.sv){
    // 少し曲がった矢印（もとのモンスターのまん中 → 指）
    const sx=g.cx,sy=g.cy,mx=(sx+x)/2+(y-sy)*.12,my=(sy+y)/2-(x-sx)*.12,L=Math.hypot(x-mx,y-my)||1,ux=(x-mx)/L,uy=(y-my)/L,h=18,
      bx=x-ux*h,by=y-uy*h,d=`M${sx},${sy} Q${mx},${my} ${bx},${by}`;
    g.sv.querySelector('.a0').setAttribute('d',d);g.sv.querySelector('.a1').setAttribute('d',d);
    g.sv.querySelector('.ah').setAttribute('d',`M${x},${y} L${bx-uy*11},${by+ux*11} L${bx+uy*11},${by-ux*11} Z`);
  }
  // 落とせる所の上にいれば強く光らせる
  const t=drgSlotAt(x,y),k=t&&UI.tgt&&UI.tgt.valid.has(t.dataset.p+'-'+t.dataset.s)?t:null;
  if(g.hov!==k){if(g.hov)g.hov.classList.remove('dhov');if(k)k.classList.add('dhov');g.hov=k}
  // 描き直されたときは光らせなおす
  if(k&&!k.isConnected)g.hov=null;
}
function drgSlotAt(x,y){const el=document.elementFromPoint(x,y);return el&&el.closest?el.closest('[data-act="slot"]'):null}
function drgDrop(g,x,y){
  const t=drgSlotAt(x,y),T=UI.tgt,key=t?t.dataset.p+'-'+t.dataset.s:'';
  drgEnd(g,false);
  if(T&&T.drag&&T.valid.has(key)){UI.tgt=null;snd('tap');T.cb(+t.dataset.p,+t.dataset.s);return}
  if(UI.tgt&&UI.tgt.drag){UI.tgt=null;render()}   // 落とせない所：やめる
}
function drgEnd(g,cancel){
  DRG.eatClick=Date.now()+350;
  if(g.gh)g.gh.remove();if(g.sv)g.sv.remove();if(g.hov)g.hov.classList.remove('dhov');
  document.body.classList.remove('dragging');document.removeEventListener('touchmove',drgNoScroll,{passive:false});
  if(cancel&&UI.tgt&&UI.tgt.drag){UI.tgt=null;render()}
}
// アタック：メインフェイズなら先にバトルへ（ACT.gobattle と同じ）
function drgAttack(i,t){
  if(!myTurn())return;
  if(S.phase==='main'){if(!canBattle(S))return;
    if(UI.mode==='net'){if(!olDo({k:'battle'}))return}else{S.phase='battle';lg(S,'バトルフェイズ',S.cur);snd('battle')}}
  // オンラインはバトルへ進む手が盤面に入るまで少し待つことがある
  const mySt=S,go=n=>{if(S!==mySt||S.winner!=null)return;if(myTurn()&&canAttack(S,S.cur,i))humanAttack(i,t);else if(n>0)setTimeout(()=>go(n-1),100);else render()};
  go(UI.mode==='net'?20:0);
}
