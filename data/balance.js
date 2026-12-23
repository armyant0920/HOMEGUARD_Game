/* 平衡與手感參數（集中調整點）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.balance={
  camera:{keySpeed:1500,edge:36,edgeSpeed:800},          // A/D 平移速度；滑鼠貼邊平移的邊寬與速度(px/s)
  planks:{start:5,max:12},
  power:{start:100,max:100,drainPerRoom:0.45,nightly:40,generatorDrain:0.6}, // nightly＝每天入夜回復；有發電機則回滿且耗電打折
  light:{breakMul:0.75,flashR:140,candleR:180,dark:0.9}, // 亮燈時破門速度倍率；手電筒/蠟燭照明半徑；黑暗濃度
  /* 門窗耐久：hp[等級]（窗戶再乘 windowMul）；breakDps＝怪物每秒對門窗的基礎傷害 */
  portal:{hp:[12,18,26,36],windowMul:0.8,ventMul:0.5,breakDps:2.2,
    doorNames:['木門','加厚木門','鐵條門','鐵門'],windowNames:['玻璃窗','木條窗','鐵絲網窗','鐵窗'],ventNames:['通風口','加固通風口','鐵柵通風口','焊死的通風口'],
    upgradeCost:[5,9,14],
    traps:{bear:{name:'捕獸夾',cost:6,dmg:2,stun:2.5},barrel:{name:'汽油桶',cost:8,dmg:4,r:220}}},
  barricade:{hold:1.1,maxBoards:3,boardHp:6},            // 按住秒數；每扇門窗木板上限；每片木板的耐久
  noise:{breakBoost:0.5,range:1440},                     // 噪音 1.0 在原地相當於多被破壞幾秒；影響距離(px)
  feel:{hitstopKill:0.05,hitstopCrit:0.035},
  pickups:{max:2,every:14,planks:{amt:3,w:20},fuse:{amt:35,w:12},throwW:7},
  /* 白天 */
  day:{ap:4,restHearts:2,generatorCost:12,turretCost:16,searchlightCost:10,
    scavenge:{scrap:[3,6],hurtChance:0.2,weaponChance:0.35,modChance:0.25,throwChance:0.2,planks:4,fuse:35}},
  mimic:{fromNight:4,chance:0.1,life:10},               // 補給箱有 chance 機率是擬態者；放著 life 秒不理會自己現形
  storm:{thudVol:0.25,lightning:[6,11]},
};
