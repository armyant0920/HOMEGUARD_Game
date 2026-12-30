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
  AGUN.nailgun = mk(56, 104, b => {
    arm(b, 32, 80, 104);
    sCaps(b, 28, 20, 28, 34, 2, 2, 4); // 細細的槍口
    sCaps(b, 28, 32, 28, 64, 7, 7, 10); // 黃色的機身
    rectf(b, 23, 38, 10, 3, 1);
    rectf(b, 24, 46, 8, 12, 2); // 釘匣
    for (let i = 0; i < 4; i++) rectf(b, 25, 47 + i * 3, 6, 1, 4);
    sCaps(b, 30, 64, 33, 78, 4.4, 4, 5);
    hand(b, 32, 72);
    return 16;
  });
  AGUN.launcher = mk(56, 112, b => {
    arm(b, 32, 88, 112);
    sCaps(b, 28, 12, 28, 56, 7.5, 7.5, 2); // 粗短的炮管
    sCaps(b, 28, 12, 28, 18, 6, 6, 8);
    rectf(b, 21, 30, 14, 3, 4);
    rectf(b, 21, 44, 14, 3, 4);
    sCaps(b, 28, 56, 28, 70, 5.5, 5, 13); // 轉輪
    sCaps(b, 30, 70, 33, 86, 4.4, 4, 5);
    hand(b, 32, 80);
    hand(b, 18, 60);
    return 8;
  });
  AGUN.arc = mk(56, 104, b => {
    arm(b, 32, 80, 104);
    rectf(b, 26, 14, 1, 14, 9); // 兩根電極
    rectf(b, 30, 14, 1, 14, 9);
    rectf(b, 27, 16, 3, 1, 11);
    sCaps(b, 28, 28, 28, 62, 6, 6, 2);
    for (let i = 0; i < 4; i++) rectf(b, 22, 32 + i * 7, 12, 3, 10); // 線圈
    rectf(b, 34, 40, 4, 14, 3); // 電池
    rectf(b, 35, 42, 2, 4, 11);
    sCaps(b, 30, 62, 33, 78, 4.4, 4, 5);
    hand(b, 32, 72);
    return 12;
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
/* 進入房間：準備背景，換上這個房間留下的血跡與彈孔 */
function aDrawEnterRoom(room) {
  if (!ABGS[room.stageId]) ABGS[room.stageId] = aBuildBg(room.stageId);
  if (!AGUN.pistol) aBuildGuns();
  adx.clearRect(0, 0, LW, LH);
  adx.drawImage(room.decals, 0, 0);
}
function aDecalsSave(canvas) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, LW, LH);
  c.drawImage(ADEC, 0, 0);
}
/* ---------- 會留在場上的貼花 ---------- */
function aDecalBlood(x, y, c, s) {
  if (y < FLOOR0) return;
  adx.globalAlpha = 0.75;
  ar(adx, x, y, s + 1 + ((Math.random() * 2) | 0), 1, c);
  adx.globalAlpha = 1;
}
/* 一灘血：死的時候留在地上（green＝綠血）；wall＝也噴到後牆上 */
function aDecalSplat(x, y, r, green, wall) {
  const dark = green ? '#1e4a12' : '#4a060c',
    mid = green ? '#3a7a1e' : '#7a0c14';
  r *= AR.gore.pool;
  adx.globalAlpha = 0.7;
  adx.fillStyle = dark;
  adx.beginPath();
  adx.ellipse(x, Math.max(y, FLOOR0 + 2), r, r * 0.26, 0, 0, 6.28);
  adx.fill();
  adx.fillStyle = mid;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * 6.28,
      d = r * (0.6 + Math.random() * 0.9);
    adx.beginPath();
    adx.ellipse(
      x + Math.cos(a) * d,
      Math.max(FLOOR0 + 1, y + Math.sin(a) * d * 0.26),
      1 + Math.random() * r * 0.2,
      1 + Math.random() * 1.4,
      0,
      0,
      6.28,
    );
    adx.fill();
  }
  if (wall)
    for (let i = 0; i < 9; i++) {
      const wx = x + rand(-r, r),
        wy = rand(70, FLOOR0 - 4);
      ar(adx, wx, wy, 1 + ((Math.random() * 3) | 0), 2 + ((Math.random() * 4) | 0), mid);
      ar(adx, wx, wy + 3, 1, 4 + ((Math.random() * 9) | 0), dark); // 往下流
    }
  adx.globalAlpha = 1;
}
function aDecalScorch(x, y, r) {
  adx.globalAlpha = 0.6;
  adx.fillStyle = '#0a0808';
  adx.beginPath();
  adx.ellipse(x, y, r, r * 0.28, 0, 0, 6.28);
  adx.fill();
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

function aCloakSeen(m) {
  const q = aPos(m),
    mo = aMouse();
  return m.flash > 0 || Math.hypot(mo.x - q.x, mo.y - (q.y - m.M.h * q.s * 0.5)) < 70;
}
function aDrawMon(m) {
  if (m.away) return; // 逃到場外去了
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
  if (m.frozen > 0 && !f.f) f.f = PX.flashOf(f.c);
  const img = m.flash > 0 ? aTintOf(f, m.flashC || AR.gore.tint.hit) : f.c, // 受傷：整隻染上那種傷害的顏色（血紅、火橘、電藍…），不再閃白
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
    if (m.frozen > 0 && m.st !== 'dead') {
      ax.globalAlpha = 0.6; // 結冰：整隻泛白
      ax.drawImage(f.f, Math.round(q.x - f.ax * s), Math.round(q.y - f.ay * s), w, h);
    }
    if (hid) ax.restore();
  }
  ax.globalAlpha = 1;
  if (m.loot && m.st !== 'dead') {
    // 竊賊身上背著你的槍：頭上一個黃色的標記
    const yy = q.y - m.M.h * s - 10;
    ar(ax, q.x - 5, yy - 2, 10, 4, '#0b0a10');
    ar(ax, q.x - 4, yy - 1, 8, 2, '#ffd24a');
    ar(ax, q.x + 1, yy + 1, 2, 3, '#ffd24a');
  }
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
  if ((m.M.heavy || m.elite || m.kind === 'tentacle' || (A.rules && !m.M.part)) && m.hp < m.maxHp) {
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
    const c = {
      armored: '#9aa4b4',
      frenzy: '#ff5030',
      cloaked: '#a080ff',
      commander: '#ffd23a',
      shield: '#6ab0ff',
      grabber: '#d060ff',
      screamer: '#ffe060',
      eater: '#7ac83a',
    }[m.elite];
    if (m.elite === 'shield' && m.st !== 'attack') {
      const bw = m.M.hw * s * 1.5, // 盾牌：擋在身體前面
        by = q.y - m.M.h * s * 0.78;
      ar(ax, q.x - bw / 2 - 1, by - 1, bw + 2, m.M.h * s * 0.55 + 2, '#0b0a10');
      ar(ax, q.x - bw / 2, by, bw, m.M.h * s * 0.55, '#4a6a94');
      ar(ax, q.x - bw / 2, by, bw, 2, '#8ab8e8');
      ar(ax, q.x - 1, by + 3, 2, m.M.h * s * 0.55 - 6, '#8ab8e8');
    }
    if (m.elite === 'commander') {
      ax.strokeStyle = 'rgba(255,210,58,' + (0.35 + Math.sin(A.t * 6) * 0.15) + ')'; // 指揮範圍
      ax.lineWidth = 1;
      ax.beginPath();
      ax.ellipse(q.x, fy, AR.elite.commander.ru * lerp(150, 214, m.z), AR.elite.commander.rz * 50, 0, 0, 6.28);
      ax.stroke();
    }
    ar(ax, q.x - 3, topY - 12, 7, 1, c);
    ar(ax, q.x - 1, topY - 14, 3, 5, c);
    ar(ax, q.x - 3, topY - 10, 2, 2, c);
    ar(ax, q.x + 2, topY - 10, 2, 2, c);
  } // 菁英標記（小星）
  if (m.hv) {
    // 蓄力重擊：要害上一個收縮的圈，旁邊是破招進度
    const zy = m.hv.zone === 'maw' ? m.M.maw.y / m.M.h : m.hv.zone === 'head' ? 0.88 : m.hv.zone === 'leg' ? 0.16 : 0.58,
      zx = m.hv.zone === 'arm' ? m.M.hw * s * 0.8 : 0,
      cy = q.y - m.M.h * s * zy,
      k = m.hv.t / AR.heavyHit.wind,
      r = 5 + k * 12;
    for (const dx of zx ? [-zx, zx] : [0]) {
      ax.strokeStyle = Math.sin(A.t * 26) > 0 ? '#fff' : '#ffd24a';
      ax.lineWidth = 2;
      ax.beginPath();
      ax.arc(q.x + dx, cy, r, 0, 6.28);
      ax.stroke();
      ar(ax, q.x + dx - 1, cy - 1, 3, 3, '#ffd24a');
    }
    ar(ax, q.x - 16, topY - 20, 32, 3, '#300');
    ar(ax, q.x - 16, topY - 20, 32 * clamp(m.hv.got / m.hv.need, 0, 1), 3, '#7fe0c0');
    ar(ax, q.x - 16, topY - 24, 32 * k, 2, '#ff5040');
  }
}
/* 濃霧：蓋住房間遠的那一半（畫在遠處的怪之後、近處的怪之前） */
function aDrawFog() {
  const y1 = aProj(0, 0.36).y;
  for (let i = 0; i < 6; i++) {
    ax.globalAlpha = 0.13 + i * 0.02;
    ar(ax, 0, 30, LW, y1 - 30 - i * 6, '#6a7686');
  }
  ax.globalAlpha = 0.35;
  for (let i = 0; i < 9; i++) {
    const x = ((A.t * (8 + i * 2) + i * 70) % (LW + 120)) - 60;
    ar(ax, x, y1 - 14 + (i % 3) * 5, 70 + i * 6, 5, '#aab4c2');
  }
  ax.globalAlpha = 1;
  return true;
}
/* 在地上畫出一個物件的作用範圍（吊燈掉下來燒到哪、油桶炸到哪、滅火器噴到哪）。strong＝準心正指著它 */
function aDrawReach(p, R, strong) {
  const K = p.P.boom ? aThrowR(p.z) : 1, // 爆炸類的範圍越近越大
    c = aProj(p.u, p.z),
    rx = Math.abs(aProj(p.u + R.ru * K, p.z).x - c.x),
    ry = Math.abs(aProj(p.u, Math.min(1, p.z + R.rz)).y - aProj(p.u, Math.max(0, p.z - R.rz)).y) / 2;
  ax.save();
  ax.strokeStyle = strong ? 'rgba(255,210,74,0.95)' : 'rgba(255,210,74,0.28)';
  ax.lineWidth = 1;
  ax.setLineDash([3, 3]);
  ax.beginPath();
  ax.ellipse(c.x, c.y, rx, Math.max(3, ry), 0, 0, 6.28);
  ax.stroke();
  if (p.P.hang) {
    const h = aHangPos(p); // 吊著的東西：一條虛線連到它會掉下來的地方
    ax.beginPath();
    ax.moveTo(h.x, h.y);
    ax.lineTo(c.x, c.y);
    ax.stroke();
  }
  ax.restore();
}
/* 撞破門卡在門口的車頭：車身、擋風玻璃、兩顆閃爍的頭燈、冒煙 */
function aDrawWreck() {
  const K = A.wreck,
    w = K.w,
    x = Math.round(K.x - w / 2),
    y = Math.round(K.y - 34),
    fl = Math.sin(A.t * 23) > -0.3;
  ar(ax, x - 1, y - 1, w + 2, 36, '#0b0a10');
  ar(ax, x, y, w, 34, '#5a2a26'); // 車身
  ar(ax, x, y, w, 3, '#7a3a34');
  ar(ax, x + 4, y - 12, w - 8, 12, '#0b0a10'); // 擋風玻璃（裂了）
  ar(ax, x + 5, y - 11, w - 10, 10, '#1c2a34');
  ax.strokeStyle = '#8ab0c0';
  ax.lineWidth = 1;
  ax.beginPath();
  ax.moveTo(x + w * 0.3, y - 11);
  ax.lineTo(x + w * 0.5, y - 4);
  ax.lineTo(x + w * 0.7, y - 10);
  ax.stroke();
  ar(ax, x + 6, y + 14, w - 12, 10, '#1a1416'); // 水箱罩
  for (let i = 0; i < 5; i++) ar(ax, x + 8 + (i * (w - 18)) / 4, y + 15, 1, 8, '#3a3034');
  for (const d of [0, 1]) {
    const hx = d ? x + w - 11 : x + 3;
    ar(ax, hx, y + 6, 8, 6, '#0b0a10');
    ar(ax, hx + 1, y + 7, 6, 4, d && !fl ? '#5a5030' : '#fff0a0'); // 一顆頭燈接觸不良
  }
  ar(ax, x + 2, y + 28, w - 4, 4, '#2a2428'); // 保險桿
  for (let i = 0; i < 4; i++) {
    const k = (A.t * 0.5 + i * 0.25) % 1;
    ax.fillStyle = 'rgba(90,90,100,' + (0.35 * (1 - k)).toFixed(2) + ')';
    ax.fillRect(Math.round(K.x - 6 + Math.sin(i * 2 + A.t) * 6), Math.round(y - 14 - k * 30), 6 + k * 8, 5 + k * 6); // 引擎蓋冒的煙
  }
}
/* 這一格造型染成某個顏色的版本（半透明蓋在原圖上）；每種顏色只做一次 */
function aTintOf(f, col) {
  f.tint = f.tint || {};
  return f.tint[col] || (f.tint[col] = PX.tintOf(f.c, col, AR.gore.tintA));
}
function aDrawProp(p) {
  const reach = p.P.boom || p.P.freeze;
  if (reach && !p.dead && A.phase === 'wave') {
    const mo = aMouse(),
      aim = aPropHit(p, mo.x, mo.y, 8);
    if (aim || p.P.hang) aDrawReach(p, reach, aim);
  }
  if (p.P.hang) {
    if (p.dead && p.boomT <= 0) return;
    const h = aHangPos(p),
      w = p.P.hw * h.s,
      hh = p.P.h * h.s,
      lit = p.flash > 0;
    if (!p.dead) ar(ax, h.x, h.top, 1, h.y - hh * 0.6 - h.top, '#8a8478'); // 鍊子
    ar(ax, h.x - w * 0.35, h.y - hh * 0.6, w * 0.7, hh * 0.22, '#3a3026');
    ar(ax, h.x - w, h.y - hh * 0.4, w * 2, hh * 0.8, lit ? '#fff' : '#b8862a');
    ar(
      ax,
      h.x - w * 0.7,
      h.y - hh * 0.3,
      w * 1.4,
      hh * 0.55,
      lit ? '#fff' : Math.sin(A.t * 9 + p.u * 7) > 0 ? '#ffe08a' : '#ffc850',
    );
    ar(ax, h.x - w, h.y + hh * 0.4, w * 2, hh * 0.15, '#3a3026');
    return;
  }
  if (p.kind === 'exit') {
    if (p.dead) return;
    const k = p.hp / p.maxHp,
      j = p.flash > 0 ? 1 : 0; // 封住門的木板：越打越少
    for (let i = 0; i < 6; i++) {
      if (i / 6 >= k + 0.05) continue;
      const yy = 66 + i * 14 + (i % 2) * 2;
      ar(ax, p.x - 29 + j, yy, 58, 9, '#0b0a10');
      ar(ax, p.x - 28 + j, yy + 1, 56, 7, p.flash > 0 ? '#fff' : i % 2 ? '#7a5a3c' : '#6a4c32');
      ar(ax, p.x - 28 + j, yy + 1, 56, 1, '#a8845a');
      ar(ax, p.x - 25 + j, yy + 4, 2, 2, '#2a2018');
      ar(ax, p.x + 23 + j, yy + 4, 2, 2, '#2a2018');
    }
    ar(ax, p.x - 18, 56, 36, 3, '#221a10');
    ar(ax, 214, 56, 36 * k, 3, '#ffd24a');
    return;
  }
  const q = aProj(p.u, p.z),
    F = ASPR.prop[p.kind],
    f = F[p.dead && F.length > 1 ? 1 : 0],
    s = q.ps;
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
  if (!p.dead && p.ammo) {
    const yy = q.y - p.P.h * s - 12; // 放下去的砲塔：剩餘彈藥
    ar(ax, q.x - 10, yy, 20, 2, '#221a10');
    ar(ax, q.x - 10, yy, 20 * (p.ammo / p.ammo0), 2, '#ffe060');
  }
  if (!p.dead && p.kind === 'crate') {
    // 物資箱：準心指著時提示按住 E，並顯示打開的進度
    const mo = aMouse(),
      yy = q.y - p.P.h * s - 6;
    if (A.openP === p) {
      ar(ax, q.x - 14, yy, 28, 3, '#221a10');
      ar(ax, q.x - 14, yy, 28 * clamp(A.openT / AR.openTime, 0, 1), 3, '#ffd24a');
    } else if (aPropHit(p, mo.x, mo.y, 10)) {
      ax.fillStyle = '#ffd24a';
      ax.font = '7px monospace';
      ax.textAlign = 'center';
      ax.fillText('按住 E 打開', q.x, yy - 12);
      ax.textAlign = 'left';
    }
  }
  if (!p.dead && (p.kind === 'gen' || (p.P.cover && p.hp < p.maxHp))) {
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
  const d = lerp(0.34, AR.dark.black, A.darkK),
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
  // 場景裡的光源：檯燈（有電才亮）、蠟燭、鍋爐、冰箱與販賣機（有電才亮）
  const lit = 1 - A.darkK;
  for (const [kind, x] of A.stage.decor) {
    if (kind === 'cabinet') A.stage.dark > 0.5 ? punch(x + 36, 90, 46, 0.6) : punch(x + 36, 96, 150, lit * 0.9);
    else if (kind === 'candles' || kind === 'altar') punch(x + 13, 96, 44, 0.55);
    else if (kind === 'boiler') punch(x + 26, 124, 50, 0.6);
    else if (kind === 'fridge' || kind === 'vending') punch(x + 24, 100, 70, lit * 0.7);
  }
  if (A.hive && A.hive.hp > 0) punch(A.hive.x, 100, A.hive.stun > 0 ? 110 : 70, A.hive.stun > 0 ? 0.9 : 0.5);
  for (const e of A.stage.ents) if (e.type === 'window') punch(e.x, 150, 70, lerp(0.4, 0.22, A.darkK)); // 月光
  punch(mo.x, mo.y, lerp(46, AR.dark.torch, A.darkK), lerp(0.3, 0.97, A.darkK)); // 手電筒（跟著準心）；全黑時只看得到這一圈
  for (const f of A.fires) {
    const p = aProj(f.u, f.z);
    punch(p.x, p.y - 10, 90, 0.9);
  }
  for (const p of A.props) {
    if (p.dead || !p.P.light) continue; // 掛著的吊燈照亮周圍
    const h = aHangPos(p);
    punch(h.x, h.y + 20, p.P.light, 0.8);
  }
  for (const sp of A.spots) punch(sp.x, sp.y, sp.r, 0.9); // 模式加的光源（倖存者的手電筒）
  A.spots.length = 0;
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
/* 在目前的座標原點畫一把槍（槍口朝上），並依裝上的插件加上外觀：加長的槍管、彈鼓、機構上的零件…
   戰鬥畫面和改裝畫面共用 */
function aGunSprite(c, k) {
  if (!AGUN.pistol) aBuildGuns();
  const g = AGUN[k],
    M = A.wmods[k],
    top = -g.h - 14,
    ty = top + g.tipY, // 槍口
    mid = top + g.h * 0.5, // 機匣
    R = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
  c.drawImage(g.c, -g.w / 2, top);
  if (M.barrel === 'long') {
    R(-3, ty - 13, 6, 14, '#0b0a10');
    R(-2, ty - 12, 4, 13, '#6a7084');
    R(-2, ty - 12, 1, 13, '#a8aec0');
  } else if (M.barrel === 'rifled') {
    R(-4, ty - 4, 8, 5, '#0b0a10');
    R(-3, ty - 3, 6, 3, '#7ad0ff');
  } else if (M.barrel === 'choke') {
    R(-6, ty - 8, 12, 9, '#0b0a10');
    R(-5, ty - 7, 10, 7, '#3a3e4c');
    R(-5, ty - 7, 10, 1, '#a8aec0');
  } else if (M.barrel === 'flare') {
    for (let i = 0; i < 6; i++) R(-5 - i, ty - 2 - i * 1.6, 10 + i * 2, 2, i === 5 ? '#a8aec0' : '#3a3e4c');
  }
  if (M.mag === 'ext') {
    R(4, mid - 2, 7, 18, '#0b0a10');
    R(5, mid - 1, 5, 16, '#3a3e4c');
  } else if (M.mag === 'drum') {
    c.fillStyle = '#0b0a10';
    c.beginPath();
    c.arc(10, mid + 6, 10, 0, 6.28);
    c.fill();
    c.fillStyle = '#3a3e4c';
    c.beginPath();
    c.arc(10, mid + 6, 8.5, 0, 6.28);
    c.fill();
    R(8, mid + 4, 4, 4, '#a8aec0');
  } else if (M.mag === 'quick') {
    R(4, mid, 6, 12, '#0b0a10');
    R(5, mid + 1, 4, 10, '#d8b050');
  }
  if (M.mech === 'burst') for (let i = 0; i < 3; i++) R(-9, mid - 8 + i * 5, 3, 3, '#ffd24a');
  else if (M.mech === 'rapid') {
    R(-10, mid - 4, 5, 8, '#0b0a10');
    R(-9, mid - 3, 3, 6, '#c83a2a');
  } else if (M.mech === 'heavy') {
    R(-9, mid + 8, 18, 7, '#0b0a10');
    R(-8, mid + 9, 16, 5, '#6a7084');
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
  aGunSprite(ax, A.weapon);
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
/* 地上的火與酸液 */
function aDrawFires() {
  // 火
  for (const f of A.fires) {
    const p = aProj(f.u, f.z),
      FR = f.rm || aThrowR(f.z),
      hw = AR.molotov.ru * FR * lerp(150, 214, f.z),
      a = clamp(f.t / 0.6, 0, 1);
    ax.fillStyle = f.acid ? 'rgba(140,220,60,' + (0.3 + Math.sin(A.t * 6) * 0.08) * a + ')' : 'rgba(255,120,30,0.22)';
    ax.beginPath();
    ax.ellipse(p.x, p.y, hw * 1.05, AR.molotov.rz * FR * (FLOOR1 - FLOOR0) * 0.9, 0, 0, 6.28);
    ax.fill();
    if (f.acid) {
      // 酸液：一灘綠色，上面冒泡
      for (let i = 0; i < 7; i++) {
        const bx = p.x + Math.sin(i * 2.1) * hw * 0.8,
          by = p.y + Math.cos(i * 1.7) * AR.molotov.rz * FR * (FLOOR1 - FLOOR0) * 0.6,
          k2 = (A.t * 0.9 + i * 0.37) % 1;
        ar(ax, Math.round(bx), Math.round(by - k2 * 6), 2, 2, k2 > 0.8 ? '#e8ffb0' : '#9cff7a');
      }
      continue;
    }
    for (let i = 0; i < 26; i++) {
      const fx = p.x - hw + ((i + 0.5) * hw * 2) / 26,
        dz = Math.sin(i * 2.3) * AR.molotov.rz * FR * (FLOOR1 - FLOOR0) * 0.7,
        h = (12 + Math.sin(A.t * 14 + i * 1.9) * 6 + Math.sin(A.t * 7 + i) * 4) * p.s * a,
        w = Math.max(2, Math.round(3 * p.s));
      ar(ax, fx - w / 2, p.y + dz - h, w, h, '#ff6a1e');
      ar(ax, fx - w / 4, p.y + dz - h * 0.6, Math.max(1, w / 2), h * 0.6, '#ffd85a');
    }
  }
}
/* 還沒爆的手榴彈：越接近爆炸閃得越快 */
function aDrawBombs() {
  // 還沒爆的手榴彈：越接近爆炸閃得越快
  for (const b of A.bombs) {
    const p = aProj(b.u, b.z),
      k = 1 - b.t / b.t0,
      hop = Math.abs(Math.sin(k * 9)) * 10 * (1 - k);
    ar(ax, p.x - 3, p.y - 6 - hop, 6, 6, '#0b0a10');
    ar(ax, p.x - 2, p.y - 5 - hop, 4, 4, '#4a6a34');
    if (Math.sin(k * k * 60) > 0) ar(ax, p.x - 1, p.y - 8 - hop, 2, 2, '#ff3030');
    ax.strokeStyle = 'rgba(255,60,40,' + (0.25 + k * 0.5) + ')';
    ax.lineWidth = 1;
    ax.beginPath();
    ax.ellipse(
      p.x,
      p.y,
      (b.boom || AR.grenade.boom).ru * (b.rm || aThrowR(b.z)) * lerp(150, 214, b.z),
      (b.boom || AR.grenade.boom).rz * (b.rm || aThrowR(b.z)) * 50,
      0,
      0,
      6.28,
    );
    ax.stroke();
  }
}
/* 鳥、碎屑與血的顆粒、爆炸與閃光等一次性的效果 */
function aDrawFx() {
  // 飛行物
  for (const b of A.birds) {
    if (b.rat) {
      const d = b.vx > 0 ? 1 : -1,
        hop = Math.sin(b.t * 22) > 0 ? 1 : 0;
      ax.globalAlpha = 0.3 + Math.sin(A.t * 10) * 0.1;
      ax.strokeStyle = '#9cff7a';
      ax.lineWidth = 1;
      ax.beginPath();
      ax.arc(b.x, b.y - 3, 10, 0, 6.28);
      ax.stroke();
      ax.globalAlpha = 1;
      ar(ax, b.x - 6, b.y - 6 - hop, 12, 6, '#0b0a10');
      ar(ax, b.x - 5, b.y - 5 - hop, 10, 4, '#6a6470');
      ar(ax, b.x + (d > 0 ? 4 : -7), b.y - 6 - hop, 3, 3, '#8a8490');
      ar(ax, b.x + (d > 0 ? 6 : -7), b.y - 5 - hop, 1, 1, '#ff3030');
      ar(ax, b.x + (d > 0 ? -11 : 6), b.y - 3, 5, 1, '#c0a0a0'); // 尾巴
      continue;
    }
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
    } else if (f.kind === 'tongue') {
      // 竊賊的舌頭：一條粉紅色的線從嘴巴甩到你的槍上
      const e = Math.min(1, k * 2.5);
      ax.strokeStyle = '#0b0a10';
      ax.lineWidth = 4;
      ax.beginPath();
      ax.moveTo(f.x0, f.y0);
      ax.lineTo(lerp(f.x0, f.x1, e), lerp(f.y0, f.y1, e));
      ax.stroke();
      ax.strokeStyle = '#ff7a9a';
      ax.lineWidth = 2;
      ax.stroke();
    } else if (f.kind === 'tracer') {
      ax.strokeStyle = 'rgba(255,240,160,' + (1 - k) + ')'; // 砲塔的彈道
      ax.lineWidth = 1;
      ax.beginPath();
      ax.moveTo(f.x, f.y);
      ax.lineTo(f.x1, f.y1);
      ax.stroke();
    } else if (f.kind === 'flash') {
      ax.fillStyle = 'rgba(255,255,240,' + (1 - k) * 0.85 + ')';
      ax.fillRect(0, 0, LW, LH);
    }
  }
}
/* 朝你飛來的東西：畫在槍和光影之上，並有一圈收縮的警示圈 */
function aDrawProjs() {
  // 飛行物畫在槍和光影之上，並有一圈收縮的警示圈，才看得清楚
  for (const pr of A.projs) {
    if (pr.t < 0) continue;
    const pp = aProjPos(pr),
      r = pp.r;
    if (pr.kind === 'bug') {
      // 飛蟲：黑色的身體、拍動的翅膀、紅眼；俯衝時才有警示圈
      const fl = Math.sin(A.t * 50 + pr.ph) > 0 ? 1 : 0.35;
      if (!pr.orbit) {
        ax.strokeStyle = pp.k > 0.7 && Math.sin(A.t * 30) > 0 ? '#fff' : '#ff3030';
        ax.lineWidth = 1;
        ax.beginPath();
        ax.arc(pp.x, pp.y, r + lerp(16, 2, pp.k), 0, 6.28);
        ax.stroke();
      }
      ax.fillStyle = 'rgba(200,220,255,' + 0.5 * fl + ')';
      ax.fillRect(pp.x - r * 1.5, pp.y - r * 0.9, r * 1.2, r * 0.7);
      ax.fillRect(pp.x + r * 0.3, pp.y - r * 0.9, r * 1.2, r * 0.7);
      ax.fillStyle = '#0b0a10';
      ax.fillRect(pp.x - r * 0.6, pp.y - r * 0.5, r * 1.2, r);
      ax.fillStyle = '#5a3a2a';
      ax.fillRect(pp.x - r * 0.4, pp.y - r * 0.3, r * 0.8, r * 0.6);
      ax.fillStyle = '#ff3030';
      ax.fillRect(pp.x - 1, pp.y - 1, 2, 2);
      continue;
    }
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
    } else if (pr.kind === 'web') {
      ax.strokeStyle = '#e8e8f0';
      ax.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const an = pr.rot + i * 0.785;
        ax.beginPath();
        ax.moveTo(pp.x - Math.cos(an) * r * 1.3, pp.y - Math.sin(an) * r * 1.3);
        ax.lineTo(pp.x + Math.cos(an) * r * 1.3, pp.y + Math.sin(an) * r * 1.3);
        ax.stroke();
      }
      for (const k of [0.5, 0.9]) {
        ax.beginPath();
        ax.arc(pp.x, pp.y, r * k, 0, 6.28);
        ax.stroke();
      }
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
    } else if (xProjShape(pr, pp, r)) {
      // 有自己外型的（黏液、火球、鬼火、手榴彈、金屬片、圓石）
    } else {
      ax.save();
      ax.translate(pp.x, pp.y);
      ax.rotate(pr.rot + pr.t * 5);
      const C = AR.projectiles[pr.kind].col || ['#0b0a10', '#5a4a40', '#7a6a58']; // 外框、主色、亮面
      ax.fillStyle = C[0];
      ax.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
      ax.fillStyle = C[1];
      ax.fillRect(-r, -r, r * 2, r * 2);
      ax.fillStyle = C[2];
      ax.fillRect(-r, -r, r * 1.2, r * 0.8);
      ax.restore();
    }
  }
}
/* 受傷來源的名字 */
const aHurtName = by =>
  AR.hurtNames[by] || (AR.monsters[by] && AR.monsters[by].name) || (AR.projectiles[by] && AR.projectiles[by].name) || '不明';
/* 全螢幕的效果：受傷紅框、酸液 */
function aDrawOverlay() {
  // 全螢幕：受傷紅框、酸液
  if (A.guard) {
    // 舉起來的手臂／板子：畫面下方一道斜的
    const k = clamp(A.guard.t / 0.12, 0, 1),
      y = LH - 84 * k,
      hot = A.guard.t <= AR.guard.perfect; // 剛舉起來的那一瞬間：亮的（這時被打中＝完全擋下）
    ax.globalAlpha = 0.82;
    ax.fillStyle = '#0b0a10';
    ax.fillRect(168, y - 2, 144, 46);
    ax.fillStyle = hot ? '#d8c08a' : '#6a5438';
    ax.fillRect(170, y, 140, 42);
    ax.fillStyle = hot ? '#fff3c8' : '#4a3a26';
    for (let i = 1; i < 4; i++) ax.fillRect(170 + i * 35, y, 1, 42); // 木板的縫
    ax.fillStyle = '#9aa4b4';
    for (const px of [176, 300]) for (const py of [y + 5, y + 33]) ax.fillRect(px, py, 3, 3); // 釘子
    ax.globalAlpha = 1;
    ax.fillStyle = '#ffd24a';
    ax.fillRect(170, y + 44, 140 * (1 - A.guard.t / AR.guard.hold), 2);
  } else if (A.guardCd > 0 && A.phase === 'wave') {
    ax.fillStyle = '#0b0a10';
    ax.fillRect(214, LH - 38, 52, 4);
    ax.fillStyle = '#6a7484';
    ax.fillRect(215, LH - 37, 50 * (1 - A.guardCd / AR.guard.cd), 2);
  }
  const hl = A.hurtLog && A.hurtLog[A.hurtLog.length - 1];
  if (hl && A.t - hl.t < 2.2 && A.phase === 'wave') {
    // 剛剛是什麼打到你（心的下面）
    ax.font = '8px monospace';
    ax.textAlign = 'left';
    ax.fillStyle = '#0b0a10';
    ax.fillText('▼ ' + aHurtName(hl.by) + ' −' + hl.n, 9, 39);
    ax.fillStyle = A.t - hl.t < 0.3 ? '#ffffff' : '#ff6a5a';
    ax.fillText('▼ ' + aHurtName(hl.by) + ' −' + hl.n, 8, 38);
  }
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
}
function arenaRender() {
  ax.setTransform(1, 0, 0, 1, 0, 0);
  ax.globalAlpha = 1;
  ax.drawImage(ABGS[A.stageId], 0, 0);
  aDrawEntrances(ax, A.stage, A.ent, A.t);
  aHook('drawEntrances');
  if (A.wreck) aDrawWreck();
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
  aDrawFires();
  xDrawFloor();
  aDrawBombs();
  // 怪物：遠的先畫
  const list = [];
  for (const m of A.mons)
    if (m.kind !== 'core') list.push({ k: m.st === 'ceil' || m.st === 'drop' || m.st === 'cfall' ? 2 + m.c : m.z, m });
  for (const p of A.props) list.push({ k: p.z, p });
  aHook('worldItems', list);
  list.sort((a, b) => a.k - b.k);
  let fogged = A.twist !== 'fog';
  for (const e of list) {
    if (!fogged && e.k >= 0.36) fogged = aDrawFog();
    if (e.draw) e.draw();
    else if (e.p) aDrawProp(e.p);
    else if (e.m.st === 'enter' && e.m.ein === 'rise') {
      ax.save(); // 從地板爬上來：腳下那條線以下不畫
      ax.beginPath();
      ax.rect(0, 0, LW, aProj(e.m.u, e.m.z).y + 1);
      ax.clip();
      aDrawMon(e.m);
      ax.restore();
    } else aDrawMon(e.m);
  }
  if (!fogged) aDrawFog();
  aDrawFx();
  xDrawTop();
  aHook('drawWorld');
  aDrawLights();
  if (A.phase === 'wave' || A.phase === 'perk' || A.phase === 'clear') aDrawGun();
  aDrawProjs();
  aDrawOverlay();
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
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12'; // 整顆｜半顆｜空的
    heart(26 + k * 26, 20, 8);
  }
  rect(0, PANEL_Y, W, H - PANEL_Y, 'rgba(8,10,16,0.88)'); // 底部面板的底（模式自己的東西，例如小地圖，畫在它上面）
  rect(0, PANEL_Y, W, 2, '#2a3246');
  aHook('drawHud');
  if (A.rootT > 0) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#e8e8f0';
    ctx.fillText('被蛛網黏住 ' + A.rootT.toFixed(1) + 's', 480, 96);
  }
  if (A.stolen.length) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = Math.sin(A.t * 8) > 0 ? '#ff5040' : '#ffd24a'; // 一直閃，直到拿回來
    ctx.fillText('⚠ ' + A.stolen.map(k => aWbase(k).name).join('、') + '被偷走了 — 殺掉竊賊拿回來', 480, 140);
  }
  if (A.buddy) {
    ctx.textAlign = 'left';
    ctx.font = '13px monospace';
    ctx.fillStyle = '#9cff7a';
    ctx.fillText('同行者在掩護你', 20, 78);
  }
  const W0 = A.enc.waves[A.wave],
    left = A.queue.length + aFoes().length,
    obj = A.obj,
    o = obj && !obj.hidden ? obj : null; // hidden＝模式自己顯示目標（守家的時鐘）
  ctx.font = '16px monospace';
  ctx.fillStyle = '#cde';
  ctx.textAlign = 'center';
  ctx.fillText(
    (A.ui.stageInTitle ? A.stage.name + ' · ' : '') +
      W0.name +
      (A.phase === 'wave' && !A.hive && !(obj && obj.done !== undefined) ? '　剩 ' + left : ''),
    480,
    28,
  );
  xTimedHud();
  if (o) {
    ctx.font = '14px monospace';
    ctx.fillStyle = o.kind === 'guard' && o.failed ? '#ff5040' : '#ffd24a';
    ctx.fillText(
      o.kind === 'timed'
        ? xTimedText(o)
        : o.kind === 'rush'
          ? o.done
            ? '殺夠了 — 牠們散了'
            : '目標：擊殺 ' + o.kills + '/' + o.need + '（怪不會停，每殺幾隻掉子彈）'
          : o.kind === 'search'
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
  if (A.ui.showScrap) {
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
/* 一條 BOSS 血條：frac 0..1、底色、上面的字 */
function aBossBar(y, frac, col, text, dark) {
  rect(280, y, 400, 14, '#200');
  rect(280, y, 400 * clamp(frac, 0, 1), 14, col);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(280, y, 400, 14);
  ctx.textAlign = 'center';
  ctx.font = '12px monospace';
  ctx.fillStyle = dark ? '#000' : '#fff';
  ctx.fillText(text, 480, y + 11);
}
function aDrawBossBars() {
  const nec = A.mons.find(m => m.M.necro && m.st !== 'dead'),
    nest = A.mons.find(m => m.M.nest && m.st !== 'dead'),
    boss = A.mons.find(m => m.kind === 'boss' && m.st !== 'dead'),
    other = A.mons.find(m => m.M.phased && m.st !== 'dead' && m !== nec && m !== nest && m !== boss),
    h = A.hive;
  if (nec)
    aBossBar(
      58,
      nec.hp / nec.maxHp,
      nec.away ? '#555' : '#6fae50',
      nec.away ? nec.M.name + ' — 躲起來了，馬上回來' : nec.M.name + ' — 舉手時集火打斷；牠叫起來的還活著時幾乎打不動；燒掉屍體',
    );
  if (nest) aBossBar(58, nest.hp / nest.maxHp, '#b08a3a', '蟲巢 — 飛蟲會擋子彈：用貫穿（麥格農）、散彈或爆炸');
  if (other) aBossBar(58, other.hp / other.maxHp, '#c87a30', xBossNote(other));
  if (h && h.hp > 0)
    aBossBar(
      58,
      h.hp / h.maxHp,
      h.stun > 0 ? '#ffd23a' : '#a4506a',
      h.note
        ? h.note
        : h.stun > 0
          ? '巢母 — 眼睛睜開了！射眼睛 ' + h.stun.toFixed(1) + 's'
          : '巢母 — 打觸手和尖刺都會扣血；再打斷 ' + (AR.hive.stunEvery - (h.tk % AR.hive.stunEvery)) + ' 根觸手逼牠睜眼',
      h.stun > 0,
    );
  if (boss)
    aBossBar(
      44,
      boss.hp / boss.maxHp,
      '#cc1818',
      '巨口' +
        (boss.st === 'b_roar' || boss.st === 'b_stag'
          ? ' — 弱點外露！射發光的核心'
          : boss.st === 'b_wind'
            ? ' — 蓄力中，重擊打斷'
            : ''),
    );
}
/* 下方：武器格、推擊冷卻、汽油彈 */
/* 道具的小圖示（面板上、拖曳時跟著滑鼠） */
function aItemIcon(k, cx, cy) {
  const R = (x, y, w, h, c) => rect(cx + x, cy + y, w, h, c);
  if (k === 'molotov') {
    R(-6, -2, 12, 14, '#0b0a10');
    R(-5, -1, 10, 12, '#7a4e2e');
    R(-5, 3, 10, 3, '#c8a060');
    R(-2, -8, 4, 7, '#3a3e4c');
    R(-1, -13, 3, 5, '#ff9040');
    R(0, -15, 2, 3, '#fff0a0');
  } else if (k === 'grenade') {
    ctx.fillStyle = '#0b0a10';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 9, 0, 6.28);
    ctx.fill();
    ctx.fillStyle = '#5a8a40';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 7.5, 0, 6.28);
    ctx.fill();
    R(-3, -9, 6, 5, '#a8aec0');
    R(3, -10, 6, 2, '#d8b050');
    R(-4, 0, 3, 3, '#9ad070');
  } else if (k === 'flash') {
    R(-5, -8, 10, 18, '#0b0a10');
    R(-4, -7, 8, 16, '#c8ccd8');
    R(-4, -2, 8, 4, '#fff6a0');
    R(-2, -12, 4, 4, '#6a7084');
  } else if (k === 'frost') {
    R(-5, -8, 10, 18, '#0b0a10');
    R(-4, -7, 8, 16, '#8ac8f0');
    R(-4, -2, 8, 4, '#e8f6ff');
    R(-2, -12, 4, 4, '#6a7084');
  } else if (k === 'herb') {
    R(-1, -2, 2, 12, '#3a7a30');
    R(-8, -6, 7, 5, '#5aa848');
    R(1, -10, 7, 5, '#6fcf50');
    R(-6, 2, 5, 4, '#5aa848');
    R(2, -1, 6, 4, '#4a9040');
  } else if (k === 'decoy') {
    R(-7, -6, 14, 16, '#0b0a10'); // 鬧鐘
    R(-6, -5, 12, 14, '#c83a2a');
    R(-4, -3, 8, 8, '#f0f0e0');
    R(-1, -2, 2, 4, '#0b0a10');
    R(-7, -10, 4, 4, '#d8b050');
    R(3, -10, 4, 4, '#d8b050');
  } else if (k === 'mine') {
    R(-9, 2, 18, 7, '#0b0a10');
    R(-8, 3, 16, 5, '#4a5a34');
    R(-2, -2, 4, 5, '#6a7084');
    R(-1, -5, 2, 3, '#ff3030');
    R(-12, 9, 24, 1, '#ff6050');
  } else if (k === 'trap') {
    R(-10, 6, 20, 3, '#0b0a10');
    R(-9, 5, 18, 2, '#6a7084');
    for (let i = 0; i < 5; i++) (R(-9 + i * 4, -3, 2, 8, '#a8aec0'), R(-9 + i * 4, -5, 2, 2, '#e8e8f0'));
  } else {
    R(-9, 2, 18, 10, '#0b0a10');
    R(-8, 3, 16, 8, '#3a3e4c');
    R(-5, -6, 10, 9, '#6a7084');
    R(-2, -14, 4, 9, '#a8aec0');
    R(-8, 12, 3, 3, '#7fe0c0');
    R(5, 12, 3, 3, '#7fe0c0');
  }
}
function aDrawActionBar() {
  const m = G.mouse;
  ctx.textAlign = 'left';
  for (const c of aPanel()) {
    const hov = inBox(m.x, m.y, c);
    if (c.t === 'weapon') {
      const cur = c.k === A.weapon,
        w = aWdef(c.k),
        s = A.ws[c.k];
      rect(c.x, c.y, c.w, c.h, cur ? '#1c2030' : hov ? '#161a26' : '#0c0f18');
      ctx.strokeStyle = cur ? '#ffd24a' : '#556';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = cur ? '#fff' : '#99a';
      ctx.font = '13px monospace';
      ctx.fillText(A.owned.indexOf(c.k) + 1 + ' ' + w.name, c.x + 6, c.y + 18);
      ctx.fillStyle = s.mag === 0 ? '#ff5040' : cur ? '#ffd24a' : '#99a';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(s.mag + '/' + (s.reserve < 0 ? '∞' : s.reserve), c.x + 6, c.y + 38);
      if (s.hol > 0) {
        const need = (w.shell ? w.reload * (w.mag - s.mag) : w.reload) * AR.holster; // 收著的槍自己裝填的進度
        rect(c.x + 4, c.y + 43, c.w - 8, 4, '#1a1e2a');
        rect(c.x + 4, c.y + 43, (c.w - 8) * clamp(s.hol / need, 0, 1), 4, '#7fe0c0');
      }
    } else if (c.t === 'item') {
      const has = c.n > 0,
        held = A.drag && A.drag.k === c.k;
      rect(c.x, c.y, c.w, c.h, hov && has ? '#222a3e' : '#0c0f18');
      ctx.strokeStyle = held ? '#ffd24a' : has ? '#778' : '#334';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.globalAlpha = has && !held ? 1 : 0.3;
      aItemIcon(c.k, c.x + c.w / 2, c.y + 24);
      ctx.globalAlpha = 1;
      ctx.font = '11px monospace';
      ctx.fillStyle = '#9ab';
      ctx.fillText(c.key, c.x + 3, c.y + 12);
      ctx.fillStyle = has ? '#fff' : '#566';
      ctx.textAlign = 'right';
      ctx.fillText('×' + c.n, c.x + c.w - 3, c.y + 46);
      ctx.textAlign = 'left';
    } else {
      rect(c.x, c.y, c.w, c.h, c.on ? '#16281c' : hov ? '#161a26' : '#0c0f18');
      ctx.strokeStyle = c.on ? '#9cff7a' : '#445';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.font = '11px monospace';
      ctx.fillStyle = '#9ab';
      ctx.fillText(c.key, c.x + 4, c.y + 13);
      ctx.fillStyle = c.on ? '#9cff7a' : '#889';
      ctx.font = '13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(c.label, c.x + c.w / 2, c.y + 30);
      ctx.font = '11px monospace';
      ctx.fillStyle = c.on ? '#cfe' : '#667';
      ctx.fillText(c.sub || (c.on ? '開' : '關'), c.x + c.w / 2, c.y + 45);
      ctx.textAlign = 'left';
    }
  }
  // 被捲走的槍：在武器格後面顯示一個上鎖的格子，看得出少了哪一把
  A.stolen.forEach((k, i) => {
    const x = 8 + (A.owned.length + i) * 84;
    rect(x, 484, 80, 50, '#1a0c0c');
    ctx.strokeStyle = '#a03030';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x, 484, 80, 50);
    ctx.setLineDash([]);
    ctx.fillStyle = '#c06060';
    ctx.font = '13px monospace';
    ctx.fillText(aWbase(k).name, x + 6, 502);
    ctx.fillStyle = '#ff8070';
    ctx.fillText('被偷走了', x + 6, 522);
  });
  // 正在拖的道具：跟著滑鼠，並標出會落在哪裡
  if (A.drag) {
    if (m.y < PANEL_Y && A.drag.k !== 'flash' && A.drag.k !== 'herb') {
      const rr = A.drag.k === 'turret' ? 22 : A.drag.k === 'grenade' ? 56 : 44,
        gy = Math.max(m.y, FLOOR0 * 2 + 8);
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(m.x, gy, rr, rr * 0.4, 0, 0, 6.28);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    aItemIcon(A.drag.k, m.x, m.y - 18);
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
    ctx.fillText(A.banner, 480, A.bannerSub ? 148 : 157);
    if (A.bannerSub) {
      ctx.font = '17px monospace';
      ctx.fillStyle = '#ffe8c0';
      ctx.fillText(A.bannerSub, 480, 172);
    }
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';
}
/* 三選一的卡片 */
function aDrawPerkCards() {
  if (A.phase === 'perk') {
    A.benchBtn = null;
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
    ctx.textAlign = 'left';
    A.benchBtn = benchButton(330, 420, 300); // 選之前可以先去改裝槍枝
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
    ctx.fillText(win ? A.ui.winTitle : 'YOU DIED', 480, 170);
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
          : ' · 倒在' + (A.ui.stageInTitle ? A.stage.name + '的' : '') + A.enc.waves[A.wave].name),
      480,
      220,
    );
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(A.ui.best ? A.ui.best() : '', 480, 254);
    if (!win && A.hurtLog && A.hurtLog.length) {
      // 死因：最後幾次是被什麼打的
      ctx.font = '14px monospace';
      ctx.fillStyle = '#ff9a8a';
      ctx.fillText(
        '最後幾次受傷：' +
          A.hurtLog
            .slice(-4)
            .map(h => aHurtName(h.by) + ' −' + h.n)
            .join('　→　'),
        480,
        278,
      );
    }
    const S = TL.log ? TL.summary() : null;
    if (S) {
      ctx.font = '14px monospace';
      ctx.fillStyle = '#cde';
      let y = 304;
      for (const k of AR.weaponOrder) {
        const w = S.weapons[k];
        if (!w || !w.shots) continue;
        ctx.fillText(
          aWbase(k).name +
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
/* 被菁英抓住時的提示 */
function aDrawGrab() {
  if (!A.grab) return;
  const k = A.grab.t / AR.elite.grabber.hold;
  ctx.fillStyle = 'rgba(120,0,160,0.28)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px monospace';
  ctx.fillStyle = Math.sin(A.t * 20) > 0 ? '#fff' : '#f0a0ff';
  ctx.fillText('被抓住了！按 F 或右鍵推開', 480, 250);
  rect(330, 268, 300, 10, '#2a0a30');
  rect(330, 268, 300 * k, 10, '#d060ff');
  ctx.textAlign = 'left';
}
function aDrawCrosshair() {
  // 準心
  if (A.phase === 'wave' && A.chg) {
    // 蓄力：準心外面一圈慢慢繞滿，滿了會閃
    const k = clamp(A.chg.t / AR.charge.t, 0, 1),
      full = k >= 1;
    ctx.strokeStyle = '#0b0a10';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(G.mouse.x, G.mouse.y, 22, 0, 6.29);
    ctx.stroke();
    ctx.strokeStyle = full ? (Math.sin(A.t * 30) > 0 ? '#ffffff' : '#ffd24a') : '#ffd24a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(G.mouse.x, G.mouse.y, 22, -1.57, -1.57 + 6.283 * k);
    ctx.stroke();
  }
  if (A.phase === 'wave') {
    const x = G.mouse.x,
      y = G.mouse.y,
      w = aWbase(A.weapon),
      k = A.recoil * 6 + A.heat * (w.heat || 0) * 2,
      mo = aMouse();
    // 準心顏色：壓在可打的東西上＝紅，爆頭/弱點＝金，否則白。外加黑邊，在白色的怪身上也看得見
    let col = '#fff';
    for (const pr of A.projs)
      if (!pr.dead && pr.t >= 0) {
        const pp = aProjPos(pr);
        if (Math.hypot(mo.x - pp.x, mo.y - pp.y) <= pp.r + 8) col = '#7fe0c0';
      }
    if (col === '#fff' && !(AR.dark.blind && A.darkK > 0.5)) {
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
  if (A.phase === 'place') return; // 白天佈置工事的預覽：只要場景，不要戰鬥的介面
  aDrawFloatTexts();
  aDrawStatus();
  aDrawBossBars();
  aDrawActionBar();
  aDrawWaveBanner();
  aDrawGrab();
  aDrawPerkCards();
  aDrawEndScreen();
  aDrawCrosshair();
}
