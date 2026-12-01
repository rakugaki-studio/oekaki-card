'use strict';
/* ---- 書き順も見て鑑定する（2026-11-30 ユーザー「もっと鑑定能力を上げて」）----
   読みとり（DoodleNet）は できあがった絵を画像として見る。こちらは「どこから・どの向きに・何本目の線を かいたか」の並びを読む
   1次元たたみこみのモデル（Quick, Draw! 345種類で学習。重みは seqnet_w.js の RK_SEQ_W、int8）。
   見ているところがちがうので、2つの答えを合わせると よく当たる（rkProbs の さいごで rkSeqMix）。
   学習・測定は scratchpad の seqtrain.html（特徴の作り方 seqfeat.js と同じ。ここを変えたら学習しなおし） */
const RK_SQ_L=96,RK_SQ_F=6;
let RK_SEQ_MIX=.4;   // 合わせる割合（書き順のモデルの重み）。テスト6900まいで決めた
// 線の点を間引く（Quick, Draw! の simplified と同じ RDP・eps 2、0〜255 の大きさで）
function rkSqRdp(p,eps){
  if(p.length<3)return p.slice();
  const keep=new Uint8Array(p.length);keep[0]=keep[p.length-1]=1;const st=[[0,p.length-1]];
  while(st.length){const[a,b]=st.pop();let mx=-1,mi=-1;const ax=p[a][0],ay=p[a][1],bx=p[b][0],by=p[b][1],dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy)||1;
    for(let i=a+1;i<b;i++){const d=Math.abs(dy*p[i][0]-dx*p[i][1]+bx*ay-by*ax)/L;if(d>mx){mx=d;mi=i}}
    if(mx>eps){keep[mi]=1;st.push([a,mi],[mi,b])}}
  return p.filter((_,i)=>keep[i]);
}
// 線の配列 [[[x,y],...],...] → 特徴（RK_SQ_L×RK_SQ_F）。点ごとに [x,y,dx,dy,線の始まり,点がある]
function rkSqFeat(strokes){
  let S=strokes.filter(s=>s.length);if(!S.length)return null;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const s of S)for(const[x,y]of s){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const sz=Math.max(x1-x0,y1-y0,1),k=255/sz;
  S=S.map(s=>rkSqRdp(s.map(([x,y])=>[(x-x0)*k,(y-y0)*k]),2));
  x0=1e9;y0=1e9;x1=-1e9;y1=-1e9;for(const s of S)for(const[x,y]of s){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const cx=(x0+x1)/2,cy=(y0+y1)/2,h=Math.max(x1-x0,y1-y0,1)/2,out=new Float32Array(RK_SQ_L*RK_SQ_F);
  let n=0,px=0,py=0;
  for(const s of S){for(let j=0;j<s.length&&n<RK_SQ_L;j++){const x=(s[j][0]-cx)/h,y=(s[j][1]-cy)/h,o=n*RK_SQ_F;
      out[o]=x;out[o+1]=y;out[o+2]=n?x-px:0;out[o+3]=n?y-py:0;out[o+4]=j===0?1:0;out[o+5]=1;px=x;py=y;n++}
    if(n>=RK_SQ_L)break}
  return n>=2?out:null;
}
// 重み：[たたみこみ k×C×O, バイアス O]×6 と [全結合 入×出, バイアス]×2（TF.js の getWeights の順）。int8＋出力ごとの倍率
const RK_SQ_SHAPES=[[5,6,64],[64],[5,64,64],[64],[5,64,128],[128],[5,128,128],[128],[3,128,192],[192],[3,192,192],[192],[192,384],[384],[384,345],[345]];
function rkSeqNet(){
  if(rkSeqNet.m!==undefined)return rkSeqNet.m;
  if(typeof RK_SEQ_W==='undefined')return rkSeqNet.m=null;
  const bin=atob(RK_SEQ_W),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const dv=new DataView(u8.buffer),T=[];let p=0;
  for(const sh of RK_SQ_SHAPES){const n=sh.reduce((a,b)=>a*b,1);
    if(sh.length===1){const f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=dv.getFloat32(p+4*i,true);p+=4*n;T.push(f);continue}
    const O=sh[sh.length-1],sc=new Float32Array(O);for(let i=0;i<O;i++)sc[i]=dv.getFloat32(p+4*i,true);p+=4*O;
    const f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=((u8[p+i]<<24)>>24)*sc[i%O];p+=n;p=(p+3)&~3;T.push(f)}
  return rkSeqNet.m=T;
}
// たたみこみ（padding same・relu）
function rkSqConv(x,L,C,W,b,K,O){
  const out=new Float32Array(L*O),acc=new Float32Array(O),h=(K-1)>>1;
  for(let t=0;t<L;t++){acc.set(b);
    for(let k=0;k<K;k++){const tt=t+k-h;if(tt<0||tt>=L)continue;const xo=tt*C;
      for(let c=0;c<C;c++){const v=x[xo+c];if(!v)continue;const wo=(k*C+c)*O;for(let o=0;o<O;o++)acc[o]+=v*W[wo+o]}}
    const oo=t*O;for(let o=0;o<O;o++)out[oo+o]=acc[o]>0?acc[o]:0}
  return out;
}
function rkSqPool(x,L,C){const L2=L>>1,out=new Float32Array(L2*C);for(let t=0;t<L2;t++)for(let c=0;c<C;c++){const a=x[2*t*C+c],b=x[(2*t+1)*C+c];out[t*C+c]=a>b?a:b}return out}
function rkSqDense(x,W,b,I,O,relu){const out=Float32Array.from(b);for(let i=0;i<I;i++){const v=x[i];if(!v)continue;const wo=i*O;for(let o=0;o<O;o++)out[o]+=v*W[wo+o]}if(relu)for(let o=0;o<O;o++)if(out[o]<0)out[o]=0;return out}
// 確からしさ（345）。書き順が読めないときは null
function rkSeqProbs(actions){
  const T=rkSeqNet();if(!T)return null;
  const strokes=actions.filter(a=>a.t==='s'&&!a.er&&a.p&&a.p.length).map(a=>a.p.map(q=>[q.x,q.y]));
  const f=rkSqFeat(strokes);if(!f)return null;
  let x=rkSqConv(f,96,6,T[0],T[1],5,64);x=rkSqConv(x,96,64,T[2],T[3],5,64);x=rkSqConv(x,96,64,T[4],T[5],5,128);x=rkSqPool(x,96,128);
  x=rkSqConv(x,48,128,T[6],T[7],5,128);x=rkSqConv(x,48,128,T[8],T[9],3,192);x=rkSqPool(x,48,192);x=rkSqConv(x,24,192,T[10],T[11],3,192);
  const g=new Float32Array(192);for(let t=0;t<24;t++)for(let c=0;c<192;c++){const v=x[t*192+c];if(v>g[c])g[c]=v}
  const h=rkSqDense(g,T[12],T[13],192,384,true),z=rkSqDense(h,T[14],T[15],384,345,false);
  let m=-1e9;for(const v of z)if(v>m)m=v;let s=0;for(let i=0;i<345;i++){z[i]=Math.exp(z[i]-m);s+=z[i]}for(let i=0;i<345;i++)z[i]/=s;
  return z;
}
// rkProbs の答え（380）に書き順の答えを合わせる。Quick, Draw! の345種類のところだけ（ハート等の35種類はそのまま）
function rkSeqMix(probs,actions){
  if(!RK_SEQ_MIX)return;let q;try{q=rkSeqProbs(actions)}catch(e){q=null}if(!q)return;
  let m=0;for(let i=0;i<345;i++)m+=probs[i];
  for(let i=0;i<345;i++)probs[i]=(1-RK_SEQ_MIX)*probs[i]+RK_SEQ_MIX*q[i]*m;
}
