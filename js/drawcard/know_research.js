'use strict';
/* ---- ネットで調べてわかった「ならでは」（2026-11-25 ユーザー「ネットなどで調べて名付けや能力決めをできるように」）----
   Claude が、ゲームが知っている物（読みとれる376種類＋図鑑476種類）のウィキペディアの記事のはじめの部分（英語版・日本語版）を
   取りよせ（840件）、毒・夜行性・擬態・群れ・卵・再生・冬眠・時速・殻・棘・角・捕食・知能・発光…などのことばから性質の候補を出した。
   ことばだけで決めるとまちがいが多い（「蚊→medical（病気の話）」「お金→largest」「ユニコーン→毒（毒を消す話）」など）ので、
   197件の候補を Claude が読んで、たしかで ゲームに合うものだけ（61件）をここに入れた。記事の文はゲームには入れていない（事実だけ使う）。
   know_words.js のあとに読む（図鑑の物の「ならでは」をうわがきしないで足す） */
const RK_RESEARCH={
  // どうぶつ・むし・うみ
  elephant:'pierceguard wisdom',bear:'rest hunt',dolphin:'hunt wisdom rush',giraffe:'swarm bulk pierceguard',frog:'curse mimic hunt',bee:'suck',dog:'hunt',
  parrot:'wisdom',raccoon:'hide wisdom',octopus:'curse hunt wisdom',butterfly:'mimic',bat:'hide',whale:'hunt',crab:'barrier',snail:'barrier',lobster:'hide',
  scorpion:'hunt light barrier','w:カブトムシ':'hide','w:ハムスター':'hide','w:スカンク':'hide rest','w:ゴリラ':'swarm','w:シャチ':'wisdom','w:キンギョ':'egg',
  'w:ムカデ':'hunt','w:エイ':'counter','w:クラゲ':'hunt',
  // しぜん・うちゅう
  sun:'bulk light',star:'wreck',hurricane:'rush','w:オーロラ':'light','w:ながれぼし':'light','w:どんぐり':'barrier','w:たんぽぽ':'medic',mushroom:'medic',
  // どうぐ・きかい・からだ
  rifle:'hunt',knife:'hunt',boomerang:'hunt',basketball:'rush',hand:'reach',light_bulb:'energy light',radio:'energy',washing_machine:'energy',guitar:'energy',
  train:'energy',bandage:'cover',fire_hydrant:'cover','w:エアコン':'energy','w:こたつ':'energy',
  // でんせつ・ふしぎ・ぎょうじ
  'w:フェンリル':'future','w:エルフ':'revive','w:せんにん':'revive','w:きゅうけつき':'revive','w:からかさおばけ':'mimic','w:おばけ':'mimic','w:おおかみおとこ':'mimic',
  'w:ハロウィン':'mimic','w:トランプ':'future','w:れんきんじゅつし':'medic','w:びゃっこ':'cover','w:せいりゅう':'cover','w:モアイ':'cover','w:ユニコーン':'pierceguard'
};
for(const k in RK_RESEARCH){if(!RK_KNOW[k])continue;const L=RK_FITOBJ[k]||(RK_FITOBJ[k]=[]);for(const t of RK_RESEARCH[k].split(' '))if(RK_FIT[t]&&!L.includes(t))L.push(t)}
