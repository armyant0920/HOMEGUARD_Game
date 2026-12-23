/* 起始裝備（跨局永久解鎖）。unlock：{night:n}＝曾撐過 n 夜；{win:1}＝曾通關；null＝一開始就有。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.kits=[
  {id:'std',   name:'標準',desc:'手槍 · 汽油彈 1 · 信號彈 1',weapons:['pistol'],throw:{molotov:1,flare:1},unlock:null},
  {id:'carp',  name:'木工',desc:'手槍＋釘槍 · 木板 9',       weapons:['pistol','nailgun'],planks:9,unlock:{night:3},lockText:'撐過 3 夜解鎖'},
  {id:'hunter',name:'獵人',desc:'手槍＋十字弓 · 汽油彈 3',   weapons:['pistol','crossbow'],throw:{molotov:3},unlock:{night:5},lockText:'撐過 5 夜解鎖'},
  {id:'vet',   name:'老兵',desc:'手槍＋散彈槍 · 只有 5 心',  weapons:['pistol','shotgun'],throw:{flare:2},hearts:5,unlock:{win:1},lockText:'通關解鎖'},
];
/* 夢魘難度（通關解鎖）：怪物破門更快、出現更密 */
HG_DATA.hard={dmgMul:1.25,spawnMul:0.82,unlock:{win:1},lockText:'通關解鎖'};
