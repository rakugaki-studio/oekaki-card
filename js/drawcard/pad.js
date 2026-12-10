'use strict';
/* ---- お絵かきの紙 ---- */
// tool: pen / fill / eraser / cut（線を1本消す） / line / circle / rect / tri / star / heart
// tpl: おてほんの番号（-1でなし）　sm: 手ぶれ補正（0なし 1ふつう 2つよい）　mirror: 左右対称　redo: もどした線
// actions の中身：t='s' 線（er=けしゴム、g=左右対称の組の番号、mr=左右対称で写した側）、t='fill' ぬりつぶし、t='hide' 線けしで消した線（refs）
// col: いまのペンの色（#rrggbb）。カラーパレットで自由にえらべる（属性などは analyze.js でいちばん近い基本の色 RK_PENS にまとめる）
// （2026-11-24）w：ペンの太さ（px、1〜60。size は5段のボタン）／mat：質感（paint.js の RK_MAT。'' でふつうの色）／under：線の下にぬる／
//   palTab：パレットのタブ v=あざやか r=しぜん m=キラキラ／sel：えらんだもの（rkSel…）／selOp：えらぶ・動かす途中
// （2026-11-24 その2）taper：入り抜き（線のはしを細く＋タッチペンの筆圧）／gap：すき間をとじるぬりつぶし／prevTool：スポイトの前の道具
const rk={taper:false,gap:true,   // 入り抜きは 2026-11-30 ユーザー「ペンの書きごこちを前のに」で最初はOFF（前の、どこも同じ太さの線）。せっていのボタンでONにできる
prevTool:'pen',w:10,mat:'',under:false,palTab:'v',sel:null,selOp:null,actions:[],redo:[],cur:null,tool:'pen',col:'#2b2b2b',size:2,t0:null,base:null,bctx:null,pad:null,pctx:null,raf:0,busy:false,model:null,tpl:-1,sm:1,mirror:false,snap:true,gid:0,snapT:0,kind:'m'};   // snap: ととのえ（線のさいごで指を止めると形をととのえる）   // kind: 作るカード m=モンスター t=タクティクス
const RK_SHAPES={line:1,circle:1,rect:1,tri:1,star:1,heart:1};
const RK_SMK=[1,.45,.25];   // 手ぶれ補正：指の位置にどれだけ近づくか（小さいほどなめらか）
function rkInit(){if(rk.base)return;rk.base=document.createElement('canvas');rk.base.width=rk.base.height=512;rk.bctx=rk.base.getContext('2d',{willReadFrequently:true})}
// いま見えている線とぬりつぶし（線けしで消したものと、消した記録をのぞく）。
// t='xf'（えらんで動かした記録：refs と行列 m）があれば、動かしたあとの写し（src にもとの記録）を返す。鑑定・線けしもこの形を使う
function rkLive(){
  const hid=new Set(),M=new Map();
  for(const a of rk.actions){if(a.t==='hide')a.refs.forEach(x=>hid.add(x));else if(a.t==='xf')for(const r of a.refs)M.set(r,M.has(r)?rkMatMul(a.m,M.get(r)):a.m)}
  return rk.actions.filter(a=>a.t!=='hide'&&a.t!=='xf'&&!hid.has(a)).map(a=>M.has(a)?rkXfAct(a,M.get(a)):a);
}
// 行列 [a,b,c,d,e,f]：x'=a x+c y+e, y'=b x+d y+f。rkMatMul(m2,m1)＝m1 のあとに m2
const rkMatMul=(m2,m1)=>[m2[0]*m1[0]+m2[2]*m1[1],m2[1]*m1[0]+m2[3]*m1[1],m2[0]*m1[2]+m2[2]*m1[3],m2[1]*m1[2]+m2[3]*m1[3],m2[0]*m1[4]+m2[2]*m1[5]+m2[4],m2[1]*m1[4]+m2[3]*m1[5]+m2[5]];
const rkMatPt=(m,x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
function rkXfAct(a,m){
  const o=Object.assign({},a,{src:a}),k=Math.sqrt(Math.abs(m[0]*m[3]-m[1]*m[2]));
  if(a.p)o.p=a.p.map(q=>{const r=rkMatPt(m,q.x,q.y),z={x:Math.round(r.x*10)/10,y:Math.round(r.y*10)/10,t:q.t};if(q.pr!=null)z.pr=q.pr;return z});
  if(a.t==='fill'){const r=rkMatPt(m,a.x,a.y);o.x=Math.round(rkClamp(r.x,0,511));o.y=Math.round(rkClamp(r.y,0,511))}
  if(a.w)o.w=a.w*k;
  return o;
}
function rkStroke(ctx,a){
  const p=a.p;if(!p.length)return;
  // u：線の下にぬる（もうかいてある所の後ろにかく）／m：質感（金・ラメ…。paint.js）
  ctx.save();ctx.globalCompositeOperation=a.er?'destination-out':a.u?'destination-over':'source-over';
  ctx.strokeStyle=ctx.fillStyle=a.er?'#000':a.m&&RK_MAT[a.m]?rkMatPattern(ctx,a.m):a.c;ctx.lineWidth=a.w;ctx.lineCap='round';ctx.lineJoin='round';
  // tp：入り抜き。点ごとの太さで短い線をつないでかく
  //     点と点のあいだは曲線（カトマル・ロム）で2画素ごとに区切り、太さも少しずつ変える（点がまばらでもでこぼこしない）
  if(a.tp&&!a.er&&!a.poly&&p.length>=3){
    const f=rkTaperF(a),n=p.length;let px=p[0].x,py=p[0].y;
    for(let i=1;i<n;i++){
      const P0=p[Math.max(0,i-2)],P1=p[i-1],P2=p[i],P3=p[Math.min(n-1,i+1)],len=Math.hypot(P2.x-P1.x,P2.y-P1.y),st=Math.max(1,Math.ceil(len/2));
      for(let s=1;s<=st;s++){
        const t=s/st,t2=t*t,t3=t2*t,cr=(a0,a1,a2,a3)=>.5*(2*a1+(-a0+a2)*t+(2*a0-5*a1+4*a2-a3)*t2+(-a0+3*a1-3*a2+a3)*t3);
        const x=cr(P0.x,P1.x,P2.x,P3.x),y=cr(P0.y,P1.y,P2.y,P3.y);
        ctx.lineWidth=Math.max(.6,a.w*(f[i-1]+(f[i]-f[i-1])*t));ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x,y);ctx.stroke();px=x;py=y;
      }
    }
    ctx.restore();return;
  }
  ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
  if(p.length<3){const q=p[p.length-1];if(p.length===1||Math.hypot(q.x-p[0].x,q.y-p[0].y)<.5){ctx.arc(p[0].x,p[0].y,a.w/2,0,Math.PI*2);ctx.fill()}else{ctx.lineTo(q.x,q.y);ctx.stroke()}}
  else if(a.poly){for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.stroke()}
  else{for(let i=1;i<p.length-1;i++)ctx.quadraticCurveTo(p[i].x,p[i].y,(p[i].x+p[i+1].x)/2,(p[i].y+p[i+1].y)/2);const q=p[p.length-1];ctx.lineTo(q.x,q.y);ctx.stroke()}
  ctx.restore();
}
// 入り抜きの太さ（0〜1.3 倍）：線のはしから L0 までを細く。タッチペンの筆圧（q.pr）があればかける
function rkTaperF(a){
  const p=a.p,n=p.length,cum=[0];for(let i=1;i<n;i++)cum[i]=cum[i-1]+Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);
  const L=cum[n-1],L0=Math.max(10,a.w*2.2),ss=t=>{t=rkClamp(t,0,1);return t*t*(3-2*t)};
  return p.map((q,i)=>{let f=.3+.7*ss(cum[i]/L0)*ss((L-cum[i])/L0);if(q.pr!=null)f*=rkClamp(.35+.9*q.pr,.2,1.3);return f});
}
// 0/1 のしるしを4方向に1画素ふくらませる
function rkDilate(m,W,H){const n=new Uint8Array(W*H);for(let k=0;k<W*H;k++){if(!m[k])continue;n[k]=1;const px=k%W;if(px>0)n[k-1]=1;if(px<W-1)n[k+1]=1;if(k>=W)n[k-W]=1;if(k<W*(H-1))n[k+W]=1}return n}
// gp：すき間をとじる（2026-11-24）。線を gp 画素ふくらませた紙でぬる所を決めてから、gp+2 だけもどしてぬる（すき間 2×gp までは外にもれない）
function rkFill(ctx,x,y,hex,mat,gp){
  const W=512,H=512;x=rkClamp(x|0,0,W-1);y=rkClamp(y|0,0,H-1);
  const img=ctx.getImageData(0,0,W,H),d=img.data,i0=(y*W+x)*4,tr=d[i0],tg=d[i0+1],tb=d[i0+2],ta=d[i0+3];
  const fr=parseInt(hex.slice(1,3),16),fg=parseInt(hex.slice(3,5),16),fb=parseInt(hex.slice(5,7),16),clear=ta<128;
  const M=mat&&RK_MAT[mat]?mat:'';   // 質感：画素ごとにタイルの色
  const paint=(D,i,k)=>{if(M){const c=rkMatAt(M,k%W,(k/W)|0);D[i]=c[0];D[i+1]=c[1];D[i+2]=c[2]}else{D[i]=fr;D[i+1]=fg;D[i+2]=fb}};
  if(!clear&&!M&&Math.abs(tr-fr)+Math.abs(tg-fg)+Math.abs(tb-fb)<12)return;
  const match=i=>clear?d[i+3]<128:(d[i+3]>=128&&Math.abs(d[i]-tr)+Math.abs(d[i+1]-tg)+Math.abs(d[i+2]-tb)<90);
  const flood=ok=>{const mk=new Uint8Array(W*H),st=[y*W+x];while(st.length){const k=st.pop();if(mk[k]||!ok(k))continue;mk[k]=1;const px=k%W,py=(k/W)|0;if(px>0)st.push(k-1);if(px<W-1)st.push(k+1);if(py>0)st.push(k-W);if(py<H-1)st.push(k+W)}return mk};
  let grow=2,mask=null;
  if(clear&&gp>0){
    let ob=new Uint8Array(W*H);for(let k=0;k<W*H;k++)ob[k]=d[k*4+3]>=128?1:0;
    for(let i=0;i<gp;i++)ob=rkDilate(ob,W,H);
    if(!ob[y*W+x]){mask=flood(k=>!ob[k]);grow=gp+2}   // ふくらませた線の上をタップしたとき（細いすき間の中）はふつうのぬりつぶし
  }
  if(!mask)mask=flood(k=>match(k*4));
  if(clear){
    let m=mask;
    for(let pass=0;pass<grow;pass++)m=rkDilate(m,W,H);
    const layer=new ImageData(W,H),ld=layer.data;
    for(let k=0;k<W*H;k++)if(m[k]){const i=k*4;paint(ld,i,k);ld[i+3]=255}
    const tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;tmp.getContext('2d').putImageData(layer,0,0);
    ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(tmp,0,0);ctx.restore();
  }else{for(let k=0;k<W*H;k++)if(mask[k])paint(d,k*4,k);ctx.putImageData(img,0,0)}
}
// t='poly'：形の中を色でぬる（おまかせでかく絵で使う。重ねる順にぬるので、ぬりつぶしのようなすき間やにじみが出ない）
function rkPolyFill(ctx,a){const p=a.p;if(p.length<3)return;ctx.save();ctx.fillStyle=a.c;ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.closePath();ctx.fill();ctx.restore()}
function rkApply(ctx,a){if(a.t==='fill')rkFill(ctx,a.x,a.y,a.c,a.m,a.gp);else if(a.t==='poly')rkPolyFill(ctx,a);else if(a.t==='s')rkStroke(ctx,a)}
// 左右対称で写した線（紙のまん中が軸）
const rkMirrorOf=a=>Object.assign({},a,{p:a.p.map(q=>{const z={x:Math.round((512-q.x)*10)/10,y:q.y,t:q.t};if(q.pr!=null)z.pr=q.pr;return z}),mr:true});
// 方眼（紙といっしょにズームするので、キャンバスにかく）
function rkGrid(c){c.save();c.strokeStyle='rgba(60,90,120,.13)';c.lineWidth=1;c.beginPath();for(let i=1;i<20;i++){const v=Math.round(i*25.6)+.5;c.moveTo(v,0);c.lineTo(v,512);c.moveTo(0,v);c.lineTo(512,v)}c.stroke();c.restore()}
function rkPaint(){
  rk.raf=0;if(!rk.pctx)return;const c=rk.pctx;c.clearRect(0,0,512,512);rkGrid(c);rkDrawTpl(c);
  const mir=rk.mirror&&!rk.auto,cur=rk.cur,under=cur&&cur.u;
  // 線の下にぬっている途中は、かいている線を先に（もうかいた絵がその上に来る）
  const curDraw=()=>{const a=under?Object.assign({},cur,{u:0}):cur;rkStroke(c,a);if(mir)rkStroke(c,rkMirrorOf(a))};
  if(under)curDraw();
  // えらんで動かしている途中：えらばなかった部分＋動かした部分（rkSel…）
  const S=rk.sel;
  if(S&&S.tmp){c.drawImage(S.rest,0,0);c.save();c.setTransform(...S.tmp);c.drawImage(S.lay,0,0);c.restore()}
  else c.drawImage(rk.base,0,0);
  // 左右対称の線と、写した側の下書き（おまかせでかいているあいだは出さない）
  if(mir){c.save();c.strokeStyle='rgba(47,111,196,.45)';c.lineWidth=2;c.setLineDash([10,8]);c.beginPath();c.moveTo(256,0);c.lineTo(256,512);c.stroke();c.restore()}
  if(cur&&!under)curDraw();
  rkSelDraw(c);
  // スリーブ：カードの形（SL_BOX、sleeve.js）の外をうすく、ふちを点線で（絵には入らない）
  if(rk.kind==='s'&&typeof SL_BOX!=='undefined'){const B=SL_BOX;c.save();c.fillStyle='rgba(60,50,40,.28)';c.fillRect(0,0,B.x,512);c.fillRect(B.x+B.w,0,512-B.x-B.w,512);
    c.strokeStyle='rgba(47,111,196,.8)';c.lineWidth=3;c.setLineDash([12,8]);c.strokeRect(B.x+1.5,B.y+1.5,B.w-3,B.h-3);c.restore()}
}
function rkSchedule(){if(!rk.raf)rk.raf=requestAnimationFrame(rkPaint)}
function rkRebuild(){rk.bctx.clearRect(0,0,512,512);for(const a of rkLive())rkApply(rk.bctx,a);rkPaint()}

/* ---- えらんで動かす（2026-11-24）----
   道具「えらぶ」で四角く囲むと、その中の線・ぬり（点の6割以上が中にあるもの）をえらぶ。
   中をひっぱる＝動かす、右下の丸＝大きさ、上の丸＝回す。はなすと t='xf' の記録（refs＋行列）になる（もどす・やりなおすもできる）。
   動かしている途中は、えらばなかった部分（rest）と、えらんだ部分の絵（lay）を重ねて見せる */
const RK_ROT_OFF=34;   // 回す丸の、枠の上からの距離（紙の単位）
function rkSelClear(){const had=!!rk.sel||!!rk.selOp;rk.sel=null;rk.selOp=null;if(had){rkSchedule();rkToolsUI()}}
function rkSelPick(refs){
  if(!refs.length){rkSelClear();return}
  const set=new Set(refs),mk=()=>{const v=document.createElement('canvas');v.width=v.height=512;return v};
  const rest=mk(),rc=rest.getContext('2d',{willReadFrequently:true});
  for(const a of rkLive())if(!set.has(a.src||a))rkApply(rc,a);
  const lay=mk(),lc=lay.getContext('2d'),F=rk.bctx.getImageData(0,0,512,512).data,R=rc.getImageData(0,0,512,512).data,L=lc.createImageData(512,512);
  let x0=512,y0=512,x1=-1,y1=-1;
  for(let k=0;k<512*512;k++){const i=k*4;
    if(F[i]!==R[i]||F[i+1]!==R[i+1]||F[i+2]!==R[i+2]||F[i+3]!==R[i+3]){L.data[i]=F[i];L.data[i+1]=F[i+1];L.data[i+2]=F[i+2];L.data[i+3]=F[i+3];
      if(F[i+3]){const x=k%512,y=(k/512)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}}
  if(x1<0){rkSelClear();return}   // 見えている部分がない
  lc.putImageData(L,0,0);
  rk.sel={refs,rest,lay,box:{x0,y0,x1:x1+1,y1:y1+1},tmp:null};rkSchedule();rkToolsUI();
}
function rkSelRect(a,b){
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),inn=q=>q.x>=x0&&q.x<=x1&&q.y>=y0&&q.y<=y1,refs=[];
  for(const o of rkLive()){let ok=false;if(o.t==='fill')ok=inn(o);else if(o.p&&o.p.length)ok=o.p.filter(inn).length>=o.p.length*.6;if(ok)refs.push(o.src||o)}
  rkSelPick(refs);
}
function rkSelAll(){if(rk.busy)return;rk.tool='sel';rkSelPick(rkLive().map(o=>o.src||o));snd('pick')}
function rkSelDown(p){
  const S=rk.sel,hr=30/((rk.zoom&&rk.zoom.s)||1);
  if(S){const B=S.box,cx=(B.x0+B.x1)/2,cy=(B.y0+B.y1)/2;
    if(Math.hypot(p.x-B.x1,p.y-B.y1)<=hr){rk.selOp={k:'scale',c:{x:cx,y:cy},d0:Math.hypot(B.x1-cx,B.y1-cy)||1};return}
    if(Math.hypot(p.x-cx,p.y-(B.y0-RK_ROT_OFF))<=hr){rk.selOp={k:'rot',p0:p,c:{x:cx,y:cy}};return}
    if(p.x>=B.x0-6&&p.x<=B.x1+6&&p.y>=B.y0-6&&p.y<=B.y1+6){rk.selOp={k:'move',p0:p};return}
  }
  rk.sel=null;rk.selOp={k:'rect',a:p,b:p};rkSchedule();rkToolsUI();
}
function rkSelMove(p){
  const O=rk.selOp,S=rk.sel;if(!O)return;
  if(O.k==='rect')O.b=p;
  else if(!S)return;
  else if(O.k==='move')S.tmp=[1,0,0,1,p.x-O.p0.x,p.y-O.p0.y];
  else if(O.k==='scale'){const s=rkClamp(Math.hypot(p.x-O.c.x,p.y-O.c.y)/O.d0,.1,8);S.tmp=[s,0,0,s,O.c.x*(1-s),O.c.y*(1-s)]}
  else if(O.k==='rot'){const a=Math.atan2(p.y-O.c.y,p.x-O.c.x)-Math.atan2(O.p0.y-O.c.y,O.p0.x-O.c.x),co=Math.cos(a),si=Math.sin(a);S.tmp=[co,si,-si,co,O.c.x-co*O.c.x+si*O.c.y,O.c.y-si*O.c.x-co*O.c.y]}
  rkSchedule();
}
function rkSelUp(){
  const O=rk.selOp;rk.selOp=null;if(!O)return;
  if(O.k==='rect'){if(Math.hypot(O.b.x-O.a.x,O.b.y-O.a.y)<6){rkSelClear();return}rkSelRect(O.a,O.b);if(rk.sel)snd('pick');rkSchedule();return}
  const S=rk.sel;if(!S||!S.tmp)return;
  const m=S.tmp;S.tmp=null;
  if(Math.abs(m[0]-1)+Math.abs(m[1])+Math.abs(m[2])+Math.abs(m[3]-1)+Math.abs(m[4])+Math.abs(m[5])<.01){rkSchedule();return}
  rkSelApply(m);
}
function rkSelApply(m){const refs=rk.sel.refs;rk.actions.push({t:'xf',refs,m});rk.redo=[];rkRebuild();rkSelPick(refs);snd('snap')}
function rkSelFlip(){const S=rk.sel;if(!S||rk.busy)return;const cx=(S.box.x0+S.box.x1)/2;rkSelApply([-1,0,0,1,2*cx,0])}
function rkSelDelete(){const S=rk.sel;if(!S||rk.busy)return;rk.actions.push({t:'hide',refs:S.refs});rk.redo=[];rk.sel=null;rkRebuild();rkToolsUI();snd('cut')}
// 枠と丸（とちゅうは動かしたあとの形で）
function rkSelDraw(c){
  const O=rk.selOp,S=rk.sel,z=(rk.zoom&&rk.zoom.s)||1;
  c.save();c.lineWidth=2.5/z;c.strokeStyle='#2f6fc4';c.setLineDash([9/z,6/z]);
  if(O&&O.k==='rect'){c.fillStyle='rgba(47,111,196,.08)';const x=Math.min(O.a.x,O.b.x),y=Math.min(O.a.y,O.b.y),w=Math.abs(O.b.x-O.a.x),h=Math.abs(O.b.y-O.a.y);c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h)}
  else if(S){
    const B=S.box,m=S.tmp||[1,0,0,1,0,0],P=(x,y)=>rkMatPt(m,x,y),cx=(B.x0+B.x1)/2;
    const q=[P(B.x0,B.y0),P(B.x1,B.y0),P(B.x1,B.y1),P(B.x0,B.y1)];
    c.beginPath();q.forEach((v,i)=>i?c.lineTo(v.x,v.y):c.moveTo(v.x,v.y));c.closePath();c.stroke();
    if(!S.tmp){   // 丸：右下＝大きさ、上＝回す
      const top=P(cx,B.y0),rot={x:cx,y:B.y0-RK_ROT_OFF};c.setLineDash([]);c.beginPath();c.moveTo(top.x,top.y);c.lineTo(rot.x,rot.y);c.stroke();
      for(const[h,ch]of[[q[2],'⤡'],[rot,'↻']]){c.fillStyle='#fffdf7';c.beginPath();c.arc(h.x,h.y,13/z,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#2f6fc4';c.font=`700 ${16/z}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(ch,h.x,h.y+1/z)}
    }
  }
  c.restore();
}

function rkClear(){rk.word='';rk.sel=null;rk.selOp=null;rk.actions=[];rk.redo=[];rk.cur=null;rk.t0=null;rk.meta=null;rk.photo=false;rk.phRec=null;rkRebuild();rkToolsUI()}   // meta：おまかせでかいた絵のなかみ（random.js）／photo：画像からかいた絵、phRec：その画像が何か（photo.js）
// 図形：押したところから今の指の位置までの箱の中に、ふつうのペンの線（点の列）として作る
function rkShapePts(kind,a,b){
  const t0=a.t,t1=Math.max(b.t,a.t+1),pts=[];
  const add=(x,y,k,n)=>pts.push({x:Math.round(x*10)/10,y:Math.round(y*10)/10,t:Math.round(t0+(t1-t0)*k/n)});
  if(kind==='line'){add(a.x,a.y,0,1);add(b.x,b.y,1,1);return pts}
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),cx=(x0+x1)/2,cy=(y0+y1)/2,rx=(x1-x0)/2,ry=(y1-y0)/2;
  const poly=c=>{c.forEach(([x,y],i)=>add(x,y,i,c.length-1));return pts};
  if(kind==='rect')return poly([[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]);
  if(kind==='tri')return poly([[cx,y0],[x1,y1],[x0,y1],[cx,y0]]);
  if(kind==='star'){const c=[];for(let i=0;i<=10;i++){const q=-Math.PI/2+i*Math.PI/5,r=i%2?.42:1;c.push([cx+Math.cos(q)*rx*r,cy+Math.sin(q)*ry*r*1.05+ry*.05])}return poly(c)}
  if(kind==='heart'){const n=48;for(let i=0;i<=n;i++){const t=Math.PI*2*i/n,x=16*Math.sin(t)**3,y=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));add(cx+x/16*rx,cy+(y+1.5)/15.5*ry,i,n)}return pts}
  const n=48;for(let i=0;i<=n;i++){const q=-Math.PI/2+i/n*Math.PI*2;add(cx+Math.cos(q)*rx,cy+Math.sin(q)*ry,i,n)}
  return pts;
}
// ととのえ：線のさいごで指を止めると、まっすぐな線・まる（だ円）にする。どちらでもなければそのまま
function rkSnapPts(p){
  if(p.length<3)return null;let L=0,x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(let i=0;i<p.length;i++){const q=p[i];if(i)L+=Math.hypot(q.x-p[i-1].x,q.y-p[i-1].y);x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y)}
  if(L<40)return null;
  const A=p[0],B=p[p.length-1],d=Math.hypot(B.x-A.x,B.y-A.y),w=x1-x0,h=y1-y0,size=Math.max(w,h);
  let dev=0;for(const q of p)dev=Math.max(dev,Math.abs((q.x-A.x)*(B.y-A.y)-(q.y-A.y)*(B.x-A.x))/(d||1));
  if(d>30&&dev<Math.max(7,d*.07))return rkShapePts('line',A,B);
  if(size>30&&d<size*.25&&L>size*2){
    const asp=w/Math.max(1,h);
    if(asp>.8&&asp<1.25){const cx=(x0+x1)/2,cy=(y0+y1)/2,r=(w+h)/4;return rkShapePts('circle',{x:cx-r,y:cy-r,t:A.t},{x:cx+r,y:cy+r,t:B.t})}
    return rkShapePts('circle',{x:x0,y:y0,t:A.t},{x:x1,y:y1,t:B.t});
  }
  return null;
}
// 指を止めたら「ととのえた形」を見せる。そのまま指を動かせば、もとの線にもどってかきつづけられる（はなしたときだけ確定）
function rkSnapNow(){
  rk.snapT=0;const a=rk.cur;if(!a||a.shape||a.er||a.snapped||!rk.snap)return;
  const s=rkSnapPts(a.p);if(!s)return;
  a.orig=a.p;a.p=s;a.snapped=true;snd('snap');rkSchedule();
}
function rkUnsnap(a){if(a&&a.snapped){a.p=a.orig;delete a.orig;a.snapped=false;rkSchedule()}}
function rkPt(e){
  const r=rk.pad.getBoundingClientRect();if(rk.t0==null)rk.t0=performance.now();
  return{x:Math.round((e.clientX-r.left)*512/r.width*10)/10,y:Math.round((e.clientY-r.top)*512/r.height*10)/10,t:Math.round(performance.now()-rk.t0)};
}
// 線とぬりつぶしを記録（左右対称のときは写した側も、同じ組の番号で）
function rkCommit(a){
  delete a.raw;delete a.snapped;delete a.anchor;delete a.orig;delete a.sv;
  const list=[a];if(rk.mirror){const g=++rk.gid;a.g=g;const m=a.t==='fill'?Object.assign({},a,{x:511-a.x,mr:true}):rkMirrorOf(a);m.g=g;list.push(m)}
  for(const x of list){rkApply(rk.bctx,x);rk.actions.push(x)}
  rk.redo=[];rkPaint();rkToolsUI();
}
function rkEnd(){
  if(rk.snapT){clearTimeout(rk.snapT);rk.snapT=0}
  sndPen(false);
  if(!rk.cur)return;const a=rk.cur;rk.cur=null;
  if(a.shape){const tiny=Math.hypot(a.last.x-a.p0.x,a.last.y-a.p0.y)<6;delete a.shape;delete a.p0;delete a.last;if(tiny){rkPaint();return}}
  else if(rk.sm&&a.raw&&!a.snapped){const q=a.p[a.p.length-1];if(Math.hypot(a.raw.x-q.x,a.raw.y-q.y)>=1.5)a.p.push(a.raw)}
  rkCommit(a);
}
// 線けし：タップしたところにいちばん近い線（上にかいたものから）を1本消す。左右対称の組はいっしょに
function rkCutAt(p){
  const live=rkLive();
  for(let i=live.length-1;i>=0;i--){
    const a=live[i];if(a.t!=='s'||a.er)continue;const tol=a.w/2+10,q=a.p;let hit=false;
    if(q.length===1)hit=Math.hypot(q[0].x-p.x,q[0].y-p.y)<=tol;
    for(let k=1;k<q.length&&!hit;k++){const A=q[k-1],B=q[k],dx=B.x-A.x,dy=B.y-A.y,L2=dx*dx+dy*dy||1,t=rkClamp(((p.x-A.x)*dx+(p.y-A.y)*dy)/L2);if(Math.hypot(A.x+dx*t-p.x,A.y+dy*t-p.y)<=tol)hit=true}
    // 動かした線は写し（src がもとの記録）なので、もとの記録を消す
    if(hit){const refs=(a.g?live.filter(x=>x.g===a.g):[a]).map(x=>x.src||x);rk.actions.push({t:'hide',refs});rk.redo=[];rkRebuild();rkToolsUI();snd('cut');return true}
  }
  return false;
}
/* ---- ズーム（2本指でつまむ・ホイール・＋−ボタン・うごかす道具）----
   キャンバスに CSS の transform をかけるだけ。線の座標は rkPt が見た目の大きさから計算するので、ズーム中もそのまま */
function rkZoomApply(){
  const pad=rk.pad,w=pad&&pad.parentElement;if(!w)return;const W=w.clientWidth,Z=rk.zoom;
  Z.s=rkClamp(Z.s,1,6);Z.x=rkClamp(Z.x,W-W*Z.s,0);Z.y=rkClamp(Z.y,W-W*Z.s,0);
  pad.style.transformOrigin='0 0';pad.style.transform=Z.s>1?`translate(${Z.x}px,${Z.y}px) scale(${Z.s})`:'';
  const zl=$('#dzlv');if(zl)zl.textContent=Z.s>1?'×'+Z.s.toFixed(1):'';
  const zr=$('[data-act="dzreset"]');if(zr)zr.disabled=Z.s<=1;
}
// cx,cy：紙の枠の中の位置（px）を中心に f 倍
function rkZoomAt(f,cx,cy){const Z=rk.zoom,s=rkClamp(Z.s*f,1,6),k=s/Z.s;Z.x=cx-(cx-Z.x)*k;Z.y=cy-(cy-Z.y)*k;Z.s=s;rkZoomApply()}
function rkZoomBtn(f){const w=rk.pad&&rk.pad.parentElement;if(!w)return;if(f===0){rk.zoom={s:1,x:0,y:0};rkZoomApply();return}const W=w.clientWidth;rkZoomAt(f,W/2,W/2)}
function mountDraw(){
  rkInit();const pad=$('#pad');if(!pad)return;
  rk.pad=pad;rk.pctx=pad.getContext('2d');rk.zoom={s:1,x:0,y:0};rkPaint();rkToolsUI();rkZoomApply();
  const box=pad.parentElement,ptrs=new Map();let pinch=null,pan=null,hold=false;
  const local=e=>{const r=box.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
  const cancelCur=()=>{if(rk.snapT){clearTimeout(rk.snapT);rk.snapT=0}sndPen(false);if(rk.cur){rk.cur=null;rkPaint()}};
  box.addEventListener('wheel',e=>{if(rk.busy)return;e.preventDefault();const p=local(e);rkZoomAt(e.deltaY<0?1.15:1/1.15,p.x,p.y)},{passive:false});
  pad.onpointerdown=e=>{
    if(e.button>0||rk.busy)return;e.preventDefault();
    ptrs.set(e.pointerId,local(e));try{pad.setPointerCapture(e.pointerId)}catch(_){}
    // 2本目の指：かきかけの線はやめて、つまんでズーム・移動
    if(ptrs.size===2){cancelCur();pan=null;if(rk.selOp){rk.selOp=null;if(rk.sel)rk.sel.tmp=null;rkSchedule()}const[a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,m:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};hold=true;return}
    if(ptrs.size>2||hold)return;
    if(rk.tool==='hand'){pan=local(e);return}
    const p=rkPt(e);
    if(rk.tool==='sel'){rkSelDown(p);return}
    if(rk.tool==='pick'){rkPickAt(p);return}   // スポイト
    if(rk.tool==='fill'){const f={t:'fill',x:Math.round(p.x),y:Math.round(p.y),c:rk.col,ts:p.t};if(rk.mat)f.m=rk.mat;if(rk.gap)f.gp=3;rkCommit(f);snd('fill');return}
    if(rk.tool==='cut'){rkCutAt(p);return}
    const er=rk.tool==='eraser';
    if(e.pointerType==='pen'&&e.pressure>0)p.pr=Math.round(e.pressure*100)/100;   // タッチペンの筆圧
    rk.cur={t:'s',er,c:rk.col,w:rk.w*(er?1.8:1),p:[p],anchor:p};
    if(!er&&rk.mat)rk.cur.m=rk.mat;if(!er&&rk.under)rk.cur.u=1;   // 質感・線の下にぬる
    if(!er&&rk.taper&&!RK_SHAPES[rk.tool])rk.cur.tp=1;            // 入り抜き（図形はなし）
    if(RK_SHAPES[rk.tool]){rk.cur.shape=rk.tool;rk.cur.p0=p;rk.cur.last=p;if(rk.tool!=='circle'&&rk.tool!=='heart')rk.cur.poly=true}
    rk.cur.sv={x:e.clientX,y:e.clientY,t:performance.now()};sndPen(true,rk.cur.er?'eraser':'pen',.25);   // かきはじめの「かきかき」
    rkSchedule();
  };
  pad.onpointermove=e=>{
    if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,local(e));
    if(pinch&&ptrs.size>=2){
      const[a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,m={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      rk.zoom.x+=m.x-pinch.m.x;rk.zoom.y+=m.y-pinch.m.y;rkZoomAt(d/pinch.d,m.x,m.y);pinch={d,m};return;
    }
    if(pan){const q=local(e);rk.zoom.x+=q.x-pan.x;rk.zoom.y+=q.y-pan.y;pan=q;rkZoomApply();return}
    if(rk.selOp){rkSelMove(rkPt(e));return}
    if(!rk.cur)return;
    // 指の速さで「かきかき」の大きさと高さを変える
    {const v=rk.cur.sv,now=performance.now(),dt=Math.max(8,now-v.t),sp=Math.hypot(e.clientX-v.x,e.clientY-v.y)/dt;if(now-v.t>=30){sndPen(true,rk.cur.er?'eraser':'pen',Math.min(1,sp/1.4));rk.cur.sv={x:e.clientX,y:e.clientY,t:now}}}
    // ととのえた形を見せているときに指が動いたら、もとの線にもどす
    if(rk.cur.snapped){const raw=rkPt(e),an=rk.cur.anchor;if(Math.hypot(raw.x-an.x,raw.y-an.y)<=6)return;rkUnsnap(rk.cur)}
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    if(rk.cur.shape){const p=rkPt(evs.length?evs[evs.length-1]:e);rk.cur.last=p;rk.cur.p=rkShapePts(rk.cur.shape,rk.cur.p0,p);rkSchedule();return}
    for(const ev of(evs.length?evs:[e])){
      let p=rkPt(ev);const q=rk.cur.p[rk.cur.p.length-1];
      // 手ぶれ補正：指の位置に少しずつ近づける（線がなめらかになる）
      if(rk.sm){rk.cur.raw=p;const k=RK_SMK[rk.sm];p={x:Math.round((q.x+(p.x-q.x)*k)*10)/10,y:Math.round((q.y+(p.y-q.y)*k)*10)/10,t:p.t}}
      if(ev.pointerType==='pen'&&ev.pressure>0)p.pr=Math.round(ev.pressure*100)/100;
      if(Math.hypot(p.x-q.x,p.y-q.y)>=1.5)rk.cur.p.push(p);
    }
    // 指が止まったら少し待って「ととのえ」（動いているあいだは待ち直す）
    if(!rk.cur.er){const raw=rkPt(e),an=rk.cur.anchor;if(Math.hypot(raw.x-an.x,raw.y-an.y)>4){rk.cur.anchor=raw;if(rk.snapT)clearTimeout(rk.snapT);rk.snapT=setTimeout(rkSnapNow,500)}}
    rkSchedule();
  };
  // 指をはなす：つまんでいたときは、ぜんぶの指がはなれるまで線をかかない
  const up=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(!ptrs.size){hold=false;pan=null}if(!hold&&!pan){if(rk.selOp)rkSelUp();else rkEnd()}};
  pad.onpointerup=pad.onpointercancel=up;pad.onlostpointercapture=e=>{if(ptrs.has(e.pointerId))up(e)};
  const ci=$('#dcustom');if(ci)ci.oninput=e=>rkSetColor(e.target.value);
  const wi=$('#dwidth');if(wi)wi.oninput=e=>{rk.w=+e.target.value;rkToolsUI()};   // 太さのスライダー
  rkRecentUI();
}
/* ---- カラーパレット ---- */
function rkHex(h,s,l){s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return'#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')}
// 色相12×明るさ4段＋灰色・茶色・はだ色（白は紙と同じで見えないので入れない）
const RK_PAL=[[80,30],[82,47],[85,63],[80,80]].map(([s,l])=>Array.from({length:12},(_,i)=>rkHex(i*30,s,l)));
RK_PAL.push(['#1e1e1e','#2b2b2b','#4a4c50','#6b6e73','#8d939a','#b3b7bc','#d5d8dc','#5e3a1a','#8b5a2b','#c08040','#f2c69c','#fde3c8']);
const RK_RECENT_KEY='tr_recentcol',RK_WIDE='(min-width:900px) and (min-aspect-ratio:5/4)';   // RK_WIDE：道具を紙の横にならべる広い画面（09_drawcard.css と同じ条件）
function rkRecent(){try{const a=JSON.parse(localStorage.getItem(RK_RECENT_KEY)||'[]');return Array.isArray(a)?a.filter(c=>/^#[0-9a-f]{6}$/i.test(c)).slice(0,8):[]}catch(e){return[]}}
// スポイト：タップした所の色をペンの色にして、前の道具にもどる（何もかいていない所は何もしない）
function rkPickAt(p){
  const x=rkClamp(Math.round(p.x),0,511),y=rkClamp(Math.round(p.y),0,511),d=rk.bctx.getImageData(x,y,1,1).data;
  if(d[3]<40){snd('tap');return}
  const hex='#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('');
  rk.tool=rk.prevTool||'pen';rkSetColor(hex);
}
// 質感（金・ラメ…。paint.js）をえらぶ。記録の色 a.c には近いふつうの色が入る
function rkSetMat(id){if(!RK_MAT[id])return;rk.mat=id;rk.col=RK_MAT[id].c;if(rk.tool==='eraser'||rk.tool==='cut'||rk.tool==='sel'||rk.tool==='hand')rk.tool='pen';else if(rk.tool==='pick')rk.tool=rk.prevTool||'pen';rkSelClear();snd('pick');rkToolsUI()}
function rkSetColor(c){
  rk.mat='';rk.col=c.toLowerCase();if(rk.tool==='eraser'||rk.tool==='cut'||rk.tool==='sel'||rk.tool==='hand')rk.tool='pen';else if(rk.tool==='pick')rk.tool=rk.prevTool||'pen';rkSelClear();snd('pick');
  const r=[rk.col,...rkRecent().filter(x=>x!==rk.col)].slice(0,8);try{localStorage.setItem(RK_RECENT_KEY,JSON.stringify(r))}catch(e){}
  rkRecentUI();rkToolsUI();
}
function rkRecentUI(){const el=$('#precent');if(!el)return;const r=rkRecent();el.innerHTML=r.length?r.map(c=>`<button class="sw" data-act="dcolor" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join(''):'<span class="sub">まだありません</span>';rkToolsUI()}
// 紙の下に出す、いまの道具のひとこと
const RK_THINT={pen:'線のさいごで指をとめて はなすと形がととのう・2本指でつまむと大きくなる',fill:'とじた形の中をタップしてぬる',erase:'けしゴムでこする／「線を1本けす」はタップした線をまるごと消す',
  shape:'紙の上でひっぱると、その大きさで形がかける',sel:'四角くかこんでえらぶ。中をひっぱる＝動かす、右下の丸＝大きさ、上の丸＝回す',pick:'絵の中の色をタップすると、その色になる',hand:'ひっぱって、大きくした紙をうごかす'};
function rkToolsUI(){
  const penOn=rk.tool!=='eraser'&&rk.tool!=='cut'&&rk.tool!=='sel'&&rk.tool!=='hand'&&rk.tool!=='pick';
  // （2026-11-24 ボタンの整理）道具のまとまり・いまの道具のオプションだけ出す・せってい・ひとことの説明
  const grp=RK_SHAPES[rk.tool]?'shape':rk.tool==='eraser'||rk.tool==='cut'?'erase':rk.tool,keys=new Set([grp,rk.tool]);
  document.querySelectorAll('.tb[data-g]').forEach(b=>b.classList.toggle('on',b.dataset.g===grp||(b.dataset.g==='set'&&!!rk.setOpen)));
  document.querySelectorAll('.dopt [data-for]').forEach(el=>{el.hidden=!el.dataset.for.split(' ').some(k=>keys.has(k))});
  const ds=$('#dset');if(ds)ds.hidden=!rk.setOpen;
  const hi=$('#dhint');if(hi)hi.textContent=RK_THINT[grp]||'';
  const tp=$('[data-act="dtaper"]');if(tp)tp.classList.toggle('on',rk.taper);
  const gb=$('[data-act="dgap"]');if(gb)gb.classList.toggle('on',rk.gap);
  document.querySelectorAll('[data-act="dcolor"]').forEach(b=>b.classList.toggle('on',b.dataset.c===rk.col&&!rk.mat&&penOn));
  document.querySelectorAll('[data-act="dmat"]').forEach(b=>b.classList.toggle('on',b.dataset.m===rk.mat&&penOn));
  const cc=$('.curc');if(cc){cc.style.setProperty('--cc',rk.col);cc.style.setProperty('--ci',rk.mat?`url(${rkMatTile(rk.mat).url})`:'none');cc.classList.toggle('dim',!penOn)}
  // パレットのタブ・いまの色のこさ・太さ・線の下にぬる・えらぶ
  document.querySelectorAll('[data-act="dptab"]').forEach(b=>b.classList.toggle('on',b.dataset.t===rk.palTab));
  document.querySelectorAll('.palg[data-tab]').forEach(g=>{g.hidden=g.dataset.tab!==rk.palTab});
  const sh=$('#pshade');if(sh){sh.hidden=!!rk.mat;if(!rk.mat){const L=rkShades(rk.col);sh.querySelector('.palrc').innerHTML=L.map((c,i)=>`<button class="sw ${i===2?'cur':''}" data-act="dcolor" data-c="${c}" style="background:${c}" aria-label="${['こく','少しこく','いまの色','少しうすく','うすく'][i]}"></button>`).join('')}}
  const wi=$('#dwidth');if(wi&&+wi.value!==rk.w)wi.value=rk.w;
  const wl=$('#dwlab');if(wl)wl.textContent=rk.w;
  const wd=$('#dwdot');if(wd){const s=Math.min(30,rk.w);wd.style.width=wd.style.height=s+'px';wd.style.setProperty('--cc',rk.col);wd.style.setProperty('--ci',rk.mat?`url(${rkMatTile(rk.mat).url})`:'none')}
  const un=$('[data-act="dunder"]');if(un)un.classList.toggle('on',rk.under);
  document.querySelectorAll('[data-sel]').forEach(b=>{b.disabled=!rk.sel||rk.busy});
  const ci=$('#dcustom');if(ci&&ci.value!==rk.col)ci.value=rk.col;
  document.querySelectorAll('[data-act="dtool"]').forEach(b=>b.classList.toggle('on',b.dataset.t===rk.tool));
  if(rk.pad)rk.pad.style.cursor=rk.tool==='hand'?'grab':rk.tool==='pick'?'copy':'crosshair';
  const rb=$('[data-act="drandom"]');if(rb)rb.disabled=rk.busy;
  const ph=$('[data-act="dphoto"]');if(ph&&typeof rkPhLeft==='function'){const n=rkPhLeft();ph.disabled=rk.busy;const sm=ph.querySelector('small');if(sm)sm.textContent=n<=0&&rkPhCanBonus()?'Xに投稿で +'+RK_PH_BONUS+'回':'きょう あと'+n+'回';ph.classList.toggle('dim',n<=0)}   // photo.js（使い切ったら、Xに投稿でふえることを出す）
  document.querySelectorAll('[data-act="dsize"]').forEach(b=>b.classList.toggle('on',RK_SIZES[+b.dataset.i]===rk.w));
  const u=$('[data-act="dundo"]');if(u)u.disabled=!rk.actions.length;
  const rd=$('[data-act="dredo"]');if(rd)rd.disabled=!rk.redo.length;
  document.querySelectorAll('[data-act="dkind"]').forEach(b=>b.classList.toggle('on',b.dataset.k===rk.kind));
  const jb=$('[data-act="judge"]');if(jb&&!rk.busy)jb.textContent=rk.kind==='s'?'スリーブにする':'鑑定する';
  const sm=$('[data-act="dsmooth"]');if(sm){sm.classList.toggle('on',rk.sm>0);sm.textContent='手ぶれ補正 '+['なし','ふつう','つよい'][rk.sm]}
  const sn=$('[data-act="dsnap"]');if(sn)sn.classList.toggle('on',rk.snap);
  const mi=$('[data-act="dmirror"]');if(mi)mi.classList.toggle('on',rk.mirror);
  const tb=$('[data-act="dtpl"]');if(tb)tb.textContent=rk.tpl>=0?`おてほん：${RK_TPL[rk.tpl].n}`:'おてほん';
  const tf=$('[data-act="dtploff"]');if(tf)tf.hidden=rk.tpl<0;
}
// もどす・やりなおす（左右対称の組はいっしょに）
function rkUndo(){if(rk.busy||!rk.actions.length)return;rk.sel=null;rk.selOp=null;snd('undo');const a=rk.actions.pop();rk.redo.push(a);while(a.g&&rk.actions.length&&rk.actions[rk.actions.length-1].g===a.g)rk.redo.push(rk.actions.pop());rkRebuild();rkToolsUI()}
function rkRedo(){if(rk.busy||!rk.redo.length)return;rk.sel=null;rk.selOp=null;snd('redo');const a=rk.redo.pop();rk.actions.push(a);while(a.g&&rk.redo.length&&rk.redo[rk.redo.length-1].g===a.g)rk.actions.push(rk.redo.pop());rkRebuild();rkToolsUI()}
// おてほんをえらぶ
async function rkTplPick(){
  if(rk.busy)return;
  const v=await modal(`<h3>おてほんをえらぶ</h3><p class="sub">紙にうすく下絵が出ます。なぞってかいてね。下絵は鑑定にもカードの絵にも入りません。</p>
    <div class="tplgrid">${RK_TPL.map((t,i)=>`<button class="tplb${i===rk.tpl?' on':''}" data-mv="t${i}">${rkTplSVG(t)}<span>${t.n}</span></button>`).join('')}</div>`,
    [['おてほんなし','none'],['とじる','x','pri']]);
  if(v==='none')rk.tpl=-1;else if(v&&v[0]==='t')rk.tpl=+v.slice(1);
  rkPaint();rkToolsUI();
}
