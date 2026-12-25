/* 群戰模式資料表：單一房間、怪物有真實位置（左右 u：-1..1、遠近 z：0 遠 .. 1 貼臉）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.arena={
  hearts:6,atkZ:0.9,maxAlive:16,waveHeal:1,   // waveHeal＝每清完一波回幾心
  /* 武器：dmg 傷害｜rate 射擊間隔｜mag 彈匣｜reload 裝填秒數（shell:true＝一發一發裝）｜reserve 備彈(-1 無限)
     knock 擊退（z 單位）｜stun 硬直秒數｜crit 爆頭倍率｜radius 範圍（畫面像素，散彈）｜near 貼臉加成：傷害與擊退從 [遠,近] 內插
     pierce 貫穿｜slow 每發緩速｜heat 連射擴散上限(px) */
  weapons:{
    pistol :{name:'手槍',  dmg:2.6,rate:0.16, mag:12,reload:0.9, reserve:-1, knock:0.035,stun:0.14,crit:2.2,kick:0.5},
    shotgun:{name:'散彈槍',dmg:3,  rate:0.55, mag:6, reload:0.3, shell:true,reserve:30,knock:0.06,stun:0.5, crit:1.3,radius:56,near:[1,4.4],nearKnock:[1,4.6],nearZ:[0.32,0.78],   // nearZ＝近距離加成從哪個 z 開始、到哪個 z 加滿
      kick:1.6,gib:true},
    smg    :{name:'衝鋒槍',dmg:1.7,rate:0.062,mag:36,reload:1.3, reserve:216,knock:0.01,stun:0.05,crit:1.6,slow:0.22,heat:13,kick:0.28},
    magnum :{name:'麥格農',dmg:10.5,  rate:0.5,  mag:6, reload:1.5, reserve:30, knock:0.15,stun:0.4, crit:2.0,pierce:true,kick:1.25},
  },
  weaponOrder:['pistol','shotgun','smg','magnum'],
  shove:{cd:3,minZ:0.68,knock:0.3,stun:0.75,dmg:1},
  molotov:{start:2,max:6,dur:5,ru:0.3,rz:0.16,dps:3.2},
  /* 怪物：hp｜spd 每秒前進的 z｜dmg 攻擊扣幾心｜kb 擊退抗性(1 正常)｜hw/h 判定框(造型像素，半寬/高)｜score */
  monsters:{
    shambler:{name:'遊蕩者',hp:10,spd:0.09, dmg:1,kb:1,  hw:9, h:52,score:10,scrap:1},
    runner  :{name:'衝刺者',hp:5, spd:0.2,  dmg:1,kb:1.3,hw:7, h:54,score:15,scrap:1,leapZ:0.5,zig:0.5,leapWind:0.45,leapTime:0.6},   // leapWind＝起跳前蹲下蓄力的秒數；leapTime＝滯空秒數
    crawler :{name:'爬行者',hp:3, spd:0.27, dmg:1,kb:1.4,hw:15,h:16,score:8,scrap:0.5},
    spitter :{name:'吐酸者',hp:9, spd:0.075,dmg:1,kb:1,  hw:9, h:56,score:20,scrap:2,holdZ:0.4,spitEvery:4.2},
    bloater :{name:'膨脹者',hp:12,spd:0.06, dmg:2,kb:0.6,hw:17,h:50,score:20,scrap:2,boom:{ru:0.34,rz:0.2,dmg:9}},
    brute   :{name:'巨怪',  hp:56,spd:0.05, dmg:2,kb:0.3,hw:24,h:78,score:60,scrap:5,chargeZ:0.42,chargeSpd:0.75,armorHead:true},   // armorHead：平常沒有爆頭，只有張嘴蓄力/攻擊時打腹部巨口才算
    /* 爬牆者：從窗戶爬上牆、沿天花板倒掛著過來，到頭頂才落下。在天花板上被打中會摔下來。ceilSpd＝天花板上的前進速度；dropAt＝爬到多近才落下 */
    climber :{name:'爬牆者',hp:7, spd:0.1,  dmg:1,kb:1.2,hw:15,h:16,score:25,scrap:2,ceilSpd:0.21,dropAt:0.74},
    /* 掩體射手：躲到掩體後面，探頭射骨刺（很快、很難擊落）。只有探頭時打得到，或用貫穿武器、燒牠、打爛掩體 */
    sniper  :{name:'掩體射手',hp:8,spd:0.13,dmg:1,kb:1,  hw:8, h:54,score:30,scrap:2,holdZ:0.34,hide:[1.6,2.6],peek:1.5},
    /* 巢母的身體部位：打任何一個都扣共同血條（見 hive） */
    tentacle:{name:'觸手',hp:16,spd:0,dmg:1,kb:0,hw:9, h:64,score:30,scrap:0,part:true},
    spike   :{name:'尖刺',hp:9, spd:0,dmg:1,kb:0,hw:14,h:30,score:20,scrap:0,part:true},
    core    :{name:'巢母之眼',hp:9999,spd:0,dmg:0,kb:0,hw:40,h:84,score:800,scrap:0,part:true},
    boss    :{name:'巨口',  hp:210,spd:0.07,dmg:1,dmg2:2,kb:0,  hw:46,h:128,score:500,holdZ:0.5,bodyMul:0.6,weakMul:3},
  },
  /* 波次：events＝{t 秒, at 入口(door/winL/winR/vent), k 怪種, n 數量, gap 間隔}；fx：'shatter' 兩扇窗同時破、'dark' 熄燈 */
  waves:[
    {name:'第一波 · 破門',      events:[{t:1,at:'door',k:'shambler',n:6,gap:1.0},{t:6,at:'winL',k:'shambler',n:4,gap:0.9},{t:9,at:'winR',k:'shambler',n:3,gap:0.9}]},
    {name:'第二波 · 牠們會跑',  events:[{t:1,at:'door',k:'shambler',n:8,gap:0.75},{t:3,at:'winR',k:'runner',n:4,gap:1.1},{t:8,at:'winL',k:'runner',n:4,gap:1.0},{t:10,at:'door',k:'shambler',n:5,gap:0.7}]},
    {name:'第三波 · 三面夾擊',  fx:'shatter',events:[{t:1.5,at:'winL',k:'shambler',n:5,gap:1.0},{t:1.5,at:'winR',k:'shambler',n:5,gap:1.0},{t:7,at:'vent',k:'crawler',n:7,gap:0.45},{t:10,at:'door',k:'spitter',n:2,gap:2.5},{t:12,at:'door',k:'shambler',n:6,gap:0.8}]},
    {name:'第四波 · 熄燈',      fx:'dark',events:[{t:2,at:'door',k:'shambler',n:8,gap:0.75},{t:4,at:'winL',k:'runner',n:4,gap:0.9},{t:7,at:'door',k:'bloater',n:3,gap:2.5},{t:9,at:'vent',k:'crawler',n:7,gap:0.45},{t:12,at:'winR',k:'runner',n:4,gap:0.8},{t:14,at:'winL',k:'shambler',n:5,gap:0.6}]},
    {name:'第五波 · 大傢伙',    events:[{t:1,at:'door',k:'shambler',n:8,gap:0.65},{t:5,at:'door',k:'brute',n:1,gap:1},{t:6,at:'winL',k:'spitter',n:1,gap:1},{t:7,at:'winR',k:'spitter',n:1,gap:1},{t:10,at:'vent',k:'crawler',n:8,gap:0.35},{t:12,at:'winL',k:'runner',n:4,gap:0.8},{t:13,at:'door',k:'shambler',n:8,gap:0.6}]},
    {name:'第六波 · 全部一起',  fx:'shatter',events:[{t:1,at:'door',k:'shambler',n:10,gap:0.6},{t:2,at:'winL',k:'runner',n:5,gap:0.8},{t:3,at:'winR',k:'bloater',n:3,gap:2.2},{t:7,at:'door',k:'brute',n:2,gap:7},{t:9,at:'vent',k:'crawler',n:10,gap:0.35},{t:12,at:'winR',k:'spitter',n:2,gap:2},{t:15,at:'winL',k:'shambler',n:8,gap:0.55},{t:17,at:'door',k:'bloater',n:2,gap:2}]},
    {name:'BOSS · 巨口',boss:true,fx:'dark',events:[{t:2,at:'door',k:'boss',n:1,gap:1}]},
  ],
  /* 巨型 BOSS「巢母」：整個房間都是牠的身體。觸手、尖刺、眼睛共用一條血。
     眼睛平常閉著（傷害 ×closedMul）；每打斷 stunEvery 根觸手，牠會痛得睜眼 stun 秒（傷害 ×openMul）。 */
  hive:{hp:420,closedMul:0.12,openMul:1.6,stunEvery:4,stun:5,tentacles:[3,5],tentacleEvery:[3.2,2.0],spikeEvery:[6.5,4],addEvery:9},
  /* 場景物件：cover 掩體（可打爛）｜barrel 油桶（打爆：範圍傷害＋留下火）｜crate 物資箱（搜索目標）｜gen 發電機（護衛目標，怪會去打它） */
  props:{exit:{hp:160,hw:25,h:88},cover:{hp:40,hw:27,h:24},barrel:{hp:4,hw:8,h:20,boom:{ru:0.3,rz:0.2,dmg:13,fire:3}},crate:{hp:9,hw:11,h:15},gen:{hp:34,hw:15,h:30}},
  /* 關卡中的補給來源。
     bird：不時飛過畫面的烏鴉（中立），射中會掉東西。every＝間隔秒數範圍；speed＝橫越速度(px/s)
     breaks：後牆上可以打破的東西（畫框、掛鐘），chance＝打破後掉東西的機率
     loot：掉落權重（molotov 汽油彈、ammo 備彈回滿、heal 回 1 心〔受傷時才會出〕、scrap 零件）；dropKinds＝這些怪死掉必掉 */
  bird:{every:[9,15],speed:[150,210],r:13},
  breaks:{chance:0.5,spots:[{x:162,y:64,w:26,h:32},{x:276,y:62,w:18,h:22},{x:377,y:55,w:22,h:22}]},
  loot:{molotov:50,ammo:22,heal:12,scrap:16,dropKinds:['brute']},
  /* 不是清光怪的過關條件：怪會無限來（endless），達成目標後剩下的怪會退走。
     survive 撐過 time 秒｜breakout 打爛封住出口的木板｜hunt 殺掉首領（leader：依深度選的怪種與血量倍率） */
  goals:{survive:{time:[40,6]},hunt:{appear:5,hpMul:5,deep:{from:4,kind:'brute',hpMul:2.2},kind:'spitter'},endlessRate:[1.5,0.11]},   // endlessRate＝每 1 成本隔幾秒＝[0]-[1]×排數
  /* 菁英詞綴（路線的菁英節點）：血量 ×hpMul、零件 ×scrapMul */
  elite:{chance:0.3,hpMul:2,scrapMul:3,affixes:{armored:'裝甲',frenzy:'狂暴',cloaked:'隱形'}},
  /* 場景主題：各地點的配色、入口、有沒有燈、擺哪些物件。props＝[種類,u,z] */
  stages:{
    h_living :{name:'客廳',wall:['#171b2a','#1c2134','#20263a','#252c44','#2c3550'],wains:['#2a2430','#4a4050','#241f2a'],floor:['#2a1f1c','#33261f','#3b2c23','#443227'],rug:['#3a1620','#4e1e2a'],curtain:'#4a1c26',ents:['door','winL','winR'],props:[['cover',-0.5,0.36]]},
    h_bed    :{name:'臥室',wall:['#1c1626','#221a2e','#281f36','#30263f','#3e3050'],wains:['#2a2230','#4a3c52','#221c28'],floor:['#241c22','#2c2229','#342930','#3d3038'],rug:['#2a1a3a','#3a2650'],curtain:'#3a2a5a',ents:['door','winL','vent'],props:[]},
    h_kitchen:{name:'廚房',wall:['#141c1a','#19231f','#1e2a25','#24322c','#2e4038'],wains:['#222a26','#3c4a42','#1c2420'],floor:['#1c2220','#232a27','#2a322e','#313a35'],rug:['#16302a','#1e4036'],curtain:'#2a4a3a',ents:['door','winR','vent'],props:[['barrel',0.55,0.5]]},
    house   :{name:'民宅',    wall:['#171b2a','#1c2134','#20263a','#252c44','#2c3550'],wains:['#2a2430','#4a4050','#241f2a'],floor:['#2a1f1c','#33261f','#3b2c23','#443227'],rug:['#3a1620','#4e1e2a'],curtain:'#4a1c26',ents:['door','winL','winR','vent'],props:[['cover',-0.5,0.36],['barrel',0.62,0.5]]},
    store   :{name:'便利商店',wall:['#1a1e1c','#20261f','#262d25','#2c352b','#38442f'],wains:['#2c2c26','#4a4a40','#24241e'],floor:['#22241f','#2a2c26','#32342c','#3a3c33'],rug:['#20303a','#2a3e4a'],curtain:'#2a4a3a',ents:['door','winL','winR'],props:[['cover',-0.45,0.34],['cover',0.5,0.4],['barrel',0.0,0.55]]},
    gas     :{name:'加油站',  wall:['#201a16','#2a2019','#33271d','#3c2e22','#4a3828'],wains:['#2a2622','#4a443c','#221e1a'],floor:['#1e1e20','#252528','#2d2d31','#35353a'],rug:['#3a2a10','#4a3616'],curtain:'#5a3a1a',ents:['door','vent','winR'],props:[['barrel',-0.55,0.4],['barrel',-0.4,0.46],['barrel',0.6,0.56],['cover',0.3,0.36]]},
    church  :{name:'教堂',    wall:['#19151c','#201a22','#271f29','#2e2531','#3c3040'],wains:['#2a2228','#4a3c44','#221c20'],floor:['#231c1c','#2b2222','#332929','#3c3030'],rug:['#3a1014','#521820'],curtain:'#3a1a3a',ents:['door','winL','winR'],dark:0.55,props:[['cover',-0.55,0.38],['cover',0.55,0.38]]},
    basement:{name:'地下室',  wall:['#121416','#17191c','#1c1f22','#22262a','#2a3036'],wains:['#1c1e20','#34383c','#16181a'],floor:['#18191b','#1e2022','#242629','#2a2d30'],rug:['#1a1c1e','#222528'],curtain:'#22262a',ents:['door','vent','winL'],dark:0.85,props:[['barrel',0.5,0.45],['cover',-0.4,0.4]]},
  },
  hiveWave:{name:'BOSS · 巢母',boss:true,hive:true,events:[]},
  /* 波與波之間三選一 */
  perks:{
    shotgun:{name:'散彈槍',desc:'貼臉一群怪時最強：範圍傷害，越近越痛，把怪轟飛。',weapon:'shotgun'},
    smg    :{name:'衝鋒槍',desc:'高射速、每發緩速。對付成群的快怪。',weapon:'smg'},
    magnum :{name:'麥格農',desc:'高傷害、貫穿排成一線的所有怪。',weapon:'magnum'},
    heal   :{name:'急救包',desc:'回復 3 心。'},
    ammo   :{name:'彈藥箱',desc:'所有武器備彈回滿。'},
    mag    :{name:'擴充彈匣',desc:'所有武器彈匣 +50%。'},
    reload :{name:'快手',desc:'裝填時間 -30%。'},
    dmg    :{name:'空尖彈',desc:'所有武器傷害 +20%。'},
    crit   :{name:'瞄具',desc:'爆頭倍率 +0.6。'},
    molotov:{name:'汽油彈 ×2',desc:'G 投擲：在地上燒 5 秒，走進去的怪持續受傷。'},
    shove  :{name:'重推',desc:'F 推擊冷卻 -1 秒、擊退更遠。'},
  },
};
