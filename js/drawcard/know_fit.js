'use strict';
/* ---- 物の「ならでは」と新しい能力（2026-11-25 ユーザー「キャラの名づけや能力決めをふさわしいものにできるよう、あらゆるものを学習して」）----
   知識表（know_*.js）は前からある14の共鳴効果・11の必殺技しか書いていないので、あとから足した能力（すいとる・ものまね・たまご・
   かくれみ・はんげき・どの列にも…）は絵のタイプでしか選ばれなかった。ここでは、物ごとの「ならでは」（吸う・たまごをうむ・まねる…）と、
   それに合う能力・技の名前を書いておき、moves2.js で選ぶときに重みをつける（名前もその物らしくなる）。
   RK_FIT：ならでは → {res:{能力:[名前…]}, sp:{必殺技:[名前…]}}
   RK_FITOBJ：ならでは → 物（知識表のキー。@ はおまかせの体・テーマ・オリジナルの体つき）
   中身は Claude が書いた（外部データの学習ではない）。物を足したら、ここにも「ならでは」を書く */
const RK_FIT={
  suck:{res:{drain:['ちゅうちゅうすいとり','すいあげ','ちからすい']},sp:{weak:['ちからぬき','ちゅうちゅう'],weakP:['じわじわすいとり']}},
  egg:{res:{eggDeath:['たまごのおくりもの','のこしたたまご','いのちのバトン']},sp:{eggSp:['たまごをうむ','すだち','こそだて']}},
  mimic:{res:{mimic:['ものまね','まねっこ','うつしとり']},sp:{clone:['うりふたつ','コピーのじゅつ','そっくりさん']}},
  hide:{res:{shroud:['かくれみ','すがたけし','もぐりこみ','しのびあし']},sp:{bounce:['めくらまし']}},
  multiply:{sp:{clone:['ぶんしん','ふえるからだ','わかれみ']},res:{rallyAdj:['なかまがふえる']}},
  swarm:{res:{rallyAdj:['なかまのちから','むれのきずな','チームワーク']},sp:{rallyA:['ときのこえ','そうでかかれ','いっせいこうげき'],rallyB:['みんなでいっしょ','だいおうえん']}},
  counter:{res:{counterUp:['かえりうち','しっぺがえし','うちかえし']},sp:{}},
  reach:{res:{reach:['とおくまでとどく','のびるうで','ねらいさだめ']},sp:{shot:['ロングショット','とおあて'],hit:['ねらいうち']}},
  first:{res:{first:['せんせい','さきがけ','いっしゅんのいちげき','はやわざ']},sp:{}},
  rush:{res:{rush:['いちばんのり','スタートダッシュ','とびだし']},sp:{shot:['ひきにげアタック']}},
  pinch:{res:{pinch:['ふくつ','がけっぷちのちから','ねばりごし','ふみとどまり']},sp:{}},
  medic:{res:{healAdj:['てあて','いやしのて'],spHeal:['ひといき']},sp:{mend:['おうきゅうてあて','きずぐすり'],mendAll:['みんなのてあて'],revive:['いのちのいのり']}},
  revive:{sp:{revive:['よみがえり','ふっかつのいのり','もういちど']},res:{drawDeathX:['いのちのバトン']}},
  cover:{res:{cover:['みがわり','かばいだて','まもりのせなか'],drAdjX:['まもりのわ','なかまのたて']},sp:{}},
  barrier:{res:{barrier:['まもりのまく','つつみこみ','バリア']},sp:{}},
  bulk:{res:{hpX:['ぶあついからだ','スタミナ','がんじょうなからだ']},sp:{}},
  seal:{res:{hush:['しずけさ','ちんもくのにらみ'],spTax:['じゃまだて','かぎをかける']},sp:{seal:['ふういん','とじこめ','かぎをかける'],mute:['しーっ','おしずかに']}},
  jam:{res:{spTax:['じゃまだて','うるさいおと','からみつき']},sp:{mute:['かきけし'],stun:['あしどめ']}},
  scare:{res:{},sp:{stun:['いかく','にらみつけ','すくみあがらせ']}},
  curse:{res:{},sp:{weak:['しびれ','へなへな'],weakP:['のろい','ちからぬきののろい']}},
  trick:{res:{flip:['あまのじゃく','うらおもて']},sp:{swap:['まぜこぜ','いれかえのいたずら'],bounce:['おかえりなさい']}},
  flip:{res:{flip:['ひっくりかえし','うらおもて','さかさま']},sp:{swap:['ひっくりかえし']}},
  blow:{res:{},sp:{bounce:['ふきとばし','うちかえし','はきだし']}},
  prism:{res:{},sp:{prism:['にじのかけはし','いろとりどり','なないろ']}},
  wisdom:{res:{resDraw:['ひらめき','めききのめ','ものしり']},sp:{study:['さがしもの','しらべもの','よみとき']}},
  gift:{res:{drawDeathX:['おみやげ','バトンタッチ','わすれもの']},sp:{study:['おすそわけ']}},
  energy:{res:{energyStart:['わきみず','エネルギーのいずみ','はつでん'],resG:['じゅうでん']},sp:{}},
  focus:{res:{resG:['しゅうちゅう','ためこみ','せいしんとういつ']},sp:{power:['ためこうげき']}},
  hunt:{res:{killG:['かちどき','かりのよろこび','えものをしとめた']},sp:{cull:['とどめのいちげき']}},
  muscle:{res:{atkX:['ほんき','ちからこぶ']},sp:{power:['ちからため','フルパワー','ためこうげき']}},
  wreck:{res:{},sp:{destroy:['はかい','こっぱみじん','ぶっこわし'],guardSeal:['まもりやぶり','ガードくずし']}},
  erase:{res:{},sp:{destroy:['けしさるちから','まっさら'],seal:['けしけし']}},
  pierceguard:{res:{pierce:['つらぬき']},sp:{guardSeal:['まもりやぶり','あなあけ']}},
  rest:{res:{spHeal:['ひといき','いきをととのえる','ひとやすみ'],healAdj:['いやしのぬくもり','いっしょにやすもう']},sp:{}},
  cheer:{res:{rallyAdj:['おうえん','げきれい']},sp:{rallyA:['おうえんか','フレーフレー'],rallyB:['だいおうえん','みんなのちから']}},
  nourish:{res:{lifeX:['いただきます','まんぷく','えいようまんてん'],drawDeathX:['おすそわけ']},sp:{mendAll:['みんなでいただきます','ごちそうタイム']}},
  grow:{res:{lifeX:['めぶき','ひなたぼっこ'],spHeal:['こうごうせい'],hpX:['ぐんぐんのびる']},sp:{revive:['めばえ','また はえてくる']}},
  light:{res:{resDraw:['あかりでてらす','みとおし'],resG:['ともしび']},sp:{study:['てらしだす','さがしあかり']}},
  flush:{res:{},sp:{bounce:['みずにながす','ジャーッとながす']}},
  // 2026-11-25 時間（過去・現在・未来）とかみさま
  past:{res:{drawDeathX:['おもいでのかけら','むかしのきおく']},sp:{revive:['じかんをもどす','むかしがえり'],bounce:['まきもどし']}},
  future:{res:{resDraw:['みらいよみ','よちむ'],resG:['さきよみ']},sp:{study:['みらいをみる','よげん']}},
  present:{res:{first:['いまこのしゅんかん'],energyStart:['いまをいきる']},sp:{power:['いまこそ']}},
  timestop:{res:{spTax:['じかんかせぎ']},sp:{stun:['ときをとめる','じかんどめ']}},
  divine:{res:{barrier:['かごのひかり'],lifeX:['めぐみ']},sp:{mendAll:['かみのめぐみ'],revive:['よみがえりのきせき']}},
  // 2026-11-25 こころ・せかいの言葉（虚無・運命…）
  void:{res:{hush:['むのしずけさ','きょむ']},sp:{destroy:['むにかえす','しょうめつ'],seal:['きょむのふういん']}},
  fate:{res:{killG:['うんめいのいと','さだめ']},sp:{cull:['さだめのとどめ'],seal:['うんめいのくさり']}}
};
const RK_FITOBJ={};
[['suck','mosquito bat octopus spider mouth nose @bat @spider @octopus garden_hose snorkel skull'],
 ['egg','bird rooster duck swan penguin flamingo parrot owl snake crocodile frog fish sea_turtle dragon bee ant butterfly spider snail octopus shark mosquito @bird @babydragon @dragon @phoenix @snake @turtle @fish @bug @spider @snail'],
 ['mimic','parrot monkey octopus camouflage camera The_Mona_Lisa picture_frame face cell_phone @o_mask @slime @o_blob'],
 ['hide','camouflage octopus snake mouse cat bush tent submarine carrot owl nothing snail hedgehog sea_turtle crab cloud moon sleeping_bag @ghost @t_ghost @snail @turtle @o_mask'],
 ['multiply','animal_migration ant bee peas grapes blueberry blackberry peanut rabbit mushroom cloud rain snowflake @slime @o_blob @jelly @mushroom'],
 ['swarm','animal_migration ant bee fish sheep zebra dolphin penguin peas grapes school_bus bus soccer_ball basketball baseball lion dog'],
 ['counter','hedgehog cactus scorpion pineapple crab boomerang tennis_racquet baseball_bat hockey_stick kangaroo bee rhinoceros @o_spiky see_saw'],
 ['reach','giraffe elephant crane ladder octopus frog binoculars arrow boomerang rifle cannon satellite satellite_dish lighthouse flashlight megaphone telephone cell_phone radio garden_hose golf_club fire_hydrant @archer'],
 ['first','snake shark scorpion lightning arrow rifle sword knife cat matches camera @archer @sword owl'],
 ['rush','race_car motorbike horse rabbit kangaroo firetruck ambulance police_car roller_coaster skateboard rollerskates snowboard speedboat train space_shuttle airplane toaster lightning tornado @o_wisp'],
 ['pinch','knee cactus grass camel ant sea_turtle candle person_walking anvil onion snowman @phoenix'],
 ['medic','hospital bandage syringe stethoscope ambulance angel heart stitches toothbrush toothpaste'],
 ['revive','angel church tree @phoenix skeleton candle bell santa_claus flower grass mushroom @tree'],
 ['cover','umbrella castle house tent fence The_Great_Wall_of_China dog elephant kangaroo police_car firetruck aircraft_carrier door helmet jacket bear sea_turtle crab lobster @knight @golem @turtle'],
 ['barrier','umbrella helmet washing_machine envelope present sleeping_bag snowflake cooler castle The_Great_Wall_of_China angel eyeglasses @robot @o_gear'],
 ['bulk','elephant whale cow bear mountain tree The_Great_Wall_of_China pumpkin watermelon sea_turtle camel rhinoceros bulldozer truck couch skyscraper aircraft_carrier @golem @o_golem'],
 ['seal','key jail envelope stapler paper_clip belt eraser nothing stop_sign cross pillow bed snowflake spider moon'],
 ['jam','spider octopus cloud raccoon monkey mosquito alarm_clock traffic_light stop_sign megaphone loudspeaker fence'],
 ['scare','lion tiger bear dragon snake spider scorpion skull skeleton megaphone alarm_clock loudspeaker lightning police_car stop_sign cannon drums shark crocodile @ghost @dragon'],
 ['curse','skull skeleton mosquito onion snake scorpion spider bee mushroom bat The_Mona_Lisa @ghost @t_ghost'],
 ['trick','monkey raccoon cat octopus infinity The_Mona_Lisa flying_saucer remote_control squiggle zigzag @o_mask @mage'],
 ['flip','hourglass see_saw frying_pan money swing_set pretzel'],
 ['blow','fan ceiling_fan tornado hurricane baseball_bat tennis_racquet golf_club broom boomerang hockey_stick elephant'],
 ['prism','rainbow diamond crayon paint_can marker paintbrush chandelier butterfly flower @o_prism @t_star'],
 ['wisdom','book bookshelf brain owl computer laptop calculator spreadsheet microscope binoculars map compass eyeglasses eye light_bulb passport television head ear @mage'],
 ['gift','present purse money squirrel santa_claus mailbox postcard envelope backpack suitcase basket birthday_cake pig dog'],
 ['energy','power_outlet sun river pond lightning windmill coffee_cup stove fireplace hot_tub sink garden_hose fire_hydrant'],
 ['focus','yoga brain owl cat hourglass clock wristwatch camel squirrel piano'],
 ['hunt','lion tiger shark crocodile owl spider snake cat bat @dragon sword axe'],
 ['muscle','dumbbell arm broccoli steak hamburger bear kangaroo elephant rhinoceros hammer axe anvil cannon'],
 ['wreck','bulldozer crane hammer axe cannon tornado hurricane lightning dragon saw drill @dragon'],
 ['erase','eraser nothing'],
 ['pierceguard','drill nail rhinoceros saw scissors key arrow'],
 ['rest','yoga teapot coffee_cup mug hot_tub bathtub bench person_sitting sleeping_bag pillow bed couch fireplace sweater teddy-bear snail'],
 ['cheer','megaphone drums trumpet music microphone crown santa_claus birthday_cake guitar bell harp clarinet trombone cello violin saxophone stereo wine_glass smiley_face check bowtie bracelet necklace The_Eiffel_Tower @chibi'],
 // 2026-11-25 のこりの物
 ['nourish','strawberry apple pear banana tomato potato lollipop cake cookie donut ice_cream popsicle hot_dog sandwich pizza bread spoon cup bowl fork panda'],
 ['grow','house_plant palm_tree garden asparagus string_bean vase potato @pot @t_plant @worm'],
 ['light','campfire streetlight lantern floor_lamp star lighter'],
 ['flush','toilet waterslide'],
 ['rest','panda feather chair table comb harp parachute hot_air_balloon cruise_ship smiley_face @cloud @t_fluffy @t_water'],
 ['hide','leaf potato beach @worm @cloud underwear'],
 ['multiply','potato strawberry @worm'],
 ['reach','asparagus string_bean finger line The_Eiffel_Tower helicopter fork'],
 ['rush','car bicycle wheel shoe leg toe hockey_puck pool diving_board flip_flops @quad @t_elec'],
 ['first','lighter female triangle toe'],
 ['medic','helicopter dishwasher'],
 ['cover','bridge barn @crab @t_rock'],
 ['barrier','circle hexagon underwear feather parachute hot_air_balloon @t_fluffy'],
 ['bulk','blimp pickup_truck tractor ocean square cruise_ship @t_rock'],
 ['muscle','pliers tractor pickup_truck male hand @t_fire'],
 ['counter','elbow @crab'],
 ['pinch','foot stairs'],
 ['pierceguard','screwdriver tooth triangle fork shovel'],
 ['hunt','tooth @shark'],
 ['first','@shark'],
 ['swarm','van bus bridge cookie bracelet'],
 ['gift','dresser bucket wheelbarrow rake barn calendar'],
 ['wisdom','beard goatee moustache keyboard pencil calendar @headbody'],
 ['focus','stairs wine_bottle calendar'],
 ['seal','headphones octagon'],
 ['energy','oven microwave ocean @t_elec'],
 ['trick','banana hat microwave mermaid @o_doodle'],
 ['mimic','pencil lipstick mermaid @o_doodle'],
 ['prism','necklace lipstick star bottlecap'],
 ['blow','sailboat canoe'],
 ['wreck','@t_dragon'],
 ['scare','@t_dragon'],
 ['cheer','shorts t-shirt sock pants'],
 ['timestop','clock alarm_clock hourglass wristwatch'],['multiply','infinity'],['revive','infinity'],['energy','infinity'],['past','hourglass calendar'],['future','calendar'],['divine','angel church']
].forEach(([t,s])=>s.split(' ').forEach(k=>(RK_FITOBJ[k]=RK_FITOBJ[k]||[]).push(t)));
// 絵（w）に合う「ならでは」の能力。返り値 {res:{能力:{v,n:[名前]}}, sp:{…}}。w.K の重み（似ている物は小さい）をそのまま使う
function rkFitOf(w){
  const out={res:{},sp:{}};
  for(const{k,w:wt}of w.K||[]){
    if(!k)continue;
    for(const t of RK_FITOBJ[k.key]||[]){const F=RK_FIT[t];
      for(const f of['res','sp'])for(const id in F[f]){const o=out[f][id]||(out[f][id]={v:0,n:[]});o.v=Math.max(o.v,wt);for(const n of F[f][id])if(!o.n.includes(n))o.n.push(n)}}
  }
  return out;
}
// 名前の頭：えらばれた能力が「ならでは」から来たとき、名前にもその音を少しまぜる（すいとる蚊→スイ〇〇、ものまねのオウム→マネ〇〇）
const RK_FITHEAD={suck:['チュー','スイ'],egg:['タマ','ヒヨ'],mimic:['マネ','コピ'],hide:['カクレ','シノ'],multiply:['フエ','ワラ'],swarm:['ムレ','ワイ'],counter:['カエシ','ハネ'],
  reach:['ノビ','ナガ'],first:['サキ','ハヤ'],rush:['ダッ','ビュン'],pinch:['ネバ','フンバ'],medic:['ナオ','イヤ'],revive:['ヨミ','メザメ'],cover:['マモ','カバ'],barrier:['バリ','マク'],
  bulk:['ドッシ','オオ'],seal:['フウ','トジ'],jam:['ジャマ','モヤ'],scare:['コワ','ガオ'],curse:['ノロ','ヘナ'],trick:['イタ','ドロン'],flip:['クル','サカ'],blow:['フキ','ビュウ'],
  prism:['ニジ','イロ'],wisdom:['モノシ','ハカ'],gift:['オミ','プレ'],energy:['ワキ','チャジ'],focus:['ジッ','シュウ'],hunt:['カリ','エモ'],muscle:['ムキ','リキ'],wreck:['ブチ','ドカ'],
  erase:['ケシ','マッサ'],past:['ムカシ','モドリ'],future:['ミライ','サキ'],present:['イマ','トキ'],timestop:['トキトメ','ピタ'],divine:['カミ','セイ'],void:['ム','キョム'],fate:['サダメ','ウン'],pierceguard:['ツラ','ウガ'],rest:['ホッ','ヌク'],cheer:['フレ','ワイ'],nourish:['モグ','パク'],grow:['メブ','スク'],light:['テラ','ピカ'],flush:['ジャー','ナガ']};
// この絵の「ならでは」のうち、能力 id につながるもの
function rkFitNat(w,id){const out=[];if(!id)return out;
  for(const{k}of w.K||[]){if(!k)continue;for(const t of RK_FITOBJ[k.key]||[]){const F=RK_FIT[t];if((F.res&&F.res[id])||(F.sp&&F.sp[id]))if(!out.includes(t))out.push(t)}}
  return out}