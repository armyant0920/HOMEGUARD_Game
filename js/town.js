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
  ui: Object.assign({}, ROUTE_HOOKS.ui, {
    shopHide: ['herb'], // 草藥只在診所買
    winTitle: '逃出小鎮',
    best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次',
  }),
});
registerMode({
  id: 'town',
  order: 4,
  label: '逃離小鎮 · 十回合',
  rulesToggle: true,
  lines: [
    '十個回合，每回合去小鎮上任何一個地點。開局四把基礎槍都有；商店街賣特殊槍，避難所回血、訓練能力。',
    '戰鬥地點每去一次升一級，第三次是那裡的 BOSS：打倒牠會拿到一個買不到的能力，那裡也清空了。',
    '最後搭火車離開：BOSS 還沒打倒的地點各是一站，要把牠打下車才會開車；最後一站是列車長。',
  ],
  start: () => townStart(),
  best: () => '逃出小鎮 ' + (META.townWins || 0) + ' 次',
});
SCREENS.town = { draw: () => townDraw(), click: (x, y) => townClick(x, y), music: 'map' };
const TOWN_BENCH = [W - 324, H - 52, 300];
const TOWN_HOME = [W - 324, H - 96, 300, 36]; // 「回家」（只有借用小鎮的模式才有）
const TOWN_BOSS = { maw: '巨口', hive: '巢母', nest: '蟲巢', tanker: '油罐', conductor: '列車長', surgeon: '怪醫' };
function townStart() {
  aNewRun('town', Object.assign({}, TOWN_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  aStartGuns(); // 四把基礎槍都帶著；特殊槍在商店街買
  G.town = {
    turns: TOWN.turns,
    lv: {},
    seen: {},
    modal: null,
    at: null, // 現在在哪個地點（null＝剛進鎮）
    log: '每回合去一個地點。打倒各地點的 BOSS 會拿到能力，而且火車會少停一站。準備好了再去火車站。',
  };
  TL.start('town', {});
  state = 'town';
}
const townUsed = () => (G.town.used ? G.town.used() : TOWN.turns - G.town.turns); // 別的模式借用小鎮時，自己說「算過了幾個回合」
/* 開始一場戰鬥／戰鬥打完回到地圖：別的模式借用小鎮時，可以在前後換上自己的掛勾（G.town.begin / after） */
const townBegin = enc => (G.town.begin ? G.town.begin(enc) : aBegin(enc));
const townAfter = () => G.town.after && G.town.after();
const townLv = id => G.town.lv[id] || 0; // 這個戰鬥地點去過幾次
/* 這個戰鬥地點下一次去是哪一級的內容 */
const townLevel = id => {
  const L = TOWN.places[id].levels;
  return L[Math.min(L.length - 1, townLv(id))];
};
/* 下一次去的難度（遭遇的深度） */
const townDepth = id =>
  Math.min(AR.depthCap - 1, Math.round(TOWN.depth[0] + townLv(id) * TOWN.depth[1] + townUsed() * TOWN.turnDepth));
/* 火車實際會停的站（最多 train.max 站） */
const townStops = () => townStations().slice(0, TOWN.train.max);
/* 這個地點的 BOSS 已經打倒了（不能再去） */
const townCleared = id => {
  const L = TOWN.places[id].levels,
    bi = L ? L.findIndex(x => x.boss) : -1;
  return bi >= 0 && townLv(id) > bi;
};
/* 火車要停哪幾站：BOSS 還沒打倒的戰鬥地點 */
const townStations = () =>
  Object.keys(TOWN.places).filter(id => {
    const L = TOWN.places[id].levels,
      bi = L ? L.findIndex(x => x.boss) : -1;
    return bi >= 0 && townLv(id) <= bi;
  });
/* 獎勵寫成一句話 */
function townRewardText(R) {
  const N = { scrap: '零件', ammo: '子彈', part: '插件' },
    out = [];
  for (const k of ['scrap', 'ammo'].concat(AR.itemOrder, ['part'])) if (R[k]) out.push((N[k] || aItemCfg(k).name) + ' ×' + R[k]);
  if (R.heal) out.push('回 ' + R.heal + ' 心');
  if (R.maxHp) out.push('心的上限 +' + R.maxHp);
  return out.join('、');
}
function townGive(R) {
  if (R.scrap) A.scrap += R.scrap;
  for (let i = 0; i < (R.ammo || 0); i++) aGiveAmmo();
  for (const k of AR.itemOrder) if (R[k]) aItemAdd(k, R[k]);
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
function townGo(id, sure) {
  const T = G.town,
    P = TOWN.places[id];
  if (T.modal) return;
  if (P.kind === 'final' && T.lock && T.lock()) {
    T.log = T.lock(); // 還不能走
    return sfx.empty();
  }
  if (P.kind === 'final' && !sure) {
    // 關底沒有回頭路：先問一次
    const guns = A.arsenal.length;
    return townAsk(
      '前往' + P.name + '？',
      '搭上列車就不能回來了。' +
        (townStops().length
          ? '中途要停 ' +
            townStops().length +
            ' 站（' +
            townStops()
              .map(k => TOWN.places[k].name)
              .join('、') +
            '）：每一站那裡的 BOSS 會上車（只有一半的血），把牠打下車才會開車，打下去就拿到牠的能力。'
          : '每個地點的 BOSS 你都打倒了：中途不停。') +
        '最後一站是列車長。' +
        (T.turns > 0 ? '你還有 ' + T.turns + ' 個回合可以準備' + (guns < 2 ? '，而且身上只有手槍。' : '。') : ''),
      [
        { label: '出發', sub: '槍 ' + guns + ' 把 · ' + A.hearts + '/' + A.maxHearts + ' 心', act: () => townGo(id, true) },
        { label: '再準備一下', sub: '', act: () => {} },
      ],
    );
  }
  if (T.block && T.block(id)) {
    T.log = T.block(id); // 借用小鎮的模式說這個地點現在不能去
    return sfx.empty();
  }
  if (townCleared(id)) {
    T.log = P.name + '已經清空了，沒有東西可以打。';
    return sfx.empty();
  }
  if (P.kind !== 'final') {
    if (T.turns <= 0) {
      T.log = '回合用完了，只能去' + TOWN.places.final.name + '。';
      return sfx.empty();
    }
    T.turns--;
    if (T.spent) T.spent();
  }
  T.at = id;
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
        sub: A.herb > 0 ? '草藥 -1 · 接下來兩場他拿釘槍幫你：釘住靠近的怪、有怪貼臉時推開' : '你沒有草藥',
        off: A.herb <= 0,
        act: () => (
          A.herb--,
          A.buddy && A.buddy.fights === undefined ? 0 : (A.buddy = { t: 2, fights: 2 }),
          (T.log = '他會陪你打接下來兩場。'),
          go()
        ),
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
    townAfter();
    townGive({ ammo: 2, scrap: 8, part: 1 });
    G.town.log = '清掉了。後車廂裡有子彈、零件和一個插件。';
    state = 'town';
    townArrive(id);
  };
  townBegin(enc);
}
/* 抵達：商店、槍械行、診所、打一場，或最終關卡 */
function townArrive(id) {
  const T = G.town,
    P = TOWN.places[id];
  state = 'town';
  if (P.kind === 'guns') {
    T.log = P.name + '：買賣東西。';
    shopRoll(true);
    shopOpen();
    return;
  }
  if (P.kind === 'haven') {
    if (A.hearts < A.maxHearts) ((A.hearts = A.maxHearts), sfx.pickup(), (T.log = P.name + '：包紮好了，血回滿。'));
    T.jabbed = false; // 這次來還沒打過強心針
    return townHaven();
  }
  if (P.kind === 'casino') return casOpen();
  if (P.kind === 'final') return townTrain(townStops(), 0);
  const L = townLevel(id),
    nd = {
      type: L.enc === 'boss' ? 'boss' : L.enc,
      variant: L.variant || null,
      loc: P.stage,
      dark: false,
      done: false,
      tier: Math.min(4, townLv(id) + 2), // 特色怪的行為隨地點的等級解鎖；跳過沒有特殊行為的第 1 級
    },
    enc = routeEnc(nd, townDepth(id), L.boss);
  enc.final = false; // 地點的 BOSS 不是關底：打贏回地圖
  enc.onClear = () => townFinish(id, A.obj && A.obj.failed);
  townBegin(enc);
}
/* 避難所的選單：草藥、強心針、三種能力。買完會回到選單，按離開才走 */
function townHaven() {
  const T = G.town,
    HV = TOWN.haven,
    sc = Math.floor(A.scrap),
    jab = HV.maxHp + (T.jabs || 0) * HV.maxHpGrow,
    pct = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%',
    opts = [
      {
        label: '買草藥',
        sub:
          A.herb >= AR.herb.max
            ? '帶不下了（' + A.herb + '/' + AR.herb.max + '）'
            : HV.herb + ' 零件 · 現在有 ' + A.herb + '/' + AR.herb.max,
        off: sc < HV.herb || A.herb >= AR.herb.max,
        act: () => ((A.scrap -= HV.herb), A.herb++, sfx.pickup(), townHaven()),
      },
      {
        label: '強心針',
        sub: T.jabbed ? '這次已經打過了，下次來再打' : jab + ' 零件 · 心的上限 +1（每打一次貴 ' + HV.maxHpGrow + '）',
        off: T.jabbed || sc < jab,
        act: () => (
          (A.scrap -= jab),
          A.maxHearts++,
          A.hearts++,
          (T.jabs = (T.jabs || 0) + 1),
          (T.jabbed = true),
          sfx.pickup(),
          townHaven()
        ),
      },
    ];
  for (const k in AR.skills) {
    const S = AR.skills[k],
      lv = A.skill[k] || 0,
      c = S.cost[lv];
    opts.push({
      label: '訓練：' + S.name + ' ' + lv + '/' + S.cost.length,
      sub:
        c === undefined
          ? '已經滿了（' + S.text + ' ' + pct(lv * S.step) + '）'
          : c + ' 零件 · ' + S.text + ' ' + pct((lv + 1) * S.step),
      off: c === undefined || sc < c,
      act: () => ((A.scrap -= c), (A.skill[k] = lv + 1), sfx.build(), TL.ev('skill', { k, lv: lv + 1 }), townHaven()),
    });
  }
  opts.push({ label: '離開', sub: '', act: () => {} });
  townAsk(TOWN.places.shop.name, '血已經回滿了（' + A.hearts + '/' + A.maxHearts + '）。零件 ' + sc + '。', opts);
}
/* 關底：搭上列車。stations＝還要停的站（地點的 id），i＝現在第幾站；全部過完是列車長 */
function townTrain(stations, i) {
  const stage = TOWN.places.final.stage;
  if (i >= stations.length) {
    const enc = routeEnc(
      { type: 'boss', variant: null, loc: stage, dark: false, done: false, tier: 4 },
      AR.depthCap,
      'conductor',
    );
    townBegin(enc);
    A.banner = '終點站';
    A.bannerSub = '列車長在最後一節車廂';
    A.bannerT = 2.6;
    return;
  }
  const P = TOWN.places[stations[i]],
    L = P.levels.find(x => x.boss),
    boss = L.boss,
    enc = routeEnc({ type: 'defend', variant: null, loc: stage, dark: false, done: false, tier: 4 }, AR.depthCap - 1, null);
  enc.waves = [aBossWave(boss) || AR.waves[AR.waves.length - 1]]; // 這一站上車的是那個地點的 BOSS；把牠打下車才會開車
  enc.bossHpMul = TOWN.train.bossHp;
  enc.final = false;
  enc.onClear = () => {
    if (L.boon && !A.boon[L.boon]) (bGive(L.boon), (G.town.trainBoon = AR.boons[L.boon].name + '：' + AR.boons[L.boon].text)); // 在鎮上沒拿的能力，這裡補拿
    townTrain(stations, i + 1);
    if (G.town.trainBoon) ((A.bannerSub = '拿到能力「' + G.town.trainBoon + '」'), (G.town.trainBoon = null));
  };
  TL.ev('station', { k: stations[i], i: i + 1, of: stations.length, boss });
  townBegin(enc);
  if (boss === 'tanker') {
    // 油罐離開加油站就少了牠要的東西：把灑水口和兩處火一起帶上車
    A.props.push(aMkProp('sprinkler', -0.5, 0.06));
    for (const u of [-0.75, 0.75]) A.fires.push({ u, z: 0.14, t: 99999 });
  }
  A.banner = '第 ' + (i + 1) + '／' + stations.length + ' 站：' + P.name;
  A.bannerSub = TOWN_BOSS[boss] + '上車了 — 把牠打下車才會開車（牠只有一半的血），打下去就拿到牠的能力';
  A.bannerT = 3.4;
}
/* 打贏一個戰鬥地點：升一級、拿獎勵、回地圖 */
function townFinish(id, failed) {
  const T = G.town,
    P = TOWN.places[id],
    L = townLevel(id),
    failedNow = failed;
  townAfter();
  state = 'town';
  if (failedNow) return void (T.log = P.name + '：時間到，沒來得及清完。沒有獎勵，這個地點也沒有升級。');
  T.lv[id] = townLv(id) + 1;
  townGive(L.reward);
  if (L.boon) bGive(L.boon); // BOSS 的能力
  if (A.hearts < A.maxHearts) A.hearts = Math.min(A.maxHearts, A.hearts + 1);
  T.log =
    P.name +
    '（第 ' +
    T.lv[id] +
    ' 級）清空了，回 1 心。拿到：' +
    townRewardText(L.reward) +
    (L.boon ? '，以及能力「' + AR.boons[L.boon].name + '」：' + AR.boons[L.boon].text + '。火車少停一站' : '') +
    '。';
  if (T.onFinish) T.onFinish(id);
  state = 'town';
}
function townNodeAt(mx, my) {
  for (const id in TOWN.places)
    if (Math.abs(mx - TOWN.places[id].x) < 52 && my > TOWN.places[id].y - 44 && my < TOWN.places[id].y + 58) return id;
  return null;
}
function townClick(mx, my) {
  const T = G.town;
  if (T.modal) {
    const o = modalClick(T.modal, mx, my);
    if (o) {
      T.modal = null;
      sfx.build();
      o.act();
    }
    return;
  }
  if (hitBtn(mx, my, [TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2], 36])) return benchOpen();
  if (T.home && hitBtn(mx, my, TOWN_HOME)) return (sfx.toggle(), T.home());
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
  ctx.fillText(T.title || '逃離小鎮', 24, 40);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#9ab';
  ctx.fillText(T.turnsLabel || '剩下的回合', 190, 28);
  for (let i = 0; i < (T.max || TOWN.turns); i++)
    rect(190 + i * 20, 36, 16, 14, i < T.turns ? (T.turns <= 3 && !T.max ? '#ff5040' : '#ffd24a') : '#2a2e3a');
  ctx.fillStyle = '#ff8090';
  ctx.fillText('列車還要停 ' + townStops().length + ' 站', 410, 48);
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12';
    heart(560 + k * 20, 30, 7);
  }
  ctx.fillStyle = '#ffd24a';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 560, 54);
  ctx.fillStyle = '#8fb';
  ctx.fillText(
    '槍：' +
      A.arsenal.map(k => aWbase(k).name).join('、') +
      (A.buddy ? '　同伴' + (A.buddy.fights === undefined ? '（永久）' : ' 還陪 ' + Math.max(0, A.buddy.fights) + ' 場') : ''),
    736,
    30,
  );
  ctx.fillStyle = '#9ab';
  ctx.fillText(
    '汽油彈 ' + A.molotov + '　手榴彈 ' + A.grenade + '　閃光 ' + A.flash + '　冰霜 ' + A.frost + '　草藥 ' + A.herb,
    640,
    54,
  );
  // 地圖：底圖＋每個地點的名牌
  const KC = { haven: '#6ab0ff', guns: '#5ad0a0', casino: '#c080ff', fight: '#ffb040', final: '#ff4050' },
    at = T.at ? TOWN.places[T.at] : { x: 40, y: 270 }, // 你現在在哪（開局在鎮的西邊）
    me = { x: at.x - (T.at ? 58 : 0), y: at.y + 22 };
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(townMapGet(), 0, 34, 480, 204, 0, 68, 960, 408);
  const fog = ctx.createRadialGradient(480, 272, 200, 480, 272, 560);
  fog.addColorStop(0, 'rgba(6,8,14,0)');
  fog.addColorStop(1, 'rgba(6,8,14,0.85)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 68, W, 408);
  if (hov && (TOWN.places[hov].kind === 'final' || T.turns > 0)) {
    // 要走的路：一串腳印
    const P = TOWN.places[hov],
      n = Math.floor(Math.hypot(P.x - me.x, P.y - me.y) / 14);
    for (let i = 1; i < n; i++)
      rect(
        me.x + ((P.x - me.x) * i) / n - 2,
        me.y + ((P.y - me.y) * i) / n - 2,
        4,
        4,
        (i + Math.floor((performance.now() / 1000) * 6)) % 3 ? '#8a8a70' : '#ffe08a',
      );
  }
  for (const id in TOWN.places) {
    const P = TOWN.places[id],
      fight = P.kind === 'fight',
      fin = P.kind === 'final',
      done = townCleared(id),
      can = (fin || T.turns > 0) && !done,
      L = fight ? townLevel(id) : null,
      col = can ? KC[P.kind] : '#445',
      h = hov === id && can,
      tw = Math.max(64, P.name.length * 16 + 18);
    if (!can) rect(P.x - 50, P.y - 34, 100, 66, 'rgba(6,8,14,0.6)');
    if (h) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -(performance.now() / 1000) * 20;
      ctx.strokeRect(P.x - (fin ? 82 : 50), P.y - (fin ? 54 : 34), fin ? 186 : 100, fin ? 96 : 68);
      ctx.setLineDash([]);
    }
    rect(P.x - tw / 2, P.y + 34, tw, 22, h ? '#1c2438' : 'rgba(8,10,16,0.9)');
    ctx.strokeStyle = col;
    ctx.lineWidth = h ? 3 : 2;
    ctx.strokeRect(P.x - tw / 2, P.y + 34, tw, 22);
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = can ? '#fff' : '#778';
    ctx.fillText(P.name, P.x, P.y + 50);
    if (fight || fin) {
      // 等級牌：BOSS 那一級是紅的
      const red = !done && (fin || L.boss),
        s = done ? '已清空' : fin ? '關底' : 'Lv' + (townLv(id) + 1) + (L.boss ? ' 王' : '');
      rect(P.x + 22, P.y - 40, s.length * (done ? 13 : 9) + 14, 18, done ? '#1c3a24' : red ? '#a01828' : '#7a5a20');
      ctx.strokeStyle = done ? '#9cff7a' : red ? '#ff8090' : '#ffd24a';
      ctx.lineWidth = 1;
      ctx.strokeRect(P.x + 22, P.y - 40, s.length * (done ? 13 : 9) + 14, 18);
      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(s, P.x + 29, P.y - 27);
    }
    ctx.textAlign = 'left';
  }
  // 你：一個小人
  const bob = Math.floor((performance.now() / 1000) * 3) % 2;
  rect(me.x - 5, me.y - 15 - bob, 10, 16, '#06070b');
  rect(me.x - 3, me.y - 13 - bob, 6, 5, '#e8c8a0');
  rect(me.x - 4, me.y - 8 - bob, 8, 8, '#3a6aa8');
  rect(me.x - 4, me.y, 3, 3, '#06070b');
  rect(me.x + 1, me.y, 3, 3, '#06070b');
  ctx.font = '12px monospace';
  for (const [k, s, x] of [
    ['shop', '不用打，可以一去再去', 24],
    ['fight', '要打一場，每去一次升一級', 214],
    ['final', '關底，隨時可以去', 428],
  ]) {
    rect(x, 456, 10, 10, KC[k]);
    ctx.fillStyle = '#9ab';
    ctx.fillText(s, x + 16, 466);
  }
  // 下方：說明
  rect(24, H - 60, 600, 44, '#101522');
  ctx.font = '13px monospace';
  ctx.fillStyle = '#cde';
  let tip = T.log;
  if (hov) {
    const P = TOWN.places[hov];
    if (townCleared(hov)) tip = P.name + '：BOSS 已經打倒，這裡清空了。火車不會在這一站停。';
    else if (P.kind === 'fight') {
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
        AR.depthCap +
        '。贏了拿到：' +
        townRewardText(L.reward) +
        (L.boon ? '，還有能力「' + AR.boons[L.boon].name + '」（' + AR.boons[L.boon].text + '）' : '') +
        '。每去一次升一級。';
    } else if (P.kind === 'final' && T.lock && T.lock()) tip = P.name + '：' + T.lock();
    else if (P.kind === 'final')
      tip =
        P.name +
        '：搭上列車離開。BOSS 還沒打倒的地點各是一站（現在 ' +
        townStations().length +
        ' 站），最後是列車長。不花回合，隨時可以去；去了就沒有回頭路。';
    else tip = P.name + '：' + P.note + '。花一個回合，不用打，可以一去再去。';
    if (T.hint) tip += T.hint(hov);
  }
  wrapText(tip, 32, H - 42, 584, 17);
  benchButton(TOWN_BENCH[0], TOWN_BENCH[1], TOWN_BENCH[2]);
  if (T.home) btn(TOWN_HOME, '◀ 回家', true);
  if (T.modal) modalDraw(T.modal);
}
