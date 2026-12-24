/* 群戰模式資料表：單一房間、怪物有真實位置（左右 u：-1..1、遠近 z：0 遠 .. 1 貼臉）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.arena={
  hearts:6,atkZ:0.9,maxAlive:16,waveHeal:1,   // waveHeal＝每清完一波回幾心
  /* 武器：dmg 傷害｜rate 射擊間隔｜mag 彈匣｜reload 裝填秒數（shell:true＝一發一發裝）｜reserve 備彈(-1 無限)
     knock 擊退（z 單位）｜stun 硬直秒數｜crit 爆頭倍率｜radius 範圍（畫面像素，散彈）｜near 貼臉加成：傷害與擊退從 [遠,近] 內插
     pierce 貫穿｜slow 每發緩速｜heat 連射擴散上限(px) */
  weapons:{
    pistol :{name:'手槍',  dmg:2.6,rate:0.22, mag:10,reload:0.9, reserve:-1, knock:0.035,stun:0.14,crit:2.2,kick:0.5},
    shotgun:{name:'散彈槍',dmg:4,  rate:0.55, mag:6, reload:0.3, shell:true,reserve:36,knock:0.07,stun:0.55,crit:1.3,radius:60,near:[1,3.3],nearKnock:[1,4],kick:1.6,gib:true},
    smg    :{name:'衝鋒槍',dmg:1.7,rate:0.062,mag:36,reload:1.3, reserve:216,knock:0.01,stun:0.05,crit:1.6,slow:0.22,heat:13,kick:0.28},
    magnum :{name:'麥格農',dmg:9,  rate:0.5,  mag:6, reload:1.5, reserve:30, knock:0.15,stun:0.4, crit:2.0,pierce:true,kick:1.25},
  },
  weaponOrder:['pistol','shotgun','smg','magnum'],
  shove:{cd:3,minZ:0.68,knock:0.3,stun:0.75,dmg:1},
  molotov:{start:1,max:4,dur:5,ru:0.3,rz:0.16,dps:3.2},
  /* 怪物：hp｜spd 每秒前進的 z｜dmg 攻擊扣幾心｜kb 擊退抗性(1 正常)｜hw/h 判定框(造型像素，半寬/高)｜score */
  monsters:{
    shambler:{name:'遊蕩者',hp:9, spd:0.075,dmg:1,kb:1,  hw:9, h:52,score:10},
    runner  :{name:'衝刺者',hp:5, spd:0.2,  dmg:1,kb:1.3,hw:7, h:54,score:15,leapZ:0.52,zig:0.5},
    crawler :{name:'爬行者',hp:3, spd:0.27, dmg:1,kb:1.4,hw:15,h:16,score:8},
    spitter :{name:'吐酸者',hp:9, spd:0.075,dmg:1,kb:1,  hw:9, h:56,score:20,holdZ:0.4,spitEvery:3.2},
    bloater :{name:'膨脹者',hp:12,spd:0.06, dmg:2,kb:0.6,hw:17,h:50,score:20,boom:{ru:0.34,rz:0.2,dmg:9}},
    brute   :{name:'巨怪',  hp:56,spd:0.05, dmg:2,kb:0.3,hw:24,h:78,score:60,chargeZ:0.42,chargeSpd:0.75,armorHead:true},   // armorHead：平常沒有爆頭，只有張嘴蓄力/攻擊時打腹部巨口才算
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
