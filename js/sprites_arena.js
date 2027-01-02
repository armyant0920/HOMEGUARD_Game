'use strict';
/* 群戰模式的怪物像素造型與動畫。全部由 js/pixel.js 的骨架即時畫出並快取：
   ASPR[kind][anim] = [ {c:canvas, w,h, ax,ay(腳底錨點), head:{x,y,r}(相對錨點，供爆頭判定)} … ]
   動畫：walk 行走循環｜attack 蓄力→揮擊→收招｜hurt 受擊｜death 倒下｜另有各怪專屬動作。 */
const ASPR = {};
(function () {
  const { buf, set, ell, caps, rectf, tri, line, sEll, sCaps, teeth, toCanvas, PAL, humanoid } = PX,
    TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  /* ---------- 臉 ---------- */
  function mouth(b, x, y, w, open, S) {
    const h = 1.5 + open * S.jaw;
    ell(b, x, y + h / 2, w + 1, h / 2 + 1.2, 1);
    ell(b, x, y + h / 2, w, h / 2 + 0.4, 8);
    if (open > 0.25) {
      teeth(b, x - w + 0.5, x + w, y - 0.2, 1.8, 1, 9, 2.4);
      teeth(b, x - w + 1.4, x + w - 0.6, y + h + 0.3, 1.6, -1, 9, 2.4);
    } else line(b, x - w + 1, y + h / 2, x + w - 1, y + h / 2, 9);
  }
  function eye(b, x, y, r, glow) {
    ell(b, x, y + 0.3, r + 1.9, r + 1.7, 13);
    ell(b, x, y, r + 0.9, r + 0.9, 1);
    ell(b, x, y, r, r, 10);
    if (glow !== false) set(b, x - 0.6, y - 0.6, 11);
  }
  /* 共用的生化恐怖特徵：每隻怪至少帶一樣，風格才一致（都是遊蕩者那種「撕裂的屍體」）。
     wound＝撕開的傷口，裡面是暗紅的肉，可以露出肋骨｜veins＝皮下發黑的血管｜drip＝往下滴的血或膿 */
  function wound(b, x, y, rx, ry, ribs) {
    ell(b, x, y, rx + 0.8, ry + 0.8, 1);
    ell(b, x, y, rx, ry, 8);
    ell(b, x - rx * 0.2, y - ry * 0.2, rx * 0.5, ry * 0.45, 12);
    for (let k = 0; k < (ribs || 0); k++) line(b, x - rx + 0.6, y - ry * 0.6 + k * 2.2, x + rx - 0.8, y - ry * 0.5 + k * 2.2, 9);
  }
  function veins(b, x, y, pts, c) {
    for (const [dx, dy, ex, ey] of pts) line(b, x + dx, y + dy, x + ex, y + ey, c || 13);
  }
  function drip(b, x, y, n, c) {
    for (let k = 0; k < n; k++) line(b, x + k * 2, y, x + k * 2, y + 2 + ((k * 5 + 3) % 4), c || 12);
  }
  function fangs(b, x, y, w, open) {
    ell(b, x, y + open * 0.5, w + 0.8, 1.2 + open, 1);
    ell(b, x, y + open * 0.5, w, 0.6 + open, 8);
    for (let k = 0; k < 4; k++) {
      const fx = x - w + 1 + (k * (w * 2 - 2)) / 3;
      line(b, fx, y - 0.6, fx, y + 0.8, 9);
      if (open > 0.6) line(b, fx + 0.6, y + open + 0.6, fx + 0.6, y + open - 0.6, 9);
    }
  }
  const FACE = {
    shambler(b, x, y, S, P) {
      const j = P.jaw || 0;
      eye(b, x - 3.2, y - 1.4, 1.3);
      eye(b, x + 2.6, y - 1.8, 1.5);
      eye(b, x - 0.4, y - 5, 1);
      mouth(b, x - 0.3, y + 2.2, 4.2, j, S);
      line(b, x + 1, y + 4 + j * S.jaw, x + 1, y + 7 + j * S.jaw, 12);
      line(b, x - 2, y + 4 + j * S.jaw, x - 2, y + 5.5 + j * S.jaw, 12);
    },
    runner(b, x, y, S, P) {
      const j = P.jaw || 0;
      for (let k = 0; k < 3; k++) eye(b, x - 3.2 + k * 3, y - 2.2 + (k === 1 ? -1.2 : 0.2), 1, k === 1); // 和遊蕩者一樣的三隻紅眼
      line(b, x - 5.4, y - 5, x - 2, y - 6.4, 12); // 頭皮裂開
      line(b, x - 2, y - 6.4, x + 1, y - 5.2, 12);
      ell(b, x, y + 2.6, 1.2 + j, 1.2 + j * 3.2, 1);
      ell(b, x, y + 2.6, 0.7 + j, 0.8 + j * 2.8, 8);
      if (j > 0.4) {
        set(b, x - 1, y + 1.2, 9);
        set(b, x + 1, y + 1.2, 9);
        set(b, x, y + 4.6 + j, 9);
      }
    },
    spitter(b, x, y, S, P) {
      const j = P.jaw || 0;
      eye(b, x - 3, y - 2, 1.2);
      eye(b, x + 2.6, y - 2.2, 1.3);
      eye(b, x - 0.2, y - 4.8, 0.9);
      tri(b, x - 4, y + 2, x - 1, y + 2.5, x - 3, y + 5.5 + j * 3, 9);
      tri(b, x + 4, y + 2, x + 1, y + 2.5, x + 3, y + 5.5 + j * 3, 9);
      ell(b, x, y + 3 + j, 1.6, 1 + j * 1.8, 8);
      if (j > 0.5) {
        line(b, x, y + 4, x, y + 7 + j * 2, 6);
        set(b, x, y + 8 + j * 2, 7);
      }
    },
    bloater(b, x, y, S, P) {
      eye(b, x - 2.4, y - 1.2, 1);
      eye(b, x + 2.2, y - 1.4, 1.1);
      eye(b, x, y - 3.6, 0.8);
      fangs(b, x, y + 2.4, 3, P.jaw || 0);
    },
    brute(b, x, y, S, P) {
      eye(b, x - 2.4, y - 0.4, 1.1);
      eye(b, x + 2.2, y - 0.6, 1.2);
      eye(b, x, y - 3, 0.8);
      line(b, x - 2.4, y + 3, x + 2.4, y + 3, 8);
    },
  };
  /* ---------- 造型規格 ---------- */
  const SP = {
    shambler: {
      leg: 20,
      torso: 17,
      hipW: 4,
      stance: 5.5,
      shW: 8.5,
      chest: 7.4,
      belly: 5.6,
      legR: 2.7,
      armR: 2.2,
      hand: 2.5,
      claws: 3.6,
      head: 8.8,
      headW: 0.9,
      neck: 1.5,
      hunch: 2.5,
      headX: 2,
      jaw: 6,
      torsoFx(b, cx, cy, hx, hy, P) {
        ell(b, cx - 2.6, cy + 9.5, 3.6, 4.6, 1);
        ell(b, cx - 2.6, cy + 9.5, 2.8, 3.8, 8);
        for (let k = 0; k < 3; k++) line(b, cx - 5, cy + 7 + k * 2.4, cx - 0.4, cy + 7.6 + k * 2.4, 9); // 裂開的胸口露出肋骨
        line(b, cx - 3, cy + 14, cx - 3, cy + 18, 12);
        line(b, cx - 1, cy + 14, cx - 1, cy + 16, 12);
        for (let k = 0; k < 3; k++) line(b, cx + 1.5, cy + 6 + k * 2.6, cx + 5, cy + 6.8 + k * 2.6, 13);
      },
    },
    runner: {
      leg: 24,
      torso: 14,
      hipW: 3.2,
      stance: 5,
      shW: 6.5,
      chest: 5.6,
      belly: 4.4,
      legR: 2.1,
      armR: 1.7,
      hand: 1.9,
      claws: 3,
      head: 7,
      headW: 0.88,
      neck: 3,
      neckR: 1.5,
      hunch: 3.4,
      headX: 1.5,
      jaw: 4,
      torsoFx(b, cx, cy, hx, hy, P) {
        // 瘦到只剩骨架：整排肋骨外露，腹部凹陷處一道撕裂傷
        for (let k = 0; k < 5; k++) {
          line(b, cx - 4.6, cy + 3.4 + k * 2, cx + 3.6, cy + 4 + k * 2, 13);
          line(b, cx - 4.2, cy + 2.6 + k * 2, cx + 3.2, cy + 3.2 + k * 2, 9);
        }
        wound(b, cx - 0.5, cy + 15, 2.6, 2, 0);
        drip(b, cx - 2, cy + 17, 2);
        const s = P.arm2 || 0; // 第二對細手臂（剝了皮的紅肉）
        for (const d of [-1, 1]) {
          const sx = cx + d * 5,
            sy = cy + 7,
            ex = sx + d * (7 + s * d),
            ey = sy + 3 - s * 2,
            fx = ex + d * 4,
            fy = ey + 7 + s * 3;
          sCaps(b, sx, sy, ex, ey, 1.4, 1.2, 5);
          sCaps(b, ex, ey, fx, fy, 1.2, 1, 5);
          for (let f = -1; f <= 1; f++) line(b, fx, fy, fx + f * 1.4 + d, fy + 3, 9);
        }
      },
    },
    spitter: {
      leg: 17,
      torso: 16,
      hipW: 4.2,
      stance: 6,
      shW: 7,
      chest: 7.4,
      belly: 8.4,
      legR: 2.7,
      armR: 2,
      hand: 2.2,
      claws: 2,
      head: 6.8,
      headW: 1.05,
      neck: 7,
      neckR: 2.1,
      hunch: 1,
      jaw: 3,
      torsoFx(b, cx, cy, hx, hy, P) {
        const p = P.pulse || 0,
          r = 5 + p * 2.2;
        sEll(b, cx + 0.5, cy - 1.5 - p, r, r * 0.92, 5);
        set(b, cx - 1.5, cy - 3.5 - p, 7);
        veins(
          b,
          cx + 0.5,
          cy - 1.5 - p,
          [
            [-r, 0, -1, -1],
            [r - 1, -1, 1, 1],
            [-1, r - 1, 0, 1],
            [-2, -r + 1, 1, -1],
          ],
          13,
        ); // 酸囊上的血管
        wound(b, cx - 3.4, cy + 11, 2.8, 3.4, 2); // 側腹的撕裂傷，滲出酸液
        drip(b, cx - 5, cy + 14, 3, 6);
        veins(
          b,
          cx,
          cy,
          [
            [3, 7, 6, 11],
            [6, 11, 4, 15],
            [2, 16, 5, 19],
          ],
          13,
        );
      },
    }, // 發亮的酸囊
    bloater: {
      leg: 9,
      torso: 28,
      hipW: 6,
      stance: 8,
      shW: 11,
      chest: 13,
      belly: 17,
      legR: 3.4,
      armR: 2.4,
      hand: 2.4,
      head: 5,
      headW: 1,
      neck: 0,
      jaw: 2,
      torsoFx(b, cx, cy, hx, hy, P) {
        const p = P.pulse || 0;
        for (const [px, py, pr] of [
          [-9, 10, 3.2],
          [6, 6, 2.4],
          [-3, 19, 3.6],
          [10, 18, 2.8],
          [-12, 20, 2.2],
          [2, 12, 1.8],
        ])
          sEll(b, cx + px * (1 + p * 0.06), cy + py, pr + p * 0.9, pr + p * 0.9, 5);
        // 肚皮中間一道快撐破的裂縫，裡面透出紅肉；皮下佈滿發黑的血管
        const g = 1 + p * 1.6;
        ell(b, cx + 1, cy + 15, g + 1, 9.6, 1);
        ell(b, cx + 1, cy + 15, g, 9, 8);
        ell(b, cx + 1, cy + 13, g * 0.5, 5, 12);
        for (let k = 0; k < 5; k++) line(b, cx - 2 - g, cy + 8 + k * 3.4, cx + 4 + g, cy + 8.6 + k * 3.4, 9); // 被撐開的肋骨
        veins(
          b,
          cx,
          cy,
          [
            [-12, 6, -7, 12],
            [-7, 12, -10, 18],
            [9, 4, 13, 10],
            [13, 10, 8, 16],
            [-4, 24, -8, 27],
            [6, 23, 11, 26],
          ],
          13,
        );
        drip(b, cx - 1, cy + 24, 3);
      },
    },
    brute: {
      leg: 21,
      torso: 31,
      hipW: 9,
      stance: 13,
      shW: 23,
      chest: 23,
      belly: 20,
      legR: 5.6,
      armR: 5.2,
      hand: 7,
      claws: 0,
      head: 6.2,
      headW: 1.1,
      neck: -3,
      jaw: 9,
      torsoFx(b, cx, cy, hx, hy, P) {
        const j = P.jaw || 0,
          my = cy + 17,
          w = 14,
          h = 3 + j * 9;
        ell(b, cx, my + h / 2, w + 1.5, h / 2 + 2, 1);
        ell(b, cx, my + h / 2, w, h / 2 + 1, 8); // 腹部巨口
        teeth(b, cx - w + 1, cx + w, my - 0.5, 3.2, 1, 9, 3.4);
        teeth(b, cx - w + 2.6, cx + w - 1, my + h + 1, 2.8, -1, 9, 3.4);
        if (j > 0.5) ell(b, cx, my + h * 0.62, 4, 2.2, 12);
        for (const [ex, ey] of [
          [-13, 6],
          [12, 7],
          [-5, 3],
          [5, 10],
          [-16, 14],
          [16, 15],
        ]) {
          ell(b, cx + ex, cy + ey, 1.9, 1.9, 1);
          ell(b, cx + ex, cy + ey, 1.1, 1.1, 10);
        }
        for (const dx of [-7, 3, 9]) line(b, cx + dx, my + h + 2, cx + dx, my + h + 5 + ((dx * 7) & 3), 12);
        // 幾具屍體長在一起：肩上穿出骨刺、剝掉皮的肌肉、胸口還嵌著半張臉
        for (const d of [-1, 1]) {
          tri(b, cx + d * 22, cy + 3, cx + d * 16, cy + 4, cx + d * 23, cy - 8, 9);
          tri(b, cx + d * 17, cy + 2, cx + d * 13, cy + 3, cx + d * 16, cy - 5, 9);
          ell(b, cx + d * 18, cy + 9, 4.2, 5.4, 5);
          ell(b, cx + d * 18, cy + 8, 2.6, 3.6, 6);
          for (let k = 0; k < 3; k++) line(b, cx + d * 15, cy + 6 + k * 3, cx + d * 21, cy + 7 + k * 3, 1);
        }
        ell(b, cx - 8, cy + 11, 4.4, 5, 3);
        ell(b, cx - 9.4, cy + 10, 1, 1, 1);
        ell(b, cx - 6.6, cy + 10, 1, 1, 1);
        line(b, cx - 10, cy + 13.4, cx - 6, cy + 13.4, 8);
        veins(
          b,
          cx,
          cy,
          [
            [8, 2, 12, 6],
            [12, 6, 9, 10],
            [-2, 4, -4, 8],
          ],
          13,
        );
      },
    },
  };
  /* ---------- 姿勢 ---------- */
  const POSE = {
    /* 斷腿後爬行：身體趴低前傾，兩手輪流往前扒，一條腿只剩一截、另一條拖在後面 */
    crawl(t, k, S) {
      const s = Math.sin(t * TAU);
      return {
        crouch: S.leg * 0.78,
        lean: 9,
        squash: 5,
        hy: 5,
        hx: 3 + s,
        fl: { x: -9, y: 0 },
        fr: { x: -5, y: 0 },
        stump: 1,
        al: { x: 7 + s * 4, y: 9 - s * 2, bend: 1 },
        ar: { x: 9 - s * 4, y: 9 + s * 2, bend: 1 },
        jaw: 0.5,
        pulse: 0.5,
        arm2: s,
      };
    },
    walk(t, k) {
      const s = Math.sin(t * TAU),
        c = Math.cos(t * TAU),
        L = k.lift || 3;
      return {
        fl: { x: 0, y: Math.max(0, s) * L },
        fr: { x: 0, y: Math.max(0, -s) * L },
        crouch: (1 - Math.abs(s)) * 1.3 + (k.crouch || 0),
        sway: s * (k.sway || 1.5),
        tilt: s * 1.1,
        lean: c * 0.6,
        hx: s * 1.2,
        hy: Math.abs(c) * 0.8,
        jaw: 0.15 + Math.max(0, c) * 0.2,
        pulse: (s + 1) / 2,
        arm2: s,
        al: Object.assign({ x: -1 + s * 1.2, y: k.armY - s * 2.4 }, k.al),
        ar: Object.assign({ x: 1 + s * 1.2, y: k.armY + s * 2.4 }, k.ar),
      };
    },
    attack(i, k) {
      const A = k.armY;
      return [
        { crouch: 1.5, lean: -1, hy: -1.5, jaw: 0.6, al: { x: -7, y: -6, bend: 4 }, ar: { x: 7, y: -6, bend: 4 }, pulse: 0.6 },
        {
          crouch: 2.5,
          lean: -2,
          hy: -3,
          jaw: 1,
          tilt: 1,
          al: { x: -9, y: -13, bend: 3, big: 1.2 },
          ar: { x: 9, y: -13, bend: 3, big: 1.2 },
          pulse: 1,
        },
        {
          crouch: 4,
          lean: 1.5,
          hy: 3,
          jaw: 1,
          al: { x: 5, y: A * 0.6, bend: 6, big: 1.7 },
          ar: { x: -5, y: A * 0.6, bend: 6, big: 1.7 },
          pulse: 0.3,
        },
        {
          crouch: 2,
          lean: 0.5,
          hy: 1,
          jaw: 0.4,
          al: { x: 1, y: A * 0.8, big: 1.3 },
          ar: { x: -1, y: A * 0.8, big: 1.3 },
          pulse: 0.2,
        },
      ][i];
    },
    hurt(i, k) {
      const d = i ? 1 : -1;
      return {
        crouch: 2,
        lean: -3 * d,
        tilt: 3 * d,
        hx: 4 * d,
        hy: -2.5,
        jaw: 0.9,
        sway: -2 * d,
        fl: { x: -1, y: i ? 0 : 2 },
        fr: { x: 1, y: i ? 2 : 0 },
        al: { x: -8, y: d > 0 ? -3 : 5, bend: 3 },
        ar: { x: 8, y: d > 0 ? 5 : -3, bend: 3 },
        pulse: 1,
      };
    },
    fall(i, k, S) {
      const u = (i + 1) / 3;
      return {
        crouch: u * S.leg * 0.62,
        lean: -u * 5,
        tilt: u * 4,
        hx: -u * 3,
        hy: u * 5,
        jaw: 0.9,
        squash: u * 2.5,
        fl: { x: -u * 3, y: 0 },
        fr: { x: u * 3, y: 0 },
        al: { x: -6 - u * 3, y: k.armY * 0.7 + u * 3, bend: 4 },
        ar: { x: 6 + u * 3, y: k.armY * 0.5 + u * 6, bend: 4 },
        pulse: 1 - u,
      };
    },
  };
  const KIT = {
    shambler: { armY: 16, lift: 3, al: { x: 3, y: 8, big: 1.5, bend: 3 }, sway: 2 },
    runner: { armY: 12, lift: 5, crouch: 2, sway: 2.4 },
    spitter: { armY: 13, lift: 2.6 },
    bloater: { armY: 16, lift: 2, sway: 2.4 },
    brute: { armY: 34, lift: 3, sway: 2.2 },
  };
  /* 倒地的一團（death 最後兩格） */
  function heap(b, S, pal, u) {
    const ox = b.w / 2,
      gy = b.h - 3,
      w = S.chest * 1.25 + S.leg * 0.35;
    ell(b, ox, gy - 0.5, w + 5 + u * 4, 2.2 + u, 12); // 血泊
    sCaps(b, ox - w * 0.9, gy - 2, ox - w * 1.45, gy - 1.5, S.legR * 0.8, S.legR * 0.6, 5);
    sCaps(b, ox + w * 0.5, gy - 2.5, ox + w * 1.3, gy - 1, S.armR, S.armR * 0.7, 5);
    sEll(b, ox, gy - S.chest * 0.42, w, S.chest * 0.46, 2);
    sEll(b, ox + w * 0.78, gy - S.head * 0.62, S.head * 0.92, S.head * 0.72, 2);
    ell(b, ox + w * 0.78 - 1.5, gy - S.head * 0.7, 1, 1, 1);
    ell(b, ox + w * 0.78 + 2, gy - S.head * 0.5, 1.6, 1.1, 8);
  }
  function frameOf(b, pal, meta) {
    const c = toCanvas(b, pal),
      ax = b.w / 2,
      ay = b.h - 3,
      h = meta && meta.head;
    return {
      c,
      w: b.w,
      h: b.h,
      ax,
      ay,
      head: h ? { x: h.x - ax, y: h.y - ay, r: h.r } : null,
      weak: meta && meta.weak ? { x: meta.weak.x - ax, y: meta.weak.y - ay, r: meta.weak.r } : null,
      hands: meta && meta.hands ? meta.hands.map(p => (p ? { x: p.x - ax, y: p.y - ay, r: p.r } : null)) : null,
    };
  }
  function buildHumanoid(kind, w, h) {
    const S = SP[kind],
      k = KIT[kind],
      pal = PAL[kind],
      face = FACE[kind],
      out = {};
    const mk = P => {
      const b = buf(w, h);
      return frameOf(b, pal, humanoid(b, S, P, face));
    };
    out.walk = [];
    for (let i = 0; i < 8; i++) out.walk.push(mk(POSE.walk(i / 8, k)));
    out.attack = [0, 1, 2, 3].map(i => mk(POSE.attack(i, k)));
    out.crawl = [0, 1, 2, 3].map(i => mk(POSE.crawl(i / 4, k, S))); // 斷腿後用手拖著身體爬
    out.hurt = [0, 1].map(i => mk(POSE.hurt(i, k)));
    out.death = [0, 1, 2].map(i => mk(POSE.fall(i, k, S)));
    for (const u of [0, 1]) {
      const b = buf(w, h);
      heap(b, S, pal, u);
      out.death.push(frameOf(b, pal, null));
    }
    return out;
  }
  /* ---------- 爬行者：貼地多足，正面朝玩家 ---------- */
  function crawler(b, P) {
    const ox = b.w / 2 + (P.sway || 0),
      gy = b.h - 3,
      up = P.rear || 0,
      by = gy - 8 - up * 9;
    for (let i = 2; i >= 0; i--)
      for (const d of [-1, 1]) {
        const ph = P.legs ? P.legs[(i + (d > 0 ? 1 : 0)) % 2] : 0,
          flip = P.flip || 0;
        const LR = d < 0 ? 13 : 5,
          sx = ox + d * (8 + i * 2),
          sy = by + 1,
          kx = ox + d * (15 + i * 5),
          ky = flip ? by + 6 : by - 9 - i * 1.5 - ph * 2,
          fx = ox + d * (20 + i * 6 + ph * 1.5),
          fy = flip ? by - 10 - i * 2 + ph * 3 : gy - (i === 0 ? up * 14 : 0) - ph * 3;
        PX.limb(b, sx, sy, kx, ky, fx, fy, 1.7, 1.4, 0.9, LR);
      }
    sEll(b, ox, by - 1, 15, 6.5, 2);
    for (let k = -2; k <= 2; k++) line(b, ox + k * 5, by - 6, ox + k * 5.4, by - 1, 13); // 背甲節
    const hx = ox,
      hy = by + 2 - up * 4;
    sEll(b, hx, hy, 7.5, 6, 2);
    for (const [ex, ey, r] of [
      [-3.6, -1.6, 1.3],
      [3.6, -1.6, 1.3],
      [-1.2, -3.6, 0.8],
      [1.4, -3.6, 0.8],
    ]) {
      ell(b, hx + ex, hy + ey, r + 0.8, r + 0.8, 1);
      ell(b, hx + ex, hy + ey, r, r, 10);
    }
    const j = P.jaw || 0;
    ell(b, hx, hy + 3, 4.4, 1.2 + j * 2.6, 8);
    teeth(b, hx - 4, hx + 4.4, hy + 1.8 - j, 2, 1, 9, 2.2);
    tri(b, hx - 6, hy + 2, hx - 3.5, hy + 3, hx - 6.5, hy + 7 + j * 2, 9);
    tri(b, hx + 6, hy + 2, hx + 3.5, hy + 3, hx + 6.5, hy + 7 + j * 2, 9);
    return { head: { x: hx, y: hy, r: 7 } };
  }
  /* 蟲巢：一大團蠟質的巢，長在地上，表面是一格一格的蜂房（有的探出蟲頭）、發光的卵囊，中間一道裂口是弱點。
     P：pulse 卵囊脹縮 0–1｜open 裂口張開 0–1｜sag 垮下去 0–1（死亡）｜peek 哪幾格探出蟲頭 */
  function nest(b, P) {
    const ox = b.w / 2,
      gy = b.h - 3,
      p = P.pulse || 0,
      op = P.open || 0,
      k = 1 - (P.sag || 0) * 0.72, // 垮掉時整體壓扁
      Y = y => gy - (gy - y) * k,
      lean = (P.lean || 0) * 3;
    ell(b, ox, gy - 0.5, 50, 3, 12); // 地上的影子／黏液
    for (const d of [-1, 1])
      for (let i = 0; i < 3; i++) sCaps(b, ox + d * (20 + i * 9), Y(gy - 14), ox + d * (30 + i * 11), gy - 1, 3.2, 1.6, 13); // 扎進地板的根
    sEll(b, ox, Y(gy - 26), 44, 26 * k, 2); // 底座
    sEll(b, ox - 8 + lean, Y(gy - 56), 31, 25 * k, 2);
    sEll(b, ox + 14 + lean, Y(gy - 50), 22, 20 * k, 2);
    sEll(b, ox + 4 + lean * 1.5, Y(gy - 82), 19, 16 * k, 2); // 頂
    // 甲殼片
    for (const [x, y, r] of [
      [-30, 20, 9],
      [30, 18, 8],
      [-22, 70, 7],
      [22, 76, 6],
    ])
      sEll(b, ox + x + lean, Y(gy - y), r, r * 0.6 * k, 13);
    // 蜂房：深色的洞，有的探出蟲頭
    const cells = [
      [-26, 40],
      [-12, 30],
      [4, 24],
      [20, 34],
      [30, 52],
      [-32, 58],
      [-16, 72],
      [14, 66],
      [-2, 92],
      [12, 86],
      [-18, 14],
      [24, 12],
    ];
    cells.forEach(([x, y], i) => {
      const cx = ox + x + lean * (y / 60),
        cy = Y(gy - y);
      ell(b, cx, cy, 4.6, 4.2 * k, 13);
      ell(b, cx, cy, 3.6, 3.2 * k, 8);
      if (P.peek && P.peek.indexOf(i) >= 0) {
        ell(b, cx, cy + 0.5, 2.4, 2.2 * k, 1);
        set(b, cx - 1, cy, 10);
        set(b, cx + 1, cy, 10);
      }
    });
    // 發光的卵囊（會脹縮）
    for (const [x, y, r] of [
      [-38, 26, 5],
      [38, 30, 4.5],
      [-4, 50, 0],
      [26, 70, 4],
      [-30, 84, 3.5],
    ])
      if (r) sEll(b, ox + x + lean * (y / 60), Y(gy - y), r + p * 1.6, (r + p * 1.6) * k, 5);
    // 中間的裂口（弱點）：張開時露出發亮的內部
    const wx = ox + lean * 0.8,
      wy = Y(gy - 50),
      wr = 4 + op * 4;
    ell(b, wx, wy, wr + 2.5, (11 + op * 2) * k + 1, 1);
    ell(b, wx, wy, wr + 1, (10 + op * 2) * k, 8);
    if (op > 0.1) {
      ell(b, wx, wy, wr * 0.8, 8 * k, 10);
      ell(b, wx, wy - 1, wr * 0.45, 5 * k, 11);
      ell(b, wx, wy - 2, 1.2, 2 * k, 9);
    } else line(b, wx, wy - 8 * k, wx, wy + 8 * k, 10);
    for (let i = -2; i <= 2; i++) (set(b, wx - wr - 1, wy + i * 3.5 * k, 9), set(b, wx + wr + 1, wy + i * 3.5 * k + 1.5, 9)); // 裂口邊的小牙
    // 往下滴的黏液
    for (const [x, y, l] of [
      [-34, 44, 6],
      [33, 40, 8],
      [-10, 16, 5],
    ])
      line(b, ox + x, Y(gy - y), ox + x, Y(gy - y) + l * (0.5 + p * 0.5), 6);
    return { head: { x: wx, y: wy, r: wr + 5 }, weak: { x: wx, y: wy, r: wr + 5 } };
  }
  function buildNest() {
    const w = 124,
      h = 112,
      pal = PAL.nest,
      out = {},
      mk = P => {
        const b = buf(w, h);
        return frameOf(b, pal, nest(b, P));
      };
    out.walk = [];
    for (let i = 0; i < 8; i++) {
      const s = Math.sin((i / 8) * TAU);
      out.walk.push(mk({ pulse: 0.5 + s * 0.5, open: Math.max(0, s) * 0.5, peek: [i % 12, (i * 5 + 3) % 12, (i * 7 + 6) % 12] }));
    }
    out.attack = [
      mk({ pulse: 1, open: 0.6, peek: [1, 4, 7] }),
      mk({ pulse: 1, open: 1, peek: [0, 2, 5, 8, 10] }),
      mk({ pulse: 0.6, open: 1 }),
      mk({ pulse: 0.3, open: 0.4 }),
    ];
    out.hurt = [mk({ pulse: 0.2, open: 1, lean: -1 }), mk({ pulse: 0.2, open: 1, lean: 1 })];
    out.death = [
      mk({ open: 1, sag: 0.15, lean: 1 }),
      mk({ open: 1, sag: 0.4, lean: -1 }),
      mk({ open: 0.6, sag: 0.65 }),
      mk({ sag: 0.85 }),
      mk({ sag: 1 }),
    ];
    return out;
  }
  function buildCrawler(pal) {
    pal = pal || PAL.crawler;
    const w = 84,
      h = 46,
      out = {},
      mk = P => {
        const b = buf(w, h);
        return frameOf(b, pal, crawler(b, P));
      };
    out.walk = [];
    for (let i = 0; i < 6; i++) {
      const s = Math.sin((i / 6) * TAU);
      out.walk.push(mk({ legs: [Math.max(0, s), Math.max(0, -s)], sway: s * 1.2, jaw: 0.2 }));
    }
    out.attack = [
      mk({ rear: 0.5, jaw: 0.6 }),
      mk({ rear: 1, jaw: 1 }),
      mk({ rear: 0.2, jaw: 1, legs: [1, 1] }),
      mk({ rear: 0, jaw: 0.4 }),
    ];
    out.hurt = [mk({ rear: 0.4, sway: -3, jaw: 0.9 }), mk({ rear: 0.4, sway: 3, jaw: 0.9 })];
    out.death = [
      mk({ rear: 0.7, jaw: 1 }),
      mk({ rear: 0.3, flip: 1, jaw: 1, legs: [1, 0] }),
      mk({ flip: 1, jaw: 0.8, legs: [0, 1] }),
    ];
    for (const u of [0, 1]) {
      const b = buf(w, h),
        ox = w / 2,
        gy = h - 3;
      ell(b, ox, gy - 0.5, 20 + u * 5, 2.2 + u, 12);
      sEll(b, ox, gy - 5, 15, 5, 2);
      for (const d of [-1, 1])
        for (let i = 0; i < 3; i++)
          sCaps(b, ox + d * (6 + i * 4), gy - 8, ox + d * (8 + i * 5), gy - 14 + u * 4 + i, 1.3, 0.9, 5);
      out.death.push(frameOf(b, pal, null));
    }
    return out;
  }
  /* ---------- BOSS「巨口」：軀幹是一張直向裂開的嘴，舌根的發光核心是弱點 ---------- */
  const BS = {
    leg: 36,
    torso: 60,
    hipW: 15,
    stance: 24,
    shW: 41,
    chest: 37,
    belly: 31,
    legR: 8.5,
    armR: 7.5,
    hand: 9.5,
    claws: 9,
    head: 11,
    headW: 1.1,
    neck: -5,
    jaw: 1,
  };
  function bossTorso(b, cx, cy, hx, hy, P) {
    const o = P.maw || 0,
      my = cy + 31,
      hw = 5 + o * 15,
      hh = 25;
    ell(b, cx, my, hw + 2.5, hh + 2.5, 1);
    ell(b, cx, my, hw, hh, 8);
    for (let k = -3; k <= 3; k++) {
      for (const d of [-1, 1]) {
        const x0 = cx + d * (hw + 2),
          y0 = my + k * 7;
        line(b, x0, y0, x0 + d * (6 + Math.abs(k)), y0 + k * 2, 12);
        line(b, x0 + d * (6 + Math.abs(k)), y0 + k * 2, x0 + d * (10 + Math.abs(k)), y0 + k * 2 + 2, 12);
      }
    } // 從裂口放射出去的血管
    for (let k = 0; k < 7; k++) {
      const ty = my - hh + 5 + k * 7,
        tw = Math.sqrt(Math.max(0, 1 - Math.pow((ty - my) / hh, 2))) * hw,
        L = 6 + o * 4 + (k % 2) * 2;
      tri(b, cx - tw - 0.5, ty - 3, cx - tw - 0.5, ty + 3, cx - tw + L, ty, 9);
      tri(b, cx + tw + 0.5, ty - 3, cx + tw + 0.5, ty + 3, cx + tw - L, ty, 9);
    }
    let weak = null;
    if (o > 0.45) {
      const r = 4 + o * 3.5;
      caps(b, cx, my + 16, cx + Math.sin(P.t || 0) * 2, my + 4, 3.5, 2.6, 5);
      ell(b, cx, my - 2, r + 1.5, r + 1.5, 1);
      ell(b, cx, my - 2, r, r, 10);
      ell(b, cx - 1, my - 3, r * 0.55, r * 0.55, 11);
      weak = { x: cx, y: my - 2, r: r + 3 };
    }
    for (const [ex, ey, r] of [
      [-24, 12, 3],
      [23, 10, 2.2],
      [-15, 3, 1.6],
      [27, 26, 2.8],
      [-29, 30, 1.8],
      [-21, 44, 2.4],
      [20, 42, 1.5],
    ]) {
      ell(b, cx + ex, cy + ey + 0.5, r + 2.4, r + 2, 13);
      ell(b, cx + ex, cy + ey, r + 1.1, r + 0.9, 1);
      ell(b, cx + ex, cy + ey, r, r * 0.8, 6);
      rectf(b, cx + ex - 0.5, cy + ey - r * 0.8, 1, r * 1.6 + 1, 1);
      set(b, cx + ex - 1.4, cy + ey - 0.8, 7);
    } // 大小不一的紅色豎瞳
    for (const d of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const sx = cx + d * (28 + k * 5),
          sy = cy + 1 + k * 2;
        tri(b, sx - 3, sy + 3, sx + 3, sy + 3, sx + d * 3, sy - 8 - k * 2, 14);
        tri(b, sx - 1.6, sy + 2, sx + 2, sy + 2, sx + d * 2.4, sy - 6 - k * 2, 15);
      } // 肩上的骨刺
    for (const dx of [-12, -4, 6, 13])
      line(b, cx + dx * (0.4 + o), my + hh + 1, cx + dx * (0.4 + o), my + hh + 6 + ((dx * 5) & 3), 12);
    b._weak = weak;
  }
  function bossFace(b, x, y, S, P) {
    for (const d of [-1, 1]) {
      tri(b, x + d * 6, y - 6, x + d * 11, y - 4, x + d * 17, y - 22, 13);
      tri(b, x + d * 7, y - 6, x + d * 10, y - 5, x + d * 15.5, y - 19, 14);
    } // 角
    for (const d of [-1, 1]) {
      ell(b, x + d * 4.2, y - 0.5, 3.4, 2.8, 13);
      ell(b, x + d * 4.2, y - 1, 2.4, 1.6, 1);
      ell(b, x + d * 4.2, y - 1, 1.6, 1, 6);
      set(b, x + d * 4.2, y - 1, 7);
    }
    ell(b, x, y + 6, 4, 1.8, 1);
    teeth(b, x - 3.6, x + 3.6, y + 5, 2.4, 1, 9, 1.8);
  }
  function buildBoss() {
    const pal = PAL.boss,
      w = 196,
      h = 168,
      out = {},
      S = Object.assign({ torsoFx: bossTorso }, BS);
    const mk = P => {
      const b = buf(w, h);
      b._weak = null;
      const m = humanoid(b, S, P, bossFace);
      m.weak = b._weak;
      return frameOf(b, pal, m);
    };
    const A = 62;
    out.walk = [];
    for (let i = 0; i < 6; i++) {
      const s = Math.sin((i / 6) * TAU);
      out.walk.push(
        mk({
          fl: { x: 0, y: Math.max(0, s) * 4 },
          fr: { x: 0, y: Math.max(0, -s) * 4 },
          crouch: (1 - Math.abs(s)) * 2,
          sway: s * 3,
          tilt: s * 1.5,
          hx: s * 1.5,
          maw: 0.12 + Math.abs(s) * 0.08,
          al: { x: -4 + s * 2, y: A - s * 3, bend: 6 },
          ar: { x: 4 + s * 2, y: A + s * 3, bend: 6 },
        }),
      );
    }
    out.windup = [
      mk({
        crouch: 3,
        lean: -1,
        hy: -2,
        maw: 0.3,
        al: { cx: -8, y: 26, bend: 14, big: 1.3 }, // 蓄力重砸：雙手在胸口上方併攏握拳，慢慢舉高（要打斷就打這裡）。不能舉過頭：牠太大，舉過頭就出畫面了
        ar: { cx: 8, y: 26, bend: 14, big: 1.3 },
      }),
      mk({
        crouch: 5,
        lean: -2,
        hy: -4,
        maw: 0.4,
        tilt: 1,
        al: { cx: -7, y: 14, bend: 16, big: 1.5 },
        ar: { cx: 7, y: 14, bend: 16, big: 1.5 },
      }),
    ];
    out.attack = [
      out.windup[0],
      out.windup[1],
      mk({
        crouch: 9,
        lean: 3,
        hy: 6,
        maw: 0.5,
        al: { x: 16, y: A * 0.72, bend: 14, big: 1.4 },
        ar: { x: -16, y: A * 0.72, bend: 14, big: 1.4 },
      }),
      mk({
        crouch: 5,
        hy: 2,
        maw: 0.25,
        al: { x: 2, y: A * 0.9, bend: 8, big: 1.2 },
        ar: { x: -2, y: A * 0.9, bend: 8, big: 1.2 },
      }),
    ];
    out.roar = [0, 1, 2, 3].map(i =>
      mk({
        t: i * 1.6,
        crouch: 4 + (i % 2),
        lean: -1,
        hy: -3,
        maw: 1,
        sway: i % 2 ? 1.5 : -1.5,
        al: { x: -20, y: A * 0.45, bend: 12, big: 1.2 },
        ar: { x: 20, y: A * 0.45, bend: 12, big: 1.2 },
      }),
    );
    out.throw = [
      mk({ crouch: 4, lean: -2, tilt: -3, maw: 0.3, al: { x: -10, y: -30, bend: 6, big: 1.4 }, ar: { x: 4, y: A, bend: 6 } }),
      mk({ crouch: 6, lean: 3, tilt: 3, maw: 0.45, al: { x: 22, y: 20, bend: 12, big: 1.7 }, ar: { x: 4, y: A, bend: 6 } }),
    ];
    out.hurt = [
      mk({
        crouch: 5,
        lean: -5,
        tilt: 4,
        hx: 5,
        hy: -3,
        maw: 0.8,
        al: { x: -22, y: 10, bend: 6 },
        ar: { x: 22, y: 30, bend: 6 },
      }),
      mk({
        crouch: 5,
        lean: 5,
        tilt: -4,
        hx: -5,
        hy: -3,
        maw: 0.8,
        al: { x: -22, y: 30, bend: 6 },
        ar: { x: 22, y: 10, bend: 6 },
      }),
    ];
    out.death = [0, 1, 2].map(i => {
      const u = (i + 1) / 3;
      return mk({
        crouch: u * BS.leg * 0.6,
        lean: -u * 8,
        tilt: u * 5,
        hx: -u * 5,
        hy: u * 9,
        maw: 1 - u * 0.5,
        squash: u * 5,
        fl: { x: -u * 6, y: 0 },
        fr: { x: u * 6, y: 0 },
        al: { x: -14 - u * 6, y: A * 0.7 + u * 6, bend: 8 },
        ar: { x: 14 + u * 6, y: A * 0.5 + u * 12, bend: 8 },
      });
    });
    for (const u of [0, 1]) {
      const b = buf(w, h);
      heap(b, { chest: 40, leg: 30, legR: 9, armR: 8, head: 12 }, pal, u);
      out.death.push(frameOf(b, pal, null));
    }
    return out;
  }
  /* ---------- 新增的調色盤 ---------- */
  PAL.climber = PX.hexs([
    null,
    '#0a1014',
    '#807478',
    '#baaeb2',
    '#e6dcde',
    '#5c2a48',
    '#8e4470',
    '#c0749c',
    '#30060c',
    '#e8f6f8',
    '#ffd23a',
    '#fff2a0',
    '#8e1018',
    '#4e464a',
    '#6c6266',
    '#928688',
  ]);
  PAL.sniper = PX.hexs([
    null,
    '#120c1a',
    '#787080',
    '#b0a6b6',
    '#ded6e2',
    '#6e1c1c',
    '#a83230',
    '#dc6454',
    '#2a0620',
    '#f6f0ff',
    '#d01828',
    '#ff7a7a',
    '#8e1038',
    '#4a4450',
    '#66606e',
    '#8a8292',
  ]);
  PAL.hive = PX.hexs([
    null,
    '#0e0810',
    '#6a2c44',
    '#a4506a',
    '#dc8ea0',
    '#3a1830',
    '#5a2848',
    '#8a4468',
    '#1c0210',
    '#f6ece0',
    '#ffd23a',
    '#fff6b0',
    '#b01030',
    '#2a1020',
    '#46203a',
    '#723456',
  ]);
  PAL.prop = PX.hexs([
    null,
    '#0b0a10',
    '#4a3626',
    '#7a5a3c',
    '#a8845a',
    '#6a1a14',
    '#a82a1e',
    '#e0503a',
    '#16161c',
    '#e8e8f0',
    '#ffd23a',
    '#fff2a0',
    '#2a2e38',
    '#3a404e',
    '#5c6474',
    '#8a94a6',
  ]);
  SP.sniper = {
    leg: 21,
    torso: 15,
    hipW: 3.6,
    stance: 5,
    shW: 7.2,
    chest: 6.2,
    belly: 4.6,
    legR: 2.3,
    armR: 1.9,
    hand: 2.1,
    claws: 2.6,
    head: 6.6,
    headW: 0.86,
    neck: 5,
    neckR: 1.7,
    hunch: 1,
    jaw: 2,
    torsoFx(b, cx, cy, hx, hy, P) {
      wound(b, cx + 1, cy + 9, 2.6, 3.6, 2); // 胸口的撕裂傷
      drip(b, cx, cy + 12, 2);
      for (let k = 0; k < 4; k++)
        tri(b, cx - 5 + k * 3.2, cy + 1, cx - 3 + k * 3.2, cy + 1, cx - 4 + k * 3.2, cy - 5 - (k % 2) * 2, 9);
    },
  }; // 背上一排骨刺（牠射的就是這個）
  FACE.sniper = function (b, x, y, S, P) {
    // 臉皮被扯掉：兩個凹陷的紅眼、沒有嘴唇的一排牙
    const j = P.jaw || 0;
    eye(b, x - 2.4, y - 1.4, 1.1);
    eye(b, x + 2.2, y - 1.6, 1.2);
    fangs(b, x, y + 3, 2.6, j);
    line(b, x - 4, y - 5, x - 1, y - 6, 12);
  };
  KIT.sniper = { armY: 13, lift: 2.6, sway: 1.4 };
  /* 竊賊：瘦小、蹲得很低、兩顆突出的大眼睛，嘴巴咧到耳邊，舌頭掛在外面 */
  PAL.thief = PAL.runner.slice(); // 和其他怪同一套蒼白的膚色與紅眼
  SP.thief = {
    leg: 17,
    torso: 13,
    hipW: 3.4,
    stance: 6.5,
    shW: 6.4,
    chest: 5.6,
    belly: 4.2,
    legR: 1.9,
    armR: 1.5,
    hand: 2.6,
    claws: 3,
    head: 7.8,
    headW: 1.15,
    neck: 1,
    hunch: 6.5,
    headX: 5,
    jaw: 6,
    torsoFx(b, cx, cy) {
      for (let k = 0; k < 3; k++) line(b, cx - 4, cy + 3 + k * 2.6, cx + 3, cy + 3.6 + k * 2.6, 13); // 瘦到看得見肋骨
      wound(b, cx - 1, cy + 6, 2.4, 3, 2); // 和其他怪一樣的外露傷口
      rectf(b, cx - 6, cy + 10, 12, 2, 13); // 腰上纏著的布袋
      rectf(b, cx + 3, cy + 11, 5, 6, 14);
    },
  };
  FACE.thief = function (b, x, y, S, P) {
    const j = P.jaw || 0;
    for (let k = 0; k < 3; k++) eye(b, x - 3.4 + k * 3.2, y - 2.4 + (k === 1 ? -1.4 : 0.2), k === 1 ? 1.2 : 1.5); // 和其他怪一樣的三隻紅眼，只是瞪得比較大
    line(b, x - 5, y + 3, x + 5, y + 3, 8); // 咧到耳邊的嘴
    for (let k = -2; k <= 2; k++) set(b, x + k * 2, y + 3, 9);
    line(b, x + 1, y + 4, x + 2, y + 8 + j * 9, 10); // 掛在外面的舌頭，蓄力時垂得更長
    line(b, x + 2, y + 4, x + 3, y + 8 + j * 9, 11);
  };
  KIT.thief = { armY: 10, lift: 4, crouch: 3, sway: 2.6 };
  /* 拆除者：矮壯、兩條手臂特別粗，專門拆工事 */
  PAL.wrecker = PX.hexs([
    null,
    '#120e10',
    '#7a7068',
    '#aea296',
    '#dcd2c4',
    '#5a3418',
    '#8a5426',
    '#c08040',
    '#3a0806',
    '#f8f4e8',
    '#e02818',
    '#ff8a6a',
    '#8a2010',
    '#3c3834',
    '#58524c',
    '#7c746a',
  ]);
  SP.wrecker = {
    leg: 15,
    torso: 19,
    hipW: 5,
    stance: 7,
    shW: 12,
    chest: 9.6,
    belly: 7.4,
    legR: 3.2,
    armR: 3.8,
    hand: 4.4,
    claws: 1.6,
    head: 7,
    headW: 1,
    neck: 1,
    hunch: 5,
    headX: 3,
    jaw: 4,
    torsoFx(b, cx, cy) {
      wound(b, cx - 3, cy + 8, 3, 4, 2);
      for (let k = 0; k < 3; k++) rectf(b, cx - 9 + k * 7, cy - 2, 5, 3, 6); // 肩背上嵌著的木板碎片
      drip(b, cx - 3, cy + 12, 2);
    },
  };
  FACE.wrecker = FACE.brute;
  KIT.wrecker = { armY: 20, lift: 2.4, sway: 2.6 };
  /* ---------- 地點特色怪（v63）：用遊蕩者／膨脹者的身體，換輪廓上的特徵 ---------- */
  const repal = (base, map) => {
    const p = PAL[base].slice(),
      h = PX.hexs(Object.values(map));
    Object.keys(map).forEach((k, i) => (p[k] = h[i]));
    return p;
  };
  /* 防暴警察：頭盔與面罩、防彈背心。手上的盾是戰鬥時另外畫的（盾掉了就沒有） */
  PAL.riot = repal('shambler', { 5: '#141c34', 6: '#22386a', 7: '#3a5a9a', 13: '#1a1e2a', 14: '#3a4458', 15: '#8ab8e8' });
  SP.riot = Object.assign({}, SP.shambler, {
    shW: 10,
    chest: 8.6,
    belly: 7,
    hunch: 1.5,
    torsoFx(b, cx, cy) {
      rectf(b, cx - 8, cy + 1, 16, 13, 5); // 背心
      rectf(b, cx - 7, cy + 2, 14, 11, 6);
      rectf(b, cx - 6, cy + 5, 12, 3, 9); // 胸口的白色字條
      for (let k = 0; k < 4; k++) set(b, cx - 5 + k * 3, cy + 6, 5);
      rectf(b, cx - 8, cy + 14, 16, 2, 13); // 腰帶
      wound(b, cx + 4, cy + 11, 2, 2.4, 1);
    },
  });
  FACE.riot = function (b, x, y, S, P) {
    rectf(b, x - 8, y - 9, 16, 8, 13); // 頭盔
    rectf(b, x - 7, y - 8, 14, 6, 14);
    rectf(b, x - 7, y - 2, 14, 5, 13); // 面罩（裂了一半）
    rectf(b, x - 6, y - 1, 8, 3, 15);
    eye(b, x + 3.6, y + 0.4, 1.3);
    line(b, x + 1, y - 2, x + 6, y + 3, 1);
    mouth(b, x, y + 5, 3.2, P.jaw || 0, S);
  };
  KIT.riot = { armY: 16, lift: 2.2, sway: 1.4 };
  /* 感染的士兵：鋼盔、迷彩服，胸前掛著一排手榴彈 */
  PAL.soldier = repal('shambler', { 5: '#2a3420', 6: '#4a5a34', 7: '#6a7a48', 13: '#1c2416', 14: '#3a4a2a', 15: '#5c6e40' });
  SP.soldier = Object.assign({}, SP.shambler, {
    torsoFx(b, cx, cy) {
      rectf(b, cx - 7, cy + 1, 14, 14, 5);
      rectf(b, cx - 6, cy + 2, 12, 12, 6);
      rectf(b, cx - 6, cy + 4, 4, 3, 7); // 迷彩色塊
      rectf(b, cx + 1, cy + 9, 4, 3, 7);
      line(b, cx - 6, cy + 2, cx + 6, cy + 13, 13); // 斜背帶
      for (let k = 0; k < 3; k++) {
        ell(b, cx - 4 + k * 4, cy + 8, 1.8, 2.2, 1); // 手榴彈
        ell(b, cx - 4 + k * 4, cy + 8, 1.1, 1.5, 14);
        set(b, cx - 4 + k * 4, cy + 5, 10);
      }
      wound(b, cx - 3, cy + 13, 2, 2, 1);
    },
  });
  FACE.soldier = function (b, x, y, S, P) {
    FACE.shambler(b, x, y + 1, S, P);
    ell(b, x, y - 6, 9, 4.6, 1); // 鋼盔
    ell(b, x, y - 6.4, 8, 3.8, 14);
    rectf(b, x - 9, y - 4, 18, 2, 13);
    line(b, x - 6, y - 2, x - 5, y + 5, 13); // 鬆掉的頤帶
  };
  KIT.soldier = { armY: 16, lift: 3, sway: 2 };
  /* 凍屍：全身發青、結著霜，肩上和頭上長著冰柱 */
  PAL.frozen = repal('shambler', { 2: '#4a6a80', 3: '#7aa2b8', 4: '#c2e2f0', 13: '#5a8aa8', 14: '#9ad0ee', 15: '#ffffff' });
  SP.frozen = Object.assign({}, SP.shambler, {
    hunch: 4,
    torsoFx(b, cx, cy) {
      for (const [dx, h] of [
        [-8, 6],
        [-5, 4],
        [6, 7],
        [9, 4],
      ])
        tri(b, cx + dx - 1.5, cy + 1, cx + dx + 1.5, cy + 1, cx + dx, cy - h, 15); // 肩上的冰柱
      for (let k = 0; k < 5; k++) set(b, cx - 5 + k * 2.4, cy + 5 + (k % 2) * 4, 15); // 霜
      line(b, cx - 4, cy + 10, cx + 3, cy + 15, 14);
      wound(b, cx + 2, cy + 8, 2.2, 2.6, 1);
    },
  });
  FACE.frozen = function (b, x, y, S, P) {
    FACE.shambler(b, x, y, S, P);
    tri(b, x - 4, y - 7, x - 1, y - 7, x - 2.5, y - 13, 15);
    tri(b, x + 1, y - 7, x + 4, y - 7, x + 3, y - 11, 14);
    line(b, x - 2, y + 6, x - 2, y + 10, 15); // 下巴的冰
  };
  KIT.frozen = { armY: 16, lift: 1.2, sway: 0.8 };
  /* 油人：膨脹者的身體，全身裹著發亮的黑油，一直往下滴 */
  PAL.oilman = repal('bloater', { 2: '#0e0e16', 3: '#22222e', 4: '#4a4a66', 13: '#16161e', 14: '#3a3a50', 15: '#8a7ad0' });
  SP.oilman = Object.assign({}, SP.bloater, {
    leg: 13,
    torso: 24,
    belly: 13,
    chest: 11,
    head: 6,
    torsoFx(b, cx, cy) {
      for (const [dx, dy, r] of [
        [-6, 6, 2.6],
        [5, 12, 3],
        [-2, 18, 2.2],
      ])
        ell(b, cx + dx, cy + dy, r, r * 0.5, 15); // 油光
      for (const [dx, n] of [
        [-9, 5],
        [-3, 3],
        [4, 6],
        [9, 4],
      ])
        drip(b, cx + dx, cy + 20, n, 3);
    },
  });
  FACE.oilman = function (b, x, y, S, P) {
    eye(b, x - 2, y - 0.6, 1.2);
    eye(b, x + 2.2, y - 1, 1.2);
    mouth(b, x, y + 2.6, 2.6, P.jaw || 0, S);
    drip(b, x - 3, y + 3, 3, 3);
  };
  KIT.oilman = { armY: 16, lift: 2, sway: 2.6 };
  /* 油罐（BOSS）：一隻巨大的油人，肚子上嵌著四個生鏽的閥門 */
  PAL.tanker = repal('bloater', {
    2: '#121018',
    3: '#2a2630',
    4: '#544c60',
    5: '#5a2a16',
    6: '#8a4420',
    7: '#c87a30',
    13: '#1a1820',
    14: '#44404e',
    15: '#8a7ad0',
  });
  SP.tanker = Object.assign({}, SP.bloater, {
    leg: 20,
    torso: 58,
    hipW: 13,
    stance: 17,
    shW: 24,
    chest: 27,
    belly: 36,
    legR: 7,
    armR: 5,
    hand: 5,
    head: 9,
    torsoFx(b, cx, cy) {
      for (const [dx, dy] of [
        [-17, 18],
        [15, 14],
        [-10, 40],
        [18, 38],
      ]) {
        ell(b, cx + dx, cy + dy, 6, 6, 1); // 閥門
        ell(b, cx + dx, cy + dy, 5, 5, 6);
        ell(b, cx + dx, cy + dy, 2.4, 2.4, 7);
        line(b, cx + dx - 5, cy + dy, cx + dx + 5, cy + dy, 5);
        line(b, cx + dx, cy + dy - 5, cx + dx, cy + dy + 5, 5);
        drip(b, cx + dx, cy + dy + 6, 5, 3);
      }
      rectf(b, cx - 30, cy + 27, 60, 3, 5); // 箍著肚子的鐵條
      for (let k = 0; k < 6; k++) set(b, cx - 26 + k * 10, cy + 28, 7);
      ell(b, cx - 4, cy + 10, 9, 3, 15);
    },
  });
  FACE.tanker = FACE.oilman;
  KIT.tanker = { armY: 34, lift: 1.6, sway: 1.8 };
  /* 嚎叫者：瘦高、脖子很長、頭往後仰，嘴張到胸口，喉嚨是紅的 */
  PAL.howler = repal('runner', { 5: '#3a0810', 6: '#7a1420', 7: '#d02838' });
  SP.howler = Object.assign({}, SP.runner, {
    leg: 22,
    torso: 16,
    neck: 6,
    head: 8.4,
    headW: 0.85,
    hunch: 0,
    headX: 0,
    jaw: 11,
    torsoFx(b, cx, cy) {
      for (let k = 0; k < 4; k++) line(b, cx - 4, cy + 3 + k * 2.6, cx + 4, cy + 3.4 + k * 2.6, 13); // 肋骨
      rectf(b, cx - 2, cy - 6, 4, 7, 6); // 鼓起來的喉嚨
      rectf(b, cx - 1, cy - 5, 2, 5, 7);
      wound(b, cx + 3, cy + 10, 2, 2.4, 1);
    },
  });
  FACE.howler = function (b, x, y, S, P) {
    const j = 0.5 + (P.jaw || 0) * 0.5; // 嘴永遠張著
    eye(b, x - 3, y - 3.4, 1.2);
    eye(b, x + 3, y - 3.4, 1.2);
    ell(b, x, y + 2 + j * 3, 3.6, 2.4 + j * 3.4, 1);
    ell(b, x, y + 2 + j * 3, 2.8, 1.8 + j * 3, 6);
    ell(b, x, y + 3 + j * 3, 1.6, 1 + j * 2, 7);
    for (let k = -1; k <= 1; k++) set(b, x + k * 2, y + 0.5, 9);
  };
  KIT.howler = { armY: 13, lift: 2, sway: 1.6 };
  /* 列車長：高瘦、深藍色的長大衣和一排金釦子，戴大盤帽，嘴裡咬著哨子 */
  PAL.conductor = repal('shambler', { 5: '#10162a', 6: '#1c2648', 7: '#d8b050', 13: '#0c1020', 14: '#28345c', 15: '#e8e0c0' });
  SP.conductor = Object.assign({}, SP.shambler, {
    leg: 26,
    torso: 22,
    shW: 9.5,
    chest: 8,
    belly: 7,
    hunch: 1,
    head: 8,
    torsoFx(b, cx, cy) {
      rectf(b, cx - 8, cy + 1, 16, 26, 5); // 長大衣
      rectf(b, cx - 7, cy + 2, 14, 24, 6);
      line(b, cx, cy + 2, cx, cy + 26, 5);
      for (let k = 0; k < 4; k++) {
        set(b, cx - 3, cy + 5 + k * 5, 7); // 兩排金釦子
        set(b, cx + 3, cy + 5 + k * 5, 7);
      }
      rectf(b, cx - 9, cy + 1, 4, 3, 7); // 肩章
      rectf(b, cx + 5, cy + 1, 4, 3, 7);
      wound(b, cx + 3, cy + 18, 2, 2.6, 1);
    },
  });
  FACE.conductor = function (b, x, y, S, P) {
    eye(b, x - 3, y - 0.6, 1.4);
    eye(b, x + 3, y - 0.6, 1.4);
    mouth(b, x, y + 3.4, 3, P.jaw || 0, S);
    rectf(b, x - 1, y + 3, 5, 2, 15); // 哨子
    rectf(b, x - 9, y - 6, 18, 2, 5); // 帽簷
    rectf(b, x - 7, y - 12, 14, 6, 6); // 帽身
    rectf(b, x - 7, y - 8, 14, 1, 7);
    rectf(b, x - 1, y - 11, 2, 2, 7); // 帽徽
  };
  KIT.conductor = { armY: 18, lift: 2.4, sway: 1.2 };
  /* 喚屍者：又高又瘦，披著破布，手指很長；眼睛和胸口發綠光 */
  PAL.necro = PX.hexs([
    null,
    '#0e0c14',
    '#6e6a78',
    '#a09aa8',
    '#d2ccd8',
    '#2a6a20',
    '#5ab040',
    '#b8ff8a',
    '#1a0612',
    '#f4f0ff',
    '#58c038',
    '#c8ffa0',
    '#3a1030',
    '#1c1a26',
    '#2c2a3a',
    '#444058',
  ]);
  SP.necro = {
    leg: 27,
    torso: 20,
    hipW: 3,
    stance: 4,
    shW: 6.6,
    chest: 5.2,
    belly: 3.4,
    legR: 1.7,
    armR: 1.4,
    hand: 2.4,
    claws: 5.5,
    head: 6.4,
    headW: 0.8,
    neck: 5,
    neckR: 1.3,
    hunch: 3.4,
    headX: 2,
    jaw: 3,
    torsoFx(b, cx, cy, hx, hy, P) {
      for (let k = 0; k < 5; k++) line(b, cx - 6 + k * 3, cy - 2, cx - 7 + k * 3.4, cy + 22 + (k % 2) * 6, 13 + (k % 3)); // 披著的破布條
      for (let k = 0; k < 3; k++) line(b, cx - 3, cy + 4 + k * 3, cx + 3, cy + 4.6 + k * 3, 9); // 露出來的肋骨
      const p = P.pulse || 0;
      ell(b, cx, cy + 6, 2 + p, 2.4 + p, 5); // 胸口的綠光
      set(b, cx, cy + 6, 7);
    },
  };
  FACE.necro = function (b, x, y, S, P) {
    const j = P.jaw || 0;
    ell(b, x - 2.2, y - 1.2, 1.5, 1.8, 8); // 兩個深陷的眼窩，裡面一點綠光
    ell(b, x + 2, y - 1.4, 1.5, 1.8, 8);
    set(b, x - 2.2, y - 1.2, 7);
    set(b, x + 2, y - 1.4, 7);
    line(b, x - 2, y + 3 + j * 2, x + 2, y + 3 + j * 2, 8);
    for (let k = 0; k < 3; k++) set(b, x - 1.5 + k * 1.5, y + 2.4, 9);
  };
  KIT.necro = { armY: 11, lift: 7, sway: 1 };
  /* 巢母的部位 */
  /* style：省略＝一般的觸手（有吸盤、頂端兩片爪）｜'creep' 粗的、一節一節、頂端是一張有牙的嘴｜'lunge' 細的、有倒鉤、頂端是一根長骨刺 */
  function tentacle(b, sway, len, bend, tipOpen, style) {
    const ox = b.w / 2,
      gy = b.h - 3,
      n = 16,
      pts = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        y = gy - k * len,
        x = ox + Math.sin(k * 3.2 + sway) * 7 * k + bend * k * k * 18;
      pts.push([x, y, style === 'creep' ? 10.5 - k * 5.5 : style === 'lunge' ? 4.6 - k * 3.4 : 7.2 - k * 5]);
    }
    for (let i = 0; i < n; i++) caps(b, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i][2] + 1, pts[i + 1][2] + 1, 1);
    for (let i = 0; i < n; i++) caps(b, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i][2], pts[i + 1][2], 2);
    for (let i = 0; i < n; i++)
      caps(b, pts[i][0] - 1.2, pts[i][1], pts[i + 1][0] - 1.2, pts[i + 1][1], pts[i][2] * 0.55, pts[i + 1][2] * 0.55, 3);
    for (let i = 1; i < n; i += 2) {
      const p = pts[i];
      if (style === 'creep')
        line(b, p[0] - p[2], p[1], p[0] + p[2], p[1], 1); // 一節一節的環
      else if (style === 'lunge') {
        tri(b, p[0] + p[2], p[1], p[0] + p[2] + 4, p[1] + 3, p[0] + p[2], p[1] + 3, 9); // 倒鉤
      } else {
        ell(b, p[0] + p[2] * 0.5, p[1], 1.5, 1.5, 1);
        ell(b, p[0] + p[2] * 0.5, p[1], 0.9, 0.9, 4);
      }
    } // 吸盤
    const t = pts[n],
      o = tipOpen ? 3.4 : 1.2;
    if (style === 'creep') {
      // 頂端一張嘴：張開時露出一圈牙和紅色的喉嚨
      const r = tipOpen ? 7 : 5;
      ell(b, t[0], t[1] - 2, r + 1, r + 1, 1);
      ell(b, t[0], t[1] - 2, r, r, 2);
      ell(b, t[0], t[1] - 2, r - 2, r - 2, tipOpen ? 10 : 8);
      if (tipOpen) for (let k2 = 0; k2 < 6; k2++) set(b, t[0] + Math.cos(k2) * (r - 2), t[1] - 2 + Math.sin(k2) * (r - 2), 9);
    } else if (style === 'lunge') {
      const L2 = tipOpen ? 18 : 12; // 長骨刺
      tri(b, t[0] - 2.4, t[1] + 1, t[0] + 2.4, t[1] + 1, t[0], t[1] - L2 - 1, 1);
      tri(b, t[0] - 1.4, t[1], t[0] + 1.4, t[1], t[0], t[1] - L2, 9);
    } else {
      tri(b, t[0] - o, t[1], t[0] - 0.4, t[1] - 1, t[0] - o - 1, t[1] - 8, 9);
      tri(b, t[0] + o, t[1], t[0] + 0.4, t[1] - 1, t[0] + o + 1, t[1] - 8, 9);
      if (tipOpen) ell(b, t[0], t[1] - 2, 1.6, 2, 12);
    }
    ell(b, ox, gy, 10, 2.4, 1);
    ell(b, ox, gy, 8.5, 1.6, 13);
    return { head: { x: t[0], y: t[1] - 3, r: 5 } };
  }
  function buildHive() {
    const pal = PAL.hive,
      W2 = 64,
      H2 = 112,
      mk = fn => {
        const b = buf(W2, H2);
        return frameOf(b, pal, fn(b));
      },
      T = {};
    const tset = style => {
      const T = {};
      T.rise = [0.2, 0.5, 0.8].map(k => mk(b => tentacle(b, 0, 78 * k, 0, false, style)));
      T.walk = [];
      for (let i = 0; i < 8; i++)
        T.walk.push(mk(b => tentacle(b, (i / 8) * TAU, 78, Math.sin((i / 8) * TAU) * 0.12, false, style)));
      T.attack = [
        mk(b => tentacle(b, 0.5, 90, -0.5, true, style)),
        mk(b => tentacle(b, 1.2, 98, -0.8, true, style)),
        mk(b => tentacle(b, 0, 70, 1.1, true, style)),
        mk(b => tentacle(b, 0.4, 74, 0.5, false, style)),
      ];
      T.hurt = [mk(b => tentacle(b, 2, 70, -0.7, true, style)), mk(b => tentacle(b, 4, 70, 0.7, true, style))];
      T.death = [0.8, 0.55, 0.3, 0.12, 0.05].map((k, i) => mk(b => tentacle(b, i, 78 * k, 0.6, i < 2, style)));
      return T;
    };
    Object.assign(T, tset());
    ASPR.tentacle_creep = tset('creep');
    ASPR.tentacle_lunge = tset('lunge');
    ASPR.tentacle = T;
    // 尖刺：從地板竄出的骨刺叢，分四個生長階段
    const S = {},
      sp = (g, stab) => {
        const b = buf(56, 60),
          ox = 28,
          gy = 57;
        ell(b, ox, gy, 22, 2.6, 1);
        ell(b, ox, gy, 20, 1.8, 13);
        for (const [dx, hh, w] of [
          [-13, 0.6, 4],
          [-5, 0.9, 5],
          [4, 1, 5.5],
          [12, 0.7, 4.5],
          [-18, 0.35, 3],
          [18, 0.4, 3],
        ]) {
          const h = hh * g * (stab ? 50 : 40);
          if (h < 2) continue;
          tri(b, ox + dx - w - 1, gy, ox + dx + w + 1, gy, ox + dx + dx * 0.12, gy - h - 2, 1);
          tri(b, ox + dx - w, gy, ox + dx + w, gy, ox + dx + dx * 0.12, gy - h, 9);
          tri(b, ox + dx, gy, ox + dx + w, gy, ox + dx + dx * 0.12, gy - h, 15);
          if (stab) line(b, ox + dx + dx * 0.12, gy - h, ox + dx + dx * 0.12, gy - h + 5, 12);
        }
        return frameOf(b, pal, { head: { x: ox, y: gy - 18 * g, r: 9 } });
      };
    S.walk = [sp(0.25), sp(0.45), sp(0.7), sp(0.9)];
    S.attack = [sp(0.9), sp(1), sp(1.25, true), sp(0.8)];
    S.hurt = [sp(0.5), sp(0.5)];
    S.death = [sp(0.6), sp(0.4), sp(0.25), sp(0.12), sp(0.05)];
    ASPR.spike = S;
    // 巢母之眼：長在後牆上的一大團肉，中央一隻巨眼
    const C = {},
      core = (open, look, hurt) => {
        const b = buf(150, 118),
          cx = 75,
          cy = 60;
        for (const [a, l] of [
          [-2.6, 50],
          [-2.0, 58],
          [-1.2, 60],
          [-0.5, 52],
          [0.3, 44],
          [2.9, 46],
          [3.5, 40],
        ]) {
          const ex = cx + Math.cos(a) * l,
            ey = cy + Math.sin(a) * l * 0.8;
          caps(b, cx, cy, ex, ey, 8, 3, 1);
          caps(b, cx, cy, ex, ey, 6.5, 2, 13);
          caps(b, cx - 1, cy - 1, ex - 1, ey - 1, 3.6, 1, 14);
        }
        sEll(b, cx, cy, 42, 36, 2);
        for (const [px, py, pr] of [
          [-28, -16, 6],
          [26, -20, 5],
          [-30, 14, 5],
          [30, 16, 6.5],
          [0, -30, 4],
        ])
          sEll(b, cx + px, cy + py, pr, pr, 5);
        ell(b, cx, cy, 27, 23, 1);
        ell(b, cx, cy, 25, 21, 8);
        if (open > 0.1) {
          const ry = 19 * open;
          ell(b, cx, cy, 23, ry, 9);
          for (let k = 0; k < 6; k++)
            line(
              b,
              cx + Math.cos(k) * 22,
              cy + Math.sin(k * 1.7) * ry * 0.8,
              cx + Math.cos(k) * 11,
              cy + Math.sin(k * 1.7) * ry * 0.4,
              12,
            );
          const ix = cx + look * 6;
          ell(b, ix, cy, 11, Math.min(11, ry * 0.9), hurt ? 12 : 10);
          ell(b, ix, cy, 4.6, Math.min(8, ry * 0.7), 1);
          ell(b, ix - 3, cy - 3, 2, 2, 11);
        } else {
          for (let k = -4; k <= 4; k++) line(b, cx + k * 5, cy - 2, cx + k * 5, cy + 3, 13);
          line(b, cx - 23, cy, cx + 23, cy, 1);
        }
        return frameOf(b, pal, { head: { x: cx, y: cy, r: 22 }, weak: open > 0.6 ? { x: cx, y: cy, r: 24 } : null });
      };
    C.walk = [core(0, 0), core(0, 0), core(0.12, 0), core(0, 0)];
    C.roar = [core(1, -1), core(1, 0), core(1, 1), core(1, 0)];
    C.attack = [core(0.4, 0), core(0.7, 0), core(1, 0), core(0.4, 0)];
    C.hurt = [core(1, 0, true), core(0.8, 0, true)];
    C.death = [core(1, 0, true), core(0.6, 0, true), core(0.3, 0, true), core(0, 0), core(0, 0)];
    for (const f of C.walk.concat(C.roar, C.attack, C.hurt, C.death)) {
      f.ay = f.h / 2 + 36;
    } // 錨點放在眼睛下方，讓它貼在牆上而不是站在地上
    ASPR.core = C;
    // 牆上的中眼：閉著（一條縫）、睜開蓄力（瞳孔越來越亮）、受傷、消失
    const eyeF = (open, glow, squint) => {
      const b = buf(36, 30),
        cx = 18,
        cy = 15;
      for (const [dx, dy] of [
        [-15, -6],
        [15, -5],
        [-13, 8],
        [14, 9],
        [0, -13],
        [2, 13],
      ])
        line(b, cx, cy, cx + dx, cy + dy, 2); // 扎進牆裡的肉絲
      sEll(b, cx, cy, 13, 9, 2);
      if (open <= 0) {
        line(b, cx - 9, cy, cx + 9, cy, 1);
        line(b, cx - 8, cy + 1, cx + 8, cy + 1, 8);
      } else {
        ell(b, cx, cy, 10, 6.5 * open * (squint ? 0.5 : 1) + 0.5, 1);
        ell(b, cx, cy, 9, 5.5 * open * (squint ? 0.5 : 1), 9);
        ell(b, cx, cy, 4 + glow, Math.min(5.5 * open, 4 + glow), 10);
        ell(b, cx, cy, 2 + glow * 0.6, 2 + glow * 0.6, glow > 0.9 ? 11 : 8);
        if (glow > 1.6) set(b, cx, cy, 9);
      }
      return frameOf(b, PAL.hive, { head: { x: cx, y: cy, r: 12 } });
    };
    ASPR.eye = {
      walk: [eyeF(0, 0), eyeF(0, 0)],
      attack: [eyeF(0.5, 0), eyeF(1, 0.6), eyeF(1, 1.3), eyeF(1, 2)],
      hurt: [eyeF(1, 0, true), eyeF(0.4, 0, true)],
      death: [eyeF(0.6, 0, true), eyeF(0.3, 0, true), eyeF(0, 0), eyeF(0, 0), eyeF(0, 0)],
    };
  }
  /* 場景物件 */
  function buildProps() {
    const pal = PAL.prop,
      P = {};
    const one = (w, h, fn) => {
      const b = buf(w, h);
      fn(b, w / 2, h - 3);
      return frameOf(b, pal, null);
    };
    P.cover = [
      one(84, 44, (b, ox, gy) => {
        rectf(b, ox - 34, gy - 27, 68, 4, 1);
        PX.sCaps(b, ox - 30, gy - 25, ox + 30, gy - 25, 3.4, 3.4, 2);
        rectf(b, ox - 31, gy - 22, 62, 20, 1);
        rectf(b, ox - 30, gy - 22, 60, 19, 2);
        rectf(b, ox - 30, gy - 22, 60, 3, 3);
        for (let k = 0; k < 5; k++) rectf(b, ox - 30 + k * 12, gy - 22, 1, 19, 1);
        rectf(b, ox - 26, gy - 3, 6, 4, 1);
        rectf(b, ox + 20, gy - 3, 6, 4, 1);
      }), // 翻倒的桌子
      one(84, 44, (b, ox, gy) => {
        rectf(b, ox - 31, gy - 14, 30, 12, 1);
        rectf(b, ox - 30, gy - 13, 28, 11, 2);
        rectf(b, ox + 6, gy - 9, 22, 7, 1);
        rectf(b, ox + 7, gy - 8, 20, 6, 2);
        for (let k = 0; k < 6; k++) rectf(b, ox - 24 + k * 9, gy - 4 - (k % 3) * 3, 5, 3, 3);
      }),
    ]; // 打爛後
    P.barrel = [
      one(30, 40, (b, ox, gy) => {
        PX.sCaps(b, ox, gy - 24, ox, gy - 5, 7.6, 7.6, 5);
        rectf(b, ox - 8, gy - 22, 16, 2, 12);
        rectf(b, ox - 8, gy - 9, 16, 2, 12);
        ell(b, ox, gy - 26, 7.6, 2.6, 1);
        ell(b, ox, gy - 26, 6.4, 1.8, 6);
        tri(b, ox - 3, gy - 12, ox + 3, gy - 12, ox, gy - 19, 10);
      }),
    ];
    P.crate = [
      one(36, 32, (b, ox, gy) => {
        rectf(b, ox - 12, gy - 19, 24, 19, 1);
        rectf(b, ox - 11, gy - 18, 22, 17, 2);
        rectf(b, ox - 11, gy - 18, 22, 2, 4);
        rectf(b, ox - 11, gy - 10, 22, 1, 1);
        line(b, ox - 11, gy - 18, ox + 10, gy - 2, 3);
        rectf(b, ox - 2, gy - 12, 4, 4, 10);
      }),
      one(36, 32, (b, ox, gy) => {
        rectf(b, ox - 12, gy - 6, 24, 6, 1);
        rectf(b, ox - 11, gy - 5, 22, 4, 2);
        rectf(b, ox - 15, gy - 9, 8, 3, 3);
        rectf(b, ox + 8, gy - 8, 8, 3, 3);
      }),
    ];
    P.gen = [
      one(44, 48, (b, ox, gy) => {
        rectf(b, ox - 16, gy - 32, 32, 32, 1);
        rectf(b, ox - 15, gy - 31, 30, 30, 13);
        rectf(b, ox - 15, gy - 31, 30, 3, 15);
        rectf(b, ox - 11, gy - 25, 14, 10, 8);
        rectf(b, ox + 6, gy - 25, 6, 4, 10);
        rectf(b, ox + 6, gy - 18, 6, 3, 7);
        for (let k = 0; k < 4; k++) rectf(b, ox - 11 + k * 6, gy - 11, 3, 7, 12);
        rectf(b, ox - 4, gy - 38, 4, 7, 14);
      }),
      one(44, 48, (b, ox, gy) => {
        rectf(b, ox - 16, gy - 18, 32, 18, 1);
        rectf(b, ox - 15, gy - 17, 30, 16, 12);
        rectf(b, ox - 10, gy - 22, 12, 6, 13);
        for (let k = 0; k < 5; k++) rectf(b, ox - 12 + k * 6, gy - 6 - (k % 2) * 4, 4, 3, 8);
      }),
    ];
    // 教堂長椅：有高椅背，從後面看是一整面木板
    P.pew = [
      one(92, 46, (b, ox, gy) => {
        rectf(b, ox - 39, gy - 31, 78, 31, 1);
        rectf(b, ox - 38, gy - 30, 76, 29, 2);
        rectf(b, ox - 38, gy - 30, 76, 3, 4);
        rectf(b, ox - 38, gy - 14, 76, 1, 1);
        for (let k = 0; k < 4; k++) rectf(b, ox - 30 + k * 20, gy - 25, 1, 9, 3);
        rectf(b, ox - 41, gy - 35, 5, 35, 1);
        rectf(b, ox - 40, gy - 34, 3, 33, 3);
        rectf(b, ox + 36, gy - 35, 5, 35, 1);
        rectf(b, ox + 37, gy - 34, 3, 33, 3);
      }),
      one(92, 46, (b, ox, gy) => {
        rectf(b, ox - 36, gy - 9, 40, 8, 1);
        rectf(b, ox - 35, gy - 8, 38, 6, 2);
        rectf(b, ox + 10, gy - 6, 24, 5, 1);
        rectf(b, ox + 11, gy - 5, 22, 3, 3);
        for (let k = 0; k < 6; k++) rectf(b, ox - 28 + k * 10, gy - 12 - (k % 3) * 3, 5, 3, 3);
      }),
    ];
    // 貨架：鐵架上三層商品
    P.rack = [
      one(64, 64, (b, ox, gy) => {
        rectf(b, ox - 25, gy - 52, 50, 52, 1);
        rectf(b, ox - 24, gy - 51, 48, 50, 12);
        for (let r = 0; r < 3; r++) {
          const sy = gy - 49 + r * 16;
          rectf(b, ox - 23, sy + 12, 46, 2, 14);
          for (let k = 0; k < 7; k++) {
            const hh = 7 + ((k * 5 + r * 3) % 5);
            rectf(b, ox - 22 + k * 6.5, sy + 12 - hh, 5, hh, [6, 10, 9, 7, 15, 11, 5][(k + r * 2) % 7]);
            rectf(b, ox - 22 + k * 6.5, sy + 12 - hh, 5, 1, 9);
          }
        }
        rectf(b, ox - 25, gy - 52, 2, 52, 14);
        rectf(b, ox + 23, gy - 52, 2, 52, 14);
      }),
      one(64, 64, (b, ox, gy) => {
        rectf(b, ox - 26, gy - 10, 52, 9, 1);
        rectf(b, ox - 25, gy - 9, 50, 7, 12);
        rectf(b, ox - 25, gy - 9, 50, 1, 14);
        for (let k = 0; k < 8; k++) rectf(b, ox - 24 + k * 6, gy - 13 - (k % 3) * 2, 4, 4, [6, 10, 9, 7][k % 4]);
      }),
    ];
    // 滅火器
    P.ext = [
      one(20, 34, (b, ox, gy) => {
        PX.sCaps(b, ox, gy - 18, ox, gy - 4, 4.6, 4.6, 5);
        rectf(b, ox - 3, gy - 15, 6, 5, 9);
        rectf(b, ox - 2, gy - 26, 4, 4, 12);
        rectf(b, ox - 5, gy - 28, 9, 2, 1);
        rectf(b, ox + 3, gy - 27, 4, 1, 13);
        rectf(b, ox + 6, gy - 27, 1, 8, 1);
      }),
    ];
    // 沙包：兩層疊起來的矮牆
    P.sandbag = [
      one(84, 30, (b, ox, gy) => {
        for (let r = 0; r < 2; r++)
          for (let k = 0; k < (r ? 4 : 5); k++) {
            const x = ox - 34 + k * 14 + (r ? 7 : 0),
              y = gy - 8 - r * 7;
            rectf(b, x, y, 14, 8, 1);
            rectf(b, x + 1, y + 1, 12, 6, 3);
            rectf(b, x + 1, y + 1, 12, 1, 4);
            rectf(b, x + 6, y + 2, 1, 4, 2);
          }
      }),
      one(84, 30, (b, ox, gy) => {
        for (let k = 0; k < 4; k++) {
          rectf(b, ox - 30 + k * 15, gy - 5 - (k % 2) * 2, 12, 5, 1);
          rectf(b, ox - 29 + k * 15, gy - 4 - (k % 2) * 2, 10, 3, 2);
        }
      }),
    ];
    // 室內砲塔：三腳架上的自動機槍
    P.turret = [
      one(34, 44, (b, ox, gy) => {
        line(b, ox, gy - 16, ox - 9, gy - 1, 1);
        line(b, ox, gy - 16, ox + 9, gy - 1, 1);
        line(b, ox, gy - 16, ox, gy - 1, 14);
        rectf(b, ox - 8, gy - 28, 16, 12, 1);
        rectf(b, ox - 7, gy - 27, 14, 10, 13);
        rectf(b, ox - 7, gy - 27, 14, 2, 15);
        rectf(b, ox - 2, gy - 23, 4, 4, 10);
        rectf(b, ox - 3, gy - 34, 6, 7, 14);
        rectf(b, ox - 1, gy - 38, 2, 5, 1);
      }),
      one(34, 44, (b, ox, gy) => {
        rectf(b, ox - 10, gy - 8, 20, 8, 1);
        rectf(b, ox - 9, gy - 7, 18, 6, 12);
        line(b, ox - 8, gy - 8, ox + 6, gy - 14, 14);
        rectf(b, ox + 3, gy - 12, 5, 4, 8);
      }),
    ];
    // 躲藏櫃：一個人躲得進去的鐵櫃
    P.locker = [
      one(34, 56, (b, ox, gy) => {
        rectf(b, ox - 12, gy - 46, 24, 46, 1);
        rectf(b, ox - 11, gy - 45, 22, 44, 14);
        rectf(b, ox - 11, gy - 45, 22, 2, 15);
        rectf(b, ox, gy - 43, 1, 41, 12);
        for (let k = 0; k < 3; k++) {
          rectf(b, ox - 8, gy - 40 + k * 3, 6, 1, 1);
          rectf(b, ox + 3, gy - 40 + k * 3, 6, 1, 1);
        }
        rectf(b, ox - 3, gy - 24, 2, 5, 9);
        rectf(b, ox + 2, gy - 24, 2, 5, 9);
      }),
      one(34, 56, (b, ox, gy) => {
        rectf(b, ox - 14, gy - 9, 28, 9, 1);
        rectf(b, ox - 13, gy - 8, 26, 7, 13);
        rectf(b, ox - 16, gy - 14, 10, 6, 14);
        rectf(b, ox + 6, gy - 12, 9, 4, 12);
      }),
    ];
    // 瓦斯爐：白色的爐台，旁邊一支瓦斯桶
    P.stove = [
      one(40, 40, (b, ox, gy) => {
        rectf(b, ox - 14, gy - 22, 22, 22, 1);
        rectf(b, ox - 13, gy - 21, 20, 20, 15);
        rectf(b, ox - 13, gy - 21, 20, 3, 13);
        for (let k = 0; k < 2; k++) rectf(b, ox - 11 + k * 9, gy - 24, 6, 2, 1);
        rectf(b, ox - 10, gy - 14, 14, 9, 13);
        PX.sCaps(b, ox + 12, gy - 14, ox + 12, gy - 4, 4, 4, 5);
        rectf(b, ox + 11, gy - 20, 2, 4, 14);
      }),
      one(40, 40, (b, ox, gy) => {
        rectf(b, ox - 14, gy - 8, 24, 8, 1);
        rectf(b, ox - 13, gy - 7, 22, 6, 13);
        rectf(b, ox - 6, gy - 11, 8, 4, 14);
      }),
    ];
    // 煤氣罐：一支立著的紅色鋼瓶，上面有閥門；炸掉後剩一圈焦黑的底
    P.gastank = [
      one(30, 46, (b, ox, gy) => {
        PX.sCaps(b, ox, gy - 26, ox, gy - 8, 10, 10, 1);
        PX.sCaps(b, ox, gy - 26, ox, gy - 8, 9, 9, 13);
        rectf(b, ox - 7, gy - 24, 3, 16, 14);
        rectf(b, ox - 9, gy - 18, 18, 3, 5);
        rectf(b, ox - 3, gy - 39, 6, 4, 14);
        rectf(b, ox - 6, gy - 41, 12, 2, 13);
        rectf(b, ox - 8, gy - 2, 16, 2, 1);
      }),
      one(30, 46, (b, ox, gy) => {
        rectf(b, ox - 9, gy - 4, 18, 4, 1);
        rectf(b, ox - 6, gy - 6, 5, 3, 13);
        rectf(b, ox + 2, gy - 5, 4, 2, 14);
      }),
    ];
    // 壁爐：磚砌的，裡面有火
    P.hearth = [
      one(48, 44, (b, ox, gy) => {
        rectf(b, ox - 18, gy - 32, 36, 32, 1);
        rectf(b, ox - 17, gy - 31, 34, 30, 5);
        for (let k = 0; k < 5; k++) rectf(b, ox - 17, gy - 26 + k * 6, 34, 1, 12);
        rectf(b, ox - 19, gy - 34, 38, 4, 14);
        rectf(b, ox - 11, gy - 20, 22, 20, 1);
        tri(b, ox - 8, gy - 1, ox + 8, gy - 1, ox, gy - 16, 10);
        tri(b, ox - 4, gy - 1, ox + 4, gy - 1, ox + 1, gy - 9, 11);
      }),
      one(48, 44, (b, ox, gy) => {
        rectf(b, ox - 18, gy - 8, 36, 8, 1);
      }),
    ];
    // 衣櫃：兩扇門的木櫃，門縫裡有一隻紅眼睛
    P.wardrobe = [
      one(40, 60, (b, ox, gy) => {
        rectf(b, ox - 15, gy - 50, 30, 50, 1);
        rectf(b, ox - 14, gy - 49, 28, 48, 2);
        rectf(b, ox - 14, gy - 49, 28, 3, 3);
        rectf(b, ox - 1, gy - 46, 2, 44, 1);
        rectf(b, ox - 5, gy - 26, 2, 5, 9);
        rectf(b, ox + 3, gy - 26, 2, 5, 9);
        rectf(b, ox - 1, gy - 34, 2, 2, 7);
      }),
      one(40, 60, (b, ox, gy) => {
        rectf(b, ox - 16, gy - 10, 32, 10, 1);
        rectf(b, ox - 15, gy - 9, 30, 8, 2);
        rectf(b, ox - 18, gy - 15, 12, 6, 3);
        rectf(b, ox + 5, gy - 13, 10, 4, 2);
      }),
    ];
    // 場景機關（可以重複使用）。第二張圖不會用到（打不壞）
    const dev = (w, h, fn) => [one(w, h, fn), one(w, h, fn)];
    // 灑水總閥：紅色的立管，上面一個手輪
    P.sprinkler = dev(24, 40, (b, ox, gy) => {
      rectf(b, ox - 3, gy - 30, 6, 30, 1);
      rectf(b, ox - 2, gy - 29, 4, 28, 6);
      rectf(b, ox - 2, gy - 29, 1, 28, 7);
      ell(b, ox, gy - 22, 6, 6, 1);
      ell(b, ox, gy - 22, 5, 5, 5);
      ell(b, ox, gy - 22, 2, 2, 9);
      rectf(b, ox - 5, gy - 3, 10, 3, 13);
    });
    // 蒸氣閥：灰色的粗管，側邊一個黃色手輪，接頭冒著白氣
    P.steam = dev(28, 34, (b, ox, gy) => {
      rectf(b, ox - 6, gy - 26, 12, 26, 1);
      rectf(b, ox - 5, gy - 25, 10, 24, 14);
      rectf(b, ox - 5, gy - 25, 2, 24, 15);
      rectf(b, ox - 7, gy - 16, 14, 4, 13);
      ell(b, ox + 7, gy - 14, 4, 4, 1);
      ell(b, ox + 7, gy - 14, 3, 3, 10);
      rectf(b, ox - 2, gy - 30, 4, 4, 9);
    });
    // 配電箱：牆邊的灰色鐵箱，中間一支紅色的拉桿，上面有閃電標誌
    P.power = dev(28, 42, (b, ox, gy) => {
      rectf(b, ox - 9, gy - 34, 18, 26, 1);
      rectf(b, ox - 8, gy - 33, 16, 24, 14);
      rectf(b, ox - 8, gy - 33, 16, 2, 15);
      tri(b, ox - 1, gy - 30, ox + 3, gy - 30, ox - 2, gy - 23, 10);
      tri(b, ox + 2, gy - 25, ox - 3, gy - 25, ox + 2, gy - 18, 10);
      rectf(b, ox - 1, gy - 16, 3, 6, 6);
      rectf(b, ox - 2, gy - 8, 4, 8, 13);
    });
    // 警報器：一根柱子，頂上紅色的警鈴
    P.alarm = dev(20, 48, (b, ox, gy) => {
      rectf(b, ox - 2, gy - 32, 4, 32, 1);
      rectf(b, ox - 1, gy - 31, 2, 30, 13);
      ell(b, ox, gy - 36, 6, 6, 1);
      ell(b, ox, gy - 36, 5, 5, 6);
      ell(b, ox - 1, gy - 37, 2, 2, 7);
      rectf(b, ox - 1, gy - 30, 2, 2, 10);
      rectf(b, ox - 4, gy - 3, 8, 3, 13);
    });
    // 蟲卵：半透明的黃白色囊，裡面有黑影
    P.egg = [
      one(24, 22, (b, ox, gy) => {
        ell(b, ox, gy - 7, 8, 8, 1);
        ell(b, ox, gy - 7, 7, 7, 11);
        ell(b, ox - 2, gy - 9, 3, 3, 9);
        ell(b, ox + 1, gy - 5, 3, 2.4, 2);
        rectf(b, ox - 6, gy - 1, 12, 2, 13);
      }),
      one(24, 22, (b, ox, gy) => {
        rectf(b, ox - 7, gy - 3, 14, 3, 1);
        rectf(b, ox - 6, gy - 2, 12, 1, 10);
      }),
    ];
    P.sprinklerZ = P.sprinkler; // 加油站分區的灑水口：同一個造型
    ASPR.prop = P;
  }
  /* ---------- 組裝 ---------- */
  /* 造型覆寫：玩家在 editor.html「造型」分頁改過的調色盤與身體比例，存在 localStorage('homeguard:look')＝{pal:{怪:[16 個色碼]}, spec:{怪:{欄位:值}}} */
  PX.SPEC = SP;
  /* ---------- 倖存者（人類）：沿用人形骨架，站得直、沒有爪子；臉是膚色，帽子或頭髮各不同 ----------
     調色盤：2–4 衣服｜5–7 皮膚｜10–11 帽子或頭髮｜13–15 背光側的肢體 */
  const humanFace = style => (b, x, y, S) => {
    const rx = S.head * S.headW,
      ry = S.head;
    ell(b, x, y + 0.6, rx - 0.6, ry - 0.8, 5);
    ell(b, x - 0.4, y + 0.3, rx - 1.2, ry - 1.5, 6);
    rectf(b, x - 2.6, y - 0.4, 1.4, 1.4, 1);
    rectf(b, x + 1.2, y - 0.4, 1.4, 1.4, 1);
    rectf(b, x - 1.2, y + 2.8, 2.4, 0.9, 8);
    rectf(b, x - rx, y - ry - 0.6, rx * 2, ry * 0.8, 10); // 帽子或頭髮
    rectf(b, x - rx, y - ry - 0.6, rx * 2, 1, 11);
    if (style === 'helmet') rectf(b, x - rx - 1.6, y - ry * 0.3, rx * 2 + 3.2, 1.4, 10); // 安全帽的帽沿
    if (style === 'cap') rectf(b, x - rx, y - ry * 0.3, rx + 3.4, 1.4, 10); // 鴨舌帽
  };
  const SURVIVOR_LOOKS = {
    sv_electric: {
      face: 'helmet',
      k: 1,
      pal: ['#1e3050', '#3a5a8a', '#5a82b8', '#b08868', '#e0b890', '#f0d0a8', '#c8a018', '#f0cc30'],
    },
    sv_fixer: {
      face: 'cap',
      k: 1,
      pal: ['#4a3420', '#7a5a3c', '#a07a52', '#a07858', '#d8ac84', '#eccaa0', '#801c14', '#b83428'],
    },
    sv_kid: {
      face: 'hair',
      k: 0.72,
      pal: ['#285a38', '#4a8a5a', '#6ab07a', '#b08868', '#e8c098', '#f4d8b0', '#3a2414', '#5a3a20'],
    },
  };
  for (const id in SURVIVOR_LOOKS) {
    const L = SURVIVOR_LOOKS[id],
      k = L.k,
      p = L.pal;
    SP[id] = {
      leg: 21 * k,
      torso: 15 * k,
      hipW: 3.4 * k,
      stance: 3 * k,
      shW: 6.2 * k,
      chest: 5.4 * k,
      belly: 4.8 * k,
      legR: 2.3 * k,
      armR: 1.8 * k,
      hand: 1.6 * k,
      claws: 0,
      head: 6 * (k < 1 ? 0.9 : 1),
      headW: 0.9,
      neck: 3 * k,
      neckR: 1.8 * k,
      hunch: 0,
      jaw: 0,
    };
    KIT[id] = { armY: 13 * k, lift: 2.4, sway: 0.5 };
    PAL[id] = PX.hexs([
      null,
      '#0b0a10',
      p[0],
      p[1],
      p[2],
      p[3],
      p[4],
      p[5],
      '#3a1418',
      '#e8e8f0',
      p[6],
      p[7],
      '#a01018',
      '#141a28',
      p[0],
      p[1],
    ]);
    FACE[id] = humanFace(L.face);
  }
  PX.KIT = KIT;
  PX.SPEC0 = JSON.parse(JSON.stringify(SP, (k, v) => (typeof v === 'function' ? undefined : v)));
  PX.PAL0 = JSON.parse(JSON.stringify(PAL));
  PX.applyLook = function (look) {
    for (const k in PX.PAL0) PAL[k] = JSON.parse(JSON.stringify(PX.PAL0[k]));
    for (const k in PX.SPEC0) Object.assign(SP[k], PX.SPEC0[k]);
    if (!look) return;
    for (const k in look.pal || {}) if (PAL[k]) PAL[k] = PX.hexs(look.pal[k]);
    for (const k in look.spec || {})
      if (SP[k]) for (const f in look.spec[k]) if (typeof SP[k][f] === 'number') SP[k][f] = look.spec[k][f];
  };
  PX.loadLook = function () {
    try {
      return JSON.parse(localStorage.getItem('homeguard:look') || 'null');
    } catch (e) {
      return null;
    }
  };
  /* 人形怪的畫布大小 [寬, 高]。用同一套骨架（humanoid）畫，差別在比例（SP）、動作（KIT）、調色盤（PAL）、臉（FACE） */
  const HUMANOIDS = {
    shambler: [76, 84],
    runner: [76, 84],
    spitter: [76, 84],
    bloater: [84, 84],
    brute: [132, 112],
    sniper: [76, 84],
    wrecker: [96, 84],
    thief: [76, 84],
    necro: [76, 96],
    riot: [76, 84],
    soldier: [76, 84],
    frozen: [76, 84],
    oilman: [84, 84],
    tanker: [170, 150],
    conductor: [76, 104],
    howler: [76, 96],
  };
  PX.HUMANOIDS = HUMANOIDS;
  /* 沒有自己畫法的怪（資料有 art:{like}）：借用那隻人形怪的骨架、動作和臉，比例與調色盤各自一份（編輯器可以分開調） */
  function adoptArt() {
    for (const k in AR.monsters) {
      const like = AR.monsters[k].art && AR.monsters[k].art.like;
      if (!like || HUMANOIDS[k] || !HUMANOIDS[like]) continue;
      HUMANOIDS[k] = HUMANOIDS[like];
      KIT[k] = KIT[like];
      FACE[k] = FACE[like];
      SP[k] = Object.assign({}, SP[like]);
      PAL[k] = PAL[like].slice();
      const tint = AR.monsters[k].art.tint || {}; // 借來的造型改幾個顏色
      for (const i in tint) PAL[k][i] = PX.hexs(PAL[like].map((c, j) => (j === +i ? tint[i] : null)).map(c => c || '#000000'))[i];
      PX.SPEC0[k] = Object.assign({}, PX.SPEC0[like]);
      PX.PAL0[k] = JSON.parse(JSON.stringify(PAL[k]));
    }
  }
  PX.buildMonsters = function (look) {
    adoptArt();
    PX.applyLook(look === undefined ? PX.loadLook() : look);
    for (const k in HUMANOIDS) ASPR[k] = buildHumanoid(k, HUMANOIDS[k][0], HUMANOIDS[k][1]);
    ASPR.nest = buildNest();
    ASPR.crawler = buildCrawler();
    ASPR.boss = buildBoss();
    ASPR.climber = buildCrawler(PAL.climber);
    for (const id in SURVIVOR_LOOKS) ASPR[id] = buildHumanoid(id, 76, 84);
    buildHive();
    buildProps();
    // 專屬動作跟著「怎麼靠近」走，不跟著哪一隻怪：會吐的都有鼓起來→吐，會撲的都有騰空撲擊
    for (const k in HUMANOIDS) {
      const mv = (AR.monsters[k] || {}).move,
        mk = P => {
          const b = buf(HUMANOIDS[k][0], HUMANOIDS[k][1]);
          return frameOf(b, PAL[k], humanoid(b, SP[k], P, FACE[k]));
        };
      if (mv === 'spit')
        ASPR[k].spit = [
          mk({ crouch: 1, lean: -1.5, hy: -2, jaw: 0.3, pulse: 1.6, al: { x: -3, y: 10 }, ar: { x: 3, y: 10 } }),
          mk({ crouch: 2, lean: -2.5, hy: -3.5, jaw: 0.6, pulse: 2.4, al: { x: -5, y: 6 }, ar: { x: 5, y: 6 } }),
          mk({ crouch: 3, lean: 2, hy: 2.5, jaw: 1, pulse: 0, al: { x: -6, y: 13 }, ar: { x: 6, y: 13 } }),
        ];
      if (mv === 'zig')
        ASPR[k].leap = [
          mk({
            lift: 6,
            crouch: 6,
            lean: 2,
            hy: 1,
            jaw: 1,
            arm2: 1,
            fl: { x: -2, y: 5 },
            fr: { x: 2, y: 5 },
            al: { x: -9, y: -9, bend: 3, big: 1.3 },
            ar: { x: 9, y: -9, bend: 3, big: 1.3 },
          }),
          mk({
            lift: 10,
            crouch: 3,
            lean: 3,
            hy: 2,
            jaw: 1,
            arm2: -1,
            fl: { x: -3, y: 8 },
            fr: { x: 3, y: 3 },
            al: { x: 4, y: 5, bend: 6, big: 1.8 },
            ar: { x: -4, y: 5, bend: 6, big: 1.8 },
          }),
        ];
    }
    for (const kd in ASPR) for (const an in ASPR[kd]) for (const f of ASPR[kd][an]) if (!f.f) f.f = PX.flashOf(f.c);
  };
})();
