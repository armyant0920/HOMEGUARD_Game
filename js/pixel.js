'use strict';
/* 像素繪圖引擎（群戰模式用）。
   不靠外部圖檔：每個影格都是在「調色盤索引緩衝區」上用圓、膠囊、多邊形等圖元逐像素畫出來，
   每個部位自帶描邊與三階明暗（暗/中/亮，光從左上來），最後轉成小張 canvas 快取。
   怪物用「骨架＋姿勢」描述：同一份造型規格(spec)配不同姿勢(pose)就得到走路/攻擊/受擊/死亡各格。 */
const PX = {};
(function () {
  /* ---- 索引緩衝區與圖元 ---- */
  function buf(w, h) {
    return { w, h, d: new Uint8Array(w * h) };
  }
  function set(b, x, y, c) {
    x |= 0;
    y |= 0;
    if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.d[y * b.w + x] = c;
  }
  function get(b, x, y) {
    return x >= 0 && y >= 0 && x < b.w && y < b.h ? b.d[y * b.w + x] : 0;
  }
  function ell(b, cx, cy, rx, ry, c) {
    if (rx <= 0 || ry <= 0) return;
    const x0 = Math.floor(cx - rx),
      x1 = Math.ceil(cx + rx),
      y0 = Math.floor(cy - ry),
      y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx,
          dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) set(b, x, y, c);
      }
  }
  function caps(b, x0, y0, x1, y1, r0, r1, c) {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        r = r0 + (r1 - r0) * t;
      ell(b, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, c);
    }
  }
  function rectf(b, x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(b, x + i, y + j, c);
  }
  function tri(b, x0, y0, x1, y1, x2, y2, c) {
    const minx = Math.floor(Math.min(x0, x1, x2)),
      maxx = Math.ceil(Math.max(x0, x1, x2)),
      miny = Math.floor(Math.min(y0, y1, y2)),
      maxy = Math.ceil(Math.max(y0, y1, y2));
    const e = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    for (let y = miny; y <= maxy; y++)
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5,
          py = y + 0.5,
          a = e(x0, y0, x1, y1, px, py),
          bb = e(x1, y1, x2, y2, px, py),
          cc = e(x2, y2, x0, y0, px, py);
        if ((a >= 0 && bb >= 0 && cc >= 0) || (a <= 0 && bb <= 0 && cc <= 0)) set(b, x, y, c);
      }
  }
  function line(b, x0, y0, x1, y1, c) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) set(b, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  /* 帶描邊與明暗的圖元。R＝色階起點索引（R=暗, R+1=中, R+2=亮）；1＝描邊色 */
  function sEll(b, cx, cy, rx, ry, R) {
    ell(b, cx, cy, rx + 1, ry + 1, 1);
    ell(b, cx, cy, rx, ry, R);
    ell(b, cx - rx * 0.14, cy - ry * 0.16, rx * 0.84, ry * 0.82, R + 1);
    if (rx >= 2.5 && ry >= 2.5) {
      if (rx < 9) ell(b, cx - rx * 0.34, cy - ry * 0.4, rx * 0.36, ry * 0.3, R + 2);
      else for (let a = 3.5; a < 4.9; a += 0.5 / rx) set(b, cx + Math.cos(a) * (rx - 1.6), cy + Math.sin(a) * (ry - 1.6), R + 2);
    }
  } // 大塊面：只留左上一道邊光，避免塑膠感
  /* 兩節肢體：先整條描邊再上色，關節才不會變成一顆顆球 */
  function limb(b, x0, y0, x1, y1, x2, y2, r0, r1, r2, R) {
    caps(b, x0, y0, x1, y1, r0 + 1, r1 + 1, 1);
    caps(b, x1, y1, x2, y2, r1 + 1, r2 + 1, 1);
    caps(b, x0, y0, x1, y1, r0, r1, R);
    caps(b, x1, y1, x2, y2, r1, r2, R);
    caps(b, x0 - 0.6, y0 - 0.5, x1 - 0.6, y1 - 0.5, r0 * 0.66, r1 * 0.66, R + 1);
    caps(b, x1 - 0.6, y1 - 0.5, x2 - 0.6, y2 - 0.5, r1 * 0.66, r2 * 0.66, R + 1);
    if (r0 >= 2.6) {
      caps(b, x0 - r0 * 0.45, y0, x1 - r1 * 0.45, y1, 0.6, 0.5, R + 2);
    }
  }
  function sCaps(b, x0, y0, x1, y1, r0, r1, R) {
    caps(b, x0, y0, x1, y1, r0 + 1, r1 + 1, 1);
    caps(b, x0, y0, x1, y1, r0, r1, R);
    caps(b, x0 - 0.6, y0 - 0.5, x1 - 0.6, y1 - 0.5, r0 * 0.68, r1 * 0.68, R + 1);
    if (r0 >= 2.6) caps(b, x0 - r0 * 0.45, y0 - 0.6, x1 - r1 * 0.45, y1 - 0.6, 0.6, 0.5, R + 2);
  }
  /* 一排牙齒：從 (x0,y) 到 (x1,y)，dir=1 朝下、-1 朝上 */
  function teeth(b, x0, x1, y, h, dir, c, step) {
    step = step || 3;
    for (let x = x0; x < x1 - 0.5; x += step) tri(b, x, y, x + step, y, x + step / 2, y + h * dir, c);
  }
  function toCanvas(b, pal) {
    const c = document.createElement('canvas');
    c.width = b.w;
    c.height = b.h;
    const x = c.getContext('2d'),
      im = x.createImageData(b.w, b.h);
    for (let i = 0; i < b.d.length; i++) {
      const p = b.d[i];
      if (!p) continue;
      const col = pal[p] || [255, 0, 255];
      im.data[i * 4] = col[0];
      im.data[i * 4 + 1] = col[1];
      im.data[i * 4 + 2] = col[2];
      im.data[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  function hexs(a) {
    return a.map(h => (h ? [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)] : null));
  }
  /* 白色剪影（受擊閃白用） */
  function flashOf(c) {
    const f = document.createElement('canvas');
    f.width = c.width;
    f.height = c.height;
    const x = f.getContext('2d');
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, f.width, f.height);
    return f;
  }
  /* 原圖上蓋一層半透明的顏色（只蓋在不透明的像素上）。a＝蓋多濃（0–1） */
  function tintOf(c, col, a) {
    const f = document.createElement('canvas');
    f.width = c.width;
    f.height = c.height;
    const x = f.getContext('2d');
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.globalAlpha = a;
    x.fillStyle = col;
    x.fillRect(0, 0, f.width, f.height);
    return f;
  }
  Object.assign(PX, { buf, set, get, ell, caps, rectf, tri, line, sEll, sCaps, limb, teeth, toCanvas, hexs, flashOf, tintOf });

  /* ---- 調色盤：索引 1 描邊；2-4 主體（暗/中/亮）；5-7 特色部位；8 口腔；9 牙/白；10 眼；11 眼光；12 血；13-15 背光側肢體（更暗的一組色階） ---- */
  /* 調色盤的原則：所有怪都是同一種東西變的，所以身體用同一組屍體般的蒼白膚色，各怪只帶一點色偏；
     差別放在外形與特色部位（5–7：露出的肉、酸囊、膿包）。2–4 身體暗/中/亮｜13–15 背光側的肢體 */
  const PAL = {
    shambler: hexs([
      null,
      '#12101a',
      '#7e7a6c',
      '#b9b3a0',
      '#e6e0cc',
      '#6e1c1c',
      '#a83230',
      '#dc6454',
      '#4a0810',
      '#fbfbff',
      '#d01828',
      '#ff7a7a',
      '#8e1018',
      '#4e4b42',
      '#6c685c',
      '#928c7c',
    ]),
    runner: hexs([
      null,
      '#170f1a',
      '#86746a',
      '#c0ab9c',
      '#ead9ca',
      '#6e1c1c',
      '#a83230',
      '#dc6454',
      '#3d0622',
      '#fff6fa',
      '#ff2a70',
      '#ff9cc0',
      '#9c1040',
      '#524640',
      '#70625a',
      '#968478',
    ]),
    spitter: hexs([
      null,
      '#10140e',
      '#7e8068',
      '#b8ba9a',
      '#e4e6c8',
      '#3e6a14',
      '#7ac030',
      '#d2ff6a',
      '#22300a',
      '#f6fae8',
      '#ffe23a',
      '#fff6a0',
      '#6a8a10',
      '#4e5040',
      '#6c6e5a',
      '#92947a',
    ]),
    /* 蟲巢：1 描邊｜2–4 蠟質的巢體｜5–7 發光的卵囊與黏液｜8 洞的深處｜9 牙｜10–11 裂口裡的亮光｜12 影子｜13–15 甲殼 */
    nest: hexs([
      null,
      '#120e0a',
      '#6e5a34',
      '#a68a4c',
      '#d8c07a',
      '#9a5a10',
      '#e09a20',
      '#ffd860',
      '#1e0c08',
      '#f4ecd0',
      '#e03a18',
      '#ffb060',
      '#2a2014',
      '#3a3228',
      '#5a4e3c',
      '#807058',
    ]),
    bloater: hexs([
      null,
      '#11150c',
      '#84727a',
      '#bca9b0',
      '#e8d9dc',
      '#8a3a12',
      '#d0641e',
      '#ffa24a',
      '#3a0a06',
      '#f6fae8',
      '#e02818',
      '#ff8a6a',
      '#8a2a10',
      '#52464c',
      '#706268',
      '#96868c',
    ]),
    brute: hexs([
      null,
      '#100e16',
      '#6c675c',
      '#a29c8a',
      '#d0cab6',
      '#6e1c1c',
      '#a83230',
      '#dc6454',
      '#4c0608',
      '#fbfbff',
      '#e63a12',
      '#ff9a5a',
      '#8a1010',
      '#42403a',
      '#5e5a50',
      '#827c6e',
    ]),
    crawler: hexs([
      null,
      '#14110c',
      '#7e7a6c',
      '#b9b3a0',
      '#e6e0cc',
      '#6e1c1c',
      '#a83230',
      '#dc6454',
      '#4a0a0a',
      '#fbf8ee',
      '#d01828',
      '#ff7a7a',
      '#8e1018',
      '#4e4b42',
      '#6c685c',
      '#928c7c',
    ]),
    boss: hexs([
      null,
      '#0e0a12',
      '#6c675c',
      '#a29c8a',
      '#d0cab6',
      '#7a1420',
      '#c0283a',
      '#ff6a6a',
      '#2a0208',
      '#fbf6ee',
      '#ffd23a',
      '#fff2a0',
      '#8a0a14',
      '#42403a',
      '#5e5a50',
      '#827c6e',
    ]),
  };
  PX.PAL = PAL;

  /* ---- 人形骨架 ----
     原點在腳底中央。spec：部位尺寸；pose：姿勢。回傳 {head:{x,y,r}} 供爆頭判定。 */
  function humanoid(b, S, P, face) {
    const ox = b.w / 2 + (P.sway || 0),
      gy = b.h - 3 - (P.lift || 0);
    const crouch = P.crouch || 0,
      hipX = ox + (P.hipX || 0),
      hipY = gy - S.leg + crouch;
    const lean = (P.lean || 0) + (S.hunch || 0),
      chX = hipX + lean,
      chY = hipY - S.torso + (P.squash || 0);
    const tilt = P.tilt || 0;
    const sh = [
      { x: chX - S.shW, y: chY + 2 + tilt },
      { x: chX + S.shW, y: chY + 2 - tilt },
    ];
    // 腿：髖 → 膝 → 腳
    const feet = [P.fl || { x: 0, y: 0 }, P.fr || { x: 0, y: 0 }];
    for (let i = 0; i < 2; i++) {
      const d = i ? 1 : -1,
        hx = hipX + d * S.hipW,
        fx = ox + d * S.stance + feet[i].x,
        fy = gy - feet[i].y;
      const kx = (hx + fx) / 2 + d * (1.5 + crouch * 0.35) + (feet[i].y > 0 ? d * 1.2 : 0),
        ky = (hipY + fy) / 2 - (feet[i].y > 0 ? 1.5 : 0);
      const R = i ? 2 : 13; // 左側在背光面
      if (P.stump === i) {
        // 斷掉的腿：只剩到膝蓋的一截，斷面是紅的、露出骨頭
        sCaps(b, hx, hipY, kx, ky, S.legR, S.legR * 0.9, R);
        ell(b, kx, ky, S.legR * 0.95, S.legR * 0.8, 12);
        set(b, kx, ky, 9);
        line(b, kx, ky + 1, kx, ky + 4, 12);
        continue;
      }
      PX.limb(b, hx, hipY, kx, ky, fx, fy - 1, S.legR, S.legR * 0.82, S.legR * 0.62, R);
      sEll(b, fx + d * 0.8, fy - 0.6, S.legR * 1.15, 1.6, R);
    } // 腳掌
    // 遠側手臂（畫在軀幹後）
    const arms = [P.al || { x: -2, y: 16 }, P.ar || { x: 2, y: 16 }],
      hands = []; // 兩隻手畫在哪（給「打手上的黃圈」用）
    function arm(i) {
      const d = i ? 1 : -1,
        s = sh[i],
        hx = arms[i].cx != null ? chX + arms[i].cx : s.x + arms[i].x, // cx＝不從肩膀算，直接指定離胸口中線多遠（雙手併攏的姿勢）
        hy = s.y + arms[i].y;
      const ex = (s.x + hx) / 2 + d * (arms[i].bend != null ? arms[i].bend : 2.2),
        ey = (s.y + hy) / 2 + (arms[i].by || 0),
        R = i ? 2 : 13;
      PX.limb(b, s.x, s.y, ex, ey, hx, hy, S.armR, S.armR * 0.85, S.armR * 0.7, R);
      const hs = S.hand * (arms[i].big || 1);
      hands[i] = { x: hx, y: hy, r: hs };
      sEll(b, hx, hy, hs, hs, R);
      if (S.claws) {
        for (let f = -1; f <= 1; f++) {
          const cx0 = hx + f * hs * 0.7,
            cy0 = hy + hs * 0.4,
            cx1 = hx + f * (hs * 0.7 + 1) + d * 0.6,
            cy1 = hy + hs + S.claws * (arms[i].big || 1);
          line(b, cx0 + 1, cy0, cx1 + 1, cy1, 1);
          line(b, cx0, cy0, cx1, cy1, 9);
        }
      }
    }
    if (arms[0].back) arm(0);
    if (arms[1].back) arm(1);
    // 軀幹：胸 + 腹
    if (S.belly) sEll(b, hipX + lean * 0.4, hipY - S.torso * 0.3, S.belly, S.torso * 0.48, 2);
    sEll(b, chX, chY + S.torso * 0.42, S.chest, S.torso * 0.5, 2);
    if (S.ribs) {
      for (let k = 0; k < S.ribs; k++) {
        const ry = chY + S.torso * 0.3 + k * 2.4;
        line(b, chX - S.chest * 0.55, ry, chX + S.chest * 0.35, ry + 0.6, 13);
      }
    }
    if (S.torsoFx) S.torsoFx(b, chX, chY, hipX, hipY, P);
    // 頭
    const hx = chX + (P.hx || 0) + (S.headX || 0),
      hy = chY - S.neck - S.head * 0.78 + (P.hy || 0);
    if (S.neck > 1.5) sCaps(b, chX + (S.headX || 0) * 0.4, chY + 1, hx, hy + S.head * 0.5, S.neckR || 2, S.neckR || 2, 13);
    sEll(b, hx, hy, S.head * (S.headW || 1), S.head, 2);
    face(b, hx, hy, S, P);
    if (!arms[0].back) arm(0);
    if (!arms[1].back) arm(1);
    return { head: { x: hx, y: hy, r: S.head + 1 }, hands };
  }
  PX.humanoid = humanoid;
})();
