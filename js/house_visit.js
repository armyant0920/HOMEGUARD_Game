'use strict';
/* 守家白天的訪客（data/house.js 的 visitors）：有人來敲門，給你一個有代價的選擇。
   houseDay 開始時 hVisitRoll 決定今天有沒有人來；有的話白天畫面上蓋一個對話框，選完才能做別的事。 */
function hVisitRoll() {
  const V = AR_H.visitors;
  HS.visitor = null;
  HS.visited = HS.visited || {};
  if (HS.night < V.from || HS.night >= AR_H.nights.length || Math.random() >= V.chance) return;
  const list = ['merchant', 'stranger', 'neighbor'].filter(k => !HS.visited[k]);
  if (!list.length) return;
  HS.visitor = aPick(list);
  HS.visited[HS.visitor] = true;
  TL.ev('visitor', { k: HS.visitor });
}
/* 今天這位訪客：標題、他說的話、選項 [{label, sub, off, act}] */
function hVisitInfo() {
  const V = AR_H.visitors,
    sc = Math.floor(A.scrap);
  if (HS.visitor === 'merchant')
    return {
      title: '有人敲門：流浪商人',
      text: '一個背著大包的人敲了門。他不進屋，只在門口做生意。',
      opts: [
        {
          label: '買一個插件',
          sub: V.merchant.part + ' 零件',
          off: sc < V.merchant.part,
          act: () => ((A.scrap -= V.merchant.part), hLog('跟商人買了插件：' + AR.mods.parts[aGivePart()].name + '。')),
        },
        {
          label: '買兩份子彈',
          sub: V.merchant.ammo + ' 零件',
          off: sc < V.merchant.ammo,
          act: () => ((A.scrap -= V.merchant.ammo), aGiveAmmo(), aGiveAmmo(), hLog('跟商人買了子彈。')),
        },
        (() => {
          const g = AR.weaponOrder.find(k => AR.weapons[k].extra && A.arsenal.indexOf(k) < 0); // 他帶著一把外面才有的槍
          return g
            ? {
                label: '買' + aWbase(g).name,
                sub: V.merchant.gun + ' 零件 · ' + AR.perks[g].desc,
                off: sc < V.merchant.gun,
                act: () => (
                  (A.scrap -= V.merchant.gun),
                  aApplyPerk(g),
                  hLog('跟商人買了' + aWbase(g).name + '。白天上方可以選今晚帶不帶。')
                ),
              }
            : { label: '（他沒有你缺的槍）', sub: '', off: true, act: () => {} };
        })(),
        { label: '不用了', sub: '', act: () => hLog('商人聳聳肩走了。') },
      ],
    };
  if (HS.visitor === 'stranger')
    return {
      title: '有人敲門：受傷的陌生人',
      text: '他的腿在流血，說只要撐過今天就會離開。',
      opts: [
        {
          label: '給他一份草藥',
          sub: '草藥 -1 · 他把身上的東西留給你（零件 ×' + V.stranger.gift + '、一個插件）',
          off: A.herb <= 0,
          act: () => (A.herb--, (A.scrap += V.stranger.gift), aGivePart(), hLog('他包紮好就走了，留下一袋零件和一個插件。')),
        },
        {
          label: '讓他在屋裡休息',
          sub: '今天少 1 個行動 · 他留下零件 ×' + V.stranger.rest,
          off: HS.ap < 1,
          act: () => (HS.ap--, (A.scrap += V.stranger.rest), hLog('他睡了一整天，走之前留下一些零件。')),
        },
        { label: '請他離開', sub: '', act: () => hLog('你關上了門。') },
      ],
    };
  return {
    title: '有人敲門：隔壁的鄰居',
    text: '他的門快撐不住了，想跟你借一些零件。他說今晚會帶著槍過來還這個人情。',
    opts: [
      {
        label: '借給他',
        sub: V.neighbor.lend + ' 零件 · 今晚他會在你旁邊幫忙開槍',
        off: sc < V.neighbor.lend,
        act: () => ((A.scrap -= V.neighbor.lend), (HS.help = true), hLog('鄰居說今晚會過來幫忙。')),
      },
      { label: '沒辦法', sub: '', act: () => hLog('鄰居回去了。') },
    ],
  };
}
function hVisitClick(mx, my) {
  const o = modalClick(hVisitInfo(), mx, my);
  if (!o) return;
  TL.ev('day', { a: '訪客：' + o.label, scrap: Math.floor(A.scrap) });
  o.act();
  HS.visitor = null;
  sfx.build();
}
/* 接在白天畫面上：有訪客時蓋上對話框、點擊只給對話框 */
{
  const day = SCREENS.hday;
  SCREENS.hday = {
    draw: () => (day.draw(), HS.visitor ? modalDraw(hVisitInfo()) : HS.tripPick && modalDraw(hTripInfo())),
    click: (x, y) => (HS.visitor ? hVisitClick(x, y) : HS.tripPick ? hTripClick(x, y) : day.click(x, y)),
    music: day.music,
  };
}
