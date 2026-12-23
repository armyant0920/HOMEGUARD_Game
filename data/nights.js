/* 夜晚（關卡）資料表：一夜一筆，全部撐過即通關。
   duration 夜晚秒數｜spawn 生怪間隔 [最短,最長] 秒｜dmgMul 怪物破門速度倍率
   theme：'blackout' 停電夜（開局電力歸零）｜'storm' 暴雨夜（撞門聲被雨聲蓋住、偶有閃電照亮全屋）
   boss：{hp,attackDur}，夜晚過 40% 時登場，沒殺掉不會天亮。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.nights=[
  {name:'第一夜',  desc:'只有零星幾隻。熟悉釘木板與聽聲辨位。',duration:60, spawn:[4.2,5.4],dmgMul:1.0},
  {name:'騷動',    desc:'出現動作很快的衝刺怪。',              duration:70, spawn:[3.6,4.8],dmgMul:1.1},
  {name:'停電夜',  desc:'開局沒有電。靠蠟燭、手電筒和保險絲。', duration:75, spawn:[3.3,4.5],dmgMul:1.15,theme:'blackout'},
  {name:'巨影',    desc:'有個大傢伙會進屋。沒殺掉牠不會天亮。', duration:80, spawn:[3.0,4.2],dmgMul:1.3, boss:{hp:22,attackDur:4}},
  {name:'暴雨夜',  desc:'雨聲蓋住撞門聲。畏光的東西開始出沒。', duration:85, spawn:[2.7,3.8],dmgMul:1.4, theme:'storm'},
  {name:'圍攻',    desc:'數量最多的一夜。',                    duration:90, spawn:[2.3,3.3],dmgMul:1.55},
  {name:'最後一夜',desc:'撐到天亮就有救援。牠也知道。',        duration:100,spawn:[2.2,3.2],dmgMul:1.7, boss:{hp:40,attackDur:3.2}},
];
