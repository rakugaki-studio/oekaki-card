'use strict';
/* ---- 画像からかく（2026-12-10 ユーザー指示「1日に3回だけ画像を使い、その画像の絵をお絵かきでかいてもらえる」）----
   えらんだ画像を、この端末の中だけで（どこにも送らない）色の数をへらした絵にして、おまかせと同じように少しずつかく。
   かいたあとは、ふつうの線・ぬりとして足したり消したり鑑定できる。
   ・色：RK_PH_N×RK_PH_N にちぢめてぼかし、k-means で RK_PH_K 色 → 同じ色のつながった所ごとに形をぬる（t:'poly'、大きい所から）
   ・画像のふちに多い色（背景）はぬらない（紙のまま）。背景があれば、のこった形のりんかくを黒っぽい線でかく
   ・大きな所はりんかくを、その色をこくした線でかく
   回数：localStorage tr_photo {d:日付,n:回数}。1日 RK_PH_MAX 回。「かく」を押して絵にできたときに1回へる */
const RK_PH_MAX=3,RK_PH_KEY='tr_photo',RK_PH_N=128,RK_PH_K=7;
const RK_PH_D8=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];   // 右から時計まわり（y は下向き）
function rkPhDay(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function rkPhUsed(){try{const o=JSON.parse(localStorage.getItem(RK_PH_KEY)||'null');return o&&o.d===rkPhDay()?(o.n|0):0}catch(e){return 0}}
function rkPhLeft(){return Math.max(0,RK_PH_MAX-rkPhUsed())}
function rkPhSpend(){try{localStorage.setItem(RK_PH_KEY,JSON.stringify({d:rkPhDay(),n:rkPhUsed()+1}))}catch(e){}}
const rkPhMsg=t=>modal('<h3>画像からかく</h3><p class="sub">'+t+'</p>',[['とじる','ok','pri']]);

// ボタン：まず画像をえらぶ（iPhone はタップのすぐあとでないと開けないので、たしかめるのは えらんだあと）
function rkPhotoPick(){
  if(rk.busy)return;
  if(rkPhLeft()<=0){rkPhMsg('きょうはもう'+RK_PH_MAX+'回つかいました。あしたまた使えます。');return}
  const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.style.display='none';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];inp.remove();if(f)rkPhotoFile(f)};
  document.body.appendChild(inp);inp.click();
}
function rkPhLoad(src){return new Promise((res,rej)=>{const url=typeof src==='string'?src:URL.createObjectURL(src),im=new Image();im.onload=()=>res({im,url});im.onerror=()=>rej(new Error('load'));im.src=url})}
async function rkPhotoFile(file){
  if(rk.busy)return;
  let L;try{L=await rkPhLoad(file)}catch(e){rkPhMsg('この画像はよみこめませんでした。ほかの画像をえらんでください。');return}
  const done=()=>{if(L.url.startsWith('blob:'))URL.revokeObjectURL(L.url)};
  const v=await modal(`<h3>画像からかく</h3><div style="text-align:center;margin:8px 0"><img src="${L.url}" alt="" style="max-width:180px;max-height:180px;border:2px solid #2b2b2b;border-radius:6px;background:#fff"></div>
    <p class="sub">この画像を絵にして かきます（きょうは あと${rkPhLeft()}回）。${rkLive().length?'<br>いまの絵は消えます。':''}<br>画像はこの中だけで使い、どこにも送りません。</p>`,[['かく','y','pri'],['やめる','n']]);
  if(v!=='y'||rkPhLeft()<=0||rk.busy){done();return}
  let plan=null;try{plan=rkPhConvert(L.im)}catch(e){plan=null}
  done();
  if(!plan||!plan.length){rkPhMsg('うまく絵にできませんでした。ほかの画像をえらんでください。');return}   // 回数はへらさない
  rkPhSpend();
  await rkPhDraw(plan);
}

// 画像 → かく順の部品（random.js の S と同じ形：{poly,c} ぬる／{p,w,c} 線）。紙の 24〜488 におさめる
function rkPhConvert(im){
  const N=RK_PH_N,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;if(!iw||!ih)return null;
  const sc=N/Math.max(iw,ih),dw=Math.max(1,Math.round(iw*sc)),dh=Math.max(1,Math.round(ih*sc)),ox=(N-dw)>>1,oy=(N-dh)>>1;
  const cv=document.createElement('canvas');cv.width=cv.height=N;const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.imageSmoothingQuality='high';cx.drawImage(im,ox,oy,dw,dh);
  const D=cx.getImageData(0,0,N,N).data,inImg=(x,y)=>x>=ox&&x<ox+dw&&y>=oy&&y<oy+dh;
  // ぼかし（3×3）。すきとおった所は白（紙）とみなす
  const R=new Float32Array(N*N),G=new Float32Array(N*N),B=new Float32Array(N*N),V=new Uint8Array(N*N),idx=[];
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(!inImg(x,y))continue;const k=y*N+x;V[k]=1;idx.push(k);let r=0,g=0,b=0,n=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(!inImg(X,Y))continue;const i=(Y*N+X)*4,a=D[i+3]/255;r+=D[i]*a+255*(1-a);g+=D[i+1]*a+255*(1-a);b+=D[i+2]*a+255*(1-a);n++}
    R[k]=r/n;G[k]=g/n;B[k]=b/n}
  if(idx.length<64)return null;
  {const R2=R.slice(),G2=G.slice(),B2=B.slice();   // もう1回ぼかす（こまかい模様で色がばらけないように）
    for(const k of idx){const x=k%N,y=(k/N)|0;let r=0,g=0,b=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(!inImg(X,Y))continue;const j=Y*N+X;r+=R2[j];g+=G2[j];b+=B2[j];n++}R[k]=r/n;G[k]=g/n;B[k]=b/n}}
  // k-means（はじめの色は k-means++、たねは決めうちなので同じ画像なら同じ絵）
  const rnd=rkRng(20261210),d2=(k,c)=>{const dr=R[k]-c[0],dg=G[k]-c[1],db=B[k]-c[2];return dr*dr*.3+dg*dg*.59+db*db*.11};
  const smp=[];for(let i=0,st=Math.max(1,Math.floor(idx.length/3000));i<idx.length;i+=st)smp.push(idx[i]);
  const C=[];{const k=smp[Math.floor(rnd()*smp.length)];C.push([R[k],G[k],B[k]])}
  while(C.length<RK_PH_K){let tot=0;const w=smp.map(k=>{let m=1e18;for(const c of C)m=Math.min(m,d2(k,c));tot+=m;return m});if(tot<1)break;
    let t=rnd()*tot,j=0;for(;j<w.length-1;j++){t-=w[j];if(t<=0)break}const k=smp[j];C.push([R[k],G[k],B[k]])}
  const Lb=new Int8Array(N*N).fill(-1);
  for(let it=0;it<10;it++){const S=C.map(()=>[0,0,0,0]);
    for(const k of idx){let bi=0,bd=1e18;for(let c=0;c<C.length;c++){const v=d2(k,C[c]);if(v<bd){bd=v;bi=c}}Lb[k]=bi;const s=S[bi];s[0]+=R[k];s[1]+=G[k];s[2]+=B[k];s[3]++}
    S.forEach((s,c)=>{if(s[3])C[c]=[s[0]/s[3],s[1]/s[3],s[2]/s[3]]})}
  // こまかいつぶを、まわりで多い色にそろえる（2回）
  for(let pass=0;pass<3;pass++){const L2=Lb.slice();
    for(const k of idx){const x=k%N,y=(k/N)|0,cnt=new Array(C.length).fill(0);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=N||Y>=N)continue;const l=Lb[Y*N+X];if(l>=0)cnt[l]++}
      let b=Lb[k],bc=cnt[b];cnt.forEach((v,c)=>{if(v>bc){bc=v;b=c}});L2[k]=b}
    Lb.set(L2)}
  const D4=RK_PH_D8.filter((_,i)=>i%2===0);
  for(let pass=0;pass<2;pass++){
    const cm=new Int32Array(N*N).fill(-1);let id=0;
    for(const s of idx){if(cm[s]>=0)continue;const lab=Lb[s],st=[s],px=[];cm[s]=id;
      while(st.length){const k=st.pop();px.push(k);const x=k%N,y=(k/N)|0;for(const[dx,dy]of D4){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=N||Y>=N)continue;const j=Y*N+X;if(cm[j]<0&&V[j]&&Lb[j]===lab){cm[j]=id;st.push(j)}}}
      if(px.length<24){const cnt=new Array(C.length).fill(0);
        for(const k of px){const x=k%N,y=(k/N)|0;for(const[dx,dy]of D4){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=N||Y>=N)continue;const j=Y*N+X;if(V[j]&&Lb[j]!==lab)cnt[Lb[j]]++}}
        let b=-1,bc=0;cnt.forEach((v,c)=>{if(v>bc){bc=v;b=c}});if(b>=0)for(const k of px)Lb[k]=b}
      id++}
  }
  // 背景：画像のふちの45%以上をしめる色（ほぼ全部がその色なら背景にしない）
  const bc=new Array(C.length).fill(0),ac=new Array(C.length).fill(0);let bn=0;
  for(const k of idx){ac[Lb[k]]++;const x=k%N,y=(k/N)|0;if(x===ox||x===ox+dw-1||y===oy||y===oy+dh-1){bc[Lb[k]]++;bn++}}
  let bg=-1,bm=0;bc.forEach((v,c)=>{if(v>bm){bm=v;bg=c}});if(bm<bn*.45||ac[bg]>idx.length*.85)bg=-1;
  // 同じ色のつながった所（4方向）
  const comp=new Int32Array(N*N).fill(-1),comps=[];
  const flood=(s,ok,mark,id)=>{const st=[s];mark[s]=id;let n=0;while(st.length){const k=st.pop();n++;const x=k%N,y=(k/N)|0;
    for(const[dx,dy]of RK_PH_D8.filter((_,i)=>i%2===0)){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=N||Y>=N)continue;const j=Y*N+X;if(mark[j]<0&&ok(j)){mark[j]=id;st.push(j)}}}return n};
  for(const s of idx){if(comp[s]>=0||Lb[s]===bg)continue;const lab=Lb[s],id=comps.length;const n=flood(s,j=>V[j]&&Lb[j]===lab,comp,id);comps.push({id,lab,n,s})}
  // 色：少しあざやかに（絵らしく）／りんかく：その色をこく
  const hex=(c,boost,mul)=>{const m=(c[0]+c[1]+c[2])/3;return'#'+c.map(v=>Math.round(rkClamp((m+(v-m)*boost)*mul,0,255)).toString(16).padStart(2,'0')).join('')};
  const fillC=C.map(c=>hex(c,1.18,1)),lineC=C.map(c=>hex(c,1.1,.45));
  const S0=464/N,toPaper=P=>P.map(([x,y])=>[24+(x+.5)*S0,24+(y+.5)*S0]);
  const plan=[],big=[],minA=6;
  const list=comps.filter(c=>c.n>=minA).sort((a,b)=>b.n-a.n).slice(0,220);
  const traceOf=(mark,id,s,eps)=>rkPhSimplify(rkPhTraceFat((x,y)=>x>=0&&y>=0&&x<N&&y<N&&mark[y*N+x]===id,s,N),eps);
  // 下ぬり：背景でない所のかたまりを、その中でいちばん多い色で先にぬる（すき間や小さなかたまりが白く残らない）
  const fgm=new Int32Array(N*N).fill(-1),fgs=[];{let id=0;
    for(const s of idx){if(fgm[s]>=0||Lb[s]===bg)continue;const n=flood(s,j=>V[j]&&Lb[j]!==bg,fgm,id);fgs.push({id,s,n});id++}}
  const domOf=id=>{const cnt=new Array(C.length).fill(0);for(const k of idx)if(fgm[k]===id)cnt[Lb[k]]++;let b=0;cnt.forEach((v,c)=>{if(v>cnt[b])b=c});return b};
  for(const f of fgs.filter(f=>f.n>=minA).sort((a,b)=>b.n-a.n).slice(0,30)){const P=traceOf(fgm,f.id,f.s,1);if(P.length>=3){f.P=P;plan.push({poly:toPaper(P),c:fillC[domOf(f.id)]})}}
  for(const c of list){const P=traceOf(comp,c.id,c.s,.9);if(P.length<3)continue;
    plan.push({poly:toPaper(P),c:fillC[c.lab]});if(c.n>=N*N*.012&&big.length<40)big.push({p:toPaper([...P,P[0]]),w:3.5,c:lineC[c.lab]})}
  plan.push(...big);
  // 背景があれば、背景でない所のかたまりのりんかくを黒っぽい線で
  if(bg>=0)for(const f of fgs)if(f.P&&f.n>=N*N*.01)plan.push({p:toPaper([...f.P,f.P[0]]),w:6,c:'#2b2b2b'});
  return plan;
}
// りんかくをたどる（ムーア近傍）。s はかたまりの いちばん上の左の画素（左どなりは外）
function rkPhTrace(inside,s,N){
  const sx=s%N,sy=(s/N)|0,P=[[sx,sy]];let x=sx,y=sy,dir=4;
  for(let step=0;step<N*N*2;step++){
    let found=false;
    for(let k=1;k<=8;k++){const d=(dir+k)%8,X=x+RK_PH_D8[d][0],Y=y+RK_PH_D8[d][1];
      if(inside(X,Y)){const bd=(dir+k+7)%8,bx=x+RK_PH_D8[bd][0],by=y+RK_PH_D8[bd][1];x=X;y=Y;
        const nd=RK_PH_D8.findIndex(v=>v[0]===bx-x&&v[1]===by-y);dir=nd<0?4:nd;found=true;break}}
    if(!found||(x===sx&&y===sy))break;
    P.push([x,y]);
  }
  return P;
}
// 1画素（4方向）ふくらませた形のりんかく。はじまりは s の上（いちばん上の行が0なら左）
function rkPhTraceFat(inside,s,N){
  const fat=(x,y)=>inside(x,y)||inside(x-1,y)||inside(x+1,y)||inside(x,y-1)||inside(x,y+1);
  const sx=s%N,sy=(s/N)|0,t=sy>0?s-N:sx>0?s-1:s;
  return rkPhTrace((x,y)=>x>=0&&y>=0&&x<N&&y<N&&fat(x,y),t,N);
}
// 点をへらす（ダグラス・ポイカー）
function rkPhSimplify(P,eps){
  if(P.length<4)return P;
  const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];
  while(st.length){const[a,b]=st.pop();const[ax,ay]=P[a],[bx,by]=P[b],L=Math.hypot(bx-ax,by-ay)||1;let mi=-1,md=0;
    for(let i=a+1;i<b;i++){const d=L>1e-6?Math.abs((bx-ax)*(ay-P[i][1])-(ax-P[i][0])*(by-ay))/L:Math.hypot(P[i][0]-ax,P[i][1]-ay);if(d>md){md=d;mi=i}}
    if(md>eps&&mi>0){keep[mi]=1;st.push([a,mi],[mi,b])}}
  return P.filter((_,i)=>keep[i]);
}
// かく：ぬり（何こかずつ）→ りんかくの線（少しずつ）。おまかせ（random.js rkRandomDraw）と同じやり方
async function rkPhDraw(plan){
  rkClear();rk.zoom={s:1,x:0,y:0};rkZoomApply();
  rk.busy=true;rk.auto=true;const jb=$('[data-act="judge"]');if(jb)jb.disabled=true;snd('magic');rkToolsUI();
  if(rk.t0==null)rk.t0=performance.now();
  const now=()=>Math.round(performance.now()-rk.t0),put=a=>{rkApply(rk.bctx,a);rk.actions.push(a)};
  try{
    let i=0;
    for(const s of plan){
      if(!rk.pad)break;   // 画面を移った
      if(s.poly){put({t:'poly',p:rkPts(s.poly),c:s.c,ts:now()});if(i++%5===0){snd('poly');rkPaint();await rkFrame()}continue}
      const pts=rkPts(s.p),a={t:'s',c:s.c,w:s.w,p:[]};rk.cur=a;
      const per=Math.max(2,Math.ceil(pts.length/5));
      for(let j=0;j<pts.length;j+=per){for(const q of pts.slice(j,j+per)){q.t=now();a.p.push(q)}sndPen(true,'pen',.75);rkSchedule();await rkFrame()}
      rk.cur=null;sndPen(false);put(a);rkPaint();await rkFrame();
    }
  }finally{sndPen(false);rk.busy=false;rk.auto=false;rk.cur=null;if(jb)jb.disabled=false;rk.redo=[];rkPaint();rkToolsUI()}
}
