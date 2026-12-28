'use strict';
/* 撤離路線模式：節點地圖 → 每個戰鬥節點是一場「群戰」遭遇（js/arena.js），非戰鬥節點是營地/商人。
   一整趟路線共用同一份玩家狀態 A（心、武器、強化、零件、汽油彈）。
   地圖 G.map={rows:[[node…]…], at:{row,col}|null, bossKind}；node={row,col,type,loc,next:[col…],done,storm}。 */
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
function genMap() {
  const R = ROUTE.rows,
    rows = [],
    bk = Object.keys(ROUTE.bosses),
    bossKind = bk[(Math.random() * bk.length) | 0],
    locIds = Object.keys(AR.stages).filter(id => !AR.stages[id].reserved),
    pickN = list => pickWeighted(list, e => e[1])[0];
  for (let r = 0; r < R; r++) {
    const n = r === 0 || r === R - 1 ? 1 : pickN(ROUTE.width),
      row = [];
    for (let c = 0; c < n; c++) {
      let type;
      if (r === 0) type = 'defend';
      else if (r === R - 1) type = 'boss';
      else if (r === R - 2)
        type = c === 0 ? 'camp' : Math.random() < 0.5 ? 'shop' : 'camp'; // BOSS 前一排一定有補給
      else {
        // 營地與商店不連著出現：上一排有、或下一排是 BOSS 前的補給排，這一排就不出；同一排最多一個
        const rest = k => k === 'camp' || k === 'shop',
          noRest = r === R - 3 || rows[r - 1].some(q => rest(q.type)) || row.some(q => rest(q.type));
        const ok = Object.keys(RT).filter(k => RT[k].w > 0 && r + 1 >= RT[k].fromRow && !(rest(k) && noRest));
        type = pickWeighted(ok, k => RT[k].w);
      }
      const combat = type !== 'camp' && type !== 'shop';
      const vr = { defend: ['waves', 'survive', 'rush', 'timed'], search: ['crates', 'breakout'], elite: ['waves', 'hunt'] }[
          type
        ],
        variant = vr && r > 0 && Math.random() < 0.5 ? aPick(vr.slice(1)) : null;
      row.push({
        row: r,
        col: c,
        type,
        variant,
        loc: !combat ? null : r === 0 ? 'house' : (type === 'boss' && ROUTE.bossStage[bossKind]) || aPick(locIds),
        next: [],
        done: false,
        dark: combat && type !== 'boss' && Math.random() < ROUTE.stormChance,
      });
    }
    rows.push(row);
  }
  // 連線：每個節點連到下一排位置相近的 1–3 個（所以有些路會匯合到同一個節點），並保證下一排每個節點都有人連
  for (let r = 0; r < R - 1; r++) {
    const a = rows[r],
      b = rows[r + 1];
    for (const nd of a) {
      const t = a.length === 1 ? 0.5 : nd.col / (a.length - 1),
        j = Math.round(t * (b.length - 1)),
        want = Math.min(b.length, pickN(ROUTE.branch));
      nd.next.push(j);
      for (const k of [j + (Math.random() < 0.5 ? -1 : 1), j - 1, j + 1])
        if (nd.next.length < want && k >= 0 && k < b.length && nd.next.indexOf(k) < 0) nd.next.push(k);
      nd.next.sort((x, y) => x - y);
    }
    for (let j = 0; j < b.length; j++)
      if (!a.some(nd => nd.next.indexOf(j) >= 0)) {
        const t = b.length === 1 ? 0.5 : j / (b.length - 1),
          near = a.slice().sort((x, y) => Math.abs(x.col - t * (a.length - 1)) - Math.abs(y.col - t * (a.length - 1)));
        (near.find(nd => nd.next.length < 3) || near[0]).next.push(j); // 找最近、而且還沒連滿三條的
      }
  }
  return { rows, at: null, bossKind };
}
/* 第幾排的難度：第一排是 1，最後一排是 depthMax，中間照比例 */
const routeDepth = row => 1 + Math.round((row * (ROUTE.depthMax - 1)) / (ROUTE.rows - 1));
/* 這個節點現在看不看得清楚：只看得到目前位置之後 sight 排；終點的 BOSS 一開始就知道 */
const routeSeen = nd => nd.done || nd.type === 'boss' || nd.row <= (G.map.at ? G.map.at.row : -1) + ROUTE.sight;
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
    '十個節點加終點的 BOSS。只看得到前面兩排的內容，更遠的是問號；路會分岔也會匯合。',
    '守夜、搜索、護衛、菁英、死守、突圍、獵殺、湧入、限時，另有營地與商人。各地點有自己的特色怪。',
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
  G.map = genMap();
  G.menu = null;
  TL.start('route', { boss: G.map.bossKind });
  G.mapLog = '選一個節點出發。路線終點是「' + ROUTE.bosses[G.map.bossKind].name + '」。';
  state = 'map';
}
function mapChoices() {
  const M = G.map;
  if (!M.at) return M.rows[0];
  const cur = M.rows[M.at.row][M.at.col];
  return M.at.row + 1 < M.rows.length ? cur.next.map(j => M.rows[M.at.row + 1][j]) : [];
}
/* 依深度 d（第幾排）產生這個節點的波次。每種怪有成本，深度越後預算越高、能出的怪種越多 */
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
  M.at = { row: nd.row, col: nd.col };
  TL.ev('node', { type: nd.type, loc: nd.loc, row: nd.row });
  if (nd.type === 'camp') {
    openCamp(nd);
    return;
  }
  if (nd.type === 'shop') {
    openShop(nd);
    return;
  }
  const enc = routeEnc(nd, routeDepth(nd.row), M.bossKind);
  enc.onClear = () => finishNode(nd);
  aBegin(enc);
}
/* 遭遇結束：發獎勵 → 三選一 → 回地圖 */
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
function nodePos(nd) {
  const R = G.map.rows.length,
    n = G.map.rows[nd.row].length;
  return { x: 90 + nd.row * (780 / (R - 1)), y: n === 1 ? 240 : 128 + nd.col * (224 / (n - 1)) };
}
const MAP_BENCH = [W - 324, H - 52, 300]; // 地圖上的「改裝槍枝」按鈕
function mapClick(mx, my) {
  if (hitBtn(mx, my, [MAP_BENCH[0], MAP_BENCH[1], MAP_BENCH[2], 36])) {
    benchOpen();
    return;
  }
  for (const nd of mapChoices()) {
    const p = nodePos(nd);
    if (Math.hypot(mx - p.x, my - p.y) < 28) {
      sfx.wave();
      enterNode(nd);
      return;
    }
  }
}
function drawMap() {
  rect(0, 0, W, H, '#0b0e16');
  drawStatusBar();
  const M = G.map,
    m = G.mouse,
    ch = mapChoices(),
    B = ROUTE.bosses[M.bossKind];
  let hover = null;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('撤離路線', 30, 104);
  ctx.fillStyle = '#ff8090';
  ctx.font = '14px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('終點：' + B.name + ' — ' + B.desc, W - 30, 104);
  ctx.textAlign = 'left';
  for (const row of M.rows)
    for (const nd of row) {
      const a = nodePos(nd);
      for (const j of nd.next) {
        const b = nodePos(M.rows[nd.row + 1][j]),
          live = M.at ? M.at.row === nd.row && M.at.col === nd.col : false;
        ctx.strokeStyle = live ? '#ffd24a' : '#2a3348';
        ctx.lineWidth = live ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  for (const row of M.rows)
    for (const nd of row) {
      const p = nodePos(nd),
        seen = routeSeen(nd),
        T = seen
          ? RT[nd.type]
          : { color: '#556', icon: '？', name: '還看不清楚', desc: '太遠了。再往前走，才看得到這裡是什麼。' },
        can = ch.indexOf(nd) >= 0,
        cur = M.at && M.at.row === nd.row && M.at.col === nd.col;
      const hov = Math.hypot(m.x - p.x, m.y - p.y) < 28;
      if (hov) hover = seen ? nd : { type: null, hidden: T };
      const r = nd.type === 'boss' ? 30 : 22;
      ctx.fillStyle = nd.done ? '#1a2030' : can ? '#1c2840' : '#10141e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 6.28);
      ctx.fill();
      ctx.strokeStyle = cur
        ? '#fff'
        : can
          ? Math.sin(Date.now() / 200) > 0 || hov
            ? T.color
            : '#667'
          : nd.done
            ? '#3a4458'
            : T.color;
      ctx.globalAlpha = can || cur || nd.done ? 1 : 0.45;
      ctx.lineWidth = can && hov ? 5 : 3;
      ctx.stroke();
      const V = seen && nd.variant && ROUTE.variants[nd.variant];
      ctx.fillStyle = nd.done ? '#566' : T.color;
      ctx.font = 'bold ' + (nd.type === 'boss' ? 22 : 17) + 'px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(V ? V.icon : T.icon, p.x, p.y + 6);
      if (nd.loc && seen) {
        ctx.fillStyle = '#889';
        ctx.font = '11px monospace';
        ctx.fillText(AR.stages[nd.loc].name + (nd.dark ? '·暗' : ''), p.x, p.y + r + 14);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  rect(30, 392, 900, 62, '#101522');
  ctx.strokeStyle = '#2a3348';
  ctx.lineWidth = 1;
  ctx.strokeRect(30.5, 392.5, 900, 62);
  ctx.font = '14px monospace';
  if (hover && hover.hidden) {
    ctx.fillStyle = '#889';
    ctx.fillText(hover.hidden.name, 42, 414);
    ctx.font = '13px monospace';
    ctx.fillText(hover.hidden.desc, 42, 438);
  } else if (hover) {
    const T = RT[hover.type],
      L = hover.loc ? AR.stages[hover.loc] : null;
    const V = hover.variant && ROUTE.variants[hover.variant];
    ctx.fillStyle = T.color;
    ctx.fillText(
      (V ? V.name : T.name) +
        (L ? ' · ' + L.name : '') +
        (hover.type === 'boss' ? '「' + B.name + '」' : '') +
        (hover.dark ? ' · 熄燈' : ''),
      42,
      414,
    );
    ctx.fillStyle = '#cbd';
    ctx.font = '13px monospace';
    ctx.fillText(hover.type === 'boss' ? B.desc : V ? V.desc : T.desc, 42, 438);
  } else {
    ctx.fillStyle = '#cde';
    ctx.fillText(G.mapLog, 42, 414);
    ctx.fillStyle = '#889';
    ctx.font = '13px monospace';
    ctx.fillText('點亮著的節點前進。只看得到前面兩排，更遠的是問號。滑鼠移到節點上看說明。', 42, 438);
  }
  ctx.fillStyle = '#9aa';
  ctx.font = '12px monospace';
  ctx.fillText('已完成節點 ' + A.cleared + '　每個戰鬥節點清完後回 1 心並三選一。', 30, 490);
  ctx.textAlign = 'left';
  benchButton(MAP_BENCH[0], MAP_BENCH[1], MAP_BENCH[2]);
}
