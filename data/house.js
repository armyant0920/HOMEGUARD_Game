/* 守家模式（v2）資料表：用群戰引擎打的七夜守家。三個房間同時運作，玩家一次只在其中一間。
   rooms：房間與它用的場景主題（AR.stages 的 id）。每間的 door 是通往走廊的室內門（別間的怪會從這裡追過來），
          窗戶與通風口是對外的入口，可以釘木板、升級。
   ent：對外入口的耐久＝hp[等級]；nail＝釘一片木板回復多少（每級木板強化 +nailUp）；nailTime 秒；openHp＝把破口重新釘上後的耐久
        breakDps＝一隻怪每秒對入口的傷害（依怪種倍率 kindMul）；bored＝在同一個入口打多久沒進展就會改找更弱的入口
   nights：bossHp＝BOSS 血量倍率（守家時武器比較少）｜dur 秒｜rate 每 1 成本隔幾秒出一隻（成本表沿用 route.waveGen.cost，夜數當作深度）｜boss：'maw' 或 'hive'｜dark：開局全屋沒電
   power：max 電力｜drain 每間亮燈的房間每秒耗電｜genMul 發電機各級的耗電倍率｜fuse 撿到保險絲回多少｜nightly 每晚回多少
   turret：各級的 [傷害, 間隔秒]；只有亮燈的房間會運作。不在場的房間，砲塔照樣射擊。
   absent：不在場的房間裡，怪走到底要幾倍時間（越小越快）｜travel 從別間追到你這間的秒數
   day：白天行動點與各項價格（零件）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.house={
  rooms:[{name:'客廳',stage:'h_living'},{name:'臥室',stage:'h_bed'},{name:'廚房',stage:'h_kitchen'}],
  ent:{hp:[30,70,130,220],names:['原本的窗','木條','鐵條','鐵板'],nail:35,nailUp:18,nailTime:0.9,openHp:35,breakDps:3,kindMul:{brute:3,runner:1.3,crawler:0.7,bloater:1.5},bored:9},
  nights:[
    {name:'第一夜',  dur:60, rate:2.7},
    {name:'騷動',    dur:70, rate:2.2},
    {name:'圍屋',    dur:75, rate:1.9},
    {name:'巨影',    dur:80, rate:1.9,boss:'maw',bossHp:0.6},
    {name:'停電夜',  dur:85, rate:1.6,dark:true},
    {name:'圍攻',    dur:90, rate:1.35},
    {name:'最後一夜',dur:100,rate:1.4,boss:'hive',bossHp:0.75},
  ],
  power:{max:100,drain:0.55,genMul:[1,0.6,0.4],fuse:30,nightly:60},
  turret:[[0,0],[2,0.9],[3,0.7],[4,0.5]],
  absent:{slow:1.6,travel:2.2},
  planks:{start:4,max:12,daily:2},
  day:{ap:4,rest:2,scavenge:{scrap:[4,7],hurt:0.15,weapon:0.35},upgrade:[6,11,18],turret:[14,12,16],generator:[10,14],barrels:4,perk:8,nailUp:[7,10],lootUp:[7,10]},
};
