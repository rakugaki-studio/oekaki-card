'use strict';
/* ---- 画面 ---- */
function atelierHTML(){
  const cards=MY.slice().reverse(),od=DECKS.find(d=>d.my),inD=id=>!!(od&&od.list[id]);
  return`<div class="deckscr">
    <h2>お絵かきカード</h2>
    <p class="sub" style="font-size:13px;line-height:1.7">絵をかくと、モンスターカードやタクティクス（使い切りのカード）になります。作ったカードは、デッキ選びの「お絵かきデッキ」で対戦に使えます。</p>
    <button class="btn ccimp" data-act="ccimport">コードで読みこむ<small>友だちのカードのコードを入れて、そのカードをもらう</small></button>
    <h3>作ったカード　${cards.length}枚${cards.some(d=>!inD(d.id))?'（お絵かきデッキに入るのは新しいモンスター10種類・タクティクス4種類）':''}</h3>
    ${cards.length?`<div class="mygrid">${cards.map(d=>`<div class="myc" data-act="mycard" data-id="${d.id}">${cardHTML(d.id,{cls:'mini'})}${inD(d.id)?'':'<span class="off">デッキ外</span>'}</div>`).join('')}</div>`
      :'<p class="sub">まだありません。「新しくかく」から作れます。</p>'}
    ${slAtelierHTML()}
    <div class="go"><button class="btn ghost" data-act="back">もどる</button><button class="btn pri" data-act="newdraw">新しくかく</button></div>
  </div>`;
}
// 図形ボタンの小さな絵（えんぴつ線）
const RK_ICON=(()=>{const s=d=>`<svg class="ic2" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return{circle:s('M8 2a6 6 0 1 0 .01 0Z'),rect:s('M2.5 3.5h11v9h-11Z'),tri:s('M8 2.5 14 13.5H2Z'),star:s('M8 1.8l1.8 4 4.3.4-3.3 2.8 1 4.2L8 11l-3.8 2.2 1-4.2L1.9 6.2l4.3-.4Z'),
    heart:s('M8 13.5S2 9.6 2 5.8C2 3.8 3.5 2.5 5.1 2.5c1.3 0 2.3.8 2.9 1.8.6-1 1.6-1.8 2.9-1.8 1.6 0 3.1 1.3 3.1 3.3 0 3.8-6 7.7-6 7.7Z'),line:s('M2.5 13.5 13.5 2.5')}})();
// 道具のボタンの絵（2026-11-24 ボタンの整理。えんぴつ線の簡単な絵。絵文字はつかわない）
const RK_TICON=(()=>{const s=(d,x='')=>`<svg class="ti" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" ${x}/></svg>`;
  return{pen:s('M3 13l1-3 7-7 2 2-7 7-3 1Z M9.5 4.5l2 2'),fill:s('M2.5 8.5l5-5 5 5-5 5Z M2.5 8.5h10 M13.5 10.5c0 1.2 1 2 1 2.8a1 1 0 0 1-2 0c0-.8 1-1.6 1-2.8'),
    erase:s('M6 13.5h7.5 M2.5 10l6.5-6.5 4 4L8.5 12H4.5Z M5.5 7l4 4'),shape:s('M6 2.5a3.5 3.5 0 1 0 .01 0Z M8.5 8.5h5v5h-5Z'),
    sel:s('M2.5 3.5h11v9h-11Z','stroke-dasharray="2.2 1.8"'),pick:s('M10.5 2.5l3 3-2 2-3-3Z M9.5 5.5l-6 6v2h2l6-6'),
    gear:s('M8 5.5a2.5 2.5 0 1 0 .01 0Z M8 1.5v2 M8 12.5v2 M1.5 8h2 M12.5 8h2 M3.4 3.4l1.4 1.4 M11.2 11.2l1.4 1.4 M3.4 12.6l1.4-1.4 M11.2 4.8l1.4-1.4'),
    undo:s('M5.5 3L2.5 6l3 3 M2.5 6h7a3.5 3.5 0 0 1 0 7h-3'),redo:s('M10.5 3l3 3-3 3 M13.5 6h-7a3.5 3.5 0 0 0 0 7h3'),
    wand:s('M2.5 13.5l8-8 M9 4l3 3 M12.5 1.5v2.5 M15 2.75h-2.5 M4.5 2v2 M5.5 3h-2 M13.5 9v2 M14.5 10h-2'),
    photo:s('M2 3.5h12v9H2Z M2 10.5l3.5-3.5 3 3 2-2 3.5 3.5 M10.5 5a1.1 1.1 0 1 0 .01 0Z'),
    hand:s('M5 9V4.5a1 1 0 0 1 2 0V8 M7 8V3.5a1 1 0 0 1 2 0V8 M9 8V4.5a1 1 0 0 1 2 0V9 M11 9V6.5a1 1 0 0 1 2 0V10c0 2.5-2 4-4.5 4S4 12.5 3 10.5L2 8.5a1 1 0 0 1 1.7-1L5 9')}})();
function drawHTML(){
  const tb=(act,k,ic,lab,extra='')=>`<button class="tb" data-act="${act}" ${act==='dtool'?`data-t="${k}"`:''} data-g="${k}" ${extra}>${RK_TICON[ic]}<span>${lab}</span></button>`;
  return`<div class="drawscr">
    <div class="dtop"><button class="btn ghost" data-act="atelier">もどる</button><b>絵をかく</b>
      <span class="dtopr"><button class="btn ghost ib" data-act="dundo" title="ひとつもどす" aria-label="ひとつもどす">${RK_TICON.undo}</button><button class="btn ghost ib" data-act="dredo" title="やりなおす" aria-label="やりなおす">${RK_TICON.redo}</button></span></div>
    <div class="kindsw" role="group" aria-label="つくるカード"><span>つくるカード</span><button class="btn" data-act="dkind" data-k="m">モンスター</button><button class="btn" data-act="dkind" data-k="t">タクティクス</button><button class="btn" data-act="dkind" data-k="s" title="カードの裏の絵。紙のまん中のカードの形の中をかく">スリーブ</button></div>
    <div class="dwork">
    <div class="dpadcol">
      <div class="padbox"><div class="padw" id="padw"><canvas id="pad" width="512" height="512"></canvas><div class="scan"></div>
        <div class="zctl"><span id="dzlv"></span><button class="btn" data-act="dtool" data-t="hand" title="大きくした紙をうごかす" aria-label="紙をうごかす">${RK_TICON.hand}</button><button class="btn" data-act="dzin" aria-label="大きくする">＋</button><button class="btn" data-act="dzout" aria-label="小さくする">－</button><button class="btn" data-act="dzreset" aria-label="もとの大きさ">もとに</button></div></div><i class="tape tl" aria-hidden="true"></i><i class="tape br" aria-hidden="true"></i></div>
      <p class="dhint" id="dhint"></p>
    </div>
    <div class="dtools">
      <!-- 2026-12-10 ユーザー「おまかせでかく・画像からかくを もっとわかりやすい場所に」→ せってい の中から、道具の上に出した -->
      <div class="dquick"><button class="btn" data-act="drandom" title="ランダムな絵をかく">${RK_TICON.wand}<span>おまかせでかく</span></button><button class="btn" data-act="dphoto" title="えらんだ画像を絵にしてかく（カードにできるのは1日${typeof RK_PH_MAX!=='undefined'?RK_PH_MAX:3}回まで。使い切ったあと、カードをXに投稿すると1日1回 +2回）">${RK_TICON.photo}<span>画像からかく</span><small></small></button></div>
      <div class="dbar" role="toolbar" aria-label="道具">
        <button class="tb curc" data-act="dpal" aria-label="いろをえらぶ"><i></i><span>いろ</span></button>
        ${tb('dtool','pen','pen','ペン')}${tb('dtool','fill','fill','ぬる','title="とじた形の中をタップしてぬる"')}${tb('dtgrp','erase','erase','けす')}${tb('dtgrp','shape','shape','図形')}
        ${tb('dtool','sel','sel','えらぶ','title="かこんで、動かす・大きさを変える・回す"')}${tb('dtool','pick','pick','スポイト','title="絵の中の色をタップして、その色をつかう"')}
        <button class="tb" data-act="dset" data-g="set" aria-label="せってい">${RK_TICON.gear}<span>せってい</span></button>
      </div>
      <div class="pal${rk.palOpen?' open':''}" id="pal">
        <div class="ptabs" role="tablist"><button class="btn" data-act="dptab" data-t="v">あざやか</button><button class="btn" data-act="dptab" data-t="r">しぜんな色</button><button class="btn" data-act="dptab" data-t="m">キラキラ</button></div>
        <div class="palg" data-tab="v">${RK_PAL.flat().map(c=>`<button class="sw" data-act="dcolor" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="palg real" data-tab="r" hidden>${RK_PAL_REAL.flat().map(c=>`<button class="sw" data-act="dcolor" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="palg mats" data-tab="m" hidden>${Object.entries(RK_MAT).map(([id,M])=>`<button class="mt" data-act="dmat" data-m="${id}" title="${M.f||M.n}"><i style="background-image:url(${rkMatTile(id).url})"></i><span>${M.n}</span></button>`).join('')}</div>
        <div class="palr" id="pshade"><span class="dlb">こさ</span><div class="palrc"></div></div>
        <div class="palr"><span class="dlb">さいきん</span><div id="precent" class="palrc"></div><label class="btn ghost palc">じぶんで<input type="color" id="dcustom" value="${rk.col}"></label></div>
      </div>
      <!-- いまの道具のオプション（data-for に書いた道具のときだけ出す。pad.js の rkToolsUI） -->
      <div class="dopt">
        <div class="drow2" data-for="erase"><button class="btn chip" data-act="dtool" data-t="eraser">けしゴム</button><button class="btn chip" data-act="dtool" data-t="cut" title="タップした線を1本まるごと消す">線を1本けす</button></div>
        <div class="drow2" data-for="shape">${[['circle','まる'],['rect','しかく'],['tri','さんかく'],['star','ほし'],['heart','ハート'],['line','まっすぐ']].map(([k,n])=>`<button class="btn chip shp" data-act="dtool" data-t="${k}" title="${n}" aria-label="${n}">${RK_ICON[k]}</button>`).join('')}</div>
        <div class="drow2 szrow" data-for="pen eraser shape"><span class="dlb">太さ</span>
          ${RK_SIZES.map((_,i)=>`<button class="btn" data-act="dsize" data-i="${i}" aria-label="${['ごく細い','細い','ふつう','太い','とても太い'][i]}"><span class="dt" style="width:${[3,6,9,13,18][i]}px;height:${[3,6,9,13,18][i]}px"></span></button>`).join('')}
          <input type="range" class="wsl" id="dwidth" min="1" max="60" step="1" value="${rk.w}" aria-label="太さを自由に"><span class="wval"><i id="dwdot"></i><b id="dwlab">${rk.w}</b></span>
        </div>
        <div class="drow2" data-for="pen"><button class="btn chip" data-act="dtaper" title="線のはしを細くして、筆でかいたような線にする（タッチペンは筆圧も）">入り抜き</button><button class="btn chip" data-act="dunder" title="もうかいた線や色の後ろにぬる（線画のあとに色をぬるときに）">線の下にぬる</button></div>
        <div class="drow2" data-for="fill"><button class="btn chip" data-act="dgap" title="線に小さなすき間があっても、ぬりつぶしが外にもれない">すき間をとじる</button></div>
        <div class="drow2 selrow" data-for="sel"><button class="btn chip" data-act="dselall" title="絵ぜんぶをえらぶ（まん中に動かす・大きさを変えるときに）">ぜんぶえらぶ</button><button class="btn chip" data-act="dselflip" data-sel>左右はんてん</button><button class="btn chip" data-act="dseldel" data-sel>えらんだものを消す</button></div>
      </div>
      <!-- せってい（ふだんはしまっておく） -->
      <div class="dset" id="dset" hidden>
        <div class="drow2"><button class="btn chip" data-act="dmirror" title="かいた線が左右にうつる">左右対称</button><button class="btn chip" data-act="dsmooth">手ぶれ補正 ふつう</button><button class="btn chip" data-act="dsnap" title="線のさいごで指を止めると、まる・まっすぐにととのえる">ととのえ</button></div>
        <div class="drow2"><button class="btn ghost" data-act="dtpl">おてほん</button><button class="btn ghost" data-act="dtploff" hidden>下絵を消す</button><button class="btn ghost" data-act="dclear">ぜんぶ消す</button></div>
      </div>
      <button class="btn pri judgeb" data-act="judge">鑑定する</button>
    </div>
    </div>
  </div>`;
}
async function rkJudge(){
  if(rk.busy)return;
  if(typeof rkPhBlock==='function'&&await rkPhBlock())return;   // 画像からかいた絵で、きょうの回数がもうない（photo.js）
  const f=rkAnalyze();
  if(!f){await modal('<h3>もう少しかいてね</h3><p class="sub">線がほとんどないので、鑑定できません。</p>',[['OK','x','pri']]);return}
  rk.busy=true;const jb=$('[data-act="judge"]');if(jb){jb.disabled=true;jb.textContent='鑑定中…'}
  const pw=$('#padw');if(pw)pw.classList.add('scanning');snd('scan');
  // とちゅうで何かおかしくなっても「鑑定中…」のまま止まらないように、ボタンと読みとりの線をもどして知らせる（2026-11-24）
  let d,wordHit=null,proto=null,taught=null,feat=null,rec0=null,cands=[],chosen=null,rule=null;
  try{
    // 2026-11-30：いくつかの物がかいてある絵は、部品に分けて主役を決める（recognize.js の rkRecognizeScene）。ほかの部品は f.extras でカードに少しまぜる
    let rec=typeof rkRecognizeScene==='function'?rkRecognizeScene():rkRecognize();rec0=rec;
    // 2026-12-11：画像からかいた絵は、線の読みとりではなく もとの画像を見た答え（photo.js rkPhClassify）を使う。お手本・おぼえた絵・ルールも使わない
    const phr=rk.kind==='m'&&rk.photo&&rk.phRec?await rk.phRec:null,ph=!!phr;
    if(ph){rec=phr;rec0=phr}
    if(rec&&rec.parts&&rec.parts.length&&rk.kind==='m')f.extras=rec.parts.slice(0,2).map(x=>RK_LABELS[x.i]);
    // 「なにをかいたの？」の入力らんは 2026-11-25 ユーザー指示でなくした
    feat=rk.lastFeat||null;
    // 前におぼえた絵（teach.js）→ お手本の絵（protos.js）。2026-11-25 ユーザー「鑑定の質が落ちた」：本物の絵800まいで、読みとりの正解を
    // うわがきしていた（馬→ユニコーン・犬→ユニコーン・花→ひまわり）ので、読みとりが何の絵か分からないとき（rec.known でない）だけ使う。
    // 分かる絵は前とまったく同じ鑑定になる
    if(rk.kind==='m'&&!ph&&(!rec||!rec.known)&&typeof rkTeachFind==='function'){const th=rkTeachFind(feat);if(th&&th.hit){taught=th;wordHit=th.hit}}
    if(!wordHit&&rk.kind==='m'&&!ph&&typeof rkProtoFind==='function'){const pr=rkProtoFind(feat);if(rkProtoWins(pr,rec)){proto=pr;wordHit=pr.hit}
      else if(typeof rkProtoHint==='function'){const ph=rkProtoHint(feat,f,rec);if(ph){proto=ph;wordHit=ph.hit}}}   // 青と緑の丸＝地球（protos.js）
    // 2026-12-01：特徴に点数をつけて決めるルール（featrules.js）。「とり」らしい絵を黒くぬった → カラス など、色やぬりで なかまの中の物に決める
    if(!wordHit&&rk.kind==='m'&&!ph&&typeof rkFeatRule==='function'){const fr=rkFeatRule(rec,f);if(fr){rule=fr;wordHit=fr.hit}}
    if(wordHit&&wordHit.i!=null){const i=wordHit.i,old=rec?rec.top.filter(x=>x.i!==i).slice(0,4):[];
      rec={known:true,top:[{i,p:Math.max(.9,rec?rec.top[0].p:0)},...old],grp:RK_LABELS[i].g,gp:1}}
    else if(wordHit&&wordHit.lb){if(rk.kind!=='t')f.wordHit=wordHit;else wordHit=null}
    await sleep(1200);
    d=rk.kind==='t'?rkMakeTactic(f,rec):rkMakeCard(f,rec);d.img=rkArtURL(f.bbox);
    rkRegister(d);rkCssSync();
    // 2026-11-25 ユーザー「下手な絵でも認識できるように」：読みとりが何の絵か決めきれないとき（はっきり分からず、お手本・おぼえた絵でも当たらない）は、
    // 「これかな？」と 候補を3つまで出して えらべるようにする（本物の絵で、自信のない絵の正解が上位3つに入るのは うまい絵で60%）
    // 読みとりが答えを出しても 自信が60%より下なら、「ちがうなら：」として ほかの候補を出す
    // 2026-11-30：お手本にとてもにている（0.84以上）ときは、読みとりの自信が90%未満なら「ちがうなら：」を出す（地球→クッキー のとき地球をえらべる）。
    // お手本の候補は、いちばんにている物と、それに近い（0.03以内）もう1つまで（地球と えのぐ のように にた物があるので）
    let pc=[];
    if(rk.kind==='m'&&!ph&&!wordHit&&rec0&&feat&&typeof RK_PROTO!=='undefined'){const bm=new Map();for(const p of RK_PROTO){let s=0;for(let k=0;k<feat.length;k++)s+=p.f[k]*feat[k];if(!(bm.get(p.lb)>=s))bm.set(p.lb,s)}
      pc=[...bm.entries()].filter(e=>e[1]>.7).sort((a,b)=>b[1]-a[1]);pc=pc.filter((e,j)=>j===0||(j===1&&e[1]>=pc[0][1]-.03))}
    const bs=pc.length?pc[0][1]:0;
    // ルールで決めたときは、読みとりのもとの答えを「ちがうなら：」に（もどせるように）
    if(rule&&rec0&&rec0.top[0]&&rec0.top[0].p>=.04)cands.push({hit:{i:rec0.top[0].i},ja:RK_LABELS[rec0.top[0].i].ja});
    const wh=rec0&&rec0.byPart&&rec0.whole?rec0.whole.top[0]:null;   // 部品から主役を決めたときは、絵ぜんたいの答えも候補に
    if(rk.kind==='m'&&!wordHit&&rec0&&(!rec0.known||rec0.top[0].p<(ph?.85:.6)||(bs>=.84&&rec0.top[0].p<.9)||(wh&&wh.p>=.3))){
      if(wh&&wh.p>=.3&&wh.i!==rec0.top[0].i&&!RK_BG.has(RK_LABELS[wh.i].en))cands.push({hit:{i:wh.i},ja:RK_LABELS[wh.i].ja});
      for(const x of rec0.top.slice(rec0.known?1:0))if(x.p>=.04&&cands.length<(pc.length>1?2:3)&&!cands.some(c=>c.hit.i===x.i))cands.push({hit:{i:x.i},ja:RK_LABELS[x.i].ja});
      for(const[lb]of pc)if(cands.length<4)cands.push({hit:{lb},ja:lb.ja});
    }
  }catch(e){
    console.error('[judge]',e);rk.busy=false;
    if(pw)pw.classList.remove('scanning');if(jb){jb.disabled=false;jb.textContent='鑑定する'}
    await modal('<h3>鑑定できませんでした</h3><p class="sub">ごめんなさい、うまく読みとれませんでした。線を少し足すか、もう一度「鑑定する」を押してください。</p>',[['OK','x','pri']]);return;
  }
  if(pw)pw.classList.remove('scanning');if(jb){jb.disabled=false;jb.textContent='鑑定する'}
  snd('reveal');
  let v;
  for(;;){
    const wnote=chosen?`<p class="sub">「${esc(chosen.ja)}」として 鑑定しなおしました。</p>`
      :taught?`<p class="sub">まえに かいた「${esc(rkTeachName(taught.k))}」の絵に にているので、そう鑑定しました。</p>`
      :rule?`<p class="sub">「${esc(rule.ja)}」の絵ですね！</p>`
      :proto?`<p class="sub">「${esc(proto.hit.lb.ja)}」${f.extras&&f.extras.length?f.extras.map(x=>`と「${esc(x.ja)}」`).join(''):''}の絵ですね！</p>`
      :f.extras&&f.extras.length?`<p class="sub">${d.seen?`「${esc(d.seen)}」`:''}${f.extras.map(x=>`${d.seen?'と':''}「${esc(x.ja)}」`).join(d.seen?'':'と')}${d.seen?'の絵ですね！':'も かいてありますね！'}</p>`:'';
    const cnote=!chosen&&cands.length?`<div class="cands"><span>${(rec0&&rec0.known)||rule?'ちがうなら：':'これかな？'}</span>${cands.map((c,k)=>`<button class="btn chip" data-mv="c${k}">${esc(c.ja)}</button>`).join('')}</div>`:'';
    v=await modal(`<h3>鑑定結果</h3>${wnote}${cnote}
      <div style="margin-top:10px">${detailHTML(d.id,null)}</div>`,[['カードにする','save','pri'],['かき直す','redo']]);
    if(!/^c\d$/.test(v))break;
    // 候補をえらんだ：その物として作りなおす
    const c=cands[+v.slice(1)];if(!c)continue;chosen=c;
    let rec2=rec0;delete f.wordHit;
    if(c.hit.i!=null){const i=c.hit.i;rec2={known:true,top:[{i,p:.9},...rec0.top.filter(x=>x.i!==i).slice(0,4)],grp:RK_LABELS[i].g,gp:1}}else f.wordHit=c.hit;
    const d2=rkMakeCard(f,rec2);d2.img=d.img;rkUnregister(d.id);d=d2;rkRegister(d);rkCssSync();snd('reveal');
  }
  rk.busy=false;
  if(v==='save'){
    MY.push(d);
    if(!rkSave()){MY.pop();rkUnregister(d.id);rkCssSync();await modal('<h3>保存できませんでした</h3><p class="sub">ブラウザの保存領域がいっぱいか、保存が止められています。古いカードを消すと入るかもしれません。</p>',[['OK','x','pri']]);return}
    // 絵をおぼえる（teach.js）：おぼえた絵か お手本で その物と分かった絵を、カードにしたら おぼえる（その人のかきかたに合っていく）
    // 図鑑の物だけ。そして お手本・おぼえた絵に とても にているときだけ（あいまいな当たりをおぼえると、まちがいが ふえていく：本物の絵で 鳥→ゴブリン が25まいに広がった）
    const sure=(proto&&proto.sim>=.88)||(taught&&taught.sim>=.9);
    if(sure&&wordHit&&wordHit.lb&&feat&&typeof rkTeachAdd==='function')rkTeachAdd(wordHit.lb.en,feat);
    // 「これかな？」で その人が えらんだ物は たしかなので おぼえる（何の絵か分からない絵にだけ使うので、分かる絵の鑑定はかわらない）
    if(chosen&&feat&&typeof rkTeachAdd==='function')rkTeachAdd(chosen.hit.lb?chosen.hit.lb.en:RK_LABELS[chosen.hit.i].en,feat);
    if(typeof rkPhCommit==='function')rkPhCommit();   // 画像からかいた絵なら、ここで1回へる（photo.js）
    snd('save');rkSyncDeck();rkClear();UI.screen='atelier';render();
    // あそびかた体験のとちゅう：X に投稿するか の代わりに、カードの見かた → 対戦へ（js/ui/tutorial.js）
    if(typeof TUT!=='undefined'&&TUT.on&&TUT.step==='draw'){tutAfterCard(d);return}
    // 作ったらすぐ「投稿する？」（ユーザー指示 2026-11-23）。押したらすぐXをひらけるよう、画像を先に作っておく（share.js）
    rkSharePrep(d);
    const p=await modal(`<div class="askpost"><h3>カードができました！</h3><div class="dbig">${cardHTML(d.id,{cls:'big'})}</div><p class="sub">Xに投稿しますか？${typeof rkPhCanBonus==='function'&&rkPhCanBonus()?`<br>投稿すると「画像からかく」が きょう あと${RK_PH_BONUS}回 使えます。`:''}</p></div>`,
      [[RK_XBTN,'share','xbtn'],['あとで','x']]);
    if(p==='share')await rkShareCard(d);
  }else{rkUnregister(d.id);rkCssSync()}
}
async function rkCardMenu(id){
  const d=MY.find(x=>x.id===id);if(!d)return;
  // 名前は鑑定で決まったまま（2026-11-24 ユーザー指示で「名前を変える」はなくした）
  rkSharePrep(d);   // 「Xに投稿」を押したらすぐXをひらけるよう、画像を先に作っておく（share.js）
  const v=await modal(`<div>${detailHTML(id,null)}</div>`,[[RK_XBTN,'share','xbtn'],['コード','code'],['消す','del','red'],['とじる','x','pri']]);
  if(v==='share')await rkShareCard(d);
  else if(v==='code')await ccShareCard(d);   // cardcode.js
  else if(v==='del'){
    const ok=await modal(`<h3>「${esc(d.sn)}」を消しますか</h3><p class="sub">消したカードはもとにもどせません。${d.code&&!d.gift?'このカードのコードも使えなくなります。':''}</p>`,[['消す','y','red'],['やめる','n','pri']]);
    if(ok==='y'){
      if(d.code&&!d.gift)ccDrop(d.code).catch(()=>{});   // 自分で出したコードの置き場所も消す
      MY=MY.filter(x=>x.id!==id);rkUnregister(id);rkCssSync();rkSave();rkSyncDeck();render()}
  }
}

