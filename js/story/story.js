'use strict';
/* =========================================================
   ストーリーモード（2026-11-24 ユーザー指示「ストーリーモードを追加して」）
   スケッチランドの色が「まっしろ」に消されていく。かいた絵をカードにできる「お絵かき使い」のあなたが、
   月うさぎのピョンタと旅をして色をとりもどす。4章×3ステージ。登場人物ははじめからあるカード（絵＝顔）。
   ・ステージ：対戦前の会話 → 自分のデッキをえらぶ → 相手（専用デッキ・CPU）と対戦 → 勝てば会話のつづき・クリア
   ・章をクリアすると、その章のボスの絵のスリーブがもらえる（sleeve.js の SLV に足す）
   ・保存：localStorage tr_story {done:[ステージid], pro:プロローグを見た, deck:さいごにえらんだデッキの名前}
   ========================================================= */
const STORY_KEY='tr_story';

/* ---- ストーリーだけのカード（2026-11-24 ユーザー「敵のデッキの一部は完全オリジナルに。ボスには強力な切り札を」）----
   カード一覧・デッキ編成には出さない（列挙されない形で CARDS に入れる）。絵は basicart.js の RK_BASIC_ART に足して起動時にかく。
   モンスターの ATK+HP は、ほかのカードと同じ DRAW_STAT−効果の点（.5 は下げる）。切り札（trump）は bonus ぶん多い。lean は ATK の割合 */
// 切り札の必殺技（ストーリーだけ。SPX に入れないので、お絵かきカードにはつかない）
Object.assign(SP,{
  fortress:{n:'てっぺきようさい',g:3,t:'none',x:'自分のモンスター全員にバリアをはる（次に受けるダメージを1回防ぐ）',f:(S,p)=>{S.pl[p].lane.forEach((m,i)=>{if(m){m.bar=true;E(S,{t:'fx',p,s:i,txt:'バリア'})}});lg(S,'味方全員にバリア！',p)}},
  fade:{n:'いろあせのかぜ',g:4,t:'none',x:'相手のモンスター全員のATK-2（次の相手ターン終了時まで）',f:(S,p)=>{S.pl[1-p].lane.forEach((m,i)=>{if(!m)return;m.wkt=(m.wku>=S.turnNo?m.wkt||0:0)+2;m.wku=S.turnNo+1;E(S,{t:'fx',p:1-p,s:i,txt:'ATK-2'})})}},
  thunderstorm:{n:'てんらいのあらし',g:6,t:'none',x:'相手のモンスター全員に3ダメージ、相手プレイヤーに2ダメージ',f:(S,p)=>{hitAll(S,1-p,3);hitPlayer(S,1-p,2)}},
  whitebreath:{n:'まっしろのいき',g:6,t:'none',x:'相手のモンスター全員に5ダメージ',f:(S,p)=>hitAll(S,1-p,5)}
});
Object.assign(SP_KIND,{fortress:'守り',fade:'妨害',thunderstorm:'攻撃',whitebreath:'攻撃'});
// 切り札のタクティクス「まっしろのせかい」：場のモンスターをぜんぶ破壊（自分のもふくむ）
TACF.st_world=(S,p)=>{for(const q of[1-p,p])for(let i=0;i<3;i++)destroyM(S,q,i)};
const STORY_PT={fortress:.6,fade:.6,thunderstorm:1,whitebreath:1.2};   // 切り札の技の点（ATK+HP を出すのに使う）
const STORY_CARDS={
  // 1-3 ガルド隊長の切り札
  garudgiga:{name:'城塞甲虫ガルド・ギガ',sn:'ガルド・ギガ',cost:6,el:'forest',L:'shield',R:'shield',res:'drAdjX',rx:2,res2:'cover',sp:'fortress',lean:.35,trump:1,art:{plan:'bug',tk:'rock',fx:['ring','rays']}},
  // 2-3 白い森の軍団（まっしろのジュモク）
  tsurun:{name:'しろツタのツルン',sn:'ツルン',cost:1,el:'forest',L:'heart',R:'shield',res:'drSelf',lean:.4,art:{plan:'worm',tk:'plant'}},
  boyake:{name:'ぼやけだけのボヤケ',sn:'ボヤケ',cost:2,el:'forest',L:'shield',R:'heart',res:'hpX',rx:1,lean:.3,art:{plan:'mushroom',tk:'fluffy'}},
  shiroha:{name:'しろはねのシロハ',sn:'シロハ',cost:2,el:'light',L:'star',R:'heart',res:'healAdj',rx:1,lean:.5,art:{plan:'bug',tk:'star',fx:['sparkle']}},
  mokoke:{name:'こけむしのモコケ',sn:'モコケ',cost:3,el:'forest',L:'shield',R:'shield',res:'drAdjX',rx:1,lean:.35,art:{plan:'golem',tk:'plant'}},
  kotsuko:{name:'しろきつつきのコツコ',sn:'コツコ',cost:3,el:'forest',L:'fang',R:'star',res:'atkX',rx:1,sp:'hit',spx:2,lean:.6,art:{plan:'bird',tk:'plant',fx:['speed']}},
  irokeshi:{name:'色けしフクロウのイロケシ',sn:'イロケシ',cost:4,el:'light',L:'star',R:'heart',res:'hush',sp:'seal',spx:0,lean:.5,art:{plan:'bird',tk:'ghost',fx:['orbs']}},
  shirakaba:{name:'しらかばの番人シラカバ',sn:'シラカバ',cost:5,el:'forest',L:'shield',R:'heart',res:'cover',sp:'mendAll',spx:2,lean:.35,art:{plan:'tree',tk:'fluffy',fx:['ring']}},
  jumokushiro:{name:'白き大樹ジュモク・シロ',sn:'ジュモク・シロ',cost:7,el:'forest',L:'shield',R:'heart',res:'hpX',rx:3,res2:'healAdj',rx2:2,sp:'fade',lean:.35,bonus:2,trump:1,art:{plan:'tree',tk:'fluffy',fx:['ring','sparkle','rays']}},
  // 3-3 雷鳴の眷属（イカヅチ）
  pirine:{name:'ぴりぴりネズミのピリネ',sn:'ピリネ',cost:1,el:'thunder',L:'fang',R:'star',res:'rush',lean:.65,art:{plan:'chibi',tk:'elec',fx:['bolts']}},
  tsubarai:{name:'かみなりツバメのツバライ',sn:'ツバライ',cost:2,el:'thunder',L:'star',R:'fang',res:'atkX',rx:1,lean:.6,art:{plan:'bird',tk:'elec',fx:['speed']}},
  unrou:{name:'雷雲狼のウンロウ',sn:'ウンロウ',cost:3,el:'thunder',L:'fang',R:'fang',res:'first',lean:.7,art:{plan:'quad',tk:'elec',fx:['bolts']}},
  biriuna:{name:'でんきウナギのビリウナ',sn:'ビリウナ',cost:3,el:'thunder',L:'heart',R:'fang',res:'drain',rx:1,sp:'shot',spx:2,lean:.5,art:{plan:'snake',tk:'elec'}},
  inataka:{name:'いなずまダカのイナタカ',sn:'イナタカ',cost:4,el:'thunder',L:'star',R:'star',res:'reach',rx:1,sp:'hit',spx:3,lean:.6,art:{plan:'bird',tk:'elec',fx:['bolts','speed']}},
  dondoko:{name:'雷太鼓のドンドコ',sn:'ドンドコ',cost:5,el:'thunder',L:'shield',R:'fang',res:'rallyAdj',rx:1,sp:'rallyA',spx:1,lean:.45,art:{plan:'golem',tk:'elec',fx:['ring']}},
  mikorai:{name:'雷鳴の巫女ミコライ',sn:'ミコライ',cost:4,el:'light',L:'star',R:'heart',res:'resG',rx:1,sp:'seal',spx:0,lean:.45,art:{plan:'human',role:'mage',tk:'elec',fx:['sparkle']}},
  tenraiou:{name:'天雷王イカヅチ',sn:'天雷王',cost:8,el:'thunder',L:'fang',R:'rainbow',res:'first',res2:'reach',rx2:1,sp:'thunderstorm',lean:.55,bonus:2,trump:1,art:{plan:'phoenix',tk:'elec',fx:['bolts','rays','sparkle']}},
  // 4-3 まっしろ軍団（ホロビ）
  shirokage:{name:'しろいかげのシロカゲ',sn:'シロカゲ',cost:1,el:'dark',L:'heart',R:'star',res:'gaugeOnDeath',lean:.5,art:{plan:'ghost',tk:'fluffy'}},
  keshigomun:{name:'けしゴムン',sn:'ケシゴムン',cost:2,el:'dark',L:'fang',R:'heart',res:'burnOnDeath',lean:.55,art:{plan:'robot',tk:'fluffy'}},
  masshiron:{name:'まっしろスライムのマッシロン',sn:'マッシロン',cost:2,el:'light',L:'star',R:'star',res:'mimic',lean:.45,art:{plan:'slime',tk:'fluffy',fx:['sparkle']}},
  nurikeshi:{name:'ぬりけしナイトのヌリケシ',sn:'ヌリケシ',cost:4,el:'dark',L:'shield',R:'fang',res:'drX',rx:1,sp:'weak',spx:2,lean:.5,art:{plan:'human',role:'knight',tk:'ghost'}},
  hakushi:{name:'白紙の魔導士ハクシ',sn:'ハクシ',cost:4,el:'light',L:'star',R:'heart',res:'spTax',rx:1,sp:'mute',spx:0,lean:.5,art:{plan:'human',role:'mage',tk:'fluffy',fx:['orbs']}},
  karappo:{name:'からっぽドラゴンのカラッポ',sn:'カラッポ',cost:6,el:'dark',L:'fang',R:'fang',res:'pierce',sp:'blast',spx:2,lean:.6,art:{plan:'babydragon',tk:'ghost',fx:['ring']}},
  shiromon:{name:'まっしろの門番シロモン',sn:'シロモン',cost:5,el:'light',L:'shield',R:'star',res:'cover',sp:'mendAll',spx:2,lean:.35,art:{plan:'golem',tk:'fluffy',fx:['rays']}},
  horobizero:{name:'虚白竜ホロビ・ゼロ',sn:'ホロビ・ゼロ',cost:9,el:'dark',L:'rainbow',R:'rainbow',res:'killG',rx:2,res2:'shroud',sp:'whitebreath',lean:.5,bonus:1,trump:1,art:{plan:'dragon',tk:'fluffy',fx:['ring','rays','sparkle']}},
  // ---- 2026-11-25「もっとオリジナルカードだけの敵を増やして」で足した5つのデッキ ----
  // 1-3 方眼村の守備隊（ガルド隊長）：かたい守り
  masume:{name:'ますめムシのマスメ',sn:'マスメ',cost:1,el:'forest',L:'shield',R:'heart',res:'drSelf',lean:.4,art:{plan:'bug',tk:'plant'}},
  penpei:{name:'えんぴつ兵のペンペイ',sn:'ペンペイ',cost:2,el:'forest',L:'fang',R:'shield',res:'atkX',rx:1,lean:.55,art:{plan:'human',role:'sword',tk:'plant'}},
  jougi:{name:'じょうぎトカゲのジョーギ',sn:'ジョーギ',cost:2,el:'forest',L:'shield',R:'star',res:'hpX',rx:1,lean:.4,art:{plan:'quad',tk:'rock'}},
  konpa:{name:'コンパスグモのコンパ',sn:'コンパ',cost:3,el:'forest',L:'star',R:'fang',res:'reach',rx:1,sp:'hit',spx:2,lean:.55,art:{plan:'spider',tk:'plant'}},
  kakubou:{name:'かくかくガメのカクボウ',sn:'カクボウ',cost:3,el:'forest',L:'shield',R:'shield',res:'drX',rx:1,lean:.35,art:{plan:'turtle',tk:'rock'}},
  sashigoro:{name:'ものさしゴーレムのサシゴロ',sn:'サシゴロ',cost:4,el:'forest',L:'shield',R:'heart',res:'drAdjX',rx:1,sp:'mendAll',spx:1,lean:.4,art:{plan:'golem',tk:'rock'}},
  kadomon:{name:'方眼門のカドモン',sn:'カドモン',cost:5,el:'forest',L:'shield',R:'shield',res:'cover',sp:'mendAll',spx:2,lean:.35,art:{plan:'golem',tk:'rock',fx:['ring']}},
  // 2-2 よやみの猫一座（ミルル）：じゃまとかくれんぼ
  yorunya:{name:'よるねこのヨルニャ',sn:'ヨルニャ',cost:1,el:'dark',L:'fang',R:'star',res:'rush',lean:.6,art:{plan:'chibi',tk:'ghost'}},
  kagebo:{name:'かげぼうしのカゲボ',sn:'カゲボ',cost:2,el:'dark',L:'heart',R:'star',res:'gaugeOnDeath',lean:.5,art:{plan:'ghost',tk:'ghost'}},
  kamenya:{name:'かめんねこのカメニャ',sn:'カメニャ',cost:2,el:'dark',L:'star',R:'star',res:'hush',lean:.5,art:{plan:'headbody',tk:'ghost',fx:['orbs']}},
  tsukiba:{name:'つきこうもりのツキバ',sn:'ツキバ',cost:3,el:'dark',L:'fang',R:'heart',res:'drain',rx:1,sp:'weak',spx:1,lean:.45,bonus:1,art:{plan:'bat',tk:'ghost',fx:['orbs']}},
  itomaru:{name:'あやつりにんぎょうのイトマル',sn:'イトマル',cost:3,el:'dark',L:'star',R:'heart',res:'spTax',rx:1,sp:'seal',spx:0,lean:.45,bonus:1,art:{plan:'human',role:'mage',tk:'ghost'}},
  fuwakuro:{name:'くろふうせんのフワクロ',sn:'フワクロ',cost:4,el:'dark',L:'heart',R:'shield',res:'shroud',sp:'stun',spx:0,lean:.4,bonus:1,art:{plan:'cloud',tk:'ghost'}},
  nyaza:{name:'座長ねこのニャザ',sn:'ニャザ',cost:5,el:'dark',L:'fang',R:'star',res:'rallyAdj',rx:1,sp:'rallyA',spx:1,lean:.5,bonus:1,art:{plan:'quad',tk:'ghost',fx:['sparkle','rays']}},
  // 3-2 消された村の剣士団（ネバリ）：速い攻め
  hibachi:{name:'ひばなこぞうのヒバチ',sn:'ヒバチ',cost:1,el:'fire',L:'fang',R:'fang',res:'atkX',rx:1,lean:.6,art:{plan:'chibi',tk:'fire'}},
  kogata:{name:'こがたな犬のコガタ',sn:'コガタ',cost:2,el:'fire',L:'fang',R:'shield',res:'pierce',lean:.6,bonus:-1,art:{plan:'quad',tk:'fire'}},
  enbu:{name:'えんぶどりのエンブ',sn:'エンブ',cost:2,el:'fire',L:'star',R:'fang',res:'rush',lean:.6,art:{plan:'bird',tk:'fire',fx:['speed']}},
  takemaru:{name:'たけざむらいのタケマル',sn:'タケマル',cost:3,el:'fire',L:'fang',R:'shield',res:'drX',rx:1,sp:'hit',spx:2,lean:.55,art:{plan:'human',role:'sword',tk:'plant'}},
  hinokage:{name:'ひのかげ射手のヒノカゲ',sn:'ヒノカゲ',cost:3,el:'fire',L:'star',R:'fang',res:'reach',rx:1,sp:'shot',spx:2,lean:.6,bonus:-1,art:{plan:'human',role:'archer',tk:'fire'}},
  kajidon:{name:'かじやゴーレムのカジドン',sn:'カジドン',cost:4,el:'fire',L:'shield',R:'fang',res:'rallyAdj',rx:1,sp:'rallyA',spx:1,lean:.45,art:{plan:'golem',tk:'rock',fx:['flames']}},
  homuragi:{name:'焔の師範ホムラギ',sn:'ホムラギ',cost:5,el:'fire',L:'fang',R:'star',res:'first',sp:'hit',spx:4,lean:.5,bonus:-1,art:{plan:'human',role:'sword',tk:'fire',fx:['flames','rays']}},
  // 4-1 星読みの塔（ホロス博士）：ゲージと全体わざ
  kirarin:{name:'ほしくずスライムのキラリン',sn:'キラリン',cost:1,el:'light',L:'star',R:'heart',res:'resG',rx:1,lean:.45,art:{plan:'slime',tk:'star',fx:['sparkle']}},
  tenbi:{name:'てんびんフクロウのテンビ',sn:'テンビ',cost:2,el:'light',L:'star',R:'star',res:'healAdj',rx:1,lean:.5,art:{plan:'bird',tk:'star'}},
  seiza:{name:'せいざクラゲのセイザ',sn:'セイザ',cost:2,el:'light',L:'heart',R:'star',res:'drawOnDeath',lean:.5,art:{plan:'jelly',tk:'star',fx:['orbs']}},
  yomi:{name:'星読み見習いのヨミ',sn:'ヨミ',cost:3,el:'light',L:'star',R:'heart',res:'spTax',rx:1,sp:'study',spx:1,lean:.5,art:{plan:'human',role:'mage',tk:'star'}},
  nagare:{name:'りゅうせいウオのナガレ',sn:'ナガレ',cost:4,el:'light',L:'fang',R:'star',res:'reach',rx:1,sp:'blast',spx:1,lean:.5,bonus:1,art:{plan:'fish',tk:'star',fx:['speed']}},
  tenmon:{name:'てんもんガメのテンモン',sn:'テンモン',cost:4,el:'light',L:'shield',R:'heart',res:'cover',sp:'mendAll',spx:2,lean:.35,art:{plan:'turtle',tk:'star',fx:['ring']}},
  subarun:{name:'ほしがみ竜のスバルン',sn:'スバルン',cost:6,el:'light',L:'star',R:'fang',res:'killG',rx:1,sp:'blast',spx:2,lean:.5,bonus:1,art:{plan:'dragon',tk:'star',fx:['sparkle','rays']}},
  // 4-2 双角の親衛隊（ツインホーン）：ちからおし
  tsunopo:{name:'つのっこのツノポ',sn:'ツノポ',cost:1,el:'fire',L:'fang',R:'fang',res:'atkX',rx:1,lean:.6,art:{plan:'quad',tk:'fire'}},
  ibamo:{name:'いばらウシのイバモー',sn:'イバモー',cost:2,el:'forest',L:'shield',R:'fang',res:'thorn',lean:.5,art:{plan:'quad',tk:'plant'}},
  kabutoban:{name:'かぶと虫兵のカブトバン',sn:'カブトバン',cost:3,el:'forest',L:'fang',R:'shield',res:'pierce',sp:'hit',spx:2,lean:.6,art:{plan:'bug',tk:'rock'}},
  gabura:{name:'ツノワニのガブラ',sn:'ガブラ',cost:3,el:'water',L:'fang',R:'heart',res:'drain',rx:1,lean:.6,bonus:-1,art:{plan:'quad',tk:'water'}},
  hornga:{name:'角闘士ホルンガ',sn:'ホルンガ',cost:4,el:'fire',L:'fang',R:'shield',res:'first',sp:'hit',spx:3,lean:.6,bonus:-1,art:{plan:'human',role:'knight',tk:'fire'}},
  yorosai:{name:'よろいサイのヨロサイ',sn:'ヨロサイ',cost:5,el:'forest',L:'shield',R:'fang',res:'drX',rx:1,sp:'power',spx:4,lean:.5,bonus:-1,art:{plan:'quad',tk:'rock',fx:['ring']}},
  kakudou:{name:'角の親衛長カクドウ',sn:'カクドウ',cost:6,el:'dark',L:'fang',R:'fang',res:'rallyAdj',rx:2,sp:'blast',spx:2,lean:.55,bonus:-1,art:{plan:'dragon',tk:'fire',fx:['flames']}},
  // 新しいデッキのタクティクス
  masumetate:{type:'t',name:'ますめのたて',tk:'barrier',tn:2,art:{obj:'shield',tk:'rock'}},
  muraonigiri:{type:'t',name:'むらのおにぎり',tk:'healdraw',tn:2,art:{obj:'bento',tk:'plant'}},
  ganbarappa:{type:'t',name:'がんばれラッパ',tk:'buff',tn:3,art:{obj:'horn',tk:'rock'}},
  kuroribon:{type:'t',name:'くろいリボン',tk:'seal',tn:1,art:{obj:'ofuda',tk:'ghost'}},
  shiitto:{type:'t',name:'しーっ',tk:'mute',tn:1,art:{obj:'smoke',tk:'ghost'}},
  nekodamashi:{type:'t',name:'ねこだまし',tk:'weak',tn:2,art:{obj:'gust',tk:'ghost',fx:['sparkle']}},
  yakiire:{type:'t',name:'やきいれ',tk:'buff',tn:4,art:{obj:'sword',tk:'fire',fx:['flames']}},
  honoogiri:{type:'t',name:'ほのおぎり',tk:'dmg',tn:3,art:{obj:'fireball',tk:'fire'}},
  hachimaki:{type:'t',name:'かくごのはちまき',tk:'courage',tn:1,art:{obj:'flag',tk:'fire'}},
  hoshinoshizuku:{type:'t',name:'ほしのしずく',tk:'gauge',tn:2,art:{obj:'drop',tk:'star',fx:['sparkle']}},
  yochimu:{type:'t',name:'よちむ',tk:'draw',tn:2,art:{obj:'bulb',tk:'star'}},
  ryuuseigun:{type:'t',name:'りゅうせいぐん',tk:'aoe',tn:1,art:{obj:'arrows',tk:'star',fx:['speed']}},
  tokinokoe:{type:'t',name:'ときのこえ',tk:'rallyAll',tn:2,art:{obj:'horn',tk:'fire',fx:['rays']}},
  jihibiki:{type:'t',name:'じひびき',tk:'quake',tn:2,art:{obj:'rock',tk:'rock'}},
  totsugeki:{type:'t',name:'とつげき',tk:'courage',tn:2,art:{obj:'flag',tk:'rock',fx:['speed']}},
  // タクティクス：tk と tn はお絵かきタクティクスと同じ（コストはその表から）。st_world だけ切り札
  shiroikiri:{type:'t',name:'しろいきり',tk:'weak',tn:2,art:{obj:'smoke',tk:'fluffy'}},
  morinomegumi:{type:'t',name:'もりのめぐみ',tk:'healdraw',tn:3,art:{obj:'leaf',tk:'plant',fx:['sparkle']}},
  nekkowana:{type:'t',name:'ねっこのわな',tk:'tcounter',tn:3,art:{obj:'spikes',tk:'plant'}},
  raigeki:{type:'t',name:'らいげき',tk:'dmg',tn:3,art:{obj:'bolt',tk:'elec',fx:['rays']}},
  houden:{type:'t',name:'ほうでん',tk:'aoe',tn:1,art:{obj:'bolt',tk:'elec',fx:['bolts','sparkle']}},
  inazumashibari:{type:'t',name:'いなずましばり',tk:'stun',tn:2,art:{obj:'snow',tk:'elec'}},
  keshisari:{type:'t',name:'けしさり',tk:'kill',tn:0,art:{obj:'scroll',tk:'fluffy',fx:['orbs']}},
  shiroiiki:{type:'t',name:'しろいいき',tk:'mute',tn:2,art:{obj:'gust',tk:'fluffy'}},
  karappotakara:{type:'t',name:'からっぽのたから',tk:'tchest',tn:3,art:{obj:'chest',tk:'fluffy'}},
  st_world:{type:'t',name:'まっしろのせかい',cost:7,t:'none',x:'場のモンスターを（自分のもふくめて）ぜんぶ破壊する',trump:1,art:{obj:'egg',tk:'fluffy',fx:['rays','ring']}}
};
(function storyCardsInit(){
  const pt=d=>{let s=0;for(const[k,x]of[[d.res,d.rx],[d.res2,d.rx2],[d.sp,d.spx],[d.sp2,d.spx2]])if(k)s+=STORY_PT[k]!=null?STORY_PT[k]:rkPtOfOld(k,x);return s+(d.res2||d.sp2?RK_TWO_TAX:0)};
  for(const[id,c0]of Object.entries(STORY_CARDS)){
    const{art,lean,bonus,...c}=c0;let d;
    if(c.type==='t'){
      if(c.tk){const T=RK_TK[c.tk],lv=T.lv.find(([n])=>n===c.tn);d=Object.assign({sn:c.name,cost:lv[1],t:T.t,x:T.x(c.tn)},c)}
      else d=Object.assign({sn:c.name},c);
    }else{
      const B=Math.max(2,Math.ceil(DRAW_STAT[c.cost]-pt(c)+(bonus||0)-.5));   // .5 は下げる
      const atk=rkClamp(Math.round(B*(lean||.5)),1,B-1);
      d=Object.assign({type:'m',atk,hp:B-atk},c);
      if(!bonus)cost1Fix(d);   // コスト1は ATK1・HP1（切り札はべつ）
      if(d.sp&&SPX[d.sp]&&d.spg==null)d.spg=SPX[d.sp].g(d.spx);
      d.rs=resShort(d);
    }
    d.id=id;d.story=1;
    Object.defineProperty(CARDS,id,{value:d,enumerable:false,configurable:true});
    RK_BASIC_ART[id]=art;
  }
})();
// 話す人：カードの id（顔の絵）と名前。me＝あなた（顔なし）
const STORY_WHO={me:{n:'あなた'},pyonta:{id:'pyonta',n:'ピョンタ'},kon:{id:'kon',n:'コン'},karako:{id:'karako',n:'カラコ'},gard:{id:'gard',n:'ガルド隊長'},
  miruru:{id:'miruru',n:'ミルル'},donta:{id:'donta',n:'ドンタ'},jumoku:{id:'jumoku',n:'ジュモク'},raika:{id:'raika',n:'ライカ'},nebari:{id:'nebari',n:'ネバリ'},
  ikazuchi:{id:'ikazuchi',n:'イカヅチ'},horos:{id:'horos',n:'ホロス博士'},twinhorn:{id:'twinhorn',n:'ツインホーン'},horobi:{id:'horobi',n:'ホロビ'}};
const STORY_PRO=[
  ['pyonta','たいへん、たいへん！ スケッチランドの色が、どんどん「まっしろ」になってるんだ！'],
  ['pyonta','あれ？ きみ、えんぴつを持ってるね。かいた絵をカードにできる「お絵かき使い」でしょ？'],
  ['me','えっ、そうなの……？'],
  ['pyonta','おねがい！ まっしろの正体をつきとめて、みんなの色をとりもどして！ ぼく、ピョンタもついていくよ！']];
// deck：{カード:枚数}（モンスター21・タクティクス9）か、おすすめデッキの番号。lv：CPU の強さ
const STORY=[
 {id:'c1',name:'第1章　はじまりの方眼村',place:'方眼村',boss:'gard',stages:[
  {id:'1-1',who:'kon',dname:'コンのほのおデッキ',lv:'normal',smart:.15,deck:{kon:3,pikke:3,koteki:3,hinoko:3,garu:3,pirika:3,tobi:3,fireball:3,rally:3,potion:3},
   pre:[['kon','よそ者だな！ この村に入りたいなら、ぼくとカードで勝負だ！'],['pyonta','コンは村いちばんのいたずらっ子。まずは肩ならしだよ。となりのモンスターと印をそろえると「共鳴」して強くなるんだ！']],
   win:[['kon','つ、つよい……。そういえば、村のはずれから まっしろが広がってるんだ。気をつけて！']]},
  {id:'1-2',who:'karako',dname:'カラコのしずくデッキ',lv:'normal',smart:.4,deck:{karako:3,puchiru:3,awari:3,izumin:3,marin:3,donta:3,orca:3,potion:3,spring:3,idea:3},
   pre:[['karako','のんびり……しょうぶ……する……？'],['pyonta','カラコは守りがかたいよ。必殺技やタクティクスも使ってみよう！']],
   win:[['karako','……ありがと……ね。森の木が……白く……なってた……よ。']]},
  {id:'1-3',who:'gard',dname:'方眼村の守備隊',lv:'normal',smart:.12,deck:{masume:3,penpei:3,jougi:3,konpa:3,kakubou:3,sashigoro:3,kadomon:2,garudgiga:1,masumetate:3,muraonigiri:3,ganbarappa:3},
   pre:[['gard','村を守るのが わしの仕事。あやしいやつは通さん！ 方眼村の守備隊、かまえ！'],['me','まっしろを止めに行きたいんです！'],['gard','ならば、その力 見せてみろ！ わしの切り札「ガルド・ギガ」の守り、やぶれるかな？']],
   win:[['gard','見事だ。色あせの森へ行くといい。森の番人ジュモクなら、何か知っているはずだ。'],['pyonta','やったね！ 次は森だよ！']]}]},
 {id:'c2',name:'第2章　色あせの森',place:'色あせの森',boss:'jumoku',stages:[
  // 2-1 と 2-2 は測った強さの順に（ドンタのほうがやさしい）
  {id:'2-1',who:'donta',dname:'ドンタのこうらデッキ',lv:'normal',smart:.45,deck:{donta:3,marin:3,ganion:3,orca:3,mossun:3,kinobou:3,jumoku:3,potion:3,spring:3,shieldf:3},
   pre:[['donta','森の入り口へようこそ。この先は、まっしろが強い。かくごはあるか。'],['pyonta','ドンタの守りは森いちばん！ あせらず、しんぼう強くいこう。']],
   win:[['donta','……行け。森のおくの番人ジュモクを、たのむ。']]},
  {id:'2-2',who:'miruru',dname:'よやみの猫一座',lv:'normal',smart:.12,deck:{yorunya:3,kagebo:3,kamenya:3,tsukiba:3,itomaru:3,fuwakuro:3,nyaza:3,kuroribon:3,shiitto:3,nekodamashi:3},
   pre:[['miruru','にゃふふ、ここから先は通さないにゃ。カード勝負にゃ！'],['pyonta','ミルルは じゃまの名人。印の封印や、効果けしに気をつけて！']],
   win:[['miruru','にゃー、負けたにゃ。森のおくのジュモクさん、ようすが変なのにゃ……。']]},
  {id:'2-3',who:'jumoku',dname:'白い森の軍団',lv:'normal',smart:.25,deck:{tsurun:3,boyake:3,shiroha:3,mokoke:3,kotsuko:3,irokeshi:3,shirakaba:1,jumokushiro:2,shiroikiri:3,morinomegumi:3,nekkowana:3},
   pre:[['jumoku','シロク……ナレ……。スベテ……ケシテ……。'],['pyonta','ジュモクさん！ まっしろに のみこまれてる……！ 見たことのない白いモンスターばかりだ……。'],['pyonta','気をつけて、切り札の「白き大樹」が出たら、こっちの力をうばわれるよ！']],
   win:[['jumoku','……はっ。わしは何を……。すまなかった。'],['jumoku','まっしろは、いかずちの山の向こう……白い城から来ておる。']]}]},
 {id:'c3',name:'第3章　いかずちの山',place:'いかずちの山',boss:'ikazuchi',stages:[
  {id:'3-1',who:'raika',dname:'ライカのいなずまデッキ',lv:'normal',smart:.2,deck:{pirika:3,pachi:3,tobi:3,raika:3,jin:3,raiga:3,kiraba:3,thunder:3,freeze:3,braveflag:3},
   pre:[['raika','いかずちの山へようこそ。でも、通りたいならスピード勝負よ！'],['pyonta','ライカたちは速攻がとくい。守りもわすれずに！']],
   win:[['raika','やるじゃない。山のてっぺんのイカヅチさまが、白い城をにらんでいるわ。']]},
  {id:'3-2',who:'nebari',dname:'焔の剣士団',lv:'normal',smart:.25,deck:{hibachi:3,kogata:3,enbu:3,takemaru:3,hinokage:3,kajidon:3,homuragi:3,yakiire:3,honoogiri:3,hachimaki:3},
   pre:[['nebari','拙者の村は、まっしろに消された。……おぬしの力、ためさせてもらう！'],['nebari','焔の剣士団、ぬけ！']],
   win:[['nebari','その筆、本物だ。拙者の思いもたくそう。どうか色をとりもどしてくれ。']]},
  {id:'3-3',who:'ikazuchi',dname:'雷鳴の眷属',lv:'normal',smart:.35,deck:{pirine:3,tsubarai:3,unrou:3,biriuna:3,inataka:3,dondoko:3,mikorai:1,tenraiou:2,raigeki:3,houden:3,inazumashibari:3},
   pre:[['ikazuchi','人の子よ。白い城の主は、もとは だれよりも黒く強い竜だった。'],['ikazuchi','会いに行くなら、わたしと 雷鳴の眷属をこえてゆけ！'],['ikazuchi','そして見よ、わが真の姿「天雷王」の いかずちを！'],['pyonta','イカヅチさまの切り札は、場ぜんぶに いかずちを落とすよ……！']],
   win:[['ikazuchi','よかろう。城の扉は ひらかれた。……気をつけよ、そこは色のない世界だ。']]}]},
 {id:'c4',name:'第4章　まっしろの城',place:'まっしろの城',boss:'horobi',stages:[
  {id:'4-1',who:'horos',dname:'星読みの塔',lv:'normal',smart:.15,deck:{kirarin:3,tenbi:3,seiza:3,yomi:3,nagare:3,tenmon:3,subarun:3,hoshinoshizuku:3,yochimu:3,ryuuseigun:3},   // 「つよい」だとプレイヤー側15%で強すぎた
   pre:[['horos','星はつげていた。きみが来ることを。だが、運命は自分の手でつかむものだ。'],['pyonta','ホロス博士！ どうしてここに？'],['horos','まっしろの正体を調べていたのさ。答えは……勝ったら教えよう。']],
   win:[['horos','まっしろは、ホロビの「さびしさ」から生まれた。'],['horos','だれにも かいてもらえなくなった絵が、まわりの色まで消してしまうのだ。']]},
  {id:'4-2',who:'twinhorn',dname:'双角の親衛隊',lv:'strong',life:18,deck:{tsunopo:3,ibamo:3,kabutoban:3,gabura:3,hornga:3,yorosai:3,kakudou:3,tokinokoe:3,jihibiki:3,totsugeki:3},
   pre:[['twinhorn','この先へは行かせん！ ホロビさまの眠りを じゃまするな！ 親衛隊、前へ！'],['pyonta','ここからは相手も本気だよ……！']],
   win:[['twinhorn','……ホロビさまを、たのむ。あのかたを、ひとりにしないでくれ。']]},
  {id:'4-3',who:'horobi',dname:'まっしろ軍団',lv:'strong',deck:{shirokage:3,keshigomun:3,masshiron:3,nurikeshi:3,hakushi:2,karappo:2,shiromon:3,horobizero:2,keshisari:1,shiroikiri:1,shiroiiki:3,st_world:1,karappotakara:3},   // ふつうだと47%でやさしすぎ、つよい＋元の並びだと18%
   pre:[['horobi','……なぜ来た。どうせ、だれも わたしを かかない。'],['horobi','ならば、すべて まっしろに……。わが「ホロビ・ゼロ」と「まっしろのせかい」で。'],['me','わたしが かく！ だから、もう消さないで！'],['pyonta','いくよ！ さいごの勝負だ！']],
   win:[['horobi','……あたたかい線だ。わたしを、かいてくれるのか……。'],['pyonta','見て！ 色が、もどっていく……！'],['horobi','ありがとう、お絵かき使い。これからは、みんなの絵を守る竜になろう。'],
     ['pyonta','やったね！ スケッチランドに色がもどったよ。……また、いっしょに絵をかこうね！']]}]}
];
const STORY_LOSE=[['pyonta','うう、くやしい……。デッキを見なおして、もう一度いどもう！']];
const storyStages=()=>STORY.flatMap(c=>c.stages.map(s=>Object.assign({ch:c},s)));
let STV=null;
function storyLoad(){if(STV)return STV;try{const o=JSON.parse(localStorage.getItem(STORY_KEY)||'null');STV=o&&Array.isArray(o.done)?o:{done:[],pro:false,deck:''}}catch(e){STV={done:[],pro:false,deck:''}}return STV}
function storySave(){try{localStorage.setItem(STORY_KEY,JSON.stringify(STV))}catch(e){}}
const storyDone=id=>storyLoad().done.includes(id);
// 前のステージをクリアしていれば遊べる
function storyOpen(id){const L=storyStages(),k=L.findIndex(s=>s.id===id);return k===0||(k>0&&storyDone(L[k-1].id))}
const storyNext=()=>storyStages().find(s=>!storyDone(s.id));

/* ---- 画面 ---- */
function storyHTML(){
  const nx=storyNext(),all=storyStages().length,dn=storyLoad().done.length;
  return`<div class="deckscr storyscr">
    <h2>ストーリー</h2>
    <p class="sub">まっしろに のみこまれた スケッチランドに、色をとりもどそう。　<b>${dn}/${all}</b> クリア</p>
    ${STORY.map(c=>{const cl=c.stages.every(s=>storyDone(s.id)),op=storyOpen(c.stages[0].id);   // まだの章はボスの顔を出さない
      return`<div class="stch ${cl?'clear':''}"><div class="sthd"><span class="stpic ${op?'a-'+c.boss:''}"></span><div><b>${c.name}</b><small>${cl?'クリア！　ごほうびのスリーブをもらった':'クリアすると、ボスの絵のスリーブがもらえる'}</small></div></div>
        <div class="stsg">${c.stages.map(s=>{const op=storyOpen(s.id),d=storyDone(s.id),w=STORY_WHO[s.who];
          return`<button class="stst ${d?'done':''} ${nx&&nx.id===s.id?'next':''}" data-act="storyst" data-id="${s.id}" ${op?'':'disabled'}>
            <span class="stpic ${op?'a-'+w.id:''}"></span><span class="stn">${s.id}</span><b>${op?esc(w.n):'？？？'}</b><small>${d?'クリア':op?storyLvName(s):'まだ'}</small></button>`}).join('')}</div></div>`}).join('')}
    ${!nx?'<p class="stend">ぜんぶクリア！ スケッチランドに色がもどった。おつかれさま！</p>':''}
    <div class="go"><button class="btn ghost" data-act="back">もどる</button>${nx?`<button class="btn pri" data-act="storyst" data-id="${nx.id}">${dn?'つづきから':'はじめる'}（${nx.id}）</button>`:'<button class="btn" data-act="storypro">はじめの話をもう一度</button>'}</div>
  </div>`;
}
// 会話を1行ずつ（顔・名前・文）。とばすと、その場面の残りをとばす
async function storyTalk(lines){
  for(const[who,t]of lines){
    const w=STORY_WHO[who]||{n:who};
    const pic=w.id?`<span class="stpic big a-${w.id}"></span>`:`<span class="stpic big me">${typeof RK_TICON!=='undefined'?RK_TICON.pen:''}</span>`;
    const v=await modal(`<div class="stline ${who==='me'?'me':''}">${pic}<div class="stbody"><b class="stname">${esc(w.n)}</b><p>${esc(t)}</p></div></div>`,[['つぎへ','n','pri'],['とばす','s']],'stmodal');
    if(v==='s')break;
  }
}
// 自分のデッキをえらぶ（前にえらんだものが先頭）
async function storyPickDeck(st){
  const L=DECKS.map((d,i)=>({d,i})).filter(x=>!x.d.story);
  const last=L.find(x=>x.d.name===storyLoad().deck);if(last){L.splice(L.indexOf(last),1);L.unshift(last)}
  const w=STORY_WHO[st.who];
  const v=await modal(`<h3>${esc(st.id)}　${esc(w.n)}と対戦</h3><p class="sub">あいて：${esc(st.dname)}（CPU ${storyLvName(st)}${st.life?'・ライフ'+st.life:''}）<br>あなたのデッキをえらんでください。</p>`,
    [...L.map(x=>[esc(x.d.name),'d'+x.i,x===L[0]?'pri':'']),['やめる','x','ghost']],'stdeck');
  return v&&v[0]==='d'?+v.slice(1):null;
}
async function storyPlay(id){
  const st=storyStages().find(s=>s.id===id);if(!st||!storyOpen(id))return;
  const sv=storyLoad();
  if(!sv.pro){await storyTalk(STORY_PRO);sv.pro=true;storySave()}
  await storyTalk(st.pre);
  const di=await storyPickDeck(st);if(di==null){render();return}
  sv.deck=DECKS[di].name;storySave();
  storyBattle(st,di);
}
// 相手のデッキは対戦のあいだだけ DECKS に足す（makeState が番号で読むため）。はじまりの画面を出したらはずす
// CPU の強さの名前（smart：先読みで打つターンの割合）
const storyLvName=st=>st.lv==='strong'?'つよい':st.smart>=.5?'かなりつよい':st.smart>0?'すこしつよい':'ふつう';
function storyBattle(st,di){
  const list=typeof st.deck==='number'?Object.assign({},DECKS[st.deck].list):st.deck;
  DECKS.push({name:st.dname,els:[],desc:'',list,story:1});const oi=DECKS.length-1;
  UI.mode='cpu';UI.story={id:st.id,di};
  S=makeState([di,oi],['あなた',STORY_WHO[st.who].n],[false,true]);
  if(st.lv==='strong')S.pl[1].lv='strong';else if(st.smart)S.pl[1].smart=st.smart;
  if(st.life)S.pl[1].life=S.pl[1].lmax=st.life;   // ストーリーの敵は、はじめのライフが多い（回復もここまで）
  slSetPlayers(slMine(),null);
  UI.resultShown=false;UI.sheet=null;UI.tgt=null;UI.busy=true;
  beginGame();
  DECKS.splice(oi,1);
}
// 対戦が終わったとき（flow.js の showResult から）。lose：負けた。返り値 true ならこちらで画面を決めた
async function storyAfter(lose){
  const sto=UI.story;if(!sto)return false;
  const st=storyStages().find(s=>s.id===sto.id);
  if(lose){
    await storyTalk(STORY_LOSE);
    const v=await modal('<h3>もう一度いどむ？</h3>',[['もう一度','again','pri'],['ストーリーへ','story']]);
    if(v==='again'){storyBattle(st,sto.di);return true}
  }else{
    await storyTalk(st.win);
    const sv=storyLoad(),first=!sv.done.includes(st.id);if(first){sv.done.push(st.id);storySave()}
    const ch=st.ch;
    if(first&&ch.stages.every(s=>storyDone(s.id)))await storyReward(ch);
    if(!storyNext()&&first)await modal('<div class="stfin"><h3>ストーリークリア！</h3><p>スケッチランドに色がもどった。<br>あそんでくれて、ありがとう！</p></div>',[['OK','x','pri']]);
  }
  S=null;UI.story=null;UI.screen='story';render();return true;
}
// 章のごほうび：ボスの絵のスリーブ（色の地に、ななめのしま・ボスの絵・ふち）
async function storyReward(ch){
  const img=await storySleeveImg(ch);
  if(img&&typeof SLV!=='undefined'){
    const id='st'+ch.id;if(!SLV.list.some(s=>s.id===id)){SLV.list.push({id,img});slSave();slCssSync()}
  }
  await modal(`<div class="slask"><h3>${esc(ch.name.replace(/^第\d章　/,''))} クリア！</h3><div class="slbig cback sl-st${ch.id}"></div><p class="sub">ごほうびのスリーブをもらった！ アトリエ（お絵かきカード）の「スリーブ」でつかえます。</p></div>`,[['やったね','x','pri']]);
}
function storySleeveImg(ch){
  return new Promise(res=>{
    const W=144,H=200,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),d=CARDS[ch.boss],col=EL[d.el].c;
    const gr=g.createLinearGradient(0,0,W,H);gr.addColorStop(0,col);gr.addColorStop(1,'#1b1815');g.fillStyle=gr;g.fillRect(0,0,W,H);
    g.strokeStyle='rgba(255,255,255,.12)';g.lineWidth=6;for(let x=-H;x<W;x+=18){g.beginPath();g.moveTo(x,0);g.lineTo(x+H,H);g.stroke()}
    g.fillStyle='rgba(255,253,247,.92)';g.beginPath();g.arc(W/2,H/2,52,0,Math.PI*2);g.fill();
    g.strokeStyle='#f0b53f';g.lineWidth=4;g.strokeRect(6,6,W-12,H-12);
    const im=new Image();im.onload=()=>{const s=Math.min(84/im.width,84/im.height);g.drawImage(im,W/2-im.width*s/2,H/2-im.height*s/2,im.width*s,im.height*s);res(c.toDataURL('image/png'))};
    im.onerror=()=>res(c.toDataURL('image/png'));im.src=rkArt[ch.boss]||'';
    if(!rkArt[ch.boss])res(c.toDataURL('image/png'));
  });
}
Object.assign(ACT,{
  story(){UI.screen='story';UI.story=null;snd('tap');render()},
  storyst(t){snd('tap');storyPlay(t.dataset.id)},
  storypro(){snd('tap');storyTalk(STORY_PRO)}
});
