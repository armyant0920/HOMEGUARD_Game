'use strict';
/* 「逃離小鎮」模式：固定的小鎮地圖（data/town.js），在步數用完前拿到鑰匙、走到一個出口並打贏那裡的 BOSS。
   地圖狀態 G.town={at 所在地點, steps 剩幾步, done{地點:true}, keys{鑰匙:true}, seen{事件:true}, modal 正在問玩家的選擇, log, lost}。
   戰鬥沿用撤離路線的遭遇產生器（routeEnc）；這個檔只管地圖、移動、獎勵、路上的事件。 */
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
    '一張固定的小鎮地圖。每個地點打贏後二選一拿東西；有些地點拖太久會變（被洗劫、被攻陷、漲價）。',
    '總共 10 步，每走一步怪都更強。三個出口都鎖著：要先去別的地點拿到鑰匙，再打贏守在那裡的 BOSS。',
    '出口：火車站（蟲巢）、醫院頂樓（巨口與喚屍者）、下水道（巢母，全黑）。路上還會遇到突發狀況。',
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
    keys: {},
    seen: {},
    modal: null,
    lost: false,
    log: '點相鄰的地點移動。出口都鎖著：把滑鼠移到出口上看缺什麼、在哪裡。有些地點拖太久會變。',
  };
  G.town.done[TOWN.start] = true;
  TL.start('town', {});
  state = 'town';
}
const townUsed = () => TOWN.steps - G.town.steps; // 已經走了幾步
/* 一個地點現在的樣子：時間到了而且還沒去過，就套上它變化後的設定 */
function townPlace(id) {
  const P = TOWN.places[id];
  return P.late && !G.town.done[id] && townUsed() >= P.late.step ? Object.assign({}, P, P.late, { changed: true }) : P;
}
/* 這個出口還缺哪些東西；某樣東西在哪個地點 */
const townMissing = P => (P.needs || []).filter(k => !G.town.keys[k]);
const townKeyAt = k => Object.values(TOWN.places).find(p => p.key === k).name;
/* 現在的危險程度（遭遇的深度） */
const townDepth = () => Math.min(TOWN.depth[2], Math.round(TOWN.depth[0] + townUsed() * TOWN.depth[1]));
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
  if (R.weapon) out.push(aWbase(R.weapon).name);
  for (const k in N) if (R[k]) out.push(N[k] + ' ×' + R[k]);
  if (R.heal) out.push('回 ' + R.heal + ' 心');
  if (R.maxHp) out.push('心的上限 +' + R.maxHp);
  return out.join('、');
}
function townGive(R) {
  if (R.weapon) aApplyPerk(R.weapon);
  if (R.scrap) A.scrap += R.scrap;
  for (let i = 0; i < (R.ammo || 0); i++) aGiveAmmo();
  for (const k of ['molotov', 'grenade', 'flash', 'frost', 'herb']) if (R[k]) A[k] = Math.min(AR[k].max, A[k] + R[k]);
  for (let i = 0; i < (R.part || 0); i++) aGivePart();
  if (R.maxHp) ((A.maxHearts += R.maxHp), (A.hearts += R.maxHp));
  if (R.heal) A.hearts = Math.min(A.maxHearts, A.hearts + R.heal);
}
/* 問玩家一個選擇：opts＝[{label, sub, act}]。選了之後才會繼續 */
function townAsk(title, text, opts) {
  G.town.modal = { title, text, opts };
  state = 'town';
}
/* 走到相鄰的地點（花一步）。路上可能遇到事件 */
function townGo(id) {
  const T = G.town,
    P = townPlace(id);
  if (T.lost || T.modal || T.steps <= 0 || TOWN.places[T.at].links.indexOf(id) < 0) return;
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
  if (!townRoadEvent(id)) townArrive(id);
}
/* 路上的突發狀況。回傳 true＝正在問玩家，選完才會抵達 */
function townRoadEvent(id) {
  const T = G.town,
    go = () => townArrive(id),
    list = ['survivor', 'car', 'horde', 'cache'].filter(
      k => !T.seen[k] && !(k === 'horde' && T.steps < 2) && !(k === 'cache' && T.steps < 2),
    );
  if (TOWN.places[id].kind === 'exit' || !list.length || Math.random() >= TOWN.events.chance) return false;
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
      { label: '清掉牠們', sub: '打一場短的 · 拿到子彈 ×2、零件 ×8、一個插件', act: () => townSideFight(id) },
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
      { label: '躲起來等', sub: '多花 1 步', act: () => (T.steps--, (T.log = '等了很久，牠們才走完。'), go()) },
    ]);
  else
    townAsk('翻倒的補給車', '東西散了一地，要翻一陣子才找得到能用的。', [
      {
        label: '停下來翻',
        sub: '多花 1 步 · 零件 ×12、一個插件、手榴彈 ×1',
        act: () => (T.steps--, townGive({ scrap: 12, part: 1, grenade: 1 }), (T.log = '翻到不少東西。'), go()),
      },
      { label: '趕路', sub: '', act: go },
    ]);
  return true;
}
/* 路上多打的一場（被圍住的車） */
function townSideFight(id) {
  const P = TOWN.places[id],
    enc = routeEnc(
      { type: 'defend', variant: null, loc: TOWN.places[G.town.at].stage || P.stage, dark: false, done: false },
      Math.max(1, townDepth() - 1),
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
/* 抵達一個地點：商店、休息、或打一場 */
function townArrive(id) {
  const T = G.town,
    P = townPlace(id);
  state = 'town';
  if (T.done[id] || P.kind === 'empty') {
    if (P.kind === 'empty') ((T.done[id] = true), (T.log = P.name + '已經' + P.text + '，什麼都沒剩。'));
    else T.log = '回到' + P.name + '（這裡已經沒有東西了）。';
    return townCheck();
  }
  if (P.kind === 'shop') {
    T.log = P.name + '：買賣東西。' + (P.changed ? '（' + P.text + '）' : '');
    A.priceMul = P.priceMul || 1;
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
/* 打贏一個地點：拿鑰匙、二選一的獎勵，回地圖 */
function townFinish(id) {
  const T = G.town,
    P = townPlace(id);
  T.done[id] = true;
  if (P.key) T.keys[P.key] = true;
  if (A.hearts < A.maxHearts) A.hearts = Math.min(A.maxHearts, A.hearts + 1);
  const head = P.name + '清空了（回 1 心）。' + (P.key ? '拿到【' + TOWN.keys[P.key] + '】。' : '');
  T.log = head;
  state = 'town';
  if (P.picks && P.picks.length)
    townAsk(
      P.name + '：只帶得走一樣',
      head,
      P.picks.map(R => ({
        label: R.name,
        sub: townRewardText(R),
        act: () => (townGive(R), (T.log = head + '帶走了' + R.name + '：' + townRewardText(R) + '。'), townCheck()),
      })),
    );
  else townCheck();
}
/* 步數用完又不在出口：沒逃出去 */
function townCheck() {
  const T = G.town;
  if (T.steps > 0 || T.lost || T.modal) return;
  T.lost = true;
  T.log = '天亮前沒能逃出去…';
  TL.ev('end', { result: 'dead', why: 'steps' });
  sfx.lose();
}
function townNodeAt(mx, my) {
  for (const id in TOWN.places) if (Math.hypot(mx - TOWN.places[id].x, my - TOWN.places[id].y) < 30) return id;
  return null;
}
/* 選擇框裡每個選項的位置 */
function townModalRects() {
  const M = G.town.modal;
  return M.opts.map((o, i) => ({ x: 230, y: 250 + i * 62, w: 500, h: 54, o }));
}
function townClick(mx, my) {
  const T = G.town;
  if (T.lost) return goTitle();
  if (T.modal) {
    for (const r of townModalRects())
      if (inBox(mx, my, r)) {
        if (r.o.off) return sfx.empty();
        T.modal = null;
        sfx.build();
        r.o.act();
        townCheck();
        return;
      }
    return;
  }
  if (hitBtn(mx, my, [TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2], 36])) return benchOpen();
  const id = townNodeAt(mx, my);
  if (id && id !== T.at) townGo(id);
}
function townDraw() {
  const T = G.town,
    m = G.mouse,
    here = TOWN.places[T.at],
    hov = T.modal ? null : townNodeAt(m.x, m.y);
  rect(0, 0, W, H, '#0a0d14');
  rect(0, 0, W, 64, '#101624');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('逃離小鎮', 24, 40);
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
  ctx.fillText('槍：' + A.arsenal.map(k => aWbase(k).name).join('、') + (A.buddy ? '　同行者 ✓' : ''), 716, 30);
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
    const P = townPlace(id),
      L = TOWN.places[id].late,
      cur = id === T.at,
      can = here.links.indexOf(id) >= 0 && T.steps > 0 && !T.lost,
      done = (T.done[id] && P.kind !== 'shop') || P.kind === 'empty',
      col = { exit: '#c03040', shop: '#3a8a6a', camp: '#3a6a9a', start: '#666', empty: '#333' }[P.kind] || '#8a6a3a';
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
    ctx.fillText(cur ? '你' : done ? '✓' : { exit: '出口', shop: '店', camp: '休' }[P.kind] || '！', P.x, P.y + 6);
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
        : done
          ? ''
          : P.kind === 'shop'
            ? '買賣'
            : P.kind === 'camp'
              ? '回 ' + P.heal + ' 心'
              : (P.key ? '【' + TOWN.keys[P.key] + '】' : '') + '二選一',
      P.x,
      P.y + 42,
    );
    // 拖太久會變的地點：倒數
    if (L && !T.done[id]) {
      ctx.fillStyle = P.changed ? '#ff8040' : '#c8a060';
      ctx.fillText(P.changed ? L.text : '再 ' + (L.step - townUsed()) + ' 步：' + L.text, P.x, P.y + 56);
    }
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
            : T.done[hov] || P.kind === 'empty'
              ? '已經沒有東西了，路過不用打。'
              : '要打一場（' +
                (P.variant ? ROUTE.variants[P.variant].name : RT[P.enc].name) +
                '）。' +
                (P.key ? '一定拿到【' + TOWN.keys[P.key] + '】；' : '') +
                '另外二選一：' +
                P.picks.map(R => townRewardText(R)).join(' ／ ') +
                '。') +
      (can ? '' : '　（不相鄰，走不到）');
  }
  wrapText(tip, 32, H - 42, 584, 17);
  benchButton(TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2]);
  // 選擇框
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
