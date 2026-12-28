/* 撤離路線（節點地圖）資料表。
   rows＝地圖有幾排（最後一排是 BOSS）；每排 2–3 個節點，往右前進，每個節點連到下一排相鄰的 1–2 個。
   types：各節點類型的出現權重與從第幾排開始出現（fromRow，起點算第 1 排）。
   scale(d)：第 d 排戰鬥節點的強度。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.route={
  rows:11,depthMax:7,   // rows＝地圖有幾排（最後一排是 BOSS，所以要打 rows-1 個節點）｜depthMax＝最後一排的難度（中間照比例）｜看得到目前位置之後 sight 排，更遠的是問號
  sight:2,width:[[2,35],[3,45],[4,20]],branch:[[1,25],[2,50],[3,25]],   // width＝每一排幾個節點 [數量, 權重]｜branch＝每個節點往下一排連幾條 [數量, 權重]
  bossStage:{conductor:'subway',tanker:'gas'},   // 這些 BOSS 一定在這個場景
  types:{
    defend:{name:'守夜',icon:'守',color:'#7fa8d8',w:30,fromRow:1,desc:'撐過三波。'},
    search:{name:'搜索',icon:'搜',color:'#ffd24a',w:20,fromRow:1,desc:'場上有三個物資箱，邊打邊把它們打開（準心指著按住 E）（每個都有東西）。全部打開、清完怪才能走。'},
    repair:{name:'護衛',icon:'護',color:'#7fe0c0',w:16,fromRow:2,desc:'保護房間中央的發電機：有些怪會去打它而不是打你。守住的話備彈回滿。'},
    elite :{name:'菁英',icon:'菁',color:'#ff7050',w:15,fromRow:3,desc:'會出現帶星號的強怪（裝甲／狂暴／隱形）。清完可以選兩次強化。'},
    camp  :{name:'營地',icon:'營',color:'#9cff7a',w:11,fromRow:3,desc:'沒有戰鬥。休息回血、整備（三選一強化）、或補彈藥。'},
    shop  :{name:'商人',icon:'商',color:'#d8a850',w:11,fromRow:2,desc:'沒有戰鬥。用零件換武器、強化、補給。'},
    boss  :{name:'BOSS',icon:'王',color:'#ff2020',w:0, fromRow:99,desc:'路線終點。'},
  },
  /* 同類節點的另一種打法（一半機率出現）：不用清光怪 */
  variants:{
    survive :{name:'死守',icon:'撐',desc:'怪會一直來，不用殺光。撐到時間結束，牠們就會退走。'},
    breakout:{name:'突圍',icon:'突',desc:'門被木板封死。怪會一直來，不用殺光：把木板打爛就能走。木板在最遠處，前面的怪會擋子彈（麥格農可以貫穿）。'},
    hunt    :{name:'獵殺',icon:'獵',desc:'怪會一直來，不用殺光。開場不久戴皇冠的首領會出現，殺掉牠其他的就散了。清完選兩次強化。'},
    rush    :{name:'湧入',icon:'湧',desc:'不分波次，怪一直進來，不管場上已經有幾隻。殺夠數量牠們才會散；每殺幾隻會掉一份子彈。適合拚連殺。'},
    timed   :{name:'限時',icon:'時',desc:'固定數量的怪和一個倒數。殺怪、連殺、打破牆上的東西都會加時間；打警報器叫下一批提前進場。時間到就算失敗（沒有獎勵），提早清光有額外的零件。'},
    waves:{},crates:{}},
  bosses:{nest:{name:'蟲巢',desc:'本體躲在飛蟲後面。飛蟲會擋子彈：用麥格農貫穿、散彈或爆炸。'},maw:{name:'巨口',desc:'蓄力重砸可用重擊打斷；咆哮時射牠體內發光的核心。'},tanker:{name:'油罐',desc:'一路走過來，走到就全場爆炸。打掉血會漏油：點火燒牠。'},
conductor:{name:'列車長',desc:'車廂一節一節進站倒出怪，牠在最後一節。牠倒了其他的也跟著倒。'},
        hive:{name:'巢母',desc:'整個房間都是牠的身體。打觸手和尖刺扣共同血條，逼牠睜眼後集火眼睛。'}},
  /* 波次產生器：cost 每隻怪的成本｜from 第幾排開始出現｜max 單一批的上限｜budget＝[基礎, 每排加多少, 每波加多少] */
  waveGen:{cost:{shambler:1,runner:1.5,crawler:0.6,spitter:2.2,climber:1.6,bloater:2.2,sniper:2.6,wrecker:2.4,thief:2.6,howler:2.4,brute:6},
    from:{shambler:1,runner:1,crawler:2,climber:2,spitter:3,sniper:3,wrecker:3,thief:4,bloater:4,brute:5,howler:3},
    max:{spitter:2,sniper:2,bloater:3,brute:2,climber:4,crawler:8,howler:1},budget:[9,3.4,3]},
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
  rewards:{defend:5,search:4,repair:8,elite:8,boss:0},   // 過關額外零件
  camp:{restHearts:3},
  shop:{weapon:16,mod:12,heal:9,ammo:5,throw:6},
};
