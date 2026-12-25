'use strict';
/* 「圍困」模式：守家的結構（站在屋子中央顧三個方向、倖存者、入口、電力）加上慢節奏規則（data/arena.js 的 heavy）。
   怪少而硬，打哪裡有差，子彈有限；潛伏者被打痛會逃到別的方向躲起來。
   這裡沒有自己的玩法程式：守家的部分在 js/house.js，戰鬥在 js/arena.js，這個檔只是把兩者接起來。 */
const DREAD_HOOKS = Object.assign({}, HOUSE_HOOKS, {
  id: 'dread',
  rules: AR.heavy,
  onEnd(win) {
    META.bestDread = Math.max(META.bestDread || 0, win ? HS.night : HS.night - 1);
    if (win) META.dreadWins = (META.dreadWins || 0) + 1;
  },
  summary: () => '圍困 · 第 ' + HS.night + ' 夜 · 擊殺 ' + A.kills,
  ui: Object.assign({}, HOUSE_HOOKS.ui, { best: () => '最佳：撐過 ' + (META.bestDread || 0) + ' 夜' }),
});
registerMode({
  id: 'dread',
  order: 4,
  label: '圍困 · 慢節奏',
  lines: [
    '守家的結構，但怪不多、每一隻都很硬。打頭最痛；打腳讓牠變慢甚至斷腿；打牠舉起的手可以打斷攻擊。',
    '每把槍的牽制力不同，子彈有限。全黑的方向只看得到手電筒照到的那一圈。',
    '潛伏者被打痛了會逃到別的方向躲起來，優先躲沒開燈的地方。',
  ],
  start: () => houseStart(DREAD_HOOKS),
  best: () => '圍困撐過 ' + (META.bestDread || 0) + ' 夜',
});
