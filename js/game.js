"use strict";
/* 遊戲狀態與夜晚規則：資料表載入、生成、傷害、主更新、玩家動作。
   座標一律用「世界座標」：三間房橫向接成一張長景，鏡頭 G.camX 在其上平移。
   流程：夜晚(state='playing') → 天亮 → 白天(state='day'，見 js/day.js) → 下一夜 … 全部撐過＝通關。 */
const WEAPONS=HG_DATA.weapons,WORDER=HG_DATA.weaponOrder,MELEE=HG_DATA.melee,TURRET=HG_DATA.turret;
const MONSTERS=HG_DATA.monsters,BOSS=HG_DATA.boss,BAL=HG_DATA.balance,NIGHTS=HG_DATA.nights;
const BOSS_SPRITE=BOSS.sprite,MODS=HG_DATA.mods,THROW=HG_DATA.throwables,TORDER=HG_DATA.throwOrder,KITS=HG_DATA.kits,ARL=HG_DATA.activeReload;
for(const k in WEAPONS)WEAPONS[k].key=k;
const ROUTE=HG_DATA.route,BOSSES=HG_DATA.bosses;
/* 地點：內建 data/locations.js，可被關卡編輯器存在 localStorage 的版本覆蓋 */
let LOCS=HG_DATA.locations;
try{const j=JSON.parse(localStorage.getItem('homeguard_locations'));if(j&&Object.keys(j).length)LOCS=Object.assign({},LOCS,j);}catch(e){}
let ROOMS=[],PORTALS=[],WORLD_W=ROOM_W,CAM_MAX=0,LOC=null,LOC_ID='';
/* 切換地點：把房間內座標換算成長景的世界座標，並重建門窗清單（門窗狀態全部歸零） */
function setLocation(id){
  if(!LOCS[id])id=Object.keys(LOCS)[0];
  LOC=LOCS[id];LOC_ID=id;
  ROOMS=LOC.rooms.map((r,i)=>{const ox=i*ROOM_W;return{
    name:r.name,tint:r.tint,ox,lightOn:true,flareT:0,
    sw:r.sw?{x:r.sw.x+ox,y:r.sw.y,w:36,h:46}:null,
    portals:(r.portals||[]).map((p,j)=>({id:p.id||(id+i+'_'+j),type:p.type,x:p.x+ox,y:p.y,w:p.w,h:p.h,room:i,level:0,hp:0,boardHp:0,broken:false,trap:null,trapArmed:false})),
    candles:(r.candles||[]).map(c=>({x:c.x+ox,y:c.y,lit:true})),
    furniture:(r.furniture||[]).map(f=>Object.assign({},f,{x:f.x+ox})),
    spots:(r.spots||[]).map(q=>({x:q.x+ox,y:q.y,room:i}))};});
  WORLD_W=ROOMS.length*ROOM_W;CAM_MAX=WORLD_W-W;
  PORTALS=[];for(const r of ROOMS)for(const p of r.portals){p.hp=portalMax(p);PORTALS.push(p);}
}
function portalById(id){for(const p of PORTALS)if(p.id===id)return p;return null;}
function roomAt(wx){return clamp(Math.floor(wx/ROOM_W),0,ROOMS.length-1);}
function viewRoom(){return roomAt(G.camX+W/2);}
function roomCx(i){return ROOMS[i].ox+ROOM_W/2;}
function portalAt(wx,wy){for(const p of PORTALS)if(wx>=p.x&&wx<=p.x+p.w&&wy>=p.y&&wy<=p.y+p.h)return p;return null;}

/* ---------------- 門窗耐久 / 木板 ---------------- */
function portalMul(type){return type==='door'?1:type==='vent'?BAL.portal.ventMul:BAL.portal.windowMul;}
function portalNames(type){return type==='door'?BAL.portal.doorNames:type==='vent'?BAL.portal.ventNames:BAL.portal.windowNames;}
function portalMax(p){return Math.round(BAL.portal.hp[p.level]*portalMul(p.type));}
function portalName(p){return portalNames(p.type)[p.level];}
function boardsOf(p){return Math.ceil(p.boardHp/BAL.barricade.boardHp-1e-6);}
function canBoard(p){const t=G.threats[p.id];return boardsOf(p)<BAL.barricade.maxBoards&&(!t||t.st==='breaking');}
function addBoardHp(p,amt){p.boardHp=Math.min(BAL.barricade.boardHp*BAL.barricade.maxBoards,p.boardHp+amt);if(p.boardHp>0)p.broken=false;}
/* 傷害先吃木板，再吃門窗本體；本體歸零＝破口（整夜敞開，除非再釘木板或隔天修補） */
function damagePortal(p,d){
  if(p.boardHp>0){const b0=boardsOf(p);p.boardHp=Math.max(0,p.boardHp-d);if(boardsOf(p)<b0){sfxAt(p.x+p.w/2,'crack');spawnPlankBits(p);}return;}
  p.hp=Math.max(0,p.hp-d);if(p.hp<=0)p.broken=true;
}

/* ---------------- 狀態 ---------------- */
let state='title',menuView='main',pausedFrom='playing',G;
function newGame(mode){
  mode=mode||META.mode||'house';
  if(mode==='arena'){arenaStart();return;}
  if(mode==='route'){routeStart();return;}
  if(mode==='house'&&typeof houseStart==='function'&&!window.HOUSE_LEGACY){houseStart();return;}
  const weapons={};for(const k of WORDER)weapons[k]={mag:WEAPONS[k].mag,reserve:WEAPONS[k].startReserve};
  let kit=KITS.find(k=>k.id===META.kit&&isUnlocked(k.unlock))||KITS[0];
  const owned=kit.weapons.slice(),hp=kit.hearts||6,thr={};for(const k of TORDER)thr[k]=(kit.throw&&kit.throw[k])||0;
  setLocation('house');
  G={mode,enc:null,obj:null,holdT:0,holdTarget:null,map:null,menu:null,mapLog:'',cleared:0,camX:0,camTo:null,hearts:hp,maxHearts:hp,weapon:owned[0],weapons,owned,loadout:owned.slice(0,HG_DATA.maxLoadout),
    hard:META.hard&&isUnlocked(HG_DATA.hard.unlock),kit:kit.id,
    mods:{},wdef:{},throw:thr,throwSel:TORDER.find(k=>thr[k]>0)||TORDER[0],fires:[],lights:{},   // lights[房間]＝探照燈
    reloadDur:0,reloadTried:false,
    reloading:0,reloadFor:null,fireCd:0,emptyCd:0,holdFire:false,
    holdBar:false,barT:0,barPortal:null,hammerT:0,           // 加固（按住右鍵）
    planks:kit.planks||BAL.planks.start,power:BAL.power.start,scrap:0,meleeCd:0,
    generator:false,turrets:{},                              // turrets[房間索引]={cd}
    night:1,nightT:0,dawn:false,bossDone:false,ending:false,lightning:0,lightningT:8,
    ap:0,dayLog:[],daySel:{room:0,portal:null},firstScavenge:true,
    score:0,time:0,spawnT:2.5,mouse:{x:480,y:300},mouseIn:true,keys:{},
    threats:{},pickups:[],boss:null,fx:[],parts:[],
    intermission:0,banner:'',bannerT:0,shake:0,flash:0,hitstop:0,recoil:0};
  rebuildWeapons();TL.start(mode,{kit:kit.id,hard:!!G.hard});
  if(mode==='route')startRoute();else startNight();
}
/* 遊玩紀錄的定時快照（守家 / 路線模式） */
function tlSnap(){const m=[];for(const id in G.threats){const t=G.threats[id];if(t.st!=='dead')m.push([t.kind.slice(0,2),t.room,t.st,+t.adv.toFixed(2)]);}
  return{n:m.length,hp:G.hearts,w:G.weapon,cam:G.camX|0,pw:G.power|0,pl:G.planks,sc:G.scrap,night:G.night,m};}
const NIGHT=()=>G.enc;   // 目前這場遭遇的參數（守家模式＝今晚；路線模式＝這個節點）
/* 依配件算出每把武器的實際數值（G.wdef）；裝上/拆下配件後呼叫 */
function rebuildWeapons(){for(const k of WORDER){const w=Object.assign({},WEAPONS[k]);for(const m of(G.mods[k]||[]))MODS[m].apply(w);G.wdef[k]=w;const s=G.weapons[k];if(s.mag>w.mag)s.mag=w.mag;}}
/* 守家模式：依 data/nights.js 開始第 G.night 夜 */
function startNight(){
  const N=NIGHTS[G.night-1];
  if(G.night>1)G.power=G.generator?BAL.power.max:Math.min(BAL.power.max,G.power+BAL.power.nightly);
  startEncounter(Object.assign({type:'defend',title:'第 '+G.night+' 夜 — '+N.name,bossKind:'maw'},N));
}
/* 開始一場遭遇。enc：{type:'defend'|'search'|'repair'|'boss', duration, spawn:[a,b], dmgMul, theme, boss:{hp,attackDur}, bossKind, elite, title} */
function startEncounter(enc){
  G.enc=enc;G.bossSpawned=false;G.encT0=G.time;TL.ev('enc',{title:enc.title,type:enc.type,night:G.night,loc:LOC_ID,hp:G.hearts});
  G.nightT=enc.duration||1;G.dawn=false;G.bossDone=false;G.ending=false;G.spawnT=2.5;G.intermission=0;
  G.threats={};G.pickups=[];G.boss=null;G.fx=[];G.parts=[];G.fires=[];G.keys={};G.holdFire=false;G.holdBar=false;G.holdT=0;G.holdTarget=null;
  G.reloading=0;G.reloadFor=null;G.lightning=0;G.lightningT=rand(4,8);G.camX=0;G.camTo=null;G.mimicN=0;
  if(enc.theme==='blackout'||LOC.noPower)G.power=0;
  for(const r of ROOMS){r.lightOn=G.power>0&&!!r.sw;r.flareT=0;for(const c of r.candles)c.lit=true;}
  for(const p of PORTALS)p.trapArmed=!!p.trap;
  for(const i in G.turrets)G.turrets[i].cd=1;
  if(G.loadout.indexOf(G.weapon)<0)G.weapon=G.loadout[0];
  // 目標
  G.obj=null;
  if(enc.type==='search'){const all=[];for(const r of ROOMS)for(const q of r.spots)all.push({x:q.x,y:q.y,room:q.room,has:false,done:false});
    for(let i=all.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[all[i],all[j]]=[all[j],all[i]];}
    const need=Math.min(ROUTE.searchNeed,all.length);for(let i=0;i<need;i++)all[i].has=true;
    G.obj={kind:'search',need,found:0,spots:all};}
  else if(enc.type==='repair'){const f=LOC.fix||{room:0,x:480,y:330,name:'機器'},room=Math.min(f.room,ROOMS.length-1);
    G.obj={kind:'repair',need:ROUTE.repairNeed,prog:0,x:ROOMS[room].ox+f.x,y:f.y,room,name:f.name};}
  state='playing';setBanner(enc.title,2.4);
}
const wpDef=()=>G.wdef[G.weapon],wpState=()=>G.weapons[G.weapon];
const mouseW=()=>({x:G.mouse.x+G.camX,y:G.mouse.y});
function setBanner(text,t){G.banner=text;G.bannerT=t;}
function isLitRoom(i){return ROOMS[i].lightOn||G.lightning>0||ROOMS[i].flareT>0||!!G.lights[i];}   // 看得見＝開燈/閃電/信號彈/探照燈
function saveRecord(n){if(n>META.bestNight){META.bestNight=n;saveMeta();}if(n>(BEST.night||0)||(n===(BEST.night||0)&&G.score>BEST.score))BEST={score:G.score,night:n};saveBest();}
function die(){state='gameover';sfx.lose();TL.ev('end',{result:'dead',night:G.night,cleared:G.cleared});if(G.mode==='route'){if(G.cleared>(META.bestRoute||0)){META.bestRoute=G.cleared;saveMeta();}}else saveRecord(G.night-1);}   // 紀錄＝撐過幾夜／幾個節點
function selectWeapon(w){if(G.weapon===w||G.loadout.indexOf(w)<0)return;G.weapon=w;G.reloading=0;G.reloadFor=null;sfx.swap();}

/* ---------------- 生成 ---------------- */
function pickKind(){let tot=0;const ok=[];for(const k in MONSTERS){const M=MONSTERS[k];if(M.weight>0&&G.night>=M.fromNight){ok.push(k);tot+=M.weight;}}
  let r=Math.random()*tot;for(const k of ok){r-=MONSTERS[k].weight;if(r<=0)return k;}return ok[0];}
function spawnThreat(kindOverride){
  const all=PORTALS.filter(p=>!G.threats[p.id]);if(!all.length)return null;
  let kind=kindOverride||pickKind();
  // 入口限制：爬行者只走通風口、吐酸者只待在窗外、其他怪不走通風口；沒有合適入口就退回普通怪
  const fits=k=>{const M=MONSTERS[k];return all.filter(p=>M.vent?p.type==='vent':M.perch?p.type==='window':p.type!=='vent');};
  let free=fits(kind);if(!free.length){kind='normal';free=fits(kind);if(!free.length){kind='crawler';free=fits(kind);if(!free.length)return null;}}
  const p=free[(Math.random()*free.length)|0],M=MONSTERS[kind];
  let hp=p.type==='door'?M.hpDoor:M.hpWin,elite=null;
  if(G.enc.elite&&!kindOverride&&Math.random()<ROUTE.eliteChance){const ks=Object.keys(ROUTE.affixes);elite=ks[(Math.random()*ks.length)|0];hp*=ROUTE.eliteHpMul;}
  const t=G.threats[p.id]={portalId:p.id,p,room:p.room,type:p.type,kind,
    st:M.perch?'perch':'breaking',stT:0,spitT:M.perch?M.perch.every:0,spitN:0,thudT:0.4,noiseFlash:0,litT:0,frozen:false,screamT:M.scream?M.scream.every*0.6:0,
    adv:0,advSpeed:1/M.atkDur*(elite==='frenzy'?1.6:1),atkDur:M.atkDur,elite,
    hp,maxHp:hp,wob:Math.random()*6.28,hitFlash:0,hitRot:0};
  TL.ev('spawn',{k:kind,room:p.room,at:p.type});
  sfxAt(p.x+p.w/2,'alert');return t;
}
function spawnPickup(){
  if(G.pickups.length>=BAL.pickups.max)return;
  const fake=G.night>=BAL.mimic.fromNight&&Math.random()<BAL.mimic.chance;   // 擬態者偽裝成補給箱
  const tb=G.loadout.map(k=>({kind:'ammo',wep:k,amt:WEAPONS[k].pickupAmt,w:WEAPONS[k].pickupW}));
  for(const k of TORDER)if(G.throw[k]<THROW[k].max)tb.push({kind:'throw',which:k,amt:1,w:BAL.pickups.throwW});
  tb.push({kind:'planks',amt:BAL.pickups.planks.amt,w:BAL.pickups.planks.w});if(!LOC.noPower)tb.push({kind:'fuse',amt:BAL.pickups.fuse.amt,w:BAL.pickups.fuse.w});
  let tot=0;for(const e of tb)tot+=e.w;let r=Math.random()*tot,pick=tb[0];
  for(const e of tb){r-=e.w;if(r<=0){pick=e;break;}}
  const room=(Math.random()*ROOMS.length)|0;
  G.pickups.push({kind:pick.kind,wep:pick.wep,which:pick.which,amt:pick.amt,x:ROOMS[room].ox+rand(120,760),y:rand(300,400),t:0,fake,room});
}
/* 擬態者現形：bitten＝玩家伸手去撿（被咬一口） */
function revealMimic(pk,bitten){
  const id='mimic'+(G.mimicN++),M=MONSTERS.mimic,p={id,type:'none',x:pk.x,y:pk.y-30,w:0,h:0,room:pk.room,hp:1,boardHp:0};
  G.threats[id]={portalId:id,p,room:pk.room,type:'none',kind:'mimic',st:'approach',stT:0,spitT:0,spitN:0,thudT:9,noiseFlash:0,litT:0,frozen:false,screamT:0,
    adv:bitten?0.5:0.3,advSpeed:1/M.atkDur,atkDur:M.atkDur,elite:null,hp:M.hpDoor,maxHp:M.hpDoor,wob:0,hitFlash:0.2,hitRot:0};
  sfxAt(pk.x,'breach');G.fx.push({x:pk.x,y:pk.y-50,t:0,life:0.9,kind:'text',text:'擬態者！'});
  if(bitten)hurtPlayer(pk.room,1,'mimic');
}
function spawnBoss(){const E=G.enc,B=BOSSES[E.bossKind]||BOSSES.maw,hp=Math.round(E.boss.hp*(B.hpMul||1)),dur=E.boss.attackDur*(B.attackMul||1);
  G.boss={kind:E.bossKind||'maw',def:B,room:(Math.random()*ROOMS.length)|0,hp,maxHp:hp,attackT:dur,attackDur:dur,baseDur:dur,st:'approach',stT:0,poise:0,roars:0,darkT:0,wob:rand(0,6.28),lunge:0,hitFlash:0};
  if(B.killsLight)ROOMS[G.boss.room].lightOn=false;
  setBanner('!! '+B.name+' 來襲 !!',2.2);sfxAt(roomCx(G.boss.room),'boss');}
/* BOSS 目前是否在亮處（暗影只有這時才會受傷）：房間看得見，或該房有點著的蠟燭 */
function bossLit(b){return isLitRoom(b.room)||ROOMS[b.room].candles.some(c=>c.lit);}

/* ---------------- 粒子（血花 / 碎塊） ---------------- */
function spawnParts(x,y,n,floorY,big,colors){
  for(let i=0;i<n;i++){const gib=big&&Math.random()<0.6;
    G.parts.push({x,y,vx:rand(-240,240)*(big?1:0.5),vy:rand(big?-420:-200,-40),floorY,t:0,life:rand(0.5,1.0),
      size:gib?rand(5,10):rand(2,4),c:colors?colors[(Math.random()*colors.length)|0]:gib?(Math.random()<0.5?'#edeff5':'#9097ac'):(Math.random()<0.7?'#b01018':'#6a0a10')});}
}
function spawnPlankBits(p){for(let i=0;i<8;i++)G.parts.push({x:p.x+rand(0,p.w),y:p.y+rand(p.h*0.2,p.h*0.8),vx:rand(-160,160),vy:rand(-260,-40),floorY:p.y+p.h,t:0,life:rand(0.5,0.9),size:rand(4,9),c:'#8a6a3a'});}

/* ---------------- 傷害 / FSM 影響 ---------------- */
const SHOOTABLE=t=>t.st!=='breaking'&&t.st!=='dead';
const EXPLOSION_WEP={dmg:0,knockback:1.5,raw:true};   // raw＝無視裝甲詞綴
function explode(t){                       // 膨脹者爆炸：炸到其他怪，也炸到自己還貼著的門窗
  const E=MONSTERS[t.kind].explode,c=mCenter(t);
  G.fx.push({x:c.x,y:c.y,t:0,life:0.35,kind:'blast',r:E.r});G.shake=Math.max(G.shake,0.9);sfxAt(c.x,'boom');
  spawnParts(c.x,c.y,16,mGeom(t).by,true,['#b8d070','#7a9a30','#b01018']);
  if(t.adv<0.35){damagePortal(t.p,E.door);t.p._flash=0.35;}
  EXPLOSION_WEP.dmg=E.dmg;
  for(const id in G.threats){const o=G.threats[id];if(o!==t&&SHOOTABLE(o)){const oc=mCenter(o);if(dist(oc,c)<=E.r)hitMonster(o,EXPLOSION_WEP,false,oc.x,oc.y);}}
}
function killMonster(t,heavy){
  const g=mGeom(t),c=mCenter(t),M=MONSTERS[t.kind];
  const scrap=M.scrap*(t.elite?ROUTE.eliteScrapMul:1);
  t.st='dead';t.stT=0.45;G.score++;G.scrap+=scrap;G.flash=0.25;
  G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopKill*(heavy?1.6:1));G.shake=Math.max(G.shake,heavy?0.6:0.35);
  spawnParts(c.x,c.y,Math.round(12*M.size),g.by,true);
  G.fx.push({x:c.x,y:c.y-30,t:0,life:0.8,kind:'text',text:'+'+scrap+' 零件'});
  sfxAt(c.x,'kill');TL.ev('kill',{k:t.kind,w:G._src||G.weapon,room:t.room,adv:+t.adv.toFixed(2)});
  if(M.explode)explode(t);
}
function hitMonster(t,wep,crit,hx,hy){
  if(!SHOOTABLE(t))return;
  if(t.elite==='armored'&&!crit&&!wep.raw){sfx.clang();t.hitFlash=0.08;G.fx.push({x:hx,y:hy-10,t:0,life:0.5,kind:'text',text:'裝甲：打頭'});return;}   // 裝甲：只吃爆頭、爆炸與火
  G._h=(G._h||0)+1;if(crit)G._c=1;
  const dmg=wep.dmg*(crit?(wep.critMul||2):1);t.hp-=dmg;t.hitFlash=0.16;
  t.hitRot=crit?-0.22:(hx<mGeom(t).cx?0.08:-0.08);            // 爆頭後仰；身體依命中側偏轉
  spawnParts(hx,hy,crit?7:4,mGeom(t).by,false);
  if(crit){sfx.crit();G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopCrit);}
  if(t.hp<=0){killMonster(t,wep.knockback>=1.2);
    if(wep.recover&&Math.random()<wep.recover){const s=G.weapons[wep.key];s.reserve=Math.min(wep.maxReserve,s.reserve+1);}   // 十字弓：回收箭矢
    return;}
  if(!crit)sfx.hit();
  const kb=wep.knockback*MONSTERS[t.kind].kbResist;
  if(t.st==='approach'||t.st==='stagger'){
    t.adv=Math.max(0,t.adv-kb*0.18);                 // 擊退＝把接近進度往回推
    if(kb>=0.8){t.stT=Math.max(t.st==='stagger'?t.stT:0,clamp(kb*0.4,0.25,1.1));t.st='stagger';sfx.stagger();}  // 重擊退＝硬直
  }
}
function hitBoss(wep,crit,hx,hy){const b=G.boss;
  if(b.def.needLight&&!bossLit(b)){if(b.darkT<=0){b.darkT=0.8;G.fx.push({x:hx,y:hy-30,t:0,life:0.8,kind:'text',text:'黑暗中打不到 — 點亮這間房'});sfx.clang();}return;}
  G._h=(G._h||0)+1;if(crit)G._c=1;
  b.hp-=wep.dmg*(crit?(wep.critMul||2):1)*(b.st==='recover'?BOSS.weakMul:1);b.hitFlash=0.16;
  if(b.st==='windup'){b.poise+=wep.knockback*(crit?2:1);                      // 蓄力中吃重擊會被打斷
    if(b.poise>=BOSS.poise){b.st='recover';b.stT=BOSS.stunned;sfx.stagger();G.shake=Math.max(G.shake,0.6);G.fx.push({x:hx,y:hy-40,t:0,life:1,kind:'text',text:'打斷！'});}}
  spawnParts(hx,hy,crit?7:4,bGeom(b).by,false);
  if(crit){sfx.crit();G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopCrit);}else sfx.hit();
  if(b.hp<=0){const c=bCenter();spawnParts(c.x,c.y,40,bGeom(b).by,true);G.boss=null;G.score+=5;G.scrap+=BOSS.scrap;G.bossDone=true;G.flash=0.5;G.hitstop=0.12;G.shake=1;sfx.kill();
    G.fx.push({x:c.x,y:c.y-60,t:0,life:1.2,kind:'text',text:'+'+BOSS.scrap+' 零件'});setBanner('BOSS 擊殺！',2);}}
function hurtPlayer(room,n,by){TL.ev('hurt',{n:n||1,by:by||'?',room,seen:viewRoom()===room?1:0});G.hearts-=n||1;G.flash=1;G.shake=1;sfxAt(roomCx(room),'hurt');blowoutCandles(room);if(G.hearts<=0){G.hearts=0;die();return true;}return false;}
function blowoutCandles(room){for(const c of ROOMS[room].candles)c.lit=false;}

/* 噪音：槍聲讓附近「破壞中」的怪更賣力（門窗多受一點傷害），距離越遠影響越小 */
function makeNoise(wx,amount){
  if(amount<=0)return;
  for(const id in G.threats){const t=G.threats[id];if(t.st!=='breaking')continue;
    const d=Math.abs(t.p.x+t.p.w/2-wx),k=1-d/BAL.noise.range;if(k<=0)continue;
    damagePortal(t.p,amount*BAL.noise.breakBoost*k*BAL.portal.breakDps);if(amount*k>0.3)t.noiseFlash=0.35;}
}

/* ---------------- 更新 ---------------- */
function updateCamera(dt){
  const C=BAL.camera;let v=0;
  if(G.keys.left)v-=C.keySpeed;if(G.keys.right)v+=C.keySpeed;
  if(!v&&G.mouseIn&&G.mouse.y<460){if(G.mouse.x<C.edge)v-=C.edgeSpeed;else if(G.mouse.x>W-C.edge)v+=C.edgeSpeed;}
  if(v){G.camTo=null;G.camX=clamp(G.camX+v*dt,0,CAM_MAX);}
  else if(G.camTo!==null){G.camX=lerp(G.camX,G.camTo,1-Math.exp(-dt*12));if(Math.abs(G.camX-G.camTo)<1){G.camX=G.camTo;G.camTo=null;}}
}
/* 按住右鍵的目標：搜索點 / 修復目標（優先於釘木板） */
function holdTargetAt(m){const o=G.obj;if(!o||m.y>=460)return null;
  if(o.kind==='search'){for(const q of o.spots)if(!q.done&&Math.abs(m.x-q.x)<44&&Math.abs(m.y-q.y)<44)return q;}
  else if(o.kind==='repair'&&o.prog<o.need&&Math.abs(m.x-o.x)<70&&Math.abs(m.y-(o.y+30))<80)return o;
  return null;}
function updateHold(dt){
  const m=mouseW(),tg=G.holdBar?holdTargetAt(m):null;
  if(!tg){G.holdT=0;G.holdTarget=null;return false;}
  if(G.holdTarget!==tg){G.holdTarget=tg;G.holdT=0;G.hammerT=0;}
  G.barT=0;G.barPortal=null;G.hammerT-=dt;if(G.hammerT<=0){sfxAt(tg.x,tg===G.obj?'hammer':'rummage');G.hammerT=0.3;}
  if(tg===G.obj){tg.prog=Math.min(tg.need,tg.prog+dt);if(tg.prog>=tg.need){sfxAt(tg.x,'build');setBanner(tg.name+'修好了！',1.6);}}
  else{G.holdT+=dt;if(G.holdT>=ROUTE.searchHold){tg.done=true;G.holdT=0;
    if(tg.has){G.obj.found++;sfx.pickup();G.fx.push({x:tg.x,y:tg.y-30,t:0,life:1,kind:'text',text:'找到物資 '+G.obj.found+'/'+G.obj.need});}
    else{sfx.empty();G.fx.push({x:tg.x,y:tg.y-30,t:0,life:0.8,kind:'text',text:'空的'});}}}
  return true;
}
function objectiveDone(){const o=G.obj,E=G.enc;
  if(E.type==='search')return o.found>=o.need;
  if(E.type==='repair')return o.prog>=o.need;
  if(E.type==='boss')return G.bossDone&&!G.boss;
  return false;}
function beginDawn(){
  G.nightT=0;G.dawn=true;
  for(const id in G.threats){const s=G.threats[id].st;if(s==='breaking'||s==='perch')delete G.threats[id];}   // 門外的怪退去
  for(const pk of G.pickups)pk.fake=false;
  if(G.boss||Object.keys(G.threats).length)setBanner(G.enc.type==='defend'?'天快亮了 — 清掉屋裡的怪':'目標完成 — 清掉屋裡的怪',2.2);
}
function updateBarricade(dt){
  if(updateHold(dt))return;
  if(!G.holdBar){G.barT=0;G.barPortal=null;return;}
  const m=mouseW(),p=m.y<460?portalAt(m.x,m.y):null;
  if(!p||!canBoard(p)||G.planks<=0){
    if(p&&G.emptyCd<=0){sfx.empty();G.emptyCd=0.45;}
    G.barT=0;G.barPortal=null;return;}
  if(G.barPortal!==p){G.barPortal=p;G.barT=0;G.hammerT=0;}
  G.barT+=dt;G.hammerT-=dt;if(G.hammerT<=0){sfxAt(p.x+p.w/2,'hammer');G.hammerT=0.28;}
  if(G.barT>=BAL.barricade.hold){TL.ev('board',{id:p.id,room:p.room,hp:+p.hp.toFixed(1)});addBoardHp(p,BAL.barricade.boardHp);G.planks--;G.barT=0;sfxAt(p.x+p.w/2,'barricade');}
}
function updateTurrets(dt){
  for(const i in G.turrets){const tu=G.turrets[i];tu.cd-=dt;tu.flash=Math.max(0,(tu.flash||0)-dt);if(tu.cd>0)continue;
    let best=null;for(const id in G.threats){const t=G.threats[id];if(t.room===+i&&SHOOTABLE(t)&&(!best||t.adv>best.adv))best=t;}
    const pos=turretPos(+i);
    if(best){const c=mCenter(best);G.fx.push({kind:'tracer',x0:pos.x,y0:pos.y,x:c.x,y:c.y,t:0,life:0.08});hitMonster(best,TURRET,false,c.x,c.y);}
    else if(G.boss&&G.boss.room===+i){const c=bCenter();G.fx.push({kind:'tracer',x0:pos.x,y0:pos.y,x:c.x,y:c.y,t:0,life:0.08});hitBoss(TURRET,false,c.x,c.y);}
    else continue;
    tu.cd=TURRET.rate;tu.flash=0.08;sfxAt(pos.x,'turret');}
}
function turretPos(i){return{x:ROOMS[i].ox+300,y:26};}
/* 畏光者是否正被光照到：房間亮著，或準心手電筒照在牠身上 */
function inLight(t){
  if(isLitRoom(t.room))return true;
  const m=mouseW(),c=t.st==='breaking'?{x:t.p.x+t.p.w/2,y:t.p.y+t.p.h/2}:mCenter(t);
  return dist(m,c)<=BAL.light.flashR;
}
function update(dt){
  if(state!=='playing')return;
  const N=NIGHT();
  G.time+=dt;G.shake=Math.max(0,G.shake-dt*6);G.flash=Math.max(0,G.flash-dt*3);G.recoil=Math.max(0,G.recoil-dt*7);
  G.fireCd=Math.max(0,G.fireCd-dt);G.emptyCd=Math.max(0,G.emptyCd-dt);G.meleeCd=Math.max(0,G.meleeCd-dt);
  if(G.bannerT>0){G.bannerT-=dt;if(G.bannerT<=0)G.banner='';}
  updateCamera(dt);
  if(G.reloading>0){G.reloading-=dt;if(G.reloading<=0){const w=G.wdef[G.reloadFor],s=G.weapons[G.reloadFor];const tk=Math.min(w.mag-s.mag,s.reserve);s.mag+=tk;s.reserve-=tk;G.reloadFor=null;}}
  updateBarricade(dt);
  if(G.holdFire&&!G.holdBar&&G.mouse.y<460){const m=mouseW();attemptShot(m.x,m.y);}

  // 電力：每間亮著的燈持續耗電；耗盡就全屋停電
  let lit=0;for(const r of ROOMS)if(r.lightOn)lit++;
  if(lit){G.power-=lit*BAL.power.drainPerRoom*(G.generator?BAL.power.generatorDrain:1)*dt;
    if(G.power<=0){G.power=0;for(const r of ROOMS)r.lightOn=false;setBanner('停電！',1.8);sfx.powerDown();}}
  // 暴雨夜：不定時閃電，短暫照亮全屋
  G.lightning=Math.max(0,G.lightning-dt);
  if(N.theme==='storm'){G.lightningT-=dt;if(G.lightningT<=0){G.lightning=0.3;G.lightningT=rand(BAL.storm.lightning[0],BAL.storm.lightning[1]);sfx.thunder();}}

  for(let i=G.pickups.length-1;i>=0;i--){const pk=G.pickups[i];pk.t+=dt;if(pk.fake&&pk.t>=BAL.mimic.life){G.pickups.splice(i,1);revealMimic(pk,false);}}
  for(const p of PORTALS)if(p._flash>0)p._flash-=dt;
  for(let i=G.fx.length-1;i>=0;i--){G.fx[i].t+=dt;if(G.fx[i].t>G.fx[i].life)G.fx.splice(i,1);}
  for(let i=G.parts.length-1;i>=0;i--){const q=G.parts[i];q.t+=dt;if(q.t>q.life){G.parts.splice(i,1);continue;}
    if(q.y<q.floorY||q.vy<0){q.vy+=1100*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.y>=q.floorY&&q.vy>0){q.y=q.floorY;q.vy=0;q.vx=0;}}}

  if(G.intermission>0){G.intermission-=dt;if(G.intermission<=0&&G.ending){if(G.mode==='route')finishNode();else saveRecordAtDawn();}return;}

  // 時鐘 / 目標 / 天亮
  if(!G.dawn){
    if(N.type==='defend'){
      G.nightT-=dt;
      if(N.boss&&!G.bossDone&&!G.boss&&!G.bossSpawned&&G.nightT<=N.duration*0.6){spawnBoss();G.bossSpawned=true;}
      if(G.nightT<=0)beginDawn();
    }else{
      if(N.type==='boss'&&!G.bossSpawned&&G.time-G.encT0>=4){spawnBoss();G.bossSpawned=true;}
      if(objectiveDone())beginDawn();
    }
  }else if(!G.boss&&!Object.keys(G.threats).length){G.ending=true;G.intermission=2.6;setBanner(G.mode==='route'?'安全了':'天亮了',2.6);sfx.wave();return;}

  if(G.boss){if(updateBoss(dt))return;}
  if(!G.dawn&&(!G.boss||N.type==='boss')){G.spawnT-=dt;if(G.spawnT<=0){spawnThreat();G.spawnT=rand(N.spawn[0],N.spawn[1])*(G.hard?HG_DATA.hard.spawnMul:1)*(G.boss?1.6:1);}}
  if(!G.dawn&&Math.random()<dt/BAL.pickups.every*(LOC.lootMul||1))spawnPickup();
  updateTurrets(dt);updateFires(dt);
  for(const r of ROOMS)if(r.flareT>0)r.flareT-=dt;

  for(const id in G.threats){const t=G.threats[id],p=t.p,M=MONSTERS[t.kind];
    t.hitFlash=Math.max(0,t.hitFlash-dt);t.noiseFlash=Math.max(0,t.noiseFlash-dt);t.hitRot*=Math.max(0,1-dt*9);
    t.frozen=!!M.photophobic&&t.st!=='dead'&&inLight(t);
    switch(t.st){
      case'breaking':
        if(t.frozen){t.litT+=dt;if(t.litT>=M.photophobic.flee){delete G.threats[id];G.fx.push({x:p.x+p.w/2,y:p.y+20,t:0,life:0.9,kind:'text',text:'畏光者逃走了'});}break;}
        damagePortal(p,dt*BAL.portal.breakDps*M.breakMul*N.dmgMul*(G.hard?HG_DATA.hard.dmgMul:1)*(t.elite==='frenzy'?1.5:1)*(ROOMS[t.room].lightOn?BAL.light.breakMul:1));   // 亮燈的房間破門較慢
        t.thudT-=dt;if(t.thudT<=0){const left=(p.hp+p.boardHp)/(portalMax(p)+p.boardHp+0.01);
          SND.gain=N.theme==='storm'?BAL.storm.thudVol:1;sfxAt(p.x+p.w/2,'thud');SND.gain=1;t.thudT=lerp(0.4,0.95,clamp(left,0,1));}
        if(p.broken&&p.boardHp<=0){t.st='enter';t.stT=0.45;sfxAt(p.x+p.w/2,'breach');
          if(p.trapArmed)springTrap(p,t);}
        break;
      case'perch':            // 吐酸者：停在窗外，輪流打滅光源與傷人
        t.spitT-=dt;if(t.spitT<=0){t.spitT=M.perch.every;t.spitN++;doSpit(t);if(state!=='playing')return;}break;
      case'enter':t.stT-=dt;if(t.stT<=0)t.st='approach';break;
      case'approach':
        if(t.frozen)break;
        t.adv+=dt*t.advSpeed;
        if(M.scream){t.screamT-=dt;if(t.screamT<=0){t.screamT=M.scream.every;doScream(t);}}
        if(t.adv>=1){
          if(M.sabotage){doSabotage(t);delete G.threats[id];break;}
          if(M.explode){t.st='dead';t.stT=0.3;explode(t);if(hurtPlayer(t.room,M.explode.hearts,t.kind))return;}
          else{t.st='attack';t.stT=0.4;if(hurtPlayer(t.room,1,t.kind))return;}}
        break;
      case'stagger':t.stT-=dt;if(t.stT<=0)t.st='approach';break;
      case'attack':t.stT-=dt;if(t.stT<=0)delete G.threats[id];break;
      case'dead':t.stT-=dt;if(t.stT<=0)delete G.threats[id];break;
    }}
}
function doSabotage(t){const S=MONSTERS[t.kind].sabotage,r=ROOMS[t.room],c=mCenter(t);
  G.power=Math.max(0,G.power-S.power);r.lightOn=false;blowoutCandles(t.room);G.planks=Math.max(0,G.planks-S.planks);
  sfxAt(c.x,'powerDown');G.fx.push({x:c.x,y:c.y-60,t:0,life:1.4,kind:'text',text:'破壞者切斷電源、偷走木板'});G.shake=Math.max(G.shake,0.5);}
function doScream(t){const S=MONSTERS[t.kind].scream,c=mCenter(t);
  G.fx.push({x:c.x,y:c.y-40,t:0,life:0.5,kind:'blast',r:220});sfxAt(c.x,'scream');
  for(const id in G.threats){const o=G.threats[id];if(o.st==='breaking'){damagePortal(o.p,S.dmg);o.noiseFlash=0.35;}}}
function saveRecordAtDawn(){
  saveRecord(G.night);
  if(G.night>=NIGHTS.length){TL.ev('end',{result:'win'});sfx.win();state='victory';META.wins++;saveMeta();}else startDay();
}

/* ---------------- 互動 / 射擊（mx,my 為螢幕座標） ---------------- */
function onClick(mx,my){
  if(state==='title'){audio();if(!titleClick(mx,my))newGame();return;}
  if(state==='gameover'||state==='victory'){state='title';return;}
  if(state==='paused'){pauseClick(mx,my);return;}
  if(state==='day'){dayClick(mx,my);return;}
  if(state==='hday'){houseDayClick(mx,my);return;}
  if(state==='map'){mapClick(mx,my);return;}
  if(state==='menu'){menuClick(mx,my);return;}
  if(my>460){bottomClick(mx,my);return;}
  const wx=mx+G.camX;
  for(const r of ROOMS){
    for(const c of r.candles){if(inBox(wx,my,{x:c.x-12,y:c.y-22,w:30,h:66})){c.lit=!c.lit;sfx.candle();return;}}
    if(r.sw&&inBox(wx,my,r.sw)){
      if(!r.lightOn&&G.power<=0){sfx.empty();setBanner('沒電了 — 找保險絲',1.2);return;}
      r.lightOn=!r.lightOn;sfx.toggle();return;}
  }
  for(let i=0;i<G.pickups.length;i++){const pk=G.pickups[i];if(Math.abs(wx-pk.x)<34&&Math.abs(my-pk.y)<26){G.pickups.splice(i,1);if(pk.fake)revealMimic(pk,true);else{takePickup(pk);sfx.pickup();}return;}}
  G.holdFire=true;attemptShot(wx,my);
}
function takePickup(pk){
  TL.ev('pick',{k:pk.kind,w:pk.wep||pk.which});
  if(pk.kind==='planks')G.planks=Math.min(BAL.planks.max,G.planks+pk.amt);
  else if(pk.kind==='throw')G.throw[pk.which]=Math.min(THROW[pk.which].max,G.throw[pk.which]+pk.amt);
  else if(pk.kind==='fuse')G.power=Math.min(BAL.power.max,G.power+pk.amt);
  else{const w=WEAPONS[pk.wep],s=G.weapons[pk.wep];s.reserve=Math.min(w.maxReserve,s.reserve+pk.amt);}
}
function tryFire(){if(state!=='playing'||G.reloading>0||G.fireCd>0)return false;const s=wpState();if(s.mag<=0){if(G.emptyCd<=0){sfx.empty();G.emptyCd=0.45;}return false;}
  s.mag--;G.fireCd=wpDef().fireRate;sfx[wpDef().snd]();G.shake=Math.max(G.shake,wpDef().shake);G.recoil=Math.min(1.4,G.recoil+wpDef().shake*1.6);return true;}
function attemptShot(wx,wy){if(!tryFire())return;const wep=wpDef(),k0=G.score;G._h=0;G._c=0;G._src=null;resolveShot(wx,wy,wep);makeNoise(wx,wep.noise);
  TL.ev('shot',{w:G.weapon,hit:G._h>0?1:0,crit:G._c?1:0,kill:G.score-k0,n:G._h});}
function resolveShot(wx,wy,wep){
  const pt={x:wx,y:wy};
  if(wep.spread>0){
    G.fx.push({x:wx,y:wy,t:0,life:0.22,kind:'blast',r:wep.spread});
    for(const id in G.threats){const t=G.threats[id];if(SHOOTABLE(t)){const c=mCenter(t);if(dist(c,pt)<=wep.spread)hitMonster(t,wep,inBox(wx,wy,headBox(t)),c.x,c.y);}}
    if(G.boss){const c=bCenter();if(dist(c,pt)<=wep.spread)hitBoss(wep,inBox(wx,wy,bHead()),c.x,c.y);}
    return;
  }
  G.fx.push({x:wx,y:wy,t:0,life:0.1,kind:'spark'});
  let hit=false;
  for(const id in G.threats){const t=G.threats[id];if(SHOOTABLE(t)&&inBox(wx,wy,mBox(t))){hitMonster(t,wep,inBox(wx,wy,headBox(t)),wx,wy);hit=true;if(!wep.pierce)return;}}
  if(G.boss&&inBox(wx,wy,bBox(G.boss))){hitBoss(wep,inBox(wx,wy,bHead()),wx,wy);hit=true;}
  // 釘槍：沒打到怪而打在門窗上＝補木板耐久（不耗木板；已闖入的門窗不能補）
  if(!hit&&wep.nail){const p=portalAt(wx,wy);if(p){const t=G.threats[p.id];if(!t||t.st==='breaking'){addBoardHp(p,wep.nail);G.fx.push({x:wx,y:wy,t:0,life:0.25,kind:'nail'});}}}
}
/* 近戰推擊：無聲、不耗彈，把畫面內已靠近的怪推回並打出硬直 */
function doMelee(){
  if(state!=='playing'||G.meleeCd>0)return;
  G.meleeCd=MELEE.cooldown;G._src='shove';TL.ev('melee',{});sfx.melee();G.shake=Math.max(G.shake,0.5);
  G.fx.push({x:G.camX+W/2,y:330,t:0,life:0.18,kind:'shove'});
  for(const id in G.threats){const t=G.threats[id];if(!SHOOTABLE(t)||t.adv<MELEE.minAdv)continue;
    const g=mGeom(t);if(g.cx<G.camX||g.cx>G.camX+W)continue;
    t.hp-=MELEE.dmg;t.hitFlash=0.16;
    if(t.hp<=0){killMonster(t,true);continue;}
    t.adv=Math.max(0,t.adv-MELEE.knock*Math.max(0.5,MONSTERS[t.kind].kbResist));t.st='stagger';t.stT=MELEE.stagger;}
}
function doReload(){const w=wpDef(),s=wpState();
  if(G.reloading>0){                                   // 主動裝填：時機對了立刻完成
    if(G.reloadTried)return;const k=1-G.reloading/G.reloadDur;
    if(k>=ARL.from&&k<=ARL.to){G.reloading=0.001;TL.ev('reload',{perfect:1});sfx.perfect();G.fx.push({x:G.mouse.x+G.camX,y:G.mouse.y-34,t:0,life:0.6,kind:'text',text:'完美裝填'});}
    else{G.reloadTried=true;G.reloading+=ARL.penalty;G.reloadDur+=ARL.penalty;sfx.empty();}
    return;}
  if(s.mag>=w.mag||s.reserve<=0)return;G.reloading=G.reloadDur=w.reloadT;G.reloadTried=false;G.reloadFor=G.weapon;sfx.reload();}
/* 投擲物 */
function cycleThrow(){const i=TORDER.indexOf(G.throwSel);for(let k=1;k<=TORDER.length;k++){const n=TORDER[(i+k)%TORDER.length];if(G.throw[n]>0){G.throwSel=n;sfx.swap();return;}}}
function doThrow(){
  if(state!=='playing'||G.mouse.y>=460)return;
  if(G.throw[G.throwSel]<=0){cycleThrow();if(G.throw[G.throwSel]<=0){sfx.empty();return;}}
  const k=G.throwSel,T=THROW[k],m=mouseW();G.throw[k]--;TL.ev('throw',{k,room:roomAt(m.x)});
  if(k==='molotov'){G.fires.push({x:m.x,y:m.y,r:T.r,t:T.dur,tickT:0});sfxAt(m.x,'ignite');G.fx.push({x:m.x,y:m.y,t:0,life:0.3,kind:'blast',r:T.r});}
  else{const i=roomAt(m.x);ROOMS[i].flareT=T.dur;sfxAt(m.x,'flare');G.fx.push({x:m.x,y:m.y,t:0,life:0.5,kind:'blast',r:300});}
  if(G.throw[k]<=0)cycleThrow();
}
const FIRE_WEP={dmg:1,knockback:0,raw:true};
function updateFires(dt){
  for(let i=G.fires.length-1;i>=0;i--){const f=G.fires[i];f.t-=dt;if(f.t<=0){G.fires.splice(i,1);continue;}
    f.tickT-=dt;if(f.tickT>0)continue;f.tickT=THROW.molotov.tick;FIRE_WEP.dmg=THROW.molotov.dmg;
    for(const id in G.threats){const t=G.threats[id];if(t.st==='dead')continue;
      const cx=t.st==='breaking'?t.p.x+t.p.w/2:mGeom(t).cx;if(Math.abs(cx-f.x)>f.r)continue;
      if(SHOOTABLE(t)){const c=mCenter(t);hitMonster(t,FIRE_WEP,false,c.x,c.y);}
      else{t.hp-=FIRE_WEP.dmg;t.hitFlash=0.16;if(t.hp<=0)killMonster(t,false);}}     // 門外的怪也會被燒到
    if(G.boss&&Math.abs(roomCx(G.boss.room)-f.x)<=f.r+80){const c=bCenter();hitBoss(FIRE_WEP,false,c.x,c.y);}}
}
/* 陷阱：怪闖入的瞬間觸發，每晚一次 */
const BARREL_WEP={dmg:0,knockback:1.5,raw:true};
function springTrap(p,t){
  const T=BAL.portal.traps[p.trap],cx=p.x+p.w/2;p.trapArmed=false;
  if(p.trap==='bear'){sfxAt(cx,'trap');t.hp-=T.dmg;t.st='stagger';t.stT=T.stun;if(t.hp<=0)killMonster(t,true);return;}
  sfxAt(cx,'boom');G.shake=Math.max(G.shake,0.9);G.fx.push({x:cx,y:p.y+p.h*0.7,t:0,life:0.35,kind:'blast',r:T.r});
  spawnParts(cx,p.y+p.h*0.7,14,p.y+p.h,true,['#ffb030','#ff6020','#55504a']);
  BARREL_WEP.dmg=T.dmg;t.st='approach';
  for(const id in G.threats){const o=G.threats[id];if(SHOOTABLE(o)){const c=mCenter(o);if(Math.abs(c.x-cx)<=T.r)hitMonster(o,BARREL_WEP,false,c.x,c.y);}}
}
function doSpit(t){const c=mCenter(t),r=ROOMS[t.room];sfxAt(c.x,'spit');
  G.fx.push({kind:'tracer',x0:c.x,y0:c.y-30,x:roomCx(t.room),y:420,t:0,life:0.18,c:'#9cff7a'});
  if(t.spitN%2===1){const had=r.lightOn||r.candles.some(q=>q.lit);r.lightOn=false;blowoutCandles(t.room);if(had)G.fx.push({x:c.x,y:c.y-70,t:0,life:0.9,kind:'text',text:'光源被打滅'});}
  else hurtPlayer(t.room,1,t.kind);}
/* BOSS：接近 → 蓄力 → 重砸 → 破綻 → 換房間；血量過門檻時咆哮。回傳 true＝玩家死亡 */
function updateBoss(dt){
  const b=G.boss,RA=b.def.roarAt||BOSS.roarAt;b.lunge=Math.max(0,b.lunge-dt*4);b.hitFlash=Math.max(0,b.hitFlash-dt);b.darkT=Math.max(0,b.darkT-dt);
  if(b.st!=='roar'&&b.roars<RA.length&&b.hp/b.maxHp<=RA[b.roars]){b.roars++;b.st='roar';b.stT=1.0;
    const c=bCenter();sfxAt(c.x,'boss');G.shake=1;G.fx.push({x:c.x,y:c.y,t:0,life:0.6,kind:'blast',r:420});setBanner('咆哮！',1.2);
    for(const id in G.threats){const o=G.threats[id];if(o.st==='breaking'){damagePortal(o.p,BOSS.roarDmg);o.noiseFlash=0.35;}}
    for(let k=0;k<(b.def.roarSpawn||BOSS.roarSpawn);k++)spawnThreat('fast');return false;}
  switch(b.st){
    case'approach':b.attackT-=dt;if(b.attackT<=0){b.attackT=0;b.st='windup';b.stT=BOSS.windup;b.poise=0;sfxAt(roomCx(b.room),'alert');}break;
    case'windup':b.stT-=dt;if(b.stT<=0){b.lunge=1;b.st='recover';b.stT=BOSS.recover;if(hurtPlayer(b.room,BOSS.slamHearts,'boss'))return true;}break;
    case'recover':b.stT-=dt;if(b.stT<=0){                         // 破綻結束：換一間房再來
        if(ROOMS.length>1){let n;do{n=(Math.random()*ROOMS.length)|0;}while(n===b.room);b.room=n;sfxAt(roomCx(n),'breach');}
        if(b.def.killsLight&&ROOMS[b.room].lightOn){ROOMS[b.room].lightOn=false;sfxAt(roomCx(b.room),'toggle');}
        b.attackDur=b.baseDur*(b.hp/b.maxHp<0.5?BOSS.rageMul:1);b.attackT=b.attackDur;b.st='approach';}break;
    case'roar':b.stT-=dt;if(b.stT<=0)b.st='approach';break;
  }
  return false;
}

/* ---------------- 判定框（世界座標；怪物腳在 by，頭頂在 by-60*s） ---------------- */
function mGeom(t){const p=t.p,pr=clamp(t.adv,0,1),sz=MONSTERS[t.kind].size;return{cx:lerp(p.x+p.w/2,roomCx(t.room),pr*0.55),by:lerp(p.type==='vent'||p.type==='none'?Math.max(330,Math.min(440,p.y+p.h)):330,460,pr),s:lerp(2.4,4.4,pr)*sz};}
function mBox(t){const g=mGeom(t),B=MONSTERS[t.kind].box||{w:26,h:60};return{x:g.cx-B.w/2*g.s,y:g.by-B.h*g.s,w:B.w*g.s,h:B.h*g.s};}
function mCenter(t){const b=mBox(t);return{x:b.x+b.w/2,y:b.y+b.h*0.45};}
function headBox(t){const b=mBox(t);return{x:b.x-2,y:b.y,w:b.w+4,h:b.h*0.4};}   // 頭部＝判定框上方 40%
function bGeom(b){const pr=b.st==='approach'?1-clamp(b.attackT/b.attackDur,0,1):1;return{cx:roomCx(b.room),by:lerp(360,470,pr*0.4),s:lerp(5.5,7,pr)};}
function bBox(b){const g=bGeom(b);return{x:g.cx-16*g.s,y:g.by-60*g.s,w:32*g.s,h:60*g.s};}
function bCenter(){const b=bBox(G.boss);return{x:b.x+b.w/2,y:b.y+b.h*0.45};}
function bHead(){const b=bBox(G.boss);return{x:b.x,y:b.y,w:b.w,h:b.h*0.36};}
