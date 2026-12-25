"use strict";
/* HUD、小地圖、提示、標題/結束/暫停選單（螢幕座標） */
const MAP={x:692,y:476,w:258,h:56,get cw(){return this.w/ROOMS.length;}};   // 小地圖：每間房一格，寬度依房間數平分

function hoverHint(mx,my){
  if(my>VIEW_H)return null;const wx=mx+G.camX;
  for(const r of ROOMS){
    for(const c of r.candles)if(inBox(wx,my,{x:c.x-12,y:c.y-22,w:30,h:66}))return{x:c.x,y:c.y-30,text:c.lit?'熄滅蠟燭':'點燃蠟燭'};
    if(r.sw&&inBox(wx,my,r.sw))return{x:r.sw.x+18,y:r.sw.y-12,text:r.lightOn?'關燈（省電）':(G.power>0?'開燈（耗電）':'沒電')};
  }
  for(const pk of G.pickups)if(Math.abs(wx-pk.x)<34&&Math.abs(my-pk.y)<26)return{x:pk.x,y:pk.y-30,text:pk.kind==='planks'?'撿取木板':pk.kind==='fuse'?'撿取保險絲':pk.kind==='throw'?'撿取'+THROW[pk.which].name:'撿取'+WEAPONS[pk.wep].name+'彈藥'};
  const ht=holdTargetAt({x:wx,y:my});if(ht)return{x:ht.x,y:ht.y-44,text:ht===G.obj?'按住右鍵修理'+ht.name:'按住右鍵搜索'};
  const p=portalAt(wx,my);
  if(p&&G.boss&&inBox(wx,my,bBox(G.boss)))return null;
  if(p){const t=G.threats[p.id];if(t&&t.st!=='breaking')return null;
    if(boardsOf(p)>=BAL.barricade.maxBoards)return{x:p.x+p.w/2,y:p.y-26,text:'木板已釘滿'};
    return{x:p.x+p.w/2,y:p.y-26,text:G.planks>0?(p.broken&&p.boardHp<=0?'破口！按住右鍵釘木板堵住':'按住右鍵釘木板'):'沒有木板'};}
  return null;
}
function drawHint(h){if(!h)return;const x=clamp(h.x-G.camX,70,W-70);ctx.font='14px monospace';const w=ctx.measureText(h.text).width+16;ctx.fillStyle='rgba(10,12,20,0.9)';ctx.fillRect(x-w/2,h.y-18,w,22);ctx.strokeStyle='#ffd24a';ctx.lineWidth=1.5;ctx.strokeRect(x-w/2,h.y-18,w,22);ctx.fillStyle='#ffd24a';ctx.textAlign='center';ctx.fillText(h.text,x,h.y-2);ctx.textAlign='left';}

function drawHUD(){
  ctx.fillStyle='#fff';ctx.font='20px monospace';ctx.textAlign='left';
  const N=NIGHT(),o=G.obj;
  ctx.fillText(G.mode==='route'?RT[N.node.type].name:'第 '+G.night+' 夜',20,34);
  let k=0,txt='';
  if(N.type==='defend'){const hrs=22+8*(1-G.nightT/N.duration),hh=Math.floor(hrs)%24,mm=Math.floor(hrs%1*6)*10;txt=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;k=1-G.nightT/N.duration;}   // 時鐘：22:00 → 06:00
  else if(N.type==='search'){txt='物資 '+o.found+'/'+o.need;k=o.found/o.need;}
  else if(N.type==='repair'){txt='修復 '+Math.floor(o.prog/o.need*100)+'%';k=o.prog/o.need;}
  else{txt=G.boss?'擊殺 BOSS':'……';k=G.boss?1-G.boss.hp/G.boss.maxHp:0;}
  if(G.dawn)k=1;
  ctx.fillStyle=G.dawn?'#ffd24a':'#9cc';ctx.fillText(txt,104,34);
  rect(226,22,120,8,'#1a1e2a');rect(226,22,120*k,8,G.dawn?'#ffd24a':'#5a7ab0');
  ctx.textAlign='center';ctx.fillStyle='#9fb';ctx.fillText('— '+(ROOMS.length>1||ROOMS[0].name!==LOC.name?LOC.name+' · ':'')+ROOMS[viewRoom()].name+' —',480,34);
  ctx.fillStyle='#667';ctx.font='13px monospace';ctx.fillText('ESC 選單',W-120,20);
  ctx.fillStyle='#889';ctx.font='20px monospace';ctx.fillText('擊殺 '+G.score,W-150,38);ctx.textAlign='left';
  if(G.boss){const b=G.boss;rect(280,60,400,18,'#200');rect(280,60,400*(b.hp/b.maxHp),18,'#cc1818');ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(280,60,400,18);ctx.fillStyle='#fff';ctx.font='14px monospace';ctx.textAlign='center';ctx.fillText(b.def.name+' · '+ROOMS[b.room].name+(b.def.needLight&&!bossLit(b)?'（黑暗中無敵）':''),480,74);ctx.textAlign='left';}
  rect(0,460,W,80,'#000');
  for(let i=0;i<G.loadout.length;i++)drawWeaponSlot(10+i*120,G.loadout[i],i);
  for(let k=0;k<G.maxHearts;k++){ctx.fillStyle=k<G.hearts?'#ff2d3d':'#3a0d12';heart(384+k*28,480,8);}
  drawResources();drawMinimap();
  // 投擲物（G 投擲 / Q 切換）
  const tk=G.throwSel,tn=G.throw[tk];ctx.font='13px monospace';ctx.textAlign='left';ctx.fillStyle=tn>0?(tk==='molotov'?'#ff9040':'#ff7070'):'#566';
  ctx.fillText('G '+THROW[tk].name+' ×'+tn,572,482);
}
function drawResources(){
  // 木板
  ctx.font='13px monospace';ctx.textAlign='left';
  rect(372,506,18,6,'#8a6a3a');rect(372,506,18,2,'#a8854c');
  ctx.fillStyle=G.planks>0?'#d8a850':'#733';ctx.fillText('木板 '+G.planks,396,514);
  ctx.fillStyle='#ffd24a';ctx.textAlign='right';ctx.fillText('零件 '+G.scrap,680,514);ctx.textAlign='left';
  // 推擊冷卻
  const mk=1-G.meleeCd/MELEE.cooldown;ctx.fillStyle=mk>=1?'#cfe':'#667';ctx.fillText('F 推擊',468,514);
  rect(520,507,40,6,'#1a1e2a');rect(520,507,40*mk,6,mk>=1?'#7fe0c0':'#4a6a80');
  // 電力
  const pk=G.power/BAL.power.max,low=pk<0.25;
  ctx.fillStyle=low?(Math.sin(G.time*10)>0?'#ff5040':'#933'):'#9cff7a';ctx.fillText('電力',372,532);
  rect(408,524,152,8,'#141a14');rect(408,524,152*pk,8,low?'#d04030':'#6fcf50');
  ctx.strokeStyle='#445';ctx.lineWidth=1;ctx.strokeRect(408.5,524.5,152,8);
}
function drawMinimap(){
  const M=MAP,n=ROOMS.length;
  for(let i=0;i<n;i++){const r=ROOMS[i],x=M.x+i*M.cw;
    ctx.fillStyle=r.lightOn?'#182238':'#07090e';ctx.fillRect(x,M.y,M.cw-2,M.h);
    ctx.fillStyle=r.lightOn?'#cde':'#667';ctx.font='12px monospace';ctx.textAlign='center';ctx.fillText(r.name+(r.lightOn?'':'·暗'),x+M.cw/2-1,M.y+14);
    for(const p of r.portals){const t=G.threats[p.id],px=x+(p.x+p.w/2-r.ox)/ROOM_W*(M.cw-2);
      let c='#3a4458';if(t){if(t.st==='perch')c=Math.sin(G.time*10)>0?'#9cff7a':'#3a6a20';else if(t.st==='breaking')c=Math.sin(G.time*10)>0?'#ff9030':'#7a4010';else if(t.st!=='dead')c=Math.sin(G.time*16)>0?'#ff2020':'#ffffff';}
      const vent=p.type==='vent',pw=vent?8:12,ph=p.type==='door'?20:vent?6:13,py=vent?(p.y>300?M.y+44:M.y+20):M.y+24;
      rect(px-pw/2,py,pw,ph,c);if(vent)continue;
      if(!t&&p.broken&&p.boardHp<=0)rect(px-6,M.y+24,12,p.type==='door'?20:13,'#601818');   // 破口
      for(let k=0;k<boardsOf(p);k++)rect(px-8,M.y+27+k*5,16,3,'#d8a850');}
    if(G.boss&&G.boss.room===i){ctx.fillStyle=Math.sin(G.time*12)>0?'#ff2020':'#800';ctx.font='bold 12px monospace';ctx.fillText('BOSS',x+M.cw/2-1,M.y+M.h-4);}
  }
  ctx.textAlign='left';
  ctx.strokeStyle='#ffd24a';ctx.lineWidth=2;ctx.strokeRect(M.x+G.camX/WORLD_W*M.w-1,M.y-1,M.cw,M.h+2);   // 鏡頭範圍
}
function drawWeaponSlot(x,wkey,idx){const cur=G.weapon===wkey,w=WEAPONS[wkey],s=G.weapons[wkey];
  ctx.fillStyle=cur?'#1c2030':'#0a0d14';ctx.fillRect(x,472,116,62);ctx.strokeStyle=cur?'#ffd24a':'#556';ctx.lineWidth=3;ctx.strokeRect(x,472,116,62);
  ctx.fillStyle='#fff';
  if(w.icon==='pistol'){rect(x+10,486,30,9,'#fff');rect(x+10,495,9,12,'#fff');rect(x+36,488,7,5,'#fff');}
  else if(w.icon==='shotgun'){rect(x+8,488,48,7,'#fff');rect(x+8,495,14,7,'#fff');}
  else if(w.icon==='revolver'){rect(x+10,486,36,7,'#fff');rect(x+14,484,12,12,'#fff');rect(x+10,495,9,12,'#fff');}
  else if(w.icon==='nailgun'){rect(x+8,484,30,14,'#fff');rect(x+38,489,10,4,'#fff');rect(x+12,498,9,10,'#fff');}
  else if(w.icon==='crossbow'){rect(x+8,492,44,4,'#fff');rect(x+40,482,4,24,'#fff');rect(x+8,496,10,8,'#fff');}
  else{rect(x+8,487,40,7,'#fff');rect(x+8,494,8,10,'#fff');rect(x+44,484,5,12,'#fff');}
  ctx.font='12px monospace';ctx.fillStyle=cur?'#ffd24a':'#99a';ctx.textAlign='right';
  ctx.fillText((cur&&G.reloading>0)?'裝填..':(s.mag+'/'+s.reserve),x+110,494);ctx.textAlign='left';
  ctx.fillStyle='#778';ctx.font='11px monospace';ctx.fillText((idx+1)+' '+w.name,x+8,528);
}
function heart(x,y,r){ctx.beginPath();ctx.moveTo(x,y+r*0.4);ctx.bezierCurveTo(x,y,x-r,y-r*0.3,x-r,y+r*0.1);ctx.bezierCurveTo(x-r,y+r*0.7,x,y+r,x,y+r*1.2);ctx.bezierCurveTo(x,y+r,x+r,y+r*0.7,x+r,y+r*0.1);ctx.bezierCurveTo(x+r,y-r*0.3,x,y,x,y+r*0.4);ctx.fill();}
function bottomClick(mx,my){
  if(my>=472&&my<=534){for(let i=0;i<G.loadout.length;i++){const x=10+i*120;if(mx>=x&&mx<=x+116){const w=G.loadout[i];if(G.weapon===w)doReload();else selectWeapon(w);return;}}}
  if(mx>=MAP.x&&mx<MAP.x+MAP.w&&my>=MAP.y){G.camTo=ROOMS[((mx-MAP.x)/MAP.cw)|0].ox;sfx.toggle();}
}
/* 主動裝填條：亮區內再按一次 R */
function drawReloadBar(x,y){
  if(G.reloading<=0)return;const k=1-G.reloading/G.reloadDur,w=70;
  rect(x-w/2,y+28,w,7,'#11141c');if(!G.reloadTried)rect(x-w/2+w*ARL.from,y+28,w*(ARL.to-ARL.from),7,'#7fe0c0');
  rect(x-w/2+w*k-1,y+25,3,13,G.reloadTried?'#888':'#fff');
}
function drawCross(){
  const playing=G&&state==='playing',x=G.mouse.x,y=G.mouse.y-(playing?G.recoil*9:0),sp=playing?wpDef().spread:0,k=playing?G.recoil*7:0;
  ctx.strokeStyle='#fff';ctx.lineWidth=2;
  if(sp>0){ctx.strokeStyle='rgba(255,255,255,0.35)';ctx.beginPath();ctx.arc(x,y,sp,0,6.28);ctx.stroke();ctx.strokeStyle='#fff';}
  if(playing&&G.barPortal){ctx.strokeStyle='#d8a850';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,20,-1.57,-1.57+6.28*G.barT/BAL.barricade.hold);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=2;}
  ctx.beginPath();ctx.arc(x,y,12+k,0,6.28);ctx.stroke();ctx.beginPath();ctx.moveTo(x-18-k,y);ctx.lineTo(x-6-k,y);ctx.moveTo(x+6+k,y);ctx.lineTo(x+18+k,y);ctx.moveTo(x,y-18-k);ctx.lineTo(x,y-6-k);ctx.moveTo(x,y+6+k);ctx.lineTo(x,y+18+k);ctx.stroke();ctx.fillStyle='#ff2020';ctx.fillRect(x-1,y-1,2,2);if(playing)drawReloadBar(x,y);}
/* 鏡頭外有怪已闖入：在畫面邊緣畫紅色箭頭 */
function drawEdgeAlerts(){
  let L=false,R=false;const chk=x=>{if(x<G.camX)L=true;else if(x>G.camX+W)R=true;};
  for(const id in G.threats){const t=G.threats[id];if(SHOOTABLE(t))chk(mGeom(t).cx);}
  if(G.boss)chk(roomCx(G.boss.room));
  if(Math.sin(G.time*14)<0)return;ctx.fillStyle='#ff2020';
  if(L){ctx.beginPath();ctx.moveTo(8,220);ctx.lineTo(34,196);ctx.lineTo(34,244);ctx.fill();}
  if(R){ctx.beginPath();ctx.moveTo(W-8,220);ctx.lineTo(W-34,196);ctx.lineTo(W-34,244);ctx.fill();}
}

/* ---------------- 標題 / 結束 / 暫停選單 ---------------- */
/* 標題畫面的選項：起始裝備（跨局解鎖）與夢魘難度 */
function titleChips(){
  const out=[],w=212,x0=(W-(KITS.length*w+(KITS.length-1)*8))/2;
  [['house','守家 · 七夜'],['route','撤離路線 · 節點地圖'],['arena','群戰 · 新戰鬥原型']].forEach((m,i)=>out.push({x:W/2-326+i*220,y:290,w:212,h:30,mode:m[0],label:m[1],open:true}));
  KITS.forEach((k,i)=>out.push({x:x0+i*(w+8),y:328,w,h:50,kit:k,open:isUnlocked(k.unlock)}));
  out.push({x:W/2-150,y:388,w:300,h:30,hard:true,open:isUnlocked(HG_DATA.hard.unlock)});
  return out;
}
function titleClick(mx,my){
  for(const c of titleChips())if(inBox(mx,my,c)){
    if(!c.open){sfx.empty();return true;}
    if(c.mode)META.mode=c.mode;else if(c.hard)META.hard=!META.hard;else META.kit=c.kit.id;
    saveMeta();sfx.toggle();return true;}
  return my>=284&&my<=430;   // 選項區的空隙不算「開始」，避免誤觸
}
function drawTitle(){rect(0,0,W,H,'#05060a');for(let k=0;k<60;k++){const sx=(k*137)%W,sy=(k*89)%240;rect(sx,sy,2,2,'#234');}rect(0,300,W,240,'#1a1450');rect(0,440,W,100,'#000');
  ctx.fillStyle='#cc1818';ctx.font='bold 86px monospace';ctx.textAlign='center';ctx.fillText('HOMEGUARD',480,128);
  ctx.fillStyle='#8aa';ctx.font='17px monospace';ctx.fillText('TRIGGORE 風格防守射擊 · 原型 v14',480,164);
  ctx.fillStyle='#fff';ctx.font='15px monospace';
  const md=META.mode||'house';
  if(md==='arena'){ctx.fillText('單一房間的街機式群戰：6 波加 BOSS。怪物成群湧入，會被擊退、撞成一團、轟碎。',480,202);
    ctx.fillText('左鍵射擊 · 瞄頭爆頭 · 右鍵或 F 推擊 · 1–4 或 Q 換槍 · R 裝填 · G 汽油彈',480,226);
    ctx.fillText('每清完一波三選一。射烏鴉、打破畫框掛鐘會掉補給。B 標記 · ESC 選單',480,250);}
  else if(md==='route'){ctx.fillText('沿著地圖一路撤離：每個節點是不同地點的一場群戰，終點是 BOSS。',480,202);
    ctx.fillText('左鍵射擊 · 瞄頭爆頭 · 右鍵或 F 推擊 · 1–4 或 Q 換槍 · R 裝填 · G 汽油彈',480,226);
    ctx.fillText('射飛過的烏鴉、打破畫框和掛鐘會掉補給。有些節點不用殺光怪。B 標記 · ESC 選單',480,250);}
  else{ctx.fillText('守住這棟房子 '+NIGHTS.length+' 個夜晚。夜裡防守，白天修補、升級、搜刮。',480,202);
  ctx.fillText('左鍵射擊 · 瞄頭爆頭 · 1/2/3 切武器 · R 裝填（亮區再按一次＝完美裝填）· F 推擊',480,226);
  ctx.fillText('A/D 平移（←→ 跳一間）· 按住右鍵釘木板 · G 投擲 / Q 切換投擲物 · B 標記 · ESC 選單',480,250);}
  ctx.fillStyle='#ffd24a';ctx.fillText(META.bestNight>0||META.bestRoute>0||META.bestArena>0?'最佳：守家撐過 '+META.bestNight+' 夜 · 路線完成 '+(META.bestRoute||0)+' 個節點 · 群戰 '+(META.bestArena||0)+' 分':'開燈拖慢破門但耗電 · 槍聲會刺激門外的怪',480,276);
  const cur=(KITS.find(k=>k.id===META.kit&&isUnlocked(k.unlock))||KITS[0]).id;
  for(const c of titleChips()){const on=c.mode?(META.mode||'house')===c.mode:c.hard?(META.hard&&c.open):c.kit.id===cur;
    ctx.fillStyle=on?'#2a3450':'#11141e';ctx.fillRect(c.x,c.y,c.w,c.h);ctx.strokeStyle=on?'#ffd24a':c.open?'#667':'#2a2e3a';ctx.lineWidth=2;ctx.strokeRect(c.x,c.y,c.w,c.h);
    ctx.fillStyle=c.open?'#fff':'#556';
    if(c.mode){ctx.font='14px monospace';ctx.fillText(c.label,c.x+c.w/2,c.y+20);}
    else if(c.hard){ctx.font='14px monospace';ctx.fillText('夢魘難度：'+(c.open?(META.hard?'開':'關'):HG_DATA.hard.lockText),c.x+c.w/2,c.y+20);}
    else{ctx.font='bold 15px monospace';ctx.fillText(c.kit.name,c.x+c.w/2,c.y+20);ctx.font='11px monospace';ctx.fillStyle=c.open?'#9ab':'#556';ctx.fillText(c.open?c.kit.desc:c.kit.lockText,c.x+c.w/2,c.y+39);}}
  ctx.fillStyle=Math.sin(Date.now()/300)>0?'#ffd24a':'#996';ctx.font='bold 26px monospace';ctx.fillText('▶ 點其他地方開始',480,490);ctx.textAlign='left';}
function drawOver(){ctx.fillStyle='rgba(40,0,0,0.85)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='bold 58px monospace';ctx.textAlign='center';ctx.fillText('YOU DIED',480,210);ctx.font='22px monospace';ctx.fillText(G.mode==='route'?'倒在第 '+(G.cleared+1)+' 個節點 · 擊殺 '+G.score:'倒在第 '+G.night+' 夜 · 擊殺 '+G.score,480,262);ctx.fillStyle='#ffd24a';ctx.fillText(G.mode==='route'?'最佳：完成 '+(META.bestRoute||0)+' 個節點':'最佳：撐過 '+(BEST.night||0)+' 夜 · 擊殺 '+BEST.score,480,296);ctx.fillStyle='#9ab';ctx.font='16px monospace';ctx.fillText('按 L 下載這一局的遊玩紀錄',480,330);ctx.font='22px monospace';ctx.fillStyle=Math.sin(Date.now()/300)>0?'#ffd24a':'#996';ctx.fillText('點擊重新開始',480,372);ctx.textAlign='left';}

function drawVictory(){rect(0,0,W,H,'#1a1420');rect(0,300,W,240,'#3a2a20');rect(0,292,W,10,'#ffb060');
  ctx.fillStyle='#ffd9a0';ctx.beginPath();ctx.arc(480,300,70,3.14,6.28);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='bold 54px monospace';ctx.textAlign='center';ctx.fillText(G.mode==='route'?'抵達撤離點':'天亮了，救援抵達',480,150);
  ctx.font='20px monospace';ctx.fillStyle='#ffe8c0';ctx.fillText((G.mode==='route'?'你走完了整條路線、擊敗「'+BOSSES[G.map.bossKind].name+'」':'你守住了這棟房子 '+NIGHTS.length+' 個夜晚')+' · 擊殺 '+G.score+' · 剩餘 '+G.hearts+' 心',480,200);
  ctx.fillStyle='#ffe8c0';ctx.font='16px monospace';ctx.fillText('按 L 下載這一局的遊玩紀錄',480,236);ctx.font='20px monospace';ctx.fillStyle=Math.sin(Date.now()/300)>0?'#ffd24a':'#996';ctx.fillText('點擊再來一次',480,400);ctx.textAlign='left';}

const BTN={resume:[340,184,280,40],help:[340,230,280,40],restart:[340,276,280,40],log:[340,322,280,40],sprite:[340,368,280,38],importSp:[340,412,280,38],clearLS:[340,456,280,38]};
const BACKBTN=[340,484,280,40];
function btn(b,label,on){ctx.fillStyle=on?'#2a3450':'#161a26';ctx.fillRect(b[0],b[1],b[2],b[3]);ctx.strokeStyle=on?'#ffd24a':'#667';ctx.lineWidth=2;ctx.strokeRect(b[0],b[1],b[2],b[3]);ctx.fillStyle='#fff';ctx.font='18px monospace';ctx.textAlign='center';ctx.fillText(label,b[0]+b[2]/2,b[1]+b[3]/2+6);ctx.textAlign='left';}
function drawPause(){
  ctx.fillStyle='rgba(0,0,8,0.86)';ctx.fillRect(0,0,W,H);
  if(menuView==='help'){
    ctx.fillStyle='#ffd24a';ctx.font='bold 32px monospace';ctx.textAlign='center';ctx.fillText('玩法說明',480,70);
    ctx.fillStyle='#dde';ctx.font='15px monospace';ctx.textAlign='left';
    const lines=['• 目標：撐過 '+NIGHTS.length+' 夜。時鐘走到 06:00 天亮，門外的怪退去，屋裡的要清掉',
      '• 白天 4 個行動：修補／搜刮（零件、彈藥、武器、配件、投擲物）／休息／升級與建設',
      '• 門窗有耐久，被打穿就整夜敞開；按住右鍵釘木板（耗 1 片）可暫時堵住破口',
      '• 聽聲辨位｜瞄頭兩倍傷害｜F 推擊無聲免彈藥｜裝填時在亮區再按 R＝完美裝填',
      '• G 投擲、Q 切換：汽油彈在落點燒 6 秒（門外的怪也會燒到）；信號彈照亮整間 10 秒',
      '• 噪音讓門外的怪加速破門：散彈、左輪最吵；十字弓、推擊無聲',
      '• 開燈破門慢 25% 但耗電；暗房只看得到蠟燭、準心周圍與紅眼',
      '• 膨脹者死掉會爆炸｜尖叫者尖叫時所有門窗受損｜畏光者被光照到就不動',
      '• 吐酸者停在窗外，會打滅燈和蠟燭、也會傷人，要主動往窗外射',
      '• BOSS：蓄力紅圈時用散彈、左輪或爆頭打斷；「破綻」時傷害 ×1.5；之後牠會換房間',
      '• 爬行者走通風口、很矮｜破壞者不咬人但會斷電偷木板｜擬態者假扮補給箱（亮處看得到牙）',
      '• 撤離路線：在地圖上選路；搜索／修復要對目標按住右鍵；菁英怪★裝甲只吃爆頭'];
    let y=104;for(const l of lines){ctx.fillText(l,90,y);y+=28;}
    btn(BACKBTN,'返回',false);
  }else{
    ctx.fillStyle='#fff';ctx.font='bold 38px monospace';ctx.textAlign='center';ctx.fillText('暫停',480,150);
    ctx.fillStyle='#9aa';ctx.font='15px monospace';ctx.fillText(G.mode==='house'?'第 '+G.night+' 夜 · 擊殺 '+G.score:(G.mode==='route'?'撤離路線 · 已完成 '+A.cleared+' 個節點':'群戰')+' · 分數 '+A.score,480,172);ctx.textAlign='left';
    btn(BTN.resume,'繼續遊戲',false);btn(BTN.help,'玩法說明',false);btn(BTN.restart,'重新開始',false);
    btn(BTN.log,'下載遊玩紀錄 (L)',false);
    btn(BTN.sprite,'像素貼圖：'+(USE_SPRITE?'開':'關（舊版手繪）'),USE_SPRITE);
    btn(BTN.importSp,'匯入貼圖檔(JSON)',false);
    btn(BTN.clearLS,'清除貼圖/關卡暫存並重載',false);
  }
}
function hitBtn(mx,my,b){return inBox(mx,my,{x:b[0],y:b[1],w:b[2],h:b[3]});}
function pauseClick(mx,my){
  if(menuView==='help'){if(hitBtn(mx,my,BACKBTN))menuView='main';return;}
  if(hitBtn(mx,my,BTN.resume)){state=pausedFrom;return;}
  if(hitBtn(mx,my,BTN.help)){menuView='help';return;}
  if(hitBtn(mx,my,BTN.restart)){newGame(G.mode);return;}
  if(hitBtn(mx,my,BTN.log)){TL.download();sfx.toggle();return;}
  if(hitBtn(mx,my,BTN.sprite)){
    USE_SPRITE=!USE_SPRITE; sfx.toggle();return;}
  if(hitBtn(mx,my,BTN.importSp)){document.getElementById('spriteFile').click();sfx.toggle();return;}
  if(hitBtn(mx,my,BTN.clearLS)){try{localStorage.removeItem('homeguard_sprites');localStorage.removeItem('homeguard_locations');}catch(e){}sfx.toggle();location.reload();return;}  // 清掉 localStorage 讓 monsters.json 重新生效
}
function drawBanner(){if(!G.banner)return;ctx.fillStyle='rgba(0,0,0,0.55)';ctx.fillRect(0,180,W,90);ctx.fillStyle=G.boss?'#ff3030':'#ffd24a';ctx.font='bold 40px monospace';ctx.textAlign='center';ctx.fillText(G.banner,480,240);ctx.textAlign='left';}
