'use strict';
/* ---- スリーブ（カードの裏。2026-11-24 ユーザー指示「デッキのスリーブをお絵かきで作れるように」）----
   お絵かきの紙で「スリーブ」をえらんでかくと、紙のまん中のカードの形（SL_BOX）を切り出してスリーブにする。
   保存は localStorage tr_sleeves {list:[{id,img}],use:id}。使うスリーブは1つ（アトリエでえらぶ。どのデッキでも同じ）。
   バトルでは、山札の束（両方）と相手の手札の裏に、その人のスリーブを出す。だれのスリーブかは UI.sleeves[p]（絵の文字列）。
   絵が大きいので盤面 S には入れない（CPU が盤面を何度もコピーするため）。オンラインは試合前の 'ready' で絵を送り合う */
const SLKEY='tr_sleeves';
const SL_BOX={x:73,y:0,w:366,h:512};      // 紙（512）の中のカードの形（横:縦＝0.716）
const SL_W=144,SL_H=200;                  // 保存する絵の大きさ
let SLV={list:[],use:''};
let slCss=null;
function slLoad(){
  try{const o=JSON.parse(localStorage.getItem(SLKEY)||'null');
    if(o&&Array.isArray(o.list))SLV={list:o.list.filter(s=>s&&typeof s.id==='string'&&/^[a-z0-9]+$/.test(s.id)&&typeof s.img==='string'&&s.img.startsWith('data:image/png')),use:typeof o.use==='string'?o.use:''}}
  catch(e){SLV={list:[],use:''}}
  slCssSync();
}
function slSave(){try{localStorage.setItem(SLKEY,JSON.stringify(SLV));return true}catch(e){return false}}
// いま使うスリーブの絵（なければ null＝ふつうのスリーブ）
function slMine(){const s=SLV.list.find(x=>x.id===SLV.use);return s?s.img:null}
// 対戦の人ごとのスリーブ（p=0,1）。ないときはふつうのスリーブ
function slSetPlayers(a,b){UI.sleeves=[a||null,b||null];slCssSync()}
// 絵は CSS のクラスにして、同じ絵を何度も HTML に書かない（.sl-<id>：アトリエ、.slp0/.slp1：対戦）
function slCssSync(){
  if(!slCss){slCss=document.createElement('style');document.head.appendChild(slCss)}
  const r=SLV.list.map(s=>`.sl-${s.id}{background-image:url("${s.img}")!important;background-size:cover!important;background-position:center!important}`);
  (UI.sleeves||[]).forEach((u,p)=>{if(u)r.push(`.slp${p}{background-image:url("${u}")!important;background-size:cover!important;background-position:center!important}`)});
  slCss.textContent=r.join('\n');
}
const slCls=p=>UI.sleeves&&UI.sleeves[p]?`slp${p}`:'';
// 紙から切り出す（白い紙の色をしいてから）
function slCut(){
  const c=document.createElement('canvas');c.width=SL_W;c.height=SL_H;const x=c.getContext('2d');
  x.fillStyle='#fdfbf6';x.fillRect(0,0,SL_W,SL_H);x.imageSmoothingQuality='high';
  x.drawImage(rk.base,SL_BOX.x,SL_BOX.y,SL_BOX.w,SL_BOX.h,0,0,SL_W,SL_H);
  return c.toDataURL('image/png');
}
// お絵かきの「スリーブにする」
async function slMake(){
  if(rk.busy)return;
  if(!rkLive().length){await modal('<h3>まだ何もかいていません</h3><p class="sub">紙のまん中のカードの形の中が、スリーブの絵になります。</p>',[['OK','x','pri']]);return}
  if(typeof rkPhBlock==='function'&&await rkPhBlock())return;   // 画像からかいた絵で、きょうの回数がもうない（photo.js）
  const img=slCut();
  const v=await modal(`<div class="slask"><h3>このスリーブにしますか？</h3><div class="slbig cback" style="background-image:url('${img}');background-size:cover"></div><p class="sub">対戦で、山札と、相手から見える手札の裏がこの絵になります。</p></div>`,[['スリーブにする','save','pri'],['かき直す','redo']]);
  if(v!=='save')return;
  const id='s'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36);
  SLV.list.push({id,img});const old=SLV.use;SLV.use=id;
  if(!slSave()){SLV.list.pop();SLV.use=old;await modal('<h3>保存できませんでした</h3><p class="sub">ブラウザの保存領域がいっぱいか、保存が止められています。</p>',[['OK','x','pri']]);return}
  if(typeof rkPhCommit==='function')rkPhCommit();   // 画像からかいた絵なら、ここで1回へる（photo.js）
  slCssSync();snd('save');rkClear();UI.screen='atelier';render();
}
// アトリエのスリーブのらん
function slAtelierHTML(){
  const t=(id,cls,label,on)=>`<div class="slt ${on?'on':''}" data-act="sleeve" data-id="${id}"><div class="cback ${cls}"></div><span>${on?'つかっている':label}</span></div>`;
  return`<h3>スリーブ（カードの裏）</h3>
    <div class="slrow">${t('','','ふつう',!slMine())}${SLV.list.slice().reverse().map(s=>t(s.id,'sl-'+s.id,'',SLV.use===s.id)).join('')}
      <button class="btn slnew" data-act="newsleeve" aria-label="スリーブをかく">＋<small>かく</small></button></div>`;
}
async function slMenu(id){
  if(!id){SLV.use='';slSave();snd('tap');render();return}
  const s=SLV.list.find(x=>x.id===id);if(!s)return;
  const v=await modal(`<div class="slask"><h3>スリーブ</h3><div class="slbig cback sl-${id}"></div></div>`,[['このスリーブをつかう','use','pri'],['消す','del','red'],['とじる','x']]);
  if(v==='use'){SLV.use=id;slSave();render()}
  else if(v==='del'){SLV.list=SLV.list.filter(x=>x.id!==id);if(SLV.use===id)SLV.use='';slSave();slCssSync();render()}
}
