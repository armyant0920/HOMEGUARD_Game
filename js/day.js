"use strict";
/* 白天（經營階段）：用有限的行動點修補、升級、搜刮、休息、建設，然後入夜。
   規則函式在上半部，畫面與點擊在下半部（按鈕清單由 dayButtons() 產生，繪製與點擊共用）。 */
const DAY=BAL.day;
function startDay(){
  state='day';G.ap=DAY.ap;G.holdFire=false;G.holdBar=false;G.keys={};G.threats={};G.pickups=[];G.fx=[];G.parts=[];G.banner='';
  G.dayLog=['撐過第 '+G.night+' 夜。分配今天的行動，然後準備入夜。'];
}
function dayLog(s){G.dayLog.unshift(s);if(G.dayLog.length>3)G.dayLog.length=3;}
function needsRepair(){return PORTALS.some(p=>p.broken||p.hp<portalMax(p));}
function spend(ap,scrap){G.ap-=ap;G.scrap-=scrap||0;}
const DAYACT={
  repair(){spend(1);for(const p of PORTALS){p.hp=portalMax(p);p.broken=false;}sfx.barricade();dayLog('修好了所有門窗。');},
  rest(){spend(1);G.hearts=Math.min(G.maxHearts,G.hearts+DAY.restHearts);sfx.pickup();dayLog('好好睡了一覺，回復 '+DAY.restHearts+' 心。');},
  scavenge(){
    spend(1);const S=DAY.scavenge,got=[];
    const sc=Math.round(rand(S.scrap[0],S.scrap[1]));G.scrap+=sc;got.push('零件 +'+sc);
    const missing=WORDER.filter(k=>G.owned.indexOf(k)<0);
    if(missing.length&&(G.firstScavenge||Math.random()<S.weaponChance)){
      const k=missing[(Math.random()*missing.length)|0];G.owned.push(k);
      if(G.loadout.length<HG_DATA.maxLoadout)G.loadout.push(k);
      got.push('找到【'+WEAPONS[k].name+'】');
    }else if(Math.random()<S.modChance&&giveMod(got)){
    }else if(Math.random()<S.throwChance&&TORDER.some(k=>G.throw[k]<THROW[k].max)){
      const k=TORDER.filter(k=>G.throw[k]<THROW[k].max)[(Math.random()*TORDER.filter(k=>G.throw[k]<THROW[k].max).length)|0];
      G.throw[k]=Math.min(THROW[k].max,G.throw[k]+2);got.push(THROW[k].name+' +2');
    }else{const r=Math.random();
      if(r<0.45){for(const k of G.loadout){const w=WEAPONS[k],s=G.weapons[k];s.reserve=Math.min(w.maxReserve,s.reserve+w.pickupAmt);}got.push('彈藥（攜帶中的武器）');}
      else if(r<0.8){G.planks=Math.min(BAL.planks.max,G.planks+S.planks);got.push('木板 +'+S.planks);}
      else{G.power=Math.min(BAL.power.max,G.power+S.fuse);got.push('保險絲（電力 +'+S.fuse+'）');}}
    G.firstScavenge=false;
    let msg='搜刮：'+got.join('、')+'。';
    if(G.hearts>1&&Math.random()<S.hurtChance){G.hearts--;msg+=' 回程被咬了一口（-1 心）。';sfx.hurt();}else sfx.pickup();
    dayLog(msg);
  },
  generator(){spend(1,DAY.generatorCost);G.generator=true;sfx.build();dayLog('發電機完工：每晚電力回滿，耗電減少。');},
  turret(i){spend(1,DAY.turretCost);G.turrets[i]={cd:1};sfx.build();dayLog(ROOMS[i].name+'架好了自動砲塔。');},
  upgrade(p){spend(1,BAL.portal.upgradeCost[p.level]);p.level++;p.hp=portalMax(p);p.broken=false;sfx.build();dayLog('升級為'+portalName(p)+'（耐久 '+portalMax(p)+'）。');},
  trap(p,kind){spend(1,BAL.portal.traps[kind].cost);p.trap=kind;sfx.build();dayLog(kind==='bear'?'裝好捕獸夾：每晚夾住第一隻闖入的怪。':'擺好汽油桶：每晚第一隻怪闖入時爆炸，波及附近的怪。');},
  searchlight(i){spend(1,DAY.searchlightCost);G.lights[i]=true;sfx.build();dayLog(ROOMS[i].name+'裝好探照燈：整晚看得見，不耗電，畏光者進不來。');},
  toggleWeapon(k){const i=G.loadout.indexOf(k);
    if(i>=0){if(G.loadout.length>1)G.loadout.splice(i,1);}
    else if(G.loadout.length<HG_DATA.maxLoadout)G.loadout.push(k);
    else{dayLog('最多帶 '+HG_DATA.maxLoadout+' 把，先點掉一把。');return;}
    G.loadout.sort((a,b)=>WORDER.indexOf(a)-WORDER.indexOf(b));sfx.swap();},
  nextNight(){G.night++;sfx.wave();startNight();},
};

/* 搜刮到配件：隨機挑一把已持有且還裝得下的武器，裝上一個適用的配件 */
function giveMod(got){
  const opts=[];for(const k of G.owned){const have=G.mods[k]||[];if(have.length>=HG_DATA.maxMods)continue;
    for(const m in MODS)if(have.indexOf(m)<0&&MODS[m].ok(WEAPONS[k])&&!(m==='laser'&&have.indexOf('slug')>=0))opts.push([k,m]);}
  if(!opts.length)return false;
  const[k,m]=opts[(Math.random()*opts.length)|0];(G.mods[k]=G.mods[k]||[]).push(m);rebuildWeapons();
  got.push('配件【'+MODS[m].name+'】裝上'+WEAPONS[k].name);return true;
}
/* ---------------- 版面 ---------------- */
const DL={left:{x:30,y:92,w:270,h:42,step:50},house:{x:330,y:92,w:196,h:206,gap:8},detail:{x:330,y:306,w:604,h:104}};
function dayRoomRect(i){const h=DL.house;return{x:h.x+i*(h.w+h.gap),y:h.y,w:h.w,h:h.h};}
function dayPortalRect(p){const b=dayRoomRect(p.room),k=b.w/ROOM_W,door=p.type==='door';
  if(p.type==='vent')return{x:b.x+(p.x-ROOMS[p.room].ox)*k,y:b.y+(p.y>300?172:50),w:30,h:22};
  return{x:b.x+(p.x-ROOMS[p.room].ox)*k+2,y:b.y+(door?74:84),w:Math.max(34,p.w*k),h:door?118:74};}
function dayButtons(){
  const L=DL.left,bs=[],ap=G.ap>0;
  const add=(i,label,sub,on,act)=>bs.push({x:L.x,y:L.y+i*L.step,w:L.w,h:L.h,label,sub,on,act});
  add(0,'修補全部門窗','1 行動',ap&&needsRepair(),DAYACT.repair);
  add(1,'外出搜刮','1 行動 · 可能受傷',ap,DAYACT.scavenge);
  add(2,'休息','1 行動 · 回復 '+DAY.restHearts+' 心',ap&&G.hearts<G.maxHearts,DAYACT.rest);
  add(3,G.generator?'發電機（已建）':'建造發電機',G.generator?'每晚電力回滿':'1 行動 · '+DAY.generatorCost+' 零件',ap&&!G.generator&&G.scrap>=DAY.generatorCost,DAYACT.generator);
  // 選取中的門窗 / 房間
  const D=DL.detail,sel=G.daySel,by=D.y+56,bw=292,bh=40,tw=190,TR=BAL.portal.traps;
  if(sel.portal){const p=sel.portal,max=p.level>=BAL.portal.hp.length-1,c=BAL.portal.upgradeCost[p.level];
    bs.push({x:D.x+8,y:by,w:tw,h:bh,label:max?'已升到最高級':'升級門窗',sub:max?'':'1 行動 · '+c+' 零件',on:ap&&!max&&G.scrap>=c,act:()=>DAYACT.upgrade(p)});
    if(p.trap)bs.push({x:D.x+8+tw+8,y:by,w:tw*2+8,h:bh,label:TR[p.trap].name+'（已裝）',sub:'每晚觸發一次',on:false,act(){}});
    else['bear','barrel'].forEach((kd,j)=>bs.push({x:D.x+8+(tw+8)*(j+1),y:by,w:tw,h:bh,label:'裝'+TR[kd].name,sub:'1 行動 · '+TR[kd].cost+' 零件',on:ap&&G.scrap>=TR[kd].cost,act:()=>DAYACT.trap(p,kd)}));
  }else{const i=sel.room,has=!!G.turrets[i];
    bs.push({x:D.x+8,y:by,w:bw,h:bh,label:has?'自動砲塔（已架設）':'架設自動砲塔',sub:has?'':'1 行動 · '+DAY.turretCost+' 零件',on:ap&&!has&&G.scrap>=DAY.turretCost,act:()=>DAYACT.turret(i)});
    const hl=!!G.lights[i];bs.push({x:D.x+8+bw+8,y:by,w:bw-12,h:bh,label:hl?'探照燈（已裝）':'裝探照燈',sub:hl?'':'1 行動 · '+DAY.searchlightCost+' 零件',on:ap&&!hl&&G.scrap>=DAY.searchlightCost,act:()=>DAYACT.searchlight(i)});}
  // 攜帶武器
  G.owned.slice().sort((a,b)=>WORDER.indexOf(a)-WORDER.indexOf(b)).forEach((k,i)=>{
    bs.push({x:330+i*101,y:440,w:96,h:30,label:WEAPONS[k].name+((G.mods[k]||[]).length?' +'+G.mods[k].length:''),on:true,sel:G.loadout.indexOf(k)>=0,small:true,act:()=>DAYACT.toggleWeapon(k)});});
  bs.push({x:724,y:484,w:210,h:44,label:'入夜 ▶',sub:G.ap>0?'還有 '+G.ap+' 行動沒用':'',on:true,go:true,act:DAYACT.nextNight});
  return bs;
}
function dayClick(mx,my){
  for(const b of dayButtons())if(inBox(mx,my,b)){if(b.on){TL.ev('day',{a:b.label,ap:G.ap,scrap:G.scrap});b.act();}else sfx.empty();return;}
  for(const p of PORTALS)if(inBox(mx,my,dayPortalRect(p))){G.daySel={room:p.room,portal:p};sfx.toggle();return;}
  for(let i=0;i<ROOMS.length;i++)if(inBox(mx,my,dayRoomRect(i))){G.daySel={room:i,portal:null};sfx.toggle();return;}
}
function drawDay(){
  const N=NIGHTS[G.night];   // 今晚要面對的夜（G.night 是剛撐過的那一夜）
  rect(0,0,W,H,'#0b0e16');rect(0,0,W,74,'#141a28');
  ctx.textAlign='left';ctx.fillStyle='#ffd24a';ctx.font='bold 26px monospace';ctx.fillText('第 '+(G.night+1)+' 天 · 白天',30,36);
  // 行動點
  ctx.font='14px monospace';ctx.fillStyle='#9aa';ctx.fillText('行動',30,62);
  for(let k=0;k<DAY.ap;k++){ctx.fillStyle=k<G.ap?'#ffd24a':'#333a4a';ctx.fillRect(70+k*22,50,16,14);}
  // 資源
  ctx.fillStyle='#cde';ctx.font='15px monospace';
  ctx.fillText('零件 '+G.scrap+'　木板 '+G.planks+'/'+BAL.planks.max+'　電力 '+Math.round(G.power)+(G.generator?'（發電機）':''),330,34);
  for(let k=0;k<G.maxHearts;k++){ctx.fillStyle=k<G.hearts?'#ff2d3d':'#3a0d12';heart(340+k*24,50,7);}
  ctx.fillStyle='#889';ctx.font='13px monospace';ctx.textAlign='right';ctx.fillText('擊殺 '+G.score+' · ESC 選單',W-26,34);ctx.textAlign='left';
  // 房屋示意
  for(let i=0;i<ROOMS.length;i++){const b=dayRoomRect(i),r=ROOMS[i],[tr,tg,tb]=r.tint,cur=G.daySel.room===i&&!G.daySel.portal;
    rect(b.x,b.y,b.w,b.h,'rgb('+tr+','+tg+','+tb+')');ctx.strokeStyle=cur?'#ffd24a':'#3a4458';ctx.lineWidth=cur?3:2;ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.fillStyle='#dde';ctx.font='15px monospace';ctx.textAlign='center';ctx.fillText(r.name,b.x+b.w/2,b.y+22);
    const eq=(G.turrets[i]?'▼ 砲塔 ':'')+(G.lights[i]?'☀ 探照燈':'');if(eq){ctx.fillStyle='#7fe0c0';ctx.font='12px monospace';ctx.fillText(eq,b.x+b.w/2,b.y+42);}
    ctx.textAlign='left';
    for(const p of r.portals){const q=dayPortalRect(p),sel=G.daySel.portal===p,max=portalMax(p);
      rect(q.x,q.y,q.w,q.h,p.broken?'#3a1010':p.type==='door'?'#0c1320':p.type==='vent'?'#20242e':'#3a5f8a');
      ctx.strokeStyle=sel?'#ffd24a':p.broken?'#c03030':'#8090a8';ctx.lineWidth=sel?3:1.5;ctx.strokeRect(q.x,q.y,q.w,q.h);
      for(let k=0;k<boardsOf(p);k++)rect(q.x-3,q.y+(p.type==='vent'?2+k*7:10+k*14),q.w+6,p.type==='vent'?4:6,'#a8854c');
      rect(q.x,q.y-8,q.w,4,'#301010');rect(q.x,q.y-8,q.w*(p.hp/max),4,p.hp<max?'#e0a030':'#60c060');
      ctx.fillStyle='#fff';ctx.font='11px monospace';ctx.textAlign='center';ctx.fillText('Lv'+p.level,q.x+q.w/2,q.y+q.h-6);
      if(p.trap){ctx.fillStyle='#ffb030';ctx.fillText(p.trap==='bear'?'夾':'桶',q.x+q.w/2,q.y+q.h+13);}
      ctx.textAlign='left';}}
  // 選取說明
  const D=DL.detail;rect(D.x,D.y,D.w,D.h,'#101522');ctx.strokeStyle='#2a3348';ctx.lineWidth=1;ctx.strokeRect(D.x+0.5,D.y+0.5,D.w,D.h);
  ctx.font='14px monospace';ctx.fillStyle='#dde';
  const sel=G.daySel;
  if(sel.portal){const p=sel.portal;
    ctx.fillText(ROOMS[p.room].name+' · '+portalName(p)+'（Lv'+p.level+'）　耐久 '+Math.ceil(p.hp)+'/'+portalMax(p)+(p.broken?'　已被破壞':'')+'　木板 '+boardsOf(p),D.x+10,D.y+22);
    ctx.fillStyle='#889';ctx.font='12px monospace';
    const nx=p.level<BAL.portal.hp.length-1?'下一級：'+portalNames(p.type)[p.level+1]+'，耐久 '+Math.round(BAL.portal.hp[p.level+1]*portalMul(p.type)):'';
    ctx.fillText(nx,D.x+10,D.y+42);
  }else{ctx.fillText(ROOMS[sel.room].name+'　'+(G.turrets[sel.room]?'有自動砲塔':'沒有砲塔')+'　'+(G.lights[sel.room]?'有探照燈':'沒有探照燈'),D.x+10,D.y+22);
    ctx.fillStyle='#889';ctx.font='12px monospace';ctx.fillText('點門窗可升級或裝陷阱。砲塔自動射擊闖進這間房的怪；探照燈讓這間房整晚看得見。',D.x+10,D.y+42);}
  // 今晚預告
  rect(30,300,270,110,'#15101c');ctx.strokeStyle='#4a2a4a';ctx.strokeRect(30.5,300.5,270,110);
  ctx.fillStyle='#ff8090';ctx.font='bold 15px monospace';ctx.fillText('今晚：第 '+(G.night+1)+' 夜「'+N.name+'」',40,324);
  ctx.fillStyle='#cbb';ctx.font='12px monospace';wrapText(N.desc,40,346,250,17);
  const fresh=Object.keys(MONSTERS).filter(k=>MONSTERS[k].fromNight===G.night+1).map(k=>MONSTERS[k].name);
  if(fresh.length){ctx.fillStyle='#ffb030';ctx.fillText('新出現：'+fresh.join('、'),40,400);}
  // 攜帶武器
  ctx.fillStyle='#9aa';ctx.font='13px monospace';ctx.fillText('攜帶武器（最多 '+HG_DATA.maxLoadout+' 把，點選切換）　投擲物：'+TORDER.map(k=>THROW[k].name+' '+G.throw[k]).join('　'),330,432);
  const ml=G.owned.filter(k=>(G.mods[k]||[]).length).map(k=>WEAPONS[k].name+'〔'+G.mods[k].map(m=>MODS[m].name).join('、')+'〕');
  if(ml.length){ctx.fillStyle='#8fb';ctx.font='12px monospace';ctx.fillText('配件：'+ml.join('　'),30,476);}
  // 按鈕
  const m=G.mouse;
  for(const b of dayButtons()){const hov=inBox(m.x,m.y,b)&&b.on;
    ctx.fillStyle=b.go?(hov?'#7a2030':'#5a1826'):b.sel?'#2a3450':hov?'#222a3e':'#161a26';ctx.fillRect(b.x,b.y,b.w,b.h);
    ctx.strokeStyle=!b.on?'#333a4a':b.sel||b.go?'#ffd24a':'#667';ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.fillStyle=b.on?'#fff':'#566';ctx.textAlign='left';
    if(b.small){ctx.font='13px monospace';ctx.textAlign='center';ctx.fillText(b.label,b.x+b.w/2,b.y+20);}
    else{ctx.font='16px monospace';ctx.fillText(b.label,b.x+12,b.y+(b.sub?19:b.h/2+6));
      if(b.sub){ctx.font='11px monospace';ctx.fillStyle=b.on?'#9ab':'#455';ctx.fillText(b.sub,b.x+12,b.y+35);}}
    ctx.textAlign='left';}
  // 紀錄
  ctx.font='13px monospace';for(let i=0;i<G.dayLog.length;i++){ctx.fillStyle=i?'#667':'#cde';ctx.fillText(G.dayLog[i],30,494+i*18);}
}
function wrapText(s,x,y,maxW,lh){let line='';for(const ch of s){if(ctx.measureText(line+ch).width>maxW){ctx.fillText(line,x,y);y+=lh;line=ch;}else line+=ch;}if(line)ctx.fillText(line,x,y);}
