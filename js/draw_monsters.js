"use strict";
/* ---------------- 繪製：怪物（三種精緻化外型） ----------------
   座標系：原點在腳，向上為負 y，頭頂約 -60*s */
function teeth(x0,x1,y,h,s){ctx.fillStyle='#fff';let n=Math.floor((x1-x0)/(2.4*s));for(let i=0;i<n;i++){const tx=x0+i*2.4*s;ctx.beginPath();ctx.moveTo(tx,y);ctx.lineTo(tx+1.2*s,y+h);ctx.lineTo(tx+2.4*s,y);ctx.fill();}}
function drawNormal(s,t,flash,danger){
  const Wc=flash?'#fff7d0':'#edeff5',Sh=flash?'#e6d49a':'#9097ac',E=danger?'#ff3636':'#cf1a22';
  // legs
  limb(-3*s,-18*s,-6*s+Math.sin(t)*s,0,3.2*s,Sh);limb(3*s,-18*s,6*s-Math.sin(t)*s,0,3.2*s,Wc);
  // torso
  ctx.fillStyle=Wc;ctx.beginPath();ctx.moveTo(-6*s,-40*s);ctx.lineTo(6*s,-40*s);ctx.lineTo(5*s,-16*s);ctx.lineTo(-5*s,-16*s);ctx.closePath();ctx.fill();
  ctx.fillStyle=Sh;ctx.fillRect(2*s,-40*s,4*s,24*s);
  // arms
  for(const d of[-1,1]){const a=Math.sin(t)*d*0.4;ctx.save();ctx.translate(d*5*s,-37*s);ctx.rotate(d*1.0+a);limb(0,0,15*s,-2*s,2.6*s,d<0?Sh:Wc);for(let f=-2;f<=2;f++)limb(15*s,-2*s,18*s,-2*s+f*1.5*s,1.4*s,Wc);ctx.restore();}
  // head
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-50*s,11*s,12.5*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(5*s,-50*s,6*s,12*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=E;ctx.fillRect(-7*s,-54*s,4*s,4.5*s);ctx.fillRect(3*s,-54*s,4*s,4.5*s);ctx.fillRect(-2*s,-60*s,4*s,4*s);
  ctx.fillStyle='#7a0a0a';ctx.fillRect(-7*s,-46*s,14*s,7*s);teeth(-7*s,7*s,-46*s,3*s,s);
  ctx.strokeStyle='#9a1414';ctx.lineWidth=1.4*s;ctx.beginPath();ctx.moveTo(1*s,-39*s);ctx.lineTo(1*s,-33*s);ctx.stroke();
}
function drawFast(s,t,flash,danger){
  const Wc=flash?'#fff0d0':'#f4dbe8',Sh=flash?'#e6c9a0':'#bf9fb0',E=danger?'#ff4080':'#ff2a70';
  ctx.save();ctx.rotate(0.16);
  // long legs mid-stride
  limb(-2*s,-22*s,-9*s,0,2.6*s,Sh);limb(2*s,-22*s,9*s,2*s,2.6*s,Wc);
  // slim torso
  ctx.fillStyle=Wc;ctx.beginPath();ctx.moveTo(-4*s,-44*s);ctx.lineTo(4*s,-44*s);ctx.lineTo(3*s,-20*s);ctx.lineTo(-3*s,-20*s);ctx.closePath();ctx.fill();
  ctx.fillStyle=Sh;ctx.fillRect(1*s,-44*s,3*s,24*s);
  // 4 thin arms
  const arms=[[-1,1.4],[-1,0.5],[1,1.4],[1,0.5]];
  for(const[d,r0]of arms){ctx.save();ctx.translate(d*3*s,-40*s);ctx.rotate(d*r0+Math.sin(t)*d*0.3);limb(0,0,17*s,0,1.8*s,d<0?Sh:Wc);limb(17*s,0,20*s,-2*s,1.2*s,Wc);ctx.restore();}
  // small head, 4 eyes row, slit mouth
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-50*s,8*s,9*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(4*s,-50*s,4*s,9*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=E;for(let k=0;k<4;k++)ctx.fillRect(-6*s+k*3.2*s,-52*s,2.2*s,3*s);
  ctx.fillStyle='#6a0830';ctx.fillRect(-5*s,-45*s,10*s,2.4*s);
  ctx.restore();
}
function drawBrute(s,t,flash,danger){
  const Wc=flash?'#fff7d0':'#dee0e8',Sh=flash?'#e0cf98':'#8e909e',E=danger?'#ff3a1a':'#d52a10';
  // stubby legs
  limb(-7*s,-14*s,-9*s,0,5*s,Sh);limb(7*s,-14*s,9*s,0,5*s,Wc);
  // bulbous torso
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-26*s,17*s,18*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(8*s,-24*s,9*s,16*s,0,0,6.28);ctx.fill();
  // thick arms
  for(const d of[-1,1]){ctx.save();ctx.translate(d*14*s,-32*s);ctx.rotate(d*0.7+Math.sin(t)*d*0.25);limb(0,0,13*s,-4*s,5*s,d<0?Sh:Wc);for(let f=-1;f<=1;f++)limb(13*s,-4*s,17*s,-4*s+f*3*s,2.4*s,Wc);ctx.restore();}
  // giant gaping maw across upper torso
  ctx.fillStyle='#5a0606';ctx.beginPath();ctx.ellipse(0,-30*s,12*s,9*s,0,0,6.28);ctx.fill();
  teeth(-11*s,11*s,-38*s,4*s,s);
  ctx.fillStyle='#fff';for(let i=0;i<8;i++){const tx=-10*s+i*2.6*s;ctx.beginPath();ctx.moveTo(tx,-22*s);ctx.lineTo(tx+1.3*s,-26*s);ctx.lineTo(tx+2.6*s,-22*s);ctx.fill();}
  // many scattered eyes
  ctx.fillStyle=E;const eyes=[[-9,-42],[7,-43],[-2,-46],[11,-36],[-12,-34],[3,-39]];
  for(const[ex,ey]of eyes)ctx.fillRect(ex*s,ey*s,3.4*s,3.4*s);
  // blood drips
  ctx.strokeStyle='#8a1010';ctx.lineWidth=1.6*s;for(const dx of[-6,2,8]){ctx.beginPath();ctx.moveTo(dx*s,-22*s);ctx.lineTo(dx*s,-22*s+rand(5,9)*s);ctx.stroke();}
}
/* 尖叫者：細長、長頸、整張臉是一個圓洞般的嘴 */
function drawScreamer(s,t,flash,danger){
  const Wc=flash?'#fff7d0':'#f1e9c8',Sh=flash?'#e6d49a':'#a89c70',open=danger?1:0.6+Math.sin(t*0.7)*0.15;
  limb(-3*s,-20*s,-5*s,0,2.4*s,Sh);limb(3*s,-20*s,5*s,0,2.4*s,Wc);
  ctx.fillStyle=Wc;ctx.beginPath();ctx.moveTo(-5*s,-38*s);ctx.lineTo(5*s,-38*s);ctx.lineTo(3*s,-18*s);ctx.lineTo(-3*s,-18*s);ctx.closePath();ctx.fill();
  for(const d of[-1,1]){ctx.save();ctx.translate(d*4*s,-36*s);ctx.rotate(d*(2.0+Math.sin(t)*0.15));limb(0,0,14*s,0,2*s,d<0?Sh:Wc);ctx.restore();}   // 雙臂高舉
  limb(0,-38*s,0,-46*s,3*s,Sh);
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-52*s,8.5*s,9*s,0,0,6.28);ctx.fill();
  ctx.fillStyle='#4a0410';ctx.beginPath();ctx.ellipse(0,-51*s,5.5*s*open,7*s*open,0,0,6.28);ctx.fill();
  ctx.fillStyle='#ffe23a';ctx.fillRect(-7*s,-59*s,2.4*s,2.4*s);ctx.fillRect(4.6*s,-59*s,2.4*s,2.4*s);
}
/* 膨脹者：鼓脹的球狀身體，脈動、佈滿膿皰 */
function drawBloater(s,t,flash,danger){
  const pul=1+Math.sin(t*0.8)*(danger?0.09:0.04),Wc=flash?'#fffbd0':'#cfe0a0',Sh=flash?'#e0d898':'#8ea860';
  limb(-6*s,-10*s,-8*s,0,4*s,Sh);limb(6*s,-10*s,8*s,0,4*s,Wc);
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-28*s,17*s*pul,19*s*pul,0,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(7*s,-26*s,9*s*pul,16*s*pul,0,0,6.28);ctx.fill();
  ctx.fillStyle=danger?'#ff7a20':'#c85a18';for(const[px,py,pr]of[[-9,-34,3],[4,-40,2.4],[-3,-22,3.4],[10,-20,2.6],[-12,-22,2.2]]){ctx.beginPath();ctx.arc(px*s*pul,py*s,pr*s,0,6.28);ctx.fill();}
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(0,-50*s,6*s,6*s,0,0,6.28);ctx.fill();
  ctx.fillStyle='#d52a10';ctx.fillRect(-4*s,-52*s,2.4*s,2.4*s);ctx.fillRect(1.6*s,-52*s,2.4*s,2.4*s);
  ctx.fillStyle='#5a0606';ctx.fillRect(-3*s,-48*s,6*s,2*s);
}
/* 畏光者：近乎全黑的剪影，只有一雙大眼 */
function drawLurker(s,t,flash,danger){
  const Bc=flash?'#6a5a80':'#16121e',Rim='#3a2c50';
  ctx.save();ctx.rotate(-0.1);
  limb(-3*s,-22*s,-8*s,0,3*s,Bc);limb(3*s,-22*s,7*s,0,3*s,Bc);
  ctx.fillStyle=Bc;ctx.beginPath();ctx.moveTo(-7*s,-44*s);ctx.lineTo(7*s,-44*s);ctx.lineTo(4*s,-20*s);ctx.lineTo(-4*s,-20*s);ctx.closePath();ctx.fill();
  for(const d of[-1,1]){ctx.save();ctx.translate(d*6*s,-40*s);ctx.rotate(d*(0.9+Math.sin(t)*0.3));limb(0,0,18*s,2*s,2.2*s,Bc);for(let f=-1;f<=1;f++)limb(18*s,2*s,23*s,2*s+f*2.5*s,1.2*s,Rim);ctx.restore();}
  ctx.fillStyle=Bc;ctx.beginPath();ctx.ellipse(0,-51*s,9*s,10*s,0,0,6.28);ctx.fill();
  ctx.strokeStyle=Rim;ctx.lineWidth=1.2*s;ctx.beginPath();ctx.ellipse(0,-51*s,9*s,10*s,0,0,6.28);ctx.stroke();
  ctx.fillStyle=danger?'#ff5050':'#e8e0ff';ctx.beginPath();ctx.ellipse(-4*s,-52*s,2.6*s,3.4*s,0,0,6.28);ctx.ellipse(4*s,-52*s,2.6*s,3.4*s,0,0,6.28);ctx.fill();
  ctx.restore();
}
/* 吐酸者：駝背長頸、下顎垂著綠色酸液 */
function drawSpitter(s,t,flash,danger){
  const Wc=flash?'#f4ffd0':'#d8e4c8',Sh=flash?'#d0e098':'#8a9a7a',A=danger?'#c8ff40':'#7ad030';
  limb(-4*s,-16*s,-7*s,0,3*s,Sh);limb(4*s,-16*s,7*s,0,3*s,Wc);
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(-2*s,-26*s,9*s,13*s,0.25,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(2*s,-25*s,5*s,11*s,0.25,0,6.28);ctx.fill();
  limb(1*s,-36*s,6*s,-46*s,4*s,Wc);
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(8*s,-51*s,7*s,6*s,0,0,6.28);ctx.fill();
  ctx.fillStyle='#31420a';ctx.fillRect(5*s,-49*s,9*s,3.5*s);
  ctx.fillStyle=A;ctx.fillRect(7*s,-46*s,2*s,(4+Math.sin(t*0.9)*2)*s);ctx.fillRect(11*s,-46*s,2*s,(6+Math.cos(t*0.7)*2)*s);
  ctx.fillStyle='#ffe23a';ctx.fillRect(5*s,-55*s,2.4*s,2.4*s);ctx.fillRect(10*s,-55*s,2.4*s,2.4*s);
  for(const d of[-1,1]){ctx.save();ctx.translate(d*6*s-2*s,-32*s);ctx.rotate(d*0.5+1.2+Math.sin(t)*0.1);limb(0,0,12*s,0,2.2*s,d<0?Sh:Wc);ctx.restore();}
}
/* 爬行者：貼地、寬扁、多足（判定框低矮：寬 46、高 26） */
function drawCrawler(s,t,flash,danger){
  const Wc=flash?'#fff7d0':'#d8d2c0',Sh=flash?'#e0cf98':'#8a8474',E=danger?'#ff3636':'#cf1a22';
  for(let k=0;k<4;k++){const lx=(-15+k*10)*s,sw=Math.sin(t+k*1.6)*3*s;limb(lx,-10*s,lx-4*s+sw,0,1.8*s,Sh);limb(lx,-10*s,lx+5*s-sw,0,1.8*s,Wc);}
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(-2*s,-12*s,19*s,8*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=Sh;ctx.beginPath();ctx.ellipse(-8*s,-11*s,11*s,6*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=Wc;ctx.beginPath();ctx.ellipse(15*s,-15*s,8*s,7*s,0,0,6.28);ctx.fill();
  ctx.fillStyle=E;ctx.fillRect(13*s,-19*s,2.6*s,2.6*s);ctx.fillRect(18*s,-19*s,2.6*s,2.6*s);
  ctx.fillStyle='#7a0a0a';ctx.fillRect(12*s,-14*s,10*s,(danger?5:3)*s);teeth(12*s,22*s,-14*s,2*s,s);
}
/* 破壞者：瘦長、背著工具包、手持黃色剪線鉗；不咬人，目標是電源 */
function drawSaboteur(s,t,flash,danger){
  drawFast(s,t,flash,false);
  ctx.fillStyle='#4a3a20';ctx.fillRect(-9*s,-42*s,7*s,14*s);ctx.fillStyle='#ffd24a';ctx.fillRect(-9*s,-36*s,7*s,2.5*s);
  ctx.strokeStyle='#ffd24a';ctx.lineWidth=1.8*s;ctx.beginPath();ctx.moveTo(12*s,-30*s);ctx.lineTo(19*s,-36*s);ctx.moveTo(12*s,-34*s);ctx.lineTo(19*s,-29*s);ctx.stroke();
  if(danger){ctx.fillStyle='#fff0a0';ctx.fillRect(19*s,-34*s,2.5*s,2.5*s);}
}
/* 擬態者：長出腳和牙的補給箱 */
function drawMimic(s,t,flash,danger){
  const C=flash?'#6a6a78':'#1a1a1f',L='#e8e8f0';
  for(const d of[-1,1])for(let k=0;k<2;k++)limb(d*(5+k*6)*s,-12*s,d*(9+k*8)*s+Math.sin(t+k+d)*2*s,0,1.8*s,'#3a3a44');
  ctx.fillStyle=C;ctx.fillRect(-13*s,-34*s,26*s,22*s);ctx.strokeStyle='#ffd24a';ctx.lineWidth=1.4*s;ctx.strokeRect(-13*s,-34*s,26*s,22*s);
  const open=(danger?9:5+Math.sin(t)*2)*s;ctx.fillStyle='#5a0606';ctx.fillRect(-13*s,-24*s,26*s,open);
  ctx.fillStyle=L;for(let k=0;k<7;k++){const tx=(-13+k*3.7)*s;ctx.beginPath();ctx.moveTo(tx,-24*s);ctx.lineTo(tx+1.8*s,-21*s);ctx.lineTo(tx+3.7*s,-24*s);ctx.fill();ctx.beginPath();ctx.moveTo(tx,-24*s+open);ctx.lineTo(tx+1.8*s,-27*s+open);ctx.lineTo(tx+3.7*s,-24*s+open);ctx.fill();}
  ctx.fillStyle='#ff3030';ctx.fillRect(-8*s,-32*s,3*s,3*s);ctx.fillRect(5*s,-32*s,3*s,3*s);
}
const DRAWERS={crawler:drawCrawler,saboteur:drawSaboteur,mimic:drawMimic,spitter:drawSpitter,normal:drawNormal,fast:drawFast,brute:drawBrute,screamer:drawScreamer,bloater:drawBloater,lurker:drawLurker};
const ANIM_SPEED={crawler:14,saboteur:12,mimic:10,spitter:7,fast:13,brute:6,bloater:5,screamer:8,lurker:11};
function drawMonster(t){
  const g=mGeom(t),M=MONSTERS[t.kind];
  let oy=0,rot=t.hitRot||0,al=1;
  if(t.st==='stagger'){oy=rand(-2,2);rot+=rand(-0.04,0.04);}            // 硬直抖動
  if(t.st==='dead'){const k=1-t.stT/0.45;oy=k*30*g.s;rot=k*0.5;al=1-k;} // 死亡倒下淡出
  if(t.elite==='cloaked'&&t.st!=='dead'&&!cloakSeen(t))al*=0.07;                 // 隱形：準心靠近或剛被打中才現形
  ctx.save();ctx.globalAlpha=al;ctx.translate(g.cx,g.by+oy);ctx.rotate(rot);
  if(t.elite==='armored'){ctx.strokeStyle='#9aa4b4';ctx.lineWidth=3;ctx.strokeRect(-9*g.s,-40*g.s,18*g.s,26*g.s);}
  let drew=false;
  if(USE_SPRITE){const act=spriteAction(t),once=act==='dead';drew=drawKindSprite(M.sprite||t.kind,act,once?(1-t.stT/0.45):(G.time+t.wob),once,g.s);}
  if(!drew){const danger=t.adv>0.62||t.st==='attack';const fl=t.hitFlash>0;const tt=(t.frozen?0:G.time*(ANIM_SPEED[t.kind]||9))+t.wob;
    (DRAWERS[M.draw]||drawNormal)(g.s,tt,fl,danger);}
  ctx.restore();
}
function cloakSeen(t){const c=mCenter(t);return t.hitFlash>0||Math.hypot(G.mouse.x+G.camX-c.x,G.mouse.y-c.y)<170;}
/* 遮罩之上的資訊：接近環、血條；暗房裡另外畫出眼睛紅光 */
function drawMonsterOver(t){
  if(t.st==='dead')return;const g=mGeom(t);
  if(t.elite==='cloaked'&&!cloakSeen(t))return;
  if(t.elite){const A=ROUTE.affixes[t.elite],b=mBox(t);ctx.fillStyle=A.color;ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.fillText('★'+A.name,b.x+b.w/2,b.y-16);ctx.textAlign='left';}
  if(!isLitRoom(t.room)){ctx.fillStyle=t.adv>0.62?'#ff3030':'#b01820';const ey=g.by-52*g.s,d=4*g.s,r=Math.max(2,1.6*g.s);ctx.fillRect(g.cx-d-r/2,ey,r,r);ctx.fillRect(g.cx+d-r/2,ey,r,r);}
  const ringC=t.frozen?'#ffe890':t.st==='stagger'?'#40d0ff':(t.adv>0.62?'#ff2020':'#ff8040');
  ctx.strokeStyle=ringC;ctx.lineWidth=3;ctx.beginPath();ctx.arc(g.cx,g.by-30*g.s,16,-1.57,-1.57+6.28*clamp(t.adv,0,1));ctx.stroke();
  if(t.maxHp>=3){const b=mBox(t);rect(b.x,b.y-10,b.w,4,'#400');rect(b.x,b.y-10,b.w*(t.hp/t.maxHp),4,'#e23');}
}
function drawBoss(b){
  const g=bGeom(b),danger=b.st==='windup'||(1-b.attackT/b.attackDur)>0.5||b.lunge>0.2;
  ctx.save();ctx.translate(g.cx+(b.st==='roar'?rand(-5,5):0),g.by);if(b.lunge>0.2)ctx.scale(1+b.lunge*0.1,1+b.lunge*0.1);
  if(b.st==='windup')ctx.rotate(-0.12);else if(b.st==='recover'&&b.lunge<=0.2){ctx.rotate(0.16);ctx.globalAlpha=0.85;}
  let drew=false;
  if(b.def.needLight&&!bossLit(b))ctx.globalAlpha=0.5;
  if(USE_SPRITE&&b.def.sprite){const act=b.lunge>0.2?'attack':(danger?'windup':'idle');drew=drawKindSprite(b.def.sprite,act,G.time+b.wob,false,g.s);}
  if(!drew)(DRAWERS[b.def.draw]||drawBrute)(g.s*(b.def.draw==='brute'?1:0.82),G.time*6+b.wob,b.hitFlash>0,danger);
  ctx.restore();
}
/* 遮罩之上：BOSS 的蓄力警示（可打斷進度）與破綻提示 */
function drawBossOver(b){
  const bb=bBox(b),cx=bb.x+bb.w/2,top=Math.max(112,bb.y-14);
  if(b.st==='windup'){const k=1-b.stT/BOSS.windup;ctx.strokeStyle='#ff2020';ctx.lineWidth=6;ctx.beginPath();ctx.arc(cx,bb.y+bb.h*0.3,lerp(190,70,k),0,6.28);ctx.stroke();
    ctx.fillStyle='#ff3030';ctx.font='bold 26px monospace';ctx.textAlign='center';ctx.fillText('！重擊打斷',cx,top);
    rect(cx-80,top+8,160,8,'#300');rect(cx-80,top+8,160*clamp(b.poise/BOSS.poise,0,1),8,'#ffd24a');ctx.textAlign='left';}
  else if(b.st==='recover'){ctx.fillStyle=Math.sin(G.time*14)>0?'#ffd24a':'#fff';ctx.font='bold 26px monospace';ctx.textAlign='center';ctx.fillText('破綻 ×'+BOSS.weakMul,cx,top);ctx.textAlign='left';}
}
