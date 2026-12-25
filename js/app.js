'use strict';
/* 應用程式外殼：畫面狀態、標題、暫停選單、輸入、主迴圈。
   state：'title' 標題｜'arena' 戰鬥中（三個模式共用）｜'hday' 守家的白天｜'map' 路線地圖｜'menu' 營地/商人｜'paused' 暫停
   各模式的內容在 js/house.js、js/route.js、js/arena.js；這裡只負責切換與轉送輸入。 */
let state = 'title',
  pausedFrom = 'title',
  menuView = 'main';
/* G：跨模式共用的少量狀態。mouse＝滑鼠在 960×540 畫布上的位置；map / menu / mapLog 由路線模式使用 */
const G = { mouse: { x: 480, y: 300 }, mode: 'house', map: null, menu: null, mapLog: '' };
const MODES = [
  {
    id: 'house',
    label: '守家 · 七夜',
    lines: [
      '守住這棟房子 7 個夜晚。三個房間同時被攻擊：怪會挑最弱的入口，進了別間會從走廊追過來。',
      'A/D 換房間 · 按住 E 釘木板 · T 開關燈（亮燈砲塔才會動）',
      '白天修補、加固入口、架砲塔、買強化。',
    ],
  },
  {
    id: 'route',
    label: '撤離路線 · 節點地圖',
    lines: [
      '沿著地圖一路撤離：每個節點是不同地點的一場戰鬥，終點是 BOSS。',
      '守夜、搜索物資箱、護衛發電機、菁英、死守、突圍、獵殺，另有營地與商人。',
      '有些節點不用殺光怪，看畫面上方的目標。',
    ],
  },
  {
    id: 'arena',
    label: '群戰 · 單一房間',
    lines: [
      '一個房間、6 波加 BOSS。怪物成群湧入，會被擊退、撞成一團、轟碎。',
      '每清完一波三選一。',
      '最後一波隨機是巨口或巢母。',
    ],
  },
];
const CONTROLS = '左鍵射擊（按住連發）· 右鍵或 F 推擊 · 1–4 或 Q 換槍 · R 裝填 · G 汽油彈 · B 標記 · M 靜音 · ESC 選單';
function newGame(mode) {
  mode = mode || META.mode || 'house';
  if (mode === 'arena') arenaStart();
  else if (mode === 'route') routeStart();
  else houseStart();
}
function goTitle() {
  state = 'title';
  menuView = 'main';
  if (A) A.hold = false;
  if (HS) HS.nail = false;
}

/* ---------------- 共用的小繪圖工具 ---------------- */
function heart(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.4);
  ctx.bezierCurveTo(x, y, x - r, y - r * 0.3, x - r, y + r * 0.1);
  ctx.bezierCurveTo(x - r, y + r * 0.7, x, y + r, x, y + r * 1.2);
  ctx.bezierCurveTo(x, y + r, x + r, y + r * 0.7, x + r, y + r * 0.1);
  ctx.bezierCurveTo(x + r, y - r * 0.3, x, y, x, y + r * 0.4);
  ctx.fill();
}
function btn(b, label, on) {
  ctx.fillStyle = on ? '#2a3450' : '#161a26';
  ctx.fillRect(b[0], b[1], b[2], b[3]);
  ctx.strokeStyle = on ? '#ffd24a' : '#667';
  ctx.lineWidth = 2;
  ctx.strokeRect(b[0], b[1], b[2], b[3]);
  ctx.fillStyle = '#fff';
  ctx.font = '18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, b[0] + b[2] / 2, b[1] + b[3] / 2 + 6);
  ctx.textAlign = 'left';
}
function hitBtn(mx, my, b) {
  return inBox(mx, my, { x: b[0], y: b[1], w: b[2], h: b[3] });
}
/* 逐字換行（中文沒有空白可斷） */
function wrapText(s, x, y, maxW, lineH) {
  let line = '';
  for (const ch of s) {
    if (ctx.measureText(line + ch).width > maxW) {
      ctx.fillText(line, x, y);
      y += lineH;
      line = ch;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, y);
}
function drawCross() {
  const x = G.mouse.x,
    y = G.mouse.y;
  const lines = () => {
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x - 6, y);
    ctx.moveTo(x + 6, y);
    ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x, y - 6);
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x, y + 16);
    ctx.stroke();
  };
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 6;
  lines();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  lines();
}

/* ---------------- 標題 ---------------- */
function titleChips() {
  return MODES.map((m, i) => ({ x: W / 2 - 326 + i * 220, y: 300, w: 212, h: 34, mode: m }));
}
/* 回傳 true＝點到選項（不要開始遊戲） */
function titleClick(mx, my) {
  for (const c of titleChips())
    if (inBox(mx, my, c)) {
      META.mode = c.mode.id;
      saveMeta();
      sfx.toggle();
      return true;
    }
  if (hitBtn(mx, my, TITLE_EDITOR)) {
    window.open('editor.html', '_blank');
    return true;
  }
  return my >= 290 && my <= 344; // 選項列的空隙不算「開始」，避免誤觸
}
const TITLE_EDITOR = [W / 2 - 110, 392, 220, 32];
function drawTitle() {
  rect(0, 0, W, H, '#05060a');
  for (let k = 0; k < 60; k++) rect((k * 137) % W, (k * 89) % 240, 2, 2, '#234');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cc1818';
  ctx.font = 'bold 86px monospace';
  ctx.fillText('HOMEGUARD', 480, 128);
  ctx.fillStyle = '#8aa';
  ctx.font = '17px monospace';
  ctx.fillText('像素防守射擊 · 原型 v15', 480, 164);
  const cur = MODES.find(m => m.id === (META.mode || 'house')) || MODES[0];
  ctx.fillStyle = '#fff';
  ctx.font = '15px monospace';
  cur.lines.forEach((l, i) => ctx.fillText(l, 480, 204 + i * 24));
  ctx.fillStyle = '#9ab';
  ctx.font = '13px monospace';
  ctx.fillText(CONTROLS, 480, 282);
  for (const c of titleChips()) {
    const on = c.mode === cur;
    ctx.fillStyle = on ? '#2a3450' : '#11141e';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = on ? '#ffd24a' : '#667';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = '#fff';
    ctx.font = '14px monospace';
    ctx.fillText(c.mode.label, c.x + c.w / 2, c.y + 22);
  }
  ctx.fillStyle = '#ffd24a';
  ctx.font = '14px monospace';
  ctx.fillText(
    '最佳：守家撐過 ' +
      (META.bestNight || 0) +
      ' 夜 · 路線完成 ' +
      (META.bestRoute || 0) +
      ' 個節點 · 群戰 ' +
      (META.bestArena || 0) +
      ' 分',
    480,
    372,
  );
  ctx.textAlign = 'left';
  btn(TITLE_EDITOR, '開啟編輯器', false);
  ctx.textAlign = 'center';
  ctx.fillStyle = Math.sin(Date.now() / 300) > 0 ? '#ffd24a' : '#996';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('▶ 點其他地方開始', 480, 480);
  ctx.textAlign = 'left';
}

/* ---------------- 暫停選單 ---------------- */
const PAUSE_BTN = {
  resume: [340, 170, 280, 42],
  help: [340, 220, 280, 42],
  restart: [340, 270, 280, 42],
  log: [340, 320, 280, 42],
  mute: [340, 370, 280, 42],
  title: [340, 420, 280, 42],
};
const PAUSE_BACK = [340, 470, 280, 42];
const HELP = [
  '• 左鍵射擊，按住會連發。準心變紅＝打得到，變金＝爆頭或弱點（傷害更高）。',
  '• 右鍵或 F 推擊：把貼臉的怪推回去，有冷卻。G 丟汽油彈，在地上燒一陣子。',
  '• 散彈槍貼臉最痛、範圍內全中｜衝鋒槍每發緩速｜麥格農貫穿排成一線的怪｜手槍子彈無限。',
  '• 頭上出現紅色「！」＝要攻擊了。這時用重擊（散彈、麥格農、推擊）可以打斷。',
  '• 射飛過的烏鴉、打破牆上的畫框和掛鐘會掉補給。油桶可以射爆。',
  '• 爬牆者在天花板上被打中會摔下來｜掩體射手只有探頭時打得到，或打爛掩體、用火逼出來。',
  '• 巢母：打觸手和尖刺扣共同血條；每打斷 4 根觸手牠會睜眼，這時集火眼睛。',
  '• 守家：A/D 換房間，按住 E 對著窗或通風口釘木板，T 開關燈。怪會挑最弱的入口。',
  '• 守家的燈要電：亮燈才看得清楚、砲塔才會動，暗房裡的怪更快。',
  '• B 可以標記「這一刻」，之後下載遊玩紀錄時會留在裡面。M 靜音。',
];
function pauseSummary() {
  if (G.mode === 'house' && HS) return '守家 · 第 ' + HS.night + ' 夜 · 擊殺 ' + A.kills;
  if (G.mode === 'route') return '撤離路線 · 已完成 ' + A.cleared + ' 個節點 · 分數 ' + A.score;
  return '群戰 · 分數 ' + A.score;
}
function drawPause() {
  ctx.fillStyle = 'rgba(0,0,8,0.86)';
  ctx.fillRect(0, 0, W, H);
  if (menuView === 'help') {
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 32px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('玩法說明', 480, 70);
    ctx.fillStyle = '#dde';
    ctx.font = '15px monospace';
    ctx.textAlign = 'left';
    HELP.forEach((l, i) => ctx.fillText(l, 70, 116 + i * 33));
    btn(PAUSE_BACK, '返回', false);
    return;
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 38px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('暫停', 480, 118);
  ctx.fillStyle = '#9aa';
  ctx.font = '15px monospace';
  ctx.fillText(pauseSummary(), 480, 146);
  ctx.textAlign = 'left';
  btn(PAUSE_BTN.resume, '繼續遊戲', false);
  btn(PAUSE_BTN.help, '玩法說明', false);
  btn(PAUSE_BTN.restart, '重新開始', false);
  btn(PAUSE_BTN.log, '下載遊玩紀錄 (L)', false);
  btn(PAUSE_BTN.mute, '聲音：' + (AUD.mute ? '關' : '開') + ' (M)', !AUD.mute);
  btn(PAUSE_BTN.title, '回主畫面', false);
}
function pauseClick(mx, my) {
  if (menuView === 'help') {
    if (hitBtn(mx, my, PAUSE_BACK)) menuView = 'main';
    return;
  }
  const B = PAUSE_BTN;
  if (hitBtn(mx, my, B.resume)) state = pausedFrom;
  else if (hitBtn(mx, my, B.help)) menuView = 'help';
  else if (hitBtn(mx, my, B.restart)) newGame(G.mode);
  else if (hitBtn(mx, my, B.log)) {
    TL.download();
    sfx.toggle();
  } else if (hitBtn(mx, my, B.mute)) {
    AUD.mute = !AUD.mute;
    saveAud();
  } else if (hitBtn(mx, my, B.title)) {
    TL.ev('end', { result: 'quit' });
    goTitle();
  }
}
function canPause() {
  return state === 'hday' || state === 'map' || state === 'menu' || (state === 'arena' && A.phase === 'wave');
}
function togglePause() {
  if (state === 'paused') {
    state = pausedFrom;
    return;
  }
  if (!canPause()) return;
  pausedFrom = state;
  state = 'paused';
  menuView = 'main';
  if (A) A.hold = false;
  if (HS) HS.nail = false;
}

/* ---------------- 主迴圈 ---------------- */
const SCREENS = {
  arena: () => arenaRender(),
  hday: () => {
    houseDrawDay();
  },
  map: () => {
    drawMap();
  },
  menu: () => {
    drawMenu();
  },
};
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (state === 'title') {
    ctx.clearRect(0, 0, W, H);
    drawTitle();
    drawCross();
    return;
  }
  const scr = state === 'paused' ? pausedFrom : state;
  SCREENS[scr]();
  if (state === 'paused') drawPause();
  if (state === 'paused' || scr !== 'arena') drawCross(); // 戰鬥中的準心由 arena_draw 自己畫
}
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state === 'arena') {
    if (A.mode === 'house') houseUpdate(dt);
    arenaUpdate(dt);
  }
  musicUpdate();
  render();
  requestAnimationFrame(loop);
}

/* ---------------- 輸入 ---------------- */
function toCanvas(e) {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
cv.addEventListener('mousemove', e => {
  G.mouse = toCanvas(e);
});
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => {
  e.preventDefault();
  const p = toCanvas(e);
  G.mouse = p;
  if (state === 'arena') {
    arenaDown(e.button, p.x, p.y);
    return;
  }
  if (e.button !== 0) return;
  if (state === 'title') {
    audio();
    if (!titleClick(p.x, p.y)) newGame();
  } else if (state === 'paused') pauseClick(p.x, p.y);
  else if (state === 'hday') houseDayClick(p.x, p.y);
  else if (state === 'map') mapClick(p.x, p.y);
  else if (state === 'menu') menuClick(p.x, p.y);
});
window.addEventListener('mouseup', e => {
  if (state === 'arena') arenaUp(e.button);
});
window.addEventListener('blur', () => {
  if (A) A.hold = false;
  if (HS) HS.nail = false;
});
window.addEventListener('keyup', e => {
  if (HS && e.key.toLowerCase() === 'e') HS.nail = false;
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    togglePause();
    return;
  }
  if (k === 'm') {
    AUD.mute = !AUD.mute;
    saveAud();
    return;
  }
  if (k === 'l' && state === 'paused') {
    TL.download();
    return;
  }
  if (state === 'arena') arenaKey(e);
});

/* 開機 */
PX.buildMonsters();
requestAnimationFrame(loop);
