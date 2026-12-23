/* 撤離路線（節點地圖）資料表。
   rows＝地圖有幾排（最後一排是 BOSS）；每排 2–3 個節點，往右前進，每個節點連到下一排相鄰的 1–2 個。
   types：各節點類型的出現權重與從第幾排開始出現（fromRow，起點算第 1 排）。
   scale(d)：第 d 排戰鬥節點的強度。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.route={
  rows:7,
  types:{
    defend:{name:'守夜',icon:'守',color:'#7fa8d8',w:30,fromRow:1,desc:'撐到天亮。'},
    search:{name:'搜索',icon:'搜',color:'#ffd24a',w:20,fromRow:1,desc:'找齊物資就能走。對搜索點按住右鍵翻找，怪會一直來。'},
    repair:{name:'修復',icon:'修',color:'#7fe0c0',w:16,fromRow:2,desc:'邊守邊修：對目標按住右鍵，修好才能走。'},
    elite :{name:'菁英',icon:'菁',color:'#ff7050',w:15,fromRow:3,desc:'會出現帶詞綴的強怪（裝甲／狂暴／隱形）。獎勵一個武器配件。'},
    camp  :{name:'營地',icon:'營',color:'#9cff7a',w:11,fromRow:3,desc:'沒有戰鬥。休息回血，或整備裝備。'},
    shop  :{name:'商人',icon:'商',color:'#d8a850',w:11,fromRow:2,desc:'沒有戰鬥。用零件換武器、彈藥、補給。'},
    boss  :{name:'BOSS',icon:'王',color:'#ff2020',w:0, fromRow:99,desc:'路線終點。'},
  },
  /* 各遭遇的基礎參數 */
  defendDuration:[50,6],        // 秒＝[0]+[1]×排數
  spawn:[[4.0,5.0],0.34],       // 第 1 排的出怪間隔，之後每排各減 [1] 秒
  dmgMul:[1.0,0.1],             // 破門倍率＝[0]+[1]×(排數-1)
  searchNeed:4,searchHold:2.0,
  repairNeed:28,
  eliteChance:0.34,eliteHpMul:2,eliteScrapMul:3,
  affixes:{armored:{name:'裝甲',color:'#9aa4b4'},frenzy:{name:'狂暴',color:'#ff5030'},cloaked:{name:'隱形',color:'#a080ff'}},
  stormChance:0.15,
  bossHp:42,bossAttackDur:3.6,
  rewards:{defend:4,search:3,repair:8,elite:6,boss:0},   // 過關額外零件
  camp:{restHearts:3},
  shop:{weapon:15,mod:10,heal:8,ammo:5,throw:5,planks:4,fuse:4},
};
