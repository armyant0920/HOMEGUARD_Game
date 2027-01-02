'use strict';
/* 小鎮地圖的底圖（俯視的像素畫，240 行高的小圖放大兩倍）：道路、鐵路、雜屋、樹、廢車，以及每個地點自己的建築。
   地點的位置在 data/town.js（x, y 是畫面座標，建築畫在那個點上）。要加新地點：在 TOWN_BLD 加一個同名的畫法。 */
let TOWN_MAP = null;
const TOWN_ROADS = {
  h: [
    [135, 10, 470, 10],
    [75, 30, 330, 8],
    [200, 30, 330, 8],
  ],
  v: [
    [120, 40, 236, 8],
    [235, 40, 236, 8],
    [330, 75, 200, 8],
  ],
}; // [位置, 起, 迄, 寬]
function townMapGet() {
  if (TOWN_MAP) return TOWN_MAP;
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 270;
  const g = c.getContext('2d'),
    r = (x, y, w, h, col) => ((g.fillStyle = col), g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)));
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
  r(0, 0, 480, 270, '#10151c');
  for (let i = 0; i < 900; i++) r(rnd() * 480, rnd() * 270, 1, 1, rnd() < 0.5 ? '#141b22' : '#0d1117'); // 地面的雜點
  // 道路
  const onRoad = (x, y, pad) =>
    TOWN_ROADS.h.some(R => Math.abs(y - R[0]) < R[3] / 2 + pad && x > R[1] - pad && x < R[2] + pad) ||
    TOWN_ROADS.v.some(R => Math.abs(x - R[0]) < R[3] / 2 + pad && y > R[1] - pad && y < R[2] + pad);
  for (const R of TOWN_ROADS.h)
    (r(R[1], R[0] - R[3] / 2 - 1, R[2] - R[1], R[3] + 2, '#1c2028'), r(R[1], R[0] - R[3] / 2, R[2] - R[1], R[3], '#262a34'));
  for (const R of TOWN_ROADS.v)
    (r(R[0] - R[3] / 2 - 1, R[1], R[3] + 2, R[2] - R[1], '#1c2028'), r(R[0] - R[3] / 2, R[1], R[3], R[2] - R[1], '#262a34'));
  for (const R of TOWN_ROADS.h) for (let x = R[1] + 4; x < R[2] - 4; x += 10) r(x, R[0], 5, 1, '#4a4a40');
  for (const R of TOWN_ROADS.v) for (let y = R[1] + 4; y < R[2] - 4; y += 10) r(R[0], y, 1, 5, '#4a4a40');
  // 鐵路
  for (let y = 34; y < 238; y += 4) r(434, y, 14, 1, '#3a2e26');
  r(436, 34, 1, 204, '#6a6a72');
  r(445, 34, 1, 204, '#6a6a72');
  // 雜屋與樹（避開道路和地點）
  const P = Object.values(TOWN.places).map(p => [p.x / 2, p.y / 2]),
    free = (x, y) => !onRoad(x, y, 12) && P.every(p => Math.abs(p[0] - x) > 34 || Math.abs(p[1] - y) > 26) && x < 420;
  const roofs = ['#232c38', '#2a2433', '#2c2a26', '#1f2a2a', '#30262a'];
  for (let y = 46; y < 232; y += 19)
    for (let x = 22; x < 420; x += 24) {
      const hx = x + rnd() * 6,
        hy = y + rnd() * 4,
        k = rnd();
      if (!free(hx, hy)) continue;
      if (k < 0.62) {
        const w = 12 + Math.floor(rnd() * 6),
          h = 9 + Math.floor(rnd() * 4),
          col = roofs[Math.floor(rnd() * roofs.length)];
        r(hx - w / 2 - 1, hy - h / 2 - 1, w + 2, h + 2, '#0a0c12');
        r(hx - w / 2, hy - h / 2, w, h, col);
        r(hx - w / 2, hy - h / 2, w, 1, '#3a4350');
        r(hx - w / 2, hy, w, 1, '#0f1218'); // 屋脊
        if (rnd() < 0.18) r(hx - 2, hy + h / 2 - 3, 2, 2, '#c8a040'); // 還亮著的窗
      } else if (k < 0.9) {
        r(hx - 3, hy - 3, 7, 7, '#0c1a14');
        r(hx - 2, hy - 2, 5, 5, '#16301f');
        r(hx - 1, hy - 2, 2, 2, '#1f4a2c');
      }
    }
  // 路上的廢車與血跡
  for (let i = 0; i < 16; i++) {
    const R = TOWN_ROADS.h[i % 3],
      x = R[1] + 10 + rnd() * (R[2] - R[1] - 20),
      y = R[0] - 2 + rnd() * 3;
    if (i % 4 === 3) {
      r(x, y, 5, 3, '#3a0d12');
      r(x + 2, y + 1, 5, 2, '#52121a');
    } else {
      r(x - 1, y - 1, 9, 6, '#0a0c12');
      r(x, y, 7, 4, ['#4a2a26', '#2a3a4a', '#4a4a3a', '#3a3a40'][i % 4]);
      r(x + 2, y + 1, 3, 2, '#141a22');
    }
  }
  for (const id in TOWN.places) TOWN_BLD[id] && TOWN_BLD[id](r, TOWN.places[id].x / 2, TOWN.places[id].y / 2);
  return (TOWN_MAP = c);
}
/* 一棟房子：屋頂＋正面的牆、門、兩扇亮著的窗 */
function townHouse(r, cx, cy, w, h, roof, hi, wall) {
  const x = cx - w / 2,
    y = cy - h / 2;
  r(x - 1, y - 1, w + 2, h + 2, '#06070b');
  r(x, y, w, h - 8, roof);
  r(x, y, w, 1, hi);
  r(x, y + (h - 8) / 2, w, 1, '#0c0e14');
  r(x, y + h - 8, w, 8, wall);
  r(cx - 2, y + h - 6, 5, 6, '#06070b');
  for (const d of [-1, 1])
    (r(cx + d * (w / 2 - 7) - 2, y + h - 6, 5, 3, '#06070b'), r(cx + d * (w / 2 - 7) - 1, y + h - 5, 3, 1, '#e0b850'));
}
const TOWN_BLD = {
  shop(r, x, y) {
    townHouse(r, x, y, 40, 26, '#6a4426', '#9a6a3a', '#3a2a20');
    r(x - 12, y + 4, 24, 5, '#d0a030'); // 招牌：鐵鎚
    r(x - 4, y + 5, 2, 3, '#3a2a20');
    r(x - 5, y + 5, 4, 1, '#3a2a20');
    r(x + 2, y + 6, 6, 1, '#3a2a20');
  },
  guns(r, x, y) {
    townHouse(r, x, y, 40, 26, '#4a1c20', '#7a2c30', '#2a2226');
    r(x - 10, y - 11, 20, 10, '#06070b'); // 屋頂的招牌：一把手槍
    r(x - 9, y - 10, 18, 8, '#d0a030');
    r(x - 6, y - 8, 11, 2, '#1a1416');
    r(x + 2, y - 6, 3, 3, '#1a1416');
    r(x - 1, y - 6, 2, 1, '#1a1416');
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) r(x + d * 13 - 2 + i * 2, y + 7, 1, 3, '#06070b'); // 鐵窗
  },
  clinic(r, x, y) {
    townHouse(r, x, y, 40, 26, '#b8c0c8', '#e8eef2', '#6a7480');
    r(x - 2, y - 11, 5, 11, '#c02030'); // 屋頂的紅十字
    r(x - 5, y - 8, 11, 5, '#c02030');
  },
  hospital(r, x, y) {
    townHouse(r, x, y, 46, 28, '#9aa8b4', '#d8e4ec', '#5a6672');
    r(x - 7, y - 12, 14, 11, '#e8eef2'); // 屋頂的 H
    r(x - 5, y - 10, 3, 7, '#2a5a9a');
    r(x + 2, y - 10, 3, 7, '#2a5a9a');
    r(x - 5, y - 8, 10, 3, '#2a5a9a');
    r(x - 26, y + 9, 8, 5, '#06070b'); // 門口的救護車
    r(x - 25, y + 10, 6, 3, '#e8e8e8');
    r(x - 23, y + 10, 2, 3, '#c02030');
  },
  store(r, x, y) {
    townHouse(r, x, y, 44, 24, '#2a4a44', '#3c6a60', '#22302c');
    for (let i = 0; i < 11; i++) r(x - 22 + i * 4, y + 4, 4, 3, i % 2 ? '#e8e8e0' : '#c03030'); // 紅白遮雨棚
    r(x - 16, y - 9, 32, 5, '#e8e0a0');
    for (let i = 0; i < 5; i++) r(x - 13 + i * 6, y - 8, 3, 3, '#2a4a44'); // 招牌字
  },
  gas(r, x, y) {
    r(x - 24, y - 4, 48, 16, '#1a1c22'); // 水泥地
    r(x + 10, y - 12, 14, 11, '#06070b');
    r(x + 11, y - 11, 12, 9, '#4a3a2a'); // 收銀小屋
    r(x + 14, y - 6, 4, 4, '#e0b850');
    for (const d of [-12, 0])
      (r(x + d - 2, y + 2, 5, 7, '#06070b'), r(x + d - 1, y + 3, 3, 5, '#c03030'), r(x + d - 1, y + 3, 3, 1, '#e8e8e0')); // 加油機
    r(x - 23, y - 9, 32, 9, '#06070b'); // 頂棚
    r(x - 22, y - 8, 30, 7, '#d8d8d0');
    r(x - 22, y - 3, 30, 2, '#c03030');
    r(x - 19, y - 7, 10, 3, '#e0a020');
  },
  police(r, x, y) {
    townHouse(r, x, y, 44, 28, '#22386a', '#3a5a9a', '#2a3040');
    r(x - 5, y - 11, 4, 3, '#e03030'); // 警示燈
    r(x + 1, y - 11, 4, 3, '#3060e0');
    r(x - 12, y + 6, 24, 4, '#e8e8e8');
    for (let i = 0; i < 6; i++) r(x - 10 + i * 4, y + 7, 2, 2, '#22386a');
    r(x + 26, y + 6, 12, 7, '#06070b'); // 停在外面的警車
    r(x + 27, y + 7, 10, 5, '#e8e8e8');
    r(x + 30, y + 7, 4, 5, '#22386a');
    r(x + 31, y + 9, 2, 1, '#e03030');
  },
  truck(r, x, y) {
    for (let i = 0; i < 4; i++)
      (r(x - 26 + i * 15, y + 10, 10, 4, '#06070b'), r(x - 25 + i * 15, y + 11, 8, 2, i % 2 ? '#e0c020' : '#2a2a2a')); // 路障
    r(x - 21, y - 9, 42, 16, '#06070b');
    r(x - 20, y - 8, 28, 14, '#4a5a34'); // 帆布車斗
    for (let i = 0; i < 4; i++) r(x - 18 + i * 7, y - 8, 1, 14, '#38462a');
    r(x + 9, y - 7, 11, 12, '#5c6e40'); // 車頭
    r(x + 14, y - 5, 5, 8, '#141a22');
    r(x - 16, y - 4, 6, 6, '#e8e8e0'); // 白星
    r(x - 14, y - 6, 2, 10, '#e8e8e0');
    for (const d of [-14, 12]) (r(x + d, y + 6, 6, 3, '#06070b'), r(x + d, y - 11, 6, 3, '#06070b')); // 輪子
    for (let i = 0; i < 3; i++) r(x + 24 + (i % 2) * 3, y - 6 + i * 4, 7, 3, '#6a5a3a'); // 沙包
  },
  casino(r, x, y) {
    townHouse(r, x, y, 44, 26, '#3a1c4a', '#6a3a8a', '#221628');
    r(x - 15, y - 12, 30, 10, '#06070b'); // 屋頂的霓虹招牌
    r(x - 14, y - 11, 28, 8, '#c02050');
    for (let i = 0; i < 5; i++) r(x - 12 + i * 6, y - 9, 3, 4, i % 2 ? '#ffe060' : '#fff0c0');
    for (let i = 0; i < 9; i++) r(x - 20 + i * 5, y + 4, 2, 2, i % 2 ? '#ffe060' : '#c080ff'); // 一排燈泡
  },
  final(r, x, y) {
    r(x - 38, y + 12, 86, 6, '#3a3a40'); // 月台
    for (let i = 0; i < 9; i++) r(x - 36 + i * 9, y + 13, 5, 1, '#e0c020');
    townHouse(r, x - 4, y, 62, 28, '#3a2c2c', '#6a4a44', '#2a2224');
    r(x - 10, y - 24, 12, 16, '#06070b'); // 鐘樓
    r(x - 9, y - 23, 10, 14, '#4a3a38');
    r(x - 7, y - 21, 6, 6, '#e8e0c0');
    r(x - 4, y - 20, 1, 3, '#06070b');
    r(x - 4, y - 18, 2, 1, '#06070b');
    r(x - 24, y + 6, 40, 4, '#c8b060');
    for (const cy of [y - 40, y - 12, y + 16])
      (r(x + 37, cy, 12, 26, '#06070b'),
        r(x + 38, cy + 1, 10, 24, '#5a2424'),
        r(x + 40, cy + 3, 6, 8, '#141a22'),
        r(x + 40, cy + 14, 6, 8, '#141a22')); // 停在軌道上的列車
  },
};
