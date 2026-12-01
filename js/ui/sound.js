'use strict';
/* =========================================================
   音（効果音）：Web Audio でその場で作る（音のファイルは使わない）
   snd('名前')        ：1回鳴らす
   sndPen(on,kind,速さ)：線をかいているあいだの「かきかき」（kind: pen / eraser）
   2026-12-01 ユーザー「SEが BGM と音の感じが全然違うので合うものに」→ えらんだ方向は「ポップでかわいい」。
   前の 弦・木・たいこ・紙 の音（2026-11-25 の「電子音にしない」）をやめて、ポコッ（あわ）・キラッ（グロッケン）・
   マリンバ・やわらかいシンセ・ポンッ（かるいキック）で作りなおした。前の音は scratchpad の sound_old.js。
   音量：SND_VOL（BGM と効果音、0〜1。localStorage tr_vol）。「音の設定」（sndSettings）で変える
   ========================================================= */
let AC=null,soundOn=true,SNDM=null,NOISE=null,GRIT=null;
try{soundOn=localStorage.getItem('tr_sound')!=='0'}catch(e){}
const SND_VOL={bgm:1,se:1};
try{const v=JSON.parse(localStorage.getItem('tr_vol')||'{}');for(const k in SND_VOL)if(typeof v[k]==='number'&&v[k]>=0&&v[k]<=1)SND_VOL[k]=v[k]}catch(e){}
const SND_MASTER=2.2;   // 2026-12-01 ユーザー「SEの音を少しだけ上げて」1.8→2.2（約+1.7dB）
function sndInit(){
  if(AC)return AC;
  AC=new(window.AudioContext||window.webkitAudioContext)();
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;
  SNDM=AC.createGain();SNDM.gain.value=SND_MASTER*SND_VOL.se;SNDM.connect(comp).connect(AC.destination);
  // ノイズ（風・はじける音のもと）と、ざらざらのノイズ（えんぴつの芯が紙をこする音）
  const n=AC.sampleRate*1.2;NOISE=AC.createBuffer(1,n,AC.sampleRate);GRIT=AC.createBuffer(1,n,AC.sampleRate);
  const a=NOISE.getChannelData(0),b=GRIT.getChannelData(0);
  for(let i=0;i<n;i++){const w=Math.random()*2-1;a[i]=w;b[i]=w*(.25+.75*Math.random()**3)*(Math.random()<.02?2.2:1)}
  return AC;
}
// 音量を変える（k：'bgm' か 'se'、v：0〜1）
function sndVolSet(k,v){
  SND_VOL[k]=Math.max(0,Math.min(1,v));
  try{localStorage.setItem('tr_vol',JSON.stringify(SND_VOL))}catch(e){}
  if(k==='se'&&SNDM)SNDM.gain.value=SND_MASTER*SND_VOL.se;
  if(k==='bgm'&&typeof bgmVolNow==='function')bgmVolNow();
}
// 同じ音を短いあいだに何度も鳴らさない（おまかせでかく・まとめて攻撃のとき）
const SND_GAP={fill:.09,hit:.05,tap:.03,heal:.08,gauge:.08,draw:.06,poly:.12,crayon:.1};const sndLast={};
// o：バトルの音のくわしさ {el:属性, n:ダメージ}（2026-11-29 属性と大きさで音を変える）
function snd(type,o={}){
  if(!soundOn)return;
  try{
    sndInit();if(AC.state==='suspended')AC.resume();
    const t=AC.currentTime;if(SND_GAP[type]&&t-(sndLast[type]||-9)<SND_GAP[type])return;sndLast[type]=t;
    const env=(g,dl,v,att,d)=>{g.gain.setValueAtTime(.0001,t+dl);g.gain.exponentialRampToValueAtTime(v,t+dl+att);g.gain.exponentialRampToValueAtTime(.0005,t+dl+d)};
    // tone：音の高さのある音（f→f2 にすべる）
    const tone=(f,d,ty='sine',v=.07,dl=0,f2,att=.004)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=ty;o.frequency.setValueAtTime(f,t+dl);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dl+d);
      env(g,dl,v,att,d);o.connect(g).connect(SNDM);o.start(t+dl);o.stop(t+dl+d+.05)};
    // noise：ノイズをフィルターに通した音（フィルターで小さくなるので3倍）
    const noise=(d,v,dl=0,ft='bandpass',f=2000,f2,Q=1,att=.004,buf=NOISE)=>{v*=3;const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain();s.buffer=buf;fl.type=ft;fl.frequency.setValueAtTime(f,t+dl);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+dl+d);fl.Q.value=Q;
      env(g,dl,v,att,d);s.connect(fl).connect(g).connect(SNDM);s.start(t+dl,Math.random()*.5);s.stop(t+dl+d+.05)};
    /* ---- ポップでかわいい音の部品 ---- */
    // pop：「ポッ」あわがはじけるような、高いところから すとんと下がる まるい音
    const pop=(f,v=.07,dl=0,d=.08)=>tone(f*1.9,d,'sine',v,dl,f,.002);
    // bell：グロッケン（鉄琴）「キン」。FM で金属のひびき
    const bell=(f,d=.5,v=.05,dl=0)=>{const c=AC.createOscillator(),m=AC.createOscillator(),mg=AC.createGain(),g=AC.createGain();c.frequency.value=f;m.frequency.value=f*3.5;
      mg.gain.setValueAtTime(f*1.1,t+dl);mg.gain.exponentialRampToValueAtTime(f*.04,t+dl+d*.5);m.connect(mg).connect(c.frequency);c.connect(g).connect(SNDM);env(g,dl,v,.002,d);
      c.start(t+dl);m.start(t+dl);c.stop(t+dl+d+.05);m.stop(t+dl+d+.05)};
    // mari：マリンバ「ポロン」（もとの音＋4倍の音がすぐ消える）
    const mari=(f,v=.06,dl=0,d=.35)=>{tone(f,d,'sine',v,dl,null,.003);tone(f*4,d*.2,'sine',v*.35,dl,null,.002);tone(f*10,.02,'sine',v*.1,dl,null,.001)};
    // syn：やわらかいシンセ（四角い波を丸くして、1オクターブ上の三角波をまぜる）。cut＝こもり具合
    const syn=(f,d=.18,v=.03,dl=0,f2,cut=2600)=>{const a=AC.createOscillator(),b=AC.createOscillator(),lp=AC.createBiquadFilter(),g=AC.createGain();a.type='square';b.type='triangle';
      a.frequency.setValueAtTime(f,t+dl);b.frequency.setValueAtTime(f*2.003,t+dl);if(f2){a.frequency.exponentialRampToValueAtTime(f2,t+dl+d);b.frequency.exponentialRampToValueAtTime(f2*2.003,t+dl+d)}
      lp.type='lowpass';lp.frequency.value=cut;lp.Q.value=.8;a.connect(lp);b.connect(lp);lp.connect(g).connect(SNDM);env(g,dl,v,.006,d);a.start(t+dl);b.start(t+dl);a.stop(t+dl+d+.05);b.stop(t+dl+d+.05)};
    const chord=(fs,d,v,dl=0,cut)=>fs.forEach(f=>syn(f,d,v,dl,null,cut));
    // kick：かるい「ポンッ」（低い音にすとんと下がる）
    const kick=(f=70,v=.15,dl=0,d=.25)=>{tone(f*3.2,d,'sine',v,dl,f,.002);noise(.012,v*.12,dl,'highpass',3000,null,.7,.001)};
    // whoosh：かるい風「シュッ」
    const whoosh=(d=.16,v=.035,dl=0,f=800,f2=3200)=>noise(d,v,dl,'bandpass',f,f2,1.2,d*.4);
    // clap：ゆびパッチン・手びょうし
    const clap=(v=.05,dl=0)=>{noise(.035,v,dl,'bandpass',2300,null,2.5,.001);noise(.02,v*.6,dl+.008,'bandpass',3200,null,2,.001)};
    // sparkle：キラキラ（高いグロッケンを ドレミソラ でかけあがる）
    const sparkle=(n=5,v=.02,dl=0,span=.3)=>{const S=[0,2,4,7,9,12,14,16,19,21];for(let i=0;i<n;i++)bell(2093*Math.pow(2,S[i%S.length]/12),.28,v,dl+i*span/n)};
    // boing：ゆれる「ぽよよん」
    const boing=(f,d=.35,v=.05,dl=0,f2)=>{const a=AC.createOscillator(),l=AC.createOscillator(),lg=AC.createGain(),g=AC.createGain();a.frequency.setValueAtTime(f,t+dl);if(f2)a.frequency.exponentialRampToValueAtTime(f2,t+dl+d);
      l.frequency.value=13;lg.gain.value=f*.06;l.connect(lg).connect(a.frequency);a.connect(g).connect(SNDM);env(g,dl,v,.004,d);a.start(t+dl);l.start(t+dl);a.stop(t+dl+d+.05);l.stop(t+dl+d+.05)};
    const bubbles=(m,v,dl,span)=>{for(let i=0;i<m;i++){const f=500+Math.random()*700;tone(f,.07,'sine',v,dl+i*span/m,f*2.2,.002)}};   // ぽこぽこ
    // 属性の音（2026-11-29 → 12-01 かわいく）。w='swing'＝アタックのとき、'hit'＝当たったとき
    const sndEl=(w,el)=>{
      if(w==='swing')switch(el){
        case'fire':whoosh(.22,.03,0,400,1600);for(let i=0;i<3;i++)pop(700+Math.random()*500,.03,.05+i*.05,.05);break;     // ボワッ・ポポッ
        case'water':bubbles(3,.04,.02,.15);break;                                                                          // ぽこぽこ
        case'thunder':for(let i=0;i<4;i++)syn(900+Math.random()*700,.035,.02,i*.03,null,5000);break;                    // ピリピリ
        case'forest':whoosh(.2,.03,0,1200,3000);mari(784,.03,.08,.2);break;                                               // サワッ・ポン
        case'light':bell(2637,.4,.025,.02);bell(3136,.4,.02,.08);break;                                                   // キラッ
        case'dark':boing(220,.3,.035,0,140);break;                                                                        // ぽよん↓
      }
      else switch(el){
        case'fire':noise(.25,.045,0,'lowpass',1200,200,.7,.005);for(let i=0;i<4;i++)pop(800+Math.random()*800,.03,.03+Math.random()*.2,.05);break; // ボッ・ポポポ
        case'water':noise(.2,.045,0,'bandpass',1800,600,1,.005);bubbles(4,.04,.06,.25);break;                              // パシャッ・ぽこぽこ
        case'thunder':for(let i=0;i<6;i++)syn(800+Math.random()*900,.03,.022,i*.025,null,5000);kick(60,.12,.02);break;   // ビリリッ・ポン
        case'forest':mari(523,.05);mari(659,.045,.06);mari(784,.04,.12);whoosh(.15,.02,0,1500,3500);break;               // ポロロン
        case'light':sparkle(6,.022,0,.3);bell(1568,.5,.04);break;                                                         // キラキラーン
        case'dark':kick(50,.14);boing(160,.45,.045,.02,90);break;                                                         // ポン・ぽよよ〜ん↓
      }
    };
    switch(type){
      /* ---- 画面 ---- */
      case'tap':pop(1200,.035,0,.05);break;                                                                                // ポッ
      case'open':whoosh(.16,.022,0,900,3000);pop(1047,.03,.06,.07);break;                                                   // シュッ・ポッ
      case'page':whoosh(.12,.022,0,1500,4500);whoosh(.1,.018,.09,2000,5000);break;
      case'coin':bell(1319,.3,.05);bell(1760,.45,.05,.08);break;                                                             // チャリン
      /* ---- お絵かき ---- */
      case'pick':pop(1319,.045,0,.06);break;                                                                               // クレヨンをえらぶ「ぽっ」
      case'fill':tone(300,.18,'sine',.08,0,700,.004);pop(880,.03,.1,.06);break;                                             // ペンキ「ぽわん」
      case'poly':pop(700+Math.random()*500,.03,0,.06);break;                                                                // おまかせでぬる（かるく）
      case'snap':mari(1047,.05);mari(1568,.045,.06);break;                                                                 // ととのえ「ポロッ」
      case'cut':clap(.04);clap(.035,.07);break;                                                                            // はさみ「チョキン」
      case'undo':tone(900,.1,'sine',.06,0,500,.003);break;                                                                  // もどす「ぴゅ↓」
      case'redo':tone(500,.1,'sine',.06,0,900,.003);break;
      case'crumple':for(let i=0;i<8;i++)pop(500+Math.random()*900,.025+Math.random()*.02,i*.035+Math.random()*.02,.05);break; // くしゃくしゃ → ぽこぽこ
      case'magic':[1047,1319,1568,2093].forEach((f,k)=>bell(f,.35,.035,k*.06));sparkle(4,.015,.24,.2);break;                 // おまかせ・左右対称
      case'scan':[0,2,4,7,9,12,14,16,19,21].forEach((s,i)=>bell(1047*Math.pow(2,s/12),.2,.02,i*.11));whoosh(1.1,.008,0,4000,8000);break; // 鑑定中のキラキラ
      case'reveal':kick(80,.13);chord([523,659,784],.5,.022,.02);bell(2093,.6,.04,.1);sparkle(6,.016,.15,.4);break;        // カードができた「ジャジャーン」
      case'save':pop(784,.08,0,.1);bell(1568,.35,.04,.05);break;                                                            // スタンプ「ポン☆」
      /* ---- バトル ---- */
      case'draw':whoosh(.12,.03,0,1500,4500);pop(1175,.025,.07,.05);break;                                                  // カードを引く「シュッ・ポ」
      case'card':pop(523,.05,0,.08);break;                                                                                 // カードを動かす
      case'summon':pop(392,.08,0,.12);mari(784,.05,.06);mari(1175,.045,.12);sparkle(3,.014,.16,.15);break;                  // 「ポンッ・ポロン☆」
      case'atk':whoosh(.16,.04,0,600,2800);sndEl('swing',o.el);break;                                                       // 「シュッ」＋属性の音
      case'hit':{const k=Math.min(1.5,.75+(o.n||2)*.1);kick(90,.13*k);clap(.045*k);tone(600,.08,'sine',.045*k,0,250,.002);   // 「ポカッ」
        if((o.n||0)>=5)kick(55,.14,.03,.4);sndEl('hit',o.el);break}
      case'big':{const k=Math.min(1.5,.75+(o.n||2)*.1);kick(55,.19*k,0,.5);noise(.35,.045,.02,'lowpass',400,90,.7,.01);tone(400,.3,'sine',.045,0,120,.003); // ライフに「ドーン↓」
        if((o.n||0)>=5){kick(45,.17,.12,.6);sparkle(5,.014,.15,.3)}sndEl('hit',o.el);break}                               // 大きいと 星がちる
      case'barrier':bell(1568,.6,.04);bell(2349,.6,.03,.05);bell(3136,.5,.02,.1);whoosh(.3,.012,0,3000,7000);break;           // バリア「キラリン」
      case'buff':[523,659,784,1047].forEach((f,k)=>syn(f,.12,.028,k*.05));bell(2093,.3,.02,.2);break;                        // つよくなる「ピロリン↑」
      case'debuff':[784,659,523,392].forEach((f,k)=>syn(f,.14,.028,k*.07,null,1200));boing(200,.3,.03,.28,120);break;         // よわくなる「ポロロン↓・ぽよん」
      case'kill':pop(600,.1,0,.12);boing(500,.4,.045,.06,150);sparkle(4,.014,.1,.25);break;                                  // 「ポンッ・ぷしゅ〜」
      case'heal':[1047,1319,1568,2093].forEach((f,k)=>bell(f,.5,.03,k*.07));sparkle(3,.012,.3,.15);break;                    // 「キラロン」
      case'gauge':bell(1568,.25,.04);bell(2093,.3,.03,.05);break;                                                           // 「チャリン」
      case'guard':bell(1047,.4,.05);mari(523,.06,0,.25);clap(.04);break;                                                    // たて「カキン」
      case'sp':syn(200,.45,.028,0,1200,1800);whoosh(.45,.03,0,300,2500);kick(60,.21,.45,.55);chord([392,494,587,784],.6,.02,.47);sparkle(8,.016,.5,.45);break; // 必殺技：ためて「ドン」→ジャーン☆
      case'tactic':whoosh(.1,.03,0,2000,5500);[1047,1319,1760].forEach((f,k)=>bell(f,.35,.035,.08+k*.07));break;              // カードをめくって キラロン
      case'recharge':pop(880,.04);pop(1175,.04,.1);bell(1568,.3,.03,.2);break;
      case'reso':mari(659,.05);mari(988,.045,.07);bell(1319,.4,.035,.14);break;                                              // 共鳴「ポロロン」
      case'full':[523,659,784,1047].forEach((f,k)=>syn(f,.3,.026,k*.07));bell(2093,.6,.035,.3);sparkle(4,.014,.35,.25);break;
      case'turn':whoosh(.12,.02,0,1800,4500);bell(1568,.4,.045,.08);bell(2093,.5,.04,.2);break;                              // 自分の番「ピンポーン」
      case'turnop':whoosh(.12,.018,0,1500,3500);mari(784,.05,.08);mari(587,.05,.2);break;                                    // 相手の番「ポロン↓」
      case'battle':kick(70,.17);kick(70,.14,.18);chord([392,523,659,784],.7,.018,.36);bell(1568,.5,.03,.36);sparkle(5,.014,.4,.3);break; // バトル開始「ポンポン、ジャーン」
      case'win':[523,659,784,1047].forEach((f,k)=>syn(f,.16,.03,k*.12));chord([523,659,784,1047],1,.018,.5);bell(2093,.8,.04,.5);sparkle(8,.016,.55,.6);break;
      case'lose':[784,698,622,523].forEach((f,k)=>syn(f,.28,.026,k*.24,null,1400));boing(260,.8,.032,.96,180);break;          // 「ぽわわ〜ん」
    }
  }catch(e){if(window.SND_DEBUG)throw e}   // テストのときだけエラーを外に出す
}
// 線をかいているあいだの音。kind: pen（えんぴつ）/ eraser（けしゴム）。sp: 0〜1 の速さ（速いほど大きく・高く）
let PEN=null;
function sndPen(on,kind='pen',sp=0){
  if(!soundOn){if(PEN)sndPen(false);return}
  try{
    if(on){
      sndInit();if(AC.state==='suspended')AC.resume();const t=AC.currentTime;
      if(!PEN||PEN.kind!==kind){if(PEN)sndPen(false);
        const s=AC.createBufferSource(),bp=AC.createBiquadFilter(),hp=AC.createBiquadFilter(),g=AC.createGain();
        s.buffer=GRIT;s.loop=true;bp.type='bandpass';bp.frequency.value=kind==='eraser'?1100:3600;bp.Q.value=kind==='eraser'?.9:1.3;hp.type='highpass';hp.frequency.value=kind==='eraser'?300:1200;
        g.gain.value=0;s.connect(bp).connect(hp).connect(g).connect(SNDM);s.start();PEN={s,bp,g,kind};
      }
      const v=Math.min(1,sp)*(kind==='eraser'?.3:.18);
      PEN.g.gain.cancelScheduledValues(t);PEN.g.gain.setTargetAtTime(v,t,.02);PEN.g.gain.setTargetAtTime(0,t+.07,.05);   // 指が止まると自然に消える
      PEN.bp.frequency.setTargetAtTime((kind==='eraser'?900:3000)+sp*1500,t,.04);
    }else if(PEN){const P=PEN;PEN=null;const t=AC.currentTime;P.g.gain.cancelScheduledValues(t);P.g.gain.setTargetAtTime(0,t,.03);P.s.stop(t+.25)}
  }catch(e){}
}
// 「音の設定」：BGM と 効果音の大きさ（0〜100）、音を出す／出さない
async function sndSettings(){
  const row=(k,l)=>`<label class="volrow"><span>${l}</span><input type="range" min="0" max="100" step="5" value="${Math.round(SND_VOL[k]*100)}" data-vol="${k}" aria-label="${l}の大きさ"><b data-volv="${k}">${Math.round(SND_VOL[k]*100)}</b></label>`;
  const pr=modal(`<h3>音の設定</h3>${row('bgm','BGM')}${row('se','効果音')}
    <label class="volrow volon"><span>音を出す</span><input type="checkbox" id="sndon" ${soundOn?'checked':''}></label>`,[['とじる','x','pri']]);
  const box=$('#modal');let last=0;
  box.querySelectorAll('[data-vol]').forEach(inp=>{inp.oninput=()=>{const k=inp.dataset.vol,v=+inp.value/100;sndVolSet(k,v);const b=box.querySelector(`[data-volv="${k}"]`);if(b)b.textContent=inp.value;
    if(k==='se'&&performance.now()-last>120){last=performance.now();snd('pick')}}});   // 効果音は動かしながら聞ける
  const on=$('#sndon');if(on)on.onchange=()=>{soundOn=on.checked;try{localStorage.setItem('tr_sound',soundOn?'1':'0')}catch(e){}if(!soundOn)sndPen(false);else snd('tap')};
  await pr;if(UI.screen==='title')render();
}
