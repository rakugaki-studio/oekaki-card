'use strict';
/* ---- 新しい共鳴効果（19）と必殺技（17）を、絵に合わせて選ぶ（2026-11-23） ----
   共鳴効果：カードの印（牙・盾・星・心。虹ならどれでも）に合う系統から。絵のタイプ（moves.js の rkArch）に合うものと、
             物の知識表（know_*.js）にある前の効果と意味の近いものが出やすい。特別（入れ替え・効果けし）はまれ。
   必殺技：知識表の前の技と意味の近いもの（技名もそのまま）か、タイプに合う新しい技。ゲージは X から SPX で決まり、
           （コスト-3）〜コスト（6まで）に入るものだけ。
   強さの点（RK_PT2）は makecard.js でATK+HPから引く */
const RK_NEW_RES={atk1:'atkX',pierce:'pierce',haste:'rush',drSelf:'drX',drAdj:'drAdjX',lifeStart:'lifeX',drawOnDeath:'drawDeathX',healEnd:'healAdj',regen:'healAdj',gaugeStart:'resG'};
const RK_NEW_SP={flare:'hit',starfall:'hit',gale:'hit',raikou:'shot',tsunami:'blast',gigabolt:'blast',reap:'cull',drop:'mend',sanctuary:'mendAll',aurora:'mendAll',bloom:'mendAll'};
// （2026-11-24）first pinch counterUp shroud rallyAdj energyStart drain eggDeath mimic と、必殺技 eggSp guardSeal を足した
const RK_ARCH_RES2={fang:['atkX','pierce','reach','killG','first','pinch','drain'],shell:['drX','drAdjX','hpX','cover','barrier','counterUp'],heal:['healAdj','lifeX','drawDeathX','spHeal','resDraw','rallyAdj','eggDeath'],
  storm:['atkX','reach','resG','pierce','pinch'],swift:['rush','reach','resDraw','atkX','first','shroud'],machine:['resG','spTax','barrier','drX','energyStart'],trick:['hush','flip','spTax','resDraw','killG','shroud','mimic','drain']};
const RK_ARCH_SP2={fang:['power','rallyA','weak','stun','hit','guardSeal','destroy'],shell:['stun','weak','rallyB','mend'],heal:['mend','mendAll','revive','study','rallyB','eggSp'],storm:['blast','swap','seal','hit','guardSeal','destroy'],
  swift:['power','swap','stun','bounce','shot','clone'],machine:['study','mute','seal','weakP','shot','clone','guardSeal'],trick:['bounce','seal','mute','prism','swap','revive','weakP','clone','eggSp','destroy']};   // destroy（はかい）はゲージ6なのでコスト6以上だけ
// 名前のことば（知識表に名前がないとき）。「〇〇の＋ことば」で読めるよう、名詞にそろえる（2026-11-23 見直し）
const RK_RESW2={atkX:['ほんき','いかり','ちからこぶ','やるき'],pierce:['つらぬき','いっきうち'],reach:['まわりこみ','ひろいしや','とおめがね'],rush:['とびだし','はやがけ','いちばんのり'],
  drX:['かたいからだ','てっぺき','まもりのかまえ'],drAdjX:['まもりのわ','なかまのたて'],hpX:['ねばりづよさ','スタミナ','がんじょうなからだ'],cover:['みがわり','かばいだて'],barrier:['バリア','まもりのまく'],
  killG:['かちどき','せんりひん'],spTax:['にらみ','じゃまだて'],spHeal:['ひといき','たてなおし'],resG:['しゅうちゅう','ためこみ'],healAdj:['なかまおもい','いたわり'],
  lifeX:['ぽかぽか','げんきのもと'],drawDeathX:['おみやげ','バトンタッチ'],resDraw:['ひらめき','めききのめ'],flip:['あまのじゃく','うらおもて'],hush:['しずけさ','ちんもくのにらみ'],
  first:['せんせい','さきがけ','いちばんやり'],drain:['すいとり','ちからすい'],rallyAdj:['なかまのちから','おうえんだん'],shroud:['かくれみ','めくらまし'],counterUp:['かえりうち','しっぺがえし'],
  pinch:['ふくつ','がけっぷち','ねばりごし'],energyStart:['わきみず','エネルギーのいずみ'],mimic:['ものまね','まねっこ'],eggDeath:['のこしもの','たまごのおくりもの']};
// 必殺技のことば。前からある技と同じ意味のものは moves.js の RK_SPW（絵のタイプごとのことば：キバ→クロー、あらし→ブレス、きかい→ビーム…）を使う
const RK_SPOLD={hit:x=>x>=3?'starfall':'flare',blast:x=>x>=3?'gigabolt':'tsunami',shot:()=>'raikou',cull:()=>'reap',mend:()=>'drop',mendAll:()=>'sanctuary'};
const RK_SPW2={power:['ためこうげき','フルパワー','ちからため'],rallyA:['ときのこえ','おうえんだん'],rallyB:['だいおうえん','みんなのちから'],seal:['ふういん','しるしけし'],mute:['ちんもくのじゅもん','おしずかに'],
  stun:['いかく','にらみつけ'],bounce:['ふきとばし','おかえりなさい'],swap:['まぜこぜ','いれかえのじゅつ'],weak:['しびれ','よわらせ'],weakP:['のろい','ちからぬき'],prism:['にじのかけはし','レインボー'],
  revive:['よみがえり','ふっかつのいのり'],study:['さがしもの','ひらめき'],clone:['ぶんしん','ふたごのじゅつ','うりふたつ','コピーのじゅつ'],
  eggSp:['たまごをうむ','すだち','こそだて'],guardSeal:['ガードくずし','まもりやぶり'],destroy:['はかい','ほろびのいちげき','けしさるちから']};
// 知識表の名前のうち、新しい効果と意味がずれるもの（2回攻撃・ライフ回復・自分だけ回復）は使わない
const RK_NONAME=new Set(['gale','bloom','aurora','regen']);
// 絵の名前をつけるのは半分ちょっと。つけるときは「〇〇の」（10字まで）
const rkJoin2=(r,obj,w)=>obj&&r()<.6&&(obj+'の'+w).length<=10?obj+'の'+w:w;// 共鳴効果の X（コストが高いほど大きい。「どの列にも」の X はダメージが減る数なので、高いほど小さい）
function rkResX(id,cost){
  if(RES_NOX.has(id))return undefined;
  switch(id){
    case'atkX':case'spHeal':case'pinch':return cost<=3?1:cost<=6?2:3;
    case'drain':return cost<=3?1:cost<=6?2:3;
    case'hpX':return Math.min(3,1+Math.floor(cost/3));
    case'reach':return cost<=3?2:1;
    case'healAdj':return cost>=5?2:1;
    case'resDraw':return cost>=7?2:1;
    default:return cost>=6?2:1;   // drX drAdjX killG spTax resG lifeX drawDeathX
  }
}
function rkWPick(r,L){let t=r()*L.reduce((a,x)=>a+x.v,0);for(const x of L){t-=x.v;if(t<=0)return x}return L[L.length-1]}
// 強いモンスターの2つ目（2026-11-24 ユーザー「強いモンスターはたまに2つ。バランスはとって」）
// コスト5〜6は15%、7以上は30%。必殺技があれば半分は2つ目の必殺技、それ以外は2つ目の共鳴効果（1つ目とちがうもの。ものまねはのぞく）。
// 強さの点はどちらも makecard.js で ATK+HP から引く。返り値 {}／{res2,rx2,resn2}／{sp2,spx2,spg2,spn2}
const RK_TWO_PR=c=>c>=7?.3:c>=5?.15:0;
const RK_TWO_TAX=.2;   // 2つ持つときに追加で引く ATK+HP（makecard.js）
function rkMoves2nd(w,cost,r,sc,L,R,mv){
  if(!(r()<RK_TWO_PR(cost)))return{};
  const arch=rkArch(w.lb,sc),obj=rkMoveObj(w.lb,sc),fit=typeof rkFitOf==='function'?rkFitOf(w):{res:{},sp:{}};
  if(mv.sp&&r()<.5){
    const cg=Math.min(cost,6),fits=id=>(id==='clone'?[cost]:SPX[id].xs).filter(x=>{const g=SPX[id].g(x);return g<=cg&&g>=Math.max(1,cg-3)});
    const SL=[];for(const id in SPX){if(id===mv.sp||!fits(id).length)continue;SL.push({id,v:(RK_ARCH_SP2[arch].includes(id)?1.3:.3)+(fit.sp[id]?2*fit.sp[id].v:0)})}
    if(SL.length){
      const sp2=rkWPick(r,SL).id,xs=fits(sp2),spx2=xs[Math.floor(r()*xs.length)];let spn2;
      if(fit.sp[sp2]&&r()<.85)spn2=rkJoin2(r,obj,rkPick(r,fit.sp[sp2].n));
      else if(RK_SPOLD[sp2]){const W=RK_SPW[RK_SPOLD[sp2](spx2)]||{};spn2=rkJoin2(r,obj,rkPick(r,W[arch]||W.def||['ひっさつ']))}
      else spn2=rkJoin2(r,obj,rkPick(r,RK_SPW2[sp2]||['ひっさつ']));
      return{sp2,spx2,spg2:SPX[sp2].g(spx2),spn2};
    }
  }
  const ic=new Set([L,R]),rb=ic.has('rainbow'),RL=[];
  for(const id in RES_IC){if(id===mv.res||id==='mimic')continue;let v=rb||ic.has(RES_IC[id])?1:.3;if(RK_ARCH_RES2[arch].includes(id))v+=1;if(fit.res[id])v+=3*fit.res[id].v;RL.push({id,v})}
  const res2=rkWPick(r,RL).id;
  return{res2,rx2:rkResX(res2,cost),resn2:rkJoin2(r,obj,rkPick(r,fit.res[res2]&&r()<.85?fit.res[res2].n:RK_RESW2[res2]))};
}
// 返り値 {res,rx,resn,sp,spx,spg,spn}
function rkMoves5(w,cost,r,sc,L,R){
  const arch=rkArch(w.lb,sc),obj=rkMoveObj(w.lb,sc),ic=new Set([L,R]),rb=ic.has('rainbow');
  // 知識表から：前の効果 → 新しい効果（名前つき）
  const kres={},ksp={};
  for(const{k,w:wt}of w.K){
    for(const e of k.res){const n=RK_NEW_RES[e.id];if(n&&!kres[n])kres[n]={v:wt,n:RK_NONAME.has(e.id)?null:e.n}}
    for(const e of k.sp){const n=RK_NEW_SP[e.id];if(n&&!(ksp[n]&&ksp[n].n))ksp[n]={v:wt,n:RK_NONAME.has(e.id)?null:e.n}}
  }
  // 共鳴効果：まず系統（牙・盾・星・心）を同じくらいの割合でえらぶ。印に合う系統は3倍、特別はまれ。系統の中は絵のタイプと知識表に合うものが出やすい
  const GW={fang:1,shield:1,star:1,heart:1,sp:.3};for(const g of['fang','shield','star','heart'])if(rb||ic.has(g))GW[g]=3;
  // その物ならではの能力（know_fit.js）がある系統は出やすく（蚊→すいとる、オウム→ものまね）
  const fit=typeof rkFitOf==='function'?rkFitOf(w):{res:{},sp:{}};
  const fk=w.lb&&w.lb.word?2:1;   // 「なにをかいたの？」で書いたことば（know_words.js）は、はっきりしているので「ならでは」を2倍
  for(const id in fit.res)if(RES_IC[id]&&!((id==='pierce'||id==='first')&&cost<3))GW[RES_IC[id]]+=2.5*fk*fit.res[id].v;
  const hasFit=Object.keys(fit.res).length>0;
  const grp=rkWPick(r,Object.entries(GW).map(([id,v])=>({id,v}))).id,RL=[];
  for(const id in RES_IC){
    if(RES_IC[id]!==grp||((id==='pierce'||id==='first')&&cost<3))continue;   // せんせいは強いのでコスト3以上
    let v=hasFit?.5:1;if(RK_ARCH_RES2[arch].includes(id))v+=hasFit?.8:1.5;if(kres[id])v+=3*kres[id].v;if(fit.res[id])v+=5*fk*fit.res[id].v;   // ならではがある物は、関係ない能力を半分に
    RL.push({id,v});
  }
  const res=rkWPick(r,RL).id,rx=rkResX(res,cost);
  const resn=kres[res]&&kres[res].n&&r()<.8?kres[res].n:fit.res[res]&&r()<.85?rkJoin2(r,obj,rkPick(r,fit.res[res].n)):rkJoin2(r,obj,rkPick(r,RK_RESW2[res]));  // 必殺技
  let sp,spx,spg,spn;
  if(cost>=2&&r()<.25+.08*cost){
    // ぶんしんの X はカードのコスト
    const cg=Math.min(cost,6),fits=id=>(id==='clone'?[cost]:SPX[id].xs).filter(x=>{const g=SPX[id].g(x);return g<=cg&&g>=Math.max(1,cg-3)});
    const SL=[];
    for(const id in SPX){
      if(!fits(id).length)continue;
      let v=0;
      if(ksp[id])v+=2*ksp[id].v+.6;
      if(RK_ARCH_SP2[arch].includes(id))v+=.8;
      if(fit.sp[id])v+=2.5*fk*fit.sp[id].v;
      if(v>0)SL.push({id,v});
    }
    if(SL.length){
      sp=rkWPick(r,SL).id;const xs=fits(sp);spx=xs[Math.floor(r()*xs.length)];spg=SPX[sp].g(spx);
      if(ksp[sp]&&ksp[sp].n&&r()<.85)spn=ksp[sp].n;
      else if(fit.sp[sp]&&r()<.85)spn=rkJoin2(r,obj,rkPick(r,fit.sp[sp].n));
      else if(RK_SPOLD[sp]){const W=RK_SPW[RK_SPOLD[sp](spx)]||{};spn=rkJoin2(r,obj,rkPick(r,W[arch]||W.def||['ひっさつ']))}
      else spn=rkJoin2(r,obj,rkPick(r,RK_SPW2[sp]));
    }
  }
  return{res,rx,resn,sp,spx,spg,spn};
}
