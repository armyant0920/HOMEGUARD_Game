"use strict";
/* 場景繪製：長景中的各房間、家具（資料驅動）、門窗、補給箱、光照遮罩。
   呼叫時 ctx 已平移到世界座標（translate(-camX,0)）。 */
const FURN={
  bookshelf(x,y,w,h,c,l){rect(x,y,w,h,c);for(let yy=y+8;yy<y+h-6;yy+=26){rect(x+4,yy,w-8,4,l);for(let bx=x+8;bx<x+w-8;bx+=10)rect(bx,yy-18,7,18,((bx-x)/10|0)%2?l:c);}},
  sofa(x,y,w,h,c){rect(x,y,w,h,c);rect(x,y-26,28,30,c);rect(x+w-28,y-26,28,30,c);rect(x,y-12,w,12,'#0d1018');},
  tv(x,y,w,h,c,l){rect(x-6,y-6,w+12,h+12,c);rect(x,y,w,h,'#0a1426');for(let k=0;k<5;k++)rect(x+10+k*22,y+h-10-k*8,12,k*8+8,'#1c2e4a');},
  bed(x,y,w,h,c,l){rect(x,y,w,h,c);rect(x,y-30,40,34,l);rect(x+40,y-18,90,22,'#23303f');},
  counter(x,y,w,h,c,l){rect(x,y,w,h,c);rect(x,y,w,8,l);rect(x+20,y-30,30,30,c);},
  frame(x,y,w,h,c,l){rect(x-4,y-4,w+8,h+8,l);rect(x,y,w,h,c);},
};
function visibleRooms(){const a=roomAt(G.camX),b=roomAt(G.camX+W-1),out=[];for(let i=a;i<=b;i++)out.push(i);return out;}
function drawRoom(i){
  const r=ROOMS[i],ox=r.ox,[tr,tg,tb]=r.tint;
  rect(ox,0,ROOM_W,VIEW_H,'rgb('+(tr*0.35|0)+','+(tg*0.35|0)+','+(tb*0.35|0)+')');rect(ox,VIEW_H,ROOM_W,100,'#0a0c12');
  const fc='rgb('+tr+','+tg+','+tb+')',fl='rgb('+Math.min(255,tr*1.7|0)+','+Math.min(255,tg*1.7|0)+','+Math.min(255,tb*1.7|0)+')';
  for(const f of r.furniture){const fn=FURN[f.type];if(fn)fn(f.x,f.y,f.w,f.h,fc,fl);}
  for(const p of r.portals){drawPortal(p);drawProgress(p);}
  rect(ox,0,12,VIEW_H,'#06070b');rect(ox+ROOM_W-12,0,12,VIEW_H,'#06070b');      // 房間之間的隔牆
  for(const c of r.candles)rect(c.x,c.y,10,40,'#cfcfd6');
}
function drawPortal(p){
  const t=G.threats[p.id],breaking=t&&t.st==='breaking',prog=breaking?clamp(t.breakT/t.breakDur,0,1):0;
  if(p.type==='door'){rect(p.x-8,p.y-8,p.w+16,p.h+16,'#1b2230');rect(p.x,p.y,p.w,p.h,breaking?'rgb('+(40+prog*150|0)+',20,20)':'#0c1320');for(let k=0;k<3;k++)rect(p.x+12,p.y+20+k*(p.h/3),p.w-24,p.h/4,'#0a0f1a');rect(p.x+p.w-26,p.y+p.h/2-4,10,12,'#caa23a');}
  else{rect(p.x-8,p.y-8,p.w+16,p.h+16,'#1b2230');rect(p.x,p.y,p.w,p.h,breaking?'rgb('+(40+prog*150|0)+',20,20)':'#3a5f8a');for(let yy=p.y+6;yy<p.y+p.h-4;yy+=12)rect(p.x+4,yy,p.w-8,5,breaking?'rgb('+(60+prog*120|0)+',30,30)':'#7fa8d8');}
  if(breaking){ctx.strokeStyle='rgba(200,30,30,'+(0.5+prog*0.5)+')';ctx.lineWidth=2;for(let k=0;k<3+prog*4;k++){ctx.beginPath();const sx=p.x+rand(0,p.w),sy=p.y+rand(0,p.h);ctx.moveTo(sx,sy);ctx.lineTo(sx+rand(-30,30),sy+rand(-30,30));ctx.stroke();}}
  // 木板（加固）：每片橫釘在門窗上
  for(let k=0;k<p.boards;k++){const by=p.y+p.h*(0.22+0.26*k),jit=breaking?rand(-1.5,1.5):0;
    rect(p.x-12,by+jit,p.w+24,16,'#8a6a3a');rect(p.x-12,by+jit,p.w+24,3,'#a8854c');rect(p.x-6,by+6+jit,4,4,'#2a2018');rect(p.x+p.w+2,by+6+jit,4,4,'#2a2018');}
  // 被噪音刺激：外框閃一下
  if(t&&t.noiseFlash>0){ctx.strokeStyle='rgba(255,170,60,'+(t.noiseFlash/0.35)+')';ctx.lineWidth=4;ctx.strokeRect(p.x-10,p.y-10,p.w+20,p.h+20);}
  // 正在釘木板的進度
  if(G.barPortal===p&&G.barT>0){const k=G.barT/BAL.barricade.hold;rect(p.x,p.y+p.h+6,p.w,6,'#221a10');rect(p.x,p.y+p.h+6,p.w*k,6,'#d8a850');}
}
function drawProgress(p){const t=G.threats[p.id];if(!t||t.st!=='breaking')return;const prog=clamp(t.breakT/t.breakDur,0,1);rect(p.x,p.y-18,p.w,8,'#220');rect(p.x,p.y-18,p.w*prog,8,'rgb(200,'+(60-prog*60|0)+',40)');}
function drawCrate(pk){const bob=Math.sin(pk.t*3)*4;
  const col=pk.kind==='planks'?'#d8a850':pk.kind==='fuse'?'#9cff7a':pk.wep==='shotgun'?'#ff8a3a':pk.wep==='smg'?'#7ad0ff':'#ffd24a';
  const label=pk.kind==='planks'?'木板':pk.kind==='fuse'?'保險絲':'AMMO';
  rect(pk.x-30,pk.y-22+bob,60,44,'#1a1a1f');ctx.strokeStyle=col;ctx.lineWidth=3;ctx.strokeRect(pk.x-30,pk.y-22+bob,60,44);
  ctx.fillStyle=col;ctx.font='bold 15px monospace';ctx.textAlign='center';ctx.fillText(label,pk.x,pk.y+5+bob);ctx.textAlign='left';}

/* 光照遮罩：暗房整片壓黑，再用蠟燭與手電筒（準心周圍）挖出亮區。
   怪物也會被黑暗蓋住，只剩眼睛的紅光（見 drawEyeGlow）。 */
const LM=document.createElement('canvas');LM.width=W;LM.height=VIEW_H;const lx=LM.getContext('2d');
function punch(x,y,r){const g=lx.createRadialGradient(x,y,r*0.25,x,y,r);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');lx.fillStyle=g;lx.beginPath();lx.arc(x,y,r,0,6.28);lx.fill();}
function drawDarkness(){
  const rooms=visibleRooms().filter(i=>!ROOMS[i].lightOn);if(!rooms.length)return;
  lx.globalCompositeOperation='source-over';lx.clearRect(0,0,W,VIEW_H);lx.fillStyle='rgba(0,0,6,'+BAL.light.dark+')';
  for(const i of rooms)lx.fillRect(ROOMS[i].ox-G.camX,0,ROOM_W,VIEW_H);
  lx.globalCompositeOperation='destination-out';
  for(const i of rooms)for(const c of ROOMS[i].candles)if(c.lit)punch(c.x+5-G.camX,c.y,BAL.light.candleR);
  if(state==='playing')punch(G.mouse.x,G.mouse.y,BAL.light.flashR);
  ctx.drawImage(LM,G.camX,0);
}
/* 遮罩之上：燭火與電燈開關（永遠看得到，才找得到） */
function drawLightsOver(i){const r=ROOMS[i];
  for(const c of r.candles){if(c.lit){ctx.fillStyle='#ffb030';ctx.beginPath();ctx.ellipse(c.x+5,c.y-6,4,9,0,0,6.28);ctx.fill();ctx.fillStyle='#ffe890';ctx.beginPath();ctx.ellipse(c.x+5,c.y-4,2,5,0,0,6.28);ctx.fill();}
    else{ctx.strokeStyle='#556';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(c.x+5,c.y-4);ctx.lineTo(c.x+5,c.y-12);ctx.stroke();}}
  rect(r.sw.x,r.sw.y,36,46,r.lightOn?'#caa23a':'#2b2b30');rect(r.sw.x+10,r.sw.y+12,16,22,r.lightOn?'#fff0a0':(G.power<=0?'#401010':'#15151a'));
}
function drawParts(){for(const q of G.parts){ctx.globalAlpha=clamp((q.life-q.t)/0.25,0,1);rect(q.x-q.size/2,q.y-q.size/2,q.size,q.size,q.c);}ctx.globalAlpha=1;}
function drawFx(){for(const f of G.fx){const k=f.t/f.life;
  if(f.kind==='blast'){ctx.strokeStyle='rgba(255,200,120,'+(1-k)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(f.x,f.y,lerp(12,f.r,k),0,6.28);ctx.stroke();}
  else if(f.kind==='shove'){ctx.strokeStyle='rgba(255,255,255,'+(1-k)*0.8+')';ctx.lineWidth=10*(1-k)+2;ctx.beginPath();ctx.arc(f.x,560,lerp(180,420,k),-2.5,-0.64);ctx.stroke();}
  else{ctx.fillStyle='rgba(255,240,180,'+(1-k)+')';ctx.beginPath();ctx.arc(f.x,f.y,lerp(2,10,k),0,6.28);ctx.fill();}}}
