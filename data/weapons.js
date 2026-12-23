/* 武器資料表。noise＝每發的噪音量（會加速附近門窗被破壞）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.weapons={
  pistol :{name:'手槍',  mag:7, startReserve:28,reloadT:1.0,dmg:2,knockback:0.55,fireRate:0.16,spread:0,  shake:0.3, noise:0.05,maxReserve:70, icon:'pistol', snd:'shot'},
  shotgun:{name:'散彈槍',mag:2, startReserve:6, reloadT:1.9,dmg:3,knockback:1.5, fireRate:0.75,spread:130,shake:0.7, noise:1.0, maxReserve:28, icon:'shotgun',snd:'shell'},
  smg    :{name:'衝鋒槍',mag:25,startReserve:50,reloadT:1.7,dmg:1,knockback:0.12,fireRate:0.07,spread:0,  shake:0.18,noise:0.12,maxReserve:160,icon:'smg',    snd:'smg'},
};
HG_DATA.weaponOrder=['pistol','shotgun','smg'];
/* 近戰推擊：無聲、有冷卻；只打得到已經靠近(adv>=minAdv)且在畫面內的怪 */
HG_DATA.melee={cooldown:2.5,minAdv:0.4,dmg:1,knock:0.3,stagger:0.9};
