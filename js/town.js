'use strict';
/* 「逃離小鎮」模式：固定的小鎮地圖（data/town.js），在步數用完前走到一個出口並打贏那裡的 BOSS。
   地圖狀態 G.town={at 所在地點, steps 剩幾步, done{地點:true}, log, lost}。
   戰鬥沿用撤離路線的遭遇產生器（routeEnc）；這個檔只管地圖、移動、獎勵。 */
const TOWN = HG_DATA.town;
const TOWN_HOOKS = Object.assign({}, ROUTE_HOOKS, {
  onEnd(win) {
    if (win) {
      META.townWins = (META.townWins || 0) + 1;
      META.wins++;
    }
  },
  summary: () => '逃離小鎮 · 剩 ' + G.town.steps + ' 步 · 分數 ' + A.score,
  ui: Object.assign({}, ROUTE_HOOKS.ui, { winTitle: '逃出小鎮', best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次' }),
});
registerMode({
  id: 'town',
  order: 4,
  label: '逃離小鎮 · 十步',
  rulesToggle: true,
  lines: [
    '一張固定的小鎮地圖。每個地點有固定的東西：槍械行有散彈槍、警察局有麥格農、軍用卡車有衝鋒槍…',
    '總共 10 步，每走一步怪都更強。三個出口都鎖著：要先去別的地點拿到鑰匙之類的東西，再打贏守在那裡的 BOSS。',
    '出口：火車站（蟲巢）、醫院頂樓（巨口與喚屍者）、下水道（巢母，全黑）。先想好要拿什麼再出發。',
  ],
  start: () => townStart(),
  best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次',
});
SCREENS.town = { draw: () => townDraw(), click: (x, y) => townClick(x, y), music: 'map' };
const TOWN_BENCH = [W - 324, H - 52, 300];
const TOWN_BOSS = { maw: '巨口', hive: '巢母', nest: '蟲巢' };
function townStart() {
  aNewRun('town', Object.assign({}, TOWN_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  A.owned = ['pistol']; // 槍要自己去各個地點拿
  A.arsenal = ['pistol'];
  A.weapon = 'pistol';
  G.town = {
    at: TOWN.start,
    steps: TOWN.steps,
    done: {},
    keys: {}, // 拿到了哪些開出口用的東西
    lost: false,
    log: '點相鄰的地點移動。出口都鎖著：把滑鼠移到出口上看缺什麼、在哪裡。步數用完前要打贏一個出口的 BOSS。',
  };
  G.town.done[TOWN.start] = true;
  TL.start('town', {});
  state = 'town';
}
const townPlace = id => TOWN.places[id];
/* 這個出口還缺哪些東西；某樣東西在哪個地點 */
const townMissing = P => (P.needs || []).filter(k => !G.town.keys[k]);
const townKeyAt = k => Object.values(TOWN.places).find(p => p.reward && p.reward.key === k).name;
/* 現在的危險程度（遭遇的深度） */
const townDepth = () => Math.min(TOWN.depth[2], Math.round(TOWN.depth[0] + (TOWN.steps - G.town.steps) * TOWN.depth[1]));
/* 獎勵寫成一句話 */
function townRewardText(R) {
  if (!R) return '';
  const N = {
      scrap: '零件',
      ammo: '子彈',
      molotov: '汽油彈',
      grenade: '手榴彈',
      flash: '閃光彈',
      frost: '冰霜彈',
      herb: '草藥',
      part: '插件',
      heal: '回血',
    },
    out = [];
  if (R.key) out.push('【' + TOWN.keys[R.key] + '】');
  if (R.weapon) out.push(aWbase(R.weapon).name);
  for (const k in N) if (R[k]) out.push(N[k] + (k === 'heal' ? ' ' : ' ×') + R[k]);
  return out.join('、');
}
function townGive(R) {
  if (!R) return;
  if (R.key) G.town.keys[R.key] = true;
  if (R.weapon) aApplyPerk(R.weapon);
  if (R.scrap) A.scrap += R.scrap;
  for (let i = 0; i < (R.ammo || 0); i++) aGiveAmmo();
  for (const k of ['molotov', 'grenade', 'flash', 'frost', 'herb']) if (R[k]) A[k] = Math.min(AR[k].max, A[k] + R[k]);
  for (let i = 0; i < (R.part || 0); i++) aGivePart();
  if (R.heal) A.hearts = Math.min(A.maxHearts, A.hearts + R.heal);
}
/* 走到相鄰的地點 */
function townGo(id) {
  const T = G.town,
    P = townPlace(id);
  if (T.lost || T.steps <= 0 || townPlace(T.at).links.indexOf(id) < 0) return;
  const miss = townMissing(P);
  if (miss.length) {
    T.log = P.name + '鎖著。還缺：' + miss.map(k => '【' + TOWN.keys[k] + '】（在' + townKeyAt(k) + '）').join('、') + '。';
    sfx.empty();
    return;
  }
  T.steps--;
  T.at = id;
  sfx.wave();
  TL.ev('node', { type: P.kind, loc: id, steps: T.steps });
  if (T.done[id]) {
    T.log = '回到' + P.name + '（這裡已經沒有東西了）。';
    return townCheck();
  }
  if (P.kind === 'shop') {
    T.done[id] = false; // 商店每次來都可以逛
    T.log = P.name + '：買賣東西。';
    shopRoll(false);
    shopOpen();
    return townCheck();
  }
  if (P.kind === 'camp') {
    T.done[id] = true;
    A.hearts = Math.min(A.maxHearts, A.hearts + P.heal);
    T.log = P.name + '：休息了一下，回 ' + P.heal + ' 心。';
    sfx.pickup();
    return townCheck();
  }
  // 打一場
  const exit = P.kind === 'exit',
    d = exit ? Math.max(TOWN.exitDepth, townDepth()) : townDepth(),
    nd = { type: exit ? 'boss' : P.enc, variant: P.variant || null, loc: P.stage, dark: !!P.dark, done: false },
    enc = routeEnc(nd, d, P.boss);
  if (exit && P.extra) {
    // 出口多一隻特別的怪（例如喚屍者）
    const w = enc.waves[enc.waves.length - 1];
    enc.waves[enc.waves.length - 1] = Object.assign({}, w, {
      events: w.events.concat([{ t: 9, at: 'door', k: P.extra, n: 1, gap: 1 }]),
    });
  }
  enc.onClear = () => townFinish(id);
  aBegin(enc);
}
/* 打贏一個地點：發獎勵，回地圖 */
function townFinish(id) {
  const T = G.town,
    P = townPlace(id);
  T.done[id] = true;
  townGive(P.reward);
  if (A.hearts < A.maxHearts) A.hearts = Math.min(A.maxHearts, A.hearts + 1);
  T.log = P.name + '清空了。' + (P.reward ? '拿到：' + townRewardText(P.reward) + '。' : '') + '（另外回 1 心）';
  state = 'town';
  townCheck();
}
/* 步數用完又不在出口：沒逃出去 */
function townCheck() {
  const T = G.town;
  if (T.steps > 0 || T.lost) return;
  T.lost = true;
  T.log = '天亮前沒能逃出去…';
  TL.ev('end', { result: 'dead', why: 'steps' });
  sfx.lose();
}
function townNodeAt(mx, my) {
  for (const id in TOWN.places) if (Math.hypot(mx - TOWN.places[id].x, my - TOWN.places[id].y) < 30) return id;
  return null;
}
function townClick(mx, my) {
  const T = G.town;
  if (T.lost) return goTitle();
  if (hitBtn(mx, my, [TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2], 36])) return benchOpen();
  const id = townNodeAt(mx, my);
  if (id && id !== T.at) townGo(id);
}
function townDraw() {
  const T = G.town,
    m = G.mouse,
    here = townPlace(T.at),
    hov = townNodeAt(m.x, m.y);
  rect(0, 0, W, H, '#0a0d14');
  rect(0, 0, W, 64, '#101624');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('逃離小鎮', 24, 40);
  // 步數
  ctx.font = '14px monospace';
  ctx.fillStyle = '#9ab';
  ctx.fillText('剩下的步數', 190, 28);
  for (let i = 0; i < TOWN.steps; i++)
    rect(190 + i * 20, 36, 16, 14, i < T.steps ? (T.steps <= 3 ? '#ff5040' : '#ffd24a') : '#2a2e3a');
  ctx.fillStyle = '#ff8090';
  ctx.fillText('危險程度 ' + townDepth() + '/' + TOWN.depth[2], 410, 48);
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12';
    heart(560 + k * 22, 30, 7);
  }
  ctx.fillStyle = '#ffd24a';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 560, 54);
  ctx.fillStyle = '#8fb';
  ctx.fillText('槍：' + A.arsenal.map(k => aWbase(k).name).join('、'), 700, 30);
  ctx.fillStyle = '#9ab';
  ctx.fillText(
    '汽油彈 ' + A.molotov + '　手榴彈 ' + A.grenade + '　閃光 ' + A.flash + '　冰霜 ' + A.frost + '　草藥 ' + A.herb,
    640,
    54,
  );
  // 道路
  ctx.lineWidth = 4;
  for (const id in TOWN.places)
    for (const to of TOWN.places[id].links) {
      if (to < id) continue;
      const a = TOWN.places[id],
        b = TOWN.places[to],
        near = id === T.at || to === T.at;
      ctx.strokeStyle = near && T.steps > 0 ? '#5a6a8a' : '#222838';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  // 地點
  for (const id in TOWN.places) {
    const P = TOWN.places[id],
      cur = id === T.at,
      can = here.links.indexOf(id) >= 0 && T.steps > 0 && !T.lost,
      done = T.done[id] && P.kind !== 'shop',
      col =
        P.kind === 'exit'
          ? '#c03040'
          : P.kind === 'shop'
            ? '#3a8a6a'
            : P.kind === 'camp'
              ? '#3a6a9a'
              : P.kind === 'start'
                ? '#666'
                : '#8a6a3a';
    ctx.fillStyle = done ? '#1a1e28' : col;
    ctx.beginPath();
    ctx.arc(P.x, P.y, 24, 0, 6.28);
    ctx.fill();
    ctx.strokeStyle = cur ? '#fff' : can ? (hov === id ? '#fff' : '#ffd24a') : '#333a4a';
    ctx.lineWidth = cur ? 4 : can ? 3 : 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(
      cur ? '你' : done ? '✓' : P.kind === 'exit' ? '出口' : P.kind === 'shop' ? '店' : P.kind === 'camp' ? '休' : '！',
      P.x,
      P.y + 6,
    );
    ctx.font = '14px monospace';
    ctx.fillStyle = done && !cur ? '#667' : '#dde';
    ctx.fillText(P.name, P.x, P.y - 32);
    ctx.font = '12px monospace';
    ctx.fillStyle = done ? '#556' : P.kind === 'exit' ? '#ff8090' : '#9cff7a';
    ctx.fillText(
      P.kind === 'exit'
        ? townMissing(P).length
          ? '鎖著：缺' +
            townMissing(P)
              .map(k => TOWN.keys[k])
              .join('、')
          : '可以進去：' + TOWN_BOSS[P.boss] + (P.extra ? '＋' + AR.monsters[P.extra].name : '') + (P.dark ? '（全黑）' : '')
        : P.kind === 'shop'
          ? '買賣'
          : P.kind === 'camp'
            ? done
              ? ''
              : '回 ' + P.heal + ' 心'
            : done
              ? ''
              : townRewardText(P.reward),
      P.x,
      P.y + 42,
    );
    ctx.textAlign = 'left';
  }
  // 下方：說明
  rect(24, H - 60, 600, 44, '#101522');
  ctx.font = '13px monospace';
  ctx.fillStyle = '#cde';
  let tip = T.log;
  if (hov && hov !== T.at) {
    const P = townPlace(hov),
      can = here.links.indexOf(hov) >= 0;
    tip =
      P.name +
      '：' +
      (P.kind === 'exit'
        ? '出口。守著的是' +
          TOWN_BOSS[P.boss] +
          (P.extra ? '和' + AR.monsters[P.extra].name : '') +
          (P.dark ? '（全黑）' : '') +
          '。' +
          (townMissing(P).length
            ? '鎖著，還缺：' +
              townMissing(P)
                .map(k => '【' + TOWN.keys[k] + '】（在' + townKeyAt(k) + '）')
                .join('、') +
              '。'
            : '打贏就逃出去了。')
        : P.kind === 'shop'
          ? '可以買賣插件和消耗品，不用打。'
          : P.kind === 'camp'
            ? '休息回 ' + P.heal + ' 心（只有一次），不用打。'
            : T.done[hov]
              ? '已經清空，路過不用打。'
              : '要打一場（' +
                (P.variant ? ROUTE.variants[P.variant].name : RT[P.enc].name) +
                '）。贏了拿到：' +
                townRewardText(P.reward) +
                '。') +
      (can ? '' : '　（不相鄰，走不到）');
  }
  wrapText(tip, 32, H - 42, 584, 17);
  benchButton(TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2]);
  if (T.lost) {
    rect(0, 0, W, H, 'rgba(0,0,8,0.8)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5040';
    ctx.font = 'bold 34px monospace';
    ctx.fillText('天亮了', W / 2, 230);
    ctx.fillStyle = '#cde';
    ctx.font = '16px monospace';
    ctx.fillText('步數用完，沒能走到出口。點一下回主畫面。', W / 2, 270);
    ctx.textAlign = 'left';
  }
}
