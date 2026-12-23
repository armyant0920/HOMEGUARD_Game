/* 武器資料表。
   noise＝每發噪音量（加速附近門窗被破壞）；pickupAmt/pickupW＝夜間補給箱的數量與機率權重。
   特殊欄位：pierce 貫穿同一點上的所有怪｜nail 打在門窗上補木板耐久｜recover 擊殺後回收彈藥的機率。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.weapons={
  pistol  :{name:'手槍',  mag:7, startReserve:28,reloadT:1.0,dmg:2,knockback:0.55,fireRate:0.16,spread:0,  shake:0.3, noise:0.05,maxReserve:70, icon:'pistol',  snd:'shot',    pickupAmt:14,pickupW:33},
  shotgun :{name:'散彈槍',mag:2, startReserve:8, reloadT:1.9,dmg:3,knockback:1.5, fireRate:0.75,spread:130,shake:0.7, noise:1.0, maxReserve:28, icon:'shotgun', snd:'shell',   pickupAmt:4, pickupW:15},
  smg     :{name:'衝鋒槍',mag:25,startReserve:50,reloadT:1.7,dmg:1,knockback:0.12,fireRate:0.07,spread:0,  shake:0.18,noise:0.12,maxReserve:160,icon:'smg',     snd:'smg',     pickupAmt:40,pickupW:20},
  revolver:{name:'左輪',  mag:6, startReserve:18,reloadT:2.2,dmg:5,knockback:0.9, fireRate:0.42,spread:0,  shake:0.6, noise:0.5, maxReserve:48, icon:'revolver',snd:'revolver',pickupAmt:8, pickupW:18,pierce:true},
  nailgun :{name:'釘槍',  mag:20,startReserve:40,reloadT:1.4,dmg:1,knockback:0.2, fireRate:0.2, spread:0,  shake:0.12,noise:0.03,maxReserve:120,icon:'nailgun', snd:'nail',    pickupAmt:30,pickupW:18,nail:1.5},
  crossbow:{name:'十字弓',mag:1, startReserve:9, reloadT:0.9,dmg:5,knockback:1.0, fireRate:0.2, spread:0,  shake:0.25,noise:0,   maxReserve:20, icon:'crossbow',snd:'bow',     pickupAmt:4, pickupW:14,recover:0.7},
};
HG_DATA.weaponOrder=['pistol','shotgun','smg','revolver','nailgun','crossbow'];
HG_DATA.startWeapons=['pistol'];   // 開局持有；其餘靠白天搜刮取得
HG_DATA.maxLoadout=3;              // 夜晚最多攜帶幾把
/* 近戰推擊：無聲、有冷卻；只打得到已經靠近(adv>=minAdv)且在畫面內的怪 */
HG_DATA.melee={cooldown:2.5,minAdv:0.4,dmg:1,knock:0.3,stagger:0.9};
/* 自動砲塔（工作台建造，每間房一座） */
HG_DATA.turret={rate:1.0,dmg:1,knockback:0.3};
/* 武器配件：白天搜刮取得，自動裝到一把適用的已持有武器上（每把最多 maxMods 個）。
   ok(w)＝是否適用（看原始數值）；apply(w)＝改寫該武器的實際數值。 */
HG_DATA.maxMods=2;
HG_DATA.mods={
  extmag  :{name:'擴充彈匣',ok:w=>w.mag>1,      apply:w=>{w.mag=Math.ceil(w.mag*1.5);}},
  silencer:{name:'消音器',  ok:w=>w.noise>=0.05,apply:w=>{w.noise*=0.3;}},
  laser   :{name:'雷射瞄具',ok:w=>!w.spread,    apply:w=>{w.critMul=3;}},                         // 爆頭 3 倍
  slug    :{name:'獨頭彈',  ok:w=>w.spread>0,   apply:w=>{w.spread=0;w.dmg=7;w.pierce=true;}},    // 散彈改單點高傷貫穿
};
/* 投擲物：G 投擲、Q 切換。molotov 在落點留下火焰；flare 讓整間房亮起來（不耗電，畏光者會被定住）。 */
HG_DATA.throwables={
  molotov:{name:'汽油彈',max:4,dur:6,r:130,tick:0.5,dmg:1},
  flare  :{name:'信號彈',max:4,dur:10},
};
HG_DATA.throwOrder=['molotov','flare'];
/* 主動裝填：裝填進度落在 [from,to] 之間再按一次 R＝立刻完成；按錯多罰 penalty 秒 */
HG_DATA.activeReload={from:0.45,to:0.64,penalty:0.35};
