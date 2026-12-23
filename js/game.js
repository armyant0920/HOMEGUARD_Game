"use strict";
/* 遊戲狀態與規則：資料表載入、生成、傷害、主更新、玩家動作。
   座標一律用「世界座標」：三間房橫向接成一張長景，鏡頭 G.camX 在其上平移。 */
const WEAPONS=HG_DATA.weapons,WORDER=HG_DATA.weaponOrder,MELEE=HG_DATA.melee;
const MONSTERS=HG_DATA.monsters,BOSS=HG_DATA.boss,BAL=HG_DATA.balance;
const BOSS_SPRITE=BOSS.sprite;
const ROOMS=HG_DATA.rooms.map((r,i)=>{const ox=i*ROOM_W;return{
  name:r.name,tint:r.tint,ox,lightOn:true,
  sw:{x:r.sw.x+ox,y:r.sw.y,w:36,h:46},
  portals:r.portals.map(p=>({id:p.id,type:p.type,x:p.x+ox,y:p.y,w:p.w,h:p.h,room:i,boards:0})),
  candles:r.candles.map(c=>({x:c.x+ox,y:c.y,lit:true})),
  furniture:r.furniture.map(f=>Object.assign({},f,{x:f.x+ox}))};});
const WORLD_W=ROOMS.length*ROOM_W,CAM_MAX=WORLD_W-W;
const PORTALS=[];for(const r of ROOMS)for(const p of r.portals)PORTALS.push(p);
function portalById(id){for(const p of PORTALS)if(p.id===id)return p;return null;}
function roomAt(wx){return clamp(Math.floor(wx/ROOM_W),0,ROOMS.length-1);}
function viewRoom(){return roomAt(G.camX+W/2);}
function roomCx(i){return ROOMS[i].ox+ROOM_W/2;}
function portalAt(wx,wy){for(const p of PORTALS)if(wx>=p.x&&wx<=p.x+p.w&&wy>=p.y&&wy<=p.y+p.h)return p;return null;}
function canBoard(p){const t=G.threats[p.id];return p.boards<BAL.barricade.maxBoards&&(!t||t.st==='breaking');}
function pickKind(){let tot=0;const ok=[];for(const k in MONSTERS){const M=MONSTERS[k];if(G.wave>=M.fromWave){ok.push(k);tot+=M.weight;}}
  let r=Math.random()*tot;for(const k of ok){r-=MONSTERS[k].weight;if(r<=0)return k;}return ok[0];}

/* ---------------- 狀態 ---------------- */
let state='title',menuView='main',G;
function newGame(){
  const weapons={};for(const k of WORDER)weapons[k]={mag:WEAPONS[k].mag,reserve:WEAPONS[k].startReserve};
  G={camX:0,camTo:null,hearts:6,maxHearts:6,weapon:WORDER[0],weapons,
    reloading:0,reloadFor:null,fireCd:0,emptyCd:0,holdFire:false,
    holdBar:false,barT:0,barPortal:null,hammerT:0,           // 加固（按住右鍵）
    planks:BAL.planks.start,power:BAL.power.start,meleeCd:0,
    score:0,time:0,spawnT:2.5,mouse:{x:480,y:300},mouseIn:true,keys:{},
    threats:{},pickups:[],boss:null,fx:[],parts:[],
    wave:1,waveKills:0,intermission:0,banner:'',bannerT:0,
    shake:0,flash:0,hitstop:0,recoil:0};
  for(const r of ROOMS){r.lightOn=true;for(const c of r.candles)c.lit=true;for(const p of r.portals)p.boards=0;}
}
const wpDef=()=>WEAPONS[G.weapon],wpState=()=>G.weapons[G.weapon];
const mouseW=()=>({x:G.mouse.x+G.camX,y:G.mouse.y});
function setBanner(text,t){G.banner=text;G.bannerT=t;}
function killsNeeded(){return 4+G.wave*2;}
function difficulty(){return 1+G.time/50;}
function die(){state='gameover';if(G.score>BEST.score)BEST={score:G.score,wave:G.wave};saveBest();}
function selectWeapon(w){if(G.weapon===w)return;G.weapon=w;G.reloading=0;G.reloadFor=null;sfx.swap();}

/* ---------------- 生成 ---------------- */
function spawnThreat(){
  const free=PORTALS.filter(p=>!G.threats[p.id]);if(!free.length)return;
  const p=free[(Math.random()*free.length)|0],kind=pickKind(),M=MONSTERS[kind],d=difficulty();
  const hp=p.type==='door'?M.hpDoor:M.hpWin;
  G.threats[p.id]={portalId:p.id,p,room:p.room,type:p.type,kind,
    st:'breaking',stT:0,breakT:0,breakDur:(p.type==='door'?5.5:4.5)/(d*M.breakMul),thudT:0.4,noiseFlash:0,
    adv:0,advSpeed:1/M.atkDur,atkDur:M.atkDur,
    hp,maxHp:hp,wob:Math.random()*6.28,hitFlash:0,hitRot:0};
  sfxAt(p.x+p.w/2,'alert');
}
function spawnPickup(){
  if(G.pickups.length>=BAL.pickups.max)return;
  const tb=BAL.pickups.table;let tot=0;for(const e of tb)tot+=e.w;let r=Math.random()*tot,pick=tb[0];
  for(const e of tb){r-=e.w;if(r<=0){pick=e;break;}}
  const room=(Math.random()*ROOMS.length)|0;
  G.pickups.push({kind:pick.kind,wep:pick.wep,amt:pick.amt,x:ROOMS[room].ox+rand(120,760),y:rand(300,400),t:0});
}
function spawnBoss(){G.boss={room:(Math.random()*ROOMS.length)|0,hp:BOSS.hp,maxHp:BOSS.hp,attackT:BOSS.attackDur,attackDur:BOSS.attackDur,wob:rand(0,6.28),lunge:0,hitFlash:0};
  setBanner('!! BOSS 來襲 !!',2.2);G.intermission=0;sfxAt(roomCx(G.boss.room),'boss');}

/* ---------------- 粒子（血花 / 碎塊） ---------------- */
function spawnParts(x,y,n,floorY,big){
  for(let i=0;i<n;i++){const gib=big&&Math.random()<0.6;
    G.parts.push({x,y,vx:rand(-240,240)*(big?1:0.5),vy:rand(big?-420:-200,-40),floorY,t:0,life:rand(0.5,1.0),
      size:gib?rand(5,10):rand(2,4),c:gib?(Math.random()<0.5?'#edeff5':'#9097ac'):(Math.random()<0.7?'#b01018':'#6a0a10')});}
}

/* ---------------- 傷害 / FSM 影響 ---------------- */
const SHOOTABLE=t=>t.st!=='breaking'&&t.st!=='dead';
function killMonster(t,heavy){
  const g=mGeom(t),c=mCenter(t);
  t.st='dead';t.stT=0.45;G.score++;G.waveKills++;G.flash=0.25;
  G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopKill*(heavy?1.6:1));G.shake=Math.max(G.shake,heavy?0.6:0.35);
  spawnParts(c.x,c.y,Math.round(12*MONSTERS[t.kind].size),g.by,true);
  sfxAt(c.x,'kill');checkWaveClear();
}
function hitMonster(t,wep,crit,hx,hy){
  if(!SHOOTABLE(t))return;
  const dmg=wep.dmg*(crit?2:1);t.hp-=dmg;t.hitFlash=0.16;
  t.hitRot=crit?-0.22:(hx<mGeom(t).cx?0.08:-0.08);            // 爆頭後仰；身體依命中側偏轉
  spawnParts(hx,hy,crit?7:4,mGeom(t).by,false);
  if(crit){sfx.crit();G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopCrit);}
  if(t.hp<=0){killMonster(t,wep.knockback>=1.2);return;}
  if(!crit)sfx.hit();
  const kb=wep.knockback*MONSTERS[t.kind].kbResist;
  if(t.st==='approach'||t.st==='stagger'){
    t.adv=Math.max(0,t.adv-kb*0.18);                 // 擊退＝把接近進度往回推
    if(kb>=0.8){t.st='stagger';t.stT=clamp(kb*0.4,0.25,1.1);sfx.stagger();}  // 重擊退＝硬直
  }
}
function hitBoss(wep,crit,hx,hy){const b=G.boss;b.hp-=wep.dmg*(crit?2:1);b.hitFlash=0.16;
  spawnParts(hx,hy,crit?7:4,bGeom(b).by,false);
  if(crit){sfx.crit();G.hitstop=Math.max(G.hitstop,BAL.feel.hitstopCrit);}else sfx.hit();
  if(b.hp<=0){const c=bCenter();spawnParts(c.x,c.y,40,bGeom(b).by,true);G.boss=null;G.score+=5;G.flash=0.5;G.hitstop=0.12;G.shake=1;sfx.kill();G.intermission=2.5;setBanner('BOSS 擊殺！',2.5);}}
function checkWaveClear(){if(G.boss)return;if(G.waveKills>=killsNeeded()){G.waveKills=0;G.intermission=3;setBanner('第 '+G.wave+' 波 清除',3);sfx.wave();}}
function hurtPlayer(room){G.hearts--;G.flash=1;G.shake=1;sfxAt(roomCx(room),'hurt');blowoutCandles(room);if(G.hearts<=0){die();return true;}return false;}
function blowoutCandles(room){for(const c of ROOMS[room].candles)c.lit=false;}

/* 噪音：槍聲讓附近「破壞中」的怪更賣力（破門進度前進），距離越遠影響越小 */
function makeNoise(wx,amount){
  if(amount<=0)return;
  for(const id in G.threats){const t=G.threats[id];if(t.st!=='breaking')continue;
    const d=Math.abs(t.p.x+t.p.w/2-wx),k=1-d/BAL.noise.range;if(k<=0)continue;
    t.breakT+=amount*BAL.noise.breakBoost*k;if(amount*k>0.3)t.noiseFlash=0.35;}
}

/* ---------------- 更新 ---------------- */
function updateCamera(dt){
  const C=BAL.camera;let v=0;
  if(G.keys.left)v-=C.keySpeed;if(G.keys.right)v+=C.keySpeed;
  if(!v&&G.mouseIn&&G.mouse.y<460){if(G.mouse.x<C.edge)v-=C.edgeSpeed;else if(G.mouse.x>W-C.edge)v+=C.edgeSpeed;}
  if(v){G.camTo=null;G.camX=clamp(G.camX+v*dt,0,CAM_MAX);}
  else if(G.camTo!==null){G.camX=lerp(G.camX,G.camTo,1-Math.exp(-dt*12));if(Math.abs(G.camX-G.camTo)<1){G.camX=G.camTo;G.camTo=null;}}
}
function updateBarricade(dt){
  if(!G.holdBar){G.barT=0;G.barPortal=null;return;}
  const m=mouseW(),p=m.y<460?portalAt(m.x,m.y):null;
  if(!p||!canBoard(p)||G.planks<=0){
    if(p&&G.emptyCd<=0){sfx.empty();G.emptyCd=0.45;}
    G.barT=0;G.barPortal=null;return;}
  if(G.barPortal!==p){G.barPortal=p;G.barT=0;G.hammerT=0;}
  G.barT+=dt;G.hammerT-=dt;if(G.hammerT<=0){sfxAt(p.x+p.w/2,'hammer');G.hammerT=0.28;}
  if(G.barT>=BAL.barricade.hold){p.boards++;G.planks--;G.barT=0;sfxAt(p.x+p.w/2,'barricade');}
}
function update(dt){
  if(state!=='playing')return;
  G.time+=dt;G.shake=Math.max(0,G.shake-dt*6);G.flash=Math.max(0,G.flash-dt*3);G.recoil=Math.max(0,G.recoil-dt*7);
  G.fireCd=Math.max(0,G.fireCd-dt);G.emptyCd=Math.max(0,G.emptyCd-dt);G.meleeCd=Math.max(0,G.meleeCd-dt);
  if(G.bannerT>0){G.bannerT-=dt;if(G.bannerT<=0)G.banner='';}
  updateCamera(dt);
  if(G.reloading>0){G.reloading-=dt;if(G.reloading<=0){const w=WEAPONS[G.reloadFor],s=G.weapons[G.reloadFor];const tk=Math.min(w.mag-s.mag,s.reserve);s.mag+=tk;s.reserve-=tk;G.reloadFor=null;}}
  updateBarricade(dt);
  if(G.holdFire&&!G.holdBar&&G.mouse.y<460){const m=mouseW();attemptShot(m.x,m.y);}

  // 電力：每間亮著的燈持續耗電；耗盡就全屋停電
  let lit=0;for(const r of ROOMS)if(r.lightOn)lit++;
  if(lit){G.power-=lit*BAL.power.drainPerRoom*dt;if(G.power<=0){G.power=0;for(const r of ROOMS)r.lightOn=false;setBanner('停電！',1.8);sfx.powerDown();}}

  for(const p of G.pickups)p.t+=dt;
  for(let i=G.fx.length-1;i>=0;i--){G.fx[i].t+=dt;if(G.fx[i].t>G.fx[i].life)G.fx.splice(i,1);}
  for(let i=G.parts.length-1;i>=0;i--){const q=G.parts[i];q.t+=dt;if(q.t>q.life){G.parts.splice(i,1);continue;}
    if(q.y<q.floorY||q.vy<0){q.vy+=1100*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.y>=q.floorY&&q.vy>0){q.y=q.floorY;q.vy=0;q.vx=0;}}}

  if(G.intermission>0){G.intermission-=dt;if(G.intermission<=0){G.wave++;if(G.wave%BOSS.everyWaves===0)spawnBoss();}return;}

  if(G.boss){const b=G.boss;b.attackT-=dt;b.lunge=Math.max(0,b.lunge-dt*4);b.hitFlash=Math.max(0,b.hitFlash-dt);
    if(b.attackT<=0){b.lunge=1;b.attackT=b.attackDur;if(hurtPlayer(b.room))return;}}
  else{G.spawnT-=dt;if(G.spawnT<=0){spawnThreat();G.spawnT=clamp(4.2-G.time*0.05,1.6,4.2)+rand(0,1.2);}if(Math.random()<dt/BAL.pickups.every)spawnPickup();}

  for(const id in G.threats){const t=G.threats[id],p=t.p;
    t.hitFlash=Math.max(0,t.hitFlash-dt);t.noiseFlash=Math.max(0,t.noiseFlash-dt);t.hitRot*=Math.max(0,1-dt*9);
    switch(t.st){
      case'breaking':
        t.breakT+=dt*(ROOMS[t.room].lightOn?BAL.light.breakMul:1);      // 亮燈的房間破門較慢
        t.thudT-=dt;if(t.thudT<=0){sfxAt(p.x+p.w/2,'thud');t.thudT=lerp(0.95,0.4,clamp(t.breakT/t.breakDur,0,1));}
        if(t.breakT>=t.breakDur){
          if(p.boards>0){p.boards--;t.breakT=t.breakDur*(1-BAL.barricade.boardTime);sfxAt(p.x+p.w/2,'crack');spawnPlankBits(p);}  // 先拆一片木板
          else{t.st='enter';t.stT=0.45;sfxAt(p.x+p.w/2,'breach');}
        }break;
      case'enter':t.stT-=dt;if(t.stT<=0)t.st='approach';break;
      case'approach':t.adv+=dt*t.advSpeed;if(t.adv>=1){t.st='attack';t.stT=0.4;if(hurtPlayer(t.room))return;}break;
      case'stagger':t.stT-=dt;if(t.stT<=0)t.st='approach';break;
      case'attack':t.stT-=dt;if(t.stT<=0)delete G.threats[id];break;
      case'dead':t.stT-=dt;if(t.stT<=0)delete G.threats[id];break;
    }}
}
function spawnPlankBits(p){for(let i=0;i<8;i++)G.parts.push({x:p.x+rand(0,p.w),y:p.y+rand(p.h*0.2,p.h*0.8),vx:rand(-160,160),vy:rand(-260,-40),floorY:p.y+p.h,t:0,life:rand(0.5,0.9),size:rand(4,9),c:'#8a6a3a'});}

/* ---------------- 互動 / 射擊（mx,my 為螢幕座標） ---------------- */
function onClick(mx,my){
  if(state==='title'){audio();newGame();state='playing';return;}
  if(state==='gameover'){newGame();state='playing';return;}
  if(state==='paused'){pauseClick(mx,my);return;}
  if(my>460){bottomClick(mx,my);return;}
  const wx=mx+G.camX;
  for(const r of ROOMS){
    for(const c of r.candles){if(inBox(wx,my,{x:c.x-12,y:c.y-22,w:30,h:66})){c.lit=!c.lit;sfx.candle();return;}}
    if(inBox(wx,my,r.sw)){
      if(!r.lightOn&&G.power<=0){sfx.empty();setBanner('沒電了 — 找保險絲',1.2);return;}
      r.lightOn=!r.lightOn;sfx.toggle();return;}
  }
  for(let i=0;i<G.pickups.length;i++){const pk=G.pickups[i];if(Math.abs(wx-pk.x)<34&&Math.abs(my-pk.y)<26){takePickup(pk);G.pickups.splice(i,1);sfx.pickup();return;}}
  G.holdFire=true;attemptShot(wx,my);
}
function takePickup(pk){
  if(pk.kind==='planks')G.planks=Math.min(BAL.planks.max,G.planks+pk.amt);
  else if(pk.kind==='fuse')G.power=Math.min(BAL.power.max,G.power+pk.amt);
  else{const w=WEAPONS[pk.wep],s=G.weapons[pk.wep];s.reserve=Math.min(w.maxReserve,s.reserve+pk.amt);}
}
function tryFire(){if(state!=='playing'||G.reloading>0||G.fireCd>0)return false;const s=wpState();if(s.mag<=0){if(G.emptyCd<=0){sfx.empty();G.emptyCd=0.45;}return false;}
  s.mag--;G.fireCd=wpDef().fireRate;sfx[wpDef().snd]();G.shake=Math.max(G.shake,wpDef().shake);G.recoil=Math.min(1.4,G.recoil+wpDef().shake*1.6);return true;}
function attemptShot(wx,wy){if(!tryFire())return;resolveShot(wx,wy);makeNoise(wx,wpDef().noise);}
function resolveShot(wx,wy){
  const wep=wpDef(),pt={x:wx,y:wy};
  if(wep.spread>0){
    G.fx.push({x:wx,y:wy,t:0,life:0.22,kind:'blast',r:wep.spread});
    for(const id in G.threats){const t=G.threats[id];if(SHOOTABLE(t)){const c=mCenter(t);if(dist(c,pt)<=wep.spread)hitMonster(t,wep,inBox(wx,wy,headBox(t)),c.x,c.y);}}
    if(G.boss){const c=bCenter();if(dist(c,pt)<=wep.spread)hitBoss(wep,inBox(wx,wy,bHead()),c.x,c.y);}
  }else{
    G.fx.push({x:wx,y:wy,t:0,life:0.1,kind:'spark'});
    for(const id in G.threats){const t=G.threats[id];if(SHOOTABLE(t)&&inBox(wx,wy,mBox(t))){hitMonster(t,wep,inBox(wx,wy,headBox(t)),wx,wy);return;}}
    if(G.boss&&inBox(wx,wy,bBox(G.boss)))hitBoss(wep,inBox(wx,wy,bHead()),wx,wy);
  }
}
/* 近戰推擊：無聲、不耗彈，把畫面內已靠近的怪推回並打出硬直 */
function doMelee(){
  if(state!=='playing'||G.meleeCd>0)return;
  G.meleeCd=MELEE.cooldown;sfx.melee();G.shake=Math.max(G.shake,0.5);
  G.fx.push({x:G.camX+W/2,y:330,t:0,life:0.18,kind:'shove'});
  for(const id in G.threats){const t=G.threats[id];if(!SHOOTABLE(t)||t.adv<MELEE.minAdv)continue;
    const g=mGeom(t);if(g.cx<G.camX||g.cx>G.camX+W)continue;
    t.hp-=MELEE.dmg;t.hitFlash=0.16;
    if(t.hp<=0){killMonster(t,true);continue;}
    t.adv=Math.max(0,t.adv-MELEE.knock*Math.max(0.5,MONSTERS[t.kind].kbResist));t.st='stagger';t.stT=MELEE.stagger;}
}
function doReload(){const w=wpDef(),s=wpState();if(G.reloading>0||s.mag>=w.mag||s.reserve<=0)return;G.reloading=w.reloadT;G.reloadFor=G.weapon;sfx.reload();}

/* ---------------- 判定框（世界座標；怪物腳在 by，頭頂在 by-60*s） ---------------- */
function mGeom(t){const p=t.p,pr=clamp(t.adv,0,1),sz=MONSTERS[t.kind].size;return{cx:lerp(p.x+p.w/2,roomCx(t.room),pr*0.55),by:lerp(330,460,pr),s:lerp(2.4,4.4,pr)*sz};}
function mBox(t){const g=mGeom(t);return{x:g.cx-13*g.s,y:g.by-60*g.s,w:26*g.s,h:60*g.s};}
function mCenter(t){const b=mBox(t);return{x:b.x+b.w/2,y:b.y+b.h*0.45};}
function headBox(t){const b=mBox(t);return{x:b.x-2,y:b.y,w:b.w+4,h:b.h*0.4};}   // 頭部＝判定框上方 40%
function bGeom(b){const pr=1-clamp(b.attackT/b.attackDur,0,1);return{cx:roomCx(b.room),by:lerp(360,470,pr*0.4),s:lerp(5.5,7,pr)};}
function bBox(b){const g=bGeom(b);return{x:g.cx-16*g.s,y:g.by-60*g.s,w:32*g.s,h:60*g.s};}
function bCenter(){const b=bBox(G.boss);return{x:b.x+b.w/2,y:b.y+b.h*0.45};}
function bHead(){const b=bBox(G.boss);return{x:b.x,y:b.y,w:b.w,h:b.h*0.36};}
