"use strict";
/* 畫布、常數、小工具、最佳成績 */
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;
const W=960,H=540,VIEW_H=440,ROOM_W=960;   // VIEW_H＝場景高度（其下為 HUD）；ROOM_W＝每間房在長景中的寬度
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,rand=(a,b)=>a+Math.random()*(b-a);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x|0,y|0,Math.ceil(w),Math.ceil(h));}
function inBox(x,y,b){return x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h;}
function limb(x0,y0,x1,y1,w,c){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();}

/* 紀錄（localStorage 不可用時自動略過） */
let BEST={score:0,wave:0};
try{const b=JSON.parse(localStorage.getItem('homeguard_best'));if(b)BEST=b;}catch(e){}
/* 跨局進度：最佳夜數、通關次數、上次選的起始裝備與難度 */
let META={bestNight:0,wins:0,kit:'std',hard:false};
try{const m=JSON.parse(localStorage.getItem('homeguard_meta'));if(m)META=Object.assign(META,m);}catch(e){}
function saveMeta(){try{localStorage.setItem('homeguard_meta',JSON.stringify(META));}catch(e){}}
function isUnlocked(u){return !u||(u.night?META.bestNight>=u.night:META.wins>=(u.win||1));}
function saveBest(){try{localStorage.setItem('homeguard_best',JSON.stringify(BEST));}catch(e){}}
