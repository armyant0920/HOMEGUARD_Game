'use strict';
/* 開局選槍（撤離路線、逃離小鎮）：手槍之外再帶哪一把。每把附帶的東西在 data/arena.js 的 startKits。
   kitAsk() 開出選擇框（蓋在地圖畫面上），選完才能做別的事。 */
function kitAsk() {
  G.kit = {
    title: '手槍之外，再帶哪一把？',
    text: '每把槍附帶的東西不一樣。其他的槍之後可以用零件買，或從獎勵拿到。',
    opts: Object.keys(AR.startKits).map(k => ({
      label: aWbase(k).name,
      sub: AR.startKits[k].desc,
      act() {
        A.arsenal.push(k);
        A.owned.push(k);
        for (const it in AR.startKits[k].items) aItemAdd(it, AR.startKits[k].items[it]);
        TL.ev('kit', { k });
      },
    })),
  };
}
/* 接在地圖畫面上：有選擇框時先處理它 */
for (const id of ['map', 'town']) {
  const S0 = SCREENS[id];
  SCREENS[id] = {
    draw: () => (S0.draw(), G.kit && modalDraw(G.kit)),
    click(x, y) {
      if (!G.kit) return S0.click(x, y);
      const o = modalClick(G.kit, x, y);
      if (o) ((G.kit = null), sfx.build(), o.act());
    },
    music: S0.music,
  };
}
