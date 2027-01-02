/* 逃離小鎮：一張小鎮地圖，總共 turns 個回合。每個回合可以去任何一個地點（不用相鄰），去哪裡都花一個回合。
   地點分三種：
     功能型：kind:'guns' 商店街（特殊槍、子彈、插件、道具）｜'haven' 避難所（回滿血、買草藥、加心的上限、訓練能力——能力見 data/arena.js 的 skills）。不用打，可以一去再去。
     戰鬥型（kind:'fight'）：每去一次等級 +1（BOSS 打倒之後就不能再去），怪更強、獎勵更好；levels 列出每一級的遭遇與獎勵（超過最後一級就重複最後一級）。
       有 BOSS 的地點第三次去就是 BOSS。第一次去是最單純的玩法（守夜或搜索）。特色怪的行為等級＝地點等級+2（跳過沒有特殊行為的第 1 級）。
       enc 遭遇類型（defend 守夜、search 搜索、elite 菁英、boss）｜variant（survive 死守、hunt 獵殺、rush 湧入、timed 限時——時間到算失敗，沒有獎勵也不升級）｜boss＝這一級的 BOSS
       reward：scrap 零件、ammo 幾份子彈、各種道具的數量、part 幾個插件
       boon＝打倒這一級的 BOSS 拿到的能力（data/arena.js 的 boons，買不到）
       special＝這個地點的特色怪
     最終地點（kind:'final'）：隨時可以去。搭上列車，一站一站過：
       每個「BOSS 還沒打倒」的戰鬥地點是一站（最多 train.max 站）——那個地點的 BOSS 上車，把牠打下車才會開車，打下去就拿到牠的能力。打倒過 BOSS 的地點直接通過。
       最後一站是列車長。
   depth＝戰鬥地點第 1 級的難度、每升一級加多少（上限是 data/arena.js 的 depthCap，關底也是那個難度）｜turnDepth＝每過一個回合全鎮再加多少
   haven（避難所）：一進去就回滿血（免費）｜herb＝一份草藥幾個零件（可以一直買）｜maxHp＝心的上限 +1 的價錢，每買一次貴 maxHpGrow；每次去只能買一次
   x, y＝地點在地圖上的位置（建築的畫法在 js/town_map.js 的 TOWN_BLD）
   events：路上的突發狀況，chance＝前往戰鬥地點時遇到的機率（每種一局最多一次） */
window.HG_DATA = window.HG_DATA || {};
window.HG_DATA.town = {
  turns:10,depth:[2,1.8],turnDepth:0.15,
  train:{bossHp:1,max:3},   // 列車每一站：那個地點的 BOSS 上車，把牠打下車才會開車；bossHp＝牠在車上的血量倍率（v102 試過一半：三隻各十幾秒就倒）｜max＝最多停幾站
  haven:{herb:6,maxHp:14,maxHpGrow:8},
  events:{chance:0.3},
  /* 賭場（js/casino.js）：rate＝一個籌碼幾個零件｜bank＝莊家每次有多少籌碼可以賠（賠光就收攤）｜bets＝可以下的注｜bjPay＝二十一點兩張就 21 點賠幾倍｜
     hiloEdge＝比大小的賠率＝hiloEdge ÷ 猜中的機率（1＝完全公平，越小莊家越佔便宜）｜pawn＝當掉一個換幾個籌碼｜prizes＝獎品櫃（籌碼只能在這裡用；gun＝一把還沒有的特殊槍） */
  casino:{rate:1,bank:60,bets:[5,10,20],bjPay:1.5,hiloEdge:0.97,
    pawn:{herb:6,grenade:5,molotov:4,flash:4,frost:5,part:5},
    prizes:[{k:'ammo',name:'兩份子彈',cost:8},{k:'herb',name:'草藥',cost:10},{k:'grenade',name:'手榴彈',cost:9},{k:'molotov',name:'汽油彈',cost:8},
            {k:'part',name:'插件（隨機）',cost:14},{k:'mine',name:'地雷',cost:12},{k:'maxHp',name:'心的上限 +1',cost:45},{k:'gun',name:'',cost:60}]},
  places:{
    guns    :{name:'商店街',  x:356,y:206,kind:'guns', note:'槍、子彈、插件、道具（每次進不同的貨）'},
    shop    :{name:'避難所',  x:130,y:270,kind:'haven',note:'一進去就回滿血；買草藥、打強心針（每次去一次，越來越貴）、訓練能力'},
    store   :{name:'便利商店',x:350,y:112,kind:'fight',stage:'store',special:'frozen',specialAt:'fridge',levels:[
      {enc:'defend',reward:{scrap:16,herb:1,decoy:1}},
      {enc:'elite',reward:{scrap:26,herb:2,part:1}},
      {enc:'boss',boss:'nest',boon:'holster',reward:{scrap:30,part:1,herb:2}}]},
    gas     :{name:'加油站',  x:570,y:336,kind:'fight',stage:'gas',special:'oilman',levels:[
      {enc:'defend',reward:{scrap:16,molotov:2}},
      {enc:'elite',reward:{scrap:26,molotov:2,grenade:2,part:1}},
      {enc:'boss',boss:'tanker',boon:'tough',reward:{scrap:30,part:1,grenade:2}}]},
    police  :{name:'警察局',  x:570,y:206,kind:'fight',stage:'basement',special:'riot',levels:[
      {enc:'search',reward:{scrap:16,flash:1,ammo:2}},
      {enc:'elite',variant:'hunt',reward:{scrap:26,ammo:3,part:1}},
      {enc:'boss',boss:'maw',boon:'superPistol',reward:{scrap:30,part:1,ammo:3}}]},
    truck   :{name:'軍用卡車',x:356,y:336,kind:'fight',stage:'warehouse',special:'soldier',levels:[
      {enc:'search',reward:{scrap:16,ammo:2,mine:1}},
      {enc:'defend',variant:'rush',reward:{scrap:26,ammo:3,frost:1,part:1}},
      {enc:'boss',boss:'hive',boon:'partner',reward:{scrap:30,part:1,frost:2}}]},
    hospital:{name:'醫院',    x:570,y:104,kind:'fight',stage:'hospital',special:'frozen',levels:[
      {enc:'defend',variant:'timed',reward:{scrap:18,ammo:2,herb:1}},
      {enc:'elite',reward:{scrap:26,part:1,herb:2}},
      {enc:'boss',boss:'surgeon',boon:'regen',reward:{scrap:30,part:1,herb:2}}]},
    casino  :{name:'賭場',    x:130,y:150,kind:'casino',note:'用零件或道具換籌碼賭一把，贏的籌碼在獎品櫃換東西'},
    final   :{name:'火車站',  x:790,y:206,kind:'final',stage:'subway'},
  },
};
