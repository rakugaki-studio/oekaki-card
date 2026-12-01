'use strict';
/* ---- 特徴に点数をつけて決める鑑定（2026-12-01 ユーザーが他のAIの案「特徴に点数を付けて合計する方式」を貼って「こんな感じの判別システムを追加して」）----
   絵 → 特徴をとる（rkFeatTags）→ 特徴タグ（0〜1）→ カードの判定ルール（RK_FRULES：タグ×点 の合計が min 以上）
   読みとり（DoodleNet）は形をよく知っているが、色を知らない。「とり」までは分かっても、カラスかスズメかは決められない。
   そこで形の「らしさ」は読みとりの点（なかまごとの確からしさ rec.gs）を使い、色・ぬり・のっぽ・目・くちばしなどの特徴を足して、なかまの中のどれかに決める。
   ・色とぬりのルールなので、黒い線だけの絵の鑑定は変わらない
   ・読みとりが自信をもって別の物と読んでいるときは変えない（over にある物と、自信のない答えだけうわがきする）
   ・特徴をとる処理（rkFeatTags）とルール（RK_FRULES）は分けてある。カードをふやすときは RK_FRULES に1行足す
   ・どの特徴で決めたかは画面に出さない（ユーザーの好み）。「ちがうなら：」で もとの答えにもどせる（screens.js） */
const rkFrC=x=>x<0?0:x>1?1:x;
// タグ → なかま（RK_GROUPS の記号）。ルールのなかまは pts の中のこのタグで決まる
const RK_FTAG_G={とり:'B',けもの:'A',うみ:'S',むし:'I'};
// to：なる物（図鑑のことば か 読みとれる物の名前。rkWordHit で引く）
// over：読みとりが自信をもってこう読んでいても うわがきしてよい物（「とり」→カラス はよいが、「アヒル」→ひよこ はしない）
// pts：特徴タグ → 点（タグは 0〜1 なので、その割合だけ点が入る）、min：合格点
const RK_FRULES=[
  {to:'カラス',      over:['bird'],                 pts:{とり:40,黒ぬり:45,くちばし:5,目:5},  min:75},
  {to:'ペンギン',    over:['bird','duck'],          pts:{とり:35,のっぽ:30,黒ぬり:25,黄:10},  min:85},
  {to:'フラミンゴ',  over:['bird','swan','duck'],   pts:{とり:40,桃:45,のっぽ:15},           min:75},
  {to:'ひよこ',      over:['bird'],                 pts:{とり:40,黄:50,目:5,くちばし:5},     min:75},
  {to:'スズメ',      over:['bird'],                 pts:{とり:40,茶:50,目:5,くちばし:5},     min:75},
  {to:'フェニックス',over:['bird'],                 pts:{とり:35,赤:30,橙:30,黄:10},         min:75},
  {to:'オウム',      over:['bird'],                 pts:{とり:40,いろいろ:45,くちばし:10},   min:75},
  {to:'キツネ',      over:[],                       pts:{けもの:40,橙:50,目:5},              min:85},
  // テントウムシは読みとりの学習データにないので「むし」らしさが出にくい。赤＋黒い点 だけでも合格（ただし 読みとりが何の絵か分からないときだけ。いちご・ピザはそのまま）
  {to:'テントウムシ',over:['bee','ant','mosquito','spider'],pts:{むし:25,赤:35,黒い点:35,目:5},   min:70},
  {to:'キンギョ',    over:['fish'],                 pts:{うみ:40,赤か橙:50,目:5},            min:80},
];
// 黒くぬるのがふつうの物（色の表 RK_COLPRI は黒をのぞいているので、ここに書く）
const RK_FR_BLACK=new Set(['penguin','panda','zebra','bat','spider','ant','scorpion','mosquito','cow']);
const RK_FR_COLS=['赤','橙','黄','茶','桃','緑','青','水色','紫','灰'];

// 1) 特徴をとる：絵の記録（actions）と読みとりの結果 → 特徴タグ {タグ:0〜1}。何もかいていなければ null
function rkFeatTags(actions,rec,f){
  const live=actions.filter(a=>!a.er&&a.c&&(a.t==='s'||a.t==='fill'||a.t==='poly'));
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const a of live)if(a.p)for(const q of a.p){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y}
  if(x1<x0)return null;
  const W=Math.max(1,x1-x0),H=Math.max(1,y1-y0),S=Math.max(W,H);
  if(typeof rkCsMeasureFills==='function'&&live.some(a=>a.t==='fill'&&!rkCsFillA.has(a.src||a)))rkCsMeasureFills(actions);
  // 部品ごと：色・インクの量・ぬりか線か・箱
  const E=[];
  for(const a of live){
    const k=rkCsColKey(a.c);if(!k)continue;let m=0,bx;
    if(a.t==='s'){const p=a.p||[];if(!p.length)continue;let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);
      m=(L+(a.w||6))*(a.w||6);bx=rkFrBox(p);bx.len=L;bx.closed=p.length>2&&Math.hypot(p[0].x-p[p.length-1].x,p[0].y-p[p.length-1].y)<Math.max(6,.35*Math.max(bx.w,bx.h))}
    else if(a.t==='poly'){const p=a.p||[];if(p.length<3)continue;let s=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];s+=q.x*r.y-r.x*q.y}m=Math.abs(s)/2;bx=rkFrBox(p);bx.closed=true}
    else{m=rkCsFillA.get(a.src||a)||0;const r=Math.sqrt(m)/2;bx={x:a.x-r,y:a.y-r,w:2*r,h:2*r,closed:true}}
    if(!m)continue;
    E.push({k,m,paint:a.t!=='s'||(a.w||6)>=16,cx:bx.x+bx.w/2,cy:bx.y+bx.h/2,sz:Math.max(bx.w,bx.h),bx})}
  let tot=0,col=0,blkPaint=0;const q={};
  for(const e of E){tot+=e.m;if(e.k==='黒'){if(e.paint)blkPaint+=e.m}else{col+=e.m;q[e.k]=(q[e.k]||0)+e.m}}
  if(!tot)return null;
  for(const k in q)q[k]/=col||1;
  const share=col/tot,cs=rkFrC(share/.25),T={};
  // 形の「らしさ」：読みとりの なかまごとの確からしさ（0.25 で0点、0.7 で満点）
  const gs=rec&&(rec.gs||(rec.grp?{[rec.grp]:rec.gp}:null))||{};
  for(const t in RK_FTAG_G)T[t]=rkFrC(((gs[RK_FTAG_G[t]]||0)-.25)/.45);
  // 色（黒をのぞいた色のうち、その色の割合。色が少ない絵は弱く）
  for(const k of RK_FR_COLS)T[k]=rkFrC((q[k]||0)/.5)*cs;
  T.赤か橙=rkFrC(((q['赤']||0)+(q['橙']||0))/.5)*cs;
  T.いろいろ=rkFrC((Object.values(q).filter(v=>v>=.12).length-1)/2)*cs;   // 3色で満点
  T.黒ぬり=rkFrC(blkPaint/tot/.35);   // 黒でぬった（線ではなく）
  T.のっぽ=rkFrC((.9-W/H)/.3);
  // 目：上のほうにある小さい丸か点
  const small=e=>e.sz<.12*S,dot=e=>e.bx.len!=null&&e.bx.len<.04*S;
  const eyes=E.filter(e=>small(e)&&(e.bx.closed||dot(e))&&e.cy<y0+.65*H);
  T.目=eyes.length?1:0;
  // くちばし：黄色か橙の小さい部品が、絵の左右のはしの上のほうにある（体ぜんたいが黄色いときは数えない）
  const yo=E.filter(e=>e.k==='黄'||e.k==='橙'),yoAll=yo.reduce((s,e)=>s+e.m,0)/tot;
  T.くちばし=yoAll<.25&&yo.some(e=>e.sz<.3*S&&e.sz>.02*S&&(e.cx<x0+.3*W||e.cx>x1-.3*W)&&e.cy<y0+.7*H)?1:0;
  // 黒い点（テントウムシのもよう）：黒い小さい部品の数
  T.黒い点=rkFrC((E.filter(e=>e.k==='黒'&&e.sz<.1*S&&(e.bx.closed||dot(e)||e.paint)).length-1)/3);
  return T;
}
function rkFrBox(p){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of p){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y}return{x:x0,y:y0,w:x1-x0,h:y1-y0}}

// 2) ルールで判定：合格したルールのうち点がいちばん高いもの → {hit（rkWordHit の形）,ja,score,to}。どれも合格しなければ null
function rkFeatRule(rec,f,actions){
  if(!actions)actions=rkLive();
  let T;try{T=rkFeatTags(actions,rec,f)}catch(e){return null}
  if(!T)return null;
  const top=rec&&rec.top&&rec.top[0],L=top?RK_LABELS[top.i]:null;
  let best=null;
  for(const R of RK_FRULES){
    let s=0;for(const t in R.pts)s+=R.pts[t]*(T[t]||0);
    if(s<R.min||(best&&s<=best.score))continue;
    const hit=rkFrHit(R.to);if(!hit)continue;
    const hl=hit.i!=null?RK_LABELS[hit.i]:hit.lb;
    if(L&&hl&&L.en===hl.en)continue;   // もう同じ物と読めている
    // 読みとりの答え（over にない物）をうわがきしてよいのは：
    //  ・同じなかまで、その物のふつうの色では この絵の色を説明できないとき（黒くぬったオウム→カラス はよいが、黄色いアヒル→ひよこ はしない）。自信80%以上ならしない
    //  ・ちがうなかまなら、読みとりが何の絵か分かっていないときだけ
    if(L&&!R.over.includes(L.en)){
      const g=Object.keys(R.pts).map(t=>RK_FTAG_G[t]).find(Boolean);
      if(L.g===g){if(top.p>=.8||rkFrExplains(L.en,actions,T))continue}
      else if(rec.known)continue}
    best={hit,ja:hl.ja,score:s,to:R.to}}
  rkFeatRule.last={T,best};
  return best;
}
// その物のふつうの色（colorsense.js の表）で、この絵の色を説明できるか
function rkFrExplains(en,actions,T){
  // 黒くぬった絵：その物のふつうの色に黒があれば説明できる（黒くぬったペンギンはペンギンのまま）
  if(T&&T.黒ぬり>=.5&&RK_FR_BLACK.has(en))return true;
  let cv;try{cv=rkColorVec(actions)}catch(e){cv=null}
  if(!cv||cv.share<.1)return false;
  const m=rkColorMatch(en,cv);return m!=null&&m>=.5;
}
const rkFrHitC={};
function rkFrHit(to){if(!(to in rkFrHitC))rkFrHitC[to]=typeof rkWordHit==='function'?rkWordHit(to):null;return rkFrHitC[to]}
