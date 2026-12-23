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
  shelf(x,y,w,h,c,l){rect(x,y,w,h,c);for(let yy=y+6;yy<y+h-8;yy+=22){rect(x+4,yy+14,w-8,4,l);for(let bx=x+8;bx<x+w-12;bx+=14)rect(bx,yy,9,14,((bx-x)/14|0)%3?l:'#0d1018');}},
  fridge(x,y,w,h,c,l){rect(x,y,w,h,l);rect(x+6,y+6,w-12,h-12,'#0a1426');rect(x+w/2-1,y+6,2,h-12,l);for(let k=1;k<3;k++)rect(x+6,y+k*h/3,w-12,3,c);},
  crates(x,y,w,h,c,l){const s=Math.min(w/2,h/2);for(const[cx,cy]of[[0,h-s],[s,h-s],[s*0.5,h-2*s]]){rect(x+cx,y+cy,s-4,s-4,c);ctx.strokeStyle=l;ctx.lineWidth=2;ctx.strokeRect(x+cx+1,y+cy+1,s-6,s-6);ctx.beginPath();ctx.moveTo(x+cx+1,y+cy+1);ctx.lineTo(x+cx+s-5,y+cy+s-5);ctx.stroke();}},
  pew(x,y,w,h,c,l){rect(x,y+h*0.4,w,h*0.6,c);rect(x,y,w,h*0.45,l);rect(x,y,10,h,c);rect(x+w-10,y,10,h,c);},
  altar(x,y,w,h,c,l){rect(x,y+h*0.35,w,h*0.65,c);rect(x-10,y+h*0.3,w+20,10,l);rect(x+w/2-5,y-50,10,h*0.3+50,l);rect(x+w/2-22,y-30,44,10,l);},
  car(x,y,w,h,c,l){rect(x,y+h*0.4,w,h*0.42,l);rect(x+w*0.2,y,w*0.5,h*0.45,l);rect(x+w*0.24,y+6,w*0.42,h*0.32,'#0a1426');for(const wx of[0.2,0.78]){ctx.fillStyle='#07080c';ctx.beginPath();ctx.arc(x+w*wx,y+h*0.84,h*0.2,0,6.28);ctx.fill();}rect(x+w-14,y+h*0.5,10,8,'#caa23a');},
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
  drawTurret(i);
  if(G.lights[i]){const lx0=ox+660;rect(lx0-4,0,8,14,'#2a303c');rect(lx0-16,14,32,12,'#d8dce8');ctx.fillStyle='rgba(255,250,210,0.06)';ctx.beginPath();ctx.moveTo(lx0-14,26);ctx.lineTo(lx0+14,26);ctx.lineTo(lx0+300,VIEW_H);ctx.lineTo(lx0-300,VIEW_H);ctx.fill();}
}
function drawPortal(p){
  const t=G.threats[p.id],breaking=t&&t.st==='breaking',max=portalMax(p),prog=1-clamp(p.hp/max,0,1),open=p.broken&&p.boardHp<=0;
  const red=breaking||open;
  if(p.type==='vent'){rect(p.x-5,p.y-5,p.w+10,p.h+10,p.level>=2?'#5a6474':'#2a3140');rect(p.x,p.y,p.w,p.h,open?'#020203':red?'rgb('+(30+prog*120|0)+',14,14)':'#0a0d14');
    if(!open)for(let xx=p.x+6;xx<p.x+p.w-4;xx+=p.level>=1?9:13)rect(xx,p.y+3,4,p.h-6,breaking?'rgb('+(70+prog*110|0)+',40,40)':'#4a5468');}
  else if(p.type==='door'){rect(p.x-8,p.y-8,p.w+16,p.h+16,p.level>=2?'#39404e':'#1b2230');rect(p.x,p.y,p.w,p.h,open?'#050406':red?'rgb('+(40+prog*150|0)+',20,20)':'#0c1320');
    if(!open){for(let k=0;k<3;k++)rect(p.x+12,p.y+20+k*(p.h/3),p.w-24,p.h/4,p.level>=3?'#2a303c':'#0a0f1a');rect(p.x+p.w-26,p.y+p.h/2-4,10,12,'#caa23a');}
    else{rect(p.x,p.y,18,p.h,'#141a26');rect(p.x+p.w-12,p.y+p.h*0.55,12,p.h*0.45,'#141a26');}}   // 破口：只剩門框殘片
  else{rect(p.x-8,p.y-8,p.w+16,p.h+16,p.level>=2?'#39404e':'#1b2230');rect(p.x,p.y,p.w,p.h,open?'#050406':red?'rgb('+(40+prog*150|0)+',20,20)':'#3a5f8a');
    if(!open)for(let yy=p.y+6;yy<p.y+p.h-4;yy+=12)rect(p.x+4,yy,p.w-8,5,breaking?'rgb('+(60+prog*120|0)+',30,30)':'#7fa8d8');
    else{ctx.fillStyle='#7fa8d8';for(const[ax,ay]of[[0,0],[0.8,0],[0,0.8],[0.85,0.85]]){ctx.beginPath();ctx.moveTo(p.x+ax*p.w,p.y+ay*p.h);ctx.lineTo(p.x+ax*p.w+p.w*0.15,p.y+ay*p.h+(ay?p.h*0.2:0));ctx.lineTo(p.x+ax*p.w+(ax?p.w*0.15:0),p.y+ay*p.h+p.h*0.15);ctx.fill();}}}
  // 升級外觀：鐵條 / 鐵絲網
  if(p.level>=1&&!open&&p.type!=='vent'){ctx.strokeStyle=p.level>=2?'#9aa4b4':'#6a5230';ctx.lineWidth=p.level>=2?4:5;const n=p.level>=3?5:p.level>=2?3:2;
    for(let k=1;k<=n;k++){const xx=p.x+p.w*k/(n+1);ctx.beginPath();ctx.moveTo(xx,p.y);ctx.lineTo(xx,p.y+p.h);ctx.stroke();}}
  if(breaking){ctx.strokeStyle='rgba(200,30,30,'+(0.5+prog*0.5)+')';ctx.lineWidth=2;for(let k=0;k<3+prog*4;k++){ctx.beginPath();const sx=p.x+rand(0,p.w),sy=p.y+rand(0,p.h);ctx.moveTo(sx,sy);ctx.lineTo(sx+rand(-30,30),sy+rand(-30,30));ctx.stroke();}}
  // 木板（加固）：每片橫釘在門窗上
  for(let k=0;k<boardsOf(p);k++){const by=p.type==='vent'?p.y+2+k*14:p.y+p.h*(0.22+0.26*k),jit=breaking?rand(-1.5,1.5):0;
    rect(p.x-12,by+jit,p.w+24,p.type==='vent'?11:16,'#8a6a3a');rect(p.x-12,by+jit,p.w+24,3,'#a8854c');rect(p.x-6,by+6+jit,4,4,'#2a2018');rect(p.x+p.w+2,by+6+jit,4,4,'#2a2018');}
  // 汽油桶
  if(p.trap==='barrel'){const bx=p.x+p.w+14,by2=p.type==='door'?p.y+p.h-44:p.y+p.h+2;if(p.trapArmed){rect(bx,by2,26,42,'#a02818');rect(bx,by2+8,26,4,'#55504a');rect(bx,by2+28,26,4,'#55504a');rect(bx+8,by2+14,10,10,'#ffb030');}else rect(bx,by2+34,30,8,'#2a2420');}
  // 捕獸夾
  if(p.trap==='bear'){const tx=p.x+p.w/2,ty=p.type==='door'?p.y+p.h-4:p.y+p.h+14,c=p.trapArmed?'#c8ccd8':'#4a4e5a';
    rect(tx-22,ty,44,5,c);ctx.fillStyle=c;for(let k=0;k<6;k++){ctx.beginPath();ctx.moveTo(tx-20+k*7,ty);ctx.lineTo(tx-17+k*7,ty-(p.trapArmed?9:3));ctx.lineTo(tx-14+k*7,ty);ctx.fill();}}
  // 被噪音刺激 / 被炸到：外框閃一下
  const nf=Math.max(t?t.noiseFlash:0,p._flash||0);
  if(nf>0){ctx.strokeStyle='rgba(255,170,60,'+(nf/0.35)+')';ctx.lineWidth=4;ctx.strokeRect(p.x-10,p.y-10,p.w+20,p.h+20);}
  // 正在釘木板的進度
  if(G.barPortal===p&&G.barT>0){const k=G.barT/BAL.barricade.hold;rect(p.x,p.y+p.h+6,p.w,6,'#221a10');rect(p.x,p.y+p.h+6,p.w*k,6,'#d8a850');}
}
/* 門窗耐久條：受損或正被破壞時顯示（在暗處會被黑暗蓋住，要用光照才看得到） */
function drawProgress(p){const t=G.threats[p.id],max=portalMax(p);if(!(t&&t.st==='breaking')&&p.hp>=max)return;
  const k=clamp(p.hp/max,0,1);rect(p.x,p.y-18,p.w,8,'#220');rect(p.x,p.y-18,p.w*k,8,k>0.5?'#60c060':k>0.25?'#e0a030':'#d83030');}
function drawTurret(i){const tu=G.turrets[i];if(!tu)return;const q=turretPos(i);
  rect(q.x-5,0,10,q.y-8,'#2a303c');rect(q.x-16,q.y-12,32,20,'#4a5468');rect(q.x-4,q.y+8,8,14,'#8a94a8');
  rect(q.x-12,q.y-8,6,6,tu.flash>0?'#fff0a0':'#7fe0c0');}
/* 搜索點與修復目標（畫在黑暗之上，找得到才公平） */
function drawObjective(){
  const o=G.obj;if(!o)return;
  if(o.kind==='search'){for(const q of o.spots){if(q.done)continue;const a=0.5+Math.sin(G.time*5+q.x)*0.3,s=18;
      ctx.strokeStyle='rgba(255,210,74,'+a+')';ctx.lineWidth=3;for(const[dx,dy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){ctx.beginPath();ctx.moveTo(q.x+dx*s,q.y+dy*(s-8));ctx.lineTo(q.x+dx*s,q.y+dy*s);ctx.lineTo(q.x+dx*(s-8),q.y+dy*s);ctx.stroke();}
      ctx.fillStyle='rgba(255,210,74,'+a+')';ctx.font='bold 16px monospace';ctx.textAlign='center';ctx.fillText('?',q.x,q.y+6);ctx.textAlign='left';
      if(G.holdTarget===q)rect(q.x-24,q.y+26,48*G.holdT/ROUTE.searchHold,5,'#ffd24a');}}
  else{const k=o.prog/o.need,done=k>=1;rect(o.x-46,o.y,92,70,'#2a303c');rect(o.x-40,o.y+6,80,34,done?'#1c4a30':'#1a1e2a');rect(o.x-30,o.y+46,20,16,'#4a5468');rect(o.x+10,o.y+46,20,16,'#4a5468');
    rect(o.x-34,o.y+12,10,10,done?'#7fe0c0':(Math.sin(G.time*8)>0?'#ff5040':'#602018'));
    ctx.fillStyle=done?'#7fe0c0':'#ffd24a';ctx.font='13px monospace';ctx.textAlign='center';ctx.fillText(o.name+(done?' ✓':''),o.x,o.y-22);ctx.textAlign='left';
    rect(o.x-46,o.y-14,92,7,'#221a10');rect(o.x-46,o.y-14,92*k,7,done?'#7fe0c0':'#d8a850');}
}
function drawCrate(pk){const bob=Math.sin(pk.t*3)*4;
  const col=pk.kind==='planks'?'#d8a850':pk.kind==='fuse'?'#9cff7a':pk.kind==='throw'?'#ff7050':pk.wep==='shotgun'?'#ff8a3a':pk.wep==='smg'?'#7ad0ff':'#ffd24a';
  const label=pk.kind==='planks'?'木板':pk.kind==='fuse'?'保險絲':pk.kind==='throw'?THROW[pk.which].name:'AMMO';
  rect(pk.x-30,pk.y-22+bob,60,44,'#1a1a1f');ctx.strokeStyle=col;ctx.lineWidth=3;ctx.strokeRect(pk.x-30,pk.y-22+bob,60,44);
  ctx.fillStyle=col;ctx.font='bold 15px monospace';ctx.textAlign='center';ctx.fillText(label,pk.x,pk.y+5+bob);ctx.textAlign='left';
  // 擬態者的破綻：箱子底下露出一排牙，偶爾抽動（暗處看不到）
  if(pk.fake){const tw=Math.sin(pk.t*1.7)>0.93?3:0;ctx.fillStyle='#e8e8f0';for(let k=0;k<6;k++){ctx.beginPath();ctx.moveTo(pk.x-24+k*8+tw,pk.y+22+bob);ctx.lineTo(pk.x-20+k*8+tw,pk.y+28+bob);ctx.lineTo(pk.x-16+k*8+tw,pk.y+22+bob);ctx.fill();}}}

/* 光照遮罩：暗房整片壓黑，再用蠟燭與手電筒（準心周圍）挖出亮區。
   怪物也會被黑暗蓋住，只剩眼睛的紅光（見 drawEyeGlow）。 */
const LM=document.createElement('canvas');LM.width=W;LM.height=VIEW_H;const lx=LM.getContext('2d');
function punch(x,y,r){const g=lx.createRadialGradient(x,y,r*0.25,x,y,r);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');lx.fillStyle=g;lx.beginPath();lx.arc(x,y,r,0,6.28);lx.fill();}
function drawDarkness(){
  const rooms=visibleRooms().filter(i=>!isLitRoom(i));if(!rooms.length)return;
  lx.globalCompositeOperation='source-over';lx.clearRect(0,0,W,VIEW_H);lx.fillStyle='rgba(0,0,6,'+BAL.light.dark+')';
  for(const i of rooms)lx.fillRect(ROOMS[i].ox-G.camX,0,ROOM_W,VIEW_H);
  lx.globalCompositeOperation='destination-out';
  for(const i of rooms)for(const c of ROOMS[i].candles)if(c.lit)punch(c.x+5-G.camX,c.y,BAL.light.candleR);
  for(const f of G.fires)punch(f.x-G.camX,400,f.r*1.5);
  if(state==='playing')punch(G.mouse.x,G.mouse.y,BAL.light.flashR);
  ctx.drawImage(LM,G.camX,0);
}
/* 遮罩之上：燭火與電燈開關（永遠看得到，才找得到） */
function drawLightsOver(i){const r=ROOMS[i];
  for(const c of r.candles){if(c.lit){ctx.fillStyle='#ffb030';ctx.beginPath();ctx.ellipse(c.x+5,c.y-6,4,9,0,0,6.28);ctx.fill();ctx.fillStyle='#ffe890';ctx.beginPath();ctx.ellipse(c.x+5,c.y-4,2,5,0,0,6.28);ctx.fill();}
    else{ctx.strokeStyle='#556';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(c.x+5,c.y-4);ctx.lineTo(c.x+5,c.y-12);ctx.stroke();}}
  if(r.sw){rect(r.sw.x,r.sw.y,36,46,r.lightOn?'#caa23a':'#2b2b30');rect(r.sw.x+10,r.sw.y+12,16,22,r.lightOn?'#fff0a0':(G.power<=0?'#401010':'#15151a'));}
}
/* 汽油彈火焰、信號彈紅光 */
function drawFires(){
  for(const f of G.fires){const a=clamp(f.t/0.6,0,1);
    for(let k=0;k<16;k++){const fx=f.x-f.r+(k+0.5)*(f.r*2/16),h=(26+Math.sin(G.time*13+k*1.9)*14+Math.sin(G.time*7+k)*8)*a;
      rect(fx-7,VIEW_H-h,14,h,'rgba(255,110,30,0.85)');rect(fx-4,VIEW_H-h*0.6,8,h*0.6,'rgba(255,220,90,0.9)');}}
  for(const i of visibleRooms()){const r=ROOMS[i];if(r.flareT>0){const a=clamp(r.flareT/1.5,0,1);ctx.fillStyle='rgba(255,60,40,'+(0.10*a)+')';ctx.fillRect(r.ox,0,ROOM_W,VIEW_H);
    ctx.fillStyle='rgba(255,200,180,'+a+')';ctx.beginPath();ctx.arc(r.ox+ROOM_W/2,40+Math.sin(G.time*3)*6,7,0,6.28);ctx.fill();}}
}
function drawParts(){for(const q of G.parts){ctx.globalAlpha=clamp((q.life-q.t)/0.25,0,1);rect(q.x-q.size/2,q.y-q.size/2,q.size,q.size,q.c);}ctx.globalAlpha=1;}
function drawFx(){for(const f of G.fx){const k=f.t/f.life;
  if(f.kind==='blast'){ctx.strokeStyle='rgba(255,200,120,'+(1-k)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(f.x,f.y,lerp(12,f.r,k),0,6.28);ctx.stroke();}
  else if(f.kind==='shove'){ctx.strokeStyle='rgba(255,255,255,'+(1-k)*0.8+')';ctx.lineWidth=10*(1-k)+2;ctx.beginPath();ctx.arc(f.x,560,lerp(180,420,k),-2.5,-0.64);ctx.stroke();}
  else if(f.kind==='tracer'){ctx.globalAlpha=1-k;ctx.strokeStyle=f.c||'#fff0a0';ctx.lineWidth=f.c?5:2;ctx.beginPath();ctx.moveTo(f.x0,f.y0);ctx.lineTo(f.x,f.y);ctx.stroke();ctx.globalAlpha=1;}
  else if(f.kind==='text'){ctx.fillStyle='rgba(255,210,74,'+(1-k*k)+')';ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.fillText(f.text,f.x,f.y-k*26);ctx.textAlign='left';}
  else if(f.kind==='nail'){rect(f.x-2,f.y-2,4,4,'#d8dce8');}
  else{ctx.fillStyle='rgba(255,240,180,'+(1-k)+')';ctx.beginPath();ctx.arc(f.x,f.y,lerp(2,10,k),0,6.28);ctx.fill();}}}
/* 暴雨夜：雨絲與閃電（螢幕座標） */
function drawStorm(){
  if(NIGHT().theme!=='storm')return;
  ctx.strokeStyle='rgba(150,180,220,0.16)';ctx.lineWidth=1;ctx.beginPath();
  for(let k=0;k<46;k++){const x=(k*97+G.time*900)%(W+120)-60,y=(k*53+G.time*1300)%VIEW_H;ctx.moveTo(x,y);ctx.lineTo(x-8,y+22);}ctx.stroke();
  if(G.lightning>0){ctx.fillStyle='rgba(220,230,255,'+(G.lightning/0.3*0.35)+')';ctx.fillRect(0,0,W,VIEW_H);}
}
