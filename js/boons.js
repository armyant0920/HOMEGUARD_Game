'use strict';
/* BOSS 給的能力（資料在 data/arena.js 的 boons；身上有哪些＝A.boon）。
   每個能力可以接這幾個時機：give 拿到的那一刻｜begin 每場戰鬥開始｜update 每一幀｜wdef 算一把槍的數值時（傳入那把槍的數值，直接改）。
   要加新的能力：資料加一筆、這裡加一筆，戰鬥核心不用動。 */
const B_BOON = {
  holster: { give: () => (A.mod.holster = true) }, // 收著的槍自己裝填（和撤離路線的同名強化是同一個效果）
  tough: { give: () => ((A.maxHearts += AR.boons.tough.hearts), (A.hearts += AR.boons.tough.hearts)) }, // 心的上限
  superPistol: {
    wdef(w) {
      if (w.hardMul < 1) ((w.dmg *= 1 + AR.boons.superPistol.dmg), (w.hardMul = 1)); // 只影響「打硬目標會打折」的那把槍
    },
  },
  sentry: {
    begin() {
      const p = aMkProp('turret', AR.boons.sentry.at[0], AR.boons.sentry.at[1]);
      p.ammo = p.ammo0 = AR.deploy.ammo;
      p.fireT = 1;
      A.props.push(p);
    },
  },
  regen: {
    update(dt) {
      if (A.phase !== 'wave' || A.hearts >= A.maxHearts) return;
      const RG = AR.boons.regen,
        last = A.hurtLog && A.hurtLog.length ? A.hurtLog[A.hurtLog.length - 1].t : -99;
      A.regenT = A.t - last < RG.wait ? 0 : (A.regenT || 0) + dt;
      if (A.regenT >= RG.every)
        ((A.regenT = 0), (A.hearts = Math.min(A.maxHearts, A.hearts + 0.5)), aText(60, 40, '+½', '#9cff7a'));
    },
  },
};
/* 對身上每個能力呼叫它在這個時機要做的事 */
function bHook(name, arg) {
  for (const k in A.boon) if (B_BOON[k] && B_BOON[k][name]) B_BOON[k][name](arg);
}
/* 拿到一個能力 */
function bGive(k) {
  A.boon[k] = 1;
  if (B_BOON[k] && B_BOON[k].give) B_BOON[k].give();
  TL.ev('boon', { k });
}
