'use strict';
/* 白天「到房間裡佈置工事」：用戰鬥時的視角看這個方向，把沙包、油桶、躲藏櫃、砲塔擺在地上任何位置。
   操作：點下面的東西拿起一個新的 → 點地上放下；點已經擺好的東西可以拿起來換位置；拿著的時候可以按「拆掉」。
   工事存在 room.forts（[{k,u,z}]），砲塔的位置在 room.turAt。規則（上限、間距、範圍）在 data/house.js 的 forts。 */
const HPL = { room: 1, phase: '', hold: null, ent: null }; // ent＝選了哪個入口（加固、通電鐵網）｜hold＝手上拿著的 { k, from: 原本那個工事｜'turret'｜null（新買的） }
/* 手上拿的是不是「自己買的工事」（可以拆掉退錢）；砲塔和帶回家的機關只能搬 */
const hplFort = f => !!f && f !== 'turret' && f.dev === undefined;
const hplName = k => HPL_NAME[k] || (AR.props[k].dev && AR.props[k].dev.name) || k;
const HPL_NAME = { sandbag: '沙包', barrel: '油桶', locker: '躲藏櫃', turret: '砲塔', gastank: '煤氣罐' };
/* 打開（或重新整理）這個方向的預覽：照現在的佈置擺出一間房 */
function hPlaceOpen(i) {
  const r = HS.rooms[i];
  if (state !== 'hplace') ((HPL.phase = A.phase), (HPL.hold = null));
  if (HPL.room !== i || state !== 'hplace') HPL.ent = null;
  HPL.room = i;
  A.enc = A.enc || { stage: r.stage, waves: [{ name: '' }] };
  aRoomEnter(hMkStore(r, true)); // 預覽用的房間（不影響今晚真正的那一間）
  A.phase = 'place';
  A.darkK = A.darkTarget = 0;
  A.spots = [];
  state = 'hplace';
}
/* 下面那一排：每種東西的價錢、還能不能再買 */
function hPlaceItems() {
  const r = HS.rooms[HPL.room],
    D = AR_H.day,
    F = AR_H.forts,
    sc = Math.floor(A.scrap),
    it = (k, cost, n, max, tip) => ({ k, cost, n, max, tip, on: n < max && sc >= cost });
  const out = [
    it('sandbag', D.sandbag, hFortN(r, 'sandbag'), F.max.sandbag, '擋住怪的路，怪要拆或繞；也擋得住觸手'),
    it('barrel', D.barrels, hFortN(r, 'barrel'), F.max.barrel, '打爆會炸一片並留火；只用一晚'),
    it('gastank', D.gastank, hFortN(r, 'gastank'), F.max.gastank, '打破後 3 秒整間爆炸：小怪全滅、大怪重傷；你要先轉到別的方向'),
  ];
  const c = D.turret[r.turret];
  out.push(
    r.turret && r.turHp <= 0
      ? { k: 'turret', act: 'fix', label: '修理砲塔', cost: D.turretFix, on: sc >= D.turretFix, tip: '砲塔壞了，修好才會動' }
      : {
          k: 'turret',
          act: 'up',
          label: r.turret ? '砲塔 Lv' + r.turret + (c === undefined ? '（滿）' : ' → ' + (r.turret + 1)) : '砲塔',
          cost: c,
          ap: 1,
          on: c !== undefined && sc >= c && HS.ap > 0,
          tip: '自動開火（要亮燈）。買了之後點地上決定位置，之後點它可以再搬；買和升級各要 1 行動',
        },
  );
  return out.map((x, i) => Object.assign(x, { x: 348 + i * 92, y: 482, w: 88, h: 46 }));
}
/* 已經擺好的東西在畫面上的位置（用來點選） */
function hPlacePlaced() {
  const r = HS.rooms[HPL.room],
    list = r.forts.map(f => ({ ref: f, k: f.k, u: f.u, z: f.z }));
  if (r.turret > 0) {
    const t = r.turAt || AR_H.forts.turretAt;
    list.push({ ref: 'turret', k: 'turret', u: t[0], z: t[1] });
  }
  (r.devs || []).forEach((k, i) => list.push({ ref: { dev: i }, k, u: hDevAt(r, i)[0], z: hDevAt(r, i)[1] })); // 帶回家的機關也可以搬
  return list.map(o => {
    const p = aProj(o.u, o.z);
    return Object.assign(o, { x: p.x * 2 - 28, y: p.y * 2 - 46, w: 56, h: 52 });
  });
}
const HPL_BACK = [760, 482, 176, 46];
const HPL_DROP = [652, 406, 100, 40]; // 拿著東西時：拆掉／放下
/* 選了入口之後出現的兩顆按鈕（加固、通電鐵網）和這個入口在畫面上的框 */
const hPlaceEntBtns = () =>
  HPL.ent ? hEntActions(HPL.ent).map((b, i) => Object.assign(b, { x: 300 + i * 198, y: 66, w: 190, h: 40 })) : [];
const hPlaceEntBox = E => {
  const R = hRect(E);
  return { x: R.x * 2, y: R.y * 2, w: R.w * 2, h: R.h * 2 };
};
function hPlaceClick(mx, my) {
  const r = HS.rooms[HPL.room],
    D = AR_H.day,
    H0 = HPL.hold;
  if (hitBtn(mx, my, HPL_BACK)) {
    HPL.hold = null;
    A.phase = HPL.phase;
    state = 'hday';
    sfx.toggle();
    return;
  }
  for (let i = 0; i < HS.rooms.length; i++)
    if (hitBtn(mx, my, [24 + i * 104, 482, 98, 46])) {
      HPL.hold = null;
      hPlaceOpen(i);
      sfx.toggle();
      return;
    }
  if (H0 && hitBtn(mx, my, HPL_DROP)) {
    // 拿著的東西：新買的＝不買了；原本擺著的＝拆掉（沙包、櫃子退一半零件，油桶全退）
    if (hplFort(H0.from)) {
      r.forts = r.forts.filter(f => f !== H0.from);
      A.scrap += H0.k === 'barrel' ? D.barrels : Math.floor(D[H0.k] / 2);
    }
    HPL.hold = null;
    sfx.toggle();
    hPlaceOpen(HPL.room);
    return;
  }
  for (const b of hPlaceEntBtns())
    if (inBox(mx, my, b)) {
      if (!b.on) return sfx.empty();
      b.act();
      TL.ev('day', { a: b.label, ap: HS.ap, scrap: Math.floor(A.scrap), view: 1 });
      sfx.build();
      hPlaceOpen(HPL.room);
      return;
    }
  if (my >= PANEL_Y) {
    for (const it of hPlaceItems())
      if (inBox(mx, my, it)) {
        if (!it.on) return sfx.empty();
        if (it.k === 'turret') {
          // 砲塔：買／升級／修理是立刻生效的；位置之後點它再搬
          A.scrap -= it.cost;
          if (it.act === 'fix') r.turHp = AR_H.turretHp;
          else ((HS.ap -= 1), r.turret++, (r.turHp = AR_H.turretHp));
          if (it.act === 'up' && r.turret === 1) HPL.hold = { k: 'turret', from: 'turret' }; // 剛買的：直接拿在手上，點地上決定擺哪
          TL.ev('day', { a: r.name.split(' · ')[1] + '：' + it.label, ap: HS.ap, scrap: Math.floor(A.scrap), view: 1 });
          sfx.build();
          hPlaceOpen(HPL.room);
        } else {
          HPL.hold = { k: it.k, from: null };
          sfx.toggle();
        }
        return;
      }
    return;
  }
  const g = aUnproj(mx / 2, Math.max(my / 2, FLOOR0 + 4)),
    F = AR_H.forts,
    u = clamp(g.u, F.area[0], F.area[1]),
    z = clamp(g.z, F.area[2], F.area[3]);
  if (H0) {
    if (!hFortOk(r, u, z, H0.from)) return sfx.empty();
    if (H0.from === 'turret') r.turAt = [u, z];
    else if (H0.from && H0.from.dev !== undefined) (r.devPos = r.devPos || [])[H0.from.dev] = [u, z];
    else if (H0.from) ((H0.from.u = u), (H0.from.z = z));
    else {
      A.scrap -= D[H0.k === 'barrel' ? 'barrels' : H0.k];
      r.forts.push({ k: H0.k, u, z });
      TL.ev('day', {
        a: r.name.split(' · ')[1] + '：擺' + hplName(H0.k),
        scrap: Math.floor(A.scrap),
        view: 1,
        u: +u.toFixed(2),
        z: +z.toFixed(2),
      });
    }
    sfx.build();
    // 新買的：買得起、沒到上限就繼續拿著同一種，可以連續擺
    const again = !H0.from && hPlaceItems().find(x => x.k === H0.k);
    HPL.hold = again && again.on ? { k: H0.k, from: null } : null;
    hPlaceOpen(HPL.room);
    return;
  }
  // 沒拿東西：點到已經擺好的就拿起來
  const hit = hPlacePlaced()
    .filter(o => inBox(mx, my, o))
    .sort((a, b) => b.z - a.z)[0];
  if (hit) {
    HPL.hold = { k: hit.k, from: hit.ref };
    HPL.ent = null;
    sfx.toggle();
    return;
  }
  // 點門、窗、通風口：選它（再點一次或點別的地方取消），上面出現加固的按鈕
  const E = r.ents.find(e => inBox(mx, my, hPlaceEntBox(e)));
  HPL.ent = E && E !== HPL.ent ? E : null;
  if (E) sfx.toggle();
}
function hPlaceDraw() {
  const m = G.mouse,
    r = HS.rooms[HPL.room],
    H0 = HPL.hold,
    F = AR_H.forts;
  arenaRender(); // 畫出這個方向現在的樣子（phase 是 place，不會畫戰鬥的介面）
  rect(0, 0, W, 40, 'rgba(8,10,16,0.88)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('佈置：' + r.name, 20, 27);
  ctx.fillStyle = '#cde';
  ctx.font = '14px monospace';
  ctx.fillText(
    '零件 ' +
      Math.floor(A.scrap) +
      '　行動 ' +
      HS.ap +
      '　' +
      (H0 ? '點地上放下' + hplName(H0.k) + '（紅色＝太擠）' : '點門窗可以加固；點下面的東西拿一個新的；點擺好的可以搬'),
    300,
    26,
  );
  for (const E of r.ents) {
    if (!E.cameLast) continue;
    const R = hRect(E);
    ctx.fillStyle = '#ff8070';
    ctx.textAlign = 'center';
    ctx.fillText('昨晚 ' + E.cameLast + ' 隻', (R.x + R.w / 2) * 2, R.y * 2 - 8);
    ctx.textAlign = 'left';
  }
  // 入口：滑鼠移上去或選了的框起來；選了的在上面列出它的狀態和兩顆按鈕
  if (!H0)
    for (const E of r.ents) {
      const B = hPlaceEntBox(E),
        sel = E === HPL.ent;
      if (!sel && !(inBox(m.x, m.y, B) && m.y < PANEL_Y && !hPlacePlaced().some(o => inBox(m.x, m.y, o)))) continue;
      ctx.strokeStyle = sel ? '#ffd24a' : '#fff';
      ctx.lineWidth = sel ? 3 : 2;
      ctx.strokeRect(B.x, B.y, B.w, B.h);
      if (!sel) {
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText('點一下加固' + E.name, B.x + B.w / 2, B.y + B.h + 16);
        ctx.textAlign = 'left';
      }
    }
  if (HPL.ent) {
    const E = HPL.ent;
    rect(292, 42, 404, 70, 'rgba(8,10,16,0.92)');
    ctx.fillStyle = '#dde';
    ctx.font = '13px monospace';
    ctx.fillText(
      E.name + ' · ' + AR_H.ent.names[E.lvl] + ' · 耐久 ' + Math.round(E.hp) + '/' + E.maxHp + (E.elec ? ' · 已通電' : ''),
      300,
      58,
    );
    for (const b of hPlaceEntBtns()) {
      const hov = inBox(m.x, m.y, b);
      rect(b.x, b.y, b.w, b.h, hov && b.on ? '#222a3e' : '#12161f');
      ctx.strokeStyle = b.on ? '#ffd24a' : '#334';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = b.on ? '#fff' : '#778';
      ctx.font = '14px monospace';
      ctx.fillText(b.label, b.x + 8, b.y + 17);
      ctx.fillStyle = b.on ? '#ffd24a' : '#667';
      ctx.font = '11px monospace';
      ctx.fillText(b.sub, b.x + 8, b.y + 33);
    }
    ctx.font = '14px monospace';
  }
  // 可以擺的範圍
  const cs = [
    [F.area[0], F.area[2]],
    [F.area[1], F.area[2]],
    [F.area[1], F.area[3]],
    [F.area[0], F.area[3]],
  ].map(c => aProj(c[0], c[1]));
  ctx.strokeStyle = 'rgba(255,210,74,0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(cs[3].x * 2, cs[3].y * 2);
  for (const c of cs) ctx.lineTo(c.x * 2, c.y * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 已經擺好的：滑鼠移上去標出來
  if (!H0)
    for (const o of hPlacePlaced())
      if (inBox(m.x, m.y, o)) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText('點一下拿起來', o.x + o.w / 2, o.y - 6);
        ctx.textAlign = 'left';
      }
  // 手上拿著的：跟著滑鼠，顯示放得下去嗎
  if (H0 && m.y < PANEL_Y) {
    const g = aUnproj(m.x / 2, Math.max(m.y / 2, FLOOR0 + 4)),
      u = clamp(g.u, F.area[0], F.area[1]),
      z = clamp(g.z, F.area[2], F.area[3]),
      p = aProj(u, z),
      ok = hFortOk(r, u, z, H0.from),
      P = AR.props[H0.k],
      w = P.hw * p.ps * 4,
      hh = P.h * p.ps * 2;
    ctx.fillStyle = ok ? 'rgba(127,224,192,0.28)' : 'rgba(255,80,64,0.3)';
    ctx.fillRect(p.x * 2 - w / 2, p.y * 2 - hh, w, hh);
    ctx.strokeStyle = ok ? '#7fe0c0' : '#ff5040';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x * 2 - w / 2, p.y * 2 - hh, w, hh);
    ctx.fillStyle = ok ? '#7fe0c0' : '#ff8070';
    ctx.textAlign = 'center';
    ctx.fillText(hplName(H0.k), p.x * 2, p.y * 2 - hh - 6);
    ctx.textAlign = 'left';
  }
  rect(0, PANEL_Y, W, H - PANEL_Y, 'rgba(8,10,16,0.94)');
  HS.rooms.forEach((x, i) => btn([24 + i * 104, 482, 98, 46], x.name.split(' · ')[1], i !== HPL.room));
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 3;
  ctx.strokeRect(24 + HPL.room * 104, 482, 98, 46);
  let tip = '';
  for (const it of hPlaceItems()) {
    const hov = inBox(m.x, m.y, it),
      held = H0 && !H0.from && H0.k === it.k;
    if (hov) tip = it.tip;
    rect(it.x, it.y, it.w, it.h, held ? '#2a3a20' : hov && it.on ? '#222a3e' : '#12161f');
    ctx.strokeStyle = held ? '#9cff7a' : it.on ? '#ffd24a' : '#334';
    ctx.lineWidth = 2;
    ctx.strokeRect(it.x, it.y, it.w, it.h);
    ctx.fillStyle = it.on ? '#fff' : '#778';
    ctx.font = '13px monospace';
    ctx.fillText(it.label || HPL_NAME[it.k] + ' ' + it.n + '/' + it.max, it.x + 5, it.y + 18);
    ctx.fillStyle = it.on ? '#ffd24a' : '#667';
    ctx.font = '11px monospace';
    ctx.fillText(it.cost === undefined ? '' : it.cost + ' 零件' + (it.ap ? ' · 1 行動' : ''), it.x + 5, it.y + 36);
  }
  if (H0) btn(HPL_DROP, hplFort(H0.from) ? '拆掉' : '放下', true);
  if (tip) {
    rect(340, 452, 410, 24, 'rgba(8,10,16,0.92)');
    ctx.fillStyle = '#8fb';
    ctx.font = '12px monospace';
    ctx.fillText(tip, 346, 468);
  }
  btn(HPL_BACK, '回白天畫面', true);
}
SCREENS.hplace = { draw: () => hPlaceDraw(), click: (x, y) => hPlaceClick(x, y), music: 'day' };
