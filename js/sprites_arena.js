"use strict";
/* 群戰模式的怪物像素造型與動畫。全部由 js/pixel.js 的骨架即時畫出並快取：
   ASPR[kind][anim] = [ {c:canvas, w,h, ax,ay(腳底錨點), head:{x,y,r}(相對錨點，供爆頭判定)} … ]
   動畫：walk 行走循環｜attack 蓄力→揮擊→收招｜hurt 受擊｜death 倒下｜另有各怪專屬動作。 */
const ASPR={};
(function(){
  const{buf,set,ell,caps,rectf,tri,line,sEll,sCaps,teeth,toCanvas,PAL,humanoid}=PX,TAU=Math.PI*2;
  const mix=(a,b,t)=>a+(b-a)*t;
  /* ---------- 臉 ---------- */
  function mouth(b,x,y,w,open,S){const h=1.5+open*S.jaw;ell(b,x,y+h/2,w+1,h/2+1.2,1);ell(b,x,y+h/2,w,h/2+0.4,8);
    if(open>0.25){teeth(b,x-w+0.5,x+w,y-0.2,1.8,1,9,2.4);teeth(b,x-w+1.4,x+w-0.6,y+h+0.3,1.6,-1,9,2.4);}else line(b,x-w+1,y+h/2,x+w-1,y+h/2,9);}
  function eye(b,x,y,r,glow){ell(b,x,y+0.3,r+1.9,r+1.7,13);ell(b,x,y,r+0.9,r+0.9,1);ell(b,x,y,r,r,10);if(glow!==false)set(b,x-0.6,y-0.6,11);}
  const FACE={
    shambler(b,x,y,S,P){const j=P.jaw||0;eye(b,x-3.2,y-1.4,1.3);eye(b,x+2.6,y-1.8,1.5);eye(b,x-0.4,y-5,1);
      mouth(b,x-0.3,y+2.2,4.2,j,S);line(b,x+1,y+4+j*S.jaw,x+1,y+7+j*S.jaw,12);line(b,x-2,y+4+j*S.jaw,x-2,y+5.5+j*S.jaw,12);},
    runner(b,x,y,S,P){const j=P.jaw||0;for(let k=0;k<4;k++)eye(b,x-4.2+k*2.8,y-1.2+(k%2?-0.6:0.4),0.8,false);
      ell(b,x,y+2.6,1.2+j,1.2+j*3.2,1);ell(b,x,y+2.6,0.7+j,0.8+j*2.8,8);if(j>0.4){set(b,x-1,y+1.2,9);set(b,x+1,y+1.2,9);set(b,x,y+4.6+j,9);}},
    spitter(b,x,y,S,P){const j=P.jaw||0;eye(b,x-2.6,y-1.5,1.2);eye(b,x+2.6,y-1.5,1.2);
      tri(b,x-4,y+2,x-1,y+2.5,x-3,y+5.5+j*3,9);tri(b,x+4,y+2,x+1,y+2.5,x+3,y+5.5+j*3,9);ell(b,x,y+3+j,1.6,1+j*1.8,8);
      if(j>0.5){line(b,x,y+4,x,y+7+j*2,6);set(b,x,y+8+j*2,7);}},
    bloater(b,x,y,S,P){eye(b,x-2,y-0.8,1);eye(b,x+2,y-0.8,1);rectf(b,x-2,y+2,4,1,8);},
    brute(b,x,y,S,P){eye(b,x-2.2,y,1.1);eye(b,x+2.2,y,1.1);},
  };
  /* ---------- 造型規格 ---------- */
  const SP={
    shambler:{leg:20,torso:17,hipW:4,stance:5.5,shW:8.5,chest:7.4,belly:5.6,legR:2.7,armR:2.2,hand:2.5,claws:3.6,head:8.8,headW:0.9,neck:1.5,hunch:2.5,headX:2,jaw:6,
      torsoFx(b,cx,cy,hx,hy,P){ell(b,cx-2.6,cy+9.5,3.6,4.6,1);ell(b,cx-2.6,cy+9.5,2.8,3.8,8);for(let k=0;k<3;k++)line(b,cx-5,cy+7+k*2.4,cx-0.4,cy+7.6+k*2.4,9);   // 裂開的胸口露出肋骨
        line(b,cx-3,cy+14,cx-3,cy+18,12);line(b,cx-1,cy+14,cx-1,cy+16,12);for(let k=0;k<3;k++)line(b,cx+1.5,cy+6+k*2.6,cx+5,cy+6.8+k*2.6,13);}},
    runner  :{leg:24,torso:14,hipW:3.2,stance:5,shW:6.5,chest:5.6,belly:4.4,legR:2.1,armR:1.7,hand:1.9,claws:3,head:5.8,headW:1,neck:3,neckR:1.6,hunch:2.5,jaw:3,
      torsoFx(b,cx,cy,hx,hy,P){const s=P.arm2||0;                                   // 第二對細手臂
        for(const d of[-1,1]){const sx=cx+d*5,sy=cy+7,ex=sx+d*(7+s*d),ey=sy+3-s*2,fx=ex+d*4,fy=ey+7+s*3;sCaps(b,sx,sy,ex,ey,1.4,1.2,5);sCaps(b,ex,ey,fx,fy,1.2,1,5);for(let f=-1;f<=1;f++)line(b,fx,fy,fx+f*1.4+d,fy+3,9);}}},
    spitter :{leg:17,torso:16,hipW:4.2,stance:6,shW:7,chest:7.4,belly:8.4,legR:2.7,armR:2,hand:2.2,claws:2,head:5.6,headW:1.12,neck:7,neckR:2.1,hunch:1,jaw:3,
      torsoFx(b,cx,cy,hx,hy,P){const p=P.pulse||0,r=5+p*2.2;sEll(b,cx+0.5,cy-1.5-p,r,r*0.92,5);set(b,cx-1.5,cy-3.5-p,7);}},   // 發亮的酸囊
    bloater :{leg:9,torso:28,hipW:6,stance:8,shW:11,chest:13,belly:17,legR:3.4,armR:2.4,hand:2.4,head:5,headW:1,neck:0,jaw:2,
      torsoFx(b,cx,cy,hx,hy,P){const p=P.pulse||0;for(const[px,py,pr]of[[-9,10,3.2],[6,6,2.4],[-3,19,3.6],[10,18,2.8],[-12,20,2.2],[2,12,1.8]])sEll(b,cx+px*(1+p*0.06),cy+py,pr+p*0.9,pr+p*0.9,5);}},
    brute   :{leg:21,torso:31,hipW:9,stance:13,shW:23,chest:23,belly:20,legR:5.6,armR:5.2,hand:7,claws:0,head:6.2,headW:1.1,neck:-3,jaw:9,
      torsoFx(b,cx,cy,hx,hy,P){const j=P.jaw||0,my=cy+17,w=14,h=3+j*9;ell(b,cx,my+h/2,w+1.5,h/2+2,1);ell(b,cx,my+h/2,w,h/2+1,8);      // 腹部巨口
        teeth(b,cx-w+1,cx+w,my-0.5,3.2,1,9,3.4);teeth(b,cx-w+2.6,cx+w-1,my+h+1,2.8,-1,9,3.4);if(j>0.5)ell(b,cx,my+h*0.62,4,2.2,12);
        for(const[ex,ey]of[[-13,6],[12,7],[-5,3],[5,10],[-16,14],[16,15]]){ell(b,cx+ex,cy+ey,1.9,1.9,1);ell(b,cx+ex,cy+ey,1.1,1.1,10);}
        for(const dx of[-7,3,9])line(b,cx+dx,my+h+2,cx+dx,my+h+5+((dx*7)&3),12);}},
  };
  /* ---------- 姿勢 ---------- */
  const POSE={
    walk(t,k){const s=Math.sin(t*TAU),c=Math.cos(t*TAU),L=k.lift||3;
      return{fl:{x:0,y:Math.max(0,s)*L},fr:{x:0,y:Math.max(0,-s)*L},crouch:(1-Math.abs(s))*1.3+(k.crouch||0),sway:s*(k.sway||1.5),tilt:s*1.1,lean:c*0.6,hx:s*1.2,hy:Math.abs(c)*0.8,jaw:0.15+Math.max(0,c)*0.2,pulse:(s+1)/2,arm2:s,
        al:Object.assign({x:-1+s*1.2,y:k.armY-s*2.4},k.al),ar:Object.assign({x:1+s*1.2,y:k.armY+s*2.4},k.ar)};},
    attack(i,k){const A=k.armY;return[
      {crouch:1.5,lean:-1,hy:-1.5,jaw:0.6,al:{x:-7,y:-6,bend:4},ar:{x:7,y:-6,bend:4},pulse:0.6},
      {crouch:2.5,lean:-2,hy:-3,jaw:1,tilt:1,al:{x:-9,y:-13,bend:3,big:1.2},ar:{x:9,y:-13,bend:3,big:1.2},pulse:1},
      {crouch:4,lean:1.5,hy:3,jaw:1,al:{x:5,y:A*0.6,bend:6,big:1.7},ar:{x:-5,y:A*0.6,bend:6,big:1.7},pulse:0.3},
      {crouch:2,lean:0.5,hy:1,jaw:0.4,al:{x:1,y:A*0.8,big:1.3},ar:{x:-1,y:A*0.8,big:1.3},pulse:0.2}][i];},
    hurt(i,k){const d=i?1:-1;return{crouch:2,lean:-3*d,tilt:3*d,hx:4*d,hy:-2.5,jaw:0.9,sway:-2*d,fl:{x:-1,y:i?0:2},fr:{x:1,y:i?2:0},al:{x:-8,y:d>0?-3:5,bend:3},ar:{x:8,y:d>0?5:-3,bend:3},pulse:1};},
    fall(i,k,S){const u=(i+1)/3;return{crouch:u*S.leg*0.62,lean:-u*5,tilt:u*4,hx:-u*3,hy:u*5,jaw:0.9,squash:u*2.5,fl:{x:-u*3,y:0},fr:{x:u*3,y:0},al:{x:-6-u*3,y:k.armY*0.7+u*3,bend:4},ar:{x:6+u*3,y:k.armY*0.5+u*6,bend:4},pulse:1-u};},
  };
  const KIT={shambler:{armY:16,lift:3,al:{x:3,y:8,big:1.5,bend:3},sway:2},runner:{armY:12,lift:5,crouch:2,sway:2.4},spitter:{armY:13,lift:2.6},bloater:{armY:16,lift:2,sway:2.4},brute:{armY:34,lift:3,sway:2.2}};
  /* 倒地的一團（death 最後兩格） */
  function heap(b,S,pal,u){const ox=b.w/2,gy=b.h-3,w=S.chest*1.25+S.leg*0.35;
    ell(b,ox,gy-0.5,w+5+u*4,2.2+u,12);                                          // 血泊
    sCaps(b,ox-w*0.9,gy-2,ox-w*1.45,gy-1.5,S.legR*0.8,S.legR*0.6,5);sCaps(b,ox+w*0.5,gy-2.5,ox+w*1.3,gy-1,S.armR,S.armR*0.7,5);
    sEll(b,ox,gy-S.chest*0.42,w,S.chest*0.46,2);sEll(b,ox+w*0.78,gy-S.head*0.62,S.head*0.92,S.head*0.72,2);
    ell(b,ox+w*0.78-1.5,gy-S.head*0.7,1,1,1);ell(b,ox+w*0.78+2,gy-S.head*0.5,1.6,1.1,8);}
  function frameOf(b,pal,meta){const c=toCanvas(b,pal),ax=b.w/2,ay=b.h-3,h=meta&&meta.head;
    return{c,w:b.w,h:b.h,ax,ay,head:h?{x:h.x-ax,y:h.y-ay,r:h.r}:null,weak:meta&&meta.weak?{x:meta.weak.x-ax,y:meta.weak.y-ay,r:meta.weak.r}:null};}
  function buildHumanoid(kind,w,h){const S=SP[kind],k=KIT[kind],pal=PAL[kind],face=FACE[kind],out={};
    const mk=P=>{const b=buf(w,h);return frameOf(b,pal,humanoid(b,S,P,face));};
    out.walk=[];for(let i=0;i<8;i++)out.walk.push(mk(POSE.walk(i/8,k)));
    out.attack=[0,1,2,3].map(i=>mk(POSE.attack(i,k)));
    out.hurt=[0,1].map(i=>mk(POSE.hurt(i,k)));
    out.death=[0,1,2].map(i=>mk(POSE.fall(i,k,S)));
    for(const u of[0,1]){const b=buf(w,h);heap(b,S,pal,u);out.death.push(frameOf(b,pal,null));}
    return out;}
  /* ---------- 爬行者：貼地多足，正面朝玩家 ---------- */
  function crawler(b,P){const ox=b.w/2+(P.sway||0),gy=b.h-3,up=P.rear||0,by=gy-8-up*9;
    for(let i=2;i>=0;i--)for(const d of[-1,1]){const ph=P.legs?P.legs[(i+(d>0?1:0))%2]:0,flip=P.flip||0;
      const LR=d<0?13:5,sx=ox+d*(8+i*2),sy=by+1,kx=ox+d*(15+i*5),ky=flip?by+6:by-9-i*1.5-ph*2,fx=ox+d*(20+i*6+ph*1.5),fy=flip?by-10-i*2+ph*3:gy-(i===0?up*14:0)-ph*3;
      PX.limb(b,sx,sy,kx,ky,fx,fy,1.7,1.4,0.9,LR);}
    sEll(b,ox,by-1,15,6.5,2);for(let k=-2;k<=2;k++)line(b,ox+k*5,by-6,ox+k*5.4,by-1,13);                   // 背甲節
    const hx=ox,hy=by+2-up*4;sEll(b,hx,hy,7.5,6,2);
    for(const[ex,ey,r]of[[-3.6,-1.6,1.3],[3.6,-1.6,1.3],[-1.2,-3.6,0.8],[1.4,-3.6,0.8]]){ell(b,hx+ex,hy+ey,r+0.8,r+0.8,1);ell(b,hx+ex,hy+ey,r,r,10);}
    const j=P.jaw||0;ell(b,hx,hy+3,4.4,1.2+j*2.6,8);teeth(b,hx-4,hx+4.4,hy+1.8-j,2,1,9,2.2);
    tri(b,hx-6,hy+2,hx-3.5,hy+3,hx-6.5,hy+7+j*2,9);tri(b,hx+6,hy+2,hx+3.5,hy+3,hx+6.5,hy+7+j*2,9);
    return{head:{x:hx,y:hy,r:7}};}
  function buildCrawler(){const pal=PAL.crawler,w=84,h=46,out={},mk=P=>{const b=buf(w,h);return frameOf(b,pal,crawler(b,P));};
    out.walk=[];for(let i=0;i<6;i++){const s=Math.sin(i/6*TAU);out.walk.push(mk({legs:[Math.max(0,s),Math.max(0,-s)],sway:s*1.2,jaw:0.2}));}
    out.attack=[mk({rear:0.5,jaw:0.6}),mk({rear:1,jaw:1}),mk({rear:0.2,jaw:1,legs:[1,1]}),mk({rear:0,jaw:0.4})];
    out.hurt=[mk({rear:0.4,sway:-3,jaw:0.9}),mk({rear:0.4,sway:3,jaw:0.9})];
    out.death=[mk({rear:0.7,jaw:1}),mk({rear:0.3,flip:1,jaw:1,legs:[1,0]}),mk({flip:1,jaw:0.8,legs:[0,1]})];
    for(const u of[0,1]){const b=buf(w,h),ox=w/2,gy=h-3;ell(b,ox,gy-0.5,20+u*5,2.2+u,12);sEll(b,ox,gy-5,15,5,2);for(const d of[-1,1])for(let i=0;i<3;i++)sCaps(b,ox+d*(6+i*4),gy-8,ox+d*(8+i*5),gy-14+u*4+i,1.3,0.9,5);out.death.push(frameOf(b,pal,null));}
    return out;}
  /* ---------- BOSS「巨口」：軀幹是一張直向裂開的嘴，舌根的發光核心是弱點 ---------- */
  const BS={leg:36,torso:60,hipW:15,stance:24,shW:41,chest:37,belly:31,legR:8.5,armR:7.5,hand:9.5,claws:9,head:11,headW:1.1,neck:-5,jaw:1};
  function bossTorso(b,cx,cy,hx,hy,P){const o=P.maw||0,my=cy+31,hw=5+o*15,hh=25;
    ell(b,cx,my,hw+2.5,hh+2.5,1);ell(b,cx,my,hw,hh,8);
    for(let k=-3;k<=3;k++){for(const d of[-1,1]){const x0=cx+d*(hw+2),y0=my+k*7;line(b,x0,y0,x0+d*(6+Math.abs(k)),y0+k*2,12);line(b,x0+d*(6+Math.abs(k)),y0+k*2,x0+d*(10+Math.abs(k)),y0+k*2+2,12);}}   // 從裂口放射出去的血管
    for(let k=0;k<7;k++){const ty=my-hh+5+k*7,tw=Math.sqrt(Math.max(0,1-Math.pow((ty-my)/hh,2)))*hw,L=6+o*4+(k%2)*2;tri(b,cx-tw-0.5,ty-3,cx-tw-0.5,ty+3,cx-tw+L,ty,9);tri(b,cx+tw+0.5,ty-3,cx+tw+0.5,ty+3,cx+tw-L,ty,9);}
    let weak=null;
    if(o>0.45){const r=4+o*3.5;caps(b,cx,my+16,cx+Math.sin(P.t||0)*2,my+4,3.5,2.6,5);ell(b,cx,my-2,r+1.5,r+1.5,1);ell(b,cx,my-2,r,r,10);ell(b,cx-1,my-3,r*0.55,r*0.55,11);weak={x:cx,y:my-2,r:r+3};}
    for(const[ex,ey,r]of[[-24,12,3],[23,10,2.2],[-15,3,1.6],[27,26,2.8],[-29,30,1.8],[-21,44,2.4],[20,42,1.5]]){ell(b,cx+ex,cy+ey+0.5,r+2.4,r+2,13);ell(b,cx+ex,cy+ey,r+1.1,r+0.9,1);ell(b,cx+ex,cy+ey,r,r*0.8,6);rectf(b,cx+ex-0.5,cy+ey-r*0.8,1,r*1.6+1,1);set(b,cx+ex-1.4,cy+ey-0.8,7);}   // 大小不一的紅色豎瞳
    for(const d of[-1,1])for(let k=0;k<3;k++){const sx=cx+d*(28+k*5),sy=cy+1+k*2;tri(b,sx-3,sy+3,sx+3,sy+3,sx+d*3,sy-8-k*2,14);tri(b,sx-1.6,sy+2,sx+2,sy+2,sx+d*2.4,sy-6-k*2,15);}   // 肩上的骨刺
    for(const dx of[-12,-4,6,13])line(b,cx+dx*(0.4+o),my+hh+1,cx+dx*(0.4+o),my+hh+6+((dx*5)&3),12);
    b._weak=weak;}
  function bossFace(b,x,y,S,P){for(const d of[-1,1]){tri(b,x+d*6,y-6,x+d*11,y-4,x+d*17,y-22,13);tri(b,x+d*7,y-6,x+d*10,y-5,x+d*15.5,y-19,14);}   // 角
    for(const d of[-1,1]){ell(b,x+d*4.2,y-0.5,3.4,2.8,13);ell(b,x+d*4.2,y-1,2.4,1.6,1);ell(b,x+d*4.2,y-1,1.6,1,6);set(b,x+d*4.2,y-1,7);}
    ell(b,x,y+6,4,1.8,1);teeth(b,x-3.6,x+3.6,y+5,2.4,1,9,1.8);}
  function buildBoss(){const pal=PAL.boss,w=196,h=168,out={},S=Object.assign({torsoFx:bossTorso},BS);
    const mk=P=>{const b=buf(w,h);b._weak=null;const m=humanoid(b,S,P,bossFace);m.weak=b._weak;return frameOf(b,pal,m);};
    const A=62;out.walk=[];for(let i=0;i<6;i++){const s=Math.sin(i/6*TAU);out.walk.push(mk({fl:{x:0,y:Math.max(0,s)*4},fr:{x:0,y:Math.max(0,-s)*4},crouch:(1-Math.abs(s))*2,sway:s*3,tilt:s*1.5,hx:s*1.5,maw:0.12+Math.abs(s)*0.08,al:{x:-4+s*2,y:A-s*3,bend:6},ar:{x:4+s*2,y:A+s*3,bend:6}}));}
    out.windup=[mk({crouch:3,lean:-1,hy:-2,maw:0.3,al:{x:-16,y:-10,bend:8,big:1.1},ar:{x:16,y:-10,bend:8,big:1.1}}),mk({crouch:5,lean:-2,hy:-4,maw:0.4,tilt:1,al:{x:-14,y:-34,bend:6,big:1.25},ar:{x:14,y:-34,bend:6,big:1.25}})];
    out.attack=[out.windup[0],out.windup[1],mk({crouch:9,lean:3,hy:6,maw:0.5,al:{x:16,y:A*0.72,bend:14,big:1.4},ar:{x:-16,y:A*0.72,bend:14,big:1.4}}),mk({crouch:5,hy:2,maw:0.25,al:{x:2,y:A*0.9,bend:8,big:1.2},ar:{x:-2,y:A*0.9,bend:8,big:1.2}})];
    out.roar=[0,1,2,3].map(i=>mk({t:i*1.6,crouch:4+(i%2),lean:-1,hy:-3,maw:1,sway:(i%2?1.5:-1.5),al:{x:-20,y:A*0.45,bend:12,big:1.2},ar:{x:20,y:A*0.45,bend:12,big:1.2}}));
    out.throw=[mk({crouch:4,lean:-2,tilt:-3,maw:0.3,al:{x:-10,y:-30,bend:6,big:1.4},ar:{x:4,y:A,bend:6}}),mk({crouch:6,lean:3,tilt:3,maw:0.45,al:{x:22,y:20,bend:12,big:1.7},ar:{x:4,y:A,bend:6}})];
    out.hurt=[mk({crouch:5,lean:-5,tilt:4,hx:5,hy:-3,maw:0.8,al:{x:-22,y:10,bend:6},ar:{x:22,y:30,bend:6}}),mk({crouch:5,lean:5,tilt:-4,hx:-5,hy:-3,maw:0.8,al:{x:-22,y:30,bend:6},ar:{x:22,y:10,bend:6}})];
    out.death=[0,1,2].map(i=>{const u=(i+1)/3;return mk({crouch:u*BS.leg*0.6,lean:-u*8,tilt:u*5,hx:-u*5,hy:u*9,maw:1-u*0.5,squash:u*5,fl:{x:-u*6,y:0},fr:{x:u*6,y:0},al:{x:-14-u*6,y:A*0.7+u*6,bend:8},ar:{x:14+u*6,y:A*0.5+u*12,bend:8}});});
    for(const u of[0,1]){const b=buf(w,h);heap(b,{chest:40,leg:30,legR:9,armR:8,head:12},pal,u);out.death.push(frameOf(b,pal,null));}
    return out;}
  /* ---------- 組裝 ---------- */
  PX.buildMonsters=function(){
    ASPR.shambler=buildHumanoid('shambler',76,84);ASPR.runner=buildHumanoid('runner',76,84);ASPR.spitter=buildHumanoid('spitter',76,84);
    ASPR.bloater=buildHumanoid('bloater',84,84);ASPR.brute=buildHumanoid('brute',132,112);ASPR.crawler=buildCrawler();ASPR.boss=buildBoss();
    // 吐酸者專屬：鼓起酸囊 → 吐
    const k=KIT.spitter,S=SP.spitter,mk=P=>{const b=buf(76,84);return frameOf(b,PAL.spitter,humanoid(b,S,P,FACE.spitter));};
    ASPR.spitter.spit=[mk({crouch:1,lean:-1.5,hy:-2,jaw:0.3,pulse:1.6,al:{x:-3,y:10},ar:{x:3,y:10}}),mk({crouch:2,lean:-2.5,hy:-3.5,jaw:0.6,pulse:2.4,al:{x:-5,y:6},ar:{x:5,y:6}}),mk({crouch:3,lean:2,hy:2.5,jaw:1,pulse:0,al:{x:-6,y:13},ar:{x:6,y:13}})];
    // 衝刺怪專屬：騰空撲擊
    const kr=KIT.runner,Sr=SP.runner,mr=P=>{const b=buf(76,84);return frameOf(b,PAL.runner,humanoid(b,Sr,P,FACE.runner));};
    ASPR.runner.leap=[mr({lift:6,crouch:6,lean:2,hy:1,jaw:1,arm2:1,fl:{x:-2,y:5},fr:{x:2,y:5},al:{x:-9,y:-9,bend:3,big:1.3},ar:{x:9,y:-9,bend:3,big:1.3}}),mr({lift:10,crouch:3,lean:3,hy:2,jaw:1,arm2:-1,fl:{x:-3,y:8},fr:{x:3,y:3},al:{x:4,y:5,bend:6,big:1.8},ar:{x:-4,y:5,bend:6,big:1.8}})];
    for(const kd in ASPR)for(const an in ASPR[kd])for(const f of ASPR[kd][an])if(!f.f)f.f=PX.flashOf(f.c);
  };
})();
