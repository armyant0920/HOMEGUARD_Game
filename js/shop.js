'use strict';
/* 商店畫面（守家的白天、撤離路線的商店共用）。左邊是今天的貨架：隨機三種插件、三種消耗品（越稀有越少出現、越貴），
   路線的商店另外賣槍。右邊是你身上的東西，可以賣掉換零件。貨與價錢在 data/arena.js 的 shop。 */
const SHOP = { from: 'title' };
const RARE_COL = ['', '#9aa', '#7ad0ff', '#ffd24a']; // 稀有度的顏色：普通｜少見｜稀有
const RARE_NAME = ['', '普通', '少見', '稀有'];
/* 依權重抽 n 個不重複的 */
function shopPick(ids, weight, n) {
  const pool = ids.slice(),
    out = [];
  while (out.length < n && pool.length) {
    let tot = 0;
    for (const id of pool) tot += weight(id);
    let r = Math.random() * tot,
      k = pool[0];
    for (const id of pool) {
      r -= weight(id);
      if (r <= 0) {
        k = id;
        break;
      }
    }
    out.push(k);
    pool.splice(pool.indexOf(k), 1);
  }
  return out;
}
/* 進一批新貨。guns＝這家店賣不賣槍（true＝全部都賣｜陣列＝只賣這幾把｜false＝不賣） */
function shopRoll(guns) {
  const S = AR.shop,
    P = AR.mods.parts,
    items = Object.keys(S.items).filter(k => !(k === 'turret' && A.ui.noKits) && (A.ui.shopHide || []).indexOf(k) < 0); // shopHide＝這個模式的商店不賣的東西
  A.shop = {
    parts: shopPick(Object.keys(P), id => S.weights[P[id].rare - 1], 3).map(id => ({ id, sold: false })),
    items: shopPick(items, k => S.weights[S.items[k].rare - 1], 3).map(k => ({ k, left: S.items[k].stock || 2 })),
    guns: guns
      ? AR.weaponOrder
          .slice(1)
          .filter(k => A.arsenal.indexOf(k) < 0 && (guns === true || guns.indexOf(k) >= 0))
          .map(k => ({ k, sold: false }))
      : [],
  };
}
function shopOpen() {
  if (!A.shop) shopRoll(A.ui.shopGuns || false);
  SHOP.from = state;
  state = 'shop';
  sfx.toggle();
}
/* 買一個消耗品的效果。回傳 false＝現在買不了（滿了） */
function shopGive(k) {
  if (k === 'ammo') return !!aGiveAmmo();
  if (k === 'heal') {
    if (A.hearts >= A.maxHearts) return false;
    A.hearts = Math.min(A.maxHearts, A.hearts + 2);
    return true;
  }
  return aItemAdd(k);
}
/* 身上可以賣的消耗品 */
const SHOP_CARRY = AR.itemOrder.filter(k => k !== 'turret');
function shopRects() {
  const R = { cards: [], sells: [], back: { x: 712, y: 478, w: 224, h: 46 } },
    S = AR.shop,
    P = AR.mods.parts,
    card = (i, row, o) => R.cards.push(Object.assign({ x: 24 + i * 152, y: 100 + row * 130, w: 144, h: 110 }, o));
  A.shop.parts.forEach((it, i) =>
    card(i, 0, {
      t: 'part',
      it,
      name: P[it.id].name,
      desc: P[it.id].desc,
      sub: '[' + AR.mods.slots[P[it.id].slot] + ']',
      rare: P[it.id].rare,
      price: Math.round(S.part[P[it.id].rare - 1] * (A.priceMul || 1)),
      gone: it.sold,
    }),
  );
  A.shop.items.forEach((it, i) =>
    card(i, 1, {
      t: 'item',
      it,
      name: S.items[it.k].name,
      desc: S.items[it.k].desc,
      sub: '剩 ' + it.left,
      rare: S.items[it.k].rare,
      price: Math.round(S.items[it.k].price * (A.priceMul || 1)),
      gone: it.left <= 0,
    }),
  );
  A.shop.guns.forEach((it, i) =>
    card(i, 2, {
      t: 'gun',
      it,
      name: aWbase(it.k).name,
      desc: '新武器（最多帶 ' + AR.carryMax + ' 把）',
      sub: '武器',
      rare: 3,
      price: (A.ui.gunPrice || S.weapon) + (A.ui.gunGrow || S.weaponGrow) * Math.max(0, A.arsenal.length - 2), // 手上的槍越多，下一把越貴
      gone: it.sold,
    }),
  );
  let y = 96;
  for (const k of SHOP_CARRY)
    if (A[k] > 0) {
      R.sells.push({ x: 500, y, w: 196, h: 30, t: 'item', k, price: Math.max(1, Math.floor(S.items[k].price * S.sellRate)) });
      y += 34;
    }
  A.partsBag.slice(0, 9).forEach((id, i) => {
    R.sells.push({ x: 712, y: 96 + i * 34, w: 224, h: 30, t: 'part', id, i, price: AR.mods.sell });
  });
  return R;
}
function shopClick(mx, my) {
  const R = shopRects();
  if (inBox(mx, my, R.back)) {
    state = SHOP.from;
    sfx.toggle();
    return;
  }
  for (const c of R.cards)
    if (inBox(mx, my, c)) {
      if (c.gone || A.scrap < c.price) return sfx.empty();
      if (c.t === 'part') {
        A.partsBag.push(c.it.id);
        c.it.sold = true;
      } else if (c.t === 'gun') {
        aApplyPerk(c.it.k);
        c.it.sold = true;
      } else {
        if (!shopGive(c.it.k)) return sfx.empty();
        c.it.left--;
      }
      A.scrap -= c.price;
      sfx.build();
      TL.ev('buy', { type: c.t, k: c.it.id || c.it.k });
      return;
    }
  for (const s of R.sells)
    if (inBox(mx, my, s)) {
      if (s.t === 'part') A.partsBag.splice(s.i, 1);
      else A[s.k]--;
      A.scrap += s.price;
      sfx.pickup();
      TL.ev('sell', { id: s.id || s.k });
      return;
    }
}
function shopDraw() {
  const R = shopRects(),
    m = G.mouse,
    P = AR.mods.parts,
    S = AR.shop;
  rect(0, 0, W, H, '#0a0d16');
  rect(0, 0, W, 74, '#101624');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('商店', 24, 46);
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  ctx.fillText('每次進的貨不一樣，越稀有越少見也越貴。右邊是你身上的東西，點一下賣掉。', 120, 44);
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 800, 46);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#778';
  ['插件', '消耗品', A.shop.guns.length ? '武器' : ''].forEach((t, i) => ctx.fillText(t, 24, 94 + i * 130));
  for (const c of R.cards) {
    const ok = !c.gone && A.scrap >= c.price,
      hov = inBox(m.x, m.y, c);
    rect(c.x, c.y, c.w, c.h, c.gone ? '#0e1016' : hov && ok ? '#1e2a44' : '#141a28');
    ctx.strokeStyle = c.gone ? '#2a2e3a' : RARE_COL[c.rare];
    ctx.lineWidth = c.rare === 3 && !c.gone ? 3 : 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.globalAlpha = c.gone ? 0.35 : 1;
    if (c.t === 'item' && c.it.k !== 'ammo' && c.it.k !== 'heal') aItemIcon(c.it.k, c.x + 24, c.y + 30);
    else if (c.t === 'gun') {
      ctx.save();
      ctx.translate(c.x + 26, c.y + 62);
      ctx.scale(0.42, 0.42);
      aGunSprite(ctx, c.it.k);
      ctx.restore();
    } else {
      rect(c.x + 12, c.y + 16, 24, 24, '#0b0a10');
      rect(c.x + 14, c.y + 18, 20, 20, c.t === 'part' ? RARE_COL[c.rare] : c.it.k === 'heal' ? '#ff2d3d' : '#d8b050');
    }
    ctx.fillStyle = '#fff';
    ctx.font = '15px monospace';
    ctx.fillText(c.name, c.x + 46, c.y + 26);
    ctx.fillStyle = RARE_COL[c.rare];
    ctx.font = '11px monospace';
    ctx.fillText(RARE_NAME[c.rare] + ' ' + c.sub, c.x + 46, c.y + 42);
    ctx.fillStyle = '#9cb';
    ctx.font = '12px monospace';
    wrapText(c.desc, c.x + 8, c.y + 64, c.w - 14, 15);
    ctx.fillStyle = c.gone ? '#667' : ok ? '#ffd24a' : '#933';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(c.gone ? '賣完了' : c.price + ' 零件', c.x + 8, c.y + c.h - 8);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#9ab';
  ctx.font = '13px monospace';
  ctx.fillText('身上的消耗品（點一下賣）', 500, 90);
  ctx.fillText('背包裡的插件（點一下賣）', 712, 90);
  for (const s of R.sells) {
    const hov = inBox(m.x, m.y, s);
    rect(s.x, s.y, s.w, s.h, hov ? '#2a1c1c' : '#14161e');
    ctx.strokeStyle = '#445';
    ctx.lineWidth = 1;
    ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w, s.h);
    ctx.fillStyle = '#dde';
    ctx.font = '13px monospace';
    ctx.fillText(
      s.t === 'part' ? '[' + AR.mods.slots[P[s.id].slot] + '] ' + P[s.id].name : S.items[s.k].name + ' ×' + A[s.k],
      s.x + 8,
      s.y + 20,
    );
    ctx.fillStyle = '#ffb0a0';
    ctx.textAlign = 'right';
    ctx.fillText('賣 +' + s.price, s.x + s.w - 8, s.y + 20);
    ctx.textAlign = 'left';
  }
  btn([R.back.x, R.back.y, R.back.w, R.back.h], '離開', true);
}
SCREENS.shop = { draw: () => shopDraw(), click: (x, y) => shopClick(x, y), music: 'day' };
