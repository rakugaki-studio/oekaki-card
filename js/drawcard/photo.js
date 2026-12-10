'use strict';
/* ---- 画像からかく（2026-12-10 ユーザー指示「1日に3回だけ画像を使い、その画像の絵をお絵かきでかいてもらえる」）----
   えらんだ画像を、この端末の中だけで（どこにも送らない）色の数をへらした絵にして、おまかせと同じように少しずつかく。
   かいたあとは、ふつうの線・ぬりとして足したり消したり鑑定できる。
   回数：localStorage tr_photo {d:日付,n:回数}。1日 RK_PH_MAX 回。
   ・2026-12-10 ユーザー「回数が減るのはカード化したとき」→ 画像からかいた絵（rk.photo）を「カードにする」「スリーブにする」で保存したときに1回へる。
     rk.photo は rkClear（ぜんぶ消す・カードにしたあと など）で消える
   ・2026-12-10 ユーザー「全然画像を読み取ってないのでもっと細かく」→ 色は Lab で k-means 16色、同じ色のつながった所を1つずつ形にしてぬる
   ・2026-12-10 ユーザー「キャラクターやモノだけを認識して書いて」→ 主役を rkPhSubject で見つけ、そのまわりを切りだして紙いっぱいに、主役の所だけをかく
   ・2026-12-10 ユーザー「もっとキャラクターの認識度を上げて」「切り抜きがうまくいかない場合がある」→
     見つけたあと色で広げる rkPhRefine ＋ かく前に切りぬきを見せて、指でなおせる rkPhEdit（のこす・けす・画像ぜんぶ）
     （大きいモデル silueta 44MB もためしたが、ねこの体やオウムの尾が欠けて よくならなかった）
   ・同じとき「もっと解像度高くして」「若干デフォルメにして」→ RK_PH_N=448（紙 512 の中の 464 とほぼ同じ）。
     デフォルメ：たて長の主役（立っているキャラ）は頭のあたりを約1.18倍にふくらませる。それ以外はまん中を少しだけ。
     形のかどを少し丸め（チャイキン1回）、色を少しあざやかに、まわりの線を太めに */
/* ・2026-12-11 ユーザー「3回を使い終わった後、1日1回 かいたカードをXに投稿したら 回数が2回増える」→
     tr_photo に b（きょう ふえた回数）を足した。3回ぜんぶ使ったあとに「Xに投稿」でXをひらいたら（share.js rkShareCard）rkPhBonus で +RK_PH_BONUS。
     投稿したかどうかはXから分からないので、Xの投稿画面（または共有画面）をひらけたときに数える */
const RK_PH_MAX=3,RK_PH_BONUS=2,RK_PH_KEY='tr_photo',RK_PH_N=448,RK_PH_K=16;
const RK_PH_D8=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];   // 右から時計まわり（y は下向き）
const RK_PH_D4=[[1,0],[0,1],[-1,0],[0,-1]];
function rkPhDay(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
// きょうの記録 {d:日付,n:使った回数,b:Xに投稿してふえた回数}（日がかわったら空）
function rkPhRec(){try{const o=JSON.parse(localStorage.getItem(RK_PH_KEY)||'null');return o&&o.d===rkPhDay()?{d:o.d,n:o.n|0,b:o.b|0}:{d:rkPhDay(),n:0,b:0}}catch(e){return{d:rkPhDay(),n:0,b:0}}}
function rkPhPut(o){try{localStorage.setItem(RK_PH_KEY,JSON.stringify(o))}catch(e){}}
function rkPhUsed(){return rkPhRec().n}
function rkPhMax(){return RK_PH_MAX+rkPhRec().b}
function rkPhLeft(){const o=rkPhRec();return Math.max(0,RK_PH_MAX+o.b-o.n)}
function rkPhSpend(){const o=rkPhRec();o.n++;rkPhPut(o)}
// Xに投稿でふやせるか：きょうの3回をぜんぶ使って、まだふやしていない
function rkPhCanBonus(){const o=rkPhRec();return!o.b&&o.n>=RK_PH_MAX}
// Xをひらけたとき（share.js）。ふえたら true
function rkPhBonus(){if(!rkPhCanBonus())return false;const o=rkPhRec();o.b=RK_PH_BONUS;rkPhPut(o);if(typeof rkToolsUI==='function')try{rkToolsUI()}catch(e){}return true}
const rkPhMsg=t=>modal('<h3>画像からかく</h3><p class="sub">'+t+'</p>',[['とじる','ok','pri']]);
const rkPhOut=()=>'きょうは もう'+rkPhMax()+'回 画像からかいた絵をカードにしました。'
  +(rkPhCanBonus()?`<br>作ったカードを<b>Xに投稿すると、きょうは あと${RK_PH_BONUS}回</b> 使えます（1日1回）。`:'あしたまた使えます。');
// 鑑定・スリーブにする の前：画像からかいた絵で、きょうの回数がもうないときは止める（true＝止めた）
async function rkPhBlock(){if(!rk.photo||rkPhLeft()>0)return false;await rkPhMsg(rkPhOut());return true}
// カード・スリーブを保存したとき（screens.js rkJudge・sleeve.js slMake）
function rkPhCommit(){if(rk.photo){rkPhSpend();rk.photo=false}}

// ボタン：まず画像をえらぶ（iPhone はタップのすぐあとでないと開けないので、たしかめるのは えらんだあと）
function rkPhotoPick(){
  if(rk.busy)return;
  if(rkPhLeft()<=0){rkPhMsg(rkPhOut());return}
  const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.style.display='none';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];inp.remove();if(f)rkPhotoFile(f)};
  document.body.appendChild(inp);inp.click();
}
function rkPhLoad(src){return new Promise((res,rej)=>{const url=typeof src==='string'?src:URL.createObjectURL(src),im=new Image();im.onload=()=>res({im,url});im.onerror=()=>rej(new Error('load'));im.src=url})}
// 画像をえらんだ → 主役をさがす → 切りぬきを見せる（なおせる）→ かく
async function rkPhotoFile(file){
  if(rk.busy)return;
  let L;try{L=await rkPhLoad(file)}catch(e){rkPhMsg('この画像はよみこめませんでした。ほかの画像をえらんでください。');return}
  const done=()=>{if(L.url.startsWith('blob:'))URL.revokeObjectURL(L.url)};
  rk.busy=true;rkToolsUI();rkPhWait('画像の中のキャラクターや物をさがしています…');
  let seg=null;
  try{seg=await rkPhSubject(L.im,p=>rkPhWait('見つける道具をよみこんでいます… '+Math.round(p*100)+'%（はじめの1回だけ）'))}
  catch(e){console.warn('[photo seg]',e);seg=null}   // 見つけられなければ画像ぜんぶから（切りぬきで けせる）
  finally{rkPhWait(false);rk.busy=false;rkToolsUI()}
  rkPhClipLoad().catch(e=>console.warn('[photo clip]',e));   // 何の絵かを見る道具（24MB）を、切りぬきをなおしている間に読んでおく
  const ed=await rkPhEdit(L,seg);
  if(ed===false||rkPhLeft()<=0||rk.busy){done();return}
  if(ed==='empty'){done();rkPhMsg('かく所がありません。「のこす」で、かきたい所をなぞってください。');return}
  rk.busy=true;rkToolsUI();rkPhWait('絵にしています…');
  let plan=null;
  await rkFrame();
  try{plan=rkPhConvert(L.im,ed)}catch(e){console.error('[photo]',e);plan=null}
  finally{rkPhWait(false);rk.busy=false;rkToolsUI();done()}
  if(!plan||!plan.length){rkPhMsg('うまく絵にできませんでした。ほかの画像をえらんでください。');return}
  await rkPhDraw(plan);
  // かきおわってから、何の絵かを見る（かいている間に動かすと絵がかくつくので）。鑑定はこの答えを待って使う。rkClear で消える
  if(rk.photo)rk.phRec=rkPhClassify(L.im,ed,['crop','mask','full']).catch(e=>{console.warn('[photo clip]',e);return null});
}
// 紙の上のお知らせ（false で消す）
function rkPhWait(t){
  let d=document.getElementById('phwait');if(!t){if(d)d.remove();return}
  const pw=$('#padw');if(!pw)return;
  if(!d){d=document.createElement('div');d.id='phwait';d.className='phwait';pw.appendChild(d)}
  d.textContent=t;
}

/* ---- キャラクターや物を見つける ----
   ・すきとおった所がある画像（切りぬいた絵）：すきとおっていない所がそのまま主役
   ・そのほか：U^2-Netp（目立つ物を見つけるモデル。js/photoseg/、ライセンスは LICENSE.txt）を ONNX Runtime Web で、この端末の中で動かす
   答え：{S, m}＝画像ぜんたいを S×S にのばしたときの、主役らしさ 0〜1（.5以上が主役） */
const RK_PH_SEG='js/photoseg/',RK_PH_SS=320;
let rkPhSess=null;
function rkPhScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('script '+src));document.head.appendChild(s)})}
// モデル（4.6MB）を、どこまで読んだか見せながら読む
async function rkPhFetch(url,onp){
  const r=await fetch(url);if(!r.ok)throw new Error('fetch '+r.status);
  const n=+r.headers.get('content-length')||0;if(!r.body||!n||!onp)return new Uint8Array(await r.arrayBuffer());
  const rd=r.body.getReader(),parts=[];let got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onp(Math.min(1,got/n))}
  const out=new Uint8Array(got);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out;
}
async function rkPhOrt(){
  if(typeof ort==='undefined')await rkPhScript(RK_PH_SEG+'ort.wasm.min.js');
  ort.env.wasm.wasmPaths=new URL(RK_PH_SEG,document.baseURI).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
}
async function rkPhSession(onp){
  if(!rkPhSess)rkPhSess=(async()=>{
    await rkPhOrt();
    const buf=await rkPhFetch(RK_PH_SEG+'u2netp.onnx',onp);
    return ort.InferenceSession.create(buf,{executionProviders:['wasm']});
  })();
  try{return await rkPhSess}catch(e){rkPhSess=null;throw e}
}
async function rkPhSubject(im,onp){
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
    const sess=await rkPhSession(onp);
    if(onp)rkPhWait('画像の中のキャラクターや物をさがしています…');
    const out=await sess.run({[sess.inputNames[0]]:new ort.Tensor('float32',inp,[1,3,S,S])});
    const o=out[sess.outputNames[0]].data;let mi=1e9,ma=-1e9;for(let i=0;i<S*S;i++){const v=o[i];if(v<mi)mi=v;if(v>ma)ma=v}
    for(let i=0;i<S*S;i++)m[i]=(o[i]-mi)/((ma-mi)||1);
    m=rkPhRefine(m,d,S);
  }
  // 主役のかたまり：いちばん大きいかたまりと、その15%以上のかたまりだけ残す（小さなごみは消す）
  const cs=rkPhBlobs(m,S);
  if(!cs.list.length)return null;
  const big=Math.max(...cs.list),keep=cs.list.map(n=>n>=big*.15);let tot=0;cs.list.forEach((n,i)=>{if(keep[i])tot+=n});
  if(tot<S*S*.003||tot>S*S*.97)return null;
  for(let i=0;i<S*S;i++)if(m[i]>=.5&&!keep[cs.id[i]])m[i]=0;
  return{S,m};
}
/* ---- 画像が何かを見る（2026-12-11 ユーザー「画像から描いた絵の鑑定を直す道具を入れて」）----
   鑑定の読みとり（DoodleNet など）はペンの線しか見ないので、画像からかいた絵（ぬりの形）は ドラゴン→テントウムシ のようにまちがえる。
   そこで、もとの画像を TinyCLIP（js/photoseg/tinyclip.onnx、MIT）で見て、図鑑の物（RK_LABELS）のどれに近いかを決める。
   物の名前の「ことばの特徴」は前もって計算して clip_labels.bin（380×512、int8）に入れてある（"a drawing of a 〜." など5つの言い方の平均）。
   答えは rkRecognize と同じ形 {top,known,grp,gp,gs} で rk.phRec に入れ、鑑定（screens.js rkJudge）が線の読みとりのかわりに使う。
   画像はこの端末の中だけで調べる。 */
let rkPhClipS=null;
async function rkPhClipLoad(){
  if(!rkPhClipS)rkPhClipS=(async()=>{
    await rkPhOrt();
    const[buf,eb]=await Promise.all([rkPhFetch(RK_PH_SEG+'tinyclip.onnx'),fetch(RK_PH_SEG+'clip_labels.bin').then(r=>{if(!r.ok)throw new Error('labels '+r.status);return r.arrayBuffer()})]);
    const q=new Int8Array(eb),D=512,N=q.length/D;if(N!==RK_LABELS.length)throw new Error('labels '+N);
    const E=new Float32Array(q.length);for(let i=0;i<N;i++){let n=0;for(let k=0;k<D;k++)n+=q[i*D+k]*q[i*D+k];n=Math.sqrt(n)||1;for(let k=0;k<D;k++)E[i*D+k]=q[i*D+k]/n}
    const sess=await ort.InferenceSession.create(buf,{executionProviders:['wasm']});
    return{sess,E,D,N};
  })();
  try{return await rkPhClipS}catch(e){rkPhClipS=null;throw e}
}
const RK_PH_CM=[.48145466,.4578275,.40821073],RK_PH_CD=[.26862954,.26130258,.27577711];
// 224×224 の絵 → 画像の特徴（長さ1）
async function rkPhClipEmbed(M,cv){
  const d=cv.getContext('2d').getImageData(0,0,224,224).data,f=new Float32Array(3*50176);
  for(let i=0;i<50176;i++)for(let k=0;k<3;k++)f[k*50176+i]=(d[i*4+k]/255-RK_PH_CM[k])/RK_PH_CD[k];
  const ids=new ort.Tensor('int64',BigInt64Array.from([49406n,49407n]),[1,2]),am=new ort.Tensor('int64',BigInt64Array.from([1n,1n]),[1,2]);
  const r=await M.sess.run({input_ids:ids,attention_mask:am,pixel_values:new ort.Tensor('float32',f,[1,3,224,224])});
  const v=Float32Array.from(r.image_embeds.data);let n=0;for(const x of v)n+=x*x;n=Math.sqrt(n)||1;for(let k=0;k<v.length;k++)v[k]/=n;return v;
}
// 主役のまわりを正方形に切りだした絵（mask：主役の外を白に）
function rkPhClipView(im,seg,mask){
  const c=document.createElement('canvas');c.width=c.height=224;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,224,224);
  const W=im.naturalWidth||im.width,H=im.naturalHeight||im.height;
  let x0=0,y0=0,x1=W,y1=H;
  if(seg){const S=seg.S;let a=S,b=S,e=-1,h=-1;for(let i=0;i<S*S;i++)if(seg.m[i]>=.5){const X=i%S,Y=(i/S)|0;if(X<a)a=X;if(X>e)e=X;if(Y<b)b=Y;if(Y>h)h=Y}
    if(e>=a){x0=a/S*W;x1=(e+1)/S*W;y0=b/S*H;y1=(h+1)/S*H}}
  const cx=(x0+x1)/2,cy=(y0+y1)/2,sz=Math.max(x1-x0,y1-y0)*(seg?1.08:1),k=224/sz;
  const t=document.createElement('canvas');t.width=t.height=224;const u=t.getContext('2d');u.imageSmoothingQuality='high';
  u.drawImage(im,112-cx*k,112-cy*k,W*k,H*k);
  if(mask&&seg){const S=seg.S,mc=document.createElement('canvas');mc.width=mc.height=S;const mx=mc.getContext('2d'),md=mx.createImageData(S,S);
    for(let i=0;i<S*S;i++)md.data[i*4+3]=seg.m[i]>=.5?255:0;mx.putImageData(md,0,0);
    u.globalCompositeOperation='destination-in';u.imageSmoothingQuality='high';u.drawImage(mc,112-cx*k,112-cy*k,W*k,H*k);u.globalCompositeOperation='source-over'}
  g.drawImage(t,0,0);return c;
}
// 画像が何か：{top:[{i,p}×5],known,grp,gp,gs,clip:true}（ただの線・形は答えにしない）
async function rkPhClassify(im,seg,how){
  const M=await rkPhClipLoad();
  const views=how||(seg?['crop','mask']:['crop']),vs=[];
  for(const w of views)vs.push(await rkPhClipEmbed(M,w==='full'?rkPhClipView(im,null,false):rkPhClipView(im,seg,w==='mask')));
  const v=new Float32Array(M.D);for(const e of vs)for(let k=0;k<M.D;k++)v[k]+=e[k];
  let n=0;for(const x of v)n+=x*x;n=Math.sqrt(n)||1;
  const lg=new Float32Array(M.N);let mx=-1e9;
  for(let i=0;i<M.N;i++){if(RK_NOPART.has(RK_LABELS[i].en)){lg[i]=-1e9;continue}let s=0;for(let k=0;k<M.D;k++)s+=M.E[i*M.D+k]*v[k];lg[i]=100*s/n;if(lg[i]>mx)mx=lg[i]}
  let z=0;const pr=new Float32Array(M.N);for(let i=0;i<M.N;i++){pr[i]=Math.exp(lg[i]-mx);z+=pr[i]}for(let i=0;i<M.N;i++)pr[i]/=z;
  const top=Array.from(pr,(p,i)=>({p,i})).sort((a,b)=>b.p-a.p).slice(0,5);
  const gs={};for(let i=0;i<M.N;i++){const g=RK_LABELS[i].g;gs[g]=(gs[g]||0)+pr[i]}
  const gk=Object.keys(gs).sort((a,b)=>gs[b]-gs[a])[0];
  return{top,known:top[0].p>=RK_PH_KNOWN,grp:gk,gp:gs[gk],gs,clip:true,sim:mx/100};
}
const RK_PH_KNOWN=.5;
// .5以上のかたまり（8方向）：{id:画素ごとの番号, list:かたまりごとの数}
function rkPhBlobs(m,S){
  const id=new Int32Array(S*S).fill(-1),list=[];
  for(let s=0;s<S*S;s++){if(id[s]>=0||m[s]<.5)continue;const k0=list.length,st=[s];let n=0;id[s]=k0;
    while(st.length){const k=st.pop();n++;const X=k%S,Y=(k/S)|0;
      for(const[dx,dy]of RK_PH_D8){const A=X+dx,B=Y+dy;if(A<0||B<0||A>=S||B>=S)continue;const j=B*S+A;if(id[j]<0&&m[j]>=.5){id[j]=k0;st.push(j)}}}
    list.push(n)}
  return{id,list};
}
// 切りぬきを よくする：モデルの答えだけだと、主役の中の うすく出た所が欠ける。
// たしかな主役（m≥.5）から となりへ広げる。広げてよいのは m が少しでもあり（≥.08）、色が「主役の色」に近い所
// （主役の色＝m≥.7、背景の色＝m<.08。色は 8×8×8 の箱で数え、まわりの箱にも少し分ける）。主役の中の小さな穴（主役の3%未満）はうめる
function rkPhRefine(m,d,S){
  const NN=S*S,bin=i=>((d[i*4]>>5)<<6)|((d[i*4+1]>>5)<<3)|(d[i*4+2]>>5);
  const hf=new Float32Array(512),hb=new Float32Array(512);let nf=0,nb=0;
  const add=(h,b)=>{const r=b>>6,g=(b>>3)&7,bl=b&7;for(let dr=-1;dr<=1;dr++)for(let dg=-1;dg<=1;dg++)for(let db=-1;db<=1;db++){const R=r+dr,G=g+dg,B=bl+db;if(R<0||G<0||B<0||R>7||G>7||B>7)continue;h[(R<<6)|(G<<3)|B]+=(dr||dg||db)?.25:1}};
  for(let i=0;i<NN;i++){if(m[i]>=.7){add(hf,bin(i));nf++}else if(m[i]<.08){add(hb,bin(i));nb++}}
  if(nf<50||nb<50)return m;
  const lr=new Float32Array(512);for(let b=0;b<512;b++)lr[b]=Math.max(-3,Math.min(3,Math.log(((hf[b]+.5)/nf)/((hb[b]+.5)/nb))));
  const F=new Uint8Array(NN),st=[];
  for(let i=0;i<NN;i++)if(m[i]>=.5){F[i]=1;st.push(i)}
  while(st.length){const k=st.pop(),x=k%S,y=(k/S)|0;
    for(const[dx,dy]of RK_PH_D8){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=S||Y>=S)continue;const j=Y*S+X;
      if(F[j]||m[j]<.08)continue;const L=lr[bin(j)];if(L>.4&&m[j]+.12*L>=.3){F[j]=1;st.push(j)}}}
  let fn=0;for(let i=0;i<NN;i++)fn+=F[i];
  const seen=new Uint8Array(NN);
  for(let s=0;s<NN;s++){if(F[s]||seen[s])continue;const q=[s],px=[];seen[s]=1;let edge=false;
    while(q.length){const k=q.pop();px.push(k);const x=k%S,y=(k/S)|0;if(x===0||y===0||x===S-1||y===S-1)edge=true;
      for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=S||Y>=S)continue;const j=Y*S+X;if(!F[j]&&!seen[j]){seen[j]=1;q.push(j)}}}
    if(!edge&&px.length<fn*.03)for(const k of px)F[k]=1}
  const out=new Float32Array(NN);for(let i=0;i<NN;i++)out[i]=F[i]?Math.max(.5,m[i]):Math.min(.49,m[i]);
  return out;
}

/* ---- 切りぬきを見せて、指でなおす（rkPhEdit）----
   うすい所はかかない所。「のこす」「けす」でなぞる。答え：{S,m}（主役）／null（画像ぜんぶ）／'empty'（何もない）／false（やめる） */
async function rkPhEdit(L,seg){
  const S=RK_PH_SS,auto=seg?seg.m.slice():null;
  let m=seg?seg.m.slice():new Float32Array(S*S).fill(1);
  const im=L.im,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;
  const box=Math.max(160,Math.min(300,(window.innerWidth||360)-90)),sc=Math.min(box/iw,box/ih),cw=Math.max(60,Math.round(iw*sc)),ch=Math.max(60,Math.round(ih*sc));
  const html=`<h3>画像からかく</h3>
    <p class="sub">${seg?'うすくなっていない所を かきます。ずれていたら、指でなぞって直せます。':'キャラクターや物を見つけられませんでした。かかない所を「けす」でなぞってください（そのままなら画像ぜんぶ）。'}</p>
    <div class="phed"><canvas id="phcv" style="width:${cw}px;height:${ch}px"></canvas></div>
    <div class="phtools"><button class="btn chip on" data-pht="add">のこす</button><button class="btn chip" data-pht="del">けす</button><span class="phsz">${[['s','細',7],['m','中',14],['l','太',26]].map(([k,n,r])=>`<button class="btn chip${k==='m'?' on':''}" data-phs="${r}" aria-label="太さ ${n}">${n}</button>`).join('')}</span></div>
    <div class="phtools"><button class="btn chip" data-pha="undo">ひとつもどす</button>${seg?'<button class="btn chip" data-pha="auto">はじめの形</button>':''}<button class="btn chip" data-pha="all">画像ぜんぶ</button></div>
    <p class="sub">カードにしたときに1回へります（きょうは あと${rkPhLeft()}回）。${rkLive().length?'いまの絵は消えます。':''}画像はこの中だけで使い、どこにも送りません。</p>`;
  const pr=modal(html,[['この形でかく','y','pri'],['やめる','n']],'phbox');
  const cv=document.getElementById('phcv');
  if(cv){
    const dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(cw*dpr);cv.height=Math.round(ch*dpr);const g=cv.getContext('2d');
    const ov=document.createElement('canvas');ov.width=ov.height=S;const og=ov.getContext('2d'),od=og.createImageData(S,S);
    let tool='add',rad=14,last=null,queued=false;const hist=[];
    const paint=()=>{queued=false;const D=od.data;
      for(let i=0;i<S*S;i++){const on=m[i]>=.5,x=i%S,y=(i/S)|0,j=i*4;
        if(!on){D[j]=250;D[j+1]=248;D[j+2]=240;D[j+3]=205;continue}
        const e=(x>0&&m[i-1]<.5)||(x<S-1&&m[i+1]<.5)||(y>0&&m[i-S]<.5)||(y<S-1&&m[i+S]<.5);
        if(e){D[j]=201;D[j+1]=138;D[j+2]=28;D[j+3]=255}else D[j+3]=0}
      og.putImageData(od,0,0);g.clearRect(0,0,cv.width,cv.height);g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);
      g.imageSmoothingEnabled=true;g.drawImage(im,0,0,cv.width,cv.height);g.drawImage(ov,0,0,cv.width,cv.height)};
    const sched=()=>{if(!queued){queued=true;requestAnimationFrame(paint)}};
    const at=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*S,y:(e.clientY-r.top)/r.height*S,rx:rad/r.width*S,ry:rad/r.height*S}};
    const dab=p=>{const v=tool==='add'?1:0;for(let Y=Math.max(0,Math.floor(p.y-p.ry));Y<=Math.min(S-1,Math.ceil(p.y+p.ry));Y++)for(let X=Math.max(0,Math.floor(p.x-p.rx));X<=Math.min(S-1,Math.ceil(p.x+p.rx));X++){const a=(X+.5-p.x)/p.rx,b=(Y+.5-p.y)/p.ry;if(a*a+b*b<=1)m[Y*S+X]=v}};
    const line=(a,b)=>{const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(.5,Math.min(b.rx,b.ry)*.5)));for(let i=1;i<=n;i++)dab({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n,rx:b.rx,ry:b.ry})};
    const save=()=>{hist.push(m.slice());if(hist.length>20)hist.shift()};
    cv.onpointerdown=e=>{e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch(_){}save();const p=at(e);dab(p);last=p;sched()};
    cv.onpointermove=e=>{if(!last)return;e.preventDefault();const p=at(e);line(last,p);last=p;sched()};
    cv.onpointerup=cv.onpointercancel=()=>{if(last)snd('tap');last=null};
    const mb=cv.closest('.mbox');
    if(mb)mb.addEventListener('click',e=>{
      const t=e.target.closest('[data-pht]'),s=e.target.closest('[data-phs]'),a=e.target.closest('[data-pha]');
      if(t){tool=t.dataset.pht;mb.querySelectorAll('[data-pht]').forEach(b=>b.classList.toggle('on',b===t));snd('tap')}
      if(s){rad=+s.dataset.phs;mb.querySelectorAll('[data-phs]').forEach(b=>b.classList.toggle('on',b===s));snd('tap')}
      if(a){const k=a.dataset.pha;
        if(k==='undo'){if(hist.length)m=hist.pop()}
        else{save();if(k==='auto'&&auto)m=auto.slice();if(k==='all')m.fill(1)}
        snd('tap');sched()}
    });
    if(im.complete)paint();else im.onload=paint;
  }
  const v=await pr;
  if(v!=='y')return false;
  // 小さなかけら（30画素未満）はかかない
  const cs=rkPhBlobs(m,S);let tot=0;
  for(let i=0;i<S*S;i++)if(m[i]>=.5){if(cs.list[cs.id[i]]<30)m[i]=0;else tot++}
  if(tot<S*S*.003)return'empty';
  if(tot>S*S*.97)return null;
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
// seg があれば、主役のまわりだけを切りだして紙いっぱいに大きくし（少しデフォルメ）、主役の所だけをかく
function rkPhConvert(im,seg){
  const N=RK_PH_N,NN=N*N,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;if(!iw||!ih)return null;
  let sx=0,sy=0,sw=iw,sh=ih;
  if(seg){const S=seg.S;let x0=S,y0=S,x1=-1,y1=-1;
    for(let i=0;i<S*S;i++)if(seg.m[i]>=.5){const X=i%S,Y=(i/S)|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y}
    if(x1<0)seg=null;
    else{const bw=(x1+1-x0)/S*iw,bh=(y1+1-y0)/S*ih,pw=Math.max(bw,bh)*.03/iw*S+1,ph=Math.max(bw,bh)*.03/ih*S+1;
      x0=Math.max(0,x0-pw);y0=Math.max(0,y0-ph);x1=Math.min(S,x1+1+pw);y1=Math.min(S,y1+1+ph);
      sx=x0/S*iw;sy=y0/S*ih;sw=(x1-x0)/S*iw;sh=(y1-y0)/S*ih}}
  // たて長の主役は、頭をふくらませるぶん 上を少しあけておく
  const tall=!!seg&&sh>sw*1.15,room=tall?1.1:1;
  const sc=N/Math.max(sw,sh*room),dw=Math.max(1,Math.round(sw*sc)),dh=Math.max(1,Math.round(sh*sc)),ox=(N-dw)>>1,oy=tall?(N-dh):(N-dh)>>1;
  const cv=document.createElement('canvas');cv.width=cv.height=N;const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.fillStyle='#fff';cx.fillRect(ox,oy,dw,dh);   // すきとおった所は白（紙）
  cx.imageSmoothingQuality='high';cx.drawImage(im,sx,sy,sw,sh,ox,oy,dw,dh);
  const D0=cx.getImageData(0,0,N,N).data,M0=new Float32Array(NN);
  const segAt=(u,v)=>{const S=seg.S,X=rkClamp(u*S-.5,0,S-1),Y=rkClamp(v*S-.5,0,S-1),x0=Math.floor(X),y0=Math.floor(Y),x1=Math.min(S-1,x0+1),y1=Math.min(S-1,y0+1),fx=X-x0,fy=Y-y0,M=seg.m;
    return(M[y0*S+x0]*(1-fx)+M[y0*S+x1]*fx)*(1-fy)+(M[y1*S+x0]*(1-fx)+M[y1*S+x1]*fx)*fy};
  for(let y=oy;y<oy+dh;y++)for(let x=ox;x<ox+dw;x++)M0[y*N+x]=seg?segAt((sx+(x-ox+.5)/sc)/iw,(sy+(y-oy+.5)/sc)/ih):1;
  // デフォルメ：ふくらませる（中心からの距離 d<1 の所を、まん中ほど大きく。ふちの円は動かない）
  let D=D0,Mv=M0;
  if(seg){let x0=N,y0=N,x1=-1,y1=-1;for(let k=0;k<NN;k++)if(M0[k]>=.5){const X=k%N,Y=(k/N)|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y}
    if(x1>x0&&y1>y0){const w=x1-x0,h=y1-y0;let wc,wy,R,a;
      if(h>w*1.15){let sxm=0,n=0;for(let Y=y0;Y<y0+h*.25;Y++)for(let X=x0;X<=x1;X++)if(M0[Y*N+X]>=.5){sxm+=X;n++}
        wc=n?sxm/n:(x0+x1)/2;wy=y0+h*.2;R=Math.min(h*.32,w*.9);a=.15}
      else{wc=(x0+x1)/2;wy=y0+h*.42;R=Math.max(w,h)*.6;a=.07}
      D=new Uint8ClampedArray(NN*4);Mv=new Float32Array(NN);
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=y*N+x,dx=x+.5-wc,dy=y+.5-wy,dd=Math.hypot(dx,dy)/R;
        let px=x,py=y;if(dd<1){const f=1-a*(1-dd*dd)*(1-dd*dd);px=wc+dx*f-.5;py=wy+dy*f-.5}
        px=rkClamp(px,0,N-1);py=rkClamp(py,0,N-1);const ix=Math.floor(px),iy=Math.floor(py),jx=Math.min(N-1,ix+1),jy=Math.min(N-1,iy+1),fx=px-ix,fy=py-iy;
        const w00=(1-fx)*(1-fy),w10=fx*(1-fy),w01=(1-fx)*fy,w11=fx*fy,a00=iy*N+ix,a10=iy*N+jx,a01=jy*N+ix,a11=jy*N+jx;
        Mv[k]=M0[a00]*w00+M0[a10]*w10+M0[a01]*w01+M0[a11]*w11;
        for(let c=0;c<4;c++)D[k*4+c]=D0[a00*4+c]*w00+D0[a10*4+c]*w10+D0[a01*4+c]*w01+D0[a11*4+c]*w11}}}
  // V：かく所
  const V=new Uint8Array(NN);
  if(seg){for(let k=0;k<NN;k++)if(Mv[k]>=.5)V[k]=1}else for(let y=oy;y<oy+dh;y++)for(let x=ox;x<ox+dw;x++)V[y*N+x]=1;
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
  const smp=[];for(let i=0,st=Math.max(1,Math.floor(idx.length/6000));i<idx.length;i+=st)smp.push(idx[i]);
  const C=[];{const k=smp[Math.floor(rnd()*smp.length)];C.push([La[k],Aa[k],Ba[k]])}
  {const w=smp.map(k=>d2(k,C[0]));
    while(C.length<RK_PH_K){let tot=0;for(const v of w)tot+=v;if(tot<1)break;
      let t=rnd()*tot,j=0;for(;j<w.length-1;j++){t-=w[j];if(t<=0)break}const k=smp[j],c=[La[k],Aa[k],Ba[k]];C.push(c);
      smp.forEach((k,i)=>{const v=d2(k,c);if(v<w[i])w[i]=v})}}
  const K=C.length,Lb=new Int16Array(NN).fill(-1),RGB=C.map(()=>[255,255,255]);
  for(let it=0;it<12;it++){const Sm=C.map(()=>[0,0,0,0,0,0,0]);
    for(const k of idx){let bi=0,bd=1e18;for(let c=0;c<K;c++){const v=d2(k,C[c]);if(v<bd){bd=v;bi=c}}Lb[k]=bi;const s=Sm[bi];s[0]+=La[k];s[1]+=Aa[k];s[2]+=Ba[k];s[3]+=R[k];s[4]+=G[k];s[5]+=B[k];s[6]++}
    Sm.forEach((s,c)=>{if(s[6]){C[c]=[s[0]/s[6],s[1]/s[6],s[2]/s[6]];RGB[c]=[s[3]/s[6],s[4]/s[6],s[5]/s[6]]}})}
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
  // 6画素より小さいつぶは、となりで多い色に（少しだけ すっきりさせる）
  for(let pass=0;pass<2;pass++){let ch=0;
    for(const c of label()){if(c.px.length>=6)continue;const cnt=new Array(K).fill(0);
      for(const k of c.px){const x=k%N,y=(k/N)|0;for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const l=Lb[Y*N+X];if(l!==c.lab)cnt[l]++}}
      let b=-1,bc=0;cnt.forEach((v,l)=>{if(v>bc){bc=v;b=l}});if(b>=0){for(const k of c.px)Lb[k]=b;ch++}}
    if(!ch)break}
  // 背景（主役を見つけなかったときだけ）：画像のふちの6割以上をしめる色（ほぼ全部がその色なら背景にしない）
  let bg=-1;
  if(!seg){const bc=new Array(K).fill(0),ac=new Array(K).fill(0);let bn=0,bm=0;
    for(const k of idx){ac[Lb[k]]++;const x=k%N,y=(k/N)|0;if(x===ox||x===ox+dw-1||y===oy||y===oy+dh-1){bc[Lb[k]]++;bn++}}
    bc.forEach((v,c)=>{if(v>bm){bm=v;bg=c}});if(bm<bn*.6||ac[bg]>idx.length*.85)bg=-1}
  const comps=label().filter(c=>c.lab!==bg);
  // 色：少しあざやかに・少し明るく（デフォルメ）
  const fillC=RGB.map(c=>{const m=(c[0]+c[1]+c[2])/3;return'#'+c.map(v=>Math.round(rkClamp((m+(v-m)*1.15)*1.03+3,0,255)).toString(16).padStart(2,'0')).join('')});
  const S0=464/N,toPaper=P=>P.map(([x,y])=>[24+(x+.5)*S0,24+(y+.5)*S0]);
  const area=P=>{let a=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]}return Math.abs(a)/2};
  const traceOf=(mark,id,s,eps)=>rkPhRound(rkPhSimplify(rkPhTraceFat((x,y)=>x>=0&&y>=0&&x<N&&y<N&&mark[y*N+x]===id,s,N),eps));
  const plan=[];
  // 下ぬり：かく所のかたまりを、その中でいちばん多い色で先にぬる（すき間が白く残らない）
  const fgm=new Int32Array(NN).fill(-1),fgs=[];
  for(const s of idx){if(fgm[s]>=0||Lb[s]===bg)continue;const id=fgs.length,st=[s],cnt=new Array(K).fill(0);let n=0;fgm[s]=id;
    while(st.length){const k=st.pop();n++;cnt[Lb[k]]++;const x=k%N,y=(k/N)|0;
      for(const[dx,dy]of RK_PH_D4){const X=x+dx,Y=y+dy;if(!inV(X,Y))continue;const j=Y*N+X;if(fgm[j]<0&&Lb[j]!==bg){fgm[j]=id;st.push(j)}}}
    let dom=0;cnt.forEach((v,c)=>{if(v>cnt[dom])dom=c});fgs.push({id,s,n,dom})}
  for(const f of fgs.filter(f=>f.n>=16).sort((a,b)=>b.n-a.n).slice(0,40)){const P=traceOf(fgm,f.id,f.s,.9);if(P.length>=3){f.P=P;plan.push({poly:toPaper(P),c:fillC[f.dom]})}}
  // 色の形：大きい順（形のまわりの広さ。穴の中の形があとになる）
  const shapes=[];
  for(const c of comps){const P=traceOf(comp,c.id,c.px[0],.6);if(P.length<3)continue;shapes.push({P,a:area(P),c:fillC[c.lab]})}
  // 上から下へぬっていく（かいているのが見えるように）。入れ子の形は、外の形の上はしが かならず上にあるので、この順でも内の形があとになる。
  // 数が多すぎるときは小さい形からけずる
  shapes.sort((a,b)=>b.a-a.a);
  const keepS=shapes.slice(0,9000).map(s=>{let t=1e9;for(const q of s.P)if(q[1]<t)t=q[1];s.top=t;return s});
  keepS.sort((a,b)=>a.top-b.top||b.a-a.a);
  for(const s of keepS)plan.push({poly:toPaper(s.P),c:s.c});
  // 主役を見つけた・背景があったときは、形のまわりを黒っぽい太めの線で
  if(seg||bg>=0)for(const f of fgs)if(f.P&&f.n>=NN*.004)plan.push({p:toPaper([...f.P,f.P[0]]),w:4.5,c:'#2b2b2b'});
  return plan;
}
// かどを少し丸める（チャイキン1回。とじた形）
function rkPhRound(P){
  if(P.length<6)return P;const Q=[];
  for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];Q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}
  return Q;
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
  const per=Math.max(5,Math.ceil(plan.filter(s=>s.poly).length/160));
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
