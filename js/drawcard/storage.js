'use strict';
/* ---- 作ったカードの保存とデッキ ---- */
const MYKEY='tr_mycards';
let MY=[];const rkArt={};let rkCss=null;
function rkCssSync(){if(!rkCss){rkCss=document.createElement('style');document.head.appendChild(rkCss)}rkCss.textContent=Object.entries(rkArt).map(([id,u])=>`.a-${id}{background-image:url("${u}")}`).join('\n')}
// cost1Fix：コードで読みこんだ前の版のコスト1も ATK1・HP1。rkRestat：前の基準で作ったモンスターは今の基準の ATK+HP に
function rkRegister(d){cost1Fix(d);rkRestat(d);d.rs=resShort(d);CARDS[d.id]=d;rkArt[d.id]=d.img}
// 2026-12-01 かいたカードの ATK+HP の基準を DRAW_STAT から RK_DRAW_V＋RK_DRAW_K に変えた（makecard.js）。前に作ったカードも同じ基準で作りなおす。
// ATK の割合はそのまま、はしたの運はカードごとに決まった乱数。元の数字は st2 に残す。stv:3 は今の基準のカード。変えたら true
function rkRestat(d){
  if(!d||d.type==='t'||(d.stv||0)>=3)return false;
  if(d.cost>1){
    const B=rkDrawB(d.cost,rkCardPts(d),rkRng(rkHash(d.id)+17)()),ra=d.atk/Math.max(1,d.atk+d.hp);
    if(!d.st2)d.st2=[d.atk,d.hp];
    const a=Math.max(1,Math.min(B-1,Math.round(B*ra)));d.atk=a;d.hp=B-a;
  }
  d.stv=3;return true;
}
function rkUnregister(id){delete CARDS[id];delete rkArt[id]}
function rkSave(){try{localStorage.setItem(MYKEY,JSON.stringify(MY));return true}catch(e){return false}}
function rkLoad(){
  const okM=d=>EL[d.el]&&IC[d.L]&&IC[d.R]&&RES[d.res],okT=d=>d.type==='t'&&(TACK[d.tk]||TSET[d.tk])&&d.t&&d.x;
  try{const a=JSON.parse(localStorage.getItem(MYKEY)||'[]');if(Array.isArray(a))MY=a.filter(d=>d&&d.id&&d.img&&(d.type==='t'?okT(d):okM(d)))}catch(e){MY=[]}
  // 前の版の名前（星明かりのねこキラネコ／光のねこ／炎牙ネコ）を今の名前に直す。自分でつけた名前はそのまま
  let fixed=false;
  const lbOf=ja=>RK_LABELS.find(l=>l.ja===ja);
  for(const d of MY)if(!d.nv&&RK_ELC[d.el]){
    const s=d.sn||'',oldPre=d.pre&&RK_OLDPRE.test(d.pre);
    const auto=oldPre?(/^[ァ-ヶー]{2,6}$/.test(s)||s===d.seen||['トゲトゲ','まるまる','らくがき'].includes(s)):(!d.pre&&/^[一-龯]{2}[ァ-ヶー]{1,6}$/.test(s)&&RK_ELC[d.el].includes(s[0]));
    if(!oldPre&&!auto)continue;
    if(auto){const nm=rkName(d.seen?lbOf(d.seen):null,d.el,RK_SEALTR[d.L]||'plain',rkRng(rkHash(d.id)),d.cost);d.sn=nm[0]+nm[1];d.nb=nm[0].length}
    d.pre='';d.name=d.sn;d.nv=3;fixed=true;
  }
  // 前の版のカードには技名・能力名がないので、絵に合った名前だけつける（効果はそのまま）
  const sc0={spiky:0,round:0,solid:0,big:0,fast:0,detail:0,colorful:0,sym:0};
  for(const d of MY)if(d.type!=='t'&&!d.resn){
    const lb=d.seen?lbOf(d.seen):null,r=rkRng(rkHash(d.id)+7),a=rkArch(lb,sc0);
    d.resn=rkResName(a,d.res,lb,sc0,r);if(d.sp&&!d.spn)d.spn=rkSpName(a,d.sp,lb,sc0,r);fixed=true;
  }
  // 2026-11-23 低コストの ATK+HP の基準を下げた（DRAW_STAT。コスト1〜3は−1、4は−0.5）。前に描いたカードも同じだけ下げる
  // （.5 は運で。多いほうから引き、どちらも1は残す。元の数字は st0 に残す）。stv:2 はもう直したカードと新しいカード
  for(const d of MY)if(d.type!=='t'&&!d.stv){
    let n=Math.floor((DRAW_STAT_OLD[d.cost]||0)-(DRAW_STAT[d.cost]||0)+rkRng(rkHash(d.id)+11)());
    d.st0=[d.atk,d.hp];
    while(n>0&&d.atk+d.hp>2){if(d.hp>d.atk)d.hp--;else d.atk--;n--}
    d.stv=2;fixed=true;
  }
  // 2026-11-30 ユーザー「1コスのモンスターのステータスは1に」：前に描いたコスト1のカードも ATK1・HP1（もとの数字は st1）
  for(const d of MY){const a=[d.atk,d.hp];if(cost1Fix(d)){if(!d.st1)d.st1=a;fixed=true}}
  // 2026-11-30 必殺技のゲージを見直した（rules_cards_decks.js の SPX）：描いたカードのゲージ spg/spg2 も今の表で作りなおす
  for(const d of MY){
    if(d.sp&&SPX[d.sp]&&d.spx!=null){const g=SPX[d.sp].g(d.spx);if(d.spg!==g){d.spg=g;fixed=true}}
    if(d.sp2&&SPX[d.sp2]&&d.spx2!=null){const g=SPX[d.sp2].g(d.spx2);if(d.spg2!==g){d.spg2=g;fixed=true}}
  }
  // 2026-12-01 かいたカードの ATK+HP の基準を新しくした（rkRestat）
  for(const d of MY)if(rkRestat(d))fixed=true;
  // タクティクスの強さの段を変えたとき：前の段の [数, コスト] なら同じ段の今の数字に。効果の文はいつも今の文に
  for(const d of MY)if(d.type==='t'&&RK_TK[d.tk]){
    const T=RK_TK[d.tk],olds=RK_TK_OLDLV[d.tk]||[];
    if(olds.length&&!T.lv.some(([n,c])=>n===d.tn&&c===d.cost))for(const old of olds){const k=old.findIndex(([n,c])=>n===d.tn&&c===d.cost);if(k>=0){[d.tn,d.cost]=T.lv[k];fixed=true;break}}
    const x=T.x(d.tn);if(d.x!==x){d.x=x;fixed=true}
  }
  if(fixed)rkSave();
  for(const d of MY)rkRegister(d);rkCssSync();rkSyncDeck();
}
// お絵かきデッキのモンスター21枚のコストの並び（1〜5、6は6以上）と、埋めるのに使う基本カード（各コストに3枚以上あるので、3枚までの決まりでも足りる）
const RK_CURVE=[0,3,5,5,4,2,2];
// 2026-11-24 コストの見直しで ヒノコ・マリン→3、ノクス→4、セレス→5、バルカン→7 に動いたので入れなおした
const RK_FILL=[[],['pikke','goron','puchiru','kolopo'],['pirika','imp','moris','fee'],['hinoko','marin','gard','luna','jin','raika'],['noxs','zekt','ars','orca'],['volga','celes'],['vulcan']];
function rkSyncDeck(){
  DECKS.length=3;
  // モンスターは新しい10種類（ふつうは2枚、コスト1と5以上は1枚）、タクティクスは新しい4種類×2枚（9枚まで）。
  // 足りない分は、下の おすすめデッキ をもとにして埋める（RK_CURVE・RK_FILL は 2026-12-01 まで使っていた前のやり方）
  const rev=MY.slice().reverse(),use=rev.filter(d=>d.type!=='t').slice(0,10),tuse=rev.filter(d=>d.type==='t').slice(0,4);
  if(!use.length&&!tuse.length){deSync();return}
  // 2026-12-01：足りない分は、かいたカードの属性・印にいちばん近い おすすめデッキ（3つ）をもとにして、かいたカードと コストの近いカードを入れかえる
  // （前は RK_CURVE・RK_FILL のばらばらの基本カードで埋めていて、かいたカード0枚でも基本デッキに41.8%しか勝てなかった。おすすめデッキは印がそろっている）
  const list={},sw={},elc={};
  for(const d of use){const n=d.cost<=1||d.cost>=5?1:2;list[d.id]=n;elc[d.el]=(elc[d.el]||0)+n;for(const s of[d.L,d.R])sw[s]=(sw[s]||0)+n}
  const score=D=>{let s=0;for(const e of D.els)s+=elc[e]||0;for(const id in D.list){const c=CARDS[id];if(c&&c.type==='m')s+=((sw[c.L]||0)+(sw[c.R]||0))*D.list[id]/84}return s};
  const base=DECKS.slice(0,3).reduce((b,D)=>score(D)>score(b)?D:b,DECKS[0]);
  const mons=[],tacs=[];for(const id in base.list)for(let k=0;k<base.list[id];k++)(CARDS[id].type==='m'?mons:tacs).push(id);
  const take=(arr,cost)=>{let bj=-1,bd=1e9;for(let j=0;j<arr.length;j++){const d=Math.abs(CARDS[arr[j]].cost-cost);if(d<bd){bd=d;bj=j}}if(bj>=0)arr.splice(bj,1)};
  for(const d of use)for(let k=0;k<list[d.id];k++)take(mons,d.cost);
  let t=0;for(const d of tuse){const n=Math.min(2,9-t);if(n>0){list[d.id]=n;t+=n;for(let k=0;k<n;k++)take(tacs,d.cost)}}
  for(const id of mons.concat(tacs))list[id]=(list[id]||0)+1;
  const cnt={};for(const d of use)cnt[d.el]=(cnt[d.el]||0)+1;
  const els=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]).slice(0,3);
  DECKS.push({name:'お絵かきデッキ',els:els.length?els:['light'],desc:`自分でかいた${[use.length?`モンスター${use.length}種類`:'',tuse.length?`タクティクス${tuse.length}種類`:''].filter(Boolean).join('・')}と、「${base.name}」のカード`,list,my:true});
  deSync();
}

