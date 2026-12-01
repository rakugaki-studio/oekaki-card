'use strict';
/* ---------- 演出 ---------- */
function flush(){
  render();playFx();resoFx();
  if(UI.mode==='net'){olPump();return}   // たずねごと・結果は js/online/screens.js
  if(S&&S.winner!=null&&!UI.resultShown)showResult();
}
/* ---- 共鳴の演出：前の盤面とくらべて、新しくつながった印だけ光らせる ---- */
function resoState(){return[0,1].map(p=>{const f=laneInfo(S,p),l=S.pl[p].lane;return{k:f.k.slice(),full:f.full,u:l.map(m=>m?m.uid:0)}})}
function resoFx(){
  if(!S)return;
  const now=resoState(),prev=UI.reso&&UI.reso.S===S?UI.reso.st:null;UI.reso={S,st:now};
  if(!prev||UI.screen!=='game')return;
  let dl=380;
  for(const p of[0,1]){
    const a=prev[p],b=now[p];
    const fresh=[0,1].filter(j=>b.k[j]&&!(a.k[j]&&a.u[j]===b.u[j]&&a.u[j+1]===b.u[j+1]));
    if(b.full&&fresh.length&&!(a.full&&a.u.join()===b.u.join())){setTimeout(()=>resoFull(p),dl);dl+=900;continue}
    for(const j of fresh){setTimeout(()=>resoLink(p,j),dl);dl+=650}
  }
}
function resoBurst(el,txt,big){
  if(!el)return;const r=el.getBoundingClientRect(),n=big?18:12,R0=big?54:30,R1=big?100:52;
  let lines='';
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2+(i%2?.12:0),r0=R0+(i%3)*4,r1=R1-(i%2)*10,c=Math.cos(a),s=Math.sin(a),o=R1+8;
    lines+=`<path d="M${(o+c*r0).toFixed(1)} ${(o+s*r0).toFixed(1)}L${(o+c*r1).toFixed(1)} ${(o+s*r1).toFixed(1)}" stroke="${i%3?'#3b342c':'#f0b53f'}" stroke-width="${i%3?2.4:4}"/>`}
  const sz=(R1+8)*2,b=document.createElement('div');b.className='rburst'+(big?' big':'');
  b.style.left=(r.left+r.width/2)+'px';b.style.top=(r.top+r.height/2)+'px';b.style.width=b.style.height=sz+'px';
  b.innerHTML=`<svg viewBox="0 0 ${sz} ${sz}" fill="none" stroke-linecap="round">${lines}</svg><b>${txt}</b>`;
  document.body.appendChild(b);setTimeout(()=>b.remove(),1500);
}
function resoLink(p,j){
  const c=document.querySelector(`.conn[data-p="${p}"][data-j="${j}"]`);if(!c)return;
  anim(c,'cflash');anim(slotEl(p,j),'rglow');anim(slotEl(p,j+1),'rglow');
  resoBurst(c,'共鳴！',false);snd('reso');
}
function resoFull(p){
  const mid=slotEl(p,1);if(!mid)return;
  anim(mid.closest('.lane'),'lflash');
  document.querySelectorAll(`.conn[data-p="${p}"]`).forEach(c=>anim(c,'cflash'));
  [0,1,2].forEach((s,k)=>setTimeout(()=>anim(slotEl(p,s),'rglow'),k*140));
  resoBurst(mid,'フルレゾナンス！',true);snd('full');
}
function playFx(){
  if(!S)return;const evs=S.ev.splice(0);let dl=0;
  // アタックの線（aim）がとどいてから当たりの音・絵を出す
  for(const e of evs){setTimeout(()=>fx1(e),dl);dl+=e.t==='banner'?260:e.t==='aim'?240:80}
  if(evs.length)setTimeout(()=>{FXI.atk=null},dl);   // この動きのぶんが終わったら、アタックの属性を忘れる
}
/* ---- 2026-11-29 バトルの演出を足す：属性ごとのアタックの線・当たったときの絵、紙がやぶれる撃破、
   回復の＋、バリアの輪、大きなダメージで画面がゆれる。どれもえんぴつ・紙の絵（光るネオンにはしない） ---- */
const FXI={atk:null};   // いまのアタック {p:アタックした側, el:その属性, tel:受けた側の属性}（反撃の当たりは受けた側の属性）
const FXC={fire:'#a3432b',water:'#2e6386',thunder:'#a07816',forest:'#4a7236',light:'#ae9447',dark:'#56406e'};
const FX_INK='#3b342c';
const fxRm=(el,ms)=>setTimeout(()=>el.remove(),ms);
const fxRnd=(a,b)=>a+Math.random()*(b-a);
function fxCenter(el){const r=el.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r]}
function fxReduced(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(_){return false}}
// アタックの線：アタックしたカードから相手（カード・いなければライフ）へ、えんぴつで2本かさねてひく
function fxTrail(from,to,el){
  if(!from||!to||fxReduced())return;
  const[x1,y1]=fxCenter(from),[x2,y2]=fxCenter(to),dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy)||1,bend=Math.min(60,L*.22)*(Math.random()<.5?-1:1);
  const mx=(x1+x2)/2-dy/L*bend,my=(y1+y2)/2+dx/L*bend,c=FXC[el]||FX_INK;
  const path=(o,w,col,op)=>`<path d="M${x1+o} ${y1-o}Q${mx+o*2} ${my} ${x2-o} ${y2+o}" stroke="${col}" stroke-width="${w}" opacity="${op}" pathLength="100"/>`;
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','etrail');
  s.innerHTML=path(0,7,c,.75)+path(2.5,2,FX_INK,.85)+path(-3,1.4,FX_INK,.5);
  document.body.appendChild(s);fxRm(s,700);
}
// 当たったところの絵（属性ごと）。big：大きなダメージ
function fxBurst(target,el,big){
  if(!target||fxReduced())return;const[cx,cy]=fxCenter(target),R=big?70:52,c=FXC[el]||FX_INK,o=R+12,sz=o*2;
  const P=(a,r)=>[(o+Math.cos(a)*r).toFixed(1),(o+Math.sin(a)*r).toFixed(1)];
  let g='';const n=el==='thunder'?5:el==='dark'?1:8,rot=Math.random()*6;
  for(let k=0;k<n;k++){const a=rot+k/n*Math.PI*2+fxRnd(-.15,.15);
    if(el==='fire'){   // ほのお：外へのびる火の舌
      const w=.26,[bx,by]=P(a-w,R*.32),[cx2,cy2]=P(a+w,R*.32),[tx,ty]=P(a+fxRnd(-.12,.12),R*fxRnd(.8,1)),[q1x,q1y]=P(a-w*.9,R*.7),[q2x,q2y]=P(a+w*.9,R*.62);
      g+=`<path d="M${bx} ${by}Q${q1x} ${q1y} ${tx} ${ty}Q${q2x} ${q2y} ${cx2} ${cy2}Z" fill="${k%2?c:'#d9873a'}" fill-opacity=".85" stroke="${FX_INK}" stroke-width="1.6"/>`}
    else if(el==='water'){   // 水：とびちるしずく
      const[x,y]=P(a,R*fxRnd(.5,.92)),s2=fxRnd(5,8).toFixed(1),tl=(s2*2.4).toFixed(1);   // しっぽを真ん中に向けたしずく
      g+=`<path transform="translate(${x} ${y}) rotate(${(a*57.3).toFixed(0)})" d="M-${tl} 0C-${s2} -${s2*.9} ${s2} -${s2*1.15} ${s2} 0C${s2} ${s2*1.15} -${s2} ${s2*.9} -${tl} 0Z" fill="${k%2?c:'#6f9fc0'}" fill-opacity=".85" stroke="${FX_INK}" stroke-width="1.3"/>`;
      if(k%3===0){const[a1x,a1y]=P(a-.35,R*.4),[a2x,a2y]=P(a+.35,R*.4),[qx,qy]=P(a,R*.62);g+=`<path d="M${a1x} ${a1y}Q${qx} ${qy} ${a2x} ${a2y}" stroke="${c}" stroke-width="3"/>`}}
    else if(el==='thunder'){   // かみなり：ぎざぎざの線
      let d='',r=R*.25;const pts=[];for(let j=0;j<5;j++){pts.push(P(a+(j%2?.18:-.18)*(j?1:0),r));r+=R*.18}
      d='M'+pts.map(p=>p.join(' ')).join('L');g+=`<path d="${d}" stroke="${c}" stroke-width="5"/><path d="${d}" stroke="${FX_INK}" stroke-width="1.6"/>`}
    else if(el==='forest'){   // 森：まいちる葉っぱ
      const[x,y]=P(a,R*fxRnd(.45,.95)),l=fxRnd(9,13),rt=fxRnd(0,360);
      g+=`<g transform="translate(${x} ${y}) rotate(${rt.toFixed(0)})"><path d="M${-l} 0Q0 ${-l*.75} ${l} 0Q0 ${l*.75} ${-l} 0Z" fill="${k%2?c:'#7a9a45'}" fill-opacity=".85" stroke="${FX_INK}" stroke-width="1.3"/><path d="M${-l} 0L${l*.7} 0" stroke="${FX_INK}" stroke-width="1"/></g>`}
    else if(el==='light'){   // 光：きらきらの星（4つかど）
      const[x,y]=P(a,R*fxRnd(.4,.92)),s2=fxRnd(6,10)*(k%3?1:1.5);
      g+=`<path d="M${x} ${(+y-s2).toFixed(1)}Q${x} ${y} ${(+x+s2).toFixed(1)} ${y}Q${x} ${y} ${x} ${(+y+s2).toFixed(1)}Q${x} ${y} ${(+x-s2).toFixed(1)} ${y}Q${x} ${y} ${x} ${(+y-s2).toFixed(1)}Z" fill="#f0c25a" stroke="${FX_INK}" stroke-width="1.2"/>`;
      const[r1x,r1y]=P(a+.3,R*.3),[r2x,r2y]=P(a+.3,R*.55);g+=`<path d="M${r1x} ${r1y}L${r2x} ${r2y}" stroke="${c}" stroke-width="2.2"/>`}
    else if(el==='dark'){   // 闇：うずまき
      let d='';for(let j=0;j<=44;j++){const t=j/44,aa=rot+t*Math.PI*4.2,[x,y]=P(aa,R*(.08+t*.85));d+=(j?'L':'M')+x+' '+y}
      g+=`<path d="${d}" stroke="${c}" stroke-width="6" opacity=".8"/><path d="${d}" stroke="${FX_INK}" stroke-width="1.6"/>`}
    else{   // 属性なし：えんぴつの集中線
      const[x1,y1]=P(a,R*.4),[x2,y2]=P(a,R*.95);g+=`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${FX_INK}" stroke-width="${k%2?2:3.4}"/>`}
  }
  const b=document.createElement('div');b.className='ebur'+(el==='dark'?' spin':'');
  b.style.left=cx+'px';b.style.top=cy+'px';b.style.width=b.style.height=sz+'px';
  b.innerHTML=`<svg viewBox="0 0 ${sz} ${sz}" fill="none" stroke-linecap="round" stroke-linejoin="round">${g}</svg>`;
  document.body.appendChild(b);fxRm(b,900);
}
// 撃破：カードが紙きれになって飛びちる
function fxScraps(target){
  if(!target||fxReduced())return;const[cx,cy,r]=fxCenter(target);
  for(let k=0;k<9;k++){
    // 外側（ふちの影）と内側（やぶれた形）に分ける：clip-path をかけた物には、ふちの線がつけられないため
    const d=document.createElement('i');d.className='scrap';
    const w=fxRnd(16,28),h=fxRnd(13,22),pts=[[0,fxRnd(0,30)],[fxRnd(40,70),0],[100,fxRnd(10,50)],[fxRnd(70,100),100],[fxRnd(0,40),fxRnd(70,100)]];
    d.style.cssText=`left:${cx+fxRnd(-r.width/3,r.width/3)}px;top:${cy+fxRnd(-r.height/3,r.height/3)}px;width:${w}px;height:${h}px;`+
      `--dx:${fxRnd(-90,90).toFixed(0)}px;--dy:${fxRnd(-80,30).toFixed(0)}px;--r:${fxRnd(-320,320).toFixed(0)}deg`;
    d.innerHTML=`<b style="clip-path:polygon(${pts.map(p=>p[0].toFixed(0)+'% '+p[1].toFixed(0)+'%').join(',')});background-color:${k%3?'#fffdf7':'#e8d9b5'}"></b>`;
    document.body.appendChild(d);fxRm(d,1000);
  }
}
// 回復：緑の「＋」がふわっとのぼる
function fxPlus(target){
  if(!target||fxReduced())return;const[cx,cy,r]=fxCenter(target);
  for(let k=0;k<6;k++){const d=document.createElement('i');d.className='hplus';const z=fxRnd(16,26).toFixed(0);
    d.innerHTML=`<svg viewBox="0 0 20 20"><path d="M7.5 2.5h5v5h5v5h-5v5h-5v-5h-5v-5h5Z" fill="${k%2?'#5f9a5a':'#3a7046'}" stroke="#3b342c" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    d.style.cssText=`left:${cx+fxRnd(-r.width/2.6,r.width/2.6)}px;top:${cy+fxRnd(-r.height/6,r.height/3)}px;animation-delay:${k*70}ms;width:${z}px;height:${z}px`;
    document.body.appendChild(d);fxRm(d,1200)}
}
// バリア・ガード：えんぴつで輪をかく
function fxRing(target,col='#2f5677'){
  if(!target||fxReduced())return;const[cx,cy,r]=fxCenter(target),R=Math.max(r.width,r.height)/2+10,o=R+6,sz=o*2;
  const b=document.createElement('div');b.className='ering';b.style.left=cx+'px';b.style.top=cy+'px';b.style.width=b.style.height=sz+'px';
  b.innerHTML=`<svg viewBox="0 0 ${sz} ${sz}" fill="none" stroke-linecap="round"><ellipse cx="${o}" cy="${o}" rx="${R*.82}" ry="${R}" stroke="${col}" stroke-width="4" pathLength="100" opacity=".8"/><ellipse cx="${o+2}" cy="${o-1}" rx="${R*.82-3}" ry="${R-2}" stroke="${FX_INK}" stroke-width="1.4" pathLength="100" transform="rotate(4 ${o} ${o})"/></svg>`;
  document.body.appendChild(b);fxRm(b,1000);
}
// 画面がゆれる（ライフへの大きなダメージ）
function fxQuake(strong){if(fxReduced())return;const g=document.querySelector('.game');if(g){g.classList.remove('qk','qk2');void g.offsetWidth;g.classList.add(strong?'qk2':'qk')}}
// その当たりの属性：アタックの最中なら、アタックした側の属性（反撃で当たったほうは受けた側の属性）
function fxElOf(p){const a=FXI.atk;if(!a)return null;return p===a.p?a.tel:a.el}
function slotEl(p,s){return document.querySelector(`.slot[data-p="${p}"][data-s="${s}"]`)}
function stamp(el,txt,cls,dx=0,dy=0){
  if(!el)return;const r=el.getBoundingClientRect();
  const f=document.createElement('div');f.className='stamp '+cls;f.textContent=txt;
  f.style.left=(r.left+r.width/2+dx)+'px';f.style.top=(r.top+r.height/2+dy)+'px';
  document.body.appendChild(f);setTimeout(()=>f.remove(),1200);
}
function anim(el,cls){if(!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls)}
function fx1(e){
  switch(e.t){
    case'dmg':{const el=slotEl(e.p,e.s),ele=fxElOf(e.p),big=e.n>=5;stamp(el,e.n,'d'+(big?' B':''));anim(el,big?'shake2':'shake');fxBurst(el,ele,big);snd('hit',{el:ele,n:e.n});break}
    case'heal':{const el=slotEl(e.p,e.s);stamp(el,'+'+e.n,'h');fxPlus(el);snd('heal');break}
    case'kill':{const el=slotEl(e.p,e.s);stamp(el,'撃破','k',0,-18);fxScraps(el);snd('kill');break}
    case'summon':anim(slotEl(e.p,e.s),'pop');anim(slotEl(e.p,e.s),'dust');snd('summon');break;
    case'atk':FXI.atk={p:e.p,el:e.el||null,tel:null};anim(slotEl(e.p,e.s),'lunge');snd('atk',{el:e.el});break;
    case'aim':{FXI.atk={p:e.p,el:e.el||null,tel:e.tel||null};fxTrail(slotEl(e.p,e.s),e.ts>=0?slotEl(e.tp,e.ts):$('#life-'+e.tp),e.el);break}
    case'draw':anim($('#ohand-'+e.p),'pop');snd('draw');break;   // 相手が引いたら、相手の手札の列がはずむ
    case'life':{const el=$('#life-'+e.p),ele=fxElOf(e.p);stamp(el,e.n,'d L',8);anim(el,'hit');fxBurst(el,ele,e.n>=4);if(e.n>=3)fxQuake(e.n>=6);snd('big',{el:ele,n:e.n});break}
    case'lheal':{const el=$('#life-'+e.p);stamp(el,'+'+e.n,'h',8);fxPlus(el);snd('heal');break}
    case'gauge':stamp($('#gauge-'+e.p),'+'+e.n,'g');snd('gauge');break;
    case'guard':{const el=$('#life-'+e.p);stamp(el,'ガード','gd',30);fxRing(el);snd('guard');break}
    case'move':snd('card');break;
    case'trap':{const t=document.querySelector(`.traps[data-p="${e.p}"] .trap:last-child`);anim(t,'pop');snd('card');break}   // しかけを置いた
    case'fx':{   // バリア・封印・かばう など。ことばで音と絵を変える
      const el=slotEl(e.p,e.s),x=e.txt||'';
      const down=/^ATK-|封印|のろい/.test(x),up=/^ATK\+|ゆうき|速攻|逆転/.test(x);
      stamp(el,x,'gd'+(down?' dn':up?' up':''),0,-10);
      if(x==='バリア'){fxRing(el,'#4c86a8');snd('barrier')}
      else if(x==='破壊'){fxScraps(el);snd('kill')}
      else if(x==='手札へ'||x==='消えた')snd('draw');
      else if(x==='かばう'){fxRing(el,'#8a6a3a');snd('guard')}
      else if(down){anim(el,'sink');snd('debuff')}
      else if(up){anim(el,'pop');snd('buff')}
      else snd('guard');
      break}
    case'banner':{FXI.atk=null;
      const b=document.createElement('div');
      const side=(UI.mode==='cpu'?e.p===0:e.p===viewer())?'me':'op';
      b.className='cutin '+side;
      b.innerHTML=`${e.id?cardHTML(e.id,{cls:'mini'}):''}<div class="ci-t"><div class="who3">${esc(S.pl[e.p].name)}</div><b>${esc(e.txt)}</b><small>${esc(e.sub||'')}</small></div>`;
      // 必殺技・タクティクス・リチャージで音を分ける
      document.body.appendChild(b);setTimeout(()=>b.remove(),1600);snd(e.txt==='リチャージ'?'recharge':(e.sub||'').includes('必殺技')?'sp':'tactic');break;
    }
  }
}

