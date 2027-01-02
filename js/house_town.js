'use strict';
/* 「守家 · 小鎮」模式：守家的夜晚＋白天到小鎮上走動（借用逃離小鎮的地圖和地點，見 js/town.js 的 G.town 掛勾）。
   和原本的守家差在哪（數值在 data/house.js 的 townDay）：
   - 白天沒有「行動點」的算計：每天可以到鎮上去 townDay.trips 個地點，另外在家裡做 townDay.ap 件事（修補全部、休息、發電機、加固強化擇一）。
   - 家裡沒有商店、沒有「外出」：買東西、打資源、學能力都在鎮上。
   - 同伴開局一個都沒有：每一局三個人各在哪個戰鬥地點是隨機的（HS.rescue），把那個地點打到 townDay.rescueAt 指定的等級就救回家。
   - 同一個地點一天只能去一次（HS.townSeen）。
   - 家裡的機關（警報器、灑水閥、蒸氣閥）：第一次清完有那個機關的地點時拆回來。
   - 車站鎖著，撐過最後一夜才開：那天是最後一個白天（家裡的事都不能做了），然後搭火車，打完列車長才算贏。
   鎮上的戰鬥借用這一局的戰鬥狀態（A），所以開打前把掛勾換成 SIEGE_FIGHT_HOOKS，打完換回守家的。 */
const SIEGE_FIGHT_HOOKS = {
  lootOptions: opts => opts.push(['scrap', AR.loot.scrap]),
  onEnd(win) {
    HOUSE_HOOKS.onEnd(win);
    if (win) META.siegeWins = (META.siegeWins || 0) + 1; // 搭上火車、打倒列車長
  },
  summary: () => HOUSE_HOOKS.summary() + (HS.lastDay ? ' · 在列車上' : ' · 在鎮上'),
};
function hTownInit() {
  HS.town = true;
  for (const c of HS.team) ((c.dead = true), (c.missing = true)); // 還沒找到的同伴：當作不在
  // 這一局三個人各在哪個戰鬥地點：隨機，不重複
  const spots = Object.keys(TOWN.places)
    .filter(id => TOWN.places[id].kind === 'fight')
    .sort(() => Math.random() - 0.5);
  HS.rescue = {};
  HS.team.forEach((c, i) => (HS.rescue[spots[i]] = c.kind));
  HS.townSeen = {};
  G.town = {
    turns: 0,
    max: AR_H.townDay.trips,
    lv: {},
    seen: {},
    modal: null,
    at: null,
    log: '',
    title: '小鎮 · 白天',
    turnsLabel: '今天的行動',
    used: () => HS.night * AR_H.townDay.depthPerNight, // 越後面的白天，鎮上越危險
    lock: () => (HS.lastDay ? '' : '火車還沒來。撐過最後一夜才走得了。'),
    block: id => (HS.townSeen[id] ? TOWN.places[id].name + '今天已經去過了，明天再來。' : ''), // 同一個地點一天只能去一次
    spent: () => (HS.townToday = (HS.townToday || 0) + 1), // 去了一個地點：今天到鎮上的額度少一次（不花家裡的行動）
    begin: hTownBegin,
    after: hTownAfter,
    onFinish: hTownFinish,
    home: () => (state = 'hday'),
    hint: id => {
      const who = hTownWho(id);
      const need = who ? AR_H.townDay.rescueAt[who.kind] - townLv(id) : 0;
      return (
        (who ? '【這裡有人：' + (need > 1 ? '再打贏 ' + need + ' 次' : '打贏這一次') + '就能把' + who.K.name + '帶回家】' : '') +
        (HS.townSeen && HS.townSeen[id] ? '【今天來過了，明天再來】' : '')
      );
    },
  };
}
/* 這個地點還有沒有等著被救的人 */
function hTownWho(id) {
  const kind = HS.rescue[id];
  return (kind && HS.team.find(c => c.kind === kind && c.missing)) || null;
}
/* 白天畫面上的那一行說明 */
function hTownDayLog() {
  const miss = HS.team.filter(c => c.missing).length;
  if (HS.lastDay) return '最後一天。火車今天會來：到鎮上做最後的準備，然後按「前往車站」。家裡不用再顧了。';
  return (
    (HS.night ? '撐過第 ' + HS.night + ' 夜。' : '第一夜之前。') +
    '今天可以到鎮上去 ' +
    AR_H.townDay.trips +
    ' 個不同的地點，另外在家裡做一件事（修補全部、休息、發電機、加固強化擇一）。佈置和改裝只花零件。' +
    (miss ? '鎮上還有 ' + miss + ' 個人等你去救（地圖上指著地點會寫）。' : '')
  );
}
function hTownOpen() {
  const T = G.town;
  T.turns = Math.max(0, AR_H.townDay.trips - (HS.townToday || 0)); // 今天還能去幾個地點
  T.modal = null;
  T.log = HS.lastDay
    ? '最後的準備。好了就回家按「前往車站」，或直接點車站。'
    : T.turns
      ? '今天還可以去 ' + T.turns + ' 個地點（同一個地點一天只能去一次）。去完就回家，準備今晚。'
      : '今天去夠了。回家準備今晚。';
  state = 'town';
}
function hTownBegin(enc) {
  if (!HS.trip) HS.trip = { hooks: A.hooks, ui: A.ui }; // 列車會連打好幾場：只記第一次
  A.hooks = SIEGE_FIGHT_HOOKS;
  A.ui = { winTitle: '逃出小鎮', noKits: true, scrapMul: HS.trip.ui.scrapMul, stageInTitle: true, showScrap: true };
  aBegin(enc);
}
function hTownAfter() {
  if (!HS.trip) return;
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
}
/* 打贏鎮上的一個地點之後：救人、拆機關 */
function hTownFinish(id) {
  const T = G.town,
    who = hTownWho(id);
  HS.townSeen[id] = true;
  if (who && townLv(id) >= AR_H.townDay.rescueAt[who.kind]) {
    who.missing = false;
    who.dead = false;
    who.hp = who.maxHp;
    if (hComp().dead) HS.comp = HS.team.indexOf(who); // 第一個救到的人：今晚就帶他
    T.log += ' 你在那裡找到了' + who.K.name + '，把他帶回家了。';
    TL.ev('rescue', { k: who.kind, at: id });
  }
  const trip = Object.values(AR_H.trips.places).find(p => p.stage === TOWN.places[id].stage);
  HS.devGot = HS.devGot || {};
  if (trip && trip.dev && !HS.devGot[id]) {
    HS.devGot[id] = true;
    HS.devPick = trip.dev; // 回到家會問要裝在哪個方向
    T.log += ' 還拆了一個' + AR.props[trip.dev].dev.name + '，回家後選要裝在哪。';
  }
}
/* 最後一天：去車站 */
function hTownLeave() {
  hTownOpen();
  townGo('final');
}
registerMode({
  id: 'siege',
  order: 1.5,
  label: '守家 · 小鎮',
  rulesToggle: true,
  lines: [
    '守家的七個夜晚，白天可以到小鎮上去兩個不同的地點：商店街、避難所、賭場，或打一場拿資源和能力。',
    '同伴開局一個都沒有，每一局在不同的地點，要到鎮上救回來。每天另外可以在家裡做一件事：修補、休息、發電機或加固強化。',
    '撐過第七夜，火車才會來：最後一天準備好，搭上列車，打倒列車長才算逃出去。',
  ],
  start: () => houseStart('siege'),
  best: () => '從家裡逃出小鎮 ' + (META.siegeWins || 0) + ' 次',
});
