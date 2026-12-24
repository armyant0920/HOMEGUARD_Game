"use strict";
/* ============================================================
   貼圖系統 v7：外型模組（module）制。
   一個「外型模組」= 名稱/描述 + 一組「動作模組」(action)。
   每個動作有 trigger 欄位，引擎用它把 FSM 狀態對應到該動作：
     trigger ∈ idle | windup | attack | dead | none
   怪物 by 模組名稱綁定：MONSTERS[kind].sprite = 模組名稱（見下方 MONSTERS）。
   格式 v2（sprite_editor.html 產出，存成 monsters.json / localStorage）：
     { format:'homeguard-sprites', version:2,
       modules:{ <name>:{ name,desc, cell:{w,h},anchor:{x,y},fps,scale,
         actions:[ {name,desc,trigger,refImg,frames:[dataURL]} ] } } }
   仍相容舊 v1（kinds + actions 物件）。載入順序：
     ① localStorage('homeguard_sprites') ② 同資料夾 monsters.json（需伺服器）
     ③ 暫停選單「匯入貼圖檔」 ④ 內建範例 window.HG_DEFAULT_SPRITES（切「使用貼圖」時）。
   缺該動作→退回 idle；連 idle 都沒有→退回程序化手繪。 */
let USE_SPRITE=false;
const SPRITESET={modules:{}};   // modules[name]={cell,anchor,fps,scale,slots:{trigger:{imgs:[Image]}}}
let SPRITES_USER=false;   // true＝玩家自己存的貼圖（編輯器「存本機」或匯入檔），不套用內建的像素造型
function loadSpriteSet(obj,user){
  if(!obj)return false;
  const src=obj.modules||obj.kinds;             // v2 modules / v1 kinds
  if(!src)return false;
  const modules={};let any=false;
  for(const id in src){const m=src[id]||{};
    const nm={cell:m.cell||{w:32,h:40},anchor:m.anchor||{x:0.5,y:1},fps:m.fps||8,scale:m.scale||1,slots:{}};
    let list=[];                                 // 統一成 [{trigger,frames}]
    if(Array.isArray(m.actions))list=m.actions.map(a=>({trigger:a.trigger||a.name,frames:a.frames||[]}));
    else for(const k in (m.actions||{}))list.push({trigger:k,frames:(m.actions[k]&&m.actions[k].frames)||[]});
    for(const a of list){const slot=a.trigger;if(!slot||slot==='none'||nm.slots[slot])continue;
      const imgs=(a.frames||[]).map(u=>{const im=new Image();im.src=u;return im;});if(imgs.length){nm.slots[slot]={imgs};any=true;}}
    modules[id]=nm;}
  if(any){if(user)SPRITES_USER=true;else if(window.HOUSE_MODS)Object.assign(modules,window.HOUSE_MODS);   // 內建怪物改用像素引擎畫的新造型
    SPRITESET.modules=modules;USE_SPRITE=true;}
  return any;
}
function hasSprites(){return Object.keys(SPRITESET.modules).length>0;}
function loadSpritesFromLS(){try{const s=localStorage.getItem('homeguard_sprites');if(s)return loadSpriteSet(JSON.parse(s),true);}catch(e){}return false;}
function loadSpritesFromFile(file){const fr=new FileReader();fr.onload=()=>{try{loadSpriteSet(JSON.parse(fr.result),true);}catch(e){alert('貼圖檔解析失敗：'+e.message);}};fr.readAsText(file);}
if(!loadSpritesFromLS()&&location.protocol!=='file:'){fetch('monsters.json').then(r=>r.ok?r.json():null).then(j=>{if(j)loadSpriteSet(j);}).catch(()=>{});}

/* FSM 狀態 → 動作 trigger */
function spriteAction(t){
  if(t.st==='dead')return'dead';
  if(t.st==='attack')return'attack';
  if(t.adv>0.62)return'windup';
  return'idle';
}
/* 依模組名稱取目前該畫的影格（缺動作退回 idle、動畫挑幀）；畫不出回 null */
function pickFrame(module,slot,animPos,once){
  const m=SPRITESET.modules[module];if(!m)return null;
  let s=m.slots[slot];if(!s||!s.imgs.length)s=m.slots.idle;   // 缺該動作→退回 idle
  if(!s||!s.imgs.length)return null;                          // idle 也沒有→退回手繪
  const n=s.imgs.length;
  const idx=once?clamp(Math.floor(animPos*n),0,n-1):Math.floor(animPos*(m.fps||8))%n;
  const im=s.imgs[idx];return(im&&im.width&&(im.complete===undefined||(im.complete&&im.naturalWidth)))?{im,m}:null;   // Image 或 canvas 都可以
}
/* 在已 translate 到(腳,by) 的座標系畫貼圖；成功回 true。by_s=該怪縮放 g.s */
function drawKindSprite(module,slot,animPos,once,by_s){
  const got=pickFrame(module,slot,animPos,once);if(!got)return false;
  const{im,m}=got,drawH=64*by_s*(m.scale||1),drawW=drawH*im.width/im.height;
  ctx.drawImage(im,-drawW*m.anchor.x,-drawH*m.anchor.y,drawW,drawH);return true;
}
