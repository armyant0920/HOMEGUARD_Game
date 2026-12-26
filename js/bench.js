'use strict';
/* 改裝槍枝的畫面（所有模式共用）。左邊選槍，中間是這把槍的三個插槽與數值，右邊是背包裡裝得上的插件。
   點背包裡的插件＝裝上（原本那格的會退回背包）；點插槽＝拆下來。資料在 A.wmods / A.partsBag，規則在 data/arena.js 的 mods。 */
const BENCH = { from: 'title', weapon: 'pistol' };
function benchOpen() {
  BENCH.from = state;
  BENCH.weapon = A.weapon;
  state = 'bench';
  sfx.toggle();
}
const benchParts = () => AR.mods.parts;
/* 背包裡裝得上目前這把槍的插件（附上它在背包裡的位置） */
function benchBag() {
  return A.partsBag.map((id, i) => ({ id, i, P: benchParts()[id] })).filter(x => x.P.for.indexOf(BENCH.weapon) >= 0);
}
function benchRects() {
  const R = { weapons: [], slots: [], bag: [], back: { x: 712, y: 478, w: 224, h: 46 } };
  A.owned.forEach((k, i) => R.weapons.push({ x: 24, y: 96 + i * 56, w: 200, h: 48, k }));
  Object.keys(AR.mods.slots).forEach((slot, i) => R.slots.push({ x: 250, y: 330 + i * 50, w: 420, h: 42, slot }));
  benchBag().forEach((b, i) => R.bag.push({ x: 700, y: 96 + i * 50, w: 236, h: 42, b }));
  return R;
}
function benchClick(mx, my) {
  const R = benchRects(),
    M = A.wmods[BENCH.weapon];
  if (inBox(mx, my, R.back)) {
    state = BENCH.from;
    sfx.toggle();
    return;
  }
  for (const r of R.weapons)
    if (inBox(mx, my, r)) {
      BENCH.weapon = r.k;
      sfx.toggle();
      return;
    }
  for (const r of R.slots)
    if (inBox(mx, my, r) && M[r.slot]) {
      A.partsBag.push(M[r.slot]); // 拆下來
      M[r.slot] = null;
      benchRefit();
      return;
    }
  for (const r of R.bag)
    if (inBox(mx, my, r)) {
      const slot = r.b.P.slot;
      A.partsBag.splice(r.b.i, 1);
      if (M[slot]) A.partsBag.push(M[slot]); // 原本那格的退回背包
      M[slot] = r.b.id;
      benchRefit();
      TL.ev('mod', { w: BENCH.weapon, slot, id: r.b.id });
      return;
    }
}
/* 改裝後彈匣容量可能變了：把彈匣裝到新的容量以內 */
function benchRefit() {
  const s = A.ws[BENCH.weapon];
  s.mag = Math.min(s.mag, aWdef(BENCH.weapon).mag);
  sfx.build();
}
function benchDraw() {
  const R = benchRects(),
    k = BENCH.weapon,
    w = aWdef(k),
    base = aWbase(k),
    M = A.wmods[k],
    P = benchParts();
  rect(0, 0, W, H, '#0a0d16');
  rect(0, 0, W, 74, '#101624');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('改裝槍枝', 24, 46);
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  ctx.fillText('每把槍三個插槽。插件只對裝上去的那把槍有效。菁英怪、補給、搜刮都可能掉插件。', 190, 44);
  // 左：槍
  for (const r of R.weapons) {
    const on = r.k === k,
      n = Object.values(A.wmods[r.k]).filter(Boolean).length;
    rect(r.x, r.y, r.w, r.h, on ? '#1c2840' : '#12161f');
    ctx.strokeStyle = on ? '#ffd24a' : '#445';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#fff';
    ctx.font = '17px monospace';
    ctx.fillText(aWbase(r.k).name, r.x + 12, r.y + 22);
    ctx.fillStyle = '#7ad0ff';
    ctx.font = '12px monospace';
    ctx.fillText('已裝 ' + n + '/3', r.x + 12, r.y + 40);
  }
  // 中：槍的樣子與數值
  rect(250, 96, 420, 220, '#12161f');
  const g = AGUN[k];
  ctx.save();
  ctx.translate(340, 326);
  ctx.scale(1.35, 1.35);
  ctx.imageSmoothingEnabled = false;
  aGunSprite(ctx, k);
  ctx.restore();
  const rows = [
    ['傷害', w.dmg, base.dmg, 1],
    ['射速（發/秒）', 1 / w.rate, 1 / base.rate, 1],
    ['彈匣', w.mag, base.mag, 0],
    ['裝填（秒）', w.shell ? w.reload * w.mag : w.reload, base.shell ? base.reload * base.mag : base.reload, 1, true],
    ['貫穿', w.pierce, base.pierce || 0, 0],
  ];
  if (w.radius) rows.push(['擴散範圍', w.radius, base.radius, 0], ['彈丸', w.pellets, base.pellets, 0]);
  if (w.burst) rows.push(['連發', w.burst, 1, 0]);
  ctx.font = '15px monospace';
  rows.forEach(([name, v, b, dp, lowerBetter], i) => {
    const y = 124 + i * 26,
      better = lowerBetter ? v < b - 0.001 : v > b + 0.001,
      worse = lowerBetter ? v > b + 0.001 : v < b - 0.001;
    ctx.fillStyle = '#9ab';
    ctx.fillText(name, 440, y);
    ctx.fillStyle = better ? '#9cff7a' : worse ? '#ff7a6a' : '#fff';
    ctx.fillText(v.toFixed(dp) + (better || worse ? '（原本 ' + b.toFixed(dp) + '）' : ''), 560, y);
  });
  // 插槽
  for (const r of R.slots) {
    const id = M[r.slot];
    rect(r.x, r.y, r.w, r.h, id ? '#1c2840' : '#12161f');
    ctx.strokeStyle = id ? '#7ad0ff' : '#334';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#9ab';
    ctx.font = '13px monospace';
    ctx.fillText(AR.mods.slots[r.slot], r.x + 10, r.y + 26);
    ctx.fillStyle = id ? '#fff' : '#556';
    ctx.font = '15px monospace';
    ctx.fillText(id ? P[id].name + '　' + P[id].desc : '（空的）', r.x + 70, r.y + 18);
    if (id) {
      ctx.fillStyle = '#778';
      ctx.font = '12px monospace';
      ctx.fillText('點一下拆下來', r.x + 70, r.y + 35);
    }
  }
  // 右：背包
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  ctx.fillText('背包裡裝得上這把槍的（' + R.bag.length + '）　全部 ' + A.partsBag.length + ' 個', 700, 86);
  for (const r of R.bag) {
    rect(r.x, r.y, r.w, r.h, '#161c2a');
    ctx.strokeStyle = '#667';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#fff';
    ctx.font = '15px monospace';
    ctx.fillText('[' + AR.mods.slots[r.b.P.slot] + '] ' + r.b.P.name, r.x + 8, r.y + 18);
    ctx.fillStyle = '#9cff7a';
    ctx.font = '12px monospace';
    ctx.fillText(r.b.P.desc, r.x + 8, r.y + 35);
  }
  if (!R.bag.length) {
    ctx.fillStyle = '#556';
    ctx.fillText('沒有裝得上這把槍的插件', 700, 120);
  }
  btn([R.back.x, R.back.y, R.back.w, R.back.h], '返回', true);
}
/* 其他畫面放「改裝槍枝」按鈕用：畫出來並回傳它的範圍 */
function benchButton(x, y, w) {
  const b = [x, y, w, 36];
  btn(b, '改裝槍枝（背包 ' + A.partsBag.length + '）', A.partsBag.length > 0);
  return b;
}
SCREENS.bench = { draw: () => benchDraw(), click: (x, y) => benchClick(x, y), music: 'day' };
