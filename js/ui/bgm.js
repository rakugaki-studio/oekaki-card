'use strict';
/* ---- BGM（2026-12-01 ユーザー「追加した音源ファイルをbgmとして追加して」）----
   曲は bgm/ の mp3（AI3 フォルダの メインメニューｂｇｍ・お絵かき中bgm・バトルbgm1・バトルbgm２ をコピーして名前を変えたもの）。
   タイトル・デッキ・ストーリーなどのメニュー＝menu、絵をかく画面＝なし、対戦＝battle1 と battle2 を対戦ごとに交互。
   ・「音：OFF」（soundOn）・「音の設定」の BGM 0 で止まる。別のタブにしているあいだも止める
   ・ブラウザは、さわるまで音を出させないので、はじめてさわったときに鳴らしはじめる
   ・音量：iPhone は audio の volume が効かないので、Web Audio のゲインで小さくする。
     ただし file:// で開いたときは Web Audio に通すと無音になる（ブラウザの決まり）ので volume を使う
   ・2026-12-01 ユーザー「カードを作るでBGMが流れ始めるのが少し遅い」：前は 1つの audio で、前の曲を消しきってから次の曲を読みこんで
     ゆっくり大きくしていた（1.5秒ほど）。→ 曲ごとに audio を作って はじめに読みこんでおき、前の曲を小さくしながら 次の曲をすぐ鳴らす
   ・2026-12-09 ユーザー「お絵かき中のbgmを削除して」：絵をかく画面（draw）は BGM なし（前の曲を小さくして止める） */
const BGM_SRC={menu:'bgm/menu.mp3',battle1:'bgm/battle1.mp3',battle2:'bgm/battle2.mp3'};
const BGM_VOL={menu:.3,battle1:.28,battle2:.28};   // 効果音のじゃまをしない大きさ
const BGM_IN=300,BGM_OUT=400;   // 大きくする・小さくする時間（ミリ秒）
const BGM={tr:null,cur:null,ok:false,bi:Math.random()<.5?1:0,wasGame:false};
// 曲ごとの audio（はじめてさわったときに4つ作って読みこむ）
function bgmTracks(){
  if(BGM.tr)return BGM.tr;
  BGM.tr={};let ac=null;
  if(location.protocol!=='file:'&&typeof sndInit==='function')try{ac=sndInit()}catch(e){ac=null}
  for(const k in BGM_SRC){
    const el=new Audio(BGM_SRC[k]);el.loop=true;el.preload='auto';
    const T={k,el,gain:null,v:0,id:0};
    if(ac)try{const src=ac.createMediaElementSource(el);T.gain=ac.createGain();T.gain.gain.value=0;src.connect(T.gain).connect(ac.destination)}catch(e){T.gain=null}
    if(!T.gain)el.volume=0;
    BGM.tr[k]=T;
  }
  return BGM.tr;
}
function bgmSetV(T,v){T.v=v;if(T.gain)T.gain.gain.value=v;else T.el.volume=Math.max(0,Math.min(1,v))}
function bgmRamp(T,to,ms,done){
  const id=++T.id,from=T.v,t0=performance.now();
  const step=()=>{if(id!==T.id)return;const k=Math.min(1,(performance.now()-t0)/ms);bgmSetV(T,from+(to-from)*k);if(k<1)setTimeout(step,30);else if(done)done()};step();
}
// 曲ごとの大きさ × 「音の設定」の BGM の大きさ（sound.js の SND_VOL）
function bgmTarget(key){return BGM_VOL[key]*SND_VOL.bgm}
// 「音の設定」で動かしたら、すぐその大きさに（0 なら bgmSync で止まる）
function bgmVolNow(){const T=BGM.cur&&BGM.tr&&BGM.tr[BGM.cur];if(T&&!T.el.paused){T.id++;bgmSetV(T,bgmTarget(BGM.cur))}bgmSync()}
// いまの画面に合う曲（なければ null）
function bgmWant(){
  const g=UI.screen==='game';
  if(g&&!BGM.wasGame)BGM.bi^=1;   // 対戦の画面に入るたびに、バトルの曲を交互に
  BGM.wasGame=g;
  if(!soundOn||!BGM.ok||document.hidden||!(SND_VOL.bgm>0))return null;
  return g?(BGM.bi?'battle2':'battle1'):UI.screen==='draw'?null:'menu';
}
function bgmSync(){
  const key=bgmWant();if(key===BGM.cur)return;
  BGM.cur=key;bgmGo(key);
}
// 次の曲をすぐ鳴らしはじめ、ほかの曲は小さくして止める
function bgmGo(key){
  const tr=bgmTracks();
  for(const k in tr){const T=tr[k];
    if(k===key){
      if(T.el.paused){
        if(T.v<=.001)try{T.el.currentTime=0}catch(e){}   // 止まっていた曲は はじめから
        bgmSetV(T,bgmTarget(k)*.5);   // 半分の大きさからすぐ聞こえるように（画面を描くあいだは大きくする処理が止まるので）
        if(T.gain&&T.gain.context.state==='suspended')T.gain.context.resume();
        const p=T.el.play();if(p&&p.catch)p.catch(()=>{if(BGM.cur===key)BGM.cur=null})}   // 鳴らせなかったら、次にさわったときにもう一度
      bgmRamp(T,bgmTarget(k),BGM_IN);
    }else if(!T.el.paused||T.v>0)bgmRamp(T,0,BGM_OUT,()=>T.el.pause());
  }
}
// はじめてさわったとき：4曲を作って読みこみ、鳴らしたことにしておく（iPhone は さわったときに一度 play した audio しか、あとで鳴らせない）
function bgmUnlock(){
  if(BGM.ok)return;BGM.ok=true;const tr=bgmTracks();
  for(const k in tr){const T=tr[k];if(k===bgmWant())continue;bgmSetV(T,0);
    const p=T.el.play();if(p&&p.then)p.then(()=>{if(BGM.cur!==k&&T.v<=.001)T.el.pause()}).catch(()=>{})}
}
// はじめてさわったとき・タブにもどったとき・音の ON/OFF（メニューの「音を消す」は描きなおさないので、ときどき見る）
['pointerdown','keydown'].forEach(t=>document.addEventListener(t,()=>{const first=!BGM.ok;BGM.ok=true;bgmSync();if(first){BGM.ok=false;bgmUnlock()}},{capture:true}));
document.addEventListener('visibilitychange',bgmSync);
setInterval(bgmSync,800);
// 画面を描きなおしたら、すぐ曲を合わせる
// 描く前にも合わせる（お絵かきの画面は描くのに時間がかかるので、先に鳴らしはじめる）
if(typeof render==='function'){const bgmRender0=render;render=function(){try{bgmSync()}catch(e){}bgmRender0.apply(this,arguments);try{bgmSync()}catch(e){}}}
