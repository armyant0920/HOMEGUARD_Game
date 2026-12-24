"use strict";
/* 撤離路線模式：節點地圖 → 每個節點是一場遭遇（守夜/搜索/修復/菁英/BOSS）或非戰鬥節點（營地/商人）。
   地圖資料 G.map={rows:[[node…]…], at:{row,col}|null, bossKind}；node={row,col,type,loc,next:[col…],done}。 */
const RT=ROUTE.types;
function pickWeighted(list,wOf){let tot=0;for(const e of list)tot+=wOf(e);let r=Math.random()*tot;for(const e of list){r-=wOf(e);if(r<=0)return e;}return list[0];}
function genMap(){
  const R=ROUTE.rows,rows=[],locIds=Object.keys(LOCS);
  for(let r=0;r<R;r++){
    const n=r===0||r===R-1?1:(Math.random()<0.5?2:3),row=[];
    for(let c=0;c<n;c++){
      let type;
      if(r===0)type='defend';else if(r===R-1)type='boss';
      else if(r===R-2)type=c===0?'camp':(Math.random()<0.5?'shop':'camp');           // BOSS 前一排一定有補給
      else{const ok=Object.keys(RT).filter(k=>RT[k].w>0&&r+1>=RT[k].fromRow&&!row.some(q=>q.type===k&&(k==='camp'||k==='shop')));type=pickWeighted(ok,k=>RT[k].w);}
      const combat=type!=='camp'&&type!=='shop';
      row.push({row:r,col:c,type,loc:combat?(r===0?'house':locIds[(Math.random()*locIds.length)|0]):null,next:[],done:false,
        storm:combat&&type!=='boss'&&Math.random()<ROUTE.stormChance});}
    rows.push(row);}
  // 連線：每個節點連到下一排位置相近的 1–2 個，並保證下一排每個節點都有人連
  for(let r=0;r<R-1;r++){const a=rows[r],b=rows[r+1];
    for(const nd of a){const t=a.length===1?0.5:nd.col/(a.length-1),j=Math.round(t*(b.length-1));nd.next.push(j);
      if(b.length>1&&Math.random()<0.5){const k=clamp(j+(Math.random()<0.5?-1:1),0,b.length-1);if(nd.next.indexOf(k)<0)nd.next.push(k);}}
    for(let j=0;j<b.length;j++)if(!a.some(nd=>nd.next.indexOf(j)>=0)){const t=b.length===1?0.5:j/(b.length-1);a[Math.round(t*(a.length-1))].next.push(j);}}
  const bk=Object.keys(BOSSES);
  return{rows,at:null,bossKind:bk[(Math.random()*bk.length)|0]};
}
function startRoute(){G.map=genMap();G.mapLog='選一個節點出發。路線終點是「'+BOSSES[G.map.bossKind].name+'」。';state='map';}
function mapChoices(){const M=G.map;if(!M.at)return M.rows[0];const cur=M.rows[M.at.row][M.at.col];return M.at.row+1<M.rows.length?cur.next.map(j=>M.rows[M.at.row+1][j]):[];}
function enterNode(nd){
  const M=G.map;M.at={row:nd.row,col:nd.col};TL.ev('node',{type:nd.type,loc:nd.loc,row:nd.row});G.night=nd.row+1;   // G.night＝深度，決定怪物種類與強度
  if(nd.type==='camp'){openCamp(nd);return;}
  if(nd.type==='shop'){openShop(nd);return;}
  const d=nd.row+1;setLocation(nd.loc);G.turrets={};G.lights={};
  if(!LOC.noPower)G.power=Math.min(BAL.power.max,G.power+50);
  const sp=ROUTE.spawn,enc={type:nd.type==='elite'?'defend':nd.type,node:nd,elite:nd.type==='elite',
    title:RT[nd.type].name+' — '+LOC.name,
    duration:ROUTE.defendDuration[0]+ROUTE.defendDuration[1]*d-(nd.type==='elite'?10:0),
    spawn:[Math.max(1.8,sp[0][0]-sp[1]*(d-1)),Math.max(2.6,sp[0][1]-sp[1]*(d-1))],
    dmgMul:ROUTE.dmgMul[0]+ROUTE.dmgMul[1]*(d-1),theme:nd.storm?'storm':null};
  if(nd.type==='boss'){enc.boss={hp:ROUTE.bossHp,attackDur:ROUTE.bossAttackDur};enc.bossKind=M.bossKind;enc.title='BOSS「'+BOSSES[M.bossKind].name+'」— '+LOC.name;}
  startEncounter(enc);
}
/* 遭遇結束：發獎勵、回地圖（或通關） */
function finishNode(){
  const nd=G.enc.node,got=[];nd.done=true;G.cleared++;
  const sc=ROUTE.rewards[nd.type]||0;if(sc){G.scrap+=sc;got.push('零件 +'+sc);}
  if(nd.type==='search'){for(let i=0;i<G.obj.found;i++){const r=Math.random();
      if(r<0.4){for(const k of G.loadout){const w=WEAPONS[k],s=G.weapons[k];s.reserve=Math.min(w.maxReserve,s.reserve+w.pickupAmt);}got.push('彈藥');}
      else if(r<0.7){G.planks=Math.min(BAL.planks.max,G.planks+3);got.push('木板 +3');}
      else{const k=TORDER[(Math.random()*TORDER.length)|0];G.throw[k]=Math.min(THROW[k].max,G.throw[k]+1);got.push(THROW[k].name+' +1');}}}
  if(nd.type==='repair'){G.power=BAL.power.max;got.push('電力回滿');}
  if(nd.type==='elite')giveMod(got);
  if((META.bestRoute||0)<G.cleared){META.bestRoute=G.cleared;saveMeta();}
  if(nd.type==='boss'){state='victory';META.routeWins=(META.routeWins||0)+1;META.wins++;saveMeta();return;}
  G.mapLog='「'+RT[nd.type].name+'」完成。'+(got.length?'獲得：'+got.join('、')+'。':'');state='map';
}
/* ---------------- 營地 / 商人（共用簡單選單 G.menu） ---------------- */
function openMenu(title,desc,items){G.menu={title,desc,items,note:''};state='menu';}
function closeMenu(){G.menu=null;state='map';}
function openCamp(nd){
  const C=ROUTE.camp;
  openMenu('營地','火堆旁暫時安全。只能選一樣。',[
    {label:'休息',sub:'回復 '+C.restHearts+' 心',on:()=>G.hearts<G.maxHearts,act(){G.hearts=Math.min(G.maxHearts,G.hearts+C.restHearts);done('好好睡了一覺。');}},
    {label:'整備武器',sub:'隨機裝上一個武器配件',on:()=>true,act(){const got=[];if(!giveMod(got)){G.planks=Math.min(BAL.planks.max,G.planks+4);got.push('沒有可裝的配件，改撿了木板 +4');}done('整備：'+got.join('、')+'。');}},
    {label:'做陷阱彈藥',sub:'汽油彈 +2、信號彈 +1',on:()=>true,act(){G.throw.molotov=Math.min(THROW.molotov.max,G.throw.molotov+2);G.throw.flare=Math.min(THROW.flare.max,G.throw.flare+1);done('做了幾個投擲物。');}},
  ]);
  function done(msg){nd.done=true;G.cleared++;G.mapLog='營地：'+msg;sfx.pickup();closeMenu();}
}
function openShop(nd){
  const S=ROUTE.shop,items=[];
  const missing=WORDER.filter(k=>G.owned.indexOf(k)<0);
  for(let i=0;i<2&&missing.length;i++){const k=missing.splice((Math.random()*missing.length)|0,1)[0];
    items.push({label:'武器：'+WEAPONS[k].name,cost:S.weapon,once:true,act(){G.owned.push(k);if(G.loadout.length<HG_DATA.maxLoadout)G.loadout.push(k);return'買下'+WEAPONS[k].name+'。';}});}
  items.push({label:'武器配件（隨機）',cost:S.mod,act(){const got=[];return giveMod(got)?got.join(''):null;}});
  items.push({label:'治療 +2 心',cost:S.heal,on:()=>G.hearts<G.maxHearts,act(){G.hearts=Math.min(G.maxHearts,G.hearts+2);return'包紮好了。';}});
  items.push({label:'彈藥（攜帶中的武器）',cost:S.ammo,act(){for(const k of G.loadout){const w=WEAPONS[k],s=G.weapons[k];s.reserve=Math.min(w.maxReserve,s.reserve+w.pickupAmt);}return'補了彈藥。';}});
  items.push({label:'投擲物：汽油彈 +1、信號彈 +1',cost:S.throw,act(){for(const k of TORDER)G.throw[k]=Math.min(THROW[k].max,G.throw[k]+1);return'買了投擲物。';}});
  items.push({label:'木板 +4',cost:S.planks,on:()=>G.planks<BAL.planks.max,act(){G.planks=Math.min(BAL.planks.max,G.planks+4);return'買了木板。';}});
  for(const it of items){const act=it.act,avail=it.on||(()=>true);it.sub=it.cost+' 零件';it.on=()=>!it.sold&&G.scrap>=it.cost&&avail();
    it.act=()=>{const msg=act();if(msg===null){G.menu.note='沒有可裝的配件。';sfx.empty();return;}G.scrap-=it.cost;if(it.once)it.sold=true;G.menu.note=msg;sfx.pickup();};}
  items.push({label:'離開',sub:'',leave:true,on:()=>true,act(){nd.done=true;G.cleared++;G.mapLog='離開了商人。';closeMenu();}});
  openMenu('商人','「零件換東西，不講價。」',items);
}
function menuRects(){const n=G.menu.items.length,h=n>6?38:46,gap=n>6?6:8,y0=150;return G.menu.items.map((it,i)=>({x:250,y:y0+i*(h+gap),w:460,h,it}));}
function menuClick(mx,my){for(const b of menuRects())if(inBox(mx,my,b)){if(b.it.on())b.it.act();else sfx.empty();return;}}
function drawStatusBar(){
  rect(0,0,W,74,'#141a28');ctx.textAlign='left';
  for(let k=0;k<G.maxHearts;k++){ctx.fillStyle=k<G.hearts?'#ff2d3d':'#3a0d12';heart(40+k*24,22,7);}
  ctx.fillStyle='#cde';ctx.font='15px monospace';
  ctx.fillText('零件 '+G.scrap+'　木板 '+G.planks+'/'+BAL.planks.max+'　電力 '+Math.round(G.power)+'　'+TORDER.map(k=>THROW[k].name+' '+G.throw[k]).join('　'),230,34);
  const ml=G.owned.filter(k=>(G.mods[k]||[]).length).map(k=>WEAPONS[k].name+'〔'+G.mods[k].map(m=>MODS[m].name).join('、')+'〕');
  ctx.fillStyle='#8fb';ctx.font='12px monospace';ctx.fillText(ml.length?'配件：'+ml.join('　'):'',230,58);
  ctx.fillStyle='#889';ctx.textAlign='right';ctx.fillText('擊殺 '+G.score+' · ESC 選單',W-26,58);ctx.textAlign='left';
}
function drawMenu(){
  rect(0,0,W,H,'#0b0e16');drawStatusBar();const M=G.menu,m=G.mouse;
  ctx.textAlign='center';ctx.fillStyle='#ffd24a';ctx.font='bold 28px monospace';ctx.fillText(M.title,480,110);
  ctx.fillStyle='#9aa';ctx.font='14px monospace';ctx.fillText(M.desc,480,134);
  for(const b of menuRects()){const on=b.it.on(),hov=on&&inBox(m.x,m.y,b);
    ctx.fillStyle=b.it.leave?(hov?'#7a2030':'#5a1826'):hov?'#222a3e':'#161a26';ctx.fillRect(b.x,b.y,b.w,b.h);
    ctx.strokeStyle=on?(b.it.leave?'#ffd24a':'#667'):'#333a4a';ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.textAlign='left';ctx.fillStyle=on?'#fff':'#566';ctx.font='16px monospace';ctx.fillText(b.it.label+(b.it.sold?'（已售）':''),b.x+14,b.y+b.h/2+6);
    ctx.textAlign='right';ctx.fillStyle=on?'#ffd24a':'#554';ctx.font='14px monospace';ctx.fillText(b.it.sub||'',b.x+b.w-14,b.y+b.h/2+5);}
  ctx.textAlign='center';ctx.fillStyle='#cde';ctx.font='14px monospace';ctx.fillText(M.note||'',480,H-18);ctx.textAlign='left';
}
/* ---------------- 地圖畫面 ---------------- */
function nodePos(nd){const R=G.map.rows.length,n=G.map.rows[nd.row].length;return{x:90+nd.row*(780/(R-1)),y:n===1?232:136+nd.col*(192/(n-1))};}
function mapWeaponRects(){return G.owned.slice().sort((a,b)=>WORDER.indexOf(a)-WORDER.indexOf(b)).map((k,i)=>({x:30+i*101,y:468,w:96,h:30,k}));}
function mapClick(mx,my){
  for(const b of mapWeaponRects())if(inBox(mx,my,b)){DAYACT.toggleWeapon(b.k);return;}
  for(const nd of mapChoices()){const p=nodePos(nd);if(Math.hypot(mx-p.x,my-p.y)<28){sfx.wave();enterNode(nd);return;}}
}
function drawMap(){
  rect(0,0,W,H,'#0b0e16');drawStatusBar();const M=G.map,m=G.mouse,ch=mapChoices();let hover=null;
  ctx.textAlign='left';ctx.fillStyle='#ffd24a';ctx.font='bold 20px monospace';ctx.fillText('撤離路線',30,104);
  ctx.fillStyle='#ff8090';ctx.font='14px monospace';ctx.textAlign='right';ctx.fillText('終點：'+BOSSES[M.bossKind].name+' — '+BOSSES[M.bossKind].desc,W-30,104);ctx.textAlign='left';
  for(const row of M.rows)for(const nd of row){const a=nodePos(nd);
    for(const j of nd.next){const b=nodePos(M.rows[nd.row+1][j]),live=M.at?(M.at.row===nd.row&&M.at.col===nd.col):false;
      ctx.strokeStyle=live?'#ffd24a':'#2a3348';ctx.lineWidth=live?3:2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}
  for(const row of M.rows)for(const nd of row){const p=nodePos(nd),T=RT[nd.type],can=ch.indexOf(nd)>=0,cur=M.at&&M.at.row===nd.row&&M.at.col===nd.col;
    const hov=Math.hypot(m.x-p.x,m.y-p.y)<28;if(hov)hover=nd;
    const r=nd.type==='boss'?30:22;
    ctx.fillStyle=nd.done?'#1a2030':can?'#1c2840':'#10141e';ctx.beginPath();ctx.arc(p.x,p.y,r,0,6.28);ctx.fill();
    ctx.strokeStyle=cur?'#fff':can?(Math.sin(G.time*0+Date.now()/200)>0||hov?T.color:'#667'):nd.done?'#3a4458':T.color;ctx.globalAlpha=can||cur||nd.done?1:0.45;ctx.lineWidth=can&&hov?5:3;ctx.stroke();
    ctx.fillStyle=nd.done?'#566':T.color;ctx.font='bold '+(nd.type==='boss'?22:17)+'px monospace';ctx.textAlign='center';ctx.fillText(T.icon,p.x,p.y+6);
    if(nd.loc){ctx.fillStyle='#889';ctx.font='11px monospace';ctx.fillText(LOCS[nd.loc].name+(nd.storm?'·雨':''),p.x,p.y+r+14);}
    ctx.globalAlpha=1;ctx.textAlign='left';}
  // 說明
  rect(30,392,900,62,'#101522');ctx.strokeStyle='#2a3348';ctx.lineWidth=1;ctx.strokeRect(30.5,392.5,900,62);
  ctx.font='14px monospace';
  if(hover){const T=RT[hover.type],L=hover.loc?LOCS[hover.loc]:null;
    ctx.fillStyle=T.color;ctx.fillText(T.name+(L?' · '+L.name:'')+(hover.type==='boss'?'「'+BOSSES[M.bossKind].name+'」':'')+(hover.storm?' · 暴雨':''),42,414);
    ctx.fillStyle='#cbd';ctx.font='13px monospace';ctx.fillText((hover.type==='boss'?BOSSES[M.bossKind].desc:T.desc)+(L?'　地點：'+L.desc:''),42,438);}
  else{ctx.fillStyle='#cde';ctx.fillText(G.mapLog,42,414);ctx.fillStyle='#889';ctx.font='13px monospace';ctx.fillText('點亮著的節點前進。滑鼠移到節點上看說明。',42,438);}
  // 攜帶武器
  for(const b of mapWeaponRects()){const sel=G.loadout.indexOf(b.k)>=0;ctx.fillStyle=sel?'#2a3450':'#161a26';ctx.fillRect(b.x,b.y,b.w,b.h);ctx.strokeStyle=sel?'#ffd24a':'#667';ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.fillStyle='#fff';ctx.font='13px monospace';ctx.textAlign='center';ctx.fillText(WEAPONS[b.k].name+((G.mods[b.k]||[]).length?' +'+G.mods[b.k].length:''),b.x+b.w/2,b.y+20);ctx.textAlign='left';}
  ctx.fillStyle='#9aa';ctx.font='12px monospace';ctx.fillText('攜帶武器（最多 '+HG_DATA.maxLoadout+' 把，點選切換）　已完成節點 '+G.cleared,30,520);
}
