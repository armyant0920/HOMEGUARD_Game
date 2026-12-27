'use strict';
/* 「逃離小鎮」模式（data/town.js）：有限的回合內，每回合去任何一個地點。
   功能型地點（商店、槍械行、診所）可以一去再去；戰鬥地點每去一次升一級，怪更強、獎勵更好；
   準備好了就去最終地點打關底 BOSS（回合用完也只能去那裡）。
   狀態 G.town={turns 剩幾回合, lv{地點:去過幾次}, boss 這一局的關底, seen{事件:true}, modal, log}。
   戰鬥沿用撤離路線的遭遇產生器（routeEnc）。 */
const TOWN = HG_DATA.town;
const TOWN_HOOKS = Object.assign({}, ROUTE_HOOKS, {
  onEnd(win) {
    if (win) {
      META.townWins = (META.townWins || 0) + 1;
      META.wins++;
    }
  },
  summary: () => '逃離小鎮 · 剩 ' + G.town.turns + ' 回合 · 分數 ' + A.score,
  ui: Object.assign({}, ROUTE_HOOKS.ui, { winTitle: '逃出小鎮', best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次' }),
});
registerMode({
  id: 'town',
  order: 4,
  label: '逃離小鎮 · 十回合',
  rulesToggle: true,
  lines: [
    '十個回合，每回合去小鎮上任何一個地點。商店、槍械行、診所可以一去再去。',
    '戰鬥地點每去一次升一級：怪更強，獎勵也更好，高等級會遇到那個地方的 BOSS。開局只有手槍，槍要用零件買。',
    '準備好了就去火車站打關底 BOSS（隨時可以去；回合用完也只能去那裡）。',
  ],
  start: () => townStart(),
  best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次',
});
SCREENS.town = { draw: () => townDraw(), click: (x, y) => townClick(x, y), music: 'map' };
const TOWN_BENCH = [W - 324, H - 52, 300];
const TOWN_BOSS = { maw: '巨口', hive: '巢母', nest: '蟲巢' };
function townStart() {
  aNewRun('town', Object.assign({}, TOWN_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  A.owned = ['pistol']; // 槍要自己買
  A.arsenal = ['pistol'];
  A.weapon = 'pistol';
  G.town = {
    turns: TOWN.turns,
    lv: {},
    boss: aPick(TOWN.finals),
    seen: {},
    modal: null,
    log: '每回合去一個地點。先打幾場賺零件，到槍械行買槍、到五金行買東西，準備好了再去火車站。',
  };
  TL.start('town', { boss: G.town.boss });
  state = 'town';
}
const townUsed = () => TOWN.turns - G.town.turns;
const townLv = id => G.town.lv[id] || 0; // 這個戰鬥地點去過幾次
/* 這個戰鬥地點下一次去是哪一級的內容 */
const townLevel = id => {
  const L = TOWN.places[id].levels;
  return L[Math.min(L.length - 1, townLv(id))];
};
/* 下一次去的難度（遭遇的深度） */
const townDepth = id =>
  Math.min(TOWN.depth[2], Math.round(TOWN.depth[0] + townLv(id) * TOWN.depth[1] + townUsed() * TOWN.turnDepth));
/* 獎勵寫成一句話 */
function townRewardText(R) {
  const N = {
      scrap: '零件',
      ammo: '子彈',
      molotov: '汽油彈',
      grenade: '手榴彈',
      flash: '閃光彈',
      frost: '冰霜彈',
      herb: '草藥',
      part: '插件',
    },
    out = [];
  for (const k in N) if (R[k]) out.push(N[k] + ' ×' + R[k]);
  if (R.heal) out.push('回 ' + R.heal + ' 心');
  if (R.maxHp) out.push('心的上限 +' + R.maxHp);
  return out.join('、');
}
function townGive(R) {
  if (R.scrap) A.scrap += R.scrap;
  for (let i = 0; i < (R.ammo || 0); i++) aGiveAmmo();
  for (const k of ['molotov', 'grenade', 'flash', 'frost', 'herb']) if (R[k]) A[k] = Math.min(AR[k].max, A[k] + R[k]);
  for (let i = 0; i < (R.part || 0); i++) aGivePart();
  if (R.maxHp) ((A.maxHearts += R.maxHp), (A.hearts += R.maxHp));
  if (R.heal) A.hearts = Math.min(A.maxHearts, A.hearts + R.heal);
}
/* 問玩家一個選擇：opts＝[{label, sub, off, act}] */
function townAsk(title, text, opts) {
  G.town.modal = { title, text, opts };
  state = 'town';
}
/* 去一個地點（花一個回合；最終地點不用） */
function townGo(id) {
  const T = G.town,
    P = TOWN.places[id];
  if (T.modal) return;
  if (P.kind !== 'final') {
    if (T.turns <= 0) {
      T.log = '回合用完了，只能去' + TOWN.places.final.name + '。';
      return sfx.empty();
    }
    T.turns--;
  }
  sfx.wave();
  TL.ev('node', { type: P.kind, loc: id, lv: townLv(id) + 1, turns: T.turns });
  if (P.kind === 'fight' && townRoadEvent(id)) return;
  townArrive(id);
}
/* 路上的突發狀況（只在前往戰鬥地點時）。回傳 true＝正在問玩家，選完才會抵達 */
function townRoadEvent(id) {
  const T = G.town,
    go = () => townArrive(id),
    list = ['survivor', 'car', 'horde', 'cache'].filter(k => !T.seen[k] && !((k === 'horde' || k === 'cache') && T.turns < 1));
  if (!list.length || Math.random() >= TOWN.events.chance) return false;
  const k = aPick(list);
  T.seen[k] = true;
  TL.ev('event', { k });
  if (k === 'survivor')
    townAsk('路邊有個受傷的人', '他有一把槍，說可以跟著你、幫你掩護。但他需要先包紮。', [
      {
        label: '給他一份草藥，帶上他',
        sub: A.herb > 0 ? '草藥 -1 · 之後每場戰鬥他都會朝靠近你的怪開槍' : '你沒有草藥',
        off: A.herb <= 0,
        act: () => (A.herb--, (A.buddy = { t: 2 }), (T.log = '多了一個同行者。'), go()),
      },
      {
        label: '拿走他的子彈',
        sub: '子彈 ×2 · 他留在原地',
        act: () => (aGiveAmmo(), aGiveAmmo(), (T.log = '你拿了他的子彈就走了。'), go()),
      },
      { label: '不理他', sub: '', act: go },
    ]);
  else if (k === 'car')
    townAsk('一輛被圍住的車', '車裡沒有活人了，但後車廂看起來有東西。怪還圍在旁邊。', [
      { label: '清掉牠們', sub: '多打一場短的 · 拿到子彈 ×2、零件 ×8、一個插件', act: () => townSideFight(id) },
      { label: '繞過去', sub: '', act: go },
    ]);
  else if (k === 'horde')
    townAsk('屍潮正從這條路經過', '數量多到數不清。等牠們走完要一陣子。', [
      {
        label: '硬闖過去',
        sub: '扣 1 心',
        off: A.hearts <= 1,
        act: () => ((A.hearts -= 1), sfx.hurt(), (T.log = '你從屍潮邊緣擠了過去。'), go()),
      },
      { label: '躲起來等', sub: '多花 1 回合', act: () => (T.turns--, (T.log = '等了很久，牠們才走完。'), go()) },
    ]);
  else
    townAsk('翻倒的補給車', '東西散了一地，要翻一陣子才找得到能用的。', [
      {
        label: '停下來翻',
        sub: '多花 1 回合 · 零件 ×12、一個插件、手榴彈 ×1',
        act: () => (T.turns--, townGive({ scrap: 12, part: 1, grenade: 1 }), (T.log = '翻到不少東西。'), go()),
      },
      { label: '趕路', sub: '', act: go },
    ]);
  return true;
}
/* 路上多打的一場（被圍住的車） */
function townSideFight(id) {
  const enc = routeEnc(
    { type: 'defend', variant: null, loc: TOWN.places[id].stage, dark: false, done: false },
    Math.max(1, townDepth(id) - 1),
    null,
  );
  enc.waves = enc.waves.slice(0, 1);
  enc.waves[0].name = '被圍住的車';
  enc.onClear = () => {
    townGive({ ammo: 2, scrap: 8, part: 1 });
    G.town.log = '清掉了。後車廂裡有子彈、零件和一個插件。';
    state = 'town';
    townArrive(id);
  };
  aBegin(enc);
}
/* 抵達：商店、槍械行、診所、打一場，或最終關卡 */
function townArrive(id) {
  const T = G.town,
    P = TOWN.places[id];
  state = 'town';
  if (P.kind === 'shop' || P.kind === 'guns') {
    T.log = P.name + '：買賣東西。';
    shopRoll(P.kind === 'guns');
    shopOpen();
    return;
  }
  if (P.kind === 'clinic') {
    const C = TOWN.clinic;
    townAsk(P.name, '可以做一件事。', [
      {
        label: '包紮',
        sub: '回 ' + C.heal + ' 心',
        off: A.hearts >= A.maxHearts,
        act: () => ((A.hearts = Math.min(A.maxHearts, A.hearts + C.heal)), sfx.pickup(), (T.log = '包紮好了。')),
      },
      {
        label: '強心針',
        sub: C.maxHp + ' 零件 · 心的上限 +1',
        off: A.scrap < C.maxHp,
        act: () => ((A.scrap -= C.maxHp), A.maxHearts++, A.hearts++, sfx.pickup(), (T.log = '心的上限多了一顆。')),
      },
      { label: '離開', sub: '', act: () => {} },
    ]);
    return;
  }
  const fin = P.kind === 'final',
    L = fin ? null : townLevel(id),
    d = fin ? TOWN.finalDepth : townDepth(id),
    boss = fin ? T.boss : L.boss,
    nd = {
      type: fin || L.enc === 'boss' ? 'boss' : L.enc,
      variant: fin ? null : L.variant || null,
      loc: P.stage,
      dark: false,
      done: false,
    },
    enc = routeEnc(nd, d, boss);
  if (fin) {
    if (T.boss === 'maw') {
      // 關底是巨口的話，多一隻喚屍者
      const w = enc.waves[enc.waves.length - 1];
      enc.waves[enc.waves.length - 1] = Object.assign({}, w, {
        events: w.events.concat([{ t: 9, at: 'door', k: 'necro', n: 1, gap: 1 }]),
      });
    }
  } else {
    enc.final = false; // 地點的 BOSS 不是關底：打贏回地圖
    enc.onClear = () => townFinish(id);
  }
  aBegin(enc);
}
/* 打贏一個戰鬥地點：升一級、拿獎勵、回地圖 */
function townFinish(id) {
  const T = G.town,
    P = TOWN.places[id],
    L = townLevel(id);
  T.lv[id] = townLv(id) + 1;
  townGive(L.reward);
  if (A.hearts < A.maxHearts) A.hearts = Math.min(A.maxHearts, A.hearts + 1);
  T.log = P.name + '（第 ' + T.lv[id] + ' 級）清空了，回 1 心。拿到：' + townRewardText(L.reward) + '。';
  state = 'town';
}
function townNodeAt(mx, my) {
  for (const id in TOWN.places) if (Math.hypot(mx - TOWN.places[id].x, my - TOWN.places[id].y) < 34) return id;
  return null;
}
/* 選擇框裡每個選項的位置 */
function townModalRects() {
  const M = G.town.modal;
  return M.opts.map((o, i) => ({ x: 230, y: 250 + i * 62, w: 500, h: 54, o }));
}
function townClick(mx, my) {
  const T = G.town;
  if (T.modal) {
    for (const r of townModalRects())
      if (inBox(mx, my, r)) {
        if (r.o.off) return sfx.empty();
        T.modal = null;
        sfx.build();
        r.o.act();
        return;
      }
    return;
  }
  if (hitBtn(mx, my, [TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2], 36])) return benchOpen();
  const id = townNodeAt(mx, my);
  if (id) townGo(id);
}
function townDraw() {
  const T = G.town,
    m = G.mouse,
    hov = T.modal ? null : townNodeAt(m.x, m.y);
  rect(0, 0, W, H, '#0a0d14');
  rect(0, 0, W, 64, '#101624');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('逃離小鎮', 24, 40);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#9ab';
  ctx.fillText('剩下的回合', 190, 28);
  for (let i = 0; i < TOWN.turns; i++)
    rect(190 + i * 20, 36, 16, 14, i < T.turns ? (T.turns <= 3 ? '#ff5040' : '#ffd24a') : '#2a2e3a');
  ctx.fillStyle = '#ff8090';
  ctx.fillText('關底：' + TOWN_BOSS[T.boss] + (T.boss === 'maw' ? '＋喚屍者' : ''), 410, 48);
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12';
    heart(560 + k * 20, 30, 7);
  }
  ctx.fillStyle = '#ffd24a';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 560, 54);
  ctx.fillStyle = '#8fb';
  ctx.fillText('槍：' + A.arsenal.map(k => aWbase(k).name).join('、') + (A.buddy ? '　同行者 ✓' : ''), 736, 30);
  ctx.fillStyle = '#9ab';
  ctx.fillText(
    '汽油彈 ' + A.molotov + '　手榴彈 ' + A.grenade + '　閃光 ' + A.flash + '　冰霜 ' + A.frost + '　草藥 ' + A.herb,
    640,
    54,
  );
  ctx.fillStyle = '#556';
  ctx.font = '13px monospace';
  ctx.fillText('不用打（可以一去再去）', 70, 100);
  ctx.fillText('要打一場（每去一次升一級）', 330, 80);
  ctx.fillText('準備好了再來', 715, 200);
  for (const id in TOWN.places) {
    const P = TOWN.places[id],
      fight = P.kind === 'fight',
      fin = P.kind === 'final',
      can = fin || T.turns > 0,
      lv = townLv(id),
      L = fight ? townLevel(id) : null,
      col = fin ? '#c03040' : fight ? '#8a6a3a' : P.kind === 'clinic' ? '#3a6a9a' : '#3a8a6a',
      r = fin ? 34 : 26;
    ctx.fillStyle = can ? col : '#1a1e28';
    ctx.beginPath();
    ctx.arc(P.x, P.y, r, 0, 6.28);
    ctx.fill();
    ctx.strokeStyle = hov === id && can ? '#fff' : can ? '#ffd24a' : '#333a4a';
    ctx.lineWidth = hov === id && can ? 4 : 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(fin ? '出口' : fight ? 'Lv' + (lv + 1) : P.kind === 'clinic' ? '醫' : '店', P.x, P.y + 5);
    ctx.textAlign = 'left';
    ctx.font = '15px monospace';
    ctx.fillStyle = can ? '#dde' : '#667';
    ctx.fillText(P.name, P.x + r + 10, P.y - 4);
    ctx.font = '12px monospace';
    ctx.fillStyle = fin ? '#ff8090' : fight && L.boss ? '#ff8090' : '#9cff7a';
    ctx.fillText(
      fin
        ? '關底 BOSS：' + TOWN_BOSS[T.boss]
        : fight
          ? (L.boss ? 'BOSS ' + TOWN_BOSS[L.boss] + '｜' : '') + townRewardText(L.reward)
          : P.note,
      P.x + r + 10,
      P.y + 14,
    );
  }
  // 下方：說明
  rect(24, H - 60, 600, 44, '#101522');
  ctx.font = '13px monospace';
  ctx.fillStyle = '#cde';
  let tip = T.log;
  if (hov) {
    const P = TOWN.places[hov];
    if (P.kind === 'fight') {
      const L = townLevel(hov);
      tip =
        P.name +
        ' 第 ' +
        (townLv(hov) + 1) +
        ' 級：' +
        (L.boss
          ? '這一級有 BOSS「' + TOWN_BOSS[L.boss] + '」。'
          : '要打一場（' + (L.variant ? ROUTE.variants[L.variant].name : RT[L.enc].name) + '），') +
        '難度 ' +
        townDepth(hov) +
        '/' +
        TOWN.depth[2] +
        '。贏了拿到：' +
        townRewardText(L.reward) +
        '。每去一次升一級。';
    } else if (P.kind === 'final')
      tip = P.name + '：最終關卡，最高難度，關底是' + TOWN_BOSS[T.boss] + '。不花回合，隨時可以去；去了就沒有回頭路。';
    else tip = P.name + '：' + P.note + '。花一個回合，不用打，可以一去再去。';
  }
  wrapText(tip, 32, H - 42, 584, 17);
  benchButton(TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2]);
  if (T.modal) {
    const M = T.modal;
    rect(0, 0, W, H, 'rgba(0,0,8,0.78)');
    rect(200, 150, 560, 110 + M.opts.length * 62, '#141a28');
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2;
    ctx.strokeRect(200, 150, 560, 110 + M.opts.length * 62);
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(M.title, 222, 184);
    ctx.fillStyle = '#cde';
    ctx.font = '13px monospace';
    wrapText(M.text, 222, 208, 516, 18);
    for (const r of townModalRects()) {
      const h = inBox(m.x, m.y, r) && !r.o.off;
      rect(r.x, r.y, r.w, r.h, h ? '#222c44' : '#181e2c');
      ctx.strokeStyle = r.o.off ? '#333a4a' : h ? '#ffd24a' : '#667';
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = r.o.off ? '#566' : '#fff';
      ctx.font = '16px monospace';
      ctx.fillText(r.o.label, r.x + 14, r.y + (r.o.sub ? 22 : 32));
      ctx.fillStyle = r.o.off ? '#455' : '#9cff7a';
      ctx.font = '12px monospace';
      ctx.fillText(r.o.sub || '', r.x + 14, r.y + 42);
    }
  }
}
