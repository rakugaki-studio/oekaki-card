'use strict';
/* ---- お絵かきの色と質感（2026-11-24 ユーザー「メタリックやキラキラした感じ・リアルな色も使えるように」）----
   ・質感（RK_MAT）：金・銀などのメタリックと、ラメ・オーロラ・星くず。線（a.m）にもぬりつぶし（a.m）にも使える。
     絵はつなぎ目のない小さなタイルを紙の左上からしきつめる（どこにかいても同じ光り方になる）。タイルはたねで毎回同じ。
     記録の a.c には近いふつうの色を入れておく（鑑定・属性の色は a.c で決まる）
   ・しぜんな色（RK_PAL_REAL）：はだ・かみ・木と土・草木・空と水・石と金属・布のくすんだ色
   ・こさ（rkShades）：いまの色を5段で暗く〜明るく */
// m：メタリック（明るい帯がななめに走る。sp＝光る点を多く）／g：ラメ（つぶつぶ＋きらっと光る点）／h：オーロラ（虹色の帯＋光る点）
// r：にじのラメ（いろいろな色のつぶ）／p：パール（白っぽい虹色のつや）／x：ぎんが（もやもやの雲＋星）
// n はパレットの短い名前、f は長い名前（2026-11-24 12種→24種）。ならびの順にパレットに出る
const RK_MAT={
  gold:{n:'金',k:'m',c:'#d4a73a',d:'#7a4f10',l:'#fff4b8'},
  silver:{n:'銀',k:'m',c:'#b8bec6',d:'#525a64',l:'#ffffff'},
  copper:{n:'銅',k:'m',c:'#c07a45',d:'#5e2a0e',l:'#ffd9b5'},
  rosegold:{n:'ローズ金',f:'ローズゴールド',k:'m',c:'#e0a196',d:'#8a4a44',l:'#fff0ea'},
  gunmetal:{n:'ガンメタル',k:'m',c:'#4a4f57',d:'#16191d',l:'#c9d0da'},
  ice:{n:'こおり',k:'m',c:'#a8dcef',d:'#4a8aa8',l:'#ffffff',sp:1},
  mblue:{n:'メタ青',f:'メタリックの青',k:'m',c:'#3f72c0',d:'#14275a',l:'#cfe6ff'},
  mred:{n:'メタ赤',f:'メタリックの赤',k:'m',c:'#c23843',d:'#4e0c14',l:'#ffc4c4'},
  mgreen:{n:'メタ緑',f:'メタリックの緑',k:'m',c:'#2f9a5c',d:'#0d3d22',l:'#c8ffd9'},
  mpurple:{n:'メタ紫',f:'メタリックの紫',k:'m',c:'#7a4fb8',d:'#2a1350',l:'#e8d6ff'},
  mpink:{n:'メタピンク',f:'メタリックのピンク',k:'m',c:'#e05a9a',d:'#6e1440',l:'#ffd6ec'},
  pearl:{n:'パール',k:'p',c:'#f2ece4',d:'#c9bfb2',l:'#ffffff'},
  ggold:{n:'金ラメ',f:'金のラメ',k:'g',c:'#d9ae3f',d:'#9a6c16',l:'#fff6c8'},
  gsilver:{n:'銀ラメ',f:'銀のラメ',k:'g',c:'#c4c9d0',d:'#7c848e',l:'#ffffff'},
  gblack:{n:'黒ラメ',f:'黒のラメ',k:'g',c:'#2c2c32',d:'#0e0e10',l:'#e8e8f2'},
  gpink:{n:'ピンクラメ',f:'ピンクのラメ',k:'g',c:'#ec7fb0',d:'#b2477a',l:'#fff0f7'},
  gred:{n:'赤ラメ',f:'赤のラメ',k:'g',c:'#e04848',d:'#9a1c1c',l:'#fff0f0'},
  gblue:{n:'青ラメ',f:'青のラメ',k:'g',c:'#5a8fe0',d:'#2a529e',l:'#eef6ff'},
  ggreen:{n:'緑ラメ',f:'緑のラメ',k:'g',c:'#4cbf73',d:'#1f7a3f',l:'#eaffef'},
  gpurple:{n:'紫ラメ',f:'紫のラメ',k:'g',c:'#9a6ee0',d:'#5a33a0',l:'#f6eeff'},
  grain:{n:'にじラメ',f:'にじのラメ',k:'r',c:'#e6e1ef',d:'#b9b2c8',l:'#ffffff'},
  holo:{n:'オーロラ',k:'h',c:'#b9a5e8',d:'#000000',l:'#ffffff'},
  stars:{n:'星くず',k:'g',c:'#232a5c',d:'#141838',l:'#fff9d6',star:1},
  galaxy:{n:'ぎんが',k:'x',c:'#6a3fae',d:'#100c30',l:'#fff6e0',star:1}
};
const RK_MATC={};   // id → {T, d:Uint8ClampedArray, cv:canvas, url}
const rkHexRGB=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const rkMixRGB=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function rkMatTile(id){
  if(RK_MATC[id])return RK_MATC[id];
  const M=RK_MAT[id],T='hpx'.includes(M.k)?96:64,cv=document.createElement('canvas');cv.width=cv.height=T;
  const x=cv.getContext('2d'),img=x.createImageData(T,T),D=img.data,r=rkRng(rkHash('mat:'+id));
  const C=rkHexRGB(M.c),Dk=rkHexRGB(M.d),L=rkHexRGB(M.l);
  const put=(px,py,rgb,a=1)=>{px=((px%T)+T)%T;py=((py%T)+T)%T;const i=(py*T+px)*4;for(let k=0;k<3;k++)D[i+k]=D[i+k]+(rgb[k]-D[i+k])*a;D[i+3]=255};
  for(let py=0;py<T;py++)for(let px=0;px<T;px++){
    const v=((px+py)%T)/T;let rgb;
    if(M.k==='m'){   // ななめの帯：暗い→ふつう→明るい光→ふつう
      const s=.5+.5*Math.cos(2*Math.PI*v),hi=Math.pow(Math.max(0,Math.cos(2*Math.PI*(v-.12))),24);
      rgb=rkMixRGB(rkMixRGB(Dk,C,Math.min(1,s*1.4)),L,hi*.9+s*s*.25);
      const n=(r()-.5)*10;rgb=rgb.map(c=>c+n);   // ヘアラインのざらつき
    }else if(M.k==='h'){   // 虹色の帯
      const hx=rkHex(v*360,70,74);rgb=rkHexRGB(hx);const n=(r()-.5)*14;rgb=rgb.map(c=>c+n);
    }else if(M.k==='p'){   // パール：白にうすい虹色と、やわらかいつや
      const s=.5+.5*Math.cos(2*Math.PI*v);
      rgb=rkMixRGB(rkMixRGB(C,rkHexRGB(rkHex(v*360,55,82)),.3),L,Math.pow(s,5)*.6);rgb=rkMixRGB(rgb,Dk,(1-s)*.18);
      const n=(r()-.5)*5;rgb=rgb.map(c=>c+n);
    }else if(M.k==='x'){   // ぎんが：もやもや（つなぎ目のない波の重ね）
      const w=2*Math.PI/T,n=(Math.sin(2*w*px+1.3)+Math.sin(3*w*py+.4)+Math.sin(w*(px+2*py)+2.1)+Math.sin(w*(3*px-py)+.7))/8+.5;
      rgb=rkMixRGB(Dk,C,Math.pow(n,1.6));rgb=rkMixRGB(rgb,[40,90,170],Math.max(0,.5-n)*.5);const q=(r()-.5)*10;rgb=rgb.map(c=>c+q);
    }else if(M.k==='r'){   // にじのラメ：明るい地につぶ
      const n=r();rgb=rkMixRGB(C,n<.5?Dk:L,Math.abs(n-.5)*.6);
    }else{   // ラメ：つぶつぶ
      const n=r();rgb=rkMixRGB(C,n<.5?Dk:L,Math.abs(n-.5)*.7);
    }
    const i=(py*T+px)*4;D[i]=rgb[0];D[i+1]=rgb[1];D[i+2]=rgb[2];D[i+3]=255;
  }
  // きらっと光る点（小さい点と、十字に光る星）
  if(M.k==='r'){   // いろいろな色のつぶ
    for(let k=0;k<70;k++){const col=rkHexRGB(rkHex(r()*360,85,55)),px=Math.floor(r()*T),py=Math.floor(r()*T);put(px,py,col);if(r()<.6)put(px+1,py,col,.8);if(r()<.4)put(px,py+1,col,.7)}
  }
  if(M.k==='p'){for(let k=0;k<4;k++)put(Math.floor(r()*T),Math.floor(r()*T),L,.8)}
  else if(M.k!=='m'||M.sp){
    const n=M.star?(M.k==='x'?14:10):M.sp?8:16;
    for(let k=0;k<n;k++){const px=Math.floor(r()*T),py=Math.floor(r()*T),col=M.star&&r()<.4?[255,236,160]:L;
      if(r()<.3){const len=2+Math.floor(r()*3);put(px,py,[255,255,255]);for(let j=1;j<=len;j++){const a=1-j/(len+1);put(px+j,py,col,a);put(px-j,py,col,a);put(px,py+j,col,a);put(px,py-j,col,a)}}
      else{put(px,py,col);if(r()<.5){put(px+1,py,col,.6);put(px,py+1,col,.6)}}}
  }
  if(M.k==='m'){   // メタリックにも少しだけ光の点
    for(let k=0;k<3;k++)put(Math.floor(r()*T),Math.floor(r()*T),L,.7);
  }
  x.putImageData(img,0,0);
  return RK_MATC[id]={T,d:D,cv,url:cv.toDataURL()};
}
const rkMatPats=new WeakMap();
function rkMatPattern(ctx,id){
  let m=rkMatPats.get(ctx);if(!m){m={};rkMatPats.set(ctx,m)}
  return m[id]||(m[id]=ctx.createPattern(rkMatTile(id).cv,'repeat'));
}
// 質感の (px,py) の色（ぬりつぶし用）
function rkMatAt(id,px,py){const t=rkMatTile(id),i=((py%t.T)*t.T+(px%t.T))*4;return[t.d[i],t.d[i+1],t.d[i+2]]}

// しぜんな色（7行×8）
const RK_PAL_REAL=[
  ['#fde7d6','#f6d2b5','#eab995','#d9a07a','#c18160','#9c6244','#7a4a33','#553224'],   // はだ
  ['#2a211c','#4a3426','#6e4a2f','#93673f','#b88a55','#d7b27a','#e9d3a4','#a9a39a'],   // かみ
  ['#3b2a1e','#5c3f2a','#7e5636','#a5764a','#c9a16f','#8a6a4a','#b4572e','#d9884f'],   // 木・土・れんが
  ['#2f3f24','#46592f','#5f7a3c','#7d9a4f','#a3b86c','#6b7f5e','#8fa58a','#c4c99a'],   // 草木
  ['#27384f','#3c5677','#5b7ea6','#86a7c8','#b7cfe2','#3f6b6e','#6b9a98','#a9cfc8'],   // 空・水
  ['#2b2d30','#45484d','#63676d','#868a90','#aeb1b5','#d3d4d2','#8e877c','#b9b0a2'],   // 石・金属・灰
  ['#6e2a2c','#9a3b3a','#c06a5b','#d9a08a','#8a6d2f','#c4a24a','#5a4a6e','#8c7aa6']    // 布・くすんだ色
];
// いまの色の「こさ」5段（暗い→明るい）
function rkShades(hex){
  const c=rkHexRGB(hex),toH=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
  return[[0,0,0,.55],[0,0,0,.28],null,[255,255,255,.35],[255,255,255,.65]].map(s=>s?toH(rkMixRGB(c,s.slice(0,3),s[3])):hex);
}
