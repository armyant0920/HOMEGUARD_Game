/* 撤離路線（節點地圖）資料表。
   路線邊走邊產生：每到一站才決定接下來的 1–3 個選項，再往後只顯示問號。
   types：各節點類型的出現權重與從第幾排開始出現（fromRow，起點算第 1 排）。
   scale(d)：第 d 排戰鬥節點的強度。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.route={
  steps:10,   // steps＝終點 BOSS 之前要走幾站（終點的難度是 data/arena.js 的 depthCap，中間照比例）
  branch:[[1,25],[2,50],[3,25]],   // 每個節點之後有幾條路 [數量, 權重]。路線是邊走邊產生的，不會匯合
  bossChoices:3,   // 終點給幾隻 BOSS 讓你選
  bossStage:{conductor:'subway',tanker:'gas'},   // 這些 BOSS 一定在這個場景
  /* 依玩家當時的狀況調整「下一步會出現什麼」的機率（只調機率）：
     血 ≤ 上限的 hurtAt → 營地的權重 ×camp｜零件 ≥ richAt → 商人 ×shop｜血滿而且槍的升級次數 ≥ 站數×strongUps → 菁英 ×elite */
  adapt:{hurtAt:0.5,camp:3,richAt:40,shop:2.5,strongUps:2,elite:2},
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
    /* 突圍已經不會出現（玩家覺得無聊：對著木板一直開槍）；規則還留著，要用再加回 js/route.js 的 vr */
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
    max:{spitter:2,sniper:2,bloater:3,brute:2,climber:4,crawler:8,howler:1},budget:[10,4.2,3]},
  /* 編隊（一般難度用；怪少的時候讓牠們「有形狀」地來，每種形狀對應一把槍的用途）。
     每個編隊：w 權重｜from 第幾級難度起｜cost 佔多少預算｜parts＝[{k 怪種（陣列＝隨機挑一種）, n 幾隻, gap 每隻隔幾秒, dt 比編隊開始晚幾秒, same 走同一條線（排成一列）, spread 並排時左右隔多遠, at 從哪種入口}]
     line 排成一列（貫穿）｜screen 前面擋、後面打（貫穿、榴彈、先殺後排）｜clump 擠成一團（散彈、電弧、爆炸）｜pincer 兩邊同時（緩速、擊退）｜swarm 一堆小的｜solo 單獨一隻特殊的 */
  /* stinger＝衝刺者不排進編隊：牠是怪堆裡的偷襲者。每個編隊出現後有 chance 的機率，隔 dt 秒從窗戶單獨來一隻（不會連續兩個編隊都有） */
  forms:{gap:[5,8],budgetMul:0.75,stinger:{k:'runner',chance:0.45,cost:1.5,dt:[2,4.5]},   // gap＝兩個編隊之間隔幾秒｜budgetMul＝編隊的預算再乘這個（編隊比散著來的難打）
    line:{w:3,from:1,cost:3.5,parts:[{k:['shambler'],n:3,gap:0.45,same:true,at:'door'}]},
    clump:{w:3,from:1,cost:3,parts:[{k:['shambler'],n:3,gap:0.1,spread:0.11,at:'door'}]},
    pincer:{w:2,from:1,cost:2.4,parts:[{k:['shambler'],n:1,at:'winL'},{k:['shambler'],n:1,at:'winR'}]},
    swarm:{w:2,from:2,cost:2.6,parts:[{k:['crawler'],n:4,gap:0.3,at:'vent'}]},
    screen:{w:3,from:3,cost:5,parts:[{k:['wrecker','shambler'],n:1,same:true,at:'door'},{k:['spitter','sniper'],n:1,dt:1.6,same:true,at:'door'}]},
    escort:{w:2,from:5,cost:8.5,parts:[{k:['brute'],n:1,same:true,at:'door'},{k:['spitter','howler'],n:1,dt:2.5,same:true,at:'door'}]},
    solo:{w:2,from:3,cost:2.5,parts:[{k:['bloater','thief','climber','howler'],n:1,at:'door'}]}},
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
