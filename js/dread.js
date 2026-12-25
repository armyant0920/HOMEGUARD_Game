'use strict';
/* 「圍困」模式：慢節奏。怪少而硬，打哪裡有差，子彈有限。
   戰鬥本身完全是 js/arena.js 的核心，這裡只是套上 data/arena.js 的 heavy 規則並排好波次。 */
const DREAD_HOOKS = {
  rules: AR.heavy,
  onEnd(win) {
    if (A.score > (META.bestDread || 0)) META.bestDread = A.score;
    if (win) META.dreadWins = (META.dreadWins || 0) + 1;
  },
  summary: () => '圍困 · 分數 ' + A.score,
  ui: { stageInTitle: true, best: () => '最佳分數 ' + (META.bestDread || 0) },
};
registerMode({
  id: 'dread',
  order: 4,
  label: '圍困 · 慢節奏',
  lines: [
    '怪不多，但每一隻都很硬。打頭最痛；打腳讓牠變慢甚至斷腿；打牠舉起的手可以打斷攻擊。',
    '每把槍的牽制力不同：麥格農幾乎一槍硬直，散彈槍貼臉才有用，手槍要打對位置。子彈有限。',
    '有些怪會躲起來偷襲，被打痛了就逃出去，等一下從別的地方回來。',
  ],
  start: () => dreadStart(),
  best: () => '圍困 ' + (META.bestDread || 0) + ' 分',
});
function dreadStart() {
  aNewRun('dread', DREAD_HOOKS);
  A.owned = ['pistol', 'shotgun'];
  TL.start('dread', { hearts: A.hearts });
  const pool = Object.keys(AR.stages).filter(id => !AR.stages[id].reserved),
    stageSeq = [];
  while (stageSeq.length < 3 && pool.length) stageSeq.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  aBegin({ waves: AR.heavy.waves, stage: stageSeq[0], stageSeq, type: 'dread', final: true, perksBetween: true });
}
