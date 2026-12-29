'use strict';
/* 守家白天的「外出」（data/house.js 的 trips）。
   安全的地點＝原本的搜刮，不用打。危險的地點＝到那個場景打一場「搜索物資箱」：那裡的特色怪會出現，
   可以隨時按 T 撤退（帶走已經打開的箱子），全部打開並清完才有稀有獎勵。受的傷和用掉的子彈都帶進當晚。
   戰鬥期間把守家的掛勾暫時換成 TRIP_HOOKS，回來再換回去。 */
/* 每天早上決定今天有哪幾個危險地點可以去 */
function hTripRoll() {
  const T = AR_H.trips;
  HS.tripLv = HS.tripLv || {};
  HS.tripToday = 0;
  HS.tripPick = false;
  HS.tripOffer = Object.keys(T.places)
    .sort(() => Math.random() - 0.5)
    .slice(0, T.offer);
}
/* 這個地點全部清完會拿到什麼（文字） */
function hTripPrize(id) {
  const T = AR_H.trips,
    g = T.places[id].gun;
  const dv = T.places[id].dev && !(HS.devGot || {})[id] ? '、' + AR.props[T.places[id].dev].dev.name + '（裝在家裡）' : '';
  return (g && A.arsenal.indexOf(g) < 0 ? aWbase(g).name : '插件 ×' + T.parts) + dv;
}
/* 選地點的對話框 */
function hTripInfo() {
  const T = AR_H.trips,
    used = HS.tripToday >= T.perDay,
    weak = A.hearts < T.minHp,
    opts = [
      {
        label: '附近的空屋（安全）',
        sub: '不用打 · 一些零件和子彈 · 三成機率回程被咬（-1 心）',
        act: () => (HS.ap--, hScavenge()),
      },
    ];
  for (const id of HS.tripOffer) {
    const S = AR.stages[AR_H.trips.places[id].stage],
      lv = HS.tripLv[id] || 0;
    opts.push({
      label: S.name + '（危險 · 第 ' + (lv + 1) + ' 級）',
      sub: used
        ? '今天已經去過危險的地方了'
        : weak
          ? '傷太重，去不了'
          : '有' + AR.monsters[S.special].name + ' · 開箱拿補給，全清拿：' + hTripPrize(id),
      off: used || weak,
      act: () => hTripGo(id),
    });
  }
  opts.push({ label: '不去了', sub: '', act: () => {} });
  return {
    title: '外出：要去哪裡？',
    text: '危險的地方要打一場：按 T 可以隨時撤退。受的傷、用掉的子彈都會帶進今晚。',
    opts,
  };
}
function hTripClick(mx, my) {
  const o = modalClick(hTripInfo(), mx, my);
  if (!o) return;
  HS.tripPick = false;
  sfx.build();
  o.act();
}
const TRIP_HOOKS = {
  keyDown(e, k) {
    if (k !== 't' || A.phase !== 'wave') return false;
    hTripEnd(false);
    return true;
  },
  drawHud() {
    const o = A.obj || {};
    ctx.textAlign = 'left';
    ctx.font = '13px monospace';
    ctx.fillStyle = '#ffd24a';
    ctx.fillText('T 撤退（帶走已經打開的 ' + (o.found || 0) + ' 箱；全部打開並清完才有稀有獎勵）', 20, 150);
  },
  lootOptions: opts => opts.push(['scrap', AR.loot.scrap]),
  onEnd: win => HOUSE_HOOKS.onEnd(win),
  summary: () => HOUSE_HOOKS.summary() + ' · 死在外出的路上',
};
/* 出發去危險的地點 */
function hTripGo(id) {
  const T = AR_H.trips,
    P = T.places[id],
    lv = HS.tripLv[id] || 0,
    d = clamp(Math.round(T.depth[0] + HS.night * T.depth[1] + lv * T.depth[2]), 1, ROUTE.depthMax),
    enc = routeEnc({ type: 'search', variant: null, loc: P.stage, dark: false, done: false, tier: clamp(lv + 1, 1, 4) }, d, null);
  HS.ap--;
  HS.tripToday++;
  HS.trip = { id, hooks: A.hooks, ui: A.ui };
  A.hooks = TRIP_HOOKS;
  A.ui = { winTitle: A.ui.winTitle, noKits: true, scrapMul: A.ui.scrapMul, stageInTitle: true, showScrap: true };
  enc.final = false;
  enc.onClear = () => hTripEnd(true);
  TL.ev('trip', { id, lv: lv + 1, d });
  aBegin(enc);
}
/* 回家。full＝全部打開並清完 */
function hTripEnd(full) {
  const T = AR_H.trips,
    id = HS.trip.id,
    P = T.places[id],
    name = AR.stages[P.stage].name,
    found = (A.obj && A.obj.found) || 0;
  let msg;
  if (full) {
    const prize = hTripPrize(id);
    A.scrap += T.full;
    if (P.gun && A.arsenal.indexOf(P.gun) < 0) aApplyPerk(P.gun);
    else for (let i = 0; i < T.parts; i++) aGivePart();
    HS.tripLv[id] = (HS.tripLv[id] || 0) + 1;
    HS.devGot = HS.devGot || {};
    if (P.dev && !HS.devGot[id]) ((HS.devGot[id] = true), (HS.devPick = P.dev)); // 第一次清完：把那裡的機關拆回家，回到白天選裝在哪
    msg =
      name +
      '清空了：零件 +' +
      T.full +
      '、' +
      prize +
      (HS.devPick ? '，還拆了一個' + AR.props[HS.devPick].dev.name + '回來' : '') +
      '。下次去那裡會更危險。';
    sfx.win();
  } else {
    msg = '從' + name + '撤退了，帶回 ' + found + ' 箱的東西。沒有拿到稀有獎勵。';
    sfx.pickup();
  }
  TL.ev('tripEnd', { id, full, found, hearts: A.hearts });
  aReturnStolen(); // 被竊賊偷走的槍不會留在那裡
  A.hooks = HS.trip.hooks;
  A.ui = HS.trip.ui;
  HS.trip = null;
  A.enc = null;
  A.mons = [];
  A.projs = [];
  A.fires = [];
  A.banner = '';
  A.bannerT = 0;
  state = 'hday';
  hLog(msg);
}
/* 把帶回來的機關裝在哪個方向 */
function hDevInfo() {
  const D = AR.props[HS.devPick].dev;
  return {
    title: '帶回來的' + D.name + '要裝在哪裡？',
    text: '晚上開槍打它就啟動，冷卻後可以再用。裝了就不能搬。',
    opts: HS.rooms.map(r => ({
      label: r.name,
      sub: (r.devs || []).length ? '這裡已經有：' + r.devs.map(k => AR.props[k].dev.name).join('、') : '',
      act: () => ((r.devs = r.devs || []).push(HS.devPick), hLog(D.name + '裝在' + r.name.split(' · ')[1] + '了。')),
    })),
  };
}
{
  const day = SCREENS.hday;
  SCREENS.hday = {
    draw: () => (day.draw(), HS.devPick && modalDraw(hDevInfo())),
    click(x, y) {
      if (!HS.devPick) return day.click(x, y);
      const o = modalClick(hDevInfo(), x, y);
      if (!o) return;
      o.act();
      HS.devPick = null;
      sfx.build();
    },
    music: day.music,
  };
}
