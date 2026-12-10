'use strict';
/* ---- 画像からかく（2026-12-10 ユーザー指示「1日に3回だけ画像を使い、その画像の絵をお絵かきでかいてもらえる」）----
   えらんだ画像を、この端末の中だけで（どこにも送らない）色の数をへらした絵にして、おまかせと同じように少しずつかく。
   かいたあとは、ふつうの線・ぬりとして足したり消したり鑑定できる。
   2026-12-10 ユーザー「全然画像を読み取ってないのでもっと細かく」→ こまかくした：
   ・RK_PH_N×RK_PH_N（220）にちぢめ、ぼかしは軽く1回だけ。色は Lab（目で見た色の差）で k-means、RK_PH_K（16）色
   ・ばらばらの1画素だけ まわりの色にそろえる（細い線は残す）。4画素より小さいつぶは となりの色へ
   ・同じ色のつながった所を1つずつ形にしてぬる（t:'poly'）。形の大きい順にぬるので、穴の中の形は上にかさなる
   ・画像のふちの6割以上が同じ色なら背景として ぬらない（紙のまま）。そのときは形のまわりを黒っぽい線でかく
   回数：localStorage tr_photo {d:日付,n:回数}。1日 RK_PH_MAX 回。
   2026-12-10 ユーザー「回数が減るのはカード化したとき」→ 画像からかいた絵（rk.photo）を「カードにする」「スリーブにする」で保存したときに1回へる。
   rk.photo は rkClear（ぜんぶ消す・カードにしたあと など）で消える
   2026-12-10 ユーザー「もっと解像度高くしてキャラクターやモノだけを認識して書いて」→ 320px に。主役（キャラクター・物）を rkPhSubject で見つけ、
   そのまわりを切りだして紙いっぱいに、主役の所だけをかく（背景はかかない）。見つけられないとき（読みこめない・何も目立たない）は画像ぜんぶ */
const RK_PH_MAX=3,RK_PH_KEY='tr_photo',RK_PH_N=320,RK_PH_K=16;
const RK_PH_D8=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];   // 右から時計まわり（y は下向き）
const RK_PH_D4=[[1,0],[0,1],[-1,0],[0,-1]];
function rkPhDay(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function rkPhUsed(){try{const o=JSON.parse(localStorage.getItem(RK_PH_KEY)||'null');return o&&o.d===rkPhDay()?(o.n|0):0}catch(e){return 0}}
function rkPhLeft(){return Math.max(0,RK_PH_MAX-rkPhUsed())}
function rkPhSpend(){try{localStorage.setItem(RK_PH_KEY,JSON.stringify({d:rkPhDay(),n:rkPhUsed()+1}))}catch(e){}}
const rkPhMsg=t=>modal('<h3>画像からかく</h3><p class="sub">'+t+'</p>',[['とじる','ok','pri']]);
const RK_PH_OUT='きょうは もう'+RK_PH_MAX+'回 画像からかいた絵をカードにしました。あしたまた使えます。';
// 鑑定・スリーブにする の前：画像からかいた絵で、きょうの回数がもうないときは止める（true＝止めた）
async function rkPhBlock(){if(!rk.photo||rkPhLeft()>0)return false;await rkPhMsg(RK_PH_OUT);return true}
// カード・スリーブを保存したとき（screens.js rkJudge・sleeve.js slMake）
function rkPhCommit(){if(rk.photo){rkPhSpend();rk.photo=false}}

// ボタン：まず画像をえらぶ（iPhone はタップのすぐあとでないと開けないので、たしかめるのは えらんだあと）
function rkPhotoPick(){
  if(rk.busy)return;
  if(rkPhLeft()<=0){rkPhMsg(RK_PH_OUT);return}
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
    <p class="sub">画像の中のキャラクターや物を見つけて、それだけを絵にして かきます。カードにしたときに1回へります（きょうは あと${rkPhLeft()}回）。${rkLive().length?'<br>いまの絵は消えます。':''}<br>画像はこの中だけで使い、どこにも送りません。</p>`,[['かく','y','pri'],['やめる','n']]);
  if(v!=='y'||rkPhLeft()<=0||rk.busy){done();return}
  rk.busy=true;rkToolsUI();rkPhWait(true);
  let plan=null;
  try{
    let seg=null;try{seg=await rkPhSubject(L.im)}catch(e){console.warn('[photo seg]',e)}   // 見つけられなければ画像ぜんぶ
    plan=rkPhConvert(L.im,seg);
  }catch(e){console.error('[photo]',e);plan=null}
  finally{rkPhWait(false);rk.busy=false;rkToolsUI();done()}
  if(!plan||!plan.length){rkPhMsg('うまく絵にできませんでした。ほかの画像をえらんでください。');return}
  await rkPhDraw(plan);
}
// 紙の上の「さがしています…」（はじめての時は 見つける道具 約16MB を読むので少しかかる）
function rkPhWait(on){
  let d=document.getElementById('phwait');if(!on){if(d)d.remove();return}
  const pw=$('#padw');if(!pw||d)return;
  d=document.createElement('div');d.id='phwait';d.className='phwait';d.textContent='画像の中のキャラクターや物をさがしています…';pw.appendChild(d);
}

/* ---- キャラクターや物を見つける（2026-12-10 ユーザー「キャラクターやモノだけを認識して書いて」）----
   ・すきとおった所がある画像（切りぬいた絵）：すきとおっていない所がそのまま主役
   ・そのほか：U^2-Netp（目立つ物を見つけるモデル。js/photoseg/、ライセンスは LICENSE.txt）を ONNX Runtime Web で、この端末の中で動かす
   答え：{S, m}＝画像ぜんたいを S×S にのばしたときの、主役らしさ 0〜1（主役のかたまりだけ残す）。見つからなければ null */
const RK_PH_SEG='js/photoseg/',RK_PH_SS=320;
let rkPhSess=null;
function rkPhScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('script '+src));document.head.appendChild(s)})}
async function rkPhSession(){
  if(!rkPhSess)rkPhSess=(async()=>{
    if(typeof ort==='undefined')await rkPhScript(RK_PH_SEG+'ort.wasm.min.js');
    ort.env.wasm.wasmPaths=new URL(RK_PH_SEG,document.baseURI).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    return ort.InferenceSession.create(RK_PH_SEG+'u2netp.onnx',{executionProviders:['wasm']});
  })();
  try{return await rkPhSess}catch(e){rkPhSess=null;throw e}
}
async function rkPhSubject(im){
  const S=RK_PH_SS,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d',{willReadFrequently:true});
  x.imageSmoothingQuality='high';x.drawImage(im,0,0,S,S);
  let d=x.getImageData(0,0,S,S).data,m=new Float32Array(S*S);
  // 切りぬいた絵：すきとおった所が3%以上あり、ふちの半分以上がすきとおっている
  let tr=0,bt=0,bn=0;for(let i=0;i<S*S;i++){const a=d[i*4+3];if(a<128)tr++;const X=i%S,Y=(i/S)|0;if(X===0||Y===0||X===S-1||Y===S-1){bn++;if(a<128)bt++}}
  if(tr>=S*S*.03&&bt>=bn*.5){for(let i=0;i<S*S;i++)m[i]=d[i*4+3]/255}
  else{
    x.fillStyle='#fff';x.fillRect(0,0,S,S);x.drawImage(im,0,0,S,S);d=x.getImageData(0,0,S,S).data;
    let mx=1;for(let i=0;i<d.length;i+=4)mx=Math.max(mx,d[i],d[i+1],d[i+2]);
    const inp=new Float32Array(3*S*S),mean=[.485,.456,.406],sd=[.229,.224,.225];
    for(let i=0;i<S*S;i++)for(let ch=0;ch<3;ch++)inp[ch*S*S+i]=(d[i*4+ch]/mx-mean[ch])/sd[ch];
    const sess=await rkPhSession();
    const out=await sess.run({[sess.inputNames[0]]:new ort.Tensor('float32',inp,[1,3,S,S])});
    const o=out[sess.outputNames[0]].data;let mi=1e9,ma=-1e9;for(let i=0;i<S*S;i++){const v=o[i];if(v<mi)mi=v;if(v>ma)ma=v}
    for(let i=0;i<S*S;i++)m[i]=(o[i]-mi)/((ma-mi)||1);
  }
  // 主役のかたまり：いちばん大きいかたまりと、その15%以上のかたまりだけ残す（小さなごみは消す）
  const cm=new Int32Array(S*S).fill(-1),cs=[];
  for(let s=0;s<S*S;s++){if(cm[s]>=0||m[s]<.5)continue;const id=cs.length,st=[s];let n=0;cm[s]=id;
    while(st.length){const k=st.pop();n++;const X=k%S,Y=(k/S)|0;
      for(const[dx,dy]of RK_PH_D8){const A=X+dx,B=Y+dy;if(A<0||B<0||A>=S||B>=S)continue;const j=B*S+A;if(cm[j]<0&&m[j]>=.5){cm[j]=id;st.push(j)}}}
    cs.push(n)}
  if(!cs.length)return null;
  const big=Math.max(...cs),keep=cs.map(n=>n>=big*.15);let tot=0;cs.forEach((n,i)=>{if(keep[i])tot+=n});
  if(tot<S*S*.003||tot>S*S*.97)return null;
  for(let i=0;i<S*S;i++){if(m[i]>=.5){if(!keep[cm[i]])m[i]=0}}
  return{S,m};
}

// sRGB → Lab（色の差を目で見た差に近づける）
function rkPhLab(r,g,b){
  const f=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)},R=f(r),G=f(g),B=f(b);
  const h=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
  const x=h((R*.4124+G*.3576+B*.1805)/.95047),y=h(R*.2126+G*.7152+B*.0722),z=h((R*.0193+G*.1192+B*.9505)/1.08883);
  return[116*y-16,500*(x-y),200*(y-z)];
}
// 画像 → かく順の部品（random.js の S と同じ形：{poly,c} ぬる／{p,w,c} 線）。紙の 24〜488 におさめる
// seg（rkPhSubject）があれば、主役のまわりだけを切りだして紙いっぱいに大きくし、主役の所だけをかく
function rkPhConvert(im,seg){
  const N=RK_PH_N,NN=N*N,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;if(!iw||!ih)return null;
  let sx=0,sy=0,sw=iw,sh=ih;
  if(seg){const S=seg.S;let x0=S,y0=S,x1=-1,y1=-1;
    for(let i=0;i<S*S;i++)if(seg.m[i]>=.5){const X=i%S,Y=(i/S)|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y}
    if(x1<0)seg=null;
    else{const px=Math.max(x1-x0,y1-y0)*.03+1;x0=Math.max(0,x0-px);y0=Math.max(0,y0-px);x1=Math.min(S,x1+1+px);y1=Math.min(S,y1+1+px);
      sx=x0/S*iw;sy=y0/S*ih;sw=(x1-x0)/S*iw;sh=(y1-y0)/S*ih}}
  const sc=N/Math.max(sw,sh),dw=Math.max(1,Math.round(sw*sc)),dh=Math.max(1,Math.round(sh*sc)),ox=(N-dw)>>1,oy=(N-dh)>>1;
  const cv=document.createElement('canvas');cv.width=cv.height=N;const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.fillStyle='#fff';cx.fillRect(ox,oy,dw,dh);   // すきとおった所は白（紙）
  cx.imageSmoothingQuality='high';cx.drawImage(im,sx,sy,sw,sh,ox,oy,dw,dh);
  const D=cx.getImageData(0,0,N,N).data;
  // V：かく所。seg があれば主役らしさ（なめらかに読む）が0.5以上の所だけ
  const V=new Uint8Array(NN);
  const segAt=(u,v)=>{const S=seg.S,X=rkClamp(u*S-.5,0,S-1),Y=rkClamp(v*S-.5,0,S-1),x0=Math.floor(X),y0=Math.floor(Y),x1=Math.min(S-1,x0+1),y1=Math.min(S-1,y0+1),fx=X-x0,fy=Y-y0,M=seg.m;
    return(M[y0*S+x0]*(1-fx)+M[y0*S+x1]*fx)*(1-fy)+(M[y1*S+x0]*(1-fx)+M[y1*S+x1]*fx)*fy};
  for(let y=oy;y<oy+dh;y++)for(let x=ox;x<ox+dw;x++){
    if(!seg){V[y*N+x]=1;continue}
    const u=(sx+(x-ox+.5)/sc)/iw,v=(sy+(y-oy+.5)/sc)/ih;if(segAt(u,v)>=.5)V[y*N+x]=1}
  const inV=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&V[y*N+x]===1;
  const idx=[];for(let k=0;k<NN;k++)if(V[k])idx.push(k);
  if(idx.length<64)return null;
  // 軽いぼかし（1-2-1）を1回。主役の外の色はまぜない
  const R=new Float32Array(NN),G=new Float32Array(NN),B=new Float32Array(NN);
  for(const k of idx){const x=k%N,y=(k/N)|0;let r=0,g=0,b=0,n=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const w=(2-Math.abs(dx))*(2-Math.abs(dy)),i=(Y*N+X)*4;r+=D[i]*w;g+=D[i+1]*w;b+=D[i+2]*w;n+=w}
    R[k]=r/n;G[k]=g/n;B[k]=b/n}
  const La=new Float32Array(NN),Aa=new Float32Array(NN),Ba=new Float32Array(NN);
  for(const k of idx){const c=rkPhLab(R[k],G[k],B[k]);La[k]=c[0];Aa[k]=c[1];Ba[k]=c[2]}
  // k-means（Lab。はじめの色は k-means++、たねは決めうちなので同じ画像なら同じ絵）
  const rnd=rkRng(20261210),d2=(k,c)=>{const a=La[k]-c[0],b=Aa[k]-c[1],e=Ba[k]-c[2];return a*a+b*b+e*e};
  const smp=[];for(let i=0,st=Math.max(1,Math.floor(idx.length/4000));i<idx.length;i+=st)smp.push(idx[i]);
  const C=[];{const k=smp[Math.floor(rnd()*smp.length)];C.push([La[k],Aa[k],Ba[k]])}
  {const w=smp.map(k=>d2(k,C[0]));
    while(C.length<RK_PH_K){let tot=0;for(const v of w)tot+=v;if(tot<1)break;
      let t=rnd()*tot,j=0;for(;j<w.length-1;j++){t-=w[j];if(t<=0)break}const k=smp[j],c=[La[k],Aa[k],Ba[k]];C.push(c);
      smp.forEach((k,i)=>{const v=d2(k,c);if(v<w[i])w[i]=v})}}
  const K=C.length,Lb=new Int16Array(NN).fill(-1),RGB=C.map(()=>[255,255,255]);
  for(let it=0;it<12;it++){const S=C.map(()=>[0,0,0,0,0,0,0]);
    for(const k of idx){let bi=0,bd=1e18;for(let c=0;c<K;c++){const v=d2(k,C[c]);if(v<bd){bd=v;bi=c}}Lb[k]=bi;const s=S[bi];s[0]+=La[k];s[1]+=Aa[k];s[2]+=Ba[k];s[3]+=R[k];s[4]+=G[k];s[5]+=B[k];s[6]++}
    S.forEach((s,c)=>{if(s[6]){C[c]=[s[0]/s[6],s[1]/s[6],s[2]/s[6]];RGB[c]=[s[3]/s[6],s[4]/s[6],s[5]/s[6]]}})}
  // ばらばらの画素（まわり8つのうち同じ色が1つ以下）だけ、まわりで多い色にそろえる
  {const L2=Lb.slice();
    for(const k of idx){const x=k%N,y=(k/N)|0,cnt=new Uint8Array(K);let same=0;
      for(const[dx,dy]of RK_PH_D8){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const l=Lb[Y*N+X];cnt[l]++;if(l===Lb[k])same++}
      if(same<=1){let b=Lb[k],bc=0;cnt.forEach((v,c)=>{if(v>bc){bc=v;b=c}});L2[k]=b}}
    Lb.set(L2)}
  // つながった所（4方向）に分ける
  const comp=new Int32Array(NN);
  const label=()=>{comp.fill(-1);const cs=[];
    for(const s of idx){if(comp[s]>=0)continue;const lab=Lb[s],id=cs.length,st=[s],px=[];comp[s]=id;
      while(st.length){const k=st.pop();px.push(k);const x=k%N,y=(k/N)|0;
        for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const j=Y*N+X;if(comp[j]<0&&Lb[j]===lab){comp[j]=id;st.push(j)}}}
      cs.push({id,lab,px})}
    return cs};
  // 4画素より小さいつぶは、となりで多い色に
  for(let pass=0;pass<2;pass++){let ch=0;
    for(const c of label()){if(c.px.length>=4)continue;const cnt=new Array(K).fill(0);
      for(const k of c.px){const x=k%N,y=(k/N)|0;for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const l=Lb[Y*N+X];if(l!==c.lab)cnt[l]++}}
      let b=-1,bc=0;cnt.forEach((v,l)=>{if(v>bc){bc=v;b=l}});if(b>=0){for(const k of c.px)Lb[k]=b;ch++}}
    if(!ch)break}
  // 背景（主役を見つけられなかったときだけ）：画像のふちの6割以上をしめる色（ほぼ全部がその色なら背景にしない）
  let bg=-1;
  if(!seg){const bc=new Array(K).fill(0),ac=new Array(K).fill(0);let bn=0,bm=0;
    for(const k of idx){ac[Lb[k]]++;const x=k%N,y=(k/N)|0;if(x===ox||x===ox+dw-1||y===oy||y===oy+dh-1){bc[Lb[k]]++;bn++}}
    bc.forEach((v,c)=>{if(v>bm){bm=v;bg=c}});if(bm<bn*.6||ac[bg]>idx.length*.85)bg=-1}
  const comps=label().filter(c=>c.lab!==bg);
  // 色：ほんの少しあざやかに
  const fillC=RGB.map(c=>{const m=(c[0]+c[1]+c[2])/3;return'#'+c.map(v=>Math.round(rkClamp(m+(v-m)*1.08,0,255)).toString(16).padStart(2,'0')).join('')});
  const S0=464/N,toPaper=P=>P.map(([x,y])=>[24+(x+.5)*S0,24+(y+.5)*S0]);
  const area=P=>{let a=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]}return Math.abs(a)/2};
  const traceOf=(mark,id,s,eps)=>rkPhSimplify(rkPhTraceFat((x,y)=>x>=0&&y>=0&&x<N&&y<N&&mark[y*N+x]===id,s,N),eps);
  const plan=[];
  // 下ぬり：かく所のかたまりを、その中でいちばん多い色で先にぬる（すき間が白く残らない）
  const fgm=new Int32Array(NN).fill(-1),fgs=[];
  for(const s of idx){if(fgm[s]>=0||Lb[s]===bg)continue;const id=fgs.length,st=[s],cnt=new Array(K).fill(0);let n=0;fgm[s]=id;
    while(st.length){const k=st.pop();n++;cnt[Lb[k]]++;const x=k%N,y=(k/N)|0;
      for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const j=Y*N+X;if(fgm[j]<0&&Lb[j]!==bg){fgm[j]=id;st.push(j)}}}
    let dom=0;cnt.forEach((v,c)=>{if(v>cnt[dom])dom=c});fgs.push({id,s,n,dom})}
  for(const f of fgs.filter(f=>f.n>=12).sort((a,b)=>b.n-a.n).slice(0,40)){const P=traceOf(fgm,f.id,f.s,.8);if(P.length>=3){f.P=P;plan.push({poly:toPaper(P),c:fillC[f.dom]})}}
  // 色の形：大きい順（形のまわりの広さ。穴の中の形があとになる）
  const shapes=[];
  for(const c of comps){const P=traceOf(comp,c.id,c.px[0],.55);if(P.length<3)continue;shapes.push({P,a:area(P),c:fillC[c.lab]})}
  shapes.sort((a,b)=>b.a-a.a);
  for(const s of shapes.slice(0,6000))plan.push({poly:toPaper(s.P),c:s.c});
  // 主役を見つけた・背景があったときは、形のまわりを黒っぽい線で
  if(seg||bg>=0)for(const f of fgs)if(f.P&&f.n>=NN*.004)plan.push({p:toPaper([...f.P,f.P[0]]),w:3,c:'#2b2b2b'});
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
// かく：ぬり（何こかずつ。数が多いほど1回にまとめて、3秒くらいで）→ りんかくの線（少しずつ）。おまかせ（random.js rkRandomDraw）と同じやり方
async function rkPhDraw(plan){
  rkClear();rk.zoom={s:1,x:0,y:0};rkZoomApply();
  rk.busy=true;rk.auto=true;const jb=$('[data-act="judge"]');if(jb)jb.disabled=true;snd('magic');rkToolsUI();
  if(rk.t0==null)rk.t0=performance.now();
  const now=()=>Math.round(performance.now()-rk.t0),put=a=>{rkApply(rk.bctx,a);rk.actions.push(a)};
  const per=Math.max(5,Math.ceil(plan.filter(s=>s.poly).length/150));
  try{
    let i=0;
    for(const s of plan){
      if(!rk.pad)break;   // 画面を移った
      if(s.poly){put({t:'poly',p:rkPts(s.poly),c:s.c,ts:now()});if(++i%per===0){snd('poly');rkPaint();await rkFrame()}continue}
      const pts=rkPts(s.p),a={t:'s',c:s.c,w:s.w,p:[]};rk.cur=a;
      const st=Math.max(2,Math.ceil(pts.length/5));
      for(let j=0;j<pts.length;j+=st){for(const q of pts.slice(j,j+st)){q.t=now();a.p.push(q)}sndPen(true,'pen',.75);rkSchedule();await rkFrame()}
      rk.cur=null;sndPen(false);put(a);rkPaint();await rkFrame();
    }
    rk.photo=true;   // 画像からかいた絵（カードにしたら回数がへる）
  }finally{sndPen(false);rk.busy=false;rk.auto=false;rk.cur=null;if(jb)jb.disabled=false;rk.redo=[];rkPaint();rkToolsUI()}
}
