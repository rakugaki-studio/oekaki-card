'use strict';
/* ---- 絵をおぼえる（2026-11-25。いったん消して、ユーザーの「絵をおぼえる機能とおぼえた絵のデータは消さずに」でもどした）----
   カードにした絵の特徴（DoodleNet の中の512個の数。recognize.js の rk.lastFeat）をこの端末にとっておき、つぎから にた絵を その物として読みとる。
   おぼえるのは、図鑑の物として鑑定した絵（お手本 protos.js か、前におぼえた絵で当たったもの。前は「なにをかいたの？」に書いたことばでも）。
   その人の絵のかきかたに だんだん 合っていく。
   測った結果（10種類の絵×5まいずつ）：同じ物どうし 0.86 以上（9わり）、ちがう物どうし いちばん高くて 0.73 → 0.78 で分ける。
   保存：localStorage tr_teach [{k:物のキー（ラベルの英語名か 'w:…'）, v:特徴（int8 を base64）, t:時刻}]（150まいまで。古いものから消す） */
const RK_TEACH_KEY='tr_teach',RK_TEACH_MAX=150,RK_TEACH_SIM=.78;
let RK_TEACH=null;
function rkTeachEnc(f){const b=new Int8Array(f.length);for(let i=0;i<f.length;i++)b[i]=Math.max(-127,Math.min(127,Math.round(f[i]*400)));let s='';for(const x of new Uint8Array(b.buffer))s+=String.fromCharCode(x);return btoa(s)}
function rkTeachDec(s){const bin=atob(s),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const b=new Int8Array(u.buffer),f=new Float32Array(b.length);let q=0;for(let i=0;i<b.length;i++){f[i]=b[i];q+=b[i]*b[i]}q=Math.sqrt(q)||1;for(let i=0;i<f.length;i++)f[i]/=q;return f}
function rkTeachLoad(){
  if(RK_TEACH)return RK_TEACH;
  try{const a=JSON.parse(localStorage.getItem(RK_TEACH_KEY)||'[]');RK_TEACH=(Array.isArray(a)?a:[]).filter(x=>x&&typeof x.k==='string'&&typeof x.v==='string'&&rkTeachHitOf(x.k)).map(x=>({k:x.k,v:x.v,f:rkTeachDec(x.v),t:+x.t||0}))}catch(e){RK_TEACH=[]}
  return RK_TEACH;
}
function rkTeachSave(){try{localStorage.setItem(RK_TEACH_KEY,JSON.stringify(rkTeachLoad().map(({k,v,t})=>({k,v,t}))));return true}catch(e){return false}}
const rkCos=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
// キー → {i:ラベル番号} か {lb:図鑑のにせラベル}
function rkTeachHitOf(k){
  if(k.startsWith('w:')){const w=typeof RK_WORDS!=='undefined'&&RK_WORDS.find(x=>x.lb.en===k);return w?{lb:w.lb}:null}
  const i=RK_LABELS.findIndex(l=>l.en===k);return i>=0?{i}:null;
}
const rkTeachName=k=>{const h=rkTeachHitOf(k);return h?(h.lb?h.lb.ja:RK_LABELS[h.i].ja):k};
// おぼえる。とても にていて ちがう物としておぼえていた絵は、新しいほうに入れかえる
function rkTeachAdd(k,f){
  if(!f||!rkTeachHitOf(k))return false;
  const L=rkTeachLoad();
  for(let i=L.length-1;i>=0;i--)if(L[i].k!==k&&rkCos(L[i].f,f)>=.9)L.splice(i,1);
  L.push({k,v:rkTeachEnc(f),f:rkTeachDec(rkTeachEnc(f)),t:Date.now()});
  while(L.length>RK_TEACH_MAX)L.shift();
  return rkTeachSave();
}
// いちばん にている物（RK_TEACH_SIM 以上で、2番めの物より 0.03 以上近いとき）。返り値 {k,sim,hit} か null
function rkTeachFind(f){
  if(!f)return null;const L=rkTeachLoad();if(!L.length)return null;
  const best={};for(const x of L){const s=rkCos(x.f,f);if(!(best[x.k]>=s))best[x.k]=s}
  const o=Object.entries(best).sort((a,b)=>b[1]-a[1]);
  if(o[0][1]<RK_TEACH_SIM||(o[1]&&o[0][1]-o[1][1]<.03))return null;
  return{k:o[0][0],sim:o[0][1],hit:rkTeachHitOf(o[0][0])};
}
// わすれる機能は 2026-11-25 ユーザー指示でなくした
