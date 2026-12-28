/* 逃離小鎮：一張小鎮地圖，總共 turns 個回合。每個回合可以去任何一個地點（不用相鄰），去哪裡都花一個回合。
   地點分三種：
     功能型（kind:'shop' 商店｜'guns' 槍械行，也賣槍｜'clinic' 診所）：不用打，可以一去再去。
     戰鬥型（kind:'fight'）：每去一次等級 +1，怪更強、獎勵更好；levels 列出每一級的遭遇與獎勵（超過最後一級就重複最後一級）。
       enc 遭遇類型（defend 守夜、search 搜索、elite 菁英、boss）｜variant（survive 死守、breakout 突圍、hunt 獵殺、rush 湧入、timed 限時——時間到算失敗，沒有獎勵也不升級）｜boss＝這一級的 BOSS（maw 巨口、hive 巢母、nest 蟲巢）
       reward：scrap 零件、ammo 幾份子彈、molotov/grenade/flash/frost/herb 數量、part 幾個插件、maxHp 心的上限 +幾
       special＝這個地點的特色怪（每一波混進幾隻：第 1 級一隻，每升一級多一隻，最多四隻；怪的資料在 data/arena.js）
     最終地點（kind:'final'）：隨時可以去，去了就是最終關卡（最高難度＋關底 BOSS，每局隨機一種）。回合用完也只能去這裡。
   depth＝戰鬥地點第 1 級的難度、每升一級加多少、上限｜turnDepth＝每過一個回合全鎮再加多少｜finalDepth＝最終關卡的難度
   clinic：heal＝包紮回幾心（免費）｜maxHp＝[心的上限 +1 要幾個零件]
   x, y＝地點在地圖上的位置（建築的畫法在 js/town_map.js 的 TOWN_BLD）
   events：路上的突發狀況，chance＝前往戰鬥地點時遇到的機率（每種一局最多一次） */
window.HG_DATA = window.HG_DATA || {};
window.HG_DATA.town = {
  turns:10,depth:[2,1.4,7],turnDepth:0.15,finalDepth:7,
  finals:['conductor','conductor','nest','maw','hive'],   // 關底從這裡面隨機抽（重複寫＝機率比較高）
  clinic:{heal:4,maxHp:18},
  events:{chance:0.3},
  places:{
    shop    :{name:'五金行',  x:130,y:206,kind:'shop', note:'插件、消耗品（每次進不同的貨）'},
    guns    :{name:'槍械行',  x:356,y:206,kind:'guns', note:'槍、子彈、插件'},
    clinic  :{name:'診所',    x:130,y:336,kind:'clinic',note:'包紮；強心針'},
    store   :{name:'便利商店',x:350,y:112,kind:'fight',stage:'store',special:'frozen',specialAt:'fridge',levels:[
      {enc:'defend',reward:{scrap:14,herb:1,decoy:1}},
      {enc:'defend',variant:'rush',reward:{scrap:22,herb:2}},
      {enc:'elite',reward:{scrap:26,herb:2,maxHp:1}},
      {enc:'boss',boss:'nest',reward:{scrap:40,part:2,herb:2}}]},
    gas     :{name:'加油站',  x:570,y:336,kind:'fight',stage:'gas',special:'oilman',levels:[
      {enc:'defend',reward:{scrap:14,molotov:2}},
      {enc:'defend',variant:'survive',reward:{scrap:20,molotov:2,grenade:1}},
      {enc:'elite',reward:{scrap:26,molotov:3,grenade:2,part:1}},
      {enc:'boss',boss:'tanker',reward:{scrap:40,part:2,grenade:2}}]},
    police  :{name:'警察局',  x:570,y:206,kind:'fight',stage:'basement',special:'riot',levels:[
      {enc:'search',reward:{scrap:14,flash:1,ammo:1,trap:1}},
      {enc:'elite',variant:'hunt',reward:{scrap:20,flash:2,ammo:2,part:1}},
      {enc:'elite',reward:{scrap:28,ammo:3,part:2}},
      {enc:'boss',boss:'maw',reward:{scrap:40,part:2,ammo:3}}]},
    truck   :{name:'軍用卡車',x:356,y:336,kind:'fight',stage:'warehouse',special:'soldier',levels:[
      {enc:'search',variant:'breakout',reward:{scrap:14,ammo:2,mine:1}},
      {enc:'defend',variant:'rush',reward:{scrap:22,ammo:2,frost:1}},
      {enc:'elite',reward:{scrap:28,ammo:3,frost:2,part:1}},
      {enc:'boss',boss:'hive',reward:{scrap:40,part:2,frost:2}}]},
    hospital:{name:'醫院',    x:570,y:104,kind:'fight',stage:'hospital',levels:[
      {enc:'defend',variant:'timed',reward:{scrap:20,ammo:2,herb:1}},
      {enc:'defend',variant:'timed',reward:{scrap:28,part:1,herb:2}},
      {enc:'defend',variant:'timed',reward:{scrap:36,part:2,maxHp:1}}]},
    final   :{name:'火車站',  x:790,y:206,kind:'final',stage:'subway'},
  },
};
