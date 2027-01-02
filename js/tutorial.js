'use strict';
/* 訓練場：一關一件事，做到了才進下一關。打不死（血太低會補回來）。全部做完記在 META.taught，正式遊戲就不再重複那些提示。
   每一課：title 標題｜text 要做什麼｜setup() 準備場面｜prog() 回傳 [做到幾次, 要幾次]｜keep＝場上少於幾隻就補（用 spawn()）
   要加一課：在 TUT_LESSONS 加一項。判斷「做到了沒」盡量看遊玩紀錄裡從這一課開始之後的事件（tutEv），不用另外埋變數。 */
const TUT = { i: 0, from: 0, doneT: 0, target: null };
const tutEv = f => TL.log.events.slice(TUT.from).filter(f).length; // 這一課開始之後，符合條件的事件有幾筆
function tutMon(kind, u, z, slow) {
  const m = aSpawn(kind, 'door');
  m.elite = null;
  if (z !== undefined) ((m.st = 'walk'), (m.z = z), (m.u = m.tu = u), (m.ein = null));
  if (slow) m.spd0 *= slow;
  m.hvT = 99;
  return m;
}
const TUT_LESSONS = [
  {
    title: '瞄準、開槍',
    text: '滑鼠移動準心，按住左鍵開槍。打倒 3 隻。',
    keep: 2,
    spawn: () => tutMon('shambler', rand(-0.5, 0.5), 0.12, 0.6),
    prog: () => [tutEv(e => e.e === 'kill'), 3],
  },
  {
    title: '打頭',
    text: '打頭的傷害高很多，畫面會跳「爆頭」。打中頭 4 次。',
    keep: 2,
    spawn: () => tutMon('shambler', rand(-0.5, 0.5), 0.15, 0.5),
    prog: () => [tutEv(e => e.e === 'shot' && e.crit), 4],
  },
  {
    title: '裝填',
    text: '彈匣在左下角。按 R 裝填（打完也會自己裝，但會多等一下）。',
    setup: () => ((A.weapon = 'pistol'), (A.ws.pistol.mag = 3)),
    hit: () => A.reloading > 0,
    prog: () => [TUT.hits, 1],
  },
  {
    title: '換槍：散彈槍',
    text: '按 2（或 Q）換散彈槍。貼近的一群用它最快。用散彈槍打倒 3 隻。',
    keep: 3,
    spawn: () => tutMon('shambler', rand(-0.3, 0.3), 0.6, 0.25),
    prog: () => [tutEv(e => e.e === 'kill' && e.w === 'shotgun'), 3],
  },
  {
    title: '換槍：麥格農',
    text: '按 4 換麥格農。一發可以穿過好幾隻，打硬的怪也不打折。用它打倒 2 隻。',
    keep: 3,
    spawn: () => tutMon('shambler', rand(-0.08, 0.08), rand(0.2, 0.5), 0.2),
    prog: () => [tutEv(e => e.e === 'kill' && e.w === 'magnum'), 2],
  },
  {
    title: '汽油彈',
    text: '按 Z 把汽油彈丟到準心指的地上，燒一片。用火燒死 2 隻。',
    setup: () => (A.molotov = 3),
    keep: 4,
    spawn: () => tutMon('shambler', rand(-0.25, 0.25), rand(0.3, 0.45), 0.15),
    prog: () => [tutEv(e => e.e === 'kill' && (e.w === 'molotov' || e.w === 'fire')), 2],
  },
  {
    title: '草藥',
    text: '左上角是你的血。按 N 吃草藥回血。',
    setup: () => ((A.hearts = 2), (A.herb = 2)),
    prog: () => [tutEv(e => e.e === 'herb'), 1],
  },
  {
    title: '破招',
    text: '有的怪會停下來蓄力，身上出現黃圈。集中打黃圈，打夠了就「破招」。',
    setup() {
      TUT.target = tutMon('brute', 0, 0.42, 0.001);
      TUT.target.hp = TUT.target.maxHp *= 3;
      TUT.target.hvT = 1.5;
      TUT.target.charged = true; // 這一課不衝鋒
    },
    hit() {
      const m = TUT.target;
      if (!m || m.st === 'dead') return (this.setup(), false); // 不小心打死了：再來一隻
      m.z = Math.min(m.z, 0.42); // 站在原地當靶
      if (m.st === 'charge' || m.st === 'c_wind') m.st = 'walk';
      if (m.hv) return ((TUT.had = true), false);
      if (!TUT.had) return false;
      TUT.had = false;
      m.hvT = 2.5; // 不管有沒有破招，等一下再蓄一次
      return m.st === 'hurt'; // 破招成功牠會踉蹌；沒破就是被牠打到了
    },
    prog: () => [TUT.hits, 1],
  },
  {
    title: '防禦',
    text: '來不及打的時候：按住右鍵防禦，擋下牠這一下（有冷卻，左下有一條）。擋 1 次。',
    keep: 1,
    spawn: () => tutMon('shambler', 0, 0.8, 1),
    prog: () => [tutEv(e => e.e === 'guard'), 1],
  },
];
function tutStart(i) {
  const L = TUT_LESSONS[i];
  TUT.i = i;
  TUT.from = TL.log.events.length;
  TUT.hits = 0;
  TUT.had = false;
  TUT.doneT = 0;
  TUT.target = null;
  for (const m of A.mons) if (m.st !== 'dead') ((m.st = 'dead'), (m.gone = true)); // 上一課剩下的怪清掉
  A.fires = [];
  A.hearts = A.maxHearts;
  for (const k of A.owned) ((A.ws[k].mag = aWbase(k).mag), A.ws[k].reserve >= 0 && (A.ws[k].reserve = aWbase(k).reserve)); // 每一課子彈補滿
  if (L.setup) L.setup();
}
const TUT_HOOKS = {
  update(dt) {
    if (A.phase !== 'wave' || !A.obj || A.obj.done) return;
    const L = TUT_LESSONS[TUT.i];
    if (A.hearts <= 2.5 && L.title !== '草藥') A.hearts = A.maxHearts; // 訓練場打不死（最痛的一下是 2 心）
    if (TUT.doneT > 0) {
      // 這一課做到了：停一下再進下一課
      TUT.doneT -= dt;
      if (TUT.doneT <= 0) {
        if (TUT.i + 1 < TUT_LESSONS.length) tutStart(TUT.i + 1);
        else {
          for (const m of A.mons) if (m.st !== 'dead') ((m.st = 'dead'), (m.gone = true));
          A.obj.done = true; // 全部做完：這一場結束
        }
      }
      return;
    }
    if (L.hit && L.hit()) TUT.hits++;
    if (L.keep && aFoes().length < L.keep) L.spawn();
    const p = L.prog();
    if (p[0] >= p[1]) {
      TUT.doneT = 1.4;
      aText(240, 120, '做到了！', '#9cff7a', true);
      sfx.wave();
    }
  },
  drawHud() {
    if (!A.obj || A.obj.done) return;
    const L = TUT_LESSONS[TUT.i],
      p = L.prog(),
      ok = TUT.doneT > 0;
    rect(W / 2 - 330, 52, 660, 58, 'rgba(8,10,16,0.9)');
    ctx.strokeStyle = ok ? '#9cff7a' : '#ffd24a';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 330, 52, 660, 58);
    ctx.textAlign = 'left';
    ctx.fillStyle = ok ? '#9cff7a' : '#ffd24a';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('訓練 ' + (TUT.i + 1) + '/' + TUT_LESSONS.length + '　' + L.title + (ok ? '　✓' : ''), W / 2 - 318, 74);
    ctx.textAlign = 'right';
    ctx.fillText(Math.min(p[0], p[1]) + ' / ' + p[1], W / 2 + 318, 74);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dde';
    ctx.font = '14px monospace';
    ctx.fillText(L.text, W / 2 - 318, 98);
  },
  onEnd(win) {
    if (win) META.taught = true;
  },
  summary: () => '訓練場 · 第 ' + (TUT.i + 1) + '/' + TUT_LESSONS.length + ' 課：' + TUT_LESSONS[TUT.i].title,
  ui: { winTitle: '訓練完成', stageInTitle: false },
};
function tutorialStart() {
  aNewRun('tutorial', Object.assign({}, TUT_HOOKS, { rules: AR.heavy }));
  A.arsenal = AR.weaponOrder.filter(k => !AR.weapons[k].extra);
  A.owned = A.arsenal.slice(0, AR.carryMax);
  TL.start('tutorial', { hearts: A.hearts });
  aBegin({ waves: [{ name: '訓練場', events: [] }], stage: 'house', type: 'defend', final: true, depth: 1, events: 0 });
  A.obj = { kind: 'lesson', text: '', done: false }; // 還沒做完：不算清場
  tutStart(0);
}
registerMode({
  id: 'tutorial',
  order: 0,
  label: '訓練場 · 先學會',
  lines: ['一關一件事：開槍、打頭、裝填、換槍、汽油彈、草藥、破招、防禦。', '打不死，做到了才進下一關。大約三分鐘。', ''],
  start: () => tutorialStart(),
  best: () => (META.taught ? '訓練完成' : '還沒訓練'),
});
