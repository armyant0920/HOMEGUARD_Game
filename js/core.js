'use strict';
/* 畫布、常數、小工具、跨局紀錄 */
const cv = document.getElementById('cv'),
  ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const W = 960,
  H = 540; // 主畫布大小；戰鬥畫面另以 480×270 繪製後放大（js/arena_draw.js）
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t,
  rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ROUTE = HG_DATA.route; // 路線資料表；波次的怪物成本也沿用它（js/arena.js、js/house.js）
function rect(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x | 0, y | 0, Math.ceil(w), Math.ceil(h));
}
function inBox(x, y, b) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}
function limb(x0, y0, x1, y1, w, c) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/* 跨局紀錄：上次選的模式、各模式的最佳成績 */
let META = { mode: 'house', bestNight: 0, bestRoute: 0, bestArena: 0, wins: 0 };
try {
  const m = JSON.parse(localStorage.getItem('homeguard_meta'));
  if (m) META = Object.assign(META, m);
} catch (e) {}
function saveMeta() {
  try {
    localStorage.setItem('homeguard_meta', JSON.stringify(META));
  } catch (e) {}
}

/* 登記處：每個模式的檔案自己登記「怎麼開始」與「有哪些畫面」，
   外殼（js/app.js）和戰鬥核心（js/arena.js）因此不需要認得任何一個模式。
   GAME_MODES：{ id, order, label, lines[], start(), best() }　標題畫面的選項
   SCREENS：state 名稱 → { draw(), click(x, y), music }　　　　戰鬥以外的畫面（白天、地圖、營地） */
const GAME_MODES = [];
const SCREENS = {};
function registerMode(m) {
  GAME_MODES.push(m);
  GAME_MODES.sort((a, b) => a.order - b.order);
}
