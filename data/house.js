/* 守家模式的資料表。
   你站在屋子中央，背靠一面牆，要顧三個方向（rooms，由左到右）。A/D 轉身，一次只看得到一個方向。
   每個方向各有自己的怪、物件、血跡。沒看著的方向，怪照樣往你走，走到身邊就從背後打你。
   rooms：name 方向與房間名｜stage 用的場景（AR.stages 的 id）｜door：'outer'＝這扇門對外（正門、後門），是一個比窗硬的入口；'inner'＝通往屋內的房門，平常關著，只有 BOSS 會從那裡撞進來｜note＝白天畫面上的一句說明｜boss:true＝巨口從這個方向進屋（你不在那邊時牠會拆那邊的工事）｜surge＝猛攻有多少比例衝這個方向｜bias＝哪些怪特別愛走這個方向（倍率）｜fixtures＝每晚都會有的東西 [種類,u,z]：客廳的吊燈（打下來砸一片、留火）、廚房的瓦斯桶、臥室的滅火器（結冰）
   startScrap：開局的零件（加固入口要花零件）
   ent：對外入口（窗、通風口）。
        hp[等級]＝耐久｜names＝各級的名稱｜thorns[等級]＝倒刺：正在打這個入口的每隻怪每秒受到的傷害
        nail＝修補一次回復多少耐久（每級「加固強化」+nailUp）｜nailCost＝修補一次花幾個零件（0＝只花時間）
        brace＝[秒數, 倍率]：剛修補完的幾秒內，怪打這個入口的力道乘上這個倍率（不然修一下馬上又被打掉）｜nailTime 秒｜openHp＝把破口重新堵上後至少有多少耐久
        breakDps＝一隻怪每秒對入口的傷害（依怪種倍率 kindMul）｜bored＝在同一個入口打多久沒進展就改找更弱的入口
   nights：dur 秒｜rate 每 1 成本隔幾秒出一隻（越小怪越多；成本表沿用 route.waveGen.cost，夜數當作深度）
           boss：'maw' 或 'hive'｜bossHp＝BOSS 血量倍率｜dark：開局沒電
   power：max 電力｜light＝一個方向三盞燈全開時每秒耗電（每盞三分之一）｜turret[等級]＝亮燈方向的砲塔每秒再耗多少
          genMul 發電機各級的耗電倍率｜fuse 撿到保險絲回多少｜nightly 每晚回多少
   turret：各級的 [傷害, 間隔秒]；只有亮燈的方向會運作，你沒看著時也會射擊
   白天的行動點＝day.apBase＋還活著的倖存者人數
   turretHp：非 0＝砲塔是好的（壞了白天花 day.turretFix 零件修，或讓電工修）。砲塔是房間裡的實體（AR.props.turret），會被怪打壞
   devices：要電的設備，夜裡可以個別開關。drain＝開著時每秒耗電
     （感應器已經拿掉：要知道沒面對的方向的狀況，今晚要帶小孩——他會盯著別的方向並喊出來）
     fence 通電鐵網（J）：通了電的入口，打它的怪每秒受 dps 傷害、打入口的力道 ×breakMul（每個方向各自開關；drain 是每一張、開著才算）
   back：沒看著的方向。怪走到身邊後依序打：那個方向的砲塔 → 倖存者 → 你。slow＝怪走到你身邊要幾倍時間（越小越快）｜firstHit＝走到之後多久打第一下｜hitEvery＝之後每幾秒打一下
   day：白天行動點與各項價格（零件）。升級類的價格逐級倍增；perkGrow＝工坊的強化每買一個，之後的價格乘上這個倍率 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.house={
  rooms:[{name:'左 · 臥室',stage:'h_bed',door:'inner',note:'入口最少',fixtures:[['ext',0.55,0.5],['wardrobe',-0.78,0.3]]},{name:'前 · 客廳',stage:'h_living',door:'outer',doorName:'正門',note:'正門最寬：猛攻大多衝這裡；巨口也從正門進來',surge:0.7,boss:true,fixtures:[['lamp',0,0.42],['hearth',0.7,0.24]]},{name:'右 · 廚房',stage:'h_kitchen',door:'outer',doorName:'後門',note:'開局有一罐煤氣和灑水閥；拆除者與膨脹者愛走這邊',bias:{wrecker:4,bloater:2.5},fixtures:[['barrel',-0.55,0.32],['barrel',0.6,0.36],['sprinkler',0.82,0.24]],startForts:[['gastank',-0.8,0.26]]}],
  startScrap:8,
  /* 白天的訪客：第 from 夜之後，每個白天有 chance 的機率來一個（每種一局一次）。選項的內容寫在 js/house_visit.js
     merchant 流浪商人：part 一個插件的價錢、ammo 兩份子彈的價錢｜stranger 受傷的陌生人：gift 給草藥後他留下的零件、rest 讓他休息一天後留下的零件｜neighbor 鄰居：lend 借他多少零件 */
  visitors:{from:1,chance:0.5,merchant:{part:9,ammo:5,gun:30},stranger:{gift:12,rest:8},neighbor:{lend:6}},
  /* 天氣預報：第 from 夜起（從 0 算），不是 BOSS 夜或停電夜的晚上有 chance 的機率有天氣；白天的「今晚」會先告訴你 */
  weather:{from:1,chance:0.55,kinds:{fog:{name:'濃霧',desc:'遠處的怪看不清楚，等牠們走近才看得到'},moon:{name:'滿月',desc:'怪比平常快'},rain:{name:'暴雨',desc:'火熄得快一倍（汽油彈、油桶的火只燒一半時間）'}}},
  ceiling:{from:2,chance:0.6,at:[0.25,0.6]},   // 守家也有「天花板掉下一群」：第 from 夜起，每晚有 chance 的機率在夜晚進行到 at 比例之間發生一次（掉在你面對的方向）
  /* 巨口那一夜：那一夜的怪全部清完之後，安靜 wait 秒，牠才從 boss:true 的那個方向（客廳正門）進來；
     這段時間其他方向不會再有怪，你會被轉到那個方向。牠咆哮時叫來的小怪只會出現在牠所在的那個方向。 */
  bossEntry:{wait:3.5},
  /* 屍變：從第 from 夜起，躺在沒開燈的方向超過 time 秒的屍體會站起來（血量 hpFrac）。開燈或用火燒掉屍體就不會 */
  rise:{from:3,time:22,hpFrac:0.7},
  /* 每種怪從第幾夜開始出現（守家自己的表；沒列的用撤離路線的）。一夜最多來兩種新的：
     1 遊蕩者、衝刺者、爬行者｜2 爬牆者、吐酸者｜3 拆除者、膨脹者（還有屍變）｜4 巨怪（還有巨口）｜5 掩體射手、竊賊（停電）｜6 嚎叫者（還有喚屍者）｜7 巢母 */
  nightFrom:{shambler:1,runner:1,crawler:1,climber:2,spitter:2,wrecker:3,bloater:3,brute:4,sniper:5,thief:5,howler:6},
  /* 每一夜怪拆入口的速度倍率：後半段沒加固的門窗撐不了多久 */
  nightBreak:[1,1,1,1.15,1.3,1.5,1.7],
  /* 「守家 · 小鎮」模式：白天是小鎮地圖，每去一個地點花 1 個行動。ap＝每天在家裡能做幾件要花行動的事（修補全部、休息、發電機、加固強化）｜trips＝每天可以到鎮上幾個地點（不花家裡的行動）｜
     depthPerNight＝每過一夜，鎮上的戰鬥難度多多少（相當於逃離小鎮模式裡過了幾個回合）｜
     rescueAt＝每個同伴要把他所在的地點打到第幾級才救得到（開局一個都沒有；每一局三個人各在哪個戰鬥地點是隨機的）。
     同一個地點一天只能去一次 */
  townDay:{ap:1,trips:2,depthPerNight:1.5,rescueAt:{kid:1,electric:2,fixer:2}},
  /* surge＝猛攻：夜晚進行到這些比例時，一群怪同時衝上來；size＝[基本數量, 每夜多幾隻]；天快亮時還有最後一波 dawn 隻；lull＝猛攻之後每隻換來幾秒的平靜（暫停平常的出怪），所以怪的總數大致不變，只是變成一陣一陣的 */
  surge:{at:[0.38,0.72],size:[3,1],dawn:[2,0.5],lull:1.6},
  nightHp:0.18,   // 每過一夜，怪的血量多這麼多（比例）
  nightAmmo:0.1,nightAmmoEasy:0.6,   // 簡單難度每晚補比較多   // 每晚開始補多少備彈（比例）
  /* 最後一夜的巢母（js/house_hive.js）。hp 本體血量（簡單難度 ×easyHp）
     觸手像普通的怪一樣從門外打入口（挑弱的打；倒刺與通電鐵網會傷到牠），打穿了就伸進來
     eyes：rate 每個破口每秒長幾顆小眼睛、darkMul 暗的方向倍率、mid 幾顆合成一顆中眼、max 上限
     mid 中眼：openEvery 每幾秒睜開、charge 蓄力幾秒（亮處 ×litCharge）、breakDmg 蓄力時打掉多少就閉眼、dmg 扣幾心
     closes 逼閉幾次本體才露面｜giant.time 露面幾秒
     backEvery 沒看著又有破口的方向每幾秒被打一下 */
hiveX:{hp:650,easyHp:0.6,
    out:{every:5,mul:0.97,min:2.2,back:[6,10],dmg:0.5,hp:1.15,wind:[1,1.8],
      creep:0.3,creepHp:1.6,creepSpd:0.045,creepSize:1.3},   // creep＝多少比例是「爬過來的粗觸手」：不縮回去，慢慢爬到你面前再砸（血 ×creepHp）   // 門外的觸手：一開始每 every 秒來一根，之後每根的間隔 ×mul（最短 min）；伸進來打完縮回去，過 back 秒再來；刺中扣 dmg 心；hp＝血量倍率；wind＝伸進來之後幾秒就出手
    roomMax:3,   // 一個方向屋內最多幾根觸手
    spike:{after:8,hp:12},   // 破口開著超過 after 秒會長出尖刺（血 hp），要先打掉才能補
    eyes:{rate:0.14,darkMul:2,mid:6,max:14},
    mid:{openEvery:9,charge:2.8,litCharge:1.5,breakDmg:9,dmg:1},
    closes:2,giant:{time:5.5},backEvery:11},
  dawnRage:4,   // 天快亮時還在門外的怪不會消失，而是發狂：打入口的力道 ×這個倍率（不能靠拖時間過關）
  scrapMul:0.5,   // 殺怪拿到的零件倍率（守家一局很長，不打折會多到花不完）
  nightUpgradeTime:1.6,   // 夜裡對著滿耐久的入口按住 E 幾秒可以直接升級（價格同白天的 day.upgrade）
  /* 倖存者：team＝隊上有哪些人。每晚只帶一個同伴上場（白天選），其他人躲在地下室。
     同伴預設跟著你轉身（travel＝他走到新的方向要幾秒），按 H 可以叫他留在原地，再按一次叫他過來。
     speed＝[左右, 遠近] 的移動速度｜home＝沒事時站的位置 [u, z]
     coverDmg＝人躲在掩體後面挨打時，掩體受的傷害｜hunters＝各怪種把倖存者當目標的機率
     kinds：hp 挨幾下會死｜gun＝他會開槍幫忙（躲好了才開；every 幾秒一發、dmg 傷害——會照怪的血量倍率放大、pin 釘住幾秒、chain 再跳幾隻各打 chainMul 倍）｜decoy＝小孩每 every 秒丟一個誘餌（引怪 t 秒）｜electric：他所在的方向的鐵網更強（電擊 ×fenceDps、破門速度再 ×fenceBreak）；他所在的方向自己供電（燈、砲塔、鐵網不靠全屋的電，停電夜也能用），另外每秒替全屋發 gen 的電；fixTurret 幾秒修好砲塔｜kid：watch＝看得到沒面對的方向、alwaysFollow＝永遠跟著你（不能留守）、lightR＝手電筒照著離你最近的那隻怪（光圈半徑）
            fixer.bags / bagTime：沒東西可修、這邊也沒有怪時，花 bagTime 秒堆一格沙包，每晚最多 bags 格
            kid：在你身邊時幫你裝彈（收著的槍會自己裝填）｜fixer.repair 每秒修入口多少耐久
            kid.fitsLocker 躲得進躲藏櫃、lightR 手電筒照亮的半徑
     tall＝身高（畫血量與圖示的位置用）。外觀在 js/sprites_arena.js 的 SURVIVOR_LOOKS */
  survivors:{team:['fixer','electric','kid'],travel:1.6,speed:[0.55,0.28],home:[0.7,0.72],coverDmg:6,hunters:{crawler:0.6,runner:0.5,shambler:0.25,climber:0.4},
    kinds:{electric:{name:'電工',hp:3,tall:54,gen:0.5,fixTurret:10,fenceDps:2.5,fenceBreak:0.4,gun:{name:'電弧槍',every:2.6,dmg:2.2,chain:2,chainMul:0.6,col:'#bfe8ff'}},
           fixer:{name:'維修工',hp:3,tall:54,repair:14,bags:1,bagTime:8,gun:{name:'釘槍',every:3.2,dmg:1.6,pin:1.6,col:'#d8dce8'}},
           kid:{name:'小孩',hp:2,tall:40,fitsLocker:true,ammoEvery:12,lightR:46,watch:true,alwaysFollow:true,decoy:{every:24,t:5}}},
  },
  /* 室內工事的位置：sandbagLanes＝三格沙包的 u、sandbagZ｜turretAt / lockerAt＝[u, z] */
  /* 工事可以擺在地上任何位置（白天「到房間裡佈置工事」）。max＝每個方向各種最多幾個｜gap＝兩個工事之間至少隔多遠 [橫向, 遠近]
     area＝可以擺的範圍 [u 最小, u 最大, z 最小, z 最大]｜sandbagLanes / sandbagZ＝維修工自己堆沙包時用的預設位置｜turretAt＝砲塔的預設位置 */
  forts:{max:{sandbag:5,barrel:4,gastank:1},gap:[0.2,0.07],area:[-0.85,0.85,0.2,0.8],sandbagLanes:[-0.5,0,0.5],sandbagZ:0.5,turretAt:[-0.74,0.6],lockerAt:[0.8,0.66]},
  turretHp:4,
  devices:{fence:{name:'鐵網',key:'j',drain:0.3,dps:2.2,breakMul:0.5,tip:'打這些入口的怪被電、破門慢一半'}},
  ent:{hp:[40,90,160,240],names:['原本的窗','木板','鐵窗','倒刺鐵網'],thorns:[0,0,0,1.6],nail:35,nailUp:18,nailCost:0,brace:[3,0.4],doorMul:2,doorPrefer:{brute:4,bloater:3,shambler:1.5,runner:0.4,climber:0.2},   // doorMul＝對外的門耐久是窗的幾倍；doorPrefer＝各怪種選門的偏好倍率
    nailTime:0.9,openHp:35,breakDps:5.5,kindMul:{brute:3,runner:1.3,crawler:0.7,bloater:1.5,tentacle:1},bored:9},
  /* special＝這一夜會混進來的特色怪（data/arena.js）、tier＝牠們的行為等級｜necro＝夜晚進行到這個比例時，喚屍者從你面對的方向進來 */
  nights:[
    {name:'第一夜',  dur:60, rate:1.9},
    {name:'騷動',    dur:70, rate:1.55},
    {name:'圍屋',    dur:75, rate:1.2},
    {name:'巨影',    dur:70, rate:1.3,boss:'maw',bossHp:1.3},
    {name:'停電夜',  dur:85, rate:1.05,dark:true},
    {name:'圍攻',    dur:90, rate:0.9,necro:0.4},
    {name:'最後一夜',dur:100,rate:0.95,boss:'hive',bossHp:0.65},
  ],
  /* cap＝發電機各等級的電容量上限｜outage＝停電夜開場有多久（佔整夜的比例）完全沒電，只有電工所在的方向有電
     shy＝怕光的怪種：亮著燈的入口被牠們選中的機率 ×shyMul */
  power:{max:100,cap:[100,150,210],outage:0.4,shy:['crawler','climber'],shyMul:0.08,light:0.42,turret:[0,0.2,0.32,0.46],genMul:[1,1,1],fuse:30,nightly:999,   // nightly 很大＝每天白天充飽
    hiveSpike:1.6},   // 守家的巢母夜要顧三個方向：牠射尖刺的間隔乘上這個倍率
  turret:[[0,0],[3,0.8],[4.5,0.6],[6,0.45]],
  back:{slow:1.25,firstHit:1.0,hitEvery:2.2},
  startGuns:['pistol','shotgun'],   // 開局有的槍。衝鋒槍、麥格農在白天的商店買（shopGuns，每把 gunPrice 零件、每多一把再加 gunGrow）；其他的槍只能從外出的危險地點或訪客拿到
  shopGuns:['smg','magnum'],gunPrice:16,gunGrow:6,
  /* 白天「外出」：安全的地點不用打（就是原本的搜刮）；危險的地點一定有一場「搜索物資箱」的戰鬥。
     perDay＝一天能去幾次危險地點｜offer＝每天從 places 抽幾個給你選｜minHp＝血少於這個不能去
     戰鬥的難度＝depth[0] + 夜數×depth[1] + 這個地點的等級×depth[2]（最高 7）；那個地點的特色怪行為等級＝地點等級+1
     可以隨時按 T 撤退：帶走已經打開的箱子，其他都沒有。全部打開並清完：零件 +full，地點升一級；第 gunAt 次清完才拿到這個地點的 gun（其他次給 parts 個插件）
     傷和用掉的子彈都會帶進當晚。 */
  trips:{perDay:1,offer:4,minHp:2,depth:[2,0.5,1.5],full:8,parts:2,gunAt:2,
    places:{gas:{stage:'gas',gun:'launcher',dev:'sprinkler'},store:{stage:'store',gun:'arc',dev:'alarm'},warehouse:{stage:'warehouse',gun:'nailgun'},basement:{stage:'basement',gun:null,dev:'steam'}},
    devAt:[[-0.9,0.5],[0.9,0.5],[0,0.06]]},   // dev＝第一次清完那個地點帶回家的機關（自己選裝在哪個方向）｜devAt＝裝在房間裡的位置（同一個方向的第 1、2、3 個）
  day:{apBase:2,rest:2,turretFix:5,fence:8,sandbag:6,locker:8,gastank:12,scavenge:{again:0.65,scrap:[5,9],hurt:0.3,minHp:1.5,   // hurt＝回程被咬的機率（-1 心）｜minHp＝血少於這個不能出門
    weapon:0.35},upgrade:[8,20,48],turret:[14,30,60],generator:[12,32],barrels:2,perk:8,perkGrow:1.45,nailUp:[7,10],lootUp:[7,10]},
};
