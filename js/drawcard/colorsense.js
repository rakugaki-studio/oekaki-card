'use strict';
/* ---- 色も見て鑑定する（2026-11-30 ユーザー「もっと学習して色も認識できるように」）----
   読みとり（DoodleNet）は白黒の線の形しか見ていない（学習した Quick, Draw! の絵に色がないため）。
   そこで「物ごとのふつうの色」の表（RK_COLPRI。Claude が書いた知識）と、絵にぬった色をくらべて、
   形の答えの確からしさに「色の合いかた」をかけ合わせる（赤い丸→りんご・トマト、黄色い細長い物→バナナ、灰色の大きい動物→ぞう）。
   ・黒だけの絵（えんぴつ・ペン1色）は色の手がかりがないので、今までとまったく同じ。
   ・黒い線は数えない（りんかくを黒でかいて中をぬる人が多い）。色のついたインクが少ないほど弱く効く。
   ・表にない物（くるま・いえ・いす…どんな色でもある物）は 1倍のまま。合う色なら上がり、合わない色なら少し下がる。 */
// 色の記号：k黒 r赤 o橙 y黄 l黄緑 g緑 c水色 b青 v紫 p桃 s肌 n茶 a灰（RK_PENS と同じ13色）
const RK_COLK={k:'黒',r:'赤',o:'橙',y:'黄',l:'黄緑',g:'緑',c:'水色',b:'青',v:'紫',p:'桃',s:'肌',n:'茶',a:'灰'};
// 物：おもな色/ときどきの色
const RK_COLPRI_SRC=`mushroom:rn/sy pond:cb/g strawberry:r/g pineapple:yno/g sun:yor ear:s/p bush:gl watermelon:glr apple:rlg/y leaf:gl/yorn
crown:y/rb ocean:bc horse:n/k mountain:gna/bc angel:ys/c traffic_light:rygl/a blueberry:bv flamingo:p face:s/yp campfire:roy/n
asparagus:gl cloud:ca/b steak:nr house_plant:gl/no snowman:/c arm:s leg:s/b knee:s finger:s foot:s toe:s hand:s nose:s/p elbow:s
mouth:rp/s tree:gln bear:n hurricane:ac/b grapes:v/gl penguin:/bcy submarine:ya fish:cbor/y snake:gl/yn bus:y/or school_bus:yo
crab:ro tractor:gry hedgehog:n/a frog:gl crocodile:gl rain:cb moon:y/o bee:y/o lighthouse:r pool:cb lantern:yo/r birthday_cake:p/yr
palm_tree:gln shark:acb tornado:a/c bird:cbyr hot_dog:nor/y carrot:o/g garden:gl/rpy blackberry:v beach:yscb/o dog:n/o bread:no/y
flower:rpyv/glo butterfly:yvpobc swan:/c owl:n/oy raccoon:an giraffe:yo/n elephant:ac/b rabbit:p/a onion:vny pear:ly star:y/o
cat:oyan pizza:oyr/n flying_saucer:a/cl eye:nb cookie:no mouse:a/p stop_sign:r light_bulb:y/o scorpion:/n spider:/v ice_cream:pno/yc
sea_turtle:gl/n donut:np/o broccoli:gl lightning:y/o snowflake:cb banana:y/l camel:no/y parrot:rglyb lipstick:rp brain:p
hamburger:no/rgy dragon:grl/v bulldozer:yo dolphin:cab basketball:o potato:nyo peanut:no firetruck:r tiger:o/y pumpkin:o/g
tomato:r/g rooster:r/noy santa_claus:r/s heart:rp cactus:gl grass:gl whale:bc/a octopus:rpov squirrel:no mermaid:gcp/s candle:y/ro
money:y/l fire_hydrant:r/y mailbox:r/b barn:r/n diamond:cb/v popsicle:pocr peas:gl monkey:n/so lion:yo/n kangaroo:no string_bean:gl
duck:y/o canoe:n/r river:bc fireplace:ro/n matches:rn/y chandelier:y bell:y snail:no/y ant:/nr wine_bottle:g/vr wine_glass:rv
camouflage:gnl bandage:s eraser:p cake:pyn/r anvil:a sword:a/y axe:an nail:a key:ya cannon:a hammer:an saw:a broom:ny basket:n
teddy-bear:n/oy bench:n door:n guitar:no/r violin:no cello:no drums:r/y trumpet:yo saxophone:yo trombone:yo harp:yn pretzel:no
sandwich:ny/gr necklace:y/c race_car:r/y lobster:ro garden_hose:g/y hot_tub:cb waterslide:cb/yro The_Mona_Lisa:n/y
The_Eiffel_Tower:na The_Great_Wall_of_China:na crane:y blimp:a beard:n moustache:n goatee:n head:s/n smiley_face:y rhinoceros:a/n
animal_migration:n pencil:y/s pig:p bat:/v`;
const RK_COLPRI={};
for(const it of RK_COLPRI_SRC.split(/\s+/)){if(!it)continue;const[en,c]=it.split(':'),[m,s]=c.split('/'),w={};
  for(const ch of s||'')w[RK_COLK[ch]]=.5;for(const ch of m)w[RK_COLK[ch]]=1;RK_COLPRI[en]=w}
// いろいろな色を使うほど それらしい物（にじ・プレゼント・ペロペロキャンディ・ききゅう・パラシュート）
const RK_COLMANY=new Set(['rainbow','present','lollipop','hot_air_balloon','parachute']);
// 強さ（gametest で測って決めた。scratchpad の colortest.ps1）
const RK_CS={beta:1.5,mid:.2,need:.04,full:.3};

// 絵の色：色のついたインクの割合（黒はのぞく）と、色ごとの割合。
// 線は 長さ×太さ、形のぬり（poly）は面積、ぬりつぶし（fill）は ぬった画素の数（1回だけ測って rkCsFillA におぼえる。鑑定は部品ごとに何回も読むので）
const rkCsKey=new Map();
function rkCsColKey(hex){if(!hex||hex[0]!=='#')return null;let k=rkCsKey.get(hex);if(k)return k;
  const h=hex.length===4?'#'+[...hex.slice(1)].map(c=>c+c).join(''):hex,r=parseInt(h.slice(1,3),16),g=parseInt(h.slice(3,5),16),b=parseInt(h.slice(5,7),16);
  let best=0,bd=1e9;for(let j=0;j<RK_RGB.length;j++){const c=RK_RGB[j],dd=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2;if(dd<bd){bd=dd;best=j}}
  k=RK_PENS[best].k;rkCsKey.set(hex,k);return k}
const rkCsFillA=new WeakMap();
function rkCsMeasureFills(actions){
  if(typeof document==='undefined'||typeof rkApply!=='function')return;
  const cv=document.createElement('canvas');cv.width=cv.height=512;const c=cv.getContext('2d',{willReadFrequently:true});
  let prev=null;
  for(const a of actions){if(a.er)continue;const key=a.src||a,need=a.t==='fill'&&!rkCsFillA.has(key);
    if(need&&!prev)prev=c.getImageData(0,0,512,512).data;
    try{rkApply(c,a)}catch(_){}
    if(need){const d=c.getImageData(0,0,512,512).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]!==prev[i]||d[i+1]!==prev[i+1]||d[i+2]!==prev[i+2]||d[i+3]!==prev[i+3])n++;rkCsFillA.set(key,n);prev=d}
    else prev=null}
}
// いくつかの物の絵は 線だけを部品に分ける（recognize.js rkSegParts）ので、ぬりつぶし・形のぬりは部品に入らない。
// 絵ぜんたい（rkCsAll）から、ぬった場所が その部品の線の箱の中にあるものを その部品の色として足す
let rkCsAll=null;
function rkCsWithFills(actions){
  if(!rkCsAll||actions===rkCsAll||actions.some(a=>a.t==='fill'||a.t==='poly'))return actions;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const a of actions)if(a.t==='s'&&a.p)for(const q of a.p){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y}
  if(x1<x0)return actions;
  const add=rkCsAll.filter(a=>{if(a.er)return false;let x,y;
    if(a.t==='fill'){x=a.x;y=a.y}else if(a.t==='poly'&&a.p&&a.p.length){x=0;y=0;for(const q of a.p){x+=q.x;y+=q.y}x/=a.p.length;y/=a.p.length}else return false;
    return x>=x0&&x<=x1&&y>=y0&&y<=y1});
  return add.length?actions.concat(add):actions;
}
function rkColorVec(actions){
  actions=rkCsWithFills(actions);
  const live=actions.filter(a=>!a.er&&a.c&&(a.t==='s'||a.t==='fill'||a.t==='poly'));
  if(!live.some(a=>rkCsColKey(a.c)!=='黒'))return null;   // 黒だけ→手がかりなし
  if(live.some(a=>a.t==='fill'&&!rkCsFillA.has(a.src||a)))rkCsMeasureFills(rkCsAll||actions);
  const cnt={};let n=0;
  for(const a of live){let m=0;
    if(a.t==='s'){const p=a.p||[];let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);m=(L+(a.w||6))*(a.w||6)}
    else if(a.t==='poly'){const p=a.p||[];let s=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];s+=q.x*r.y-r.x*q.y}m=Math.abs(s)/2}
    else m=rkCsFillA.get(a.src||a)||0;
    if(!m)continue;n+=m;const k=rkCsColKey(a.c);if(k)cnt[k]=(cnt[k]||0)+m}
  const col=n-(cnt['黒']||0);delete cnt['黒'];
  if(!n||col<=0)return null;
  const q={};let many=0;for(const k in cnt){q[k]=cnt[k]/col;if(cnt[k]/n>=.05)many++}
  return{share:col/n,q,many};
}
// 色の合いかた 0〜1（その物のふつうの色のインクが どれだけあるか）
function rkColorMatch(en,cv){
  if(RK_COLMANY.has(en))return Math.min(1,Math.max(0,(cv.many-1)/4));
  const w=RK_COLPRI[en];if(!w)return null;let m=0;for(const k in cv.q)m+=cv.q[k]*(w[k]||0);return m;
}
// probs（確からしさ）を色で直す。色の手がかりがなければ何もしない
function rkColorAdjust(probs,actions){
  let cv;try{cv=rkColorVec(actions)}catch(_){cv=null}
  if(!cv||cv.share<RK_CS.need)return null;
  const s=Math.min(1,cv.share/RK_CS.full)*RK_CS.beta;let sum=0;
  for(let i=0;i<probs.length;i++){const m=rkColorMatch(RK_LABELS[i].en,cv);if(m!=null)probs[i]*=Math.exp(s*(m-RK_CS.mid));sum+=probs[i]}
  if(sum>0)for(let i=0;i<probs.length;i++)probs[i]/=sum;
  return cv;
}
// 絵ぜんたいの記録を rkCsAll においてから 部品に分けて読む（recognize.js はそのまま）
if(typeof rkRecognizeScene==='function'){const rkSceneNoColor=rkRecognizeScene;
  rkRecognizeScene=function(actions){if(actions===undefined)actions=rkLive();const keep=rkCsAll;rkCsAll=actions;try{return rkSceneNoColor(actions)}finally{rkCsAll=keep}}}
