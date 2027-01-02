'use strict';
/* 應用程式外殼：畫面狀態、標題、暫停選單、輸入、主迴圈。
   state：'title' 標題｜'arena' 戰鬥中（三個模式共用）｜各模式登記在 SCREENS 的畫面（守家的白天、路線地圖…）｜'paused' 暫停
   各模式的內容在 js/house.js、js/route.js、js/arena.js；這裡只負責切換與轉送輸入。 */
let state = 'title',
  pausedFrom = 'title',
  menuView = 'main';
/* G：跨模式共用的少量狀態。mouse＝滑鼠在 960×540 畫布上的位置；map / menu / mapLog 由路線模式使用 */
const G = { mouse: { x: 480, y: 300 }, mode: 'house', map: null, menu: null, mapLog: '' };
const CONTROLS = '左鍵射擊（按住連發）· 右鍵按住防禦 · 1–4 或 Q 換槍 · R 裝填 · Z X C V 道具（最多帶四種）· N 草藥 · E 互動';
function newGame(mode) {
  mode = mode || META.mode;
  (GAME_MODES.find(m => m.id === mode) || GAME_MODES[0]).start();
}
function goTitle() {
  state = 'title';
  menuView = 'main';
  aRelease();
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
/* 共用的選擇框（小鎮的路上事件、守家的訪客）：M＝{ title, text, opts:[{label, sub, off, act}] }。
   modalDraw 畫在目前的畫面上；modalClick 回傳被點到的選項（off 的不算），由呼叫的人決定之後要做什麼。 */
/* 對話框的上緣：選項多的時候往上移，整個框才放得進畫面 */
const modalTop = M => clamp(Math.round((H - (112 + M.opts.length * 62)) / 2), 14, 150);
const modalRects = M => M.opts.map((o, i) => ({ x: 230, y: modalTop(M) + 102 + i * 62, w: 500, h: 54, o }));
function modalClick(M, mx, my) {
  const r = modalRects(M).find(r => inBox(mx, my, r));
  if (r && r.o.off) sfx.empty();
  return r && !r.o.off ? r.o : null;
}
function modalDraw(M) {
  const m = G.mouse,
    h = 112 + M.opts.length * 62;
  rect(0, 0, W, H, 'rgba(0,0,8,0.78)');
  const y0 = modalTop(M);
  rect(200, y0, 560, h, '#141a28');
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 2;
  ctx.strokeRect(200, y0, 560, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(M.title, 222, y0 + 34);
  ctx.fillStyle = '#cde';
  ctx.font = '13px monospace';
  wrapText(M.text, 222, y0 + 60, 516, 18);
  for (const r of modalRects(M)) {
    const hov = inBox(m.x, m.y, r) && !r.o.off;
    rect(r.x, r.y, r.w, r.h, hov ? '#222c44' : '#181e2c');
    ctx.strokeStyle = r.o.off ? '#333a4a' : hov ? '#ffd24a' : '#667';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = r.o.off ? '#566' : '#fff';
    ctx.font = '16px monospace';
    ctx.fillText(r.o.label, r.x + 14, r.y + (r.o.sub ? 22 : 32));
    ctx.fillStyle = r.o.off ? '#455' : '#9cff7a';
    ctx.font = '12px monospace';
    ctx.fillText(r.o.sub || '', r.x + 14, r.y + 42);
  }
}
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
  const n = GAME_MODES.length,
    w = Math.min(212, (W - 40) / n - 8);
  return GAME_MODES.map((m, i) => ({ x: W / 2 - (n * (w + 8)) / 2 + 4 + i * (w + 8), y: 300, w, h: 34, mode: m }));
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
  const cur = GAME_MODES.find(m => m.id === META.mode) || GAME_MODES[0];
  if (cur.rulesToggle && hitBtn(mx, my, TITLE_RULES)) {
    META.heavy = META.heavy === false; // 預設是厚血慢節奏
    saveMeta();
    sfx.toggle();
    return true;
  }
  if (hitBtn(mx, my, TITLE_EDITOR)) {
    if (window.claude)
      location.href = 'editor.html'; // 在 Claude 成品裡開不了新視窗：直接換頁
    else window.open('editor.html', '_blank');
    return true;
  }
  if (hitBtn(mx, my, TITLE_LOGS)) {
    if (TL.saved && !window.claude) (TL.exportAll(), sfx.toggle());
    else sfx.empty();
    return true;
  }
  return my >= 290 && my <= 464; // 選項列的空隙不算「開始」，避免誤觸
}
const TITLE_EDITOR = [W / 2 - 110, 430, 220, 30];
const TITLE_LOGS = [W - 250, 12, 236, 24]; // 右上角：匯出自動存下來的遊玩紀錄
const TITLE_RULES = [W / 2 - 230, 388, 460, 32]; // 群戰與撤離路線可以切換怪的類型
function drawTitle() {
  rect(0, 0, W, H, '#05060a');
  for (let k = 0; k < 60; k++) rect((k * 137) % W, (k * 89) % 240, 2, 2, '#234');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cc1818';
  ctx.font = 'bold 86px monospace';
  ctx.fillText('HOMEGUARD', 480, 128);
  ctx.fillStyle = '#8aa';
  ctx.font = '17px monospace';
  ctx.fillText('像素防守射擊 · 原型 v133', 480, 164);
  const cur = GAME_MODES.find(m => m.id === META.mode) || GAME_MODES[0];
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
  ctx.fillText('最佳：' + GAME_MODES.map(m => m.best()).join(' · '), 480, 372);
  ctx.textAlign = 'left';
  if (cur.rulesToggle)
    btn(
      TITLE_RULES,
      META.heavy === false
        ? '難度：簡單 — 成群雜魚，一打就倒（點一下切換）'
        : '難度：一般 — 怪少而硬、打哪裡有差、子彈有限（點一下切換）',
      META.heavy !== false,
    );
  btn(TITLE_EDITOR, '開啟編輯器', false);
  if (TL.saved === undefined) ((TL.saved = 0), TL.count(() => {})); // 第一次畫標題時問一次存了幾局
  btn(
    TITLE_LOGS,
    window.claude
      ? CLOUD.on
        ? CLOUD.err
          ? '紀錄上傳失敗（' + CLOUD.err + '）'
          : '紀錄自動上傳' + (CLOUD.sent ? '（已送 ' + CLOUD.sent + ' 次）' : '')
        : '紀錄只存在這台瀏覽器'
      : TL.saved
        ? '匯出遊玩紀錄（' + TL.saved + ' 局）'
        : '遊玩紀錄會自動保存',
    false,
  );
  ctx.textAlign = 'center';
  ctx.fillStyle = Math.sin(Date.now() / 300) > 0 ? '#ffd24a' : '#996';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('▶ 點其他地方開始', 480, 500);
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
  '• 右鍵按住防禦：擋下的攻擊傷害減半；在被打中前一瞬間才舉＝完全擋下並把怪震退。舉著不能開槍，放下後要等一下才能再舉。被抓住時右鍵或 F 是掙脫。',
  '• 手槍子彈無限但最弱；其他槍子彈很少，可以在「改裝槍枝」花零件買。最多帶四把槍。',
  '• 物資箱：準心指著它按住 E 一會兒打開（開的時候不能開槍）。',
  '• 畫面最下面是面板：點武器格換槍；汽油彈、手榴彈、砲塔可以按快捷鍵丟到準心的位置，也可以從圖示拖到場上放開。',
  '• 散彈槍貼臉最痛、範圍內全中｜衝鋒槍每發緩速｜麥格農貫穿，對巨怪、菁英、BOSS 傷害加倍｜手槍子彈無限。',
  '• 菁英怪頭上有彩色標記：持盾（等牠出手或用貫穿、火）、指揮官（先殺）、抓人（按 F 掙脫）、尖叫（會叫援軍）。',
  '• 頭上出現紅色「！」＝要攻擊了。這時用重擊（散彈、麥格農、推擊）可以打斷。',
  '• C 放下攜帶式砲塔（群戰、撤離路線）：自己射最近的怪，子彈打完就報廢，也會被怪打壞。',
  '• V 丟手榴彈：過一下才爆，別丟在腳邊。吊燈掛著時是光源，射下來會砸怪並燒一陣子，之後那裡就暗了。',
  '• 巨怪和菁英會停下來蓄力，身上亮出一個圈（頭、手或腳）。趁蓄力打那個部位，綠條滿了就破招；沒破掉會被隔空重擊扣 2 心。',
  '• 菁英「啃屍者」會去吃地上的屍體，越吃越大。用火或手榴彈把屍體清掉。',
  '• 射飛過的烏鴉、打破牆上的畫框和掛鐘會掉補給。油桶射爆起火、滅火器射爆讓怪結冰、吊燈射下來砸怪。',
  '• 衝刺者會先躲到貨架、長椅後面再撲出來。',
  '• 爬牆者在天花板上被打中會摔下來｜掩體射手只有探頭時打得到，或打爛掩體、用火逼出來。',
  '• 巢母：打觸手和尖刺扣共同血條；每打斷 4 根觸手牠會睜眼，這時集火眼睛。',
  '• 守家：你站在屋子中央顧三個方向。A/D 轉身，按住 E 對著窗或通風口加固（花零件），T 開關燈。',
  '• 守家：每晚帶一個同伴（白天選）— 維修工修入口與沙包；電工在的方向自己供電（停電夜也能用）；小孩在身邊時幫你裝彈。他跟著你轉身，按 H 叫他留在原地。',
  '• 守家：白天可以堆沙包（怪要拆或繞路）、擺躲藏櫃。沒看著的方向，怪先拆工事、再找倖存者、最後打你。',
  '• 守家：每個活著的倖存者讓你白天多 1 個行動。沒面對的方向要帶小孩才看得清楚。J 通電鐵網（每個方向各自開關）開著的時候耗電。',
  '• 燈和砲塔都耗電。黑暗中怪更快，準心也不會變色提示。',
  '• 一般難度：打頭最痛、打腳變慢到斷腿、打舉起的手可以打斷。麥格農幾乎一槍硬直，散彈貼臉才有用。子彈有限。',
  '• K 可以標記「這一刻」，之後下載遊玩紀錄時會留在裡面。M 靜音。',
];
function pauseSummary() {
  return (A && aHook('summary')) || '';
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
    TL.autosave();
    goTitle();
  }
}
function canPause() {
  return !!SCREENS[state] || (state === 'arena' && A.phase === 'wave');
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
  aRelease();
}

/* ---------------- 主迴圈 ---------------- */
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (state === 'title') {
    ctx.clearRect(0, 0, W, H);
    drawTitle();
    drawCross();
    return;
  }
  const scr = state === 'paused' ? pausedFrom : state;
  if (scr === 'arena') arenaRender();
  else SCREENS[scr].draw();
  if (state === 'paused') drawPause();
  if (state === 'paused' || scr !== 'arena') drawCross(); // 戰鬥中的準心由 arena_draw 自己畫
}
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state === 'arena') {
    aHook('update', dt);
    arenaUpdate(dt);
  }
  musicUpdate();
  render();
  if (state === 'arena' && !document.hasFocus()) {
    // 焦點不在遊戲上（點到頁面別的地方、切了視窗）：鍵盤不會有反應，明講出來
    rect(W / 2 - 190, 64, 380, 26, 'rgba(60,10,10,0.9)');
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('鍵盤沒有作用 — 點一下遊戲畫面', W / 2, 82);
    ctx.textAlign = 'left';
  }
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
  window.focus(); // 上面那行會擋掉「點一下就取得焦點」：遊戲嵌在別的頁面裡（Claude 成品）時，焦點一跑到外面鍵盤就沒反應，要自己拿回來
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
  else if (SCREENS[state]) SCREENS[state].click(p.x, p.y);
});
window.addEventListener('mouseup', e => {
  if (state === 'arena') arenaUp(e.button);
});
window.addEventListener('blur', aRelease);
/* 按的是哪個鍵：字母和數字看「實體按鍵」（e.code），不看打出來的字——
   開著中文輸入法時 e.key 會是 'Process'、開著大寫鎖定或換了鍵盤配置也會不一樣，用 e.key 的話按鍵會突然全部沒反應 */
function keyOf(e) {
  const m = /^(?:Key([A-Z])|(?:Digit|Numpad)(\d))$/.exec(e.code || '');
  return m ? (m[1] ? m[1].toLowerCase() : m[2]) : e.code === 'Space' ? ' ' : e.key || '';
}
const keyEv = e => ({ key: keyOf(e), code: e.code, repeat: e.repeat, preventDefault: () => e.preventDefault() });
window.addEventListener('keyup', e => {
  if (A) arenaKeyUp(keyEv(e));
});
window.addEventListener('keydown', e0 => {
  const e = keyEv(e0),
    k = e.key.toLowerCase();
  if (state === 'arena' && e0.isComposing) e0.preventDefault();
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
if (new URLSearchParams(location.search).get('stage')) newGame('arena'); // 從編輯器按「試玩這個場景」進來
requestAnimationFrame(loop);
