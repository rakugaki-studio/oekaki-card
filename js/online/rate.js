'use strict';
/* =========================================================
   オンラインのレート（2026-11-30 ユーザー「ランキング要素を入れたい」→「オンラインのレート」）
   ・数えるのはランダムマッチ（R.rand）だけ。友だちとの部屋で同じ相手とくり返して上げられないように
   ・イロレーティング：はじめ OL_RATE0、K＝OL_RATE_K。強い相手に勝つほど多く上がる
   ・相手のレートは試合の準備（'ready' の rt）で受け取る。自分の端末に保存するので、改造すればごまかせる（サーバーがないため）
   ・とちゅうでぬけても負けになるように、試合が始まった時に「負け」で先に記録し（pend）、終わったら本当の結果に直す
   ========================================================= */
const OL_RATE_KEY='tr_ol_rate',OL_RATE0=1000,OL_RATE_K=32;
const OL_RANKS=[[1400,'ダイヤモンド','dia'],[1300,'プラチナ','pla'],[1200,'ゴールド','gold'],[1100,'シルバー','silver'],[0,'ブロンズ','bronze']];
function olRateGet(){
  let o=null;try{o=JSON.parse(localStorage.getItem(OL_RATE_KEY)||'null')}catch(e){}
  if(!o||typeof o!=='object'||!Number.isFinite(o.r))o={r:OL_RATE0,w:0,l:0,d:0,st:0,best:OL_RATE0,pend:{},done:[]};
  o.pend=o.pend&&typeof o.pend==='object'?o.pend:{};o.done=Array.isArray(o.done)?o.done:[];
  return o;
}
function olRatePut(o){try{localStorage.setItem(OL_RATE_KEY,JSON.stringify(o))}catch(e){}}
function olRank(r){return OL_RANKS.find(([t])=>r>=t)}
// score：1＝勝ち、.5＝引き分け、0＝負け
function olRateDelta(my,op,score){const e=1/(1+Math.pow(10,(op-my)/400));return Math.round(OL_RATE_K*(score-e))}
function olRateKey(R){return R&&R.game?R.code+':'+String(R.game.x||'').slice(0,16):''}
// 試合が始まった（session.js の olReceive 'seed'）：先に負けで記録
function olRateStart(R){
  if(!R||!R.rand||!R.game||!Number.isInteger(R.game.op.rt))return;
  const k=olRateKey(R),o=olRateGet();if(o.pend[k]||o.done.includes(k))return;
  const d=olRateDelta(o.r,R.game.op.rt,0);
  o.pend[k]={before:o.r,op:R.game.op.rt,dl:d,t:Date.now()};o.r=Math.max(0,o.r+d);o.l++;   // 連勝（st）は終わったときだけ数える
  olRatePut(o);
}
// 試合が終わった（screens.js の olAskResult）：本当の結果に直す。返り値 {r,delta,rank} か null
function olRateEnd(R,S,seat){
  if(!R||!R.rand||!R.game)return null;
  const k=olRateKey(R),o=olRateGet(),p=o.pend[k];
  if(!p){const last=o.last&&o.last.k===k?o.last:null;return last?{r:o.r,delta:last.delta,rank:olRank(o.r)}:null}
  const sc=S.winner===seat?1:S.winner===2?.5:0,d=olRateDelta(p.before,p.op,sc);
  // 先に入れた「負け」をとりけして、本当の結果を入れる
  o.l--;
  if(sc===1){o.w++;o.st=Math.max(0,o.st||0)+1}else if(sc===.5){o.d++;o.st=0}else{o.l++;o.st=Math.min(0,o.st||0)-1}
  // 先に引いた分（dl）をもどして足す（そのあいだにほかの試合があってもずれない）
  o.r=Math.max(0,o.r-(p.dl||0)+d);o.best=Math.max(o.best||OL_RATE0,o.r);
  delete o.pend[k];o.done.push(k);if(o.done.length>60)o.done=o.done.slice(-60);
  o.last={k,delta:d};
  olRatePut(o);
  return{r:o.r,delta:d,rank:olRank(o.r),fresh:true};
}
// 古い「先に入れた負け」（2日以上たった、もどれない試合）は、そのまま負けとして確定する
(function(){const o=olRateGet(),now=Date.now();let ch=false;for(const k in o.pend)if(now-o.pend[k].t>2*24*3600*1000){o.done.push(k);delete o.pend[k];ch=true}if(ch)olRatePut(o)})();
// 画面に出す小さな札
function olRateBadge(r){const[,n,c]=olRank(r);return`<span class="olrk rk-${c}">${n}</span>`}
function olRateLine(){
  const o=olRateGet(),n=o.w+o.l+o.d;
  return`<div class="olrate">${olRateBadge(o.r)}<b>${o.r}</b><small>${n?`${o.w}勝 ${o.l}敗${o.d?` ${o.d}分`:''}${o.st>=2?`・${o.st}連勝中`:''}`:'まだ対戦していません'}${o.best>o.r?`・さいこう ${o.best}`:''}</small></div>`;
}
