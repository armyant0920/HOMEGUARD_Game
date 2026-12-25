'use strict';
/* 群戰模式的繪製：先畫在 480×270 的低解析度畫布（ARC），再整張放大兩倍貼到主畫布，文字介面則以原解析度疊上。
   圖層順序：背景 → 入口狀態 → 地面貼花（血跡/彈孔，會留著）→ 火 → 怪物（依遠近排序）→ 飛行物/粒子 → 光影遮罩 → 槍與手 → 全螢幕效果。 */
const ARC = document.createElement('canvas');
ARC.width = LW;
ARC.height = LH;
const ax = ARC.getContext('2d');
ax.imageSmoothingEnabled = false;
const ADEC = document.createElement('canvas');
ADEC.width = LW;
ADEC.height = LH;
const adx = ADEC.getContext('2d');
const ALM = document.createElement('canvas');
ALM.width = 120;
ALM.height = 68;
const alx = ALM.getContext('2d');
const AGUN = {};
function ar(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* ---------- 背景：每個場景主題畫一次 ---------- */
const ABGS = {};
function aBuildBg(id) {
  const S = AR.stages[id],
    cv2 = document.createElement('canvas');
  cv2.width = LW;
  cv2.height = LH;
  const c = cv2.getContext('2d'),
    Wl = S.wall,
    Wn = S.wains,
    F = S.floor,
    has = e => S.ents.indexOf(e) >= 0;
  // 後牆：壁紙（直條 + 菱形花紋），越上面越暗
  for (let y = 0; y < 118; y++) ar(c, 0, y, LW, 1, y < 50 ? Wl[0] : y < 78 ? Wl[1] : Wl[2]);
  for (let x = 0; x < LW; x += 16) {
    ar(c, x, 36, 1, 82, Wl[3]);
    ar(c, x + 8, 36, 1, 82, Wl[0]);
  }
  for (let y = 44; y < 112; y += 18)
    for (let x = 8 + (((y / 18) | 0) % 2) * 8; x < LW; x += 16) {
      ar(c, x, y, 1, 3, Wl[4]);
      ar(c, x - 1, y + 1, 3, 1, Wl[4]);
    }
  // 天花板：一條有樑的深色帶，爬牆者會倒掛在這裡
  for (let y = 0; y < 30; y++) ar(c, 0, y, LW, 1, y < 12 ? '#07080d' : y < 22 ? '#0b0d14' : '#10131c');
  c.strokeStyle = '#05060a';
  c.lineWidth = 1;
  for (let i = -9; i <= 9; i++) {
    c.beginPath();
    c.moveTo(240 + i * 52 + 0.5, 30);
    c.lineTo(240 + i * 110 + 0.5, 0);
    c.stroke();
  }
  for (const by of [7, 18]) ar(c, 0, by, LW, 2, '#1a1e2a');
  ar(c, 0, 30, LW, 3, Wn[1]);
  ar(c, 0, 33, LW, 2, '#0b0d17');
  ar(c, 0, 35, LW, 1, Wl[4]);
  // 腰牆
  ar(c, 0, 118, LW, 30, Wn[0]);
  ar(c, 0, 118, LW, 2, Wn[1]);
  ar(c, 0, 120, LW, 1, '#15121a');
  for (let x = 6; x < LW; x += 34) {
    ar(c, x, 124, 28, 19, Wn[2]);
    ar(c, x, 124, 28, 1, Wn[1]);
    ar(c, x, 124, 1, 19, Wn[1]);
    ar(c, x + 27, 124, 1, 19, '#15121a');
    ar(c, x, 142, 28, 1, '#15121a');
  }
  ar(c, 0, 145, LW, 3, Wn[1]);
  ar(c, 0, 147, LW, 1, '#0d0b12');
  // 地板：透視木板
  for (let y = FLOOR0; y < LH; y++) {
    const k = (y - FLOOR0) / (LH - FLOOR0);
    ar(c, 0, y, LW, 1, k < 0.15 ? F[0] : k < 0.4 ? F[1] : k < 0.7 ? F[2] : F[3]);
  }
  let yy = FLOOR0,
    hh = 3;
  while (yy < LH) {
    ar(c, 0, yy, LW, 1, '#141010');
    yy += hh;
    hh = Math.min(26, hh * 1.38);
  }
  c.strokeStyle = '#141010';
  c.lineWidth = 1;
  for (let i = -12; i <= 12; i++) {
    c.beginPath();
    c.moveTo(240 + i * 30 + 0.5, FLOOR0);
    c.lineTo(240 + i * 86 + 0.5, LH);
    c.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const x = (i * 97) % LW,
      y = FLOOR0 + ((i * 53) % (LH - FLOOR0)),
      k = (y - FLOOR0) / (LH - FLOOR0);
    ar(c, x, y, 1 + Math.round(k * 3), 1, i % 3 ? F[0] : F[3]);
  } // 木紋
  // 地毯
  c.fillStyle = S.rug[0];
  c.beginPath();
  c.ellipse(240, 214, 150, 30, 0, 0, 6.28);
  c.fill();
  c.fillStyle = S.rug[1];
  c.beginPath();
  c.ellipse(240, 214, 136, 25, 0, 0, 6.28);
  c.fill();
  c.strokeStyle = Wn[1];
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(240, 214, 120, 21, 0, 0, 6.28);
  c.stroke();
  c.strokeStyle = S.rug[0];
  c.beginPath();
  c.ellipse(240, 214, 100, 16, 0, 0, 6.28);
  c.stroke();
  // 窗（左、右）
  for (const [wx, key] of [
    [96, 'winL'],
    [322, 'winR'],
  ]) {
    if (!has(key)) continue;
    ar(c, wx - 5, 53, 64, 66, '#0c0e18');
    ar(c, wx - 3, 55, 60, 62, Wn[1]);
    ar(c, wx, 58, 54, 56, '#16233c');
    for (let y = 58; y < 114; y += 2) ar(c, wx, y, 54, 1, y < 80 ? '#1e3152' : '#192944');
    c.fillStyle = '#dfe8f8';
    c.beginPath();
    c.arc(wx + 38, 72, 7, 0, 6.28);
    c.fill();
    c.fillStyle = '#16233c';
    c.beginPath();
    c.arc(wx + 41, 70, 6, 0, 6.28);
    c.fill(); // 月亮
    ar(c, wx, 90, 54, 24, '#0e1422');
    for (let i = 0; i < 7; i++) ar(c, wx + i * 9 - 2, 86 + ((i * 5) % 7), 7, 10, '#0e1422'); // 遠處樹影
    ar(c, wx + 26, 58, 2, 56, Wn[1]);
    ar(c, wx, 85, 54, 2, Wn[1]);
    ar(c, wx - 8, 50, 12, 74, S.curtain);
    ar(c, wx + 50, 50, 12, 74, S.curtain);
    for (let i = 0; i < 3; i++) {
      ar(c, wx - 6 + i * 4, 50, 1, 74, 'rgba(0,0,0,0.35)');
      ar(c, wx + 52 + i * 4, 50, 1, 74, 'rgba(0,0,0,0.35)');
    } // 窗簾
    ar(c, wx - 10, 48, 74, 3, '#6a5a40');
    ar(c, wx - 6, 114, 66, 5, Wn[1]);
    ar(c, wx - 6, 114, 66, 1, Wl[4]);
  }
  // 門
  ar(c, 203, 56, 58, 92, '#0c0e18');
  ar(c, 205, 58, 54, 90, '#4a3a30');
  ar(c, 209, 62, 46, 86, '#2c2028');
  // 通風口
  if (has('vent')) {
    ar(c, 283, 130, 28, 17, '#0c0e18');
    ar(c, 285, 132, 24, 13, '#3a3f4c');
  }
  // 家具：沒有窗的那一側擺櫃子；另有畫框與掛鐘
  const shelf = x => {
    ar(c, x - 2, 52, 62, 96, '#0e0c12');
    ar(c, x, 54, 58, 94, '#33241e');
    ar(c, x, 54, 58, 2, '#4e382c');
    for (let s2 = 0; s2 < 4; s2++) {
      const sy = 58 + s2 * 22;
      ar(c, x + 3, sy, 52, 18, '#17110f');
      let bx = x + 4;
      for (let b = 0; b < 9 && bx < x + 52; b++) {
        const bw = 3 + ((b * 7 + s2 * 3) % 4),
          bh = 10 + ((b * 5 + s2) % 7);
        ar(c, bx, sy + 18 - bh, bw, bh, ['#6a2a2a', '#2a4a6a', '#5a5a2a', '#4a2a5a', '#2a5a4a', '#7a6a50'][(b + s2 * 2) % 6]);
        ar(c, bx, sy + 18 - bh, 1, bh, '#0c0a0a');
        bx += bw + 1;
      }
    }
  };
  shelf(has('winL') ? 16 : 96);
  if (!has('winR')) shelf(318);
  ar(c, 396, 100, 72, 48, '#0e0c12');
  ar(c, 398, 102, 68, 46, '#33241e');
  ar(c, 398, 102, 68, 2, '#4e382c');
  ar(c, 402, 110, 28, 34, '#281b17');
  ar(c, 434, 110, 28, 34, '#281b17');
  ar(c, 414, 125, 3, 4, '#b09050');
  ar(c, 446, 125, 3, 4, '#b09050');
  if (!(S.dark > 0.5)) {
    ar(c, 428, 84, 8, 18, '#5a4a30');
    ar(c, 420, 70, 24, 15, '#d8c08a');
    ar(c, 420, 70, 24, 2, '#f2e2b0');
    ar(c, 424, 100, 16, 2, '#5a4a30');
  } // 檯燈（暗的場景沒有）
  else {
    ar(c, 430, 86, 4, 16, '#cfcfd6');
    ar(c, 430, 82, 4, 4, '#ffb030');
  } // 改放一根蠟燭
  ar(c, 160, 62, 30, 36, '#0c0e18');
  ar(c, 162, 64, 26, 32, '#6a5a40');
  ar(c, 165, 67, 20, 26, '#1e2a24');
  c.fillStyle = '#4a6a5a';
  c.beginPath();
  c.arc(175, 82, 6, 0, 6.28);
  c.fill();
  ar(c, 170, 87, 10, 6, '#2a3a34');
  ar(c, 274, 60, 22, 26, '#0c0e18');
  ar(c, 276, 62, 18, 22, '#6a5a40');
  ar(c, 279, 65, 12, 16, '#2a2030');
  c.fillStyle = '#0c0e18';
  c.beginPath();
  c.arc(388, 66, 11, 0, 6.28);
  c.fill();
  c.fillStyle = '#d8d0b8';
  c.beginPath();
  c.arc(388, 66, 9, 0, 6.28);
  c.fill();
  ar(c, 388, 60, 1, 7, '#1a1410');
  ar(c, 388, 66, 5, 1, '#1a1410');
  // 窗外月光落在地板上
  c.globalAlpha = 0.08;
  c.fillStyle = '#a8c8ff';
  for (const [wx, key] of [
    [96, 'winL'],
    [322, 'winR'],
  ]) {
    if (!has(key)) continue;
    c.beginPath();
    c.moveTo(wx, FLOOR0);
    c.lineTo(wx + 54, FLOOR0);
    c.lineTo(wx + 54 + (wx < 240 ? 70 : -10), 222);
    c.lineTo(wx + (wx < 240 ? 10 : -70), 222);
    c.fill();
  }
  c.globalAlpha = 1;
  // 近景：左下沙發扶手、右下桌角（壓暗，做出景深）
  c.fillStyle = '#0b0a10';
  c.beginPath();
  c.moveTo(0, 232);
  c.lineTo(46, 226);
  c.lineTo(70, 244);
  c.lineTo(78, LH);
  c.lineTo(0, LH);
  c.fill();
  c.fillStyle = '#17131c';
  c.beginPath();
  c.moveTo(0, 236);
  c.lineTo(44, 230);
  c.lineTo(64, 246);
  c.lineTo(70, LH);
  c.lineTo(0, LH);
  c.fill();
  c.fillStyle = '#0b0a10';
  c.beginPath();
  c.moveTo(LW, 238);
  c.lineTo(424, 244);
  c.lineTo(410, LH);
  c.lineTo(LW, LH);
  c.fill();
  c.fillStyle = '#1c1512';
  c.beginPath();
  c.moveTo(LW, 242);
  c.lineTo(428, 247);
  c.lineTo(418, LH);
  c.lineTo(LW, LH);
  c.fill();
  return cv2;
}
/* ---------- 槍與手（槍口朝上的小圖，繪製時旋轉指向準心） ---------- */
function aBuildGuns() {
  const pal = PX.hexs([
    null,
    '#0b0a10',
    '#3a3e4c',
    '#6a7084',
    '#a8aec0',
    '#4a2e1c',
    '#7a4e2e',
    '#a8744a',
    '#16161c',
    '#e8e8f0',
    '#d8b050',
    '#fff0a0',
    '#c83a2a',
    '#5a4a48',
    '#9a8078',
    '#d8b8a8',
  ]);
  const { buf, sCaps, sEll, rectf, toCanvas, ell, line } = PX,
    mk = (w, h, fn) => {
      const b = buf(w, h);
      const tip = fn(b);
      return { c: toCanvas(b, pal), w, h, tipY: tip };
    };
  const hand = (b, x, y) => {
    sEll(b, x, y, 6.5, 5.5, 13);
    for (let i = 0; i < 4; i++) line(b, x - 5 + i * 3, y - 1, x - 5 + i * 3, y + 3, 1);
  };
  const arm = (b, x, y, h) => {
    sCaps(b, x, y, x + 4, h + 6, 7.5, 9.5, 2);
    rectf(b, x - 6, y + 1, 12, 2, 3);
  }; // 袖口
  AGUN.pistol = mk(48, 96, b => {
    arm(b, 26, 74, 96);
    sCaps(b, 24, 22, 24, 52, 4.6, 4.8, 2);
    rectf(b, 22, 16, 4, 4, 3);
    rectf(b, 23, 14, 2, 3, 4);
    sCaps(b, 25, 52, 27, 70, 4.6, 4.2, 5);
    hand(b, 26, 62);
    return 14;
  });
  AGUN.magnum = mk(48, 104, b => {
    arm(b, 26, 82, 104);
    sCaps(b, 24, 12, 24, 48, 3.6, 3.8, 2);
    rectf(b, 23, 8, 2, 5, 4);
    sEll(b, 24, 54, 8, 6.5, 2);
    for (let i = 0; i < 3; i++) line(b, 19 + i * 5, 49, 19 + i * 5, 59, 1);
    sCaps(b, 25, 60, 28, 78, 4.6, 4.2, 5);
    hand(b, 27, 70);
    return 8;
  });
  AGUN.smg = mk(56, 104, b => {
    arm(b, 32, 80, 104);
    sCaps(b, 28, 14, 28, 30, 2.4, 2.4, 2);
    sCaps(b, 28, 30, 28, 66, 6.2, 6.2, 2);
    rectf(b, 25, 34, 6, 3, 4);
    sCaps(b, 19, 46, 13, 70, 3.2, 3.2, 2);
    sCaps(b, 30, 64, 33, 78, 4.4, 4, 5);
    hand(b, 32, 72);
    hand(b, 17, 56);
    return 10;
  });
  AGUN.shotgun = mk(56, 120, b => {
    arm(b, 32, 96, 120);
    sCaps(b, 25, 6, 25, 64, 2.8, 2.8, 2);
    sCaps(b, 31, 6, 31, 64, 2.8, 2.8, 2);
    sCaps(b, 28, 38, 28, 58, 7, 7, 5);
    for (let i = 0; i < 4; i++) line(b, 22, 41 + i * 4, 34, 41 + i * 4, 1);
    sCaps(b, 28, 64, 28, 84, 6, 5.4, 2);
    sCaps(b, 30, 84, 34, 98, 5, 4.6, 5);
    hand(b, 33, 90);
    hand(b, 28, 50);
    return 2;
  });
}
function aDrawReset() {
  if (!ABGS[A.stageId]) ABGS[A.stageId] = aBuildBg(A.stageId);
  if (!AGUN.pistol) aBuildGuns();
  adx.clearRect(0, 0, LW, LH);
}
/* ---------- 會留在場上的貼花 ---------- */
function aDecalBlood(x, y, c, s) {
  if (y < FLOOR0) return;
  adx.globalAlpha = 0.75;
  ar(adx, x, y, s + 1 + ((Math.random() * 2) | 0), 1, c);
  adx.globalAlpha = 1;
}
function aDecalHole(x, y) {
  if (y >= FLOOR0) {
    A.parts.push({ x, y, vx: 0, vy: -30, g: 0, floorY: 999, life: 0.25, t: 0, c: '#8a7a6a', s: 2 });
    ar(adx, x - 1, y, 3, 1, '#150f0d');
    return;
  }
  ar(adx, x - 1, y - 1, 3, 3, '#0a0a10');
  ar(adx, x, y, 1, 1, '#000');
  ar(adx, x - 2, y, 1, 1, '#3a4058');
  ar(adx, x + 2, y - 1, 1, 1, '#3a4058');
  for (let i = 0; i < 4; i++)
    A.parts.push({
      x,
      y,
      vx: rand(-50, 50),
      vy: rand(-60, 10),
      g: 300,
      floorY: FLOOR0 + rand(0, 6),
      life: 0.5,
      t: 0,
      c: '#6a7090',
      s: 1,
    });
}
function aDecalCorpse(m) {
  m.stamped = true;
  const p = aProj(m.u, m.z),
    r = m.M.hw * p.s * 1.2;
  adx.globalAlpha = 0.6;
  adx.fillStyle = '#5a0a12';
  adx.beginPath();
  adx.ellipse(p.x, p.y, r, r * 0.24, 0, 0, 6.28);
  adx.fill();
  adx.globalAlpha = 1;
}
/* 轟碎：把當下那一格造型切成小方塊噴出去 */
const aPixCache = new Map();
function aGib(m) {
  const f = aFrame(m),
    q = aPos(m),
    s = q.s;
  let d = aPixCache.get(f);
  if (!d) {
    d = f.c.getContext('2d').getImageData(0, 0, f.w, f.h).data;
    aPixCache.set(f, d);
  }
  const step = f.w > 100 ? 6 : 4;
  for (let y = 0; y < f.h; y += step)
    for (let x = 0; x < f.w; x += step) {
      const i = (y * f.w + x) * 4;
      if (d[i + 3] < 128) continue;
      const dx = (x - f.ax) * s,
        dy = (y - f.ay) * s;
      A.parts.push({
        x: q.x + dx,
        y: q.y + dy,
        vx: dx * rand(2, 6) + rand(-40, 40),
        vy: dy * rand(0.5, 2) - rand(40, 170),
        g: 420,
        floorY: q.y + rand(-4, 8),
        life: rand(0.7, 1.4),
        t: 0,
        c: Math.random() < 0.3 ? '#b01018' : 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')',
        s: Math.max(1, Math.round(step * s * 0.5)),
        blood: Math.random() < 0.4,
        bounce: 1,
      });
    }
  adx.globalAlpha = 0.7;
  adx.fillStyle = '#6a0a12';
  adx.beginPath();
  adx.ellipse(q.x, q.y, m.M.hw * s * 1.6, m.M.hw * s * 0.4, 0, 0, 6.28);
  adx.fill();
  adx.globalAlpha = 1;
}

function aDrawEntrances() {
  const E = A.ent;
  // 門
  {
    const e = E.door,
      j = e.bang > 0 ? Math.round(rand(-1, 1)) : 0;
    if (e.open) {
      ar(ax, 209, 62, 46, 86, '#030306');
      ar(ax, 209, 62, 9, 86, '#241a20');
      ar(ax, 209, 62, 1, 86, '#4a3a30');
    } else {
      ar(ax, 209 + j, 62, 46, 86, '#3a2a26');
      for (let r = 0; r < 2; r++) {
        ar(ax, 214 + j, 68 + r * 42, 36, 34, '#2e201e');
        ar(ax, 214 + j, 68 + r * 42, 36, 1, '#4e3a32');
      }
      ar(ax, 247 + j, 106, 3, 5, '#b09050');
    }
  }
  // 窗
  for (const k of ['winL', 'winR']) {
    const e = E[k],
      wx = k === 'winL' ? 96 : 322;
    if (!e.broken || A.stage.ents.indexOf(k) < 0) continue;
    ar(ax, wx, 58, 54, 56, '#05070c');
    ax.fillStyle = '#7fa8d8';
    for (const [x0, y0, x1, y1, x2, y2] of [
      [0, 0, 14, 0, 0, 16],
      [54, 0, 40, 0, 54, 12],
      [0, 56, 0, 42, 10, 56],
      [54, 56, 54, 44, 42, 56],
      [20, 0, 30, 0, 24, 9],
    ]) {
      ax.beginPath();
      ax.moveTo(wx + x0, 58 + y0);
      ax.lineTo(wx + x1, 58 + y1);
      ax.lineTo(wx + x2, 58 + y2);
      ax.fill();
    }
  }
  // 通風口
  if (A.stage.ents.indexOf('vent') >= 0) {
    const e = E.vent;
    if (e.open) ar(ax, 285, 132, 24, 13, '#030306');
    else for (let i = 0; i < 5; i++) ar(ax, 287 + i * 5, 133, 2, 11, '#14161e');
  }
  if (A.mode === 'house') houseDrawEnts();
}
function aCloakSeen(m) {
  const q = aPos(m),
    mo = aMouse();
  return m.flash > 0 || Math.hypot(mo.x - q.x, mo.y - (q.y - m.M.h * q.s * 0.5)) < 70;
}
function aDrawMon(m) {
  const f = aFrame(m),
    q = aPos(m),
    s = q.s,
    w = Math.round(f.w * s),
    h = Math.round(f.h * s),
    fy = aProj(m.u, m.z).y;
  let al = 1;
  if (m.st === 'enter' && !m.M.part) al = clamp(1 - m.t / m.t0 + 0.25, 0, 1);
  if (m.st === 'flee') al = clamp(m.z * 4, 0, 0.7);
  if (m.st === 'dead') {
    if (m.gib || m.gone) return;
    al = clamp(((m.M.part ? 1.4 : 3.2) - m.t) / 0.8, 0, 1);
  }
  if (m.elite === 'cloaked' && m.st !== 'dead' && !aCloakSeen(m)) al *= 0.08;
  const sh = m.st === 'c_wind' || m.st === 'b_wind' || (m.kind === 'tentacle' && m.st === 'windup') ? Math.round(rand(-1, 1)) : 0;
  if (!q.flip && m.kind !== 'core' && m.st !== 'wallup') {
    ax.globalAlpha = 0.35 * al;
    ax.fillStyle = '#000';
    ax.beginPath();
    ax.ellipse(q.x, fy, m.M.hw * s * 1.1, m.M.hw * s * 0.26, 0, 0, 6.28);
    ax.fill();
  }
  ax.globalAlpha = al;
  const img = m.flash > 0 ? f.f : f.c,
    hid = m.st === 'hide' || m.st === 'peek';
  if (q.flip) {
    ax.save();
    ax.translate(Math.round(q.x), Math.round(q.y));
    ax.scale(1, -1);
    ax.drawImage(img, Math.round(-f.ax * s), Math.round(-f.ay * s), w, h);
    ax.restore();
  } else {
    if (hid) {
      ax.save();
      ax.beginPath();
      ax.rect(0, 0, LW, fy + 1);
      ax.clip();
    } // 躲在掩體後：腳不要穿出地板
    ax.drawImage(img, Math.round(q.x - f.ax * s) + sh, Math.round(q.y - f.ay * s), w, h);
    if (m.slow > 0.3 && m.st !== 'dead') {
      ax.globalAlpha = 0.25;
      ax.drawImage(f.f, Math.round(q.x - f.ax * s), Math.round(q.y - f.ay * s), w, h);
    }
    if (hid) ax.restore();
  }
  ax.globalAlpha = 1;
  if (m.st === 'dead' || (m.elite === 'cloaked' && al < 0.5)) return;
  const topY = q.flip ? q.y + m.M.h * s + 6 : m.kind === 'core' ? q.y - 84 : q.y - m.M.h * s - 8;
  // 蓄力警示
  if (
    m.st === 'windup' ||
    m.st === 'c_wind' ||
    m.st === 'leap' ||
    m.st === 'lwind' ||
    m.st === 'b_wind' ||
    m.st === 'drop' ||
    (m.st === 'peek' && m.t > 0.55) ||
    (m.kind === 'spike' && m.g > 0.55)
  ) {
    ar(ax, q.x - 1, topY - 6, 3, 5, '#ff3030');
    ar(ax, q.x - 1, topY, 3, 2, '#ff3030');
  }
  if ((m.kind === 'brute' || m.elite || m.kind === 'tentacle') && m.hp < m.maxHp) {
    ar(ax, q.x - 14, topY + (q.flip ? 4 : 4), 28, 2, '#300');
    ar(ax, q.x - 14, topY + 4, 28 * clamp(m.hp / m.maxHp, 0, 1), 2, m.kind === 'tentacle' ? '#dc8ea0' : '#e23');
  }
  if (m.leader) {
    ar(ax, q.x - 5, topY - 13, 11, 3, '#ffd23a');
    for (const dx of [-5, 0, 5]) ar(ax, q.x + dx, topY - 17, 2, 4, '#ffd23a');
    ar(ax, q.x - 18, topY + 4, 36, 3, '#300');
    ar(ax, q.x - 18, topY + 4, 36 * clamp(m.hp / m.maxHp, 0, 1), 3, '#ffd23a');
  } // 首領：皇冠與血條
  if (m.elite) {
    const c = { armored: '#9aa4b4', frenzy: '#ff5030', cloaked: '#a080ff' }[m.elite];
    ar(ax, q.x - 3, topY - 12, 7, 1, c);
    ar(ax, q.x - 1, topY - 14, 3, 5, c);
    ar(ax, q.x - 3, topY - 10, 2, 2, c);
    ar(ax, q.x + 2, topY - 10, 2, 2, c);
  } // 菁英標記（小星）
}
function aDrawProp(p) {
  if (p.kind === 'exit') {
    if (p.dead) return;
    const k = p.hp / p.maxHp,
      j = p.flash > 0 ? 1 : 0; // 封住門的木板：越打越少
    for (let i = 0; i < 6; i++) {
      if (i / 6 >= k + 0.05) continue;
      const yy = 66 + i * 14 + (i % 2) * 2;
      ar(ax, 203 + j, yy, 58, 9, '#0b0a10');
      ar(ax, 204 + j, yy + 1, 56, 7, p.flash > 0 ? '#fff' : i % 2 ? '#7a5a3c' : '#6a4c32');
      ar(ax, 204 + j, yy + 1, 56, 1, '#a8845a');
      ar(ax, 207 + j, yy + 4, 2, 2, '#2a2018');
      ar(ax, 255 + j, yy + 4, 2, 2, '#2a2018');
    }
    ar(ax, 214, 56, 36, 3, '#221a10');
    ar(ax, 214, 56, 36 * k, 3, '#ffd24a');
    return;
  }
  const q = aProj(p.u, p.z),
    F = ASPR.prop[p.kind],
    f = F[p.dead && F.length > 1 ? 1 : 0],
    s = q.s;
  if (p.dead && F.length < 2) return;
  ax.globalAlpha = 0.3;
  ax.fillStyle = '#000';
  ax.beginPath();
  ax.ellipse(q.x, q.y, p.P.hw * s * 1.1, p.P.hw * s * 0.22, 0, 0, 6.28);
  ax.fill();
  ax.globalAlpha = 1;
  if (!f.f) f.f = PX.flashOf(f.c);
  ax.drawImage(
    p.flash > 0 && !p.dead ? f.f : f.c,
    Math.round(q.x - f.ax * s),
    Math.round(q.y - f.ay * s),
    Math.round(f.w * s),
    Math.round(f.h * s),
  );
  if (!p.dead && (p.kind === 'gen' || p.kind === 'crate' || (p.kind === 'cover' && p.hp < p.maxHp))) {
    const yy = q.y - p.P.h * s - 6;
    ar(ax, q.x - 12, yy, 24, 2, '#221a10');
    ar(
      ax,
      q.x - 12,
      yy,
      24 * clamp(p.hp / p.maxHp, 0, 1),
      2,
      p.kind === 'gen' ? '#7fe0c0' : p.kind === 'crate' ? '#ffd24a' : '#a8845a',
    );
  }
  if (!p.dead && p.kind === 'crate') {
    const a = 0.5 + Math.sin(A.t * 5 + p.u * 9) * 0.3;
    ax.globalAlpha = a;
    ar(ax, q.x - 1, q.y - p.P.h * s - 16, 3, 6, '#ffd24a');
    ar(ax, q.x - 1, q.y - p.P.h * s - 8, 3, 2, '#ffd24a');
    ax.globalAlpha = 1;
  }
}
function aDrawLights() {
  const d = lerp(0.34, 0.9, A.darkK),
    mo = aMouse();
  alx.globalCompositeOperation = 'source-over';
  alx.clearRect(0, 0, 120, 68);
  alx.fillStyle = 'rgba(4,6,18,' + d + ')';
  alx.fillRect(0, 0, 120, 68);
  alx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r, a) => {
    const g = alx.createRadialGradient(x / 4, y / 4, 0, x / 4, y / 4, r / 4);
    g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
    g.addColorStop(0.45, 'rgba(0,0,0,' + a + ')');
    g.addColorStop(0.46, 'rgba(0,0,0,' + a * 0.6 + ')');
    g.addColorStop(0.72, 'rgba(0,0,0,' + a * 0.6 + ')');
    g.addColorStop(0.73, 'rgba(0,0,0,' + a * 0.28 + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    alx.fillStyle = g;
    alx.beginPath();
    alx.arc(x / 4, y / 4, r / 4, 0, 6.28);
    alx.fill();
  };
  if (A.darkK < 0.98 && !(A.stage.dark > 0.5))
    punch(432, 96, 150, (1 - A.darkK) * 0.9); // 檯燈
  else punch(432, 90, 46, 0.6); // 蠟燭
  if (A.hive && A.hive.hp > 0) punch(232, 100, A.hive.stun > 0 ? 110 : 70, A.hive.stun > 0 ? 0.9 : 0.5);
  punch(123, 150, 70, 0.4);
  punch(349, 150, 70, 0.4); // 月光
  punch(mo.x, mo.y, lerp(46, 74, A.darkK), lerp(0.3, 0.95, A.darkK)); // 手電筒（跟著準心）
  for (const f of A.fires) {
    const p = aProj(f.u, f.z);
    punch(p.x, p.y - 10, 90, 0.9);
  }
  if (A.muzzle > 0) {
    alx.fillStyle = 'rgba(0,0,0,' + Math.min(0.85, A.muzzle * 16) + ')';
    alx.fillRect(0, 0, 120, 68);
  } // 槍口火光照亮整個房間
  ax.drawImage(ALM, 0, 0, LW, LH);
  if (A.muzzle > 0) {
    ax.fillStyle = 'rgba(255,220,150,' + A.muzzle * 2.2 + ')';
    ax.fillRect(0, 0, LW, LH);
  }
}
function aDrawGun() {
  const g = AGUN[A.weapon],
    mo = aMouse(),
    px = 372,
    py = LH + 66,
    rel = A.reloading > 0,
    GS = 1.5;
  let ang = Math.atan2(mo.y - py, mo.x - px) + Math.PI / 2;
  ang = clamp(ang, -0.9, 0.9);
  const dip = rel ? Math.sin(clamp(1 - A.reloading / A.reloadDur, 0, 1) * Math.PI) * 26 : 0;
  ax.save();
  ax.globalAlpha = mo.y > 170 && Math.abs(mo.x - px + (LH - mo.y) * 0.3) < 90 ? 0.4 : 1; // 準心靠近槍的位置時讓槍變透明，不擋目標
  ax.translate(px + Math.sin(A.t * 1.7) * 1.5, py + dip + Math.cos(A.t * 2.1) + A.recoil * 7);
  ax.rotate(ang + A.recoil * 0.05);
  ax.scale(GS, GS);
  ax.drawImage(g.c, -g.w / 2, -g.h - 14);
  if (A.muzzle > 0.02) {
    const ty = -g.h - 14 + g.tipY,
      r = 6 + A.recoil * 5;
    ax.fillStyle = '#fff6c0';
    ax.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + A.t * 40,
        rr = i % 2 ? r * 0.4 : r * (1 + Math.random() * 0.5);
      ax.lineTo(Math.cos(a) * rr, ty - 3 + Math.sin(a) * rr);
    }
    ax.fill();
    ax.fillStyle = '#ffb040';
    ax.beginPath();
    ax.arc(0, ty - 3, r * 0.42, 0, 6.28);
    ax.fill();
  }
  ax.restore();
}
function arenaRender() {
  ax.setTransform(1, 0, 0, 1, 0, 0);
  ax.globalAlpha = 1;
  ax.drawImage(ABGS[A.stageId], 0, 0);
  aDrawEntrances();
  for (const m of A.mons) if (m.kind === 'core') aDrawMon(m); // 巢母之眼長在後牆上，最先畫
  ax.drawImage(ADEC, 0, 0);
  for (const b of A.breaks) {
    if (b.broken) {
      ar(ax, b.x, b.y, b.w, b.h, '#07080c');
      ar(ax, b.x + 2, b.y + b.h - 4, b.w - 4, 2, '#3a3040');
      ar(ax, b.x + 3, b.y + 3, 3, 2, '#6a5a40');
      ar(ax, b.x + b.w - 6, b.y + 6, 3, 2, '#6a5a40');
    } else if (Math.sin(A.t * 1.3 + b.x) > 0.93) {
      ar(ax, b.x + b.w - 4, b.y + 2, 1, 3, '#fff');
      ar(ax, b.x + b.w - 5, b.y + 3, 3, 1, '#fff');
    }
  } // 沒打破的偶爾閃一下，提示可以打
  // 火
  for (const f of A.fires) {
    const p = aProj(f.u, f.z),
      hw = AR.molotov.ru * lerp(150, 214, f.z),
      a = clamp(f.t / 0.6, 0, 1);
    ax.fillStyle = 'rgba(255,120,30,0.22)';
    ax.beginPath();
    ax.ellipse(p.x, p.y, hw * 1.05, AR.molotov.rz * (FLOOR1 - FLOOR0) * 0.9, 0, 0, 6.28);
    ax.fill();
    for (let i = 0; i < 26; i++) {
      const fx = p.x - hw + ((i + 0.5) * hw * 2) / 26,
        dz = Math.sin(i * 2.3) * AR.molotov.rz * (FLOOR1 - FLOOR0) * 0.7,
        h = (12 + Math.sin(A.t * 14 + i * 1.9) * 6 + Math.sin(A.t * 7 + i) * 4) * p.s * a,
        w = Math.max(2, Math.round(3 * p.s));
      ar(ax, fx - w / 2, p.y + dz - h, w, h, '#ff6a1e');
      ar(ax, fx - w / 4, p.y + dz - h * 0.6, Math.max(1, w / 2), h * 0.6, '#ffd85a');
    }
  }
  // 怪物：遠的先畫
  const list = [];
  for (const m of A.mons)
    if (m.kind !== 'core') list.push({ k: m.st === 'ceil' || m.st === 'drop' || m.st === 'cfall' ? 2 + m.c : m.z, m });
  for (const p of A.props) list.push({ k: p.z, p });
  list.sort((a, b) => a.k - b.k);
  for (const e of list)
    if (e.p) aDrawProp(e.p);
    else aDrawMon(e.m);
  // 飛行物
  for (const b of A.birds) {
    const up = Math.sin(b.t * 18) > 0,
      d = b.vx > 0 ? 1 : -1,
      B = (x, y, w, h, c) => ar(ax, b.x + x * 1.5, b.y + y * 1.5, w * 1.5, h * 1.5, c); // 烏鴉：兩格拍翅，帶一圈淡淡的亮邊比較好認
    ax.globalAlpha = 0.25 + Math.sin(A.t * 10) * 0.1;
    ax.strokeStyle = '#9cff7a';
    ax.lineWidth = 1;
    ax.beginPath();
    ax.arc(b.x, b.y, 13, 0, 6.28);
    ax.stroke();
    ax.globalAlpha = 1;
    B(-4, -2, 8, 4, '#0b0a10');
    B(-3, -1, 6, 2, '#3a3a4e');
    B(d > 0 ? 3 : -6, -2, 3, 2, '#0b0a10');
    B(d > 0 ? 6 : -8, -1, 2, 1, '#d8a850');
    B(d > 0 ? 4 : -5, -2, 1, 1, '#ff3030');
    if (up) {
      B(-6, -6, 5, 4, '#0b0a10');
      B(1, -6, 5, 4, '#0b0a10');
      B(-5, -5, 3, 2, '#50506a');
      B(2, -5, 3, 2, '#50506a');
    } else {
      B(-7, 0, 5, 4, '#0b0a10');
      B(2, 0, 5, 4, '#0b0a10');
      B(-6, 1, 3, 2, '#50506a');
      B(3, 1, 3, 2, '#50506a');
    }
  }
  for (const q of A.parts) {
    ax.globalAlpha = clamp((q.life - q.t) / 0.2, 0, 1);
    ar(ax, q.x, q.y, q.s, q.s, q.c);
  }
  ax.globalAlpha = 1;
  for (const f of A.fx) {
    const k = f.t / f.life;
    if (f.kind === 'ring') {
      ax.strokeStyle = 'rgba(255,220,150,' + (1 - k) + ')';
      ax.lineWidth = 1;
      ax.beginPath();
      ax.arc(f.x, f.y, lerp(8, f.r, k), 0, 6.28);
      ax.stroke();
    } else if (f.kind === 'boom') {
      ax.fillStyle = 'rgba(255,' + ((200 - k * 120) | 0) + ',80,' + (1 - k) * 0.8 + ')';
      ax.beginPath();
      ax.arc(f.x, f.y, f.r * (0.3 + k * 0.7), 0, 6.28);
      ax.fill();
    } else if (f.kind === 'pop') {
      ax.strokeStyle = f.c;
      ax.globalAlpha = 1 - k;
      ax.lineWidth = 2;
      ax.beginPath();
      ax.arc(f.x, f.y, f.r * k, 0, 6.28);
      ax.stroke();
      ax.globalAlpha = 1;
    } else if (f.kind === 'shove') {
      ax.strokeStyle = 'rgba(255,255,255,' + (1 - k) * 0.8 + ')';
      ax.lineWidth = 5 * (1 - k) + 1;
      ax.beginPath();
      ax.arc(240, 330, lerp(90, 210, k), -2.5, -0.64);
      ax.stroke();
    }
  }
  if (A.mode === 'house') houseDrawWorld();
  aDrawLights();
  if (A.phase === 'wave' || A.phase === 'perk' || A.phase === 'clear') aDrawGun();
  // 飛行物畫在槍和光影之上，並有一圈收縮的警示圈，才看得清楚
  for (const pr of A.projs) {
    if (pr.t < 0) continue;
    const pp = aProjPos(pr),
      r = pp.r;
    {
      const k = pp.k,
        wr = r + lerp(26, 3, k);
      ax.strokeStyle = k > 0.7 && Math.sin(A.t * 30) > 0 ? '#fff' : '#ff3030';
      ax.lineWidth = k > 0.7 ? 2 : 1;
      ax.beginPath();
      ax.arc(pp.x, pp.y, wr, 0, 6.28);
      ax.stroke();
    }
    if (pr.kind === 'spike') {
      const a = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
      ax.save();
      ax.translate(pp.x, pp.y);
      ax.rotate(a);
      ax.fillStyle = '#0b0a10';
      ax.fillRect(-r * 2.4 - 1, -r * 0.5 - 1, r * 4.8 + 2, r + 2);
      ax.fillStyle = '#f6ece0';
      ax.fillRect(-r * 2.4, -r * 0.5, r * 4.8, r);
      ax.fillStyle = '#40e0ff';
      ax.fillRect(r * 1.6, -r * 0.5, r * 0.8, r);
      ax.restore();
    } else if (pr.kind === 'acid') {
      ax.strokeStyle = 'rgba(210,255,106,' + (0.35 + Math.sin(A.t * 18) * 0.25) + ')';
      ax.lineWidth = 2;
      ax.beginPath();
      ax.arc(pp.x, pp.y, r + 4, 0, 6.28);
      ax.stroke();
      ar(ax, pp.x - 1, pp.y + r + 2, 2, 3, '#7ac030'); // 外圈閃爍，比較容易注意到
      ax.fillStyle = '#0c1408';
      ax.beginPath();
      ax.arc(pp.x, pp.y, r + 1, 0, 6.28);
      ax.fill();
      ax.fillStyle = '#7ac030';
      ax.beginPath();
      ax.arc(pp.x, pp.y, r, 0, 6.28);
      ax.fill();
      ax.fillStyle = '#d2ff6a';
      ax.beginPath();
      ax.arc(pp.x - r * 0.3, pp.y - r * 0.3, r * 0.4, 0, 6.28);
      ax.fill();
    } else {
      ax.save();
      ax.translate(pp.x, pp.y);
      ax.rotate(pr.rot + pr.t * 5);
      ax.fillStyle = '#0b0a10';
      ax.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
      ax.fillStyle = '#5a4a40';
      ax.fillRect(-r, -r, r * 2, r * 2);
      ax.fillStyle = '#7a6a58';
      ax.fillRect(-r, -r, r * 1.2, r * 0.8);
      ax.restore();
    }
  }
  // 全螢幕：受傷紅框、酸液
  if (A.hurtFlash > 0) {
    const a = A.hurtFlash * 0.6;
    for (let i = 0; i < 10; i++) {
      ax.fillStyle = 'rgba(200,0,10,' + a * (1 - i / 10) + ')';
      ax.fillRect(i * 3, i * 2, LW - i * 6, 2);
      ax.fillRect(i * 3, LH - 2 - i * 2, LW - i * 6, 2);
      ax.fillRect(i * 3, i * 2, 3, LH - i * 4);
      ax.fillRect(LW - 3 - i * 3, i * 2, 3, LH - i * 4);
    }
  }
  if (A.acid > 0) {
    const a = clamp(A.acid / 0.8, 0, 1) * 0.7;
    ax.fillStyle = 'rgba(122,192,48,' + a + ')';
    for (let i = 0; i < 22; i++) {
      const x = (i * 137) % LW,
        y = (i * 89) % 200,
        r = 10 + ((i * 7) % 22);
      ax.beginPath();
      ax.arc(x, y + (2.6 - A.acid) * 14, r, 0, 6.28);
      ax.fill();
      ax.fillRect(x - 2, y, 4, r + 30 + (2.6 - A.acid) * 24);
    }
  }
  // 貼到主畫布
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  const sh = A.shake * 5;
  ctx.drawImage(ARC, Math.round(rand(-sh, sh)), Math.round(rand(-sh, sh)), W, H);
  aDrawHUD();
}
/* ---------- 原解析度的介面（每一塊一個函式，aDrawHUD 依序呼叫） ---------- */
/* 飄在怪身上的傷害數字、得分、提示 */
function aDrawFloatTexts() {
  ctx.textAlign = 'left';
  for (const t of A.texts) {
    const k = t.t / t.life;
    ctx.globalAlpha = 1 - k * k;
    ctx.font = 'bold ' + (t.big ? 20 : 15) + 'px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    ctx.fillText(t.text, t.x * 2 + 2, t.y * 2 - k * 30 + 2);
    ctx.fillStyle = t.c;
    ctx.fillText(t.text, t.x * 2, t.y * 2 - k * 30);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
/* 上方：心、波次與目標、分數與連殺 */
function aDrawStatus() {
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k < A.hearts ? '#ff2d3d' : '#3a0d12';
    heart(26 + k * 26, 20, 8);
  }
  if (A.mode === 'house') houseHUD();
  const W0 = A.enc.waves[A.wave],
    left = A.queue.length + aFoes().length,
    o = A.mode === 'house' ? null : A.obj;
  ctx.font = '16px monospace';
  ctx.fillStyle = '#cde';
  ctx.textAlign = 'center';
  ctx.fillText(
    (A.mode === 'route' ? A.stage.name + ' · ' : '') +
      W0.name +
      (A.phase === 'wave' && !A.hive && !(o && o.done !== undefined) && A.mode !== 'house' ? '　剩 ' + left : ''),
    480,
    28,
  );
  if (o) {
    ctx.font = '14px monospace';
    ctx.fillStyle = o.kind === 'guard' && o.failed ? '#ff5040' : '#ffd24a';
    ctx.fillText(
      o.kind === 'search'
        ? '目標：打開物資箱 ' + o.found + '/' + o.need
        : o.kind === 'survive'
          ? o.done
            ? '撐過去了'
            : '目標：撐住 ' + Math.ceil(o.t) + ' 秒（不用殺光）'
          : o.kind === 'breakout'
            ? o.done
              ? '出口打開了'
              : '目標：打爛門上的木板 ' + Math.ceil((o.exit.hp / o.exit.maxHp) * 100) + '%（不用殺光）'
            : o.kind === 'hunt'
              ? o.done
                ? '首領已死'
                : o.leader
                  ? '目標：殺掉戴皇冠的首領（不用殺光）'
                  : '首領還沒出現…'
              : o.failed
                ? '發電機已毀（沒有獎勵）'
                : '目標：保護發電機 ' + Math.max(0, Math.ceil(o.gen.hp)) + '/' + o.gen.maxHp,
      480,
      48,
    );
  }
  if (A.mode === 'route') {
    ctx.textAlign = 'left';
    ctx.font = '14px monospace';
    ctx.fillStyle = '#ffd24a';
    ctx.fillText('零件 ' + Math.floor(A.scrap), 200, 26);
    ctx.textAlign = 'center';
  }
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = '#fff';
  ctx.fillText('' + A.score, W - 20, 30);
  if (A.combo > 1) {
    ctx.font = 'bold ' + (18 + Math.min(A.combo, 12)) + 'px monospace';
    ctx.fillStyle = A.combo >= 10 ? '#ff5030' : '#ffd24a';
    ctx.fillText('×' + A.combo + ' 連殺', W - 20, 60);
    rect(W - 140, 66, 120 * clamp(A.comboT / 2.6, 0, 1), 3, '#ffd24a');
  }
}
/* BOSS 血條與當下的提示 */
function aDrawBossBars() {
  const boss = A.mons.find(m => m.kind === 'boss' && m.st !== 'dead');
  if (A.hive && A.hive.hp > 0) {
    const h = A.hive;
    rect(280, 58, 400, 14, '#200');
    rect(280, 58, (400 * h.hp) / h.maxHp, 14, h.stun > 0 ? '#ffd23a' : '#a4506a');
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(280, 58, 400, 14);
    ctx.textAlign = 'center';
    ctx.font = '12px monospace';
    ctx.fillStyle = h.stun > 0 ? '#000' : '#fff';
    ctx.fillText(
      h.stun > 0
        ? '巢母 — 眼睛睜開了！射眼睛 ' + h.stun.toFixed(1) + 's'
        : '巢母 — 打觸手和尖刺都會扣血；再打斷 ' + (AR.hive.stunEvery - (h.tk % AR.hive.stunEvery)) + ' 根觸手逼牠睜眼',
      480,
      69,
    );
  }
  if (boss) {
    rect(280, 44, 400, 14, '#200');
    rect(280, 44, (400 * boss.hp) / boss.maxHp, 14, '#cc1818');
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(280, 44, 400, 14);
    ctx.textAlign = 'center';
    ctx.font = '12px monospace';
    ctx.fillStyle = '#fff';
    ctx.fillText(
      '巨口' +
        (boss.st === 'b_roar' || boss.st === 'b_stag'
          ? ' — 弱點外露！射發光的核心'
          : boss.st === 'b_wind'
            ? ' — 蓄力中，重擊打斷'
            : ''),
      480,
      55,
    );
  }
}
/* 下方：武器格、推擊冷卻、汽油彈 */
function aDrawActionBar() {
  // 武器格
  ctx.textAlign = 'left';
  A.owned.forEach((k, i) => {
    const x = 10 + i * 120,
      cur = k === A.weapon,
      w = aWdef(k),
      s = A.ws[k];
    ctx.fillStyle = cur ? 'rgba(28,32,48,0.92)' : 'rgba(10,13,20,0.8)';
    ctx.fillRect(x, 486, 116, 46);
    ctx.strokeStyle = cur ? '#ffd24a' : '#556';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 486, 116, 46);
    ctx.fillStyle = cur ? '#fff' : '#99a';
    ctx.font = '13px monospace';
    ctx.fillText(i + 1 + ' ' + w.name, x + 8, 504);
    ctx.fillStyle = s.mag === 0 ? '#ff5040' : cur ? '#ffd24a' : '#99a';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(s.mag + '/' + (s.reserve < 0 ? '∞' : s.reserve), x + 8, 524);
  });
  ctx.font = '13px monospace';
  const sk = 1 - A.shoveCd / A.shoveCdMax,
    hx = A.mode === 'house' ? W - 470 : W - 250;
  ctx.fillStyle = sk >= 1 ? '#cfe' : '#667';
  ctx.fillText('F/右鍵 推擊', hx, 504);
  rect(hx + 100, 497, 60, 6, '#1a1e2a');
  rect(hx + 100, 497, 60 * sk, 6, sk >= 1 ? '#7fe0c0' : '#4a6a80');
  if (A.mode === 'house') {
    ctx.fillStyle = A.molotov > 0 ? '#ff9040' : '#566';
    ctx.fillText('G 汽油彈 ×' + A.molotov, hx, 524);
  }
  if (A.mode !== 'house') {
    ctx.fillStyle = A.molotov > 0 ? '#ff9040' : '#566';
    ctx.fillText('G 汽油彈 ×' + A.molotov, W - 250, 524);
    ctx.fillStyle = '#667';
    ctx.fillText('R 裝填　B 標記', W - 130, 524);
  }
}
/* 新一波開始時的橫幅 */
function aDrawWaveBanner() {
  if (A.bannerT > 0 && A.phase === 'wave') {
    const a = clamp(A.bannerT / 0.4, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 110, W, 70);
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 36px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(A.banner, 480, 157);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';
}
/* 三選一的卡片 */
function aDrawPerkCards() {
  if (A.phase === 'perk') {
    ctx.fillStyle = 'rgba(0,0,8,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('清場！選一樣', 480, 120);
    ctx.fillStyle = '#9aa';
    ctx.font = '14px monospace';
    ctx.fillText('點卡片，或按 1 / 2 / 3', 480, 146);
    aPerkRects().forEach((r, i) => {
      const P = AR.perks[r.k],
        hov = inBox(G.mouse.x, G.mouse.y, r);
      ctx.fillStyle = hov ? '#222a3e' : '#161a26';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = P.weapon ? '#ff7050' : hov ? '#ffd24a' : '#667';
      ctx.lineWidth = 3;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = P.weapon ? '#ff9070' : '#fff';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(P.name, r.x + r.w / 2, r.y + 44);
      ctx.fillStyle = '#667';
      ctx.font = '12px monospace';
      ctx.fillText(P.weapon ? '新武器' : '強化', r.x + r.w / 2, r.y + 66);
      ctx.fillStyle = '#cde';
      ctx.font = '14px monospace';
      ctx.textAlign = 'left';
      wrapText(P.desc, r.x + 16, r.y + 100, r.w - 32, 22);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#889';
      ctx.fillText('[' + (i + 1) + ']', r.x + r.w / 2, r.y + r.h - 14);
    });
    ctx.textAlign = 'left';
  }
}
/* 死亡 / 通關畫面與本局統計 */
function aDrawEndScreen() {
  if (A.phase === 'dead' || A.phase === 'win') {
    const win = A.phase === 'win';
    ctx.fillStyle = win ? 'rgba(10,20,10,0.8)' : 'rgba(40,0,0,0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 54px monospace';
    ctx.fillText(win ? (A.mode === 'route' ? '抵達撤離點' : '守住了') : 'YOU DIED', 480, 170);
    ctx.font = '20px monospace';
    ctx.fillStyle = '#ffe8c0';
    ctx.fillText(
      '分數 ' +
        A.score +
        ' · 擊殺 ' +
        A.kills +
        ' · 最高連殺 ' +
        A.bestCombo +
        (win
          ? ' · 剩 ' + A.hearts + ' 心'
          : ' · 倒在' + (A.mode === 'route' ? A.stage.name + '的' : '') + A.enc.waves[A.wave].name),
      480,
      220,
    );
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(
      A.mode === 'route' ? '完成節點 ' + A.cleared + ' · 最佳 ' + (META.bestRoute || 0) : '最佳分數 ' + (META.bestArena || 0),
      480,
      254,
    );
    const S = TL.log ? TL.summary() : null;
    if (S) {
      ctx.font = '14px monospace';
      ctx.fillStyle = '#cde';
      let y = 292;
      for (const k of AR.weaponOrder) {
        const w = S.weapons[k];
        if (!w || !w.shots) continue;
        ctx.fillText(
          AR.weapons[k].name +
            '：' +
            w.shots +
            ' 發 · 命中 ' +
            Math.round(w.accuracy * 100) +
            '% · 爆頭 ' +
            Math.round(w.critRate * 100) +
            '% · 擊殺 ' +
            w.kills,
          480,
          y,
        );
        y += 22;
      }
    }
    btn([380, 400, 200, 36], '下載遊玩紀錄 (L)', false);
    ctx.textAlign = 'center';
    ctx.fillStyle = Math.sin(Date.now() / 300) > 0 ? '#ffd24a' : '#996';
    ctx.font = '18px monospace';
    if (A.endT > 0.8) ctx.fillText('點其他地方回標題', 480, 470);
    ctx.textAlign = 'left';
  }
}
/* 準心：依準心下的東西變色 */
function aDrawCrosshair() {
  // 準心
  if (A.phase === 'wave') {
    const x = G.mouse.x,
      y = G.mouse.y,
      w = AR.weapons[A.weapon],
      k = A.recoil * 6 + A.heat * (w.heat || 0) * 2,
      mo = aMouse();
    // 準心顏色：壓在可打的東西上＝紅，爆頭/弱點＝金，否則白。外加黑邊，在白色的怪身上也看得見
    let col = '#fff';
    for (const pr of A.projs)
      if (!pr.dead && pr.t >= 0) {
        const pp = aProjPos(pr);
        if (Math.hypot(mo.x - pp.x, mo.y - pp.y) <= pp.r + 8) col = '#7fe0c0';
      }
    if (col === '#fff') {
      const L = aAlive().sort((a, b) => b.z - a.z);
      for (const m of L) {
        const ht = aHitTest(m, mo.x, mo.y, 0, w.pierce);
        if (ht) {
          col = ht.crit ? '#ffd24a' : '#ff4040';
          break;
        }
      }
    }
    const lines = () => {
      ctx.beginPath();
      ctx.moveTo(x - 18 - k, y);
      ctx.lineTo(x - 6 - k, y);
      ctx.moveTo(x + 6 + k, y);
      ctx.lineTo(x + 18 + k, y);
      ctx.moveTo(x, y - 18 - k);
      ctx.lineTo(x, y - 6 - k);
      ctx.moveTo(x, y + 6 + k);
      ctx.lineTo(x, y + 18 + k);
      ctx.stroke();
    };
    if (w.radius) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, w.radius * 2, 0, 6.28);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, w.radius * 2, 0, 6.28);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 6;
    lines();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    lines();
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = col;
    ctx.fillRect(x - 2, y - 2, 4, 4);
    if (A.reloading > 0) {
      const kk = 1 - A.reloading / A.reloadDur;
      rect(x - 30, y + 26, 60, 6, '#11141c');
      rect(x - 30, y + 26, 60 * kk, 6, '#7fe0c0');
    }
  } else drawCross();
}
function aDrawHUD() {
  aDrawFloatTexts();
  aDrawStatus();
  aDrawBossBars();
  aDrawActionBar();
  aDrawWaveBanner();
  aDrawPerkCards();
  aDrawEndScreen();
  aDrawCrosshair();
}
