'use strict';
/* 撤離路線模式：節點地圖 → 每個戰鬥節點是一場「群戰」遭遇（js/arena.js），非戰鬥節點是營地/商人。
   一整趟路線共用同一份玩家狀態 A（心、武器、強化、零件、汽油彈）。
   路線是邊走邊產生的：G.map={step 已經走了幾站, cur 目前的節點, opts 下一步的選項（到地圖畫面才產生）, path 走過的節點}。
   node={step,type,variant,loc,dark,boss（終點才有）,peek 再下一步有幾條路（只顯示成問號）}。 */
const RT = ROUTE.types;
function pickWeighted(list, wOf) {
  let tot = 0;
  for (const e of list) tot += wOf(e);
  let r = Math.random() * tot;
  for (const e of list) {
    r -= wOf(e);
    if (r <= 0) return e;
  }
  return list[0];
}
/* 第幾站的難度：第一站是 1，終點是 depthMax，中間照比例 */
const routeDepth = step => 1 + Math.round((step * (ROUTE.depthMax - 1)) / ROUTE.steps);
/* 產生一個節點 */
function routeNode(step, type, extra) {
  const combat = type !== 'camp' && type !== 'shop',
    locIds = Object.keys(AR.stages).filter(id => !AR.stages[id].reserved),
    vr = { defend: ['survive', 'rush', 'timed'], elite: ['hunt'] }[type];
  return Object.assign(
    {
      step,
      type,
      variant: vr && step > 0 && Math.random() < 0.5 ? aPick(vr) : null,
      loc: !combat ? null : step === 0 ? 'house' : aPick(locIds),
      done: false,
      dark: combat && type !== 'boss' && Math.random() < ROUTE.stormChance,
      peek: pickWeighted(ROUTE.branch, e => e[1])[0],
    },
    extra,
  );
}
/* 下一步有哪些選項。這時才決定，所以可以看玩家現在的狀況調整機率（只調機率，不保證）：
   血少 → 營地多；零件多 → 商人多；一路很順（血滿、槍升級得多）→ 菁英多。 */
function routeOptions(step) {
  const S = ROUTE.steps,
    AD = ROUTE.adapt,
    M = G.map;
  if (step === 0) return [routeNode(0, 'defend')];
  if (step >= S) {
    // 終點：幾隻不同的 BOSS 讓你選對手
    const ks = Object.keys(ROUTE.bosses)
      .sort(() => Math.random() - 0.5)
      .slice(0, ROUTE.bossChoices);
    return ks.map(k =>
      routeNode(S, 'boss', {
        boss: k,
        loc: ROUTE.bossStage[k] || aPick(Object.keys(AR.stages).filter(id => !AR.stages[id].reserved)),
        variant: null,
        peek: 0,
      }),
    );
  }
  const rest = k => k === 'camp' || k === 'shop',
    n = M.cur ? M.cur.peek : 1,
    hurt = A.hearts <= A.maxHearts * AD.hurtAt,
    rich = A.scrap >= AD.richAt,
    ups = Object.values(A.wup).reduce((s, u) => s + Object.values(u).reduce((x, y) => x + y, 0), 0),
    strong = A.hearts >= A.maxHearts && ups >= AD.strongUps * step,
    lastRest = M.cur && rest(M.cur.type),
    out = [];
  for (let c = 0; c < n; c++) {
    let type;
    if (step === S - 1 && c === 0)
      type = Math.random() < 0.5 ? 'camp' : 'shop'; // 終點前一定有一個補給
    else {
      const ok = Object.keys(RT).filter(
        k =>
          RT[k].w > 0 &&
          step + 1 >= RT[k].fromRow &&
          !(rest(k) && (out.some(q => rest(q.type)) || step === S - 2 || (lastRest && !hurt))),
      );
      type = pickWeighted(
        ok,
        k =>
          RT[k].w *
          (k === 'camp' && hurt ? AD.camp : 1) *
          (k === 'shop' && rich ? AD.shop : 1) *
          (k === 'elite' && strong ? AD.elite : 1),
      );
    }
    out.push(routeNode(step, type));
  }
  return out;
}
/* 把這個地點的特色怪混進一場遭遇：每一波幾隻（一直出怪的關卡是加進會出的怪種），行為的等級是 tier */
function routeSpecial(enc, kind, at, tier) {
  enc.special = kind;
  enc.tier = tier;
  if (enc.endless) enc.endless.pool.push(kind, kind);
  enc.waves = enc.waves.map(w =>
    w.boss
      ? w
      : Object.assign({}, w, {
          events: (w.events || []).concat([{ t: rand(3, 7), at: at || 'door', k: kind, n: Math.min(4, tier), gap: rand(3, 5) }]),
        }),
  );
}
/* 撤離路線接到戰鬥核心的掛勾 */
const ROUTE_HOOKS = {
  lootOptions: opts => opts.push(['scrap', AR.loot.scrap]),
  onEnd(win) {
    if (A.cleared > (META.bestRoute || 0)) META.bestRoute = A.cleared;
    if (win) {
      META.routeWins = (META.routeWins || 0) + 1;
      META.wins++;
    }
  },
  summary: () => '撤離路線 · 已完成 ' + A.cleared + ' 個節點 · 分數 ' + A.score,
  ui: {
    stageInTitle: true,
    showScrap: true,
    winTitle: '抵達撤離點',
    best: () => '完成節點 ' + A.cleared + ' · 最佳 ' + (META.bestRoute || 0),
  },
};
registerMode({
  id: 'route',
  order: 2,
  label: '撤離路線 · 節點地圖',
  rulesToggle: true,
  lines: [
    '沿著地圖一路撤離：每個節點是不同地點的一場戰鬥，終點是 BOSS。',
    '十站加終點的 BOSS。只看得到下一步的內容，再往後是問號，走到了才決定；最後一站可以從幾隻 BOSS 裡選對手。',
    '守夜、搜索、護衛、菁英、死守、獵殺、湧入、限時，另有營地與商人。各地點有自己的特色怪。',
    '有些節點不用殺光怪，看畫面上方的目標。',
  ],
  start: () => routeStart(),
  best: () => '路線完成 ' + (META.bestRoute || 0) + ' 個節點',
});
SCREENS.map = { draw: () => drawMap(), click: (x, y) => mapClick(x, y), music: 'map' };
SCREENS.menu = { draw: () => drawMenu(), click: (x, y) => menuClick(x, y), music: 'map' };
function routeStart() {
  aNewRun('route', Object.assign({}, ROUTE_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  A.owned = ['pistol']; // 另一把槍開局自己選
  A.arsenal = ['pistol'];
  A.weapon = 'pistol';
  kitAsk();
  G.map = { step: 0, cur: null, opts: null, path: [] };
  G.menu = null;
  TL.start('route', {});
  G.mapLog = '出發。只看得到下一步；再往後是什麼，走到了才知道。';
  state = 'map';
}
/* 現在可以去的節點（第一次問的時候才產生） */
function mapChoices() {
  const M = G.map;
  if (!M.opts) M.opts = M.cur && M.cur.type === 'boss' ? [] : routeOptions(M.step);
  return M.opts;
}
/* 依深度 d（第幾排）產生這個節點的波次。每種怪有成本，深度越後預算越高、能出的怪種越多 */
/* 一般難度的波次：用編隊（ROUTE.forms）把預算花掉。同一個編隊的怪走同一條線或並排，數量不打折 */
function genForms(d, n, pool, stageId) {
  const W = ROUTE.waveGen,
    F = ROUTE.forms,
    S = AR.stages[stageId],
    ids = Object.keys(F).filter(k => F[k].parts && d >= F[k].from), // 沒有 parts 的（gap、stinger…）是設定，不是編隊
    waves = [];
  for (let w = 0; w < n; w++) {
    let budget = (W.budget[0] + W.budget[1] * d + w * W.budget[2]) * A.rules.countMul * F.budgetMul,
      t = 1;
    const ev = [];
    let stung = false;
    while (budget > 1) {
      const id = pickWeighted(ids, k => F[k].w),
        tu = rand(-0.55, 0.55); // 這個編隊走的線
      for (const p of F[id].parts) {
        const ks = p.k.filter(k => pool.indexOf(k) >= 0 || k === 'shambler'),
          at =
            p.at === 'vent' && !aStageHasRole(S, 'vent')
              ? 'door'
              : p.at.indexOf('win') === 0 && !aStageHasRole(S, 'win')
                ? 'door'
                : p.at;
        if (!ks.length) continue;
        ev.push({
          t: t + (p.dt || 0),
          at,
          k: aPick(ks),
          n: p.n,
          gap: p.gap || 0,
          exact: true,
          tu: p.same || p.spread ? tu : undefined,
          spread: p.spread,
          form: id,
        });
      }
      budget -= F[id].cost;
      const SG = F.stinger; // 衝刺者：趁你在處理這一組的時候，從別的入口單獨偷襲
      if (!stung && pool.indexOf(SG.k) >= 0 && Math.random() < SG.chance) {
        ev.push({
          t: t + rand(SG.dt[0], SG.dt[1]),
          at: aStageHasRole(S, 'win') ? aPick(['winL', 'winR']) : 'door',
          k: SG.k,
          n: 1,
          gap: 0,
          exact: true,
          form: 'stinger',
        });
        budget -= SG.cost;
        stung = true;
      } else stung = false;
      t += rand(F.gap[0], F.gap[1]);
    }
    waves.push({
      name: '第 ' + (w + 1) + '/' + n + ' 波',
      events: ev,
      fx: w === n - 1 && Math.random() < 0.25 ? 'shatter' : null,
    });
  }
  return waves;
}
function genWaves(d, type, stageId) {
  const S = AR.stages[stageId],
    W = ROUTE.waveGen,
    n = type === 'defend' || type === 'elite' ? 3 : 2,
    waves = [];
  const pool = Object.keys(W.cost).filter(
    k =>
      d >= W.from[k] &&
      !(k === 'climber' && !aStageHasRole(S, 'win')) &&
      !(k === 'sniper' && !(S.props || []).some(p => AR.props[p[0]].cover)),
  );
  if (A.rules && A.rules.countMul < 1) return genForms(d, n, pool, stageId); // 一般難度：怪少，改成一組一組有形狀地來
  for (let w = 0; w < n; w++) {
    let budget = W.budget[0] + W.budget[1] * d + w * W.budget[2];
    const ev = [];
    let t = 1;
    const groups = 3 + Math.floor(Math.random() * 2) + (d > 4 ? 1 : 0);
    for (let g = 0; g < groups && budget > 0.5; g++) {
      const k = g === 0 ? 'shambler' : pool[(Math.random() * pool.length) | 0],
        c = W.cost[k],
        share = budget / (groups - g),
        cnt = clamp(Math.round(share / c), 1, W.max[k] || 10);
      const at =
        k === 'crawler'
          ? 'vent'
          : k === 'climber'
            ? Math.random() < 0.5
              ? 'winL'
              : 'winR'
            : ['door', 'winL', 'winR'][(Math.random() * 3) | 0];
      ev.push({ t, at, k, n: cnt, gap: k === 'crawler' ? 0.4 : k === 'brute' ? 6 : Math.max(0.55, 1.1 - d * 0.07) });
      budget -= cnt * c;
      t += rand(2.2, 4);
    }
    waves.push({
      name: '第 ' + (w + 1) + '/' + n + ' 波',
      events: ev,
      fx: w === n - 1 && Math.random() < 0.25 ? 'shatter' : null,
    });
  }
  return waves;
}
/* 把一個節點變成一場遭遇的設定（波次、目標、難度）。d＝深度（越大越難）。撤離路線與逃離小鎮共用 */
function routeEnc(nd, d, bossKind) {
  let waves,
    type = nd.type === 'repair' ? 'guard' : nd.type;
  if (nd.type === 'boss') {
    const B = ROUTE.bosses[bossKind];
    waves = [genWaves(d, 'search', nd.loc)[0], aBossWave(bossKind) || AR.waves[AR.waves.length - 1]];
    waves[0].name = '前哨';
  } else waves = genWaves(d, nd.type, nd.loc);
  if (nd.dark) for (const w of waves) w.fx = w.fx || 'dark';
  const enc = {
    waves,
    stage: nd.loc,
    type,
    node: nd,
    depth: d,
    elite: nd.type === 'elite',
    final: nd.type === 'boss',
  };
  if (nd.variant && nd.variant !== 'waves' && nd.variant !== 'crates') {
    // 不用清光怪的目標：一波無限出怪
    const GL = AR.goals,
      WG = ROUTE.waveGen,
      S = AR.stages[nd.loc];
    enc.type = nd.variant;
    enc.waves = [
      {
        name: ROUTE.variants[nd.variant].name,
        events: [{ t: 1, at: 'door', k: 'shambler', n: 3, gap: 0.9 }],
        fx: nd.dark ? 'dark' : null,
      },
    ];
    enc.endless = {
      rate: Math.max(0.6, GL.endlessRate[0] - GL.endlessRate[1] * d),
      pool: Object.keys(WG.cost).filter(
        k =>
          d >= WG.from[k] &&
          k !== 'brute' &&
          !(k === 'climber' && !aStageHasRole(S, 'win')) &&
          !(k === 'sniper' && !(S.props || []).some(p => AR.props[p[0]].cover)),
      ),
    };
    if (nd.variant === 'survive') enc.time = GL.survive.time[0] + GL.survive.time[1] * d;
    if (nd.variant === 'timed') {
      enc.endless = null; // 限時有自己的補怪方式
      enc.timed = xTimedCfg(d, false);
    }
    if (nd.variant === 'rush') {
      enc.need = Math.round((GL.rush.need[0] + GL.rush.need[1] * d) * ((A.rules && A.rules.countMul) || 1));
      enc.endless.rate *= GL.rush.rate;
      enc.endless.cap = Math.min(GL.rush.cap, Math.round(aMaxAlive() * GL.rush.capMul)); // 場上的數量上限比平常高很多
    }
  }
  const SP = AR.stages[nd.loc] || {};
  if (SP.special && nd.type !== 'boss') routeSpecial(enc, SP.special, SP.specialAt, nd.tier || clamp(Math.ceil(d / 2), 1, 4)); // 這個地點的特色怪
  enc.hpMul = 1 + (d - 1) * 0.08; // 越深的節點怪越硬
  enc.twists = d >= 4 && nd.type !== 'boss' ? AR.twists.chance.route : 0;
  enc.events = d >= 2 && nd.type !== 'boss' ? AR.events.chance.route : 0; // 關卡中途的突發事件
  return enc;
}
function enterNode(nd) {
  const M = G.map;
  M.cur = nd;
  M.path.push(nd);
  M.step = nd.step + 1;
  M.opts = null; // 下一步的選項等回到地圖時才產生
  TL.ev('node', { type: nd.type, loc: nd.loc, step: nd.step, boss: nd.boss });
  if (nd.type === 'camp') {
    nd.done = true;
    openCamp(nd);
    return;
  }
  if (nd.type === 'shop') {
    nd.done = true;
    openShop(nd);
    return;
  }
  const enc = routeEnc(nd, routeDepth(nd.step), nd.boss);
  enc.onClear = () => finishNode(nd);
  aBegin(enc);
}
function finishNode(nd) {
  const got = [],
    o = A.obj;
  nd.done = true;
  let sc = ROUTE.rewards[nd.type] || 0;
  const late = o && o.kind === 'timed' && o.failed; // 限時沒打完：沒有獎勵、也沒有強化可選
  if ((o && o.kind === 'guard' && o.failed) || late) sc = 0;
  if (sc) {
    A.scrap += sc;
    got.push('零件 +' + sc);
  }
  if (A.hearts < A.maxHearts) {
    A.hearts++;
    got.push('回 1 心');
  }
  if (o && o.kind === 'guard' && !o.failed) {
    for (const k of AR.weaponOrder) if (aWbase(k).reserve > 0) A.ws[k].reserve = aWbase(k).reserve;
    got.push('備彈回滿');
  }
  if ((META.bestRoute || 0) < A.cleared) {
    META.bestRoute = A.cleared;
    saveMeta();
  }
  G.mapLog =
    '「' +
    (nd.variant && ROUTE.variants[nd.variant] ? ROUTE.variants[nd.variant].name : RT[nd.type].name) +
    '」完成。' +
    (got.length ? '獲得：' + got.join('、') + '。' : '') +
    (o && o.kind === 'guard' && o.failed ? '（發電機被毀，沒有零件獎勵。）' : '') +
    (late ? '（時間到，沒來得及清完：沒有獎勵。）' : '');
  const back = () => {
    state = 'map';
  };
  if (late) back();
  else if (nd.type === 'elite') aOfferPerks(() => aOfferPerks(back));
  else aOfferPerks(back); // 菁英：選兩次
}
/* ---------------- 營地 / 商人（共用簡單選單 G.menu） ---------------- */
function openMenu(title, desc, items) {
  G.menu = { title, desc, items, note: '' };
  state = 'menu';
}
function closeMenu() {
  G.menu = null;
  state = 'map';
}
function openCamp(nd) {
  const C = ROUTE.camp;
  openMenu('營地', '火堆旁暫時安全。只能選一樣。', [
    {
      label: '休息',
      sub: '回復 ' + C.restHearts + ' 心',
      on: () => A.hearts < A.maxHearts,
      act() {
        A.hearts = Math.min(A.maxHearts, A.hearts + C.restHearts);
        done('好好睡了一覺。');
      },
    },
    {
      label: '整備',
      sub: '三選一強化',
      on: () => true,
      act() {
        nd.done = true;
        A.cleared++;
        G.mapLog = '營地：整備了裝備。';
        G.menu = null;
        state = 'arena';
        aOfferPerks(() => {
          state = 'map';
        });
      },
    },
    {
      label: '做汽油彈',
      sub: '汽油彈 +2、所有備彈回滿',
      on: () => true,
      act() {
        A.molotov = Math.min(AR.molotov.max, A.molotov + 2);
        for (const k of AR.weaponOrder) if (aWbase(k).reserve > 0) A.ws[k].reserve = aWbase(k).reserve;
        done('補足了彈藥和汽油彈。');
      },
    },
  ]);
  function done(msg) {
    nd.done = true;
    A.cleared++;
    G.mapLog = '營地：' + msg;
    sfx.pickup();
    closeMenu();
  }
}
function openShop() {
  shopRoll(true); // 路線的商店每家進不同的貨，也賣槍
  shopOpen();
}
function menuRects() {
  const n = G.menu.items.length,
    h = n > 6 ? 38 : 46,
    gap = n > 6 ? 6 : 8,
    y0 = 150;
  return G.menu.items.map((it, i) => ({ x: 190, y: y0 + i * (h + gap), w: 580, h, it }));
}
function menuClick(mx, my) {
  for (const b of menuRects())
    if (inBox(mx, my, b)) {
      if (b.it.on()) b.it.act();
      else sfx.empty();
      return;
    }
}
function drawStatusBar() {
  rect(0, 0, W, 74, '#141a28');
  ctx.textAlign = 'left';
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12'; // 整顆｜半顆｜空的
    heart(40 + k * 24, 22, 7);
  }
  ctx.fillStyle = '#cde';
  ctx.font = '15px monospace';
  ctx.fillText(
    '零件 ' +
      Math.floor(A.scrap) +
      '　汽油彈 ' +
      A.molotov +
      '　武器：' +
      A.owned.map(k => aWbase(k).name + (aWbase(k).reserve > 0 ? ' ' + A.ws[k].reserve : '')).join('、'),
    230,
    34,
  );
  const md = [];
  if (A.mod.mag > 1) md.push('彈匣 +' + Math.round((A.mod.mag - 1) * 100) + '%');
  if (A.mod.reload < 1) md.push('裝填 -' + Math.round((1 - A.mod.reload) * 100) + '%');
  if (A.mod.dmg > 1) md.push('傷害 +' + Math.round((A.mod.dmg - 1) * 100) + '%');
  if (A.mod.crit > 0) md.push('爆頭 +' + A.mod.crit.toFixed(1));
  ctx.fillStyle = '#8fb';
  ctx.font = '12px monospace';
  ctx.fillText(md.length ? '強化：' + md.join('　') : '', 230, 58);
  ctx.fillStyle = '#889';
  ctx.textAlign = 'right';
  ctx.fillText('分數 ' + A.score + ' · 擊殺 ' + A.kills + ' · ESC 選單', W - 26, 58);
  ctx.textAlign = 'left';
}
function drawMenu() {
  rect(0, 0, W, H, '#0b0e16');
  drawStatusBar();
  const M = G.menu,
    m = G.mouse;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(M.title, 480, 110);
  ctx.fillStyle = '#9aa';
  ctx.font = '14px monospace';
  ctx.fillText(M.desc, 480, 134);
  for (const b of menuRects()) {
    const on = b.it.on(),
      hov = on && inBox(m.x, m.y, b);
    ctx.fillStyle = b.it.leave ? (hov ? '#7a2030' : '#5a1826') : hov ? '#222a3e' : '#161a26';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = on ? (b.it.leave ? '#ffd24a' : '#667') : '#333a4a';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.textAlign = 'left';
    ctx.fillStyle = on ? '#fff' : '#566';
    ctx.font = '15px monospace';
    ctx.fillText(b.it.label + (b.it.sold ? '（已售）' : ''), b.x + 14, b.y + b.h / 2 + 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = on ? '#ffd24a' : '#554';
    ctx.font = '14px monospace';
    ctx.fillText(b.it.sub || '', b.x + b.w - 14, b.y + b.h / 2 + 5);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cde';
  ctx.font = '14px monospace';
  ctx.fillText(M.note || '', 480, H - 18);
  ctx.textAlign = 'left';
}
/* ---------------- 地圖畫面 ---------------- */
/* 地圖畫面只有四欄：剛走過的、現在的位置、下一步的選項、再下一步（問號） */
const MAP_X = [150, 340, 560, 770];
function nodePos(nd) {
  const ch = mapChoices(),
    i = ch.indexOf(nd),
    n = ch.length;
  return { x: MAP_X[2], y: n === 1 ? 240 : 150 + i * (180 / (n - 1)) };
}
const MAP_BENCH = [W - 324, H - 52, 300]; // 地圖上的「改裝槍枝」按鈕
function mapClick(mx, my) {
  if (hitBtn(mx, my, [MAP_BENCH[0], MAP_BENCH[1], MAP_BENCH[2], 36])) {
    benchOpen();
    return;
  }
  for (const nd of mapChoices()) {
    const p = nodePos(nd);
    if (Math.hypot(mx - p.x, my - p.y) < 30) {
      sfx.wave();
      enterNode(nd);
      return;
    }
  }
}
/* 畫一個節點的圓圈 */
function mapNode(x, y, nd, o) {
  const T = nd ? RT[nd.type] : { color: '#556', icon: '？' },
    V = nd && nd.variant && ROUTE.variants[nd.variant],
    r = o.small ? 11 : nd && nd.type === 'boss' ? 30 : 22;
  ctx.globalAlpha = o.dim ? 0.45 : 1;
  ctx.fillStyle = o.can ? '#1c2840' : '#10141e';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 6.28);
  ctx.fill();
  ctx.strokeStyle = o.cur ? '#fff' : o.can && !o.hov && Math.sin(Date.now() / 200) < 0 ? '#667' : T.color;
  ctx.lineWidth = o.can && o.hov ? 5 : 3;
  ctx.stroke();
  ctx.fillStyle = T.color;
  ctx.font = 'bold ' + (r > 25 ? 22 : r < 15 ? 12 : 17) + 'px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(V ? V.icon : T.icon, x, y + (r < 15 ? 4 : 6));
  if (nd && (nd.loc || nd.boss)) {
    ctx.fillStyle = nd.boss ? '#ff8090' : '#889';
    ctx.font = '11px monospace';
    ctx.fillText(
      (nd.boss ? ROUTE.bosses[nd.boss].name + ' · ' : '') + AR.stages[nd.loc].name + (nd.dark ? '·暗' : ''),
      x,
      y + r + 14,
    );
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
function drawMap() {
  rect(0, 0, W, H, '#0b0e16');
  drawStatusBar();
  const M = G.map,
    m = G.mouse,
    ch = mapChoices(),
    prev = M.path[M.path.length - 2],
    link = (x0, y0, x1, y1, c, w) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
  let hover = null;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('撤離路線', 30, 104);
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  ctx.fillText(
    '第 ' + Math.min(M.step + 1, ROUTE.steps + 1) + ' 站／共 ' + (ROUTE.steps + 1) + ' 站（最後一站是 BOSS，可以選對手）',
    150,
    103,
  );
  // 走過的路：一排小字
  ctx.fillStyle = '#667';
  ctx.font = '12px monospace';
  ctx.fillText(
    '走過：' +
      (M.path
        .map(nd => (nd.variant && ROUTE.variants[nd.variant] ? ROUTE.variants[nd.variant].icon : RT[nd.type].icon))
        .join(' → ') || '（還沒出發）'),
    30,
    126,
  );
  // 連線
  if (prev) link(MAP_X[0], 240, MAP_X[1], 240, '#2a3348', 2);
  for (const nd of ch) {
    const p = nodePos(nd);
    link(MAP_X[1], 240, p.x, p.y, '#ffd24a', 3);
    for (let k = 0; k < nd.peek; k++) link(p.x, p.y, MAP_X[3], p.y + (k - (nd.peek - 1) / 2) * 26, '#2a3348', 2); // 再下一步：只知道有幾條路
  }
  // 節點
  if (prev) mapNode(MAP_X[0], 240, prev, { dim: true });
  if (M.cur) mapNode(MAP_X[1], 240, M.cur, { cur: true });
  else {
    ctx.fillStyle = '#667';
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('出發點', MAP_X[1], 244);
    ctx.textAlign = 'left';
  }
  for (const nd of ch) {
    const p = nodePos(nd),
      hov = Math.hypot(m.x - p.x, m.y - p.y) < 30;
    if (hov) hover = nd;
    mapNode(p.x, p.y, nd, { can: true, hov });
    for (let k = 0; k < nd.peek; k++) mapNode(MAP_X[3], p.y + (k - (nd.peek - 1) / 2) * 26, null, { dim: true, small: true });
  }
  rect(30, 392, 900, 62, '#101522');
  ctx.strokeStyle = '#2a3348';
  ctx.lineWidth = 1;
  ctx.strokeRect(30.5, 392.5, 900, 62);
  ctx.font = '14px monospace';
  if (hover) {
    const T = RT[hover.type],
      L = hover.loc ? AR.stages[hover.loc] : null,
      V = hover.variant && ROUTE.variants[hover.variant],
      B = hover.boss && ROUTE.bosses[hover.boss];
    ctx.fillStyle = T.color;
    ctx.fillText(
      (V ? V.name : T.name) + (L ? ' · ' + L.name : '') + (B ? '「' + B.name + '」' : '') + (hover.dark ? ' · 熄燈' : ''),
      42,
      414,
    );
    ctx.fillStyle = '#cbd';
    ctx.font = '13px monospace';
    ctx.fillText(B ? B.desc : V ? V.desc : T.desc, 42, 438);
  } else {
    ctx.fillStyle = '#cde';
    ctx.fillText(G.mapLog, 42, 414);
    ctx.fillStyle = '#889';
    ctx.font = '13px monospace';
    ctx.fillText('點亮著的節點前進。只看得到下一步；問號＝之後有幾條路，內容走到了才知道。', 42, 438);
  }
  ctx.fillStyle = '#9aa';
  ctx.font = '12px monospace';
  ctx.fillText('已完成節點 ' + A.cleared + '　每個戰鬥節點清完後回 1 心並三選一。', 30, 490);
  ctx.textAlign = 'left';
  benchButton(MAP_BENCH[0], MAP_BENCH[1], MAP_BENCH[2]);
}
