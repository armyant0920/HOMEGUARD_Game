"use strict";
/* 主迴圈與輸入 */
function render(){
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
  if(state==='title'){drawTitle();drawCross();return;}
  if(state==='victory'){drawVictory();drawCross();return;}
  const scr=state==='paused'?pausedFrom:state;
  if(scr==='day'||scr==='map'||scr==='menu'){(scr==='day'?drawDay:scr==='map'?drawMap:drawMenu)();if(state==='paused')drawPause();drawCross();return;}
  const playing=state==='playing';
  let sx=0,sy=0;if(playing&&G.shake>0){const s=G.shake*8;sx=rand(-s,s);sy=rand(-s,s);}
  ctx.translate(Math.round(sx-G.camX),Math.round(sy));
  const vis=visibleRooms();
  for(const i of vis)drawRoom(i);
  if(G.boss)drawBoss(G.boss);
  for(const id in G.threats){const t=G.threats[id];if(t.st!=='breaking')drawMonster(t);}
  for(const pk of G.pickups)drawCrate(pk);
  drawFires();drawParts();
  drawDarkness();
  for(const i of vis)drawLightsOver(i);
  drawObjective();
  for(const id in G.threats){const t=G.threats[id];if(t.st!=='breaking')drawMonsterOver(t);}
  if(G.boss)drawBossOver(G.boss);
  drawFx();
  ctx.setTransform(1,0,0,1,0,0);
  drawStorm();
  if(G.flash>0){ctx.fillStyle='rgba(180,0,0,'+(G.flash*0.5)+')';ctx.fillRect(0,0,W,VIEW_H);}
  if(playing)drawEdgeAlerts();
  drawHUD();drawBanner();
  if(playing)drawHint(hoverHint(G.mouse.x,G.mouse.y));
  if(state==='gameover')drawOver();
  if(state==='paused')drawPause();
  drawCross();
}
let last=performance.now();
function loop(now){
  const dt=Math.min(0.05,(now-last)/1000);last=now;
  if(state==='playing'&&G.hitstop>0)G.hitstop-=dt;   // 擊中頓幀：短暫凍結遊戲時間
  else update(dt);
  render();requestAnimationFrame(loop);
}

function toCanvas(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H};}
cv.addEventListener('mousemove',e=>{const p=toCanvas(e);if(G){G.mouse=p;G.mouseIn=true;}});
cv.addEventListener('mouseleave',()=>{if(G)G.mouseIn=false;});
cv.addEventListener('mousedown',e=>{e.preventDefault();const p=toCanvas(e);if(G){G.mouse=p;G.mouseIn=true;}
  if(e.button===2){if(state==='playing')G.holdBar=true;return;}
  if(e.button===0)onClick(p.x,p.y);});
window.addEventListener('mouseup',e=>{if(!G)return;if(e.button===2)G.holdBar=false;else G.holdFire=false;});
window.addEventListener('blur',()=>{if(G){G.keys={};G.holdFire=false;G.holdBar=false;}});
cv.addEventListener('contextmenu',e=>e.preventDefault());
document.getElementById('spriteFile').addEventListener('change',e=>{if(e.target.files[0])loadSpritesFromFile(e.target.files[0]);e.target.value='';});
function panKey(e){const k=e.key.toLowerCase();return k==='a'?'left':k==='d'?'right':null;}
window.addEventListener('keyup',e=>{const k=panKey(e);if(k&&G)G.keys[k]=false;});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(state==='playing'||state==='day'||state==='map'||state==='menu'){pausedFrom=state;state='paused';menuView='main';G.keys={};G.holdFire=false;G.holdBar=false;}else if(state==='paused')state=pausedFrom;return;}
  if(state!=='playing')return;
  const pk=panKey(e);if(pk){G.keys[pk]=true;return;}
  const n=G.loadout[+e.key-1];if(n){selectWeapon(n);return;}
  const k=e.key.toLowerCase();
  if(k==='r')doReload();
  if(k==='g')doThrow();
  if(k==='q')cycleThrow();
  if(k==='f'||e.key===' '){e.preventDefault();doMelee();}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();
    const cur=G.camTo!==null?roomAt(G.camTo+W/2):viewRoom(),d=e.key==='ArrowRight'?1:-1;
    G.camTo=ROOMS[clamp(cur+d,0,ROOMS.length-1)].ox;}
});
newGame();state='title';requestAnimationFrame(loop);
