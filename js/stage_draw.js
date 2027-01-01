'use strict';
/* 場景的繪製：背景（每個場景畫一次後快取）與入口當下的樣子。
   遊戲和編輯器共用。每個 bg… 函式畫背景的一層；aBuildBg 依序呼叫。 */
const ABGS = {}; // 場景 id → 畫好的背景

/* 後牆。wallStyle：paper 壁紙｜brick 磚牆｜tile 磁磚｜concrete 水泥 */
function bgWall(c, S) {
  const Wl = S.wall;
  if (S.wallStyle === 'paper') return bgWallPaper(c, S);
  for (let y = 0; y < 118; y++) ar(c, 0, y, LW, 1, y < 50 ? Wl[0] : y < 78 ? Wl[1] : Wl[2]);
  if (S.wallStyle === 'brick') {
    for (let y = 36, r = 0; y < 118; y += 8, r++) {
      ar(c, 0, y, LW, 1, Wl[0]);
      for (let x = r % 2 ? -8 : 0; x < LW; x += 16) {
        ar(c, x, y, 1, 8, Wl[0]);
        if ((x * 7 + r * 13) % 5 === 0) ar(c, x + 2, y + 2, 12, 5, Wl[3]);
        else if ((x * 3 + r * 5) % 7 === 0) ar(c, x + 2, y + 2, 12, 5, Wl[1]);
      }
    }
  } else if (S.wallStyle === 'tile') {
    for (let y = 36; y < 118; y += 12) ar(c, 0, y, LW, 1, Wl[4]);
    for (let x = 0; x < LW; x += 12) ar(c, x, 36, 1, 82, Wl[4]);
    for (let i = 0; i < 46; i++) ar(c, ((i * 131) % 40) * 12 + 1, 37 + ((i * 7) % 6) * 12, 11, 11, i % 3 ? Wl[3] : Wl[0]);
  } else {
    for (let x = 60; x < LW; x += 120) ar(c, x, 36, 1, 82, Wl[0]);
    ar(c, 0, 76, LW, 1, Wl[3]);
    for (let i = 0; i < 70; i++) ar(c, (i * 97) % LW, 38 + ((i * 41) % 78), 2 + (i % 4), 1, i % 2 ? Wl[3] : Wl[0]);
    for (let i = 0; i < 6; i++) ar(c, 30 + i * 83, 36, 3 + (i % 3), 14 + ((i * 11) % 30), Wl[0]); // 水漬
  }
}
function bgWallPaper(c, S) {
  const Wl = S.wall;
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
}
/* 天花板：一條有樑的深色帶，爬牆者會倒掛在這裡 */
function bgCeiling(c, S) {
  const Wl = S.wall,
    Wn = S.wains;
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
}
/* 腰牆（牆的下半段） */
function bgWainscot(c, S) {
  const Wn = S.wains;
  if (S.wallStyle !== 'paper') {
    ar(c, 0, 118, LW, 30, Wn[0]);
    ar(c, 0, 118, LW, 2, Wn[1]);
    ar(c, 0, 132, LW, 1, Wn[2]);
    ar(c, 0, 145, LW, 3, Wn[1]);
    ar(c, 0, 147, LW, 1, '#0d0b12');
    return;
  }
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
}
/* 地板。floorStyle：wood 木板｜tile 棋盤磁磚｜concrete 水泥 */
function bgFloor(c, S) {
  const F = S.floor;
  if (S.floorStyle === 'wood') return bgFloorWood(c, S);
  for (let y = FLOOR0, row = 0, next = FLOOR0 + 3, hh = 3; y < LH; y++) {
    if (y >= next) {
      row++;
      hh = Math.min(26, hh * 1.38);
      next += hh;
    }
    const k = (y - FLOOR0) / (LH - FLOOR0);
    if (S.floorStyle === 'tile') {
      const cw = lerp(30, 86, k);
      for (let col = -9; col < 9; col++) ar(c, 240 + col * cw, y, cw + 1, 1, (col + row) & 1 ? F[1] : F[3]);
    } else ar(c, 0, y, LW, 1, k < 0.15 ? F[0] : k < 0.4 ? F[1] : k < 0.7 ? F[2] : F[3]);
  }
  if (S.floorStyle === 'concrete') {
    for (let i = 0; i < 300; i++) {
      const y = FLOOR0 + ((i * 53) % (LH - FLOOR0));
      ar(c, (i * 97) % LW, y, 1 + (i % 3), 1, i % 3 ? F[0] : F[3]);
    }
    c.strokeStyle = F[0];
    c.lineWidth = 1;
    for (const [x0, y0, x1, y1, x2, y2] of [
      [60, 160, 110, 190, 96, 230],
      [380, 152, 350, 200, 400, 250],
      [230, 200, 262, 226, 250, 262],
    ]) {
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    } // 裂縫
  }
}
function bgFloorWood(c, S) {
  const F = S.floor;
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
}
/* 地毯（場景的 rug 設為 null 就沒有） */
function bgRug(c, S) {
  if (!S.rug) return;
  const Wn = S.wains;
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
}
/* 後牆上的入口：窗、門、通風口的框。開關、破掉的樣子由 aDrawEntrances 每幀畫 */
function bgWindow(c, S, x) {
  const wx = x - 27,
    Wl = S.wall,
    Wn = S.wains;
  ar(c, wx - 5, 53, 64, 66, '#0c0e18');
  ar(c, wx - 3, 55, 60, 62, Wn[1]);
  ar(c, wx, 58, 54, 56, '#16233c');
  if (S.windowStyle === 'stained') {
    // 彩繪玻璃：一格一格的色塊，中間一個光環
    const cols = ['#7a2030', '#20407a', '#806a20', '#2a6a4a', '#5a2a70'];
    for (let gy = 0; gy < 7; gy++)
      for (let gx = 0; gx < 6; gx++) ar(c, wx + gx * 9, 58 + gy * 8, 9, 8, cols[(gx * 3 + gy * 2 + ((gx * gy) % 3)) % 5]);
    for (let gx = 0; gx <= 6; gx++) ar(c, wx + gx * 9, 58, 1, 56, '#0c0e18');
    for (let gy = 0; gy <= 7; gy++) ar(c, wx, 58 + gy * 8, 54, 1, '#0c0e18');
    c.fillStyle = '#e8d890';
    c.beginPath();
    c.arc(wx + 27, 78, 8, 0, 6.28);
    c.fill();
    c.fillStyle = '#b89040';
    c.beginPath();
    c.arc(wx + 27, 78, 5, 0, 6.28);
    c.fill();
    ar(c, wx - 6, 114, 66, 5, Wn[1]);
    return;
  }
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
function bgDoor(c, S, x) {
  ar(c, x - 29, 56, 58, 92, '#0c0e18');
  ar(c, x - 27, 58, 54, 90, '#4a3a30');
  ar(c, x - 23, 62, 46, 86, '#2c2028');
}
function bgVent(c, S, x) {
  ar(c, x - 14, 130, 28, 17, '#0c0e18');
  ar(c, x - 12, 132, 24, 13, '#3a3f4c');
}
/* 牆上的裝飾。每個函式的 x 都是左邊緣 */
const BG_DECOR = {
  shelf(c, S, x) {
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
  },
  cabinet(c, S, x0) {
    const x = x0 + 2;
    ar(c, x - 2, 100, 72, 48, '#0e0c12');
    ar(c, x, 102, 68, 46, '#33241e');
    ar(c, x, 102, 68, 2, '#4e382c');
    ar(c, x + 4, 110, 28, 34, '#281b17');
    ar(c, x + 36, 110, 28, 34, '#281b17');
    ar(c, x + 16, 125, 3, 4, '#b09050');
    ar(c, x + 48, 125, 3, 4, '#b09050');
    if (!(S.dark > 0.5)) {
      ar(c, x + 30, 84, 8, 18, '#5a4a30');
      ar(c, x + 22, 70, 24, 15, '#d8c08a');
      ar(c, x + 22, 70, 24, 2, '#f2e2b0');
      ar(c, x + 26, 100, 16, 2, '#5a4a30');
    } // 檯燈（暗的場景沒有）
    else {
      ar(c, x + 32, 86, 4, 16, '#cfcfd6');
      ar(c, x + 32, 82, 4, 4, '#ffb030');
    } // 改放一根蠟燭
  },
  picture(c, S, x) {
    ar(c, x, 62, 30, 36, '#0c0e18');
    ar(c, x + 2, 64, 26, 32, '#6a5a40');
    ar(c, x + 5, 67, 20, 26, '#1e2a24');
    c.fillStyle = '#4a6a5a';
    c.beginPath();
    c.arc(x + 15, 82, 6, 0, 6.28);
    c.fill();
    ar(c, x + 10, 87, 10, 6, '#2a3a34');
  },
  frame(c, S, x) {
    ar(c, x, 60, 22, 26, '#0c0e18');
    ar(c, x + 2, 62, 18, 22, '#6a5a40');
    ar(c, x + 5, 65, 12, 16, '#2a2030');
  },
  clock(c, S, x) {
    c.fillStyle = '#0c0e18';
    c.beginPath();
    c.arc(x + 11, 66, 11, 0, 6.28);
    c.fill();
    c.fillStyle = '#d8d0b8';
    c.beginPath();
    c.arc(x + 11, 66, 9, 0, 6.28);
    c.fill();
    ar(c, x + 11, 60, 1, 7, '#1a1410');
    ar(c, x + 11, 66, 5, 1, '#1a1410');
  },
  locker(c, S, x) {
    ar(c, x - 2, 60, 48, 88, '#0c0e12');
    for (let i = 0; i < 2; i++) {
      const lx = x + i * 22;
      ar(c, lx, 62, 21, 86, '#4a5660');
      ar(c, lx, 62, 21, 1, '#6a7884');
      ar(c, lx + 20, 62, 1, 86, '#2e363e');
      for (let v = 0; v < 3; v++) ar(c, lx + 5, 68 + v * 4, 11, 1, '#1e242a');
      ar(c, lx + 16, 104, 2, 6, '#c8ccd0');
    }
  },
  pipes(c, S, x) {
    for (const [dx, col] of [
      [0, '#5a4a3a'],
      [10, '#3e4a52'],
      [24, '#5a4a3a'],
    ]) {
      ar(c, x + dx, 30, 6, 118, '#0c0c10');
      ar(c, x + dx + 1, 30, 4, 118, col);
      ar(c, x + dx + 1, 30, 1, 118, '#8a7a66');
      for (let y = 52; y < 140; y += 38) ar(c, x + dx - 1, y, 8, 4, '#20242a');
    }
    ar(c, x, 96, 60, 5, '#0c0c10');
    ar(c, x, 97, 60, 3, '#3e4a52');
    c.fillStyle = '#a03020';
    c.beginPath();
    c.arc(x + 44, 98, 5, 0, 6.28);
    c.fill(); // 閥門
  },
  crates(c, S, x) {
    const box = (bx, by, w, h) => {
      ar(c, bx - 1, by - 1, w + 2, h + 2, '#0c0a08');
      ar(c, bx, by, w, h, '#6a4c30');
      ar(c, bx, by, w, 2, '#8a6a44');
      ar(c, bx + 2, by + 4, w - 4, 1, '#4a3420');
      ar(c, bx + 2, by + h - 5, w - 4, 1, '#4a3420');
    };
    box(x, 120, 26, 28);
    box(x + 26, 126, 24, 22);
    box(x + 8, 98, 24, 22);
  },
  /* 冷飲冰箱：亮著的玻璃門，裡面一排排飲料 */
  fridge(c, S, x) {
    ar(c, x - 2, 46, 58, 102, '#0a0c10');
    ar(c, x, 48, 54, 100, '#c8d0d8');
    ar(c, x, 48, 54, 9, '#2a5a8a');
    ar(c, x + 6, 51, 42, 3, '#e8f0ff');
    for (let dn = 0; dn < 2; dn++) {
      const dx = x + 2 + dn * 26;
      ar(c, dx, 59, 24, 84, '#0c1a22');
      ar(c, dx + 1, 60, 22, 82, '#bfe4ee');
      for (let r = 0; r < 5; r++) {
        ar(c, dx + 1, 74 + r * 16, 22, 2, '#7a8a94');
        for (let k = 0; k < 5; k++)
          ar(c, dx + 2 + k * 4, 64 + r * 16, 3, 10, ['#d83030', '#30a050', '#e0b020', '#3060c0', '#e07020'][(k + r + dn) % 5]);
      }
      ar(c, dx + (dn ? 2 : 20), 96, 2, 12, '#5a6a74');
    }
    ar(c, x, 143, 54, 5, '#5a6a74');
  },
  magrack(c, S, x) {
    ar(c, x - 1, 84, 42, 64, '#0c0c10');
    ar(c, x, 85, 40, 63, '#4a4038');
    for (let r = 0; r < 3; r++) {
      const y = 88 + r * 20;
      for (let k = 0; k < 4; k++) {
        ar(c, x + 2 + k * 9.5, y, 8, 14, ['#c83a3a', '#e8e0c8', '#3a6ac8', '#e0a030', '#5ab070'][(k + r * 2) % 5]);
        ar(c, x + 3 + k * 9.5, y + 2, 6, 4, '#1a1a20');
      }
      ar(c, x, y + 14, 40, 3, '#2a2420');
    }
  },
  counter(c, S, x) {
    ar(c, x - 1, 112, 68, 36, '#0c0c10');
    ar(c, x, 113, 66, 35, '#5a4a3a');
    ar(c, x, 113, 66, 3, '#8a7a66');
    for (let k = 0; k < 4; k++) ar(c, x + 4 + k * 16, 120, 12, 24, '#4a3c2e');
    ar(c, x + 10, 96, 22, 17, '#1a1c22');
    ar(c, x + 12, 98, 18, 8, '#3a8a5a');
    ar(c, x + 12, 108, 18, 3, '#8a8e98');
    ar(c, x + 42, 102, 14, 11, '#c8b890');
    ar(c, x + 44, 99, 10, 3, '#a03020'); // 收銀機與零食盒
  },
  vending(c, S, x) {
    ar(c, x - 1, 56, 42, 92, '#0a0a0e');
    ar(c, x, 57, 40, 91, '#8a2a2a');
    ar(c, x, 57, 40, 2, '#c84a4a');
    ar(c, x + 3, 62, 24, 52, '#101820');
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++)
        ar(c, x + 5 + k * 5.5, 65 + r * 12, 4, 8, ['#e0b020', '#30a050', '#e8e8f0', '#3060c0'][(k + r) % 4]);
    ar(c, x + 30, 64, 7, 10, '#1a1a20');
    ar(c, x + 31, 66, 5, 2, '#7fe0c0');
    ar(c, x + 30, 80, 7, 3, '#c8ccd0');
    ar(c, x + 5, 124, 22, 12, '#1a1012');
  },
  /* 聖母像：壁龕裡一尊披著頭巾的立像 */
  statue(c, S, x) {
    const poly = (col, pts) => {
      c.fillStyle = col;
      c.beginPath();
      pts.forEach(([px, py], i) => (i ? c.lineTo(x + px, py) : c.moveTo(x + px, py)));
      c.fill();
    };
    ar(c, x - 1, 60, 34, 88, '#0c0a10');
    ar(c, x, 60, 32, 88, '#2a2430');
    c.fillStyle = '#2a2430';
    c.beginPath();
    c.arc(x + 16, 62, 16, 3.14, 0);
    c.fill();
    ar(c, x + 4, 138, 24, 10, '#6a6470');
    ar(c, x + 4, 138, 24, 2, '#8a8490');
    poly('#c8c4d0', [
      [16, 74],
      [25, 138],
      [7, 138],
    ]); // 長袍
    poly('#7a90c0', [
      [16, 66],
      [24, 104],
      [20, 136],
      [12, 136],
      [8, 104],
    ]); // 頭巾與披肩
    c.fillStyle = '#e8dcc8';
    c.beginPath();
    c.arc(x + 16, 76, 4, 0, 6.28);
    c.fill();
    ar(c, x + 13, 96, 6, 5, '#e8dcc8'); // 合十的手
    c.strokeStyle = '#d8b850';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x + 16, 75, 8, 3.5, 5.9);
    c.stroke(); // 光環
  },
  cross(c, S, x) {
    ar(c, x + 9, 44, 8, 62, '#0c0a10');
    ar(c, x, 58, 26, 8, '#0c0a10');
    ar(c, x + 10, 45, 6, 60, '#7a5a34');
    ar(c, x + 1, 59, 24, 6, '#7a5a34');
    ar(c, x + 10, 45, 2, 60, '#a8845a');
    ar(c, x + 1, 59, 24, 2, '#a8845a');
  },
  candles(c, S, x) {
    ar(c, x + 11, 104, 4, 40, '#3a3026');
    ar(c, x + 4, 142, 18, 6, '#3a3026');
    ar(c, x, 102, 26, 3, '#8a7040');
    for (let k = 0; k < 3; k++) {
      const cx = x + 2 + k * 10,
        up = k === 1 ? 6 : 0;
      ar(c, cx, 90 - up, 3, 12 + up, '#e8e0d0');
      ar(c, cx, 86 - up, 3, 4, '#ffb030');
      ar(c, cx + 1, 84 - up, 1, 2, '#fff2a0');
    }
  },
  altar(c, S, x) {
    ar(c, x - 1, 104, 72, 44, '#0c0a10');
    ar(c, x, 105, 70, 43, '#5a4a40');
    ar(c, x - 2, 103, 74, 5, '#e8e0d0');
    ar(c, x + 4, 108, 62, 10, '#7a2030');
    ar(c, x + 31, 118, 8, 24, '#d8b850');
    ar(c, x + 25, 126, 20, 6, '#d8b850');
    ar(c, x + 28, 90, 14, 13, '#d8b850');
    ar(c, x + 31, 86, 8, 5, '#d8b850'); // 聖杯
  },
  boiler(c, S, x) {
    ar(c, x - 1, 62, 54, 86, '#0a0a0c');
    ar(c, x, 63, 52, 85, '#4a4038');
    ar(c, x, 63, 6, 85, '#6a5a4c');
    ar(c, x + 46, 63, 6, 85, '#2e2824');
    for (let y = 70; y < 144; y += 18) ar(c, x, y, 52, 2, '#2e2824');
    ar(c, x + 14, 112, 24, 22, '#14100c');
    ar(c, x + 16, 114, 20, 18, '#e06a20');
    ar(c, x + 19, 120, 14, 12, '#ffc040');
    c.fillStyle = '#e8e8e0';
    c.beginPath();
    c.arc(x + 26, 84, 7, 0, 6.28);
    c.fill();
    ar(c, x + 26, 79, 1, 6, '#a03020'); // 壓力錶
    ar(c, x + 20, 30, 10, 34, '#3a3430');
  },
  tires(c, S, x) {
    const ring = (cx, cy, rx, ry, col) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, 6.28);
      c.fill();
    };
    for (const [dx, dy] of [
      [0, 0],
      [22, 0],
      [11, -18],
    ]) {
      ring(x + 12 + dx, 136 + dy, 13, 12, '#08080a');
      ring(x + 12 + dx, 136 + dy, 11, 10, '#1e1e22');
      ring(x + 12 + dx, 136 + dy, 5, 4.5, '#4a4a52');
    }
  },
  toolboard(c, S, x) {
    ar(c, x - 1, 56, 60, 44, '#0c0c10');
    ar(c, x, 57, 58, 42, '#6a5238');
    for (let k = 0; k < 6; k++) for (let r = 0; r < 4; r++) ar(c, x + 4 + k * 9, 61 + r * 10, 1, 1, '#2a2018');
    ar(c, x + 6, 62, 3, 22, '#a8acb4');
    ar(c, x + 3, 62, 9, 5, '#a8acb4'); // 鎚子
    ar(c, x + 20, 64, 2, 24, '#c84030');
    ar(c, x + 17, 62, 8, 4, '#8a8e98'); // 螺絲起子
    c.strokeStyle = '#a8acb4';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x + 40, 72, 7, 0.6, 5.6);
    c.stroke(); // 扳手
    ar(c, x + 30, 88, 22, 6, '#3a3e48');
  },
  mapboard(c, S, x) {
    ar(c, x - 1, 56, 50, 46, '#0c0e18');
    ar(c, x, 57, 48, 44, '#e0dccc');
    ar(c, x, 57, 48, 6, '#2a5a8a');
    c.lineWidth = 2;
    for (const [x0, y0, x1, y1, col] of [
      [4, 76, 40, 76, '#c83a3a'],
      [8, 68, 8, 96, '#3a6ac8'],
      [14, 92, 44, 70, '#30a050'],
    ]) {
      c.strokeStyle = col;
      c.beginPath();
      c.moveTo(x + x0, y0);
      c.lineTo(x + x1, y1);
      c.stroke();
    }
    for (const [dx, dy] of [
      [8, 76],
      [24, 76],
      [38, 76],
      [8, 90],
      [28, 82],
    ])
      ar(c, x + dx - 1, dy - 1, 3, 3, '#1a1a20');
  },
  medcab(c, S, x) {
    ar(c, x - 1, 54, 46, 94, '#0a0c10');
    ar(c, x, 55, 44, 93, '#d0d8dc');
    ar(c, x + 2, 58, 40, 50, '#9ac8d0');
    for (let r = 0; r < 3; r++) {
      ar(c, x + 2, 72 + r * 16, 40, 2, '#8a9aa0');
      for (let k = 0; k < 6; k++)
        ar(
          c,
          x + 4 + k * 6.3,
          62 + r * 16 + (k % 2) * 2,
          4,
          10 - (k % 2) * 2,
          ['#e8e8f0', '#c87030', '#3a8ac8', '#e8e8f0', '#50a070', '#a03020'][(k + r) % 6],
        );
    }
    ar(c, x + 21, 58, 1, 50, '#6a7a80');
    ar(c, x + 16, 118, 12, 3, '#c83030');
    ar(c, x + 20.5, 114, 3, 11, '#c83030'); // 紅十字
  },
  poster(c, S, x) {
    ar(c, x - 1, 59, 26, 36, '#0c0e18');
    ar(c, x, 60, 24, 34, '#c8b890');
    ar(c, x + 3, 64, 18, 10, '#a03020');
    for (let i = 0; i < 4; i++) ar(c, x + 3, 78 + i * 4, 18 - (i % 2) * 6, 1, '#4a4030');
  },
};
/* 窗外月光落在地板上 */
function bgMoonlight(c, S) {
  c.globalAlpha = 0.08;
  c.fillStyle = '#a8c8ff';
  for (const e of S.ents) {
    if (e.type !== 'window') continue;
    const wx = e.x - 27;
    c.beginPath();
    c.moveTo(wx, FLOOR0);
    c.lineTo(wx + 54, FLOOR0);
    c.lineTo(wx + 54 + (wx < 240 ? 70 : -10), 222);
    c.lineTo(wx + (wx < 240 ? 10 : -70), 222);
    c.fill();
  }
  c.globalAlpha = 1;
}
/* 近景：左下沙發扶手、右下桌角（壓暗，做出景深） */
function bgForeground(c) {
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
}
/* 場景專屬入口的框（門板、捲門本身由 ENT_DRAW 每幀畫） */
const BG_ENT = {
  shutter(c, S, x) {
    ar(c, x - 39, 58, 78, 90, '#0a0a0e');
    ar(c, x - 37, 60, 74, 88, '#4a4e58');
    ar(c, x - 35, 66, 70, 82, '#050508');
    ar(c, x - 37, 60, 74, 6, '#6a6e7a'); // 捲門箱
  },
  elevator(c, S, x) {
    ar(c, x - 31, 50, 62, 98, '#0a0a0e');
    ar(c, x - 29, 52, 58, 96, '#8a8e98');
    ar(c, x - 25, 62, 50, 86, '#050508');
    ar(c, x - 10, 54, 20, 6, '#101418'); // 樓層顯示
    ar(c, x + 33, 96, 5, 8, '#2a2e38');
    ar(c, x + 34, 98, 3, 2, '#e0b020');
  },
  train(c, S, x) {
    // 車廂：門的兩側是一排亮著的車窗
    ar(c, x - 70, 56, 140, 92, '#2a3a44');
    ar(c, x - 70, 56, 140, 3, '#4a6070');
    ar(c, x - 70, 118, 140, 4, '#d8b020');
    for (const dx of [-64, 30]) {
      ar(c, x + dx, 68, 34, 30, '#0c1218');
      ar(c, x + dx + 1, 69, 32, 28, '#bfe0c8');
      ar(c, x + dx + 16, 69, 1, 28, '#2a3a44');
    }
    ar(c, x - 25, 60, 50, 88, '#0a0a0e');
    ar(c, x - 23, 62, 46, 86, '#050508');
  },
};
function aBuildBg(id) {
  const S = AR.stages[id],
    cv2 = document.createElement('canvas');
  cv2.width = LW;
  cv2.height = LH;
  const c = cv2.getContext('2d');
  bgWall(c, S);
  bgCeiling(c, S);
  bgWainscot(c, S);
  bgFloor(c, S);
  bgRug(c, S);
  for (const e of S.ents) {
    if (e.type === 'window') bgWindow(c, S, e.x);
    else if (e.type === 'door') bgDoor(c, S, e.x);
    else if (e.type === 'vent') bgVent(c, S, e.x);
    else if (BG_ENT[e.type]) BG_ENT[e.type](c, S, e.x);
  }
  for (const [kind, x] of S.decor) if (BG_DECOR[kind]) BG_DECOR[kind](c, S, x);
  bgMoonlight(c, S);
  bgForeground(c);
  return cv2;
}

/* 入口當下的樣子。st＝每個入口的狀態 { open 0..1, bang 剩餘的震動秒數, broken 窗玻璃破了 }，以入口 id 為鍵；t＝目前時間（閃爍用） */
function aDrawEntrances(c, S, st, t) {
  for (const e of S.ents) {
    const s = st[e.id] || {},
      j = s.bang > 0 ? Math.round(rand(-1, 1)) : 0;
    ENT_DRAW[e.type](c, e, s, j);
    // 開在房間中間的入口：怪要出來之前閃一個「！」
    if (ENT_TYPES[e.type].enter && s.bang > 0 && Math.sin(t * 28) > -0.3) {
      const R = aEntRect(e),
        x = e.type === 'side' ? (e.side < 0 ? 24 : LW - 26) : R.x + R.w / 2 - 1,
        y = e.type === 'hole' ? R.y + R.h + 4 : R.y - 16;
      ar(c, x - 1, y - 1, 5, 13, '#000');
      ar(c, x, y, 3, 7, '#ff3030');
      ar(c, x, y + 9, 3, 2, '#ff3030');
    }
  }
}
/* 左右兩片門板往兩邊滑開（電梯、列車） */
function entSlideDoors(c, e, open, col, stripe) {
  const T = ENT_TYPES[e.type],
    x = e.x - T.w / 2,
    half = T.w / 2,
    w = half * (1 - clamp(open, 0, 1));
  if (w < 1) return;
  for (const [px, edge] of [
    [x, x + w - 1],
    [x + T.w - w, x + T.w - w],
  ]) {
    ar(c, px, T.y, w, T.h, col);
    ar(c, edge, T.y, 1, T.h, '#0a0a0e');
    if (stripe) ar(c, px, T.y + 56, w, 4, stripe);
    if (w > 10) ar(c, px + w / 2 - 4, T.y + 10, 8, 22, '#9ac8d0');
  }
}
const ENT_DRAW = {
  /* 冰櫃：平常就是背景那台冰箱；有東西要出來時門打開、裡面是黑的、冒冷氣 */
  fridge(c, e, s) {
    const k = Math.max(clamp(s.open, 0, 1), s.bang > 0 ? 0.5 : 0);
    if (k <= 0) return;
    ar(c, e.x - 11, 60, 22, 82, '#06090c');
    ar(c, e.x - 11, 60, Math.max(2, Math.round(22 * (1 - k) * 0.5)), 82, '#bfe4ee'); // 甩開的門板
    ar(c, e.x - 11, 60, 1, 82, '#5a6a74');
    for (let i = 0; i < 6; i++) {
      const t = (performance.now() / 900 + i * 0.17) % 1;
      c.fillStyle = 'rgba(200,235,255,' + (0.3 * (1 - t)).toFixed(2) + ')';
      c.fillRect(Math.round(e.x - 14 + i * 5 + Math.sin(i * 3 + t * 6) * 3), Math.round(138 + t * 14), 8, 4); // 冷氣往下流
    }
  },
  /* 鐵捲門：被撞開後往上捲 */
  shutter(c, e, s, j) {
    const h = 82 * (1 - clamp(s.open, 0, 1));
    for (let y = 0; y < h; y += 4) {
      ar(c, e.x - 35 + j, 66 + y, 70, 3, '#7a7e8a');
      ar(c, e.x - 35 + j, 66 + y + 3, 70, 1, '#3a3e48');
    }
    if (h > 8) ar(c, e.x - 6 + j, 66 + h - 6, 12, 3, '#2a2e38');
  },
  elevator(c, e, s) {
    entSlideDoors(c, e, s.open, '#a8acb4');
    ar(c, e.x - 8, 55, 16, 4, s.bang > 0 ? '#ffb020' : '#3a1a10'); // 到站時樓層燈亮
  },
  train(c, e, s) {
    entSlideDoors(c, e, s.open, '#4a6070', '#d8b020');
    if (s.bang > 0 && Math.sin(s.bang * 40) > 0) ar(c, e.x - 70, 52, 140, 3, '#fff2a0'); // 進站的燈
  },
  /* 被車撞破的牆：撞進來之前牆在震，之後是一個破口，車頭卡在裡面 */
  crash(c, e, s) {
    const x = e.x;
    if (s.sealed) {
      if (!(s.bang > 0)) return;
      c.strokeStyle = '#0a0a0e';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - 20, 80);
      c.lineTo(x - 4, 100);
      c.lineTo(x - 12, 124);
      c.moveTo(x - 4, 100);
      c.lineTo(x + 18, 112);
      c.stroke();
      c.globalAlpha = 0.5;
      ar(c, x - 22, 112, 10, 6, '#fff2a0');
      ar(c, x + 12, 112, 10, 6, '#fff2a0');
      c.globalAlpha = 1;
      return;
    }
    c.fillStyle = '#030306';
    c.beginPath();
    c.moveTo(x - 33, 148);
    c.lineTo(x - 36, 100);
    c.lineTo(x - 22, 78);
    c.lineTo(x - 4, 72);
    c.lineTo(x + 16, 76);
    c.lineTo(x + 34, 96);
    c.lineTo(x + 33, 148);
    c.fill();
    ar(c, x - 26, 104, 52, 30, '#6a2420'); // 車頭
    ar(c, x - 26, 104, 52, 3, '#a03a30');
    ar(c, x - 22, 90, 44, 15, '#1a2630');
    ar(c, x - 20, 92, 40, 11, '#3a5060');
    ar(c, x - 28, 132, 56, 6, '#8a8e98');
    ar(c, x - 23, 118, 9, 6, '#fff2a0');
    ar(c, x + 14, 118, 9, 6, Math.sin(Date.now() / 90) > 0.6 ? '#5a5030' : '#fff2a0');
    ar(c, x - 8, 120, 16, 8, '#14161c');
    for (const [dx, dy] of [
      [-38, 142],
      [36, 140],
      [-30, 146],
    ])
      ar(c, x + dx, dy, 6, 4, '#5a4a3a'); // 碎磚
  },
  door(c, e, s, j) {
    const x = e.x - 23;
    if (s.open) {
      ar(c, x, 62, 46, 86, '#030306');
      ar(c, x, 62, 9, 86, '#241a20');
      ar(c, x, 62, 1, 86, '#4a3a30');
      return;
    }
    ar(c, x + j, 62, 46, 86, '#3a2a26');
    for (let r = 0; r < 2; r++) {
      ar(c, x + 5 + j, 68 + r * 42, 36, 34, '#2e201e');
      ar(c, x + 5 + j, 68 + r * 42, 36, 1, '#4e3a32');
    }
    ar(c, x + 38 + j, 106, 3, 5, '#b09050');
  },
  window(c, e, s) {
    if (!s.broken) return;
    const wx = e.x - 27;
    ar(c, wx, 58, 54, 56, '#05070c');
    c.fillStyle = '#7fa8d8';
    for (const [x0, y0, x1, y1, x2, y2] of [
      [0, 0, 14, 0, 0, 16],
      [54, 0, 40, 0, 54, 12],
      [0, 56, 0, 42, 10, 56],
      [54, 56, 54, 44, 42, 56],
      [20, 0, 30, 0, 24, 9],
    ]) {
      c.beginPath();
      c.moveTo(wx + x0, 58 + y0);
      c.lineTo(wx + x1, 58 + y1);
      c.lineTo(wx + x2, 58 + y2);
      c.fill();
    } // 窗框上殘留的碎玻璃
  },
  vent(c, e, s) {
    const x = e.x - 12;
    if (s.open) ar(c, x, 132, 24, 13, '#030306');
    else for (let i = 0; i < 5; i++) ar(c, x + 2 + i * 5, 133, 2, 11, '#14161e');
  },
  /* 地板暗門：關著是一塊有鐵框的木蓋，打開後蓋子掀到後面 */
  hatch(c, e, s, j) {
    const R = aEntRect(e);
    ar(c, R.x - 2, R.y - 2, R.w + 4, R.h + 4, '#0a0a0c');
    if (s.open) {
      ar(c, R.x, R.y, R.w, R.h, '#020203');
      ar(c, R.x, R.y - R.h * 0.9, R.w, R.h * 0.8, '#3a2c20');
      ar(c, R.x, R.y - R.h * 0.9, R.w, 1, '#6a5238');
      return;
    }
    ar(c, R.x + j, R.y, R.w, R.h, '#4a3828');
    ar(c, R.x + j, R.y, R.w, 1, '#7a6044');
    for (let i = 1; i < 4; i++) ar(c, R.x + j + (R.w * i) / 4, R.y, 1, R.h, '#2a2018');
    ar(c, R.x + j + R.w / 2 - 3, R.y + R.h / 2 - 1, 6, 2, '#b0b4bc');
  },
  /* 天花板破洞：一個不規則的黑洞，快有東西下來時會掉灰 */
  hole(c, e, s) {
    const R = aEntRect(e),
      cx = R.x + R.w / 2;
    c.fillStyle = '#000';
    c.beginPath();
    c.moveTo(cx - 19, 12);
    c.lineTo(cx - 11, 5);
    c.lineTo(cx + 2, 7);
    c.lineTo(cx + 14, 4);
    c.lineTo(cx + 20, 14);
    c.lineTo(cx + 13, 27);
    c.lineTo(cx - 2, 24);
    c.lineTo(cx - 14, 28);
    c.fill();
    ar(c, cx - 22, 16, 5, 1, '#2a2e3a');
    ar(c, cx + 18, 20, 6, 1, '#2a2e3a');
    ar(c, cx - 8, 28, 1, 5, '#2a2e3a');
    if (s.bang > 0) for (let i = 0; i < 7; i++) ar(c, cx - 14 + i * 4.5, 30 + ((s.bang * 160 + i * 23) % 60), 1, 2, '#8a8478');
  },
  /* 側門：畫面邊緣的一道門框 */
  side(c, e, s) {
    const R = aEntRect(e),
      L = e.side < 0;
    ar(c, L ? 0 : R.x - 3, R.y - 3, R.w + 3, R.h + 3, '#0a0a0e');
    ar(c, L ? 0 : R.x, R.y, R.w, R.h, s.open ? '#020203' : '#1a1c24');
    ar(c, L ? R.w : R.x - 3, R.y - 3, 3, R.h + 3, '#4a4038');
    ar(c, L ? 0 : R.x - 3, R.y - 3, R.w + 3, 3, '#4a4038');
    if (!s.open) for (let i = 0; i < 3; i++) ar(c, L ? 2 : R.x + 2, R.y + 6 + (i * R.h) / 3, R.w - 4, 1, '#2c303c');
  },
};
