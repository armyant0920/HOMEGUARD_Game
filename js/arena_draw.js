"use strict";
/* 群戰模式的繪製：先畫在 480×270 的低解析度畫布（ARC），再整張放大兩倍貼到主畫布，文字介面則以原解析度疊上。
   圖層順序：背景 → 入口狀態 → 地面貼花（血跡/彈孔，會留著）→ 火 → 怪物（依遠近排序）→ 飛行物/粒子 → 光影遮罩 → 槍與手 → 全螢幕效果。 */
const ARC=document.createElement('canvas');ARC.width=LW;ARC.height=LH;const ax=ARC.getContext('2d');ax.imageSmoothingEnabled=false;
const ABG=document.createElement('canvas');ABG.width=LW;ABG.height=LH;
const ADEC=document.createElement('canvas');ADEC.width=LW;ADEC.height=LH;const adx=ADEC.getContext('2d');
const ALM=document.createElement('canvas');ALM.width=120;ALM.height=68;const alx=ALM.getContext('2d');
const AGUN={};let aBgReady=false;
function ar(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}

/* ---------- 背景：只畫一次 ---------- */
function aBuildBg(){
  const c=ABG.getContext('2d');
  // 後牆：壁紙（直條 + 菱形花紋），越上面越暗
  for(let y=0;y<118;y++)ar(c,0,y,LW,1,y<26?'#171b2a':y<60?'#1c2134':'#20263a');
  for(let x=0;x<LW;x+=16){ar(c,x,10,1,108,'#252c44');ar(c,x+8,10,1,108,'#1a1f31');}
  for(let y=22;y<112;y+=18)for(let x=8+((y/18|0)%2)*8;x<LW;x+=16){ar(c,x,y,1,3,'#2c3550');ar(c,x-1,y+1,3,1,'#2c3550');}
  ar(c,0,0,LW,9,'#0f1220');ar(c,0,9,LW,2,'#2a3048');ar(c,0,11,LW,1,'#0b0d17');            // 天花板線板
  // 腰牆
  ar(c,0,118,LW,30,'#2a2430');ar(c,0,118,LW,2,'#4a4050');ar(c,0,120,LW,1,'#15121a');
  for(let x=6;x<LW;x+=34){ar(c,x,124,28,19,'#241f2a');ar(c,x,124,28,1,'#38303e');ar(c,x,124,1,19,'#38303e');ar(c,x+27,124,1,19,'#15121a');ar(c,x,142,28,1,'#15121a');}
  ar(c,0,145,LW,3,'#3a3240');ar(c,0,147,LW,1,'#0d0b12');
  // 地板：透視木板
  for(let y=FLOOR0;y<LH;y++){const k=(y-FLOOR0)/(LH-FLOOR0);ar(c,0,y,LW,1,k<0.15?'#2a1f1c':k<0.4?'#33261f':k<0.7?'#3b2c23':'#443227');}
  let yy=FLOOR0,hh=3;while(yy<LH){ar(c,0,yy,LW,1,'#1b1412');yy+=hh;hh=Math.min(26,hh*1.38);}
  c.strokeStyle='#1b1412';c.lineWidth=1;for(let i=-12;i<=12;i++){c.beginPath();c.moveTo(240+i*30+0.5,FLOOR0);c.lineTo(240+i*86+0.5,LH);c.stroke();}
  for(let i=0;i<260;i++){const x=(i*97)%LW,y=FLOOR0+((i*53)%(LH-FLOOR0)),k=(y-FLOOR0)/(LH-FLOOR0);ar(c,x,y,1+Math.round(k*3),1,i%3?'#2a1f1c':'#4e3a2c');}   // 木紋
  // 地毯
  c.fillStyle='#3a1620';c.beginPath();c.ellipse(240,214,150,30,0,0,6.28);c.fill();c.fillStyle='#4e1e2a';c.beginPath();c.ellipse(240,214,136,25,0,0,6.28);c.fill();
  c.strokeStyle='#7a3a3a';c.lineWidth=1;c.beginPath();c.ellipse(240,214,120,21,0,0,6.28);c.stroke();c.strokeStyle='#2a0e16';c.beginPath();c.ellipse(240,214,100,16,0,0,6.28);c.stroke();
  // 窗（左、右）
  for(const wx of[96,322]){ar(c,wx-5,53,64,66,'#0c0e18');ar(c,wx-3,55,60,62,'#3a3240');ar(c,wx,58,54,56,'#16233c');
    for(let y=58;y<114;y+=2)ar(c,wx,y,54,1,y<80?'#1e3152':'#192944');
    c.fillStyle='#dfe8f8';c.beginPath();c.arc(wx+38,72,7,0,6.28);c.fill();c.fillStyle='#16233c';c.beginPath();c.arc(wx+41,70,6,0,6.28);c.fill();           // 月亮
    ar(c,wx,90,54,24,'#0e1422');for(let i=0;i<7;i++)ar(c,wx+i*9-2,86+((i*5)%7),7,10,'#0e1422');                                                      // 遠處樹影
    ar(c,wx+26,58,2,56,'#3a3240');ar(c,wx,85,54,2,'#3a3240');
    ar(c,wx-8,50,12,74,'#4a1c26');ar(c,wx+50,50,12,74,'#4a1c26');for(let i=0;i<3;i++){ar(c,wx-6+i*4,50,1,74,'#2e1018');ar(c,wx+52+i*4,50,1,74,'#2e1018');}   // 窗簾
    ar(c,wx-10,48,74,3,'#6a5a40');ar(c,wx-6,114,66,5,'#4a4050');ar(c,wx-6,114,66,1,'#6a5e70');}
  // 門
  ar(c,203,56,58,92,'#0c0e18');ar(c,205,58,54,90,'#4a3a30');ar(c,209,62,46,86,'#2c2028');
  // 通風口
  ar(c,283,130,28,17,'#0c0e18');ar(c,285,132,24,13,'#3a3f4c');
  // 家具：左書櫃、右邊櫃與檯燈、畫框、掛鐘
  ar(c,14,52,62,96,'#0e0c12');ar(c,16,54,58,94,'#33241e');ar(c,16,54,58,2,'#4e382c');
  for(let s=0;s<4;s++){const sy=58+s*22;ar(c,19,sy,52,18,'#17110f');let bx=20;for(let b=0;b<9&&bx<68;b++){const bw=3+((b*7+s*3)%4),bh=10+((b*5+s)%7);ar(c,bx,sy+18-bh,bw,bh,['#6a2a2a','#2a4a6a','#5a5a2a','#4a2a5a','#2a5a4a','#7a6a50'][(b+s*2)%6]);ar(c,bx,sy+18-bh,1,bh,'#0c0a0a');bx+=bw+1;}}
  ar(c,396,100,72,48,'#0e0c12');ar(c,398,102,68,46,'#33241e');ar(c,398,102,68,2,'#4e382c');ar(c,402,110,28,34,'#281b17');ar(c,434,110,28,34,'#281b17');ar(c,414,125,3,4,'#b09050');ar(c,446,125,3,4,'#b09050');
  ar(c,428,84,8,18,'#5a4a30');ar(c,420,70,24,15,'#d8c08a');ar(c,420,70,24,2,'#f2e2b0');ar(c,424,100,16,2,'#5a4a30');                              // 檯燈
  ar(c,160,62,30,36,'#0c0e18');ar(c,162,64,26,32,'#6a5a40');ar(c,165,67,20,26,'#1e2a24');c.fillStyle='#4a6a5a';c.beginPath();c.arc(175,82,6,0,6.28);c.fill();ar(c,170,87,10,6,'#2a3a34');
  ar(c,274,60,22,26,'#0c0e18');ar(c,276,62,18,22,'#6a5a40');ar(c,279,65,12,16,'#2a2030');
  c.fillStyle='#0c0e18';c.beginPath();c.arc(388,66,11,0,6.28);c.fill();c.fillStyle='#d8d0b8';c.beginPath();c.arc(388,66,9,0,6.28);c.fill();ar(c,388,60,1,7,'#1a1410');ar(c,388,66,5,1,'#1a1410');
  // 窗外月光落在地板上
  c.globalAlpha=0.08;c.fillStyle='#a8c8ff';for(const wx of[96,322]){c.beginPath();c.moveTo(wx,FLOOR0);c.lineTo(wx+54,FLOOR0);c.lineTo(wx+54+(wx<240?70:-10),222);c.lineTo(wx+(wx<240?10:-70),222);c.fill();}c.globalAlpha=1;
  // 近景：左下沙發扶手、右下桌角（壓暗，做出景深）
  c.fillStyle='#0b0a10';c.beginPath();c.moveTo(0,232);c.lineTo(46,226);c.lineTo(70,244);c.lineTo(78,LH);c.lineTo(0,LH);c.fill();
  c.fillStyle='#17131c';c.beginPath();c.moveTo(0,236);c.lineTo(44,230);c.lineTo(64,246);c.lineTo(70,LH);c.lineTo(0,LH);c.fill();
  c.fillStyle='#0b0a10';c.beginPath();c.moveTo(LW,238);c.lineTo(424,244);c.lineTo(410,LH);c.lineTo(LW,LH);c.fill();
  c.fillStyle='#1c1512';c.beginPath();c.moveTo(LW,242);c.lineTo(428,247);c.lineTo(418,LH);c.lineTo(LW,LH);c.fill();
  aBgReady=true;
}
/* ---------- 槍與手（槍口朝上的小圖，繪製時旋轉指向準心） ---------- */
function aBuildGuns(){
  const pal=PX.hexs([null,'#0b0a10','#3a3e4c','#6a7084','#a8aec0','#4a2e1c','#7a4e2e','#a8744a','#16161c','#e8e8f0','#d8b050','#fff0a0','#c83a2a','#5a4a48','#9a8078','#d8b8a8']);
  const{buf,sCaps,sEll,rectf,toCanvas,ell,line}=PX,mk=(w,h,fn)=>{const b=buf(w,h);const tip=fn(b);return{c:toCanvas(b,pal),w,h,tipY:tip};};
  const hand=(b,x,y)=>{sEll(b,x,y,6.5,5.5,13);for(let i=0;i<4;i++)line(b,x-5+i*3,y-1,x-5+i*3,y+3,1);};
  const arm=(b,x,y,h)=>{sCaps(b,x,y,x+4,h+6,7.5,9.5,2);rectf(b,x-6,y+1,12,2,3);};                               // 袖口
  AGUN.pistol=mk(48,96,b=>{arm(b,26,74,96);sCaps(b,24,22,24,52,4.6,4.8,2);rectf(b,22,16,4,4,3);rectf(b,23,14,2,3,4);sCaps(b,25,52,27,70,4.6,4.2,5);hand(b,26,62);return 14;});
  AGUN.magnum=mk(48,104,b=>{arm(b,26,82,104);sCaps(b,24,12,24,48,3.6,3.8,2);rectf(b,23,8,2,5,4);sEll(b,24,54,8,6.5,2);for(let i=0;i<3;i++)line(b,19+i*5,49,19+i*5,59,1);sCaps(b,25,60,28,78,4.6,4.2,5);hand(b,27,70);return 8;});
  AGUN.smg=mk(56,104,b=>{arm(b,32,80,104);sCaps(b,28,14,28,30,2.4,2.4,2);sCaps(b,28,30,28,66,6.2,6.2,2);rectf(b,25,34,6,3,4);sCaps(b,19,46,13,70,3.2,3.2,2);sCaps(b,30,64,33,78,4.4,4,5);hand(b,32,72);hand(b,17,56);return 10;});
  AGUN.shotgun=mk(56,120,b=>{arm(b,32,96,120);sCaps(b,25,6,25,64,2.8,2.8,2);sCaps(b,31,6,31,64,2.8,2.8,2);sCaps(b,28,38,28,58,7,7,5);for(let i=0;i<4;i++)line(b,22,41+i*4,34,41+i*4,1);sCaps(b,28,64,28,84,6,5.4,2);sCaps(b,30,84,34,98,5,4.6,5);hand(b,33,90);hand(b,28,50);return 2;});
}
function aDrawReset(){if(!aBgReady)aBuildBg();if(!AGUN.pistol)aBuildGuns();adx.clearRect(0,0,LW,LH);}
/* ---------- 會留在場上的貼花 ---------- */
function aDecalBlood(x,y,c,s){if(y<FLOOR0)return;adx.globalAlpha=0.75;ar(adx,x,y,s+1+(Math.random()*2|0),1,c);adx.globalAlpha=1;}
function aDecalHole(x,y){if(y>=FLOOR0){A.parts.push({x,y,vx:0,vy:-30,g:0,floorY:999,life:0.25,t:0,c:'#8a7a6a',s:2});ar(adx,x-1,y,3,1,'#150f0d');return;}
  ar(adx,x-1,y-1,3,3,'#0a0a10');ar(adx,x,y,1,1,'#000');ar(adx,x-2,y,1,1,'#3a4058');ar(adx,x+2,y-1,1,1,'#3a4058');
  for(let i=0;i<4;i++)A.parts.push({x,y,vx:rand(-50,50),vy:rand(-60,10),g:300,floorY:FLOOR0+rand(0,6),life:0.5,t:0,c:'#6a7090',s:1});}
function aDecalCorpse(m){m.stamped=true;const p=aProj(m.u,m.z),r=m.M.hw*p.s*1.2;adx.globalAlpha=0.6;adx.fillStyle='#5a0a12';adx.beginPath();adx.ellipse(p.x,p.y,r,r*0.24,0,0,6.28);adx.fill();adx.globalAlpha=1;}
/* 轟碎：把當下那一格造型切成小方塊噴出去 */
const aPixCache=new Map();
function aGib(m){const f=aFrame(m),q=aPos(m),s=q.s;let d=aPixCache.get(f);if(!d){d=f.c.getContext('2d').getImageData(0,0,f.w,f.h).data;aPixCache.set(f,d);}
  const step=f.w>100?6:4;for(let y=0;y<f.h;y+=step)for(let x=0;x<f.w;x+=step){const i=(y*f.w+x)*4;if(d[i+3]<128)continue;
    const dx=(x-f.ax)*s,dy=(y-f.ay)*s;A.parts.push({x:q.x+dx,y:q.y+dy,vx:dx*rand(2,6)+rand(-40,40),vy:dy*rand(0.5,2)-rand(40,170),g:420,floorY:q.y+rand(-4,8),life:rand(0.7,1.4),t:0,
      c:Math.random()<0.3?'#b01018':'rgb('+d[i]+','+d[i+1]+','+d[i+2]+')',s:Math.max(1,Math.round(step*s*0.5)),blood:Math.random()<0.4,bounce:1});}
  adx.globalAlpha=0.7;adx.fillStyle='#6a0a12';adx.beginPath();adx.ellipse(q.x,q.y,m.M.hw*s*1.6,m.M.hw*s*0.4,0,0,6.28);adx.fill();adx.globalAlpha=1;}

function aDrawEntrances(){
  const E=A.ent;
  // 門
  {const e=E.door,j=e.bang>0?Math.round(rand(-1,1)):0;
    if(e.open){ar(ax,209,62,46,86,'#030306');ar(ax,209,62,9,86,'#241a20');ar(ax,209,62,1,86,'#4a3a30');}
    else{ar(ax,209+j,62,46,86,'#3a2a26');for(let r=0;r<2;r++){ar(ax,214+j,68+r*42,36,34,'#2e201e');ar(ax,214+j,68+r*42,36,1,'#4e3a32');}ar(ax,247+j,106,3,5,'#b09050');}}
  // 窗
  for(const k of['winL','winR']){const e=E[k],wx=k==='winL'?96:322;if(!e.broken)continue;
    ar(ax,wx,58,54,56,'#05070c');ax.fillStyle='#7fa8d8';for(const[x0,y0,x1,y1,x2,y2]of[[0,0,14,0,0,16],[54,0,40,0,54,12],[0,56,0,42,10,56],[54,56,54,44,42,56],[20,0,30,0,24,9]]){ax.beginPath();ax.moveTo(wx+x0,58+y0);ax.lineTo(wx+x1,58+y1);ax.lineTo(wx+x2,58+y2);ax.fill();}}
  // 通風口
  {const e=E.vent;if(e.open)ar(ax,285,132,24,13,'#030306');else for(let i=0;i<5;i++)ar(ax,287+i*5,133,2,11,'#14161e');}
}
function aDrawMon(m){
  const f=aFrame(m),q=aPos(m),s=q.s,w=Math.round(f.w*s),h=Math.round(f.h*s);let al=1;
  if(m.st==='enter')al=clamp(1-m.t/m.t0+0.25,0,1);
  if(m.st==='dead'){if(m.gib)return;al=clamp((3.2-m.t)/0.8,0,1);}
  const sh=(m.st==='c_wind'||m.st==='b_wind')?Math.round(rand(-1,1)):0;
  ax.globalAlpha=0.35*al;ax.fillStyle='#000';ax.beginPath();ax.ellipse(q.x,aProj(m.u,m.z).y,m.M.hw*s*1.1,m.M.hw*s*0.26,0,0,6.28);ax.fill();
  ax.globalAlpha=al;ax.drawImage(m.flash>0?f.f:f.c,Math.round(q.x-f.ax*s)+sh,Math.round(q.y-f.ay*s),w,h);
  if(m.slow>0.3&&m.st!=='dead'){ax.globalAlpha=0.25;ax.drawImage(f.f,Math.round(q.x-f.ax*s),Math.round(q.y-f.ay*s),w,h);}
  ax.globalAlpha=1;
  // 蓄力警示
  if(m.st==='windup'||m.st==='c_wind'||m.st==='leap'||m.st==='b_wind'){const yy=q.y-m.M.h*s-8;ar(ax,q.x-1,yy-6,3,5,'#ff3030');ar(ax,q.x-1,yy,3,2,'#ff3030');}
  if(m.kind==='brute'&&m.st!=='dead'){const yy=q.y-m.M.h*s-4;ar(ax,q.x-14,yy,28,2,'#300');ar(ax,q.x-14,yy,28*m.hp/m.maxHp,2,'#e23');}
}
function aDrawLights(){
  const d=lerp(0.34,0.9,A.darkK),mo=aMouse();
  alx.globalCompositeOperation='source-over';alx.clearRect(0,0,120,68);alx.fillStyle='rgba(4,6,18,'+d+')';alx.fillRect(0,0,120,68);
  alx.globalCompositeOperation='destination-out';
  const punch=(x,y,r,a)=>{const g=alx.createRadialGradient(x/4,y/4,0,x/4,y/4,r/4);g.addColorStop(0,'rgba(0,0,0,'+a+')');g.addColorStop(0.45,'rgba(0,0,0,'+a+')');g.addColorStop(0.46,'rgba(0,0,0,'+a*0.6+')');g.addColorStop(0.72,'rgba(0,0,0,'+a*0.6+')');g.addColorStop(0.73,'rgba(0,0,0,'+a*0.28+')');g.addColorStop(1,'rgba(0,0,0,0)');alx.fillStyle=g;alx.beginPath();alx.arc(x/4,y/4,r/4,0,6.28);alx.fill();};
  if(A.darkK<0.98)punch(432,96,150,(1-A.darkK)*0.9);                 // 檯燈
  punch(123,150,70,0.4);punch(349,150,70,0.4);                        // 月光
  punch(mo.x,mo.y,lerp(46,74,A.darkK),lerp(0.3,0.95,A.darkK));        // 手電筒（跟著準心）
  for(const f of A.fires){const p=aProj(f.u,f.z);punch(p.x,p.y-10,90,0.9);}
  if(A.muzzle>0){alx.fillStyle='rgba(0,0,0,'+Math.min(0.85,A.muzzle*16)+')';alx.fillRect(0,0,120,68);}   // 槍口火光照亮整個房間
  ax.drawImage(ALM,0,0,LW,LH);
  if(A.muzzle>0){ax.fillStyle='rgba(255,220,150,'+A.muzzle*2.2+')';ax.fillRect(0,0,LW,LH);}
}
function aDrawGun(){
  const g=AGUN[A.weapon],mo=aMouse(),px=306,py=LH+62,rel=A.reloading>0,GS=1.6;
  let ang=Math.atan2(mo.y-py,mo.x-px)+Math.PI/2;ang=clamp(ang,-0.9,0.9);
  const dip=rel?Math.sin(clamp(1-A.reloading/A.reloadDur,0,1)*Math.PI)*26:0;
  ax.save();ax.translate(px+Math.sin(A.t*1.7)*1.5,py+dip+Math.cos(A.t*2.1)+A.recoil*7);ax.rotate(ang+A.recoil*0.05);ax.scale(GS,GS);
  ax.drawImage(g.c,-g.w/2,-g.h-14);
  if(A.muzzle>0.02){const ty=-g.h-14+g.tipY,r=6+A.recoil*5;ax.fillStyle='#fff6c0';ax.beginPath();for(let i=0;i<8;i++){const a=i*0.785+A.t*40,rr=i%2?r*0.4:r*(1+Math.random()*0.5);ax.lineTo(Math.cos(a)*rr,ty-3+Math.sin(a)*rr);}ax.fill();ax.fillStyle='#ffb040';ax.beginPath();ax.arc(0,ty-3,r*0.42,0,6.28);ax.fill();}
  ax.restore();
}
function arenaRender(){
  ax.setTransform(1,0,0,1,0,0);ax.globalAlpha=1;ax.drawImage(ABG,0,0);aDrawEntrances();ax.drawImage(ADEC,0,0);
  // 火
  for(const f of A.fires){const p=aProj(f.u,f.z),hw=AR.molotov.ru*lerp(150,214,f.z),a=clamp(f.t/0.6,0,1);
    ax.fillStyle='rgba(255,120,30,0.22)';ax.beginPath();ax.ellipse(p.x,p.y,hw*1.05,AR.molotov.rz*(FLOOR1-FLOOR0)*0.9,0,0,6.28);ax.fill();
    for(let i=0;i<26;i++){const fx=p.x-hw+(i+0.5)*hw*2/26,dz=Math.sin(i*2.3)*AR.molotov.rz*(FLOOR1-FLOOR0)*0.7,h=(12+Math.sin(A.t*14+i*1.9)*6+Math.sin(A.t*7+i)*4)*p.s*a,w=Math.max(2,Math.round(3*p.s));ar(ax,fx-w/2,p.y+dz-h,w,h,'#ff6a1e');ar(ax,fx-w/4,p.y+dz-h*0.6,Math.max(1,w/2),h*0.6,'#ffd85a');}}
  // 怪物：遠的先畫
  const list=A.mons.slice().sort((a,b)=>a.z-b.z);for(const m of list)aDrawMon(m);
  // 飛行物
  for(const pr of A.projs){if(pr.t<0)continue;const pp=aProjPos(pr),r=pp.r;
    if(pr.kind==='acid'){ax.fillStyle='#0c1408';ax.beginPath();ax.arc(pp.x,pp.y,r+1,0,6.28);ax.fill();ax.fillStyle='#7ac030';ax.beginPath();ax.arc(pp.x,pp.y,r,0,6.28);ax.fill();ax.fillStyle='#d2ff6a';ax.beginPath();ax.arc(pp.x-r*0.3,pp.y-r*0.3,r*0.4,0,6.28);ax.fill();}
    else{ax.save();ax.translate(pp.x,pp.y);ax.rotate(pr.rot+pr.t*5);ax.fillStyle='#0b0a10';ax.fillRect(-r-1,-r-1,r*2+2,r*2+2);ax.fillStyle='#5a4a40';ax.fillRect(-r,-r,r*2,r*2);ax.fillStyle='#7a6a58';ax.fillRect(-r,-r,r*1.2,r*0.8);ax.restore();}}
  for(const q of A.parts){ax.globalAlpha=clamp((q.life-q.t)/0.2,0,1);ar(ax,q.x,q.y,q.s,q.s,q.c);}ax.globalAlpha=1;
  for(const f of A.fx){const k=f.t/f.life;
    if(f.kind==='ring'){ax.strokeStyle='rgba(255,220,150,'+(1-k)+')';ax.lineWidth=1;ax.beginPath();ax.arc(f.x,f.y,lerp(8,f.r,k),0,6.28);ax.stroke();}
    else if(f.kind==='boom'){ax.fillStyle='rgba(255,'+(200-k*120|0)+',80,'+(1-k)*0.8+')';ax.beginPath();ax.arc(f.x,f.y,f.r*(0.3+k*0.7),0,6.28);ax.fill();}
    else if(f.kind==='pop'){ax.strokeStyle=f.c;ax.globalAlpha=1-k;ax.lineWidth=2;ax.beginPath();ax.arc(f.x,f.y,f.r*k,0,6.28);ax.stroke();ax.globalAlpha=1;}
    else if(f.kind==='shove'){ax.strokeStyle='rgba(255,255,255,'+(1-k)*0.8+')';ax.lineWidth=5*(1-k)+1;ax.beginPath();ax.arc(240,330,lerp(90,210,k),-2.5,-0.64);ax.stroke();}}
  aDrawLights();
  if(A.phase==='wave'||A.phase==='perk')aDrawGun();
  // 全螢幕：受傷紅框、酸液
  if(A.hurtFlash>0){const a=A.hurtFlash*0.6;for(let i=0;i<10;i++){ax.fillStyle='rgba(200,0,10,'+a*(1-i/10)+')';ax.fillRect(i*3,i*2,LW-i*6,2);ax.fillRect(i*3,LH-2-i*2,LW-i*6,2);ax.fillRect(i*3,i*2,3,LH-i*4);ax.fillRect(LW-3-i*3,i*2,3,LH-i*4);}}
  if(A.acid>0){const a=clamp(A.acid/0.8,0,1)*0.7;ax.fillStyle='rgba(122,192,48,'+a+')';for(let i=0;i<22;i++){const x=(i*137)%LW,y=(i*89)%200,r=10+(i*7)%22;ax.beginPath();ax.arc(x,y+(2.6-A.acid)*14,r,0,6.28);ax.fill();ax.fillRect(x-2,y,4,r+30+(2.6-A.acid)*24);}}
  // 貼到主畫布
  ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,W,H);
  const sh=A.shake*5;ctx.drawImage(ARC,Math.round(rand(-sh,sh)),Math.round(rand(-sh,sh)),W,H);
  aDrawHUD();
}
/* ---------- 原解析度的介面 ---------- */
function aDrawHUD(){
  ctx.textAlign='left';
  for(const t of A.texts){const k=t.t/t.life;ctx.globalAlpha=1-k*k;ctx.font='bold '+(t.big?20:15)+'px monospace';ctx.textAlign='center';ctx.fillStyle='#000';ctx.fillText(t.text,t.x*2+2,t.y*2-k*30+2);ctx.fillStyle=t.c;ctx.fillText(t.text,t.x*2,t.y*2-k*30);}
  ctx.globalAlpha=1;ctx.textAlign='left';
  for(let k=0;k<A.maxHearts;k++){ctx.fillStyle=k<A.hearts?'#ff2d3d':'#3a0d12';heart(26+k*26,20,8);}
  const W0=AR.waves[A.wave],left=A.queue.length+aAlive().length;
  ctx.font='16px monospace';ctx.fillStyle='#cde';ctx.textAlign='center';ctx.fillText(W0.name+(A.phase==='wave'?'　剩 '+left:''),480,28);
  ctx.textAlign='right';ctx.font='bold 22px monospace';ctx.fillStyle='#fff';ctx.fillText(''+A.score,W-20,30);
  if(A.combo>1){ctx.font='bold '+(18+Math.min(A.combo,12))+'px monospace';ctx.fillStyle=A.combo>=10?'#ff5030':'#ffd24a';ctx.fillText('×'+A.combo+' 連殺',W-20,60);rect(W-140,66,120*clamp(A.comboT/2.6,0,1),3,'#ffd24a');}
  const boss=A.mons.find(m=>m.kind==='boss'&&m.st!=='dead');
  if(boss){rect(280,44,400,14,'#200');rect(280,44,400*boss.hp/boss.maxHp,14,'#cc1818');ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(280,44,400,14);ctx.textAlign='center';ctx.font='12px monospace';ctx.fillStyle='#fff';
    ctx.fillText('巨口'+(boss.st==='b_roar'||boss.st==='b_stag'?' — 弱點外露！射發光的核心':boss.st==='b_wind'?' — 蓄力中，重擊打斷':''),480,55);}
  // 武器格
  ctx.textAlign='left';
  A.owned.forEach((k,i)=>{const x=10+i*120,cur=k===A.weapon,w=aWdef(k),s=A.ws[k];ctx.fillStyle=cur?'rgba(28,32,48,0.92)':'rgba(10,13,20,0.8)';ctx.fillRect(x,486,116,46);ctx.strokeStyle=cur?'#ffd24a':'#556';ctx.lineWidth=2;ctx.strokeRect(x,486,116,46);
    ctx.fillStyle=cur?'#fff':'#99a';ctx.font='13px monospace';ctx.fillText((i+1)+' '+w.name,x+8,504);
    ctx.fillStyle=s.mag===0?'#ff5040':cur?'#ffd24a':'#99a';ctx.font='bold 15px monospace';ctx.fillText(s.mag+'/'+(s.reserve<0?'∞':s.reserve),x+8,524);});
  ctx.font='13px monospace';const sk=1-A.shoveCd/A.shoveCdMax;ctx.fillStyle=sk>=1?'#cfe':'#667';ctx.fillText('F/右鍵 推擊',W-250,504);rect(W-150,497,60,6,'#1a1e2a');rect(W-150,497,60*sk,6,sk>=1?'#7fe0c0':'#4a6a80');
  ctx.fillStyle=A.molotov>0?'#ff9040':'#566';ctx.fillText('G 汽油彈 ×'+A.molotov,W-250,524);ctx.fillStyle='#667';ctx.fillText('R 裝填　B 標記',W-130,524);
  if(A.bannerT>0&&A.phase==='wave'){const a=clamp(A.bannerT/0.4,0,1);ctx.globalAlpha=a;ctx.fillStyle='rgba(0,0,0,0.55)';ctx.fillRect(0,110,W,70);ctx.fillStyle='#ffd24a';ctx.font='bold 36px monospace';ctx.textAlign='center';ctx.fillText(A.banner,480,157);ctx.globalAlpha=1;}
  ctx.textAlign='left';
  if(A.phase==='perk'){ctx.fillStyle='rgba(0,0,8,0.72)';ctx.fillRect(0,0,W,H);ctx.textAlign='center';ctx.fillStyle='#ffd24a';ctx.font='bold 30px monospace';ctx.fillText('清場！選一樣',480,120);ctx.fillStyle='#9aa';ctx.font='14px monospace';ctx.fillText('點卡片，或按 1 / 2 / 3',480,146);
    aPerkRects().forEach((r,i)=>{const P=AR.perks[r.k],hov=inBox(G.mouse.x,G.mouse.y,r);ctx.fillStyle=hov?'#222a3e':'#161a26';ctx.fillRect(r.x,r.y,r.w,r.h);ctx.strokeStyle=P.weapon?'#ff7050':hov?'#ffd24a':'#667';ctx.lineWidth=3;ctx.strokeRect(r.x,r.y,r.w,r.h);
      ctx.fillStyle=P.weapon?'#ff9070':'#fff';ctx.font='bold 20px monospace';ctx.fillText(P.name,r.x+r.w/2,r.y+44);ctx.fillStyle='#667';ctx.font='12px monospace';ctx.fillText(P.weapon?'新武器':'強化',r.x+r.w/2,r.y+66);
      ctx.fillStyle='#cde';ctx.font='14px monospace';ctx.textAlign='left';wrapText(P.desc,r.x+16,r.y+100,r.w-32,22);ctx.textAlign='center';ctx.fillStyle='#889';ctx.fillText('['+(i+1)+']',r.x+r.w/2,r.y+r.h-14);});ctx.textAlign='left';}
  if(A.phase==='dead'||A.phase==='win'){const win=A.phase==='win';ctx.fillStyle=win?'rgba(10,20,10,0.8)':'rgba(40,0,0,0.82)';ctx.fillRect(0,0,W,H);ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='bold 54px monospace';ctx.fillText(win?'守住了':'YOU DIED',480,170);
    ctx.font='20px monospace';ctx.fillStyle='#ffe8c0';ctx.fillText('分數 '+A.score+' · 擊殺 '+A.kills+' · 最高連殺 '+A.bestCombo+(win?' · 剩 '+A.hearts+' 心':' · 倒在'+AR.waves[A.wave].name),480,220);
    ctx.fillStyle='#ffd24a';ctx.fillText('最佳分數 '+(META.bestArena||0),480,254);
    const S=TL.log?TL.summary():null;if(S){ctx.font='14px monospace';ctx.fillStyle='#cde';let y=292;for(const k of AR.weaponOrder){const w=S.weapons[k];if(!w||!w.shots)continue;ctx.fillText(AR.weapons[k].name+'：'+w.shots+' 發 · 命中 '+Math.round(w.accuracy*100)+'% · 爆頭 '+Math.round(w.critRate*100)+'% · 擊殺 '+w.kills,480,y);y+=22;}}
    btn([380,400,200,36],'下載遊玩紀錄 (L)',false);ctx.textAlign='center';ctx.fillStyle=Math.sin(Date.now()/300)>0?'#ffd24a':'#996';ctx.font='18px monospace';if(A.endT>0.8)ctx.fillText('點其他地方回標題',480,470);ctx.textAlign='left';}
  // 準心
  if(A.phase==='wave'){const x=G.mouse.x,y=G.mouse.y,w=AR.weapons[A.weapon],k=A.recoil*6+A.heat*(w.heat||0)*2;ctx.strokeStyle='#fff';ctx.lineWidth=2;
    if(w.radius){ctx.strokeStyle='rgba(255,255,255,0.4)';ctx.beginPath();ctx.arc(x,y,w.radius*2,0,6.28);ctx.stroke();ctx.strokeStyle='#fff';}
    ctx.beginPath();ctx.moveTo(x-16-k,y);ctx.lineTo(x-6-k,y);ctx.moveTo(x+6+k,y);ctx.lineTo(x+16+k,y);ctx.moveTo(x,y-16-k);ctx.lineTo(x,y-6-k);ctx.moveTo(x,y+6+k);ctx.lineTo(x,y+16+k);ctx.stroke();ctx.fillStyle='#ff2020';ctx.fillRect(x-1,y-1,3,3);
    if(A.reloading>0){const kk=1-A.reloading/A.reloadDur;rect(x-30,y+26,60,6,'#11141c');rect(x-30,y+26,60*kk,6,'#7fe0c0');}}
  else drawCross();
}
