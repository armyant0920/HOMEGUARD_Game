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
/* 這把槍的某一項再升一級要多少零件；已經滿級回傳 null */
function benchCost(k, u) {
  const lv = A.wup[k][u],
    U = aUp(k, u);
  return lv >= U.max ? null : U.cost ? U.cost[lv] : Math.round(AR.mods.cost[0] * Math.pow(AR.mods.cost[1], lv));
}
/* 這一項的下一級還差幾級「其他升級」才能買（有 need 的才有前置條件；0＝可以買） */
function benchLack(k, u) {
  const U = aUp(k, u),
    need = U.need && U.need[A.wup[k][u]];
  if (!need) return 0;
  let have = 0;
  for (const o in A.wup[k]) if (o !== u) have += A.wup[k][o];
  return Math.max(0, need - have);
}
/* 背包裡裝得上目前這把槍的插件（附上它在背包裡的位置） */
function benchRects() {
  const R = { weapons: [], slots: [], bag: [], ups: [], back: { x: 712, y: 478, w: 224, h: 46 } };
  Object.keys(AR.mods.upgrades)
    .filter(u => !(u === 'carry' && aWbase(BENCH.weapon).reserve < 0) && !(u === 'sig' && !aWbase(BENCH.weapon).sig)) // 子彈無限的槍沒有「攜彈」；沒有特性的槍沒有「特性」
    .forEach((u, i) => R.ups.push({ x: 250 + i * 76, y: 482, w: 72, h: 44, u }));
  A.arsenal
    .slice()
    .sort((x, y) => A.order.indexOf(x) - A.order.indexOf(y))
    .forEach((k, i) => R.weapons.push({ x: 24, y: 96 + i * 56, w: 200, h: 48, k }));
  R.ammo = { x: 250 + 5 * 76, y: 482, w: 72, h: 44 }; // 排在五個升級的右邊
  R.belt = aItems()
    .filter(k => k !== 'herb')
    .map((k, i) => ({ x: 300 + i * 54, y: 6, w: 50, h: 44, k })); // 最上面一排：道具帶不帶上場
  Object.keys(AR.mods.slots).forEach((slot, i) => R.slots.push({ x: 250, y: 326 + i * 48, w: 420, h: 42, slot }));
  A.partsBag
    .map((id, i) => ({ id, i, P: benchParts()[id], fits: benchParts()[id].for.indexOf(BENCH.weapon) >= 0 }))
    .sort((a, b) => b.fits - a.fits)
    .slice(0, 7)
    .forEach((b, i) => R.bag.push({ x: 700, y: 96 + i * 50, w: 236, h: 42, b }));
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
  for (const r of R.belt) if (inBox(mx, my, r)) return void (aBeltToggle(r.k) ? sfx.toggle() : sfx.empty());
  if (inBox(mx, my, R.ammo)) {
    const B = AR.mods.ammo[BENCH.weapon],
      s = A.ws[BENCH.weapon],
      max = aWbase(BENCH.weapon).reserve;
    if (!B || A.scrap < B[1] || s.reserve >= max) return;
    A.scrap -= B[1];
    s.reserve = Math.min(max, s.reserve + B[0]);
    sfx.pickup();
    TL.ev('buyammo', { w: BENCH.weapon });
    return;
  }
  for (const r of R.ups)
    if (inBox(mx, my, r)) {
      const c = benchCost(BENCH.weapon, r.u);
      if (c === null || A.scrap < c || benchLack(BENCH.weapon, r.u)) return;
      A.scrap -= c;
      A.wup[BENCH.weapon][r.u]++;
      sfx.build();
      TL.ev('wup', { w: BENCH.weapon, u: r.u, lv: A.wup[BENCH.weapon][r.u] });
      return;
    }
  for (const r of R.weapons)
    if (inBox(mx, my, r)) {
      if (mx > r.x + r.w - 68 && mx <= r.x + r.w - 44) {
        // 上移／下移：決定 1、2、3 鍵各是哪一把
        const i = A.order.indexOf(r.k),
          j = i + (my < r.y + r.h / 2 ? -1 : 1);
        if (j >= 0 && j < A.order.length) {
          A.order.splice(i, 1);
          A.order.splice(j, 0, r.k);
          aSortOwned();
          sfx.toggle();
        }
        return;
      }
      if (mx > r.x + r.w - 44) {
        if (aCarryToggle(r.k))
          sfx.toggle(); // 右邊那一小格：帶／不帶
        else sfx.empty();
        return;
      }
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
      if (mx <= r.x + r.w - 46 && !r.b.fits) return; // 這把槍裝不上
      if (mx > r.x + r.w - 46) {
        A.partsBag.splice(r.b.i, 1); // 右邊那一小格：拆掉換零件
        A.scrap += AR.mods.sell;
        sfx.build();
        TL.ev('sell', { id: r.b.id });
        return;
      }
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
  ctx.font = '12px monospace';
  ctx.fillText('每把槍各自升級、各自裝插件。左邊：▲▼ 調順序（1–4 鍵）、最右邊選帶不帶（最多四把）。', 24, 68);
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 800, 46);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#9ab';
  ctx.fillText('道具：點一下帶／不帶', 172, 24);
  ctx.fillText('最多 ' + AR.beltMax + ' 種', 172, 40);
  for (const r of benchRects().belt) {
    const i = aBelt().indexOf(r.k),
      on = i >= 0;
    rect(r.x, r.y, r.w, r.h, on ? '#1c3a24' : '#12161f');
    ctx.strokeStyle = on ? '#9cff7a' : '#334';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
    ctx.globalAlpha = on || A[r.k] > 0 ? 1 : 0.35;
    aItemIcon(r.k, r.x + r.w / 2, r.y + 20);
    ctx.globalAlpha = 1;
    ctx.font = '11px monospace';
    ctx.fillStyle = on ? '#9cff7a' : '#778';
    ctx.fillText(on ? AR.beltKeys[i] : '—', r.x + 4, r.y + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cde';
    ctx.fillText('×' + A[r.k], r.x + r.w - 3, r.y + 41);
    ctx.textAlign = 'left';
  }
  // 左：槍
  for (const r of R.weapons) {
    const on = r.k === k,
      n = Object.values(A.wmods[r.k]).filter(Boolean).length,
      lv = Object.values(A.wup[r.k]).reduce((a, b) => a + b, 0);
    rect(r.x, r.y, r.w, r.h, on ? '#1c2840' : '#12161f');
    ctx.strokeStyle = on ? '#ffd24a' : '#445';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#fff';
    ctx.font = '17px monospace';
    ctx.fillText(aWbase(r.k).name, r.x + 12, r.y + 22);
    ctx.fillStyle = '#7ad0ff';
    ctx.font = '12px monospace';
    ctx.fillText('插件 ' + n + '/3　升級 ' + lv, r.x + 12, r.y + 40);
    const car = A.owned.indexOf(r.k) >= 0;
    ctx.fillStyle = '#9ab';
    ctx.font = '12px monospace';
    ctx.fillText('▲', r.x + r.w - 62, r.y + 18);
    ctx.fillText('▼', r.x + r.w - 62, r.y + 40);
    if (car) {
      ctx.fillStyle = '#ffd24a';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(A.owned.indexOf(r.k) + 1 + '', r.x + r.w - 84, r.y + 30); // 這把槍現在是第幾鍵
    }
    rect(r.x + r.w - 44, r.y, 44, r.h, car ? '#1c3a24' : '#1a1c24');
    ctx.fillStyle = car ? '#9cff7a' : '#778';
    ctx.font = '13px monospace';
    ctx.fillText(car ? '✓帶' : '不帶', r.x + r.w - 40, r.y + 29);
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
  if (w.reserve > 0)
    rows.push(['攜彈上限', w.reserve, Math.round(w.reserve / (1 + A.wup[k].carry * AR.mods.upgrades.carry.step)), 0]);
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
  // 升級：每把槍每一項分開買
  for (const r of R.ups) {
    const U = aUp(k, r.u), // 共用的設定加上這把槍自己的（特性的名稱與說明、彈匣一級加幾發）
      lv = A.wup[k][r.u],
      c = benchCost(k, r.u),
      lack = benchLack(k, r.u),
      ok = c !== null && A.scrap >= c && !lack;
    rect(r.x, r.y, r.w, r.h, ok ? '#1c2840' : '#12161f');
    ctx.strokeStyle = ok ? '#ffd24a' : '#334';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = ok ? '#fff' : '#778';
    ctx.font = '14px monospace';
    ctx.fillText(U.name + ' ' + lv + '/' + U.max, r.x + 6, r.y + 18);
    ctx.fillStyle = ok ? '#ffd24a' : '#667';
    ctx.font = '11px monospace';
    ctx.fillText(
      c === null
        ? '已滿'
        : lack
          ? '還差 ' + lack + ' 級'
          : (U.text ? '' : U.add ? '+' + U.add + '發 ' : (U.step > 0 ? '+' : '') + Math.round(U.step * 100) + '% ') + c + '零件',
      r.x + 6,
      r.y + 36,
    );
    if (U.text && inBox(G.mouse.x, G.mouse.y, r)) {
      // 特性：說明太長，滑鼠移上去才顯示在按鈕上方
      rect(250, 456, 452, 22, '#101522');
      ctx.fillStyle = '#8fb';
      ctx.font = '12px monospace';
      ctx.fillText(
        '特性「' +
          U.name +
          '」：每級 ' +
          U.text +
          (c === null ? '（已滿）' : lack ? ' · 這把槍的其他升級再買 ' + lack + ' 級才能升' : ' · ' + c + ' 零件'),
        256,
        471,
      );
    }
  }
  {
    const B = AR.mods.ammo[k],
      s = A.ws[k],
      max = aWbase(k).reserve,
      ok = B && A.scrap >= B[1] && s.reserve < max,
      r = R.ammo;
    rect(r.x, r.y, r.w, r.h, ok ? '#1c2840' : '#12161f');
    ctx.strokeStyle = ok ? '#9cff7a' : '#334';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = ok ? '#fff' : '#778';
    ctx.font = '14px monospace';
    ctx.fillText(B ? '買彈 +' + B[0] : '子彈無限', r.x + 6, r.y + 18);
    ctx.fillStyle = ok ? '#9cff7a' : '#667';
    ctx.font = '12px monospace';
    ctx.font = '11px monospace';
    ctx.fillText(B ? (s.reserve >= max ? '滿 ' : B[1] + '零 ') + s.reserve + '/' + max : '', r.x + 6, r.y + 36);
  }
  // 右：背包
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  ctx.fillText('背包（' + A.partsBag.length + '）點左邊裝上，點右邊拆掉換零件', 700, 90);
  for (const r of R.bag) {
    rect(r.x, r.y, r.w, r.h, r.b.fits ? '#161c2a' : '#0e1118');
    ctx.globalAlpha = r.b.fits ? 1 : 0.55; // 暗的＝這把槍裝不上，但可以拆
    ctx.strokeStyle = '#667';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#fff';
    ctx.font = '15px monospace';
    ctx.fillText('[' + AR.mods.slots[r.b.P.slot] + '] ' + r.b.P.name, r.x + 8, r.y + 18);
    ctx.fillStyle = '#9cff7a';
    ctx.font = '12px monospace';
    ctx.fillText(r.b.P.desc, r.x + 8, r.y + 35);
    ctx.globalAlpha = 1;
    rect(r.x + r.w - 46, r.y, 46, r.h, '#2a1c1c');
    ctx.fillStyle = '#ffb0a0';
    ctx.fillText('拆 +' + AR.mods.sell, r.x + r.w - 42, r.y + 26);
  }
  if (!R.bag.length) {
    ctx.fillStyle = '#556';
    ctx.fillText('背包是空的', 700, 120);
  }
  btn([R.back.x, R.back.y, R.back.w, R.back.h], '返回', true);
}
/* 其他畫面放「改裝槍枝」按鈕用：畫出來並回傳它的範圍 */
function benchButton(x, y, w) {
  const b = [x, y, w, 36];
  btn(b, '改裝槍枝（零件 ' + Math.floor(A.scrap) + ' · 插件 ' + A.partsBag.length + '）', true);
  return b;
}
SCREENS.bench = { draw: () => benchDraw(), click: (x, y) => benchClick(x, y), music: 'day' };
