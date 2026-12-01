'use strict';
/* ---- ホーム画面に追加（アプリにする）・ネットなしで遊ぶ（2026-12-01 ユーザー）----
   ・sw.js を登録する（https か localhost のときだけ。file:// では動かない）
   ・タイトルの下に「アプリにする」：Android・PC の Chrome はその場で追加、iPhone・iPad は 共有→ホーム画面に追加 のやり方を出す。
     もうアプリとして開いているときは出さない
   ・作ったカードが ブラウザの片づけで消えにくいように、保存をつづけてほしいとたのむ（storage.persist） */
let pwaPrompt=null;
function pwaStandalone(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
function pwaIOS(){return/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function pwaCanInstall(){return!pwaStandalone()&&location.protocol==='https:'&&(!!pwaPrompt||pwaIOS())}
if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))
  addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(e=>console.warn('[pwa]',e))});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();pwaPrompt=e;if(typeof UI!=='undefined'&&UI.screen==='title')render()});
addEventListener('appinstalled',()=>{pwaPrompt=null;if(typeof UI!=='undefined'&&UI.screen==='title')render()});
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persisted().then(p=>{if(!p)navigator.storage.persist()})}catch(e){}
async function pwaInstall(){
  if(pwaPrompt){const p=pwaPrompt;pwaPrompt=null;p.prompt();try{await p.userChoice}catch(e){}render();return}
  await modal(`<h3>ホーム画面に追加</h3>
    <ol class="pwaios"><li>下（iPad は上）の <b>共有ボタン</b>（四角から矢印が出ているマーク）をタップ</li>
    <li><b>「ホーム画面に追加」</b>をえらぶ</li><li>右上の <b>「追加」</b>をタップ</li></ol>
    <p class="sub">ホーム画面のアイコンから、アプリのように開けます。一度開いたあとは、ネットがなくても遊べます（オンライン対戦はネットが要ります）。</p>`,[['OK','x','pri']]);
}
Object.assign(ACT,{pwainst(){pwaInstall()}});
