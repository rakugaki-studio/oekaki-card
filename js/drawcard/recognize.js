'use strict';
/* ---- 何の絵か当てる（線だけを黒で28×28にして DoodleNet へ）----
   下手な絵でも当たりやすいように、少しずつ変えた絵（線の太さ・大きさ・かたむき）を何枚か見せて、答えを平均する */
// 1枚の28×28を作る。o: lw=線の太さ（28マスで何マスぶん） fit=絵をおさめる大きさ rot=かたむき（ラジアン） dx,dy=ずらし（マス）
// 線を間引いてまっすぐにする（ふるえた線を、Quick, Draw! の絵と同じくらいすっきりさせる）
function rkSimplify(p,eps){
  if(p.length<3)return p;
  const keep=new Uint8Array(p.length);keep[0]=keep[p.length-1]=1;const st=[[0,p.length-1]];
  while(st.length){const[a,b]=st.pop();const A=p[a],B=p[b],dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy)||1;let mi=-1,md=eps;
    for(let i=a+1;i<b;i++){const d=Math.abs((p[i].x-A.x)*dy-(p[i].y-A.y)*dx)/L;if(d>md){md=d;mi=i}}
    if(mi>=0){keep[mi]=1;st.push([a,mi],[mi,b])}}
  return p.filter((_,i)=>keep[i]);
}
function rkRaster(actions,o){
  if(o.simp){const sz=rkBox(actions);if(sz)actions=actions.map(a=>a.t==='s'&&!a.er?Object.assign({},a,{p:rkSimplify(a.p,o.simp*sz)}):a)}
  const pens=actions.filter(a=>a.t==='s'&&!a.er);
  if(!pens.length)return null;
  let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  const cs=Math.cos(o.rot||0),sn=Math.sin(o.rot||0);
  for(const a of pens)for(const q of a.p){if(q.x<minX)minX=q.x;if(q.x>maxX)maxX=q.x;if(q.y<minY)minY=q.y;if(q.y>maxY)maxY=q.y}
  const R=224,k=R/28,s=(o.fit||24)*k/Math.max(maxX-minX,maxY-minY,1),mx=(minX+maxX)/2,my=(minY+maxY)/2;
  const cx=R/2+(o.dx||0)*k,cy=R/2+(o.dy||0)*k;
  const P=q=>{const x=(q.x-mx)*s,y=(q.y-my)*s;return[cx+x*cs-y*sn,cy+x*sn+y*cs]};
  const c=document.createElement('canvas');c.width=c.height=R;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,R,R);x.lineCap='round';x.lineJoin='round';
  for(const a of actions){
    if(a.t!=='s')continue;x.strokeStyle=x.fillStyle=a.er?'#fff':'#000';const lw=a.er?a.w*s:(o.lw||1.8)*k;x.lineWidth=lw;const p=a.p;
    if(p.length===1){const[px,py]=P(p[0]);x.beginPath();x.arc(px,py,lw/2,0,Math.PI*2);x.fill();continue}
    x.beginPath();p.forEach((q,i)=>{const[px,py]=P(q);i?x.lineTo(px,py):x.moveTo(px,py)});x.stroke();
  }
  let cur=c;while(cur.width>28){const nn=document.createElement('canvas');nn.width=nn.height=Math.max(28,cur.width/2);nn.getContext('2d').drawImage(cur,0,0,nn.width,nn.height);cur=nn}
  const d=cur.getContext('2d').getImageData(0,0,28,28).data,inp=new Float32Array(784);
  for(let i=0;i<784;i++)inp[i]=1-(d[i*4]+d[i*4+1]+d[i*4+2])/765;
  return inp;
}
function rkBox(actions){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const s of actions)if(s.t==='s'&&!s.er)for(const q of s.p){if(q.x<a)a=q.x;if(q.x>c)c=q.x;if(q.y<b)b=q.y;if(q.y>d)d=q.y}return c<a?0:Math.max(c-a,d-b)}
// 見せ方の組。はじめの1つがもとの見せ方。ほかは「ふるえた線をまっすぐに」「左右に少しかたむける」
// Quick, Draw! の絵（学習に使っていない約1300枚）で測ると、ふつうの絵 77%→80%、手ぶれさせた絵 68%→72.5%
const RK_TTA=[{},{simp:.02},{rot:.14},{rot:-.14}];
function rkModel(){if(!rk.model)rk.model=DoodleNet.load(DN_WEIGHTS,false,RK_LABELS.length);return rk.model}
// 2つのモデルを合わせる：DN_WEIGHTS は Quick, Draw! の下手な絵・手ぶれした絵で学習し直したもの（345種類の答えに使う）。
// DN_WEIGHTS_X は学習し直す前のもの。ハート・ひと など Quick, Draw! にない35種類は学習データがなく、学習し直すと忘れてしまうので、そこだけこちらの答えを使う
const RK_NQD=345;
function rkModelX(){if(rk.modelX===undefined)rk.modelX=typeof DN_WEIGHTS_X!=='undefined'?DoodleNet.load(DN_WEIGHTS_X,false,RK_LABELS.length):null;return rk.modelX}
function rkPredict(inp){
  const p=rkModel()(inp),mx=rkModelX();if(!mx)return p;
  const px=mx(inp);let ex=0,qn=0;
  for(let i=0;i<p.length;i++)if(i<RK_NQD)qn+=p[i];else ex+=px[i];
  const k=qn>0?(1-ex)/qn:0;for(let i=0;i<p.length;i++)p[i]=i<RK_NQD?p[i]*k:px[i];
  return p;
}
// 平均した確率（N 個）。tta=false ならもとの見せ方だけ
function rkProbs(actions,tta=true){
  if(typeof DoodleNet==='undefined')return null;
  let sum=null,n=0,fs=null;
  try{
    for(const o of(tta?RK_TTA:[RK_TTA[0]])){
      const inp=rkRaster(actions,o);if(!inp)return null;
      const p=rkPredict(inp);
      if(!sum)sum=new Float32Array(p.length);
      for(let i=0;i<p.length;i++)sum[i]+=p[i];n++;
      const fe=rkModel().feat;if(fe){if(!fs)fs=new Float32Array(fe.length);for(let i=0;i<fe.length;i++)fs[i]+=fe[i]}   // 絵の特徴（protos.js）
    }
  }catch(_){return null}
  if(fs){let q=0;for(const v of fs)q+=v*v;q=Math.sqrt(q)||1;for(let i=0;i<fs.length;i++)fs[i]/=q}
  rk.lastFeat=fs;
  for(let i=0;i<sum.length;i++)sum[i]/=n;
  if(typeof rkSeqMix==='function'&&!rkProbs.noSeq)rkSeqMix(sum,actions);   // 書き順も見る（seqnet.js）
  return sum;
}
// 結果：top=上位5つ、known=何の絵かはっきりしている、grp=はっきりしないときに一番ありそうななかま（RK_GROUPS の記号）と、その確からしさ
function rkRecognize(actions=rkLive()){
  const probs=rkProbs(actions);if(!probs)return null;
  if(typeof rkColorAdjust==='function'&&!rkRecognize.noColor)rkColorAdjust(probs,actions);   // 色も見る（colorsense.js）。黒だけの絵は変わらない
  const top=Array.from(probs,(p,i)=>({p,i})).sort((a,b)=>b.p-a.p).slice(0,5);
  const gs={};for(let i=0;i<probs.length;i++){const g=RK_LABELS[i].g;gs[g]=(gs[g]||0)+probs[i]}
  const gk=Object.keys(gs).sort((a,b)=>gs[b]-gs[a])[0];
  return{top,known:top[0].p>=RK_KNOWN,grp:gk,gp:gs[gk],gs};   // gs：なかまごとの「らしさ」（featrules.js）
}
/* ---- いくつかの物がかいてある絵（2026-11-30 ユーザー「複数の要素がある絵の認識が全然できてない」）----
   読みとり（DoodleNet）は 1つの物の絵しか学習していないので、ネコ＋太陽＋雲 のような絵を まるごと見せると ほとんど当たらない。
   線を「つながっている・近い」かたまり（部品）に分けて、部品ごとにも読みとり、いちばん大きい部品を主役にする。
   測定（Quick, Draw! の本物の絵を組み合わせた 360まい。scratchpad の multitest.ps1・analyze_multi.js）：主役が当たった数
   物＋太陽・雲など 10→71/120、物2つ 11→35/60、物2つ＋太陽 5→36/60、物1つだけの絵 84→85/120（悪くならない） */
const RK_NOPART=new Set(['nothing','line','squiggle','zigzag','circle','square','triangle','hexagon','octagon']);   // 部品としては知らせない（ただの線・形）
const RK_BG=new Set(['sun','cloud','star','moon','rainbow','grass','line','squiggle','zigzag','mountain','rain','snowflake','ocean','river','beach']);   // 背景になりやすい物
// 線を部品に分ける。返り値 [{acts, share:線の長さの割合, ar:箱の大きさの割合, ground:地面の線か}]
function rkSegParts(actions){
  const pens=actions.filter(a=>a.t==='s'&&!a.er&&a.p&&a.p.length);
  if(pens.length<2)return[{acts:pens,share:1,ar:1,ground:false}];
  let a=1e9,b=1e9,c=-1e9,e=-1e9;for(const s of pens)for(const q of s.p){if(q.x<a)a=q.x;if(q.x>c)c=q.x;if(q.y<b)b=q.y;if(q.y>e)e=q.y}
  const size=Math.max(c-a,e-b,1),tol=.04*size;
  const pts=pens.map(s=>{const r=[s.p[0]];let acc=0;for(let i=1;i<s.p.length;i++){acc+=Math.hypot(s.p[i].x-s.p[i-1].x,s.p[i].y-s.p[i-1].y);if(acc>=tol/2){r.push(s.p[i]);acc=0}}r.push(s.p[s.p.length-1]);return r});
  const bb=pts.map(p=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of p){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y}return[x0,y0,x1,y1]});
  // 地面の線（横に長くて平たい線）は ほかの部品とつなげない（立っている物とくっつくので）
  const ground=bb.map(([x0,y0,x1,y1])=>(x1-x0)>.45*size&&(y1-y0)<.12*(x1-x0));
  const P=pens.map((_,i)=>i),F=i=>P[i]===i?i:(P[i]=F(P[i])),U=(i,j)=>{i=F(i);j=F(j);if(i!==j)P[j]=i};
  for(let i=0;i<pens.length;i++)for(let j=i+1;j<pens.length;j++){
    if(ground[i]||ground[j])continue;const A=bb[i],B=bb[j];
    if(A[0]-tol>B[2]||B[0]-tol>A[2]||A[1]-tol>B[3]||B[1]-tol>A[3])continue;
    let near=false;for(const p of pts[i]){for(const q of pts[j])if(Math.abs(p.x-q.x)<tol&&Math.abs(p.y-q.y)<tol){near=true;break}if(near)break}
    if(near)U(i,j)}
  const G=new Map();pens.forEach((s,i)=>{const r=F(i);if(!G.has(r))G.set(r,[]);G.get(r).push(i)});
  const groups=[...G.values()].map(ix=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const i of ix){x0=Math.min(x0,bb[i][0]);y0=Math.min(y0,bb[i][1]);x1=Math.max(x1,bb[i][2]);y1=Math.max(y1,bb[i][3])}return{ix,box:[x0,y0,x1,y1],g:ix.some(i=>ground[i])}});
  // 大きな部品の箱の中にほとんど入っている部品（顔の目・地球の大陸）は、その部品にまぜる
  const area=q=>Math.max(1,q.box[2]-q.box[0])*Math.max(1,q.box[3]-q.box[1]);
  groups.sort((p,q)=>area(q)-area(p));
  for(let ch=true;ch;){ch=false;
    for(let i=0;i<groups.length&&!ch;i++)for(let j=i+1;j<groups.length&&!ch;j++){const H=groups[i],g=groups[j];if(H.g||g.g)continue;
      const ov=Math.max(0,Math.min(H.box[2],g.box[2])-Math.max(H.box[0],g.box[0]))*Math.max(0,Math.min(H.box[3],g.box[3])-Math.max(H.box[1],g.box[1]));
      if(ov>=.8*area(g)&&area(H)>=1.5*area(g)){H.ix.push(...g.ix);H.box=[Math.min(H.box[0],g.box[0]),Math.min(H.box[1],g.box[1]),Math.max(H.box[2],g.box[2]),Math.max(H.box[3],g.box[3])];groups.splice(j,1);ch=true}}}
  const len=s=>{let L=0;for(let i=1;i<s.p.length;i++)L+=Math.hypot(s.p[i].x-s.p[i-1].x,s.p[i].y-s.p[i-1].y);return L+3};
  const tot=pens.reduce((t,s)=>t+len(s),0);
  return groups.map(q=>({acts:q.ix.sort((x,y)=>x-y).map(i=>pens[i]),share:q.ix.reduce((t,i)=>t+len(pens[i]),0)/tot,ar:area(q)/(size*size),ground:q.g}));
}
/* ---- くっついてかいた物を分ける（2026-11-30 ユーザー「まだできないことをできるように」）----
   人が剣を持っている・ネコが家によりかかっている のように線がふれていると、上の部品分けでは1つのかたまりになる。
   そのかたまりを「かいた順の前と後」「左右・上下の位置」で2つに分けてみて、2つとも はっきり別の物に読めたら分ける。
   候補えらびは速さのため 1つめのモデルだけ・見せ方1つで読み、いちばん良い分け方だけ ちゃんと読みなおす。
   測定（Quick, Draw! の本物の絵を ふれる・半分かさなる・上にのる 形で組み合わせた135まい。scratchpad の touchtest.ps1・split_grid.ps1）：
   2つとも見つかった 13→51、主役が当たった 43→73。物1つだけの絵（45まい）は主役 32→31・まちがって「〜も」2まい増 */
const RK_SPLIT={minShare:.15,orderMax:8,cuts:[.4,.6],accept:.6,margin:0,wholeMax:.9,cont:.5,
  // 背景とわける（下の rkBgScore）：orderAll=線がこの本数までは かいた順の切れ目をぜんぶためす  subjMin=物の自信  labStrong=背景がはっきり読めた
  // bgWide=背景の幅（絵の幅に対して）  bgGain=ぜんたいの答えより これだけ自信があれば  bgWholeMax=形だけで背景とみるのは ぜんたいの自信がこれ未満のとき  subjInBg=物の幅は背景の幅のこれ以下
  orderAll:20,subjMin:.5,labStrong:.7,bgWide:.7,bgGain:.1,bgWholeMax:.5,subjInBg:.75};
/* ---- 背景とくっついた物・枠でかこんだ絵（2026-11-30 ユーザー「複数の要素がある絵を判別できない。判定能力を上げて」）----
   海の中の魚・山の前の動物・さくの前の動物は、背景の線が物にふれて1つのかたまりになり、まるごと「プール」「テント」などに読まれていた。
   ・かたまりを「背景（海・山・さく・地平線のような線）」と「物」に分ける（rkBgScore）
   ・絵のまわりにかいた枠は外して読む（rkFrameIx）
   測定（Quick, Draw! の本物の絵を組み合わせた 256まい。scratchpad の hardtest.ps1・hard_inj.js）：主役が当たった数
   海の中 2→20/42、山の前 0→24/48、さくの前 1→6/36、枠 0→23/45、家と木がかさなる 17→18/40、空といっしょ 30→30/45
   （物を1つだけかいた本物の絵 1035まい singletest.ps1 は 727→727、前の組み合わせ・くっついた絵の検査もほぼ同じ） */
const RK_BACKDROP=new Set(['ocean','mountain','river','beach','fence','garden','pool','pond','grass','rainbow']);   // 物のうしろの背景になる物
function rkBx(a){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const s of a)for(const q of s.p){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y}return[x0,y0,x1,y1]}
// 線を一定のこまかさの点にする
function rkResample(p,step){const r=[p[0]];let acc=0;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],L=Math.hypot(b.x-a.x,b.y-a.y);if(!L)continue;let t=step-acc;while(t<=L){r.push({x:a.x+(b.x-a.x)*t/L,y:a.y+(b.y-a.y)*t/L});t+=step}acc=(acc+L)%step}r.push(p[p.length-1]);return r}
// 絵のまわりの枠：四角1本（4つの辺がそろう）か、まっすぐな辺3〜4本。中の絵が枠にふれていないこと。返り値 線の番号の Set
function rkFrameIx(pens){
  if(pens.length<2)return new Set();
  const[a,b,c,e]=rkBx(pens),W=Math.max(1,c-a),H=Math.max(1,e-b),M=Math.max(W,H),out=new Set(),sides=[];
  pens.forEach((s,i)=>{if(s.p.length<2)return;const[x0,y0,x1,y1]=rkBx([s]),sw=x1-x0,sh=y1-y0,m=.06*M;
    if(sw>=.85*W&&sh>=.85*H){const q=rkResample(s.p,.015*M);let k=0;const cov=[[],[],[],[]];
      for(const v of q){let near=false;if(v.y-y0<m){near=true;cov[0].push(v.x)}if(y1-v.y<m){near=true;cov[1].push(v.x)}if(v.x-x0<m){near=true;cov[2].push(v.y)}if(x1-v.x<m){near=true;cov[3].push(v.y)}if(near)k++}
      const span=(arr,L)=>arr.length?(Math.max(...arr)-Math.min(...arr))/L:0;
      if(k>=.92*q.length&&span(cov[0],sw)>.8&&span(cov[1],sw)>.8&&span(cov[2],sh)>.8&&span(cov[3],sh)>.8)out.add(i);return}
    const ed=.05*M;
    if(sw>=.8*W&&sh<.05*H&&(y0-b<ed||e-y1<ed))sides.push(i);
    else if(sh>=.8*H&&sw<.05*W&&(x0-a<ed||c-x1<ed))sides.push(i)});
  if(!out.size&&sides.length>=3)sides.forEach(i=>out.add(i));
  if(!out.size||out.size>=pens.length)return new Set();
  const fb=rkBx(pens.filter((_,i)=>out.has(i))),cb=rkBx(pens.filter((_,i)=>!out.has(i))),gp=.03*M;
  if(cb[0]-fb[0]<gp||fb[2]-cb[2]<gp||cb[1]-fb[1]<gp||fb[3]-cb[3]<gp)return new Set();
  return out;
}
// 地平線のような線：横に広く・とじていない・左から右へ一方向（もどらない）。海の波・山の線・さくの横木
function rkHorizonLike(s,Wd){const b=rkBx([s]),sw=b[2]-b[0];if(sw<.45*Wd||s.p.length<2)return false;const p=s.p,o=Math.hypot(p[p.length-1].x-p[0].x,p[p.length-1].y-p[0].y);if(o<.5*sw)return false;let dx=0;for(let i=1;i<p.length;i++)dx+=Math.abs(p[i].x-p[i-1].x);return dx<=1.35*sw}
// 1つの物を2つに切ると、かたほうが「物のかけら」に読まれやすい（顔→じゃがいも＋にこにこ顔、木→足＋しげみ）。これに読めた分け方は使わない
const RK_FRAG=new Set(['ear','elbow','knee','toe','finger','leg','arm','foot','hand','nose','mouth','eye','tooth','moustache','goatee','beard','string_bean','matches','potato','animal_migration','necklace','bracelet','peas','rain','pond','hockey_puck','boomerang','paper_clip','wheel','door','yoga','floor_lamp','lollipop','head','smiley_face','blueberry','pillow','bush','squiggle','line','dumbbell','hockey_stick','see_saw','swing_set','diving_board','waterslide','rake','snorkel','stethoscope','asparagus','bowtie','postcard']);
function rkQuickTop(acts){const inp=rkRaster(acts,{});if(!inp)return null;const p=rkModel()(inp);let bi=0;for(let i=1;i<RK_NQD;i++)if(p[i]>p[bi])bi=i;return{i:bi,p:p[bi]}}
function rkStrokeLen(s){let L=0;for(let i=1;i<s.p.length;i++)L+=Math.hypot(s.p[i].x-s.p[i-1].x,s.p[i].y-s.p[i-1].y);return L+3}
function rkStrokeCen(s){let x=0,y=0;for(const q of s.p){x+=q.x;y+=q.y}return[x/s.p.length,y/s.p.length]}
// 分け方の候補 [{A:[前の線の番号…],B:[後の線の番号…],kind}]  kind: order=かいた順の前と後  wide=横に長い線とそれ以外  pos=位置
function rkSplitCands(st){
  const n=st.length,L=st.map(rkStrokeLen),tot=L.reduce((a,b)=>a+b,0),cs=st.map(rkStrokeCen),C=[],key=new Set(),S=RK_SPLIT;
  const add=(A,kind)=>{const s=new Set(A),B=[];for(let i=0;i<n;i++)if(!s.has(i))B.push(i);
    const la=A.reduce((t,i)=>t+L[i],0)/tot;if(!A.length||!B.length||la<S.minShare||la>1-S.minShare)return;
    const k=A.slice().sort((a,b)=>a-b).join(',');if(key.has(k))return;key.add(k);C.push({A,B,kind})};
  // かいた順：線が少なければ切れ目をぜんぶ。多ければ、つぎの線が それまでの線から はなれた所に引かれた所（次の物をかきはじめたらしい）
  const ks=[];for(let k=1;k<n;k++){let md=1e9;for(let j=0;j<k;j++)md=Math.min(md,Math.hypot(cs[k][0]-cs[j][0],cs[k][1]-cs[j][1]));ks.push([k,md])}
  for(const[k]of(n<=S.orderAll?ks:ks.sort((a,b)=>b[1]-a[1]).slice(0,S.orderMax+4)))add([...Array(k).keys()],'order');
  // 横に長い線（海の波・山の線・さく・地平線）とそれ以外
  {const[a,,c]=rkBx(st),W=Math.max(1,c-a),wide=[];st.forEach((s,i)=>{const b=rkBx([s]);if(b[2]-b[0]>=.6*W)wide.push(i)});if(wide.length)add(wide,'wide')}
  // 位置：左右・上下に並べて、線の量が 4割・6割 になる所で切る
  for(const ax of[0,1]){const o=[...Array(n).keys()].sort((a,b)=>cs[a][ax]-cs[b][ax]);let acc=0;const cut=[];
    for(let i=0;i<n-1;i++){acc+=L[o[i]];cut.push([i,acc/tot])}
    for(const tg of S.cuts){let b=cut[0];for(const c of cut)if(Math.abs(c[1]-tg)<Math.abs(b[1]-tg))b=c;if(b)add(o.slice(0,b[0]+1),'pos')}}
  return C;
}
// 背景と物に分けられるか。h=[{i,p,acts}]×2（i,p は読みとりの一番の答え）、Wd=絵の幅、gBD/gp=かたまりぜんたいの答えが背景か・その自信、full=ちゃんと読んだか（false は速い読み）
// 背景になれるのは：海・山・さく などに読めた半分（labStrong 以上なら ぜんたいの答えより自信がなくてもよい）か、
// 地平線のような線が多くて 絵の幅いっぱいに広がる半分（そのときは ぜんたいの答えに自信がない絵だけ）。返り値 {sc,bg:背景のほうの番号} か null
function rkBgScore(h,kind,Wd,gBD,gp,full){
  const S=RK_SPLIT,en=h.map(x=>RK_LABELS[x.i].en),bx=h.map(x=>rkBx(x.acts)),bad=e=>RK_NOPART.has(e)||RK_FRAG.has(e);
  if(h[0].i===h[1].i)return null;
  for(const k of[0,1]){const j=1-k,bw=bx[k][2]-bx[k][0],sw=bx[j][2]-bx[j][0];
    const isBD=RK_BACKDROP.has(en[k]),strong=isBD&&kind!=='pos'&&h[k].p>=S.labStrong,lab=isBD&&h[k].p>=(kind==='pos'?.5:RK_KNOWN);
    const shape=!lab&&bw>=S.bgWide*Wd&&(bad(en[k])||h[k].p<.5)&&kind!=='pos'&&(gBD||gp<S.bgWholeMax)&&(()=>{let hz=0,tl=0;for(const s of h[k].acts){const L=rkStrokeLen(s);tl+=L;if(rkHorizonLike(s,Wd))hz+=L}return hz>=.4*tl})();
    if(!lab&&!shape)continue;
    if(bad(en[j])||RK_BACKDROP.has(en[j])||RK_BG.has(en[j]))continue;
    if(shape&&sw>S.subjInBg*bw)continue;
    if(h[j].p<(full?S.subjMin:S.subjMin-.1))continue;
    if(!gBD&&!strong&&h[j].p<gp+S.bgGain)continue;
    if(strong&&!gBD&&gp>=.85&&(h[k].p<.9||h[j].p<.7))continue;   // ぜんたいがとても確かな1つの物（パイナップルの葉が「やま」）をこわさない
    return{sc:h[j].p,bg:k}}
  return null;
}
// かたまり g {acts,r} を2つに分けられたら [{r,feat,acts,i,p,bg?},{…}]、だめなら null。Wd=絵ぜんたいの幅
// 1) 背景と物（rkBgScore）  2) くっついた物2つ（前からの決まり）
function rkTrySplit(g,Wd){
  const st=g.acts,S=RK_SPLIT,gl=RK_LABELS[g.r.top[0].i].en,gBD=RK_BACKDROP.has(gl),gp=g.r.top[0].p;
  if(st.length<2)return null;
  Wd=Wd||Math.max(1,(b=>b[2]-b[0])(rkBx(st)));
  const read=ix=>{const acts=ix.map(i=>st[i]),r=rkRecognize(acts);return{r,feat:rk.lastFeat,acts,i:r&&r.top[0].i,p:r&&r.top[0].p}};
  // 候補えらびは速さのため 1つめのモデルだけ・見せ方1つで読み、いちばん良いものだけ ちゃんと読みなおす
  let bestA=null,bestB=null;
  for(const c of rkSplitCands(st)){
    const h=[c.A,c.B].map(ix=>{const acts=ix.map(i=>st[i]),q=rkQuickTop(acts);return q&&{i:q.i,p:q.p,acts}});if(!h[0]||!h[1]||h[0].i===h[1].i)continue;
    const a=rkBgScore(h,c.kind,Wd,gBD,gp,false);if(a&&(!bestA||a.sc>bestA.sc))bestA={sc:a.sc,c};
    if(st.length>=3&&gp<S.wholeMax&&!RK_NOPART.has(RK_LABELS[h[0].i].en)&&!RK_NOPART.has(RK_LABELS[h[1].i].en)){const sc=Math.sqrt(h[0].p*h[1].p);if(!bestB||sc>bestB.sc)bestB={sc,c}}}
  if(bestA){const hs=[read(bestA.c.A),read(bestA.c.B)];
    if(hs[0].r&&hs[1].r){const a=rkBgScore(hs,bestA.c.kind,Wd,gBD,gp,true);if(a){hs[a.bg].bg=true;return hs}}}
  if(bestB){const hs=[read(bestB.c.A),read(bestB.c.B)];if(!hs[0].r||!hs[1].r)return null;
    const[pa,pb]=[hs[0].p,hs[1].p],sc=Math.sqrt(pa*pb);
    if(hs[0].i===hs[1].i||Math.min(pa,pb)<RK_KNOWN||sc<S.accept||sc<gp+S.margin)return null;
    if(hs.some(h=>{const e=RK_LABELS[h.i].en;return RK_NOPART.has(e)||RK_FRAG.has(e)}))return null;
    // 2つの箱が大きくかさなる（小さいほうの半分より多く）なら、1つの物の内と外（顔の輪かくと目鼻）とみなす
    const[ba,bb]=hs.map(h=>rkBx(h.acts)),ar=b=>Math.max(1,b[2]-b[0])*Math.max(1,b[3]-b[1]);
    const inter=Math.max(0,Math.min(ba[2],bb[2])-Math.max(ba[0],bb[0]))*Math.max(0,Math.min(ba[3],bb[3])-Math.max(ba[1],bb[1]));
    if(inter>S.cont*Math.min(ar(ba),ar(bb)))return null;
    return hs}
  return null;
}
// 絵ぜんたいと部品ごとに読みとって、主役を決める。返り値 rkRecognize と同じ形に、
// parts（読めた部品 [{i,p}]、主役をのぞく）と whole（ぜんたいの答え）・byPart（部品から主役を決めたか）・split・framed をつけたもの。
// rk.lastFeat（お手本・おぼえた絵に使う絵の特徴）は、主役の部品のものにする
function rkSceneCore(actions){
  const W=rkRecognize(actions);if(!W)return null;const wf=rk.lastFeat;
  W.whole=W;W.parts=[];W.byPart=false;
  let segs;try{segs=rkSegParts(actions)}catch(_){segs=[]}
  const sig=segs.filter(p=>!p.ground&&p.share>=.1).sort((a,b)=>b.share-a.share).slice(0,5);   // スマホで重くならないよう5つまで
  const pens=actions.filter(a=>a.t==='s'&&!a.er&&a.p&&a.p.length);
  const size=Math.max(1,rkBox(actions)),Wd=pens.length?Math.max(1,(b=>b[2]-b[0])(rkBx(pens))):1;
  const arOf=acts=>{const b=rkBx(acts);return Math.max(1,b[2]-b[0])*Math.max(1,b[3]-b[1])/(size*size)};
  let rd=[];
  if(sig.length>=2){for(const p of sig){const r=rkRecognize(p.acts);if(r)rd.push({r,feat:rk.lastFeat,ar:p.ar,acts:p.acts,share:p.share})}}
  else if(sig.length===1)rd.push(segs.length===1?{r:W,feat:wf,ar:1,acts:sig[0].acts,share:1}:(()=>{const r=rkRecognize(sig[0].acts);return r?{r,feat:rk.lastFeat,ar:sig[0].ar,acts:sig[0].acts,share:sig[0].share}:null})());
  rd=rd.filter(Boolean);
  // いちばん大きい かたまりが、背景とくっついた物・くっついた2つの物なら分ける
  let split=false,bgSplit=false;
  try{const big=rd.filter(x=>x.share>=.3).sort((a,b)=>b.share-a.share)[0];
    const hs=big&&rkTrySplit(big,Wd);
    if(hs){split=true;bgSplit=hs.some(h=>h.bg);rd=rd.filter(x=>x!==big).concat(hs.map(h=>({r:h.r,feat:h.feat,ar:arOf(h.acts),acts:h.acts,share:big.share/2,bg:!!h.bg})))}}catch(_){}
  if(rd.length<2&&!split){rk.lastFeat=wf;return W}
  // 主役：背景（太陽・雲・分けた背景…）でない、はっきり読めた部品のうち いちばん大きいもの。ぜんたいの答えが とても確か（90%以上）で背景でなければ そちら
  // ただの丸・線（自転車の車輪が「まる」）は主役にしない
  const cand=rd.filter(x=>{const e=RK_LABELS[x.r.top[0].i].en;return !x.bg&&x.r.top[0].p>=RK_KNOWN&&!RK_BG.has(e)&&!RK_NOPART.has(e)}).sort((a,b)=>b.ar-a.ar);
  const w0=W.top[0],we=RK_LABELS[w0.i].en,wBG=RK_BG.has(we)||(bgSplit&&RK_BACKDROP.has(we));
  // ぜんたいの答えのほうが 主役の部品より自信があれば ぜんたい（1つの物の絵を こわさない）。背景と分けたときは 分けたほう
  const wOK=!wBG&&!bgSplit&&(w0.p>=.9||(cand.length&&w0.p>=RK_KNOWN&&w0.p>=cand[0].r.top[0].p));
  let out=W,main=null;
  if(cand.length&&!wOK){main=cand[0];out=Object.assign({},main.r,{whole:W,byPart:true})}
  else out=Object.assign({},W,{whole:W,byPart:false});
  rk.lastFeat=main?main.feat:wf;out.split=split;
  const mi=out.top[0].i,seen=new Set([mi]);out.parts=[];
  for(const x of rd.sort((a,b)=>b.ar-a.ar)){if(x===main)continue;const t=x.r.top[0],e=RK_LABELS[t.i].en;
    if(x.bg&&!(RK_BACKDROP.has(e)&&t.p>=.7))continue;   // 分けた背景は「うみ」「やま」とはっきり読めたときだけ知らせる
    if(t.p>=RK_KNOWN&&!seen.has(t.i)&&!RK_NOPART.has(e)){seen.add(t.i);out.parts.push({i:t.i,p:t.p})}}
  return out;
}
function rkRecognizeScene(actions=rkLive()){
  const pens=actions.filter(a=>a.t==='s'&&!a.er&&a.p&&a.p.length);
  let fr;try{fr=rkFrameIx(pens)}catch(_){fr=new Set()}
  const R=rkSceneCore(actions);if(!fr.size||!R)return R;
  // 枠を外して読みなおす。外したほうが よく読めたときだけ（洗濯機・電卓のような四角い物をこわさない）
  const lf=rk.lastFeat,drop=new Set([...fr].map(i=>pens[i]));
  const r=rkSceneCore(actions.filter(a=>!drop.has(a)));
  if(r&&!RK_NOPART.has(RK_LABELS[r.top[0].i].en)&&r.top[0].p>=.5&&(R.top[0].p<.5||r.top[0].p>=R.top[0].p)){r.whole=R.whole;r.framed=true;return r}
  rk.lastFeat=lf;return R;
}
// はっきりしている＝一番の答えが30%以上（15%だと、下手な絵の73%で「ちがう物」と言い切っていた → 30%で46%）
// それより下で、上位にそれらしい答え（12%以上）があれば「〜ににたもの」として使う（rkMakeCard）
const RK_KNOWN=.3,RK_HINT=.12;
