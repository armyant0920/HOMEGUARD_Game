"use strict";
/* 群戰模式（原型）：單一房間的街機式群戰。
   怪物是有真實位置的個體：u＝左右(-1..1)、z＝遠近(0 在後牆入口 .. 1 貼臉)，會互相推擠、被擊退、被轟飛。
   畫面以 480×270 的低解析度繪製後放大（見 js/arena_draw.js）。狀態全部放在 A。 */
const AR=HG_DATA.arena,LW=480,LH=270,FLOOR0=148,FLOOR1=262;
const AENT={door:{u:-0.05},winL:{u:-0.78,sill:-36},winR:{u:0.72,sill:-36},vent:{u:0.38}};
let A=null;
function aProj(u,z){return{x:240+u*lerp(150,214,z),y:lerp(FLOOR0,FLOOR1,z),s:lerp(0.45,1.8,z)};}
function aUnproj(x,y){const z=clamp((y-FLOOR0)/(FLOOR1-FLOOR0),0,1);return{z,u:clamp((x-240)/lerp(150,214,z),-1,1)};}
const aMouse=()=>({x:G.mouse.x/2,y:G.mouse.y/2});
const aAlive=()=>A.mons.filter(m=>m.st!=='dead');
function aWdef(k){const w=Object.assign({},AR.weapons[k||A.weapon]);w.mag=Math.ceil(w.mag*A.mod.mag);w.reload*=A.mod.reload;w.dmg*=A.mod.dmg;w.crit+=A.mod.crit;return w;}

function arenaStart(){
  if(!ASPR.shambler)PX.buildMonsters();
  const ws={};for(const k of AR.weaponOrder)ws[k]={mag:AR.weapons[k].mag,reserve:AR.weapons[k].reserve};
  A={phase:'wave',t:0,hearts:AR.hearts,maxHearts:AR.hearts,score:0,combo:0,comboT:0,bestCombo:0,kills:0,
    wave:-1,waveT:0,queue:[],mons:[],projs:[],parts:[],fx:[],fires:[],texts:[],nid:0,
    weapon:'pistol',owned:['pistol'],ws,mod:{mag:1,reload:1,dmg:1,crit:0},fireCd:0,reloading:0,reloadDur:0,heat:0,
    molotov:AR.molotov.start,shoveCd:0,shoveCdMax:AR.shove.cd,shoveMul:1,hold:false,
    shake:0,muzzle:0,hurtFlash:0,hitstop:0,recoil:0,darkK:0,darkTarget:0,acid:0,banner:'',bannerT:0,
    ent:{door:{open:0,bang:0},winL:{open:0,bang:0,broken:false},winR:{open:0,bang:0,broken:false},vent:{open:0,bang:0}},
    perks:null,endT:0};
  G.mode='arena';state='arena';
  aDrawReset();TL.start('arena',{hearts:A.hearts});aNextWave();
}
function aNextWave(){
  A.wave++;const W=AR.waves[A.wave];A.waveT=0;A.queue=[];
  for(const e of W.events)for(let i=0;i<e.n;i++)A.queue.push({t:e.t+i*e.gap,at:e.at,k:e.k});
  A.queue.sort((a,b)=>a.t-b.t);
  A.banner=W.name;A.bannerT=2.4;A.darkTarget=W.fx==='dark'?1:0;A.phase='wave';
  if(W.fx==='shatter')A.shatterT=1.2;
  for(const k of AR.weaponOrder){const w=AR.weapons[k],s=A.ws[k];if(w.reserve>0&&A.wave>0)s.reserve=Math.min(w.reserve,s.reserve+Math.ceil(w.reserve*0.35));}   // 每波補一些備彈
  TL.ev('enc',{wave:A.wave,name:W.name});sfx.wave();
}
function aShatter(at){const E=A.ent[at];if(E.broken)return;E.broken=true;E.open=1;const p=aProj(AENT[at].u,0);sfx.breach();
  for(let i=0;i<26;i++)A.parts.push({x:p.x+rand(-26,26),y:rand(60,110),vx:rand(-60,60),vy:rand(-70,10),g:320,floorY:rand(150,176),life:rand(0.6,1.2),t:0,c:Math.random()<0.5?'#bfe0ff':'#7fa8d8',s:Math.random()<0.4?2:1});}
function aSpawn(kind,at){
  const M=AR.monsters[kind],E=A.ent[at];E.open=1;E.bang=0.3;if(at[0]==='w')aShatter(at);
  const m={id:A.nid++,kind,M,at,u:AENT[at].u+rand(-0.04,0.04),z:0,tu:kind==='boss'?0:rand(-0.62,0.62),hp:M.hp,maxHp:M.hp,
    st:'enter',t:kind==='boss'?1.2:0.5,t0:kind==='boss'?1.2:0.5,anim:rand(0,1),vz:0,flash:0,slow:0,burn:0,poise:0,hf:0,zig:rand(0,6.28),air:0,leapt:false,charged:false,spitT:M.spitEvery?rand(1.2,2.4):0,cyc:0,phase2:false};
  A.mons.push(m);TL.ev('spawn',{k:kind,at});sfxAtA(m,'alert');return m;
}
/* 依怪物的左右位置決定聲道 */
function sfxAtA(m,name){SND.pan=clamp((m.u||0)*0.8,-1,1);SND.vol=clamp(0.55+(m.z||0)*0.5,0.4,1);sfx[name]();SND.pan=0;SND.vol=1;}

/* ---------------- 傷害 ---------------- */
function aText(x,y,text,c,big){A.texts.push({x,y,text,c:c||'#fff',t:0,life:0.7,big});}
function aBlood(x,y,n,floorY,spread){for(let i=0;i<n;i++)A.parts.push({x,y,vx:rand(-70,70)*(spread||1),vy:rand(-110,-10)*(spread||1),g:380,floorY:floorY+rand(-2,3),life:rand(0.4,0.9),t:0,c:Math.random()<0.7?'#b01018':'#6a0a10',s:1,blood:true});}
function aPlayerHurt(n,by){
  if(A.phase!=='wave')return;A.hearts-=n;A.hurtFlash=1;A.shake=Math.max(A.shake,1);A.combo=0;sfx.hurt();TL.ev('hurt',{n,by});
  if(A.hearts<=0){A.hearts=0;A.phase='dead';A.endT=0;TL.ev('end',{result:'dead',wave:A.wave,score:A.score});if(A.score>(META.bestArena||0)){META.bestArena=A.score;saveMeta();}}
}
function aKill(m,o){
  const p=aProj(m.u,m.z);m.st='dead';m.t=0;m.vz*=0.5;A.kills++;A.combo++;A.comboT=2.6;A.bestCombo=Math.max(A.bestCombo,A.combo);
  const sc=Math.round(m.M.score*(1+Math.min(A.combo,20)*0.1));A.score+=sc;aText(p.x,p.y-m.M.h*p.s-4,'+'+sc,'#ffd24a');
  m.gib=!!(o&&o.gib);A.hitstop=Math.max(A.hitstop,m.gib?0.055:0.03);A.shake=Math.max(A.shake,m.gib?0.7:0.3);
  if(m.gib)aGib(m);else aBlood(p.x,p.y-m.M.h*p.s*0.5,8,p.y);
  sfxAtA(m,'kill');TL.ev('kill',{k:m.kind,w:o&&o.w,z:+m.z.toFixed(2),gib:m.gib});
  if(m.M.boom)m.boomT=0.14;
  if(m.kind==='boss'){A.hitstop=0.2;A.shake=1.6;for(const o2 of A.mons)if(o2!==m&&o2.st!=='dead')aHit(o2,99,{w:'boss',gib:true});}
}
function aBoom(m){const B=m.M.boom,p=aProj(m.u,m.z);A.fx.push({kind:'boom',x:p.x,y:p.y-20*p.s,r:70*p.s,t:0,life:0.35});A.shake=Math.max(A.shake,1.1);A.muzzle=0.08;sfxAtA(m,'boom');
  for(let i=0;i<24;i++)A.parts.push({x:p.x,y:p.y-24*p.s,vx:rand(-150,150),vy:rand(-190,-20),g:380,floorY:p.y+rand(-3,4),life:rand(0.5,1),t:0,c:['#bfd48a','#e0661c','#b01018'][(Math.random()*3)|0],s:2,blood:true});
  for(const o of A.mons)if(o!==m&&o.st!=='dead'&&Math.abs(o.u-m.u)<=B.ru&&Math.abs(o.z-m.z)<=B.rz)aHit(o,B.dmg,{w:'boom',knock:0.16,stun:0.6,gib:true});
  if(m.z>=AR.atkZ-0.12)aPlayerHurt(m.M.dmg,m.kind);}
/* 對怪造成傷害。o：{w 武器,crit,knock,stun,gib,slow,hx,hy} */
function aHit(m,dmg,o){
  if(m.st==='dead')return false;o=o||{};
  const p=aProj(m.u,m.z),hx=o.hx!=null?o.hx:p.x,hy=o.hy!=null?o.hy:p.y-m.M.h*p.s*0.55;let knock=o.knock||0,stun=o.stun||0;
  if(m.st==='leap'){dmg*=2;knock+=0.2;stun=Math.max(stun,0.6);aText(hx,hy-14,'迎擊！','#7fe0c0',true);A.score+=20;}
  m.hp-=dmg;m.flash=0.09;if(o.slow)m.slow=Math.min(0.72,m.slow+o.slow);
  aBlood(hx,hy,o.crit?7:3,p.y);aText(hx+rand(-4,4),hy-6,''+Math.round(dmg*10)/10,o.crit?'#ffd24a':'#fff',o.crit);
  const kz=knock*m.M.kb;if(kz>0)m.vz=Math.min(m.vz,-kz*7);
  if(m.hp<=0){aKill(m,o);return true;}
  if(o.crit)sfx.crit();else sfx.hit();
  // 打斷 / 硬直
  if(m.kind==='boss'){if(m.st==='b_wind'){m.poise+=knock*(o.crit?2:1)+dmg*0.012;if(m.poise>=0.5){m.st='b_stag';m.t=2.2;aText(hx,hy-20,'打斷！','#7fe0c0',true);sfx.stagger();A.shake=Math.max(A.shake,0.8);}}}
  else if(m.st==='c_wind'){m.poise+=knock+dmg*0.006;if(m.poise>=0.2){m.st='hurt';m.t=1.1;m.hf=(Math.random()*2)|0;m.charged=true;aText(hx,hy-16,'打斷！','#7fe0c0',true);sfx.stagger();}}
  else if(stun*m.M.kb>=0.04&&m.st!=='enter'&&m.st!=='charge'){m.st='hurt';m.t=Math.max(stun*m.M.kb,0.08);m.hf=hx<p.x?0:1;m.air=0;}
  // 骨牌：被轟退的怪會撞到身後的怪
  if(kz>0.08)for(const q of A.mons)if(q!==m&&q.st!=='dead'&&q.z<m.z&&m.z-q.z<kz+0.06&&Math.abs(q.u-m.u)<0.17&&q.M.kb>0){q.vz=Math.min(q.vz,-kz*3.2*q.M.kb);if(q.st==='walk'||q.st==='cool'){q.st='hurt';q.t=0.28;q.hf=(Math.random()*2)|0;}}
  return false;
}
/* ---------------- 判定框（畫面像素） ---------------- */
function aFrame(m){const S=ASPR[m.kind],t=m.t;
  switch(m.st){
    case'windup':case'c_wind':return S.attack[t>0.3?0:1];
    case'attack':return S.attack[t>0.3?2:3];
    case'hurt':return S.hurt[m.hf];
    case'leap':return S.leap[m.air>0.5?1:0];
    case'spit':return S.spit[t>0.42?0:t>0.2?1:2];
    case'dead':return S.death[Math.min(4,Math.floor(m.t/0.11))];
    case'b_wind':return S.windup[t>0.6?0:1];
    case'b_slam':return S.attack[t>0.35?2:3];
    case'b_roar':case'b_stag':return S.roar[Math.floor(A.t*9)%4];
    case'b_throw':return S.throw[t>0.45?0:1];
  }
  return S.walk[Math.floor(m.anim*S.walk.length)%S.walk.length];}
function aPos(m){const p=aProj(m.u,m.z);let oy=0;
  if(m.st==='enter'){const k=m.t/m.t0,sill=AENT[m.at].sill;if(sill)oy=sill*k;}
  if(m.st==='leap')oy=-Math.sin(m.air*Math.PI)*44;
  return{x:p.x,y:p.y+oy,s:p.s*(m.st==='attack'&&m.t>0.3?1.1:1)};}
/* 回傳 null 或 {crit,weak}。px,py＝準心；pad＝額外寬容 */
function aHitTest(m,px,py,pad){
  if(m.st==='enter'&&m.kind!=='boss')return null;                 // 還在翻進來的怪打不到，避免守在入口點名
  const q=aPos(m),f=aFrame(m),s=q.s;pad=pad||0;
  if(f.weak&&Math.hypot(px-(q.x+f.weak.x*s),py-(q.y+f.weak.y*s))<=f.weak.r*s+pad)return{crit:true,weak:true};
  const openMaw=m.st==='windup'||m.st==='c_wind'||m.st==='attack'||m.st==='charge';
  if(m.M.armorHead){if(openMaw&&Math.abs(px-q.x)<=14*s+pad&&Math.abs(py-(q.y-44*s))<=12*s+pad)return{crit:true};}
  else if(f.head&&m.kind!=='boss'&&Math.hypot(px-(q.x+f.head.x*s),py-(q.y+f.head.y*s))<=f.head.r*s*1.05+pad)return{crit:true};
  if(Math.abs(px-q.x)<=m.M.hw*s+pad&&py<=q.y+2+pad&&py>=q.y-m.M.h*s-pad)return{crit:false};
  return null;}

/* ---------------- 玩家動作 ---------------- */
function aStartReload(){const w=aWdef(),s=A.ws[A.weapon];if(A.reloading>0||s.mag>=w.mag||s.reserve===0)return;A.reloading=A.reloadDur=w.reload;sfx.reload();}
function aSwitch(k){if(A.owned.indexOf(k)<0||k===A.weapon)return;A.weapon=k;A.reloading=0;A.fireCd=Math.max(A.fireCd,0.18);A.heat=0;sfx.swap();}
function aFire(){
  if(A.phase!=='wave'||A.fireCd>0)return;const w=aWdef(),s=A.ws[A.weapon];
  if(A.reloading>0){if(w.shell&&s.mag>0)A.reloading=0;else return;}        // 散彈：裝到一半也能開槍
  if(s.mag<=0){aStartReload();if(A.reloading<=0)sfx.empty();A.fireCd=0.2;return;}
  s.mag--;A.fireCd=w.rate;A.muzzle=0.055;A.recoil=Math.min(1.5,A.recoil+w.kick);A.shake=Math.max(A.shake,w.kick*0.35);
  sfx[{pistol:'shot',shotgun:'shell',smg:'smg',magnum:'revolver'}[A.weapon]]();
  const mo=aMouse();let px=mo.x,py=mo.y;
  if(w.heat){const r=A.heat*w.heat,a=rand(0,6.28);px+=Math.cos(a)*r*Math.random();py+=Math.sin(a)*r*Math.random();A.heat=Math.min(1,A.heat+0.085);}
  A.parts.push({x:300+rand(-6,6),y:232,vx:rand(60,120),vy:rand(-150,-90),g:520,floorY:rand(262,268),life:0.9,t:0,c:A.weapon==='shotgun'?'#c83a2a':'#d8b050',s:2});   // 彈殼
  let hits=0,kills=0,crit=false;const key=A.weapon;
  // 先打飛行物
  for(const pr of A.projs){if(pr.dead)continue;const pp=aProjPos(pr);if(Math.hypot(px-pp.x,py-pp.y)<=pp.r+(w.radius||3)){pr.hp-=w.dmg*(w.radius?3:1);hits++;if(pr.hp<=0){pr.dead=true;aText(pp.x,pp.y-8,'擊落','#7fe0c0');A.score+=15;A.fx.push({kind:'pop',x:pp.x,y:pp.y,r:pp.r*1.8,t:0,life:0.2,c:pr.kind==='acid'?'#9cff7a':'#c8ccd8'});}if(!w.radius&&!w.pierce){hits=-1;break;}}}
  if(hits<0)hits=1;
  else if(w.radius){                                                       // 散彈：圈內全中，越近越痛
    A.fx.push({kind:'ring',x:px,y:py,r:w.radius,t:0,life:0.16});
    for(const m of aAlive()){if(m.st==='enter'&&m.kind!=='boss')continue;const q=aPos(m),cx=q.x,cy=q.y-m.M.h*q.s*0.5,d=Math.hypot(px-cx,py-cy);if(d>w.radius+m.M.hw*q.s*0.7)continue;
      const k=clamp((m.z-0.1)/0.5,0,1),ht=aHitTest(m,px,py,w.radius*0.35);let dmg=w.dmg*lerp(w.near[0],w.near[1],k);const c=!!(ht&&ht.crit);
      if(m.kind==='boss')dmg*=(ht&&ht.weak)?m.M.weakMul:m.M.bodyMul;else if(c)dmg*=w.crit;
      hits++;crit=crit||c;if(aHit(m,dmg,{w:key,crit:c,knock:w.knock*lerp(w.nearKnock[0],w.nearKnock[1],k),stun:w.stun,gib:m.z>0.45,hx:cx,hy:cy}))kills++;}
  }else{
    const list=aAlive().sort((a,b)=>b.z-a.z);
    for(const m of list){const ht=aHitTest(m,px,py,0);if(!ht)continue;let dmg=w.dmg;
      if(m.kind==='boss')dmg*=ht.weak?m.M.weakMul:m.M.bodyMul;else if(ht.crit)dmg*=w.crit;
      hits++;crit=crit||ht.crit;if(aHit(m,dmg,{w:key,crit:ht.crit,knock:w.knock,stun:w.stun,slow:w.slow,hx:px,hy:py}))kills++;
      if(!w.pierce)break;}
    if(w.pierce&&hits>1)aText(px,py-22,'貫穿 ×'+hits,'#7ad0ff',true);
  }
  if(!hits)aDecalHole(px,py);
  TL.ev('shot',{w:key,hit:hits>0?1:0,crit:crit?1:0,kill:kills,n:hits});
  if(s.mag<=0)aStartReload();
}
function aShove(){
  if(A.phase!=='wave'||A.shoveCd>0)return;A.shoveCd=A.shoveCdMax;sfx.melee();A.shake=Math.max(A.shake,0.6);A.fx.push({kind:'shove',t:0,life:0.2});let n=0;
  for(const m of aAlive())if(m.z>=AR.shove.minZ){n++;aHit(m,AR.shove.dmg,{w:'shove',knock:AR.shove.knock*A.shoveMul,stun:AR.shove.stun});}
  TL.ev('melee',{n});
}
function aThrow(){
  if(A.phase!=='wave'||A.molotov<=0)return;const mo=aMouse(),g=aUnproj(mo.x,Math.max(mo.y,FLOOR0+4));A.molotov--;
  A.fires.push({u:g.u,z:g.z,t:AR.molotov.dur});sfx.ignite();TL.ev('throw',{u:+g.u.toFixed(2),z:+g.z.toFixed(2)});
}
function aProjPos(pr){const k=clamp(pr.t/pr.dur,0,1),x=lerp(pr.x0,pr.x1,k),y=lerp(pr.y0,pr.y1,k)-Math.sin(k*Math.PI)*pr.arc,sc=lerp(pr.s0,pr.s1,k*k);return{x,y,r:pr.r*sc,sc};}
function aLaunch(m,kind){const q=aPos(m),f=aFrame(m),big=kind==='rock';
  A.projs.push({kind,x0:q.x+(f.head?f.head.x*q.s:0),y0:q.y+(f.head?f.head.y*q.s:-60*q.s),x1:240+rand(-70,70),y1:236,arc:big?50:34,t:0,dur:big?1.25:1.05,s0:q.s*0.5,s1:big?3.4:2.6,r:big?7:4.5,hp:big?5:1,dmg:1,by:m.kind,rot:rand(0,6)});
  sfxAtA(m,big?'breach':'spit');}

/* ---------------- 更新 ---------------- */
function aBehave(m,dt){
  const M=m.M,spd=M.spd*(1-m.slow)*(1+A.wave*0.03),atkZ=AR.atkZ;
  m.anim+=dt*(0.75+spd*5)*(m.kind==='crawler'?1.5:1);
  const steer=r=>{m.u+=clamp(m.tu-m.u,-1,1)*dt*r;};
  switch(m.st){
    case'enter':m.t-=dt;if(m.kind==='boss')m.z=Math.min(M.holdZ,m.z+dt*0.2);if(m.t<=0)m.st=m.kind==='boss'?'b_idle':'walk',m.t=1.2;return;
    case'hurt':m.t-=dt;if(m.t<=0){m.st=m.z>=atkZ-0.01?'cool':'walk';m.t=0.35;}return;
    case'windup':m.t-=dt;if(m.t<=0){m.st='attack';m.t=0.5;if(M.boom){aKill(m,{w:'self',gib:true});return;}sfxAtA(m,'melee');aPlayerHurt(M.dmg,m.kind);}return;
    case'attack':m.t-=dt;if(m.t<=0){m.st='cool';m.t=0.8;}return;
    case'cool':m.t-=dt;if(m.z<atkZ-0.02){m.st='walk';return;}if(m.t<=0){m.st='windup';m.t=0.55;}return;
    case'leap':m.air+=dt/0.42;m.z=lerp(m.z0,atkZ,clamp(m.air,0,1));if(m.air>=1){m.air=0;m.st='attack';m.t=0.5;sfxAtA(m,'melee');aPlayerHurt(M.dmg,m.kind);}return;
    case'spit':m.t-=dt;if(!m.spat&&m.t<=0.2){m.spat=true;aLaunch(m,'acid');}if(m.t<=0){m.st='walk';m.spitT=M.spitEvery*rand(0.8,1.2);m.tu=rand(-0.75,0.75);}return;
    case'c_wind':m.t-=dt;if(m.t<=0){m.st='charge';sfxAtA(m,'boss');}return;
    case'charge':m.z+=M.chargeSpd*dt;m.anim+=dt*2;if(m.z>=atkZ){m.z=atkZ;m.charged=true;m.st='attack';m.t=0.5;A.shake=1.2;aPlayerHurt(M.dmg,m.kind);}return;
  }
  // walk
  if(m.kind==='runner'){m.zig+=dt*4.4;m.u=clamp(m.u+Math.cos(m.zig)*M.zig*dt,-0.9,0.9);m.z+=spd*dt;
    if(!m.leapt&&m.z>=M.leapZ){m.leapt=true;m.st='leap';m.air=0;m.z0=m.z;sfxAtA(m,'alert');return;}}
  else if(m.kind==='spitter'){steer(0.7);if(m.z<M.holdZ)m.z+=spd*dt;m.spitT-=dt;if(m.spitT<=0&&m.z>0.15){m.st='spit';m.t=0.62;m.spat=false;return;}}
  else if(m.kind==='brute'){steer(0.3);m.z+=spd*dt;if(!m.charged&&m.z>=M.chargeZ){m.st='c_wind';m.t=0.95;m.poise=0;sfxAtA(m,'alert');return;}}
  else{steer(0.5);m.z+=spd*dt;}
  if(m.z>=atkZ){m.z=atkZ;m.st='windup';m.t=0.55;}
}
function aBoss(m,dt){
  const M=m.M,p2=m.hp<m.maxHp*0.5;m.anim+=dt*0.9;m.u=Math.sin(A.t*0.5)*0.3;
  if(p2&&!m.phase2){m.phase2=true;A.banner='牠被激怒了';A.bannerT=1.6;sfx.boss();A.shake=1.2;}
  switch(m.st){
    case'b_idle':m.t-=dt;if(m.t<=0){const c=m.cyc++%3;
        if(c===0){m.st='b_wind';m.t=p2?1.0:1.3;m.poise=0;sfx.alert();}
        else if(c===1){m.st='b_roar';m.t=2.9;sfx.scream();A.shake=1;for(let i=0;i<(p2?6:4);i++)A.queue.push({t:A.waveT+0.3+i*0.35,at:'vent',k:'crawler'});A.queue.push({t:A.waveT+0.8,at:'winL',k:p2?'runner':'shambler'},{t:A.waveT+1.2,at:'winR',k:p2?'runner':'shambler'});A.queue.sort((a,b)=>a.t-b.t);}
        else{m.st='b_throw';m.t=0.9;m.threw=0;}}return;
    case'b_wind':m.t-=dt;if(m.t<=0){m.st='b_slam';m.t=0.7;A.shake=1.6;sfx.boom();aPlayerHurt(p2?M.dmg2:M.dmg,'boss');A.fx.push({kind:'boom',x:240,y:250,r:200,t:0,life:0.3});}return;
    case'b_slam':case'b_roar':case'b_stag':m.t-=dt;if(m.t<=0){m.st='b_idle';m.t=p2?0.7:1.4;}return;
    case'b_throw':m.t-=dt;if(m.threw===0&&m.t<=0.45){m.threw=1;aLaunch(m,'rock');if(p2){const k=A.projs[A.projs.length-1];A.projs.push(Object.assign({},k,{x1:k.x1+(k.x1<240?90:-90),t:-0.25}));}}if(m.t<=0){m.st='b_idle';m.t=p2?0.7:1.4;}return;
    case'hurt':m.st='b_idle';m.t=0.4;return;
  }
}
function arenaUpdate(dt){
  if(!A)return;
  if(A.hitstop>0){A.hitstop-=dt;return;}
  A.t+=dt;TL.tick(dt,()=>({n:aAlive().length,hp:A.hearts,w:A.weapon,wave:A.wave,sc:A.score,m:aAlive().slice(0,24).map(m=>[m.kind[0]+m.kind[1],+m.u.toFixed(2),+m.z.toFixed(2),m.st])}));
  A.shake=Math.max(0,A.shake-dt*5);A.muzzle=Math.max(0,A.muzzle-dt);A.hurtFlash=Math.max(0,A.hurtFlash-dt*2.2);A.recoil=Math.max(0,A.recoil-dt*7);
  A.acid=Math.max(0,A.acid-dt);A.heat=Math.max(0,A.heat-dt*0.9);A.fireCd=Math.max(0,A.fireCd-dt);A.shoveCd=Math.max(0,A.shoveCd-dt);
  A.darkK+=clamp(A.darkTarget-A.darkK,-dt*0.8,dt*0.8);if(A.bannerT>0)A.bannerT-=dt;
  if(A.comboT>0){A.comboT-=dt;if(A.comboT<=0)A.combo=0;}
  for(const k in A.ent){const E=A.ent[k];E.bang=Math.max(0,E.bang-dt);}
  // 粒子 / 特效 / 文字
  for(let i=A.parts.length-1;i>=0;i--){const q=A.parts[i];q.t+=dt;q.vy+=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;
    if(q.y>=q.floorY&&q.vy>0){if(q.blood)aDecalBlood(q.x,q.floorY,q.c,q.s);if(q.bounce){q.vy*=-0.35;q.vx*=0.5;q.bounce--;q.y=q.floorY;}else{A.parts.splice(i,1);continue;}}
    if(q.t>q.life)A.parts.splice(i,1);}
  for(let i=A.fx.length-1;i>=0;i--){A.fx[i].t+=dt;if(A.fx[i].t>A.fx[i].life)A.fx.splice(i,1);}
  for(let i=A.texts.length-1;i>=0;i--){A.texts[i].t+=dt;if(A.texts[i].t>A.texts[i].life)A.texts.splice(i,1);}
  if(A.phase==='dead'||A.phase==='win'){A.endT+=dt;}
  if(A.phase!=='wave'){for(const m of A.mons)if(m.st==='dead')m.t+=dt;return;}
  // 裝填
  if(A.reloading>0){A.reloading-=dt;if(A.reloading<=0){const w=aWdef(),s=A.ws[A.weapon];
      if(w.shell){if(s.reserve!==0&&s.mag<w.mag){s.mag++;if(s.reserve>0)s.reserve--;sfx.hammer();}if(s.mag<w.mag&&s.reserve!==0)A.reloading=A.reloadDur=w.reload;}
      else{const need=w.mag-s.mag,tk=s.reserve<0?need:Math.min(need,s.reserve);s.mag+=tk;if(s.reserve>0)s.reserve-=tk;sfx.swap();}}}
  if(A.hold)aFire();
  // 波次
  A.waveT+=dt;
  if(A.shatterT>0){A.shatterT-=dt;if(A.shatterT<=0){aShatter('winL');aShatter('winR');A.shake=1;}}
  while(A.queue.length&&A.queue[0].t<=A.waveT&&aAlive().length<AR.maxAlive){const q=A.queue.shift();aSpawn(q.k,q.at);}
  // 火焰
  for(let i=A.fires.length-1;i>=0;i--){const f=A.fires[i];f.t-=dt;if(f.t<=0){A.fires.splice(i,1);continue;}
    for(const m of aAlive())if(Math.abs(m.u-f.u)<=AR.molotov.ru&&Math.abs(m.z-f.z)<=AR.molotov.rz){m.burn+=AR.molotov.dps*dt;if(m.burn>=1){m.burn-=1;aHit(m,1,{w:'molotov',stun:0.1});}}}
  // 怪物
  for(const m of A.mons){m.flash=Math.max(0,m.flash-dt);m.slow=Math.max(0,m.slow-dt*0.45);
    if(m.vz){m.z=clamp(m.z+m.vz*dt,0,AR.atkZ);m.vz*=Math.exp(-dt*7);if(Math.abs(m.vz)<0.01)m.vz=0;}
    if(m.st==='dead'){m.t+=dt;if(m.boomT>0){m.boomT-=dt;if(m.boomT<=0)aBoom(m);}continue;}
    if(m.kind==='boss'&&m.st!=='enter')aBoss(m,dt);else aBehave(m,dt);}
  // 推擠：靠太近的怪往左右散開
  const L=aAlive();for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.kind==='boss'||b.kind==='boss')continue;
    if(Math.abs(a.z-b.z)<0.07){const du=a.u-b.u,sep=(a.M.hw+b.M.hw)/170;if(Math.abs(du)<sep){const pu=(du>=0?1:-1)*dt*0.45;a.u=clamp(a.u+pu,-0.95,0.95);b.u=clamp(b.u-pu,-0.95,0.95);}}}
  for(let i=A.mons.length-1;i>=0;i--){const m=A.mons[i];if(m.st==='dead'&&(m.gib||m.t>3.2)){if(!m.gib&&!m.stamped)aDecalCorpse(m);if(!(m.boomT>0))A.mons.splice(i,1);}}
  // 飛行物
  for(let i=A.projs.length-1;i>=0;i--){const pr=A.projs[i];pr.t+=dt;if(pr.dead){A.projs.splice(i,1);continue;}
    if(pr.t>=pr.dur){A.projs.splice(i,1);if(pr.kind==='acid'){A.acid=2.6;sfx.spit();}aPlayerHurt(pr.dmg,pr.by);}}
  // 清場
  if(!A.queue.length&&!aAlive().length&&A.phase==='wave'){
    TL.ev('enc',{wave:A.wave,clear:1,t:+A.waveT.toFixed(1),hp:A.hearts});
    if(A.wave>=AR.waves.length-1){A.phase='win';A.endT=0;A.score+=A.hearts*200;TL.ev('end',{result:'win',score:A.score});if(A.score>(META.bestArena||0))META.bestArena=A.score;META.arenaWins=(META.arenaWins||0)+1;saveMeta();sfx.wave();}
    else{if(A.hearts<A.maxHearts)A.hearts=Math.min(A.maxHearts,A.hearts+AR.waveHeal);aOfferPerks();}}
}
/* ---------------- 三選一 ---------------- */
function aOfferPerks(){
  const P=AR.perks,weps=['shotgun','smg','magnum'].filter(k=>A.owned.indexOf(k)<0),pool=['ammo','mag','reload','dmg','crit','molotov','shove'];
  if(A.hearts<A.maxHearts)pool.push('heal','heal');
  let pick=[];
  if(A.wave===0)pick=weps.slice(0,3);                                  // 第一波後：三把武器選一把
  else{if(weps.length)pick.push(weps[(Math.random()*weps.length)|0]);
    while(pick.length<3){const k=pool[(Math.random()*pool.length)|0];if(pick.indexOf(k)<0)pick.push(k);}}
  A.perks=pick;A.phase='perk';A.hold=false;A.reloading=0;sfx.pickup();
}
function aTakePerk(k){
  const P=AR.perks[k];TL.ev('perk',{k,wave:A.wave});
  if(P.weapon){A.owned.push(P.weapon);A.owned.sort((a,b)=>AR.weaponOrder.indexOf(a)-AR.weaponOrder.indexOf(b));A.weapon=P.weapon;}
  else if(k==='heal')A.hearts=Math.min(A.maxHearts,A.hearts+3);
  else if(k==='ammo'){for(const w of AR.weaponOrder)A.ws[w].reserve=AR.weapons[w].reserve;}
  else if(k==='mag')A.mod.mag+=0.5;else if(k==='reload')A.mod.reload*=0.7;else if(k==='dmg')A.mod.dmg+=0.2;else if(k==='crit')A.mod.crit+=0.6;
  else if(k==='molotov')A.molotov=Math.min(AR.molotov.max,A.molotov+2);
  else if(k==='shove'){A.shoveCdMax=Math.max(1,A.shoveCdMax-1);A.shoveMul+=0.3;}
  for(const w of A.owned){const d=aWdef(w);A.ws[w].mag=d.mag;}
  A.perks=null;sfx.build();aNextWave();
}
/* ---------------- 輸入（由 js/main.js 轉進來；mx,my 為 960×540 座標） ---------------- */
function aPerkRects(){return(A.perks||[]).map((k,i)=>({x:150+i*230,y:170,w:200,h:220,k}));}
function arenaDown(button,mx,my){
  if(A.phase==='perk'){for(const r of aPerkRects())if(inBox(mx,my,r)){aTakePerk(r.k);return;}return;}
  if(A.phase==='dead'||A.phase==='win'){if(A.endT<0.8)return;if(inBox(mx,my,{x:380,y:400,w:200,h:36})){TL.download();return;}state='title';return;}
  if(button===2){aShove();return;}
  if(button===0){if(my>478&&mx<10+A.owned.length*120){aSwitch(A.owned[Math.floor((mx-10)/120)]);return;}A.hold=true;aFire();}
}
function arenaUp(button){if(A&&button===0)A.hold=false;}
function arenaKey(e){
  const k=e.key.toLowerCase();
  if(A.phase==='perk'){const n=+e.key;if(n>=1&&n<=3&&A.perks[n-1])aTakePerk(A.perks[n-1]);return;}
  if(k==='b'){TL.mark();aText(aMouse().x,aMouse().y-20,'已標記','#7ad0ff');return;}
  if(k==='l'&&(A.phase==='dead'||A.phase==='win')){TL.download();return;}
  if(A.phase!=='wave')return;
  const w=A.owned[+e.key-1];if(w){aSwitch(w);return;}
  if(k==='r')aStartReload();else if(k==='f'||e.key===' '){e.preventDefault();aShove();}else if(k==='g')aThrow();
  else if(k==='q'){const i=A.owned.indexOf(A.weapon);aSwitch(A.owned[(i+1)%A.owned.length]);}
}
