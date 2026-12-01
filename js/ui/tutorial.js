'use strict';
/* ---- あそびかた体験（チュートリアル）（2026-12-01 ユーザー「遊びながら覚える最初の案内」）----
   1) 絵を1まいかく → 2) できたカードの見かた → 3) そのカードが入った「お絵かきデッキ」で CPU と1戦（あなたが先攻・CPU はライフ TUT_CPULIFE・手札 TUT_CPUHAND 枚少なく・ゲージ0）
   対戦中は、はじめて使える場面で 短い説明を1回ずつ出し、押す所を光らせる（body の tut-〜 クラス。19_tutorial.css）。
   ふつうの ヒント（render.js の midHTML）も そのまま出る。
   保存：localStorage tr_tut＝''（まだ）／'draw'（絵をかくところ）／'battle:<カードid>'（対戦）／'done'（おわった）／'skip'（しない）
   タイトルの上に「はじめての人へ」（done・skip でなければ）。ルールの画面からもう一度できる */
const TUT_KEY='tr_tut',TUT_CPULIFE=5,TUT_CPUHAND=2;   // CPU のライフと、へらす手札。お絵かきデッキ（1まい）対 潮森の城塞 を CPU どうしで測ると 先攻の勝ち 31%（ふつう）→ 82%（この設定）、平均15.4ターン
const TUT={on:false,step:'',card:null,seen:{},glow:''};
function tutGet(){try{return localStorage.getItem(TUT_KEY)||''}catch(e){return''}}
function tutSet(v){try{localStorage.setItem(TUT_KEY,v)}catch(e){}}
function tutPending(){const v=tutGet();return v!=='done'&&v!=='skip'}
// タイトルの上の「はじめての人へ」
function tutBannerHTML(){
  if(!tutPending())return'';
  const cont=tutGet().startsWith('battle:')||tutGet()==='draw';
  // 2026-12-01 ユーザー「下のほうに目立たない感じで」：ルールなどの下に 小さな文字で
  return`<div class="tutban"><button class="tutgo" data-act="tutstart">はじめての人へ：${cont?'あそびかた体験の つづきから':'あそびかたを体験する'}</button><button class="tutx" data-act="tutskip" aria-label="体験しない">×</button></div>`;
}
function tutStart(){
  const v=tutGet();
  TUT.on=true;TUT.seen={};
  if(v.startsWith('battle:')&&CARDS[v.slice(7)]){tutBattle(v.slice(7));return}
  TUT.step='draw';tutSet('draw');
  rk.kind='m';UI.screen='draw';render();
  tutSay('draw',`<h3>あそびかた体験 1/3</h3><p class="tutp">まずは <b>好きな物を1つ</b>、大きくかいてみよう。<br>ねこ・さかな・くるま・りんご……なんでもいいよ。色をぬってもOK。</p>
    <p class="tutp">かけたら、下の <b>「鑑定する」</b> をおしてね。絵が何かを読みとって、名前と能力のついたカードになるよ。</p>`,'judge');
}
async function tutSkip(){
  const v=await modal('<h3>あそびかた体験をしない</h3><p class="sub">あとでも、タイトルの「ルール」から体験できます。</p>',[['しない','y'],['やっぱり体験する','n','pri']]);
  if(v==='y'){tutSet('skip');TUT.on=false;render()}else if(v==='n')tutStart();
}
// 説明を出す（同じ物は1回だけ）。glow：光らせる所
async function tutSay(key,html,glow){
  if(TUT.seen[key])return;TUT.seen[key]=1;
  tutGlow('');
  await modal(`<div class="tutbox">${html}</div>`,[['OK','ok','pri']]);
  tutGlow(glow||'');
}
function tutGlow(g){
  if(g!==TUT.glow)TUT.glowTurn=S?S.turnNo:-1;   // 光らせるのは そのターンのあいだだけ
  TUT.glow=g;for(const c of[...document.body.classList])if(c.startsWith('tut-'))document.body.classList.remove(c);
  if(g&&TUT.on)document.body.classList.add('tut-'+g);
}
// 2) カードができたら（screens.js の rkJudge から。X に投稿するか の代わり）
async function tutAfterCard(d){
  TUT.card=d.id;tutGlow('');
  const m=d.type==='m';
  await modal(`<div class="tutbox"><h3>あそびかた体験 2/3　カードができた！</h3><div class="dbig">${cardHTML(d.id,{cls:'big'})}</div>
    <ul class="tutlist"><li><b>左上の数字（${d.cost}）</b>＝コスト。出すのに使う エナジー。エナジーは ターンごとに 1つずつ ふえる</li>
    ${m?`<li><b>ATK ${d.atk}</b>＝アタックで与えるダメージ　<b>HP ${d.hp}</b>＝0になると たおされる</li>
    <li><b>左右のまるい印</b>＝となりのモンスターと 同じ印が くっつくと <b>「共鳴」</b>して、共鳴効果が働く</li>
    <li><b>必殺技</b>（あれば）＝たたかうと たまる「ソウルゲージ」を使って出す 大わざ</li>`:'<li>これは <b>タクティクス</b>（使いきりのカード）。エナジーを使って、すぐに効果が出る</li>'}</ul></div>`,[['このカードで たたかってみる','ok','pri']]);
  tutBattle(d.id);
}
// 3) 対戦：自分は お絵かきデッキ（なければ1つめ）で先攻、CPU はライフ少なめ。最初の手札に 作ったカードと コスト1のモンスター
function tutBattle(cardId){
  TUT.on=true;TUT.step='battle';TUT.card=cardId;TUT.seen={};tutSet('battle:'+cardId);
  if(typeof rkSyncDeck==='function')rkSyncDeck();
  let d1=DECKS.findIndex(d=>d.my&&d.list[cardId]);if(d1<0)d1=DECKS.findIndex(d=>d.my);if(d1<0)d1=0;
  // CPU は攻めるデッキ「紅雷の牙」（守りの「潮森の城塞」だと とまりやすい）。CPU どうしで 先攻の勝ち 87%・平均11ターン（城塞 83%・15ターン）
  const d2=d1===0?1:0;
  UI.story=null;UI.mode='cpu';
  const pl=[newPlayer('あなた',false,d1,buildDeck(DECKS[d1].list)),newPlayer('CPU',true,d2,buildDeck(DECKS[d2].list))];
  // CPU：ライフ TUT_CPULIFE（lmax＝回復してもここまで）・ゲージ0・手札を TUT_CPUHAND 枚 山札へ
  S=newState(pl,0);S.pl[1].life=S.pl[1].lmax=TUT_CPULIFE;S.pl[1].gauge=0;
  for(let k=0;k<TUT_CPUHAND;k++)S.pl[1].deck.push(S.pl[1].hand.pop());
  S.tut=true;
  const me=S.pl[0],put=pred=>{if(me.hand.some(c=>pred(CARDS[c.id])))return;const k=me.deck.findIndex(c=>pred(CARDS[c.id]));if(k<0)return;
    const j=me.hand.findIndex(c=>c.id!==cardId);const x=me.deck[k];me.deck[k]=me.hand[j];me.hand[j]=x};
  put(c=>c===CARDS[cardId]);put(c=>c.type==='m'&&c.cost===1);
  slSetPlayers(slMine(),null);
  UI.resultShown=false;UI.sheet=null;UI.tgt=null;UI.busy=true;UI.screen='game';UI.view=null;render();
  (async()=>{
    await modal(`<div class="tutbox"><h3>あそびかた体験 3/3　CPU とたたかう</h3>
      <p class="tutp">いま作ったカードが入った <b>「お絵かきデッキ」</b>で たたかうよ。<br>相手の <b>ライフを0</b> にしたら勝ち。体験なので、CPU は ライフ <b>${TUT_CPULIFE}</b>（ふつうは${LIFE0}）で、手札も少なめ。</p>
      <p class="tutp">あなたが先攻。先攻の最初のターンは、カードを引かず、アタックもできないよ。</p></div>`,[['はじめる','ok','pri']]);
    mulligan(S,0,[]);aiMulligan(S,1);
    UI.busy=false;startTurn(S);await afterTurnStart();
  })();
}
// 対戦中：はじめて使える場面で説明
function tutTick(){
  if(!TUT.on||TUT.step!=='battle'||!S||!S.tut||UI.screen!=='game'||S.winner!=null)return;
  const me=S.pl[0],mons=occ(me).length,ok=c=>CARDS[c.id]&&CARDS[c.id].cost<=me.energy;
  // 光らせるのをやめる：ターンがかわった・召喚した（手札を光らせていたとき）
  if(TUT.glow&&(S.turnNo!==TUT.glowTurn||(TUT.glow==='hand'&&TUT.seen.summon&&!TUT.seen.tactic&&mons>=1)))tutGlow('');
  if($('#modal').classList.contains('show')||UI.busy||UI.tgt||S.cur!==0)return;
  if(S.phase==='main'&&mons===0&&me.hand.some(c=>CARDS[c.id].type==='m'&&ok(c)))
    return tutSay('summon',`<h3>召喚しよう</h3><p class="tutp">手札の <b>光っているカード</b>を、下の <b>自分の場</b>へ ドラッグして はなすと召喚。<br>（タップして、出す場所をえらんでもOK）</p>
      <p class="tutp">カードのコストぶん <b>エナジー</b>を使うよ。いまのエナジーは <b>${me.energy}</b>。</p>`,'hand');
  if(mons>=1&&!TUT.seen.reso)
    return tutSay('reso',`<h3>共鳴と ターン終了</h3><p class="tutp">となりあう 2体の、<b>くっついている側の印</b>が同じだと <b>共鳴</b>。共鳴しているあいだ、カードの「共鳴効果」が働くよ。</p>
      <p class="tutp">出せるカードを出したら、右下の <b>「ターン終了」</b>。次は相手の番だよ。</p>`,'end');
  if(canBattle(S)&&anyReady(S,0))
    return tutSay('attack',`<h3>アタックしよう</h3><p class="tutp">場の <b>自分のモンスター</b>を、<b>光った相手</b>まで ドラッグして はなすとアタック。</p>
      <p class="tutp">向かいに相手のモンスターがいれば たたかい（相手も ATK ぶん 反撃する）、<b>いなければ 相手のライフ</b>に ダメージ！<br>出したばかりのモンスターは、次のターンから アタックできるよ。</p>`,'mine');
  if(me.gauge>=1&&occ(me).some(i=>D(me.lane[i]).sp))
    return tutSay('sp',`<h3>ソウルゲージと 必殺技</h3><p class="tutp">モンスターが たおされたり、たおしたりすると <b>ソウルゲージ</b>がたまる（いま ${me.gauge}）。</p>
      <p class="tutp">場のモンスターを <b>タップ</b>すると、ゲージを使う <b>「必殺技」</b>が見られるよ。ゲージが足りれば 使える。</p>`,'mine');
  if(me.hand.some(c=>CARDS[c.id].type==='t'&&ok(c)))
    return tutSay('tactic',`<h3>タクティクス</h3><p class="tutp">手札の <b>タクティクス</b>は 使いきりのカード。タップして「使う」で、エナジーを使って すぐに効果が出るよ。</p>`,'hand');
}
setInterval(tutTick,400);
// 対戦がおわったら：体験おわり
async function tutFinish(){
  const win=S.winner===0;
  TUT.on=false;TUT.step='';tutGlow('');tutSet('done');
  await modal(`<div class="tutbox"><h3>${win?'勝った！':'おしかった！'}　あそびかた体験 おわり</h3>
    <p class="tutp">これで 基本は おしまい。くわしい決まりは タイトルの <b>「ルール」</b>にあるよ。</p>
    <ul class="tutlist"><li><b>カードをつくる</b>：かいたカードは「お絵かきデッキ」に入って どんどん強くなる</li>
    <li><b>デッキ編成</b>：好きなカードで 自分だけのデッキ</li><li><b>ストーリー</b>：ボスと たたかう ぼうけん</li><li><b>オンライン</b>：友だちや だれかと たいせん</li></ul></div>`,[['タイトルへ','ok','pri']]);
  S=null;UI.screen='title';render();
}
if(typeof showResult==='function'){const tutRes0=showResult;showResult=async function(){
  if(S&&S.tut&&TUT.on){if(UI.resultShown)return;UI.resultShown=true;UI.busy=false;UI.sheet=null;UI.tgt=null;render();await sleep(800);snd(S.winner===0?'win':'lose');await tutFinish();return}
  return tutRes0.apply(this,arguments)}}
// 対戦や絵をかく画面からはなれたら、光らせるのをやめる（体験は「つづきから」できる）
if(typeof render==='function'){const tutRender0=render;render=function(){tutRender0.apply(this,arguments);
  if(TUT.on&&((TUT.step==='battle'&&UI.screen!=='game')||(TUT.step==='draw'&&UI.screen!=='draw'&&UI.screen!=='atelier')))TUT.on=false;
  tutGlow(TUT.on?TUT.glow:'')}}
Object.assign(ACT,{tutstart(){snd('tap');tutStart()},tutskip(){tutSkip()}});
