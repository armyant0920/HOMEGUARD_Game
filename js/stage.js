'use strict';
/* 場景：畫面的幾何、入口的種類與位置、牆上的裝飾。資料在 data/arena.js 的 stages。
   這個檔案不碰戰鬥狀態，所以遊戲和編輯器（editor.html 的「場景」分頁）都能用。

   座標有兩種：
   - 低解析度畫面的像素 (x, y)：480×270，戰鬥畫面先畫在這個大小再放大兩倍。
   - 房間裡的位置 (u, z)：u＝左右 -1..1；z＝遠近，0 在後牆、1 貼在玩家臉上。aProj 把它換成畫面像素。 */
const AR = HG_DATA.arena,
  LW = 480,
  LH = 270,
  FLOOR0 = 148, // 後牆與地板交界的 y
  FLOOR1 = 262, // 貼臉時腳的 y
  CEIL_Y = 38;
/* 東西在遠處與貼臉時畫多大（倍率）。預設遠處很小，適合一次很多怪；慢節奏模式改成遠處接近門的大小、貼臉時擋住畫面 */
const PROJ = { far: 0.45, near: 1.8 };
function aSetScale(far, near) {
  PROJ.far = far;
  PROJ.near = near;
}
function aProj(u, z) {
  // s＝怪物的大小倍率；ps＝物件（掩體、油桶…）的大小倍率，不隨規則改變
  return { x: 240 + u * lerp(150, 214, z), y: lerp(FLOOR0, FLOOR1, z), s: lerp(PROJ.far, PROJ.near, z), ps: lerp(0.45, 1.8, z) };
}
function aUnproj(x, y) {
  const z = clamp((y - FLOOR0) / (FLOOR1 - FLOOR0), 0, 1);
  return { z, u: clamp((x - 240) / lerp(150, 214, z), -1, 1) };
}
/* 畫一個對齊像素的矩形 */
function ar(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* 入口的種類。
   role＝波次表用哪個名字叫它：'door' 走進來的、'win' 翻進來的、'vent' 爬進來的。
   wall＝開在後牆上，位置用 x（畫面像素，入口中心）；其餘種類開在房間中間，位置用 u、z。
   enter＝怪從這裡出現的方式：沒寫＝從後牆走出來｜'rise' 從地板爬上來｜'fall' 從天花板掉下來｜'side' 從畫面邊緣衝進來。
   t＝出現動作的秒數（這段時間打不到牠）。 */
const ENT_TYPES = {
  door: { name: '門', role: 'door', wall: true, y: 62, w: 46, h: 86, t: 0.5 },
  window: { name: '窗', role: 'win', wall: true, y: 58, w: 54, h: 56, t: 0.5, sill: -36 },
  vent: { name: '通風口', role: 'vent', wall: true, y: 132, w: 24, h: 13, t: 0.5 },
  /* 場景專屬的入口。
     batch＝怪不是一隻一隻來，而是每 every 秒「到站」一次、一口氣全出來（sync＝同種入口同時開門）
     sealed＝一開始不存在：進場景 after 秒（範圍內隨機）後才被撞開，之後是普通的入口 */
  shutter: { name: '鐵捲門', role: 'door', wall: true, y: 66, w: 70, h: 82, t: 0.5 },
  elevator: { name: '電梯', role: 'door', wall: true, y: 62, w: 50, h: 86, t: 0.5, batch: { every: 6 } },
  train: { name: '列車車門', role: 'door', wall: true, y: 62, w: 46, h: 86, t: 0.5, batch: { every: 8, sync: true } },
  crash: { name: '被車撞破的牆', role: 'door', wall: true, y: 72, w: 66, h: 76, t: 0.5, sealed: { after: [7, 12] } },
  fridge: { name: '冰櫃', role: 'fridge', wall: true, y: 60, w: 22, h: 82, t: 0.9 }, // 只有指定從這裡出來的怪會用（凍屍）
  hatch: { name: '地板暗門', role: 'vent', enter: 'rise', t: 0.8 },
  hole: { name: '天花板破洞', role: 'win', enter: 'fall', t: 0.6 },
  side: { name: '側門', role: 'door', enter: 'side', t: 0.6 },
};
const ENT_ROLES = { door: 'door', winL: 'win', winR: 'win', win: 'win', vent: 'vent' };
/* 牆上的裝飾。x＝左邊緣的畫面像素。brk＝可以打破掉補給的範圍（相對於 x） */
const DECOR_TYPES = {
  shelf: { name: '書櫃', w: 58 },
  cabinet: { name: '矮櫃與燈', w: 68 },
  locker: { name: '鐵櫃', w: 44 },
  pipes: { name: '水管', w: 60 },
  crates: { name: '木箱堆', w: 50 },
  picture: { name: '畫（可打破）', w: 30, brk: { x: 2, y: 64, w: 26, h: 32 } },
  frame: { name: '小畫框（可打破）', w: 22, brk: { x: 2, y: 62, w: 18, h: 22 } },
  clock: { name: '掛鐘（可打破）', w: 22, brk: { x: 0, y: 55, w: 22, h: 22 } },
  poster: { name: '海報（可打破）', w: 24, brk: { x: 0, y: 60, w: 24, h: 34 } },
  fridge: { name: '冷飲冰箱', w: 54 },
  magrack: { name: '雜誌架', w: 40 },
  counter: { name: '櫃台與收銀機', w: 66 },
  vending: { name: '販賣機', w: 40 },
  statue: { name: '聖母像', w: 32 },
  cross: { name: '十字架', w: 26 },
  candles: { name: '燭台', w: 26 },
  altar: { name: '祭壇', w: 70 },
  boiler: { name: '鍋爐', w: 52 },
  tires: { name: '輪胎堆', w: 46 },
  toolboard: { name: '工具牆', w: 58 },
  mapboard: { name: '路線圖', w: 48 },
  medcab: { name: '藥品櫃', w: 44 },
};

/* 把一個場景整理成固定的格式：入口一律是物件並且有 id，缺的欄位補上預設值。
   舊格式的入口是字串（'door'、'winL'、'winR'、'vent'），這裡換成新格式。 */
const ENT_LEGACY = {
  door: { type: 'door', x: 232 },
  winL: { type: 'window', x: 123 },
  winR: { type: 'window', x: 349 },
  vent: { type: 'vent', x: 297 },
};
function aStageNorm(S) {
  const used = {};
  S.ents = (S.ents || []).map(e => (typeof e === 'string' ? Object.assign({ id: e }, ENT_LEGACY[e]) : e));
  S.ents.forEach((e, i) => {
    if (!e.id || used[e.id]) e.id = e.type + i;
    used[e.id] = true;
  });
  if (!S.decor)
    S.decor = [
      ['shelf', 16],
      ['cabinet', 396],
      ['picture', 160],
      ['frame', 274],
      ['clock', 377],
    ];
  if (!S.props) S.props = [];
  S.wallStyle = S.wallStyle || 'paper';
  S.floorStyle = S.floorStyle || 'wood';
  return S;
}
/* 編輯器存在瀏覽器裡的場景（改過的與自訂的），蓋在內建的上面 */
function aStagesLoadCustom() {
  let custom = {};
  try {
    custom = JSON.parse(localStorage.getItem('homeguard:stages') || '{}');
  } catch (e) {}
  for (const id in custom) if (!aStageCheck(aStageNorm(custom[id])).length) AR.stages[id] = custom[id];
}

/* 入口在房間裡的位置（怪從這裡出現） */
function aEntPos(e) {
  if (ENT_TYPES[e.type].wall) return { u: clamp((e.x - 240) / 150, -1, 1), z: 0 };
  if (e.type === 'side') return { u: e.side < 0 ? -1.3 : 1.3, z: e.z };
  return { u: e.u, z: e.z };
}
/* 入口在畫面上佔的範圍（畫木板、滑鼠指到它時用） */
function aEntRect(e) {
  const T = ENT_TYPES[e.type];
  if (T.wall) return { x: e.x - T.w / 2, y: T.y, w: T.w, h: T.h };
  if (e.type === 'side') {
    const p = aProj(1, e.z),
      h = 76 * p.s;
    return { x: e.side < 0 ? 0 : LW - 18, y: p.y - h, w: 18, h };
  }
  const p = aProj(e.u, e.z);
  if (e.type === 'hole') return { x: aProj(e.u, 0).x - 20, y: 4, w: 40, h: 26 };
  return { x: p.x - 17 * p.s, y: p.y - 6 * p.s, w: 34 * p.s, h: 11 * p.s };
}
const aStageEnt = (S, id) => S.ents.find(e => e.id === id);
const aStageHasRole = (S, role) => S.ents.some(e => ENT_TYPES[e.type].role === role);
/* 波次表要求從 at 出怪（入口的 id，或 'door'／'winL'／'winR'／'vent' 這類角色名）：
   回傳這個場景裡實際要用的入口。找不到同角色的就退而求其次。skip(e) 回傳 true 的入口不能用。 */
function aStagePickEnt(S, at, skip) {
  const ok = S.ents.filter(e => !(skip && skip(e)));
  const exact = ok.find(e => e.id === at);
  if (exact) return exact;
  const pick = list => list[(Math.random() * list.length) | 0];
  const role = ENT_ROLES[at] || 'door';
  for (const r of [role, role === 'vent' ? 'door' : 'win', 'door', 'vent']) {
    const list = ok.filter(e => ENT_TYPES[e.type].role === r);
    if (list.length) return pick(list);
  }
  return pick(ok.length ? ok : S.ents);
}
/* 場景裡可以打破的東西（由裝飾決定） */
function aStageBreaks(S) {
  const out = [];
  for (const [kind, x] of S.decor) {
    const b = DECOR_TYPES[kind] && DECOR_TYPES[kind].brk;
    if (b) out.push({ x: x + b.x, y: b.y, w: b.w, h: b.h, broken: false });
  }
  return out;
}
/* 檢查一個場景能不能用；回傳問題清單（給編輯器顯示） */
function aStageCheck(S) {
  const errs = [];
  if (!S.name) errs.push('沒有名稱');
  for (const k of ['wall', 'wains', 'floor']) if (!Array.isArray(S[k])) errs.push('缺少顏色：' + k);
  if (!S.ents || !S.ents.some(e => e.type === 'door')) errs.push('至少要有一個「門」（BOSS 與突圍的出口都用它）');
  for (const e of S.ents || []) {
    const T = ENT_TYPES[e.type];
    if (!T) errs.push('不認得的入口種類：' + e.type);
    else if (T.wall && !(e.x >= 30 && e.x <= LW - 30)) errs.push(T.name + ' 的 x 要在 30–' + (LW - 30));
    else if (!T.wall && e.type !== 'side' && !(Math.abs(e.u) <= 1 && e.z >= 0.15 && e.z <= 0.75))
      errs.push(T.name + ' 的 u 要在 -1–1、z 要在 0.15–0.75');
    else if (e.type === 'side' && !(e.z >= 0.15 && e.z <= 0.75)) errs.push('側門的 z 要在 0.15–0.75');
  }
  for (const d of S.decor || []) if (!DECOR_TYPES[d[0]]) errs.push('不認得的裝飾：' + d[0]);
  for (const p of S.props || []) if (!AR.props[p[0]]) errs.push('不認得的物件：' + p[0]);
  return errs;
}
for (const id in AR.stages) aStageNorm(AR.stages[id]);
aStagesLoadCustom();
