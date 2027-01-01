'use strict';
/* 雲端紀錄（只在 Claude 成品裡有作用）：把每一局的遊玩紀錄自動存進成品的資料庫，之後可以直接請 Claude 讀來分析。
   在別的地方開這個遊戲（本機、GitHub Pages）時 window.claude 不存在，這個檔案什麼都不做。
   存法：資料庫一份文件最多 256 KiB，一局的完整紀錄常常超過，所以切成幾段——
     runs/<局的代號>            這一局的摘要：版本、模式、開始／結束時間、結果、自動統計、共幾段
     runs/<局的代號>/parts/p0…   完整紀錄的 JSON 文字，每段 CLOUD.chunk 個字，依序接起來再 JSON.parse 就是原本的紀錄
   什麼時候存：一局結束時一定存；打到一半每隔 CLOUD.every 秒最多存一次（同一局蓋掉舊的）。一次只送一筆。 */
const CLOUD = { db: null, on: false, busy: false, next: null, lastT: 0, sent: 0, err: '', chunk: 80000, every: 60 };
if (window.claude && typeof claude.use === 'function')
  claude
    .use('db')
    .then(db => ((CLOUD.db = db), (CLOUD.on = !!db)))
    .catch(() => {});
/* 這台瀏覽器的匿名代號（隨機，不含任何個人資料）：只用來分辨「是不是同一個人打的」 */
function cloudWho() {
  try {
    let id = localStorage.getItem('homeguard:pid');
    if (!id) localStorage.setItem('homeguard:pid', (id = 'p' + Math.random().toString(36).slice(2, 10)));
    return id;
  } catch (e) {
    return 'p-unknown';
  }
}
/* 排一筆上傳。final＝這一局結束了（一定送）；不是的話看離上次多久 */
function cloudSave(out, final) {
  if (!CLOUD.db) return;
  const now = Date.now();
  if (!final && now - CLOUD.lastT < CLOUD.every * 1000) return;
  CLOUD.lastT = now;
  CLOUD.next = out;
  if (!CLOUD.busy) cloudFlush();
}
async function cloudFlush() {
  CLOUD.busy = true;
  while (CLOUD.next) {
    const out = CLOUD.next;
    CLOUD.next = null;
    try {
      const id =
          'r' +
          String(out.started)
            .replace(/[^0-9]/g, '')
            .slice(0, 17) +
          '-' +
          cloudWho(),
        text = JSON.stringify(out),
        n = Math.ceil(text.length / CLOUD.chunk),
        end = out.events.filter(e => e.e === 'end').pop();
      for (let i = 0; i < n; i++)
        await CLOUD.db.doc('runs/' + id + '/parts/p' + i).set({ i, s: text.slice(i * CLOUD.chunk, (i + 1) * CLOUD.chunk) });
      await CLOUD.db.doc('runs/' + id).set({
        started: out.started,
        ended: out.ended,
        build: out.build,
        mode: out.mode,
        who: cloudWho(),
        result: end ? end.result : 'playing',
        parts: n,
        chars: text.length,
        summary: out.summary,
      });
      CLOUD.sent++;
      CLOUD.err = '';
    } catch (e) {
      CLOUD.err = (e && e.code) || 'error'; // 寫不進去（沒有權限、額度滿了…）：這一局只留在瀏覽器裡
      if (CLOUD.err === 'invalid_argument' || CLOUD.err === 'quota_exceeded' || CLOUD.err === 'revoked') CLOUD.db = null; // 不會好的錯：不再試
    }
  }
  CLOUD.busy = false;
}
