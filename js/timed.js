'use strict';
/* 時間壓力（v71）。數值在 data/arena.js 的 goals.timed 與 goals.overtime。
   限時（目標 timed）：固定數量的怪和一個倒數。殺怪、連殺、打破牆上的東西加時間；怪照你殺的速度補；殺到一定數量出菁英與首領。
     群戰模式用 score 版（時間到＝結算分數）；小鎮與撤離路線用一般版（時間到＝失敗、沒有獎勵）。
   拖太久（overtime）：突圍、搜索超過時限就失火，火從遠處往你這邊燒（怪也會被燒），燒近了你會被濃煙嗆到。 */
/* 這一場限時的設定。d＝難度；score＝群戰的拚分版 */
/* 限時關卡夠不夠深（拚分的群戰一律算夠）：淺的關卡不出首領、不指定菁英 */
const xTimedHard = from => !!A.obj.score || (A.enc.depth || 1) >= from;
function xTimedCfg(d, score) {
  const T = AR.goals.timed,
    mul = (A.rules && A.rules.countMul) || 1;
  return {
    time: score ? T.arena.time : T.time,
    total: Math.max(8, Math.round((score ? T.arena.total : T.total[0] + T.total[1] * d) * mul)),
    depth: d,
    score: !!score,
  };
}
function xTimedStart(C) {
  return {
    kind: 'timed',
    t: C.time,
    total: C.total,
    left: C.total,
    kills: 0,
    depth: C.depth,
    score: C.score,
    done: false,
    failed: false,
    spawnT: 1.5,
    boss: 0,
    nextElite: AR.goals.timed.eliteEvery,
  };
}
/* 現在會出哪些怪（難度越高種類越多；群戰版每殺幾隻升一級） */
function xTimedPool(o) {
  const W = ROUTE.waveGen,
    d = o.score ? o.depth + Math.floor(o.kills / AR.goals.timed.arena.depthPer) : o.depth,
    S = A.stage;
  return Object.keys(W.cost)
    .filter(
      k =>
        d >= W.from[k] &&
        !AR.monsters[k].big &&
        !AR.monsters[k].thief &&
        aKindFits(
          k,
          S,
          A.props.filter(p => !p.dead).map(p => [p.kind]),
        ),
    )
    .concat(A.enc.special ? [A.enc.special] : []); // 這個地點的特色怪也會出
}
function xTimedSpawn(o) {
  const pool = xTimedPool(o),
    k = aPick(pool.length ? pool : ['shambler']);
  o.left--;
  return aSpawn(k, aEntFor(k));
}
function xTimedAdd(o, sec, x, y, why) {
  o.t += sec;
  aText(x, y, '+' + sec + ' 秒' + (why ? '　' + why : ''), '#7fe0c0', true);
}
function xTimedUpdate(dt) {
  const o = A.obj;
  if (!o || o.kind !== 'timed' || o.done || A.phase !== 'wave') return;
  const T = AR.goals.timed;
  o.t -= dt;
  // 補怪：場上少於某個數量就補下一隻（殺得越快來得越快）
  o.spawnT -= dt;
  if (o.left > 0 && o.spawnT <= 0 && aFoes().length < Math.max(3, Math.round(aMaxAlive() * T.keep))) {
    o.spawnT = 0.45;
    if (o.kills >= o.nextElite) ((o.nextElite += T.eliteEvery), (A.forceElite = xTimedHard(T.eliteFrom))); // 淺的關卡不指定菁英
    xTimedSpawn(o);
  }
  // 首領事件：殺到總數的某個比例
  if (o.boss < T.bossAt.length && o.kills >= o.total * T.bossAt[o.boss] && !xTimedHard(T.bossFrom[o.boss]))
    o.boss++; // 這個難度還不出這隻首領：跳過
  else if (o.boss < T.bossAt.length && o.kills >= o.total * T.bossAt[o.boss]) {
    const m = aSpawn(T.bosses[o.boss % T.bosses.length], 'door');
    o.boss++;
    m.leader = true;
    m.elite = null;
    if (m.M.necro) m.fleeHp = m.hp - m.maxHp * AR.necro.fleeAt;
    A.banner = '首領出現了：' + m.M.name;
    A.bannerSub = '殺掉牠加 ' + T.combo[10] * 2 + ' 秒';
    A.bannerT = 1.8;
    sfx.boss();
  }
  if (o.t <= 0) {
    o.t = 0;
    o.failed = !o.score;
    aGoalDone(o.score ? '時間到！' : '時間到 — 沒來得及清完');
  } else if (o.left <= 0 && !aFoes().length) {
    const left = Math.floor(o.t);
    if (o.score) A.score += left * T.endScore;
    else A.scrap += Math.floor(left / T.scrapPer);
    aGoalDone(
      o.score
        ? '全滅！剩 ' + left + ' 秒 → +' + left * T.endScore + ' 分'
        : '清光了！剩 ' + left + ' 秒 → 零件 +' + Math.floor(left / T.scrapPer),
    );
  }
}
/* 殺了一隻：加時間；連殺到門檻再加；首領多加；每幾隻掉子彈 */
function xTimedKill(m, p) {
  const o = A.obj;
  if (!o || o.kind !== 'timed' || o.done || m.M.part || m.raisedBy) return; // 喚屍者叫起來的不算（不然可以一直刷時間）
  const T = AR.goals.timed,
    y = p.y - m.M.h * p.s - 30;
  o.kills++;
  o.t += T.addKill;
  if (T.combo[A.combo]) xTimedAdd(o, T.combo[A.combo], p.x, y, A.combo + ' 連殺');
  if (m.leader) xTimedAdd(o, T.combo[10] * 2, p.x, y - 12, '首領');
  if (o.kills % T.ammoEvery === 0) aText(p.x, y - 24, aGiveAmmo() || '子彈都是滿的', '#9cff7a', true);
}
/* 打破牆上的東西。回傳 true＝這一場是限時，已經換成加時間 */
function xBreak(bk) {
  const o = A.obj;
  if (!o || o.kind !== 'timed' || o.done) return false;
  xTimedAdd(o, AR.goals.timed.clock, bk.x + bk.w / 2, bk.y, '');
  return true;
}
/* 警報器：限時的時候，馬上多叫一批進場 */
function xTimedCall() {
  const o = A.obj;
  if (!o || o.kind !== 'timed' || o.done) return;
  for (let i = 0; i < AR.goals.timed.call && o.left > 0; i++) xTimedSpawn(o);
}
const xClock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function xTimedText(o) {
  return o.done
    ? o.failed
      ? '時間到（沒有獎勵）'
      : o.score
        ? '結算中'
        : '清光了'
    : '剩下的怪 ' + (o.left + aFoes().length) + '　擊殺 ' + o.kills + '　連殺 ' + A.combo;
}
/* 拖太久：失火 */
function xOvertime(dt) {
  const o = A.obj,
    V = AR.goals.overtime,
    lim = o && V.after[o.kind];
  if (!lim || o.done || A.phase !== 'wave') return;
  const at = lim[0] + lim[1] * (A.enc.depth || 1);
  o.ot = (o.ot || 0) + dt;
  if (o.ot < at) return;
  if (!o.burn) {
    o.burn = { n: 0, t: 0, hurtT: V.hurtEvery };
    A.banner = '失火了！';
    A.bannerSub = '火會一直往你這邊燒 — 快點完成目標';
    A.bannerT = 2;
    sfx.boom();
  }
  const B = o.burn,
    live = A.fires.filter(f => f.ot).length; // 現在還在燒的有幾處（被灑水滅掉就歸零）
  if (B.n > 0 && live === 0) {
    B.n = 0; // 火被滅了：緩一陣子才會再燒起來，這段時間沒有濃煙
    B.t = V.relief;
    B.hurtT = V.hurtEvery;
    aText(240, 150, '火滅了 — 暫時安全 ' + V.relief + ' 秒', '#7fe0c0', true);
  }
  B.t -= dt;
  if (B.t <= 0) {
    B.t = V.spread; // 又多一處火：從最遠處一排一排燒過來
    A.fires.push({ u: rand(-0.8, 0.8), z: Math.min(0.78, 0.12 + B.n * 0.09), t: 99999, ot: true });
    B.n++;
  }
  if (live >= V.smokeAt) {
    B.hurtT -= dt;
    if (B.hurtT <= 0) {
      B.hurtT = V.hurtEvery;
      aPlayerHurt(V.hurt, 'smoke');
      aText(240, 170, '濃煙 — 你撐不了多久', '#ff8070', true);
    }
  }
}
/* 火堆太多會嗆（場景資料的 smoke，例如加油站）：火堆達到一定數量，每隔一陣子扣血，越多越快。原本就在燒的火被澆熄後會復燃 */
function xSmoke(dt) {
  const S = A.stage.smoke;
  if (!S || A.phase !== 'wave') return;
  const n = A.fires.filter(f => !f.acid).length;
  A.smokeN = n;
  A.relightT = (A.relightT === undefined ? S.relight : A.relightT) - dt;
  if (A.relightT <= 0) {
    A.relightT = S.relight;
    for (const f of A.stage.fires || [])
      if (!xWetAt(f[0]) && !A.fires.some(g => !g.acid && Math.abs(g.u - f[0]) < 0.1 && Math.abs(g.z - f[1]) < 0.08))
        A.fires.push({ u: f[0], z: f[1], t: 99999 });
  }
  if (n < S.at) return void (A.smokeT = S.every[0] * 0.6);
  A.smokeT = (A.smokeT === undefined ? S.every[0] * 0.6 : A.smokeT) - dt;
  if (A.smokeT > 0) return;
  A.smokeT = lerp(S.every[0], S.every[1], clamp((n - S.at) / (S.max - S.at), 0, 1));
  aPlayerHurt(S.hurt, 'smoke');
  aText(240, 170, '濃煙 — 火堆太多了（' + n + ' 處）', '#ff8070', true);
}
/* 畫面上方的倒數（畫在介面那一層）：限時的大時鐘，或突圍、搜索失火前的倒數 */
function xTimedHud() {
  const o = A.obj,
    S = A.stage.smoke;
  if (S && A.phase === 'wave') {
    // 加油站：火堆數
    const n = A.smokeN || 0;
    ctx.textAlign = 'left';
    ctx.font = '14px monospace';
    ctx.fillStyle = n >= S.at ? (Math.sin(A.t * 10) > 0 ? '#ff5040' : '#ffd24a') : '#9ab';
    ctx.fillText('火堆 ' + n + '／' + S.at + (n >= S.at ? '　濃煙！打灑水口' : '　（滿了會被嗆）'), 20, 92);
  }
  if (!o || o.done || A.phase !== 'wave') return;
  ctx.textAlign = 'center';
  if (o.kind === 'timed') {
    const low = o.t < 10;
    ctx.font = 'bold 30px monospace';
    ctx.fillStyle = '#0b0a10';
    ctx.fillText(xClock(o.t), 482, 116);
    ctx.fillStyle = low ? (Math.sin(A.t * 12) > 0 ? '#ff3030' : '#fff') : '#ffd24a';
    ctx.fillText(xClock(o.t), 480, 114);
    return;
  }
  const lim = AR.goals.overtime.after[o.kind];
  if (!lim) return;
  const left = lim[0] + lim[1] * (A.enc.depth || 1) - (o.ot || 0);
  ctx.font = '14px monospace';
  ctx.fillStyle = left > 0 ? (left < 10 ? '#ff8070' : '#9ab') : '#ff6a1e';
  ctx.fillText(
    left > 0
      ? '失火前 ' + Math.ceil(left) + ' 秒'
      : '火勢蔓延中' + (A.fires.filter(f => f.ot).length >= AR.goals.overtime.smokeAt ? ' · 濃煙讓你一直掉血' : ''),
    480,
    108,
  );
}
