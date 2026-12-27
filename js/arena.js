'use strict';
/* 群戰戰鬥核心：街機式的房間群戰，「群戰」模式與「撤離路線」的戰鬥節點共用。
   怪物是有真實位置的個體：u＝左右(-1..1)、z＝遠近(0 在後牆入口 .. 1 貼臉)，會互相推擠、被擊退、被轟飛。
   畫面以 480×270 繪製後放大（js/arena_draw.js）。狀態放在 A：玩家相關的欄位（心、武器、強化、零件）跨遭遇保留，
   其餘在每次 aBegin(enc) 重設。enc＝{waves, stage, type, final, elite, onClear}。 */
let A = null;
const aPick = list => list[(Math.random() * list.length) | 0];
const aMouse = () => ({ x: G.mouse.x / 2, y: G.mouse.y / 2 });
const aAlive = () => A.mons.filter(m => m.st !== 'dead');
const aFoes = () => A.mons.filter(m => m.st !== 'dead' && !m.M.part); // 不含巢母的身體部位
/* 武器的基本數值（套用規則的覆寫，不含這一局的強化） */
function aWbase(k) {
  const o = A && A.rules && A.rules.weapons && A.rules.weapons[k],
    b = o ? Object.assign({}, AR.weapons[k], o) : AR.weapons[k],
    c = A && A.wup && A.wup[k] && A.wup[k].carry; // 「攜彈」升級：備彈上限變多
  return c && b.reserve > 0
    ? Object.assign({}, b, { reserve: Math.round(b.reserve * (1 + c * AR.mods.upgrades.carry.step)) })
    : b;
}
/* 投擲物的傷害倍率：跟著怪的血量一起成長，後期才不會變得沒感覺 */
function aThrowMul() {
  const hp = (A.rules && A.rules.hpMul) || 1;
  return Math.pow(hp, AR.throwables.throwPow) * (A.enc.hpMul || 1) * (1 + Math.max(0, A.wave) * (A.enc.waveHp || 0));
}
/* 投擲物的範圍倍率：丟得越近（z 越大）範圍越大 */
const aThrowR = z => lerp(AR.throwables.near[0], AR.throwables.near[1], clamp(z, 0, 1));
const aMaxAlive = () => (A.rules && A.rules.maxAlive) || AR.maxAlive;
function aWdef(k) {
  const w = Object.assign({}, aWbase(k || A.weapon));
  w.pierce = w.pierce || 0;
  w.poiseMul = 1;
  // 這把槍自己買的升級
  const U = A.wup[k || A.weapon],
    UP = AR.mods.upgrades;
  w.dmg *= 1 + U.dmg * UP.dmg.step;
  w.mag *= 1 + U.mag * UP.mag.step;
  w.reload *= 1 + U.reload * UP.reload.step;
  // 裝在這把槍上的插件
  const M = A.wmods[k || A.weapon];
  for (const slot in M) {
    const fx = M[slot] && AR.mods.parts[M[slot]].fx;
    if (!fx) continue;
    if (fx.dmg) w.dmg *= fx.dmg;
    if (fx.mag) w.mag *= fx.mag;
    if (fx.reload) w.reload *= fx.reload;
    if (fx.rate) w.rate *= fx.rate;
    if (fx.knock) w.knock *= fx.knock;
    if (fx.poise) w.poiseMul *= fx.poise;
    if (fx.pierce) w.pierce += fx.pierce;
    if (fx.burst) w.burst = fx.burst;
    if (fx.spread && w.radius) w.radius *= fx.spread;
    if (fx.pellets && w.pellets) w.pellets += fx.pellets;
    if (fx.far && w.near) w.near = [w.near[0] * fx.far, w.near[1]];
  }
  w.mag = Math.ceil(w.mag * A.mod.mag);
  w.reload *= A.mod.reload;
  w.dmg *= A.mod.dmg;
  w.crit += A.mod.crit;
  return w;
}

/* ---------------- 一局 / 一場遭遇 ---------------- */
/* 開始新的一局。hooks＝這個模式的掛勾（都可省略）：
     update(dt)            每幀，在戰鬥更新之前
     pointerDown(b, x, y)  滑鼠按下；回傳 true 表示已處理
     onPropDead(p)         場上的物件被打壞時
     worldItems(list)      往 list 加要跟怪物一起依遠近排序畫的東西 { k: z, draw() }
     autoReload()          回傳 true 時，收著的槍會自己裝填（守家：小孩在身邊）
     onRetreat(m)          潛伏者逃出這個房間時；回傳 true 表示模式自己安排牠去哪（守家：躲到別的方向）
     keyDown(e, k) / keyUp(k) / release()   按鍵；release＝放開所有按住的東西（暫停、失焦時）
     drawEntrances() / drawWorld()   畫在低解析度場景上（入口上的木板、砲塔…）
     drawHud()             畫在原解析度的介面上
     lootOptions(opts)     往 opts 加這個模式特有的補給 [種類, 權重]
     lootTake(kind)        撿到特有補給時套用效果，回傳要顯示的文字
     onEnd(win)            一局結束時記錄最佳成績
     summary()             暫停選單上那一行摘要
     ui：{ stageInTitle 上方顯示地點名, showScrap 顯示零件, actionX 下方操作提示的 x, winTitle, best() 結束畫面的最佳紀錄 } */
function aNewRun(mode, hooks) {
  if (!ASPR.shambler) PX.buildMonsters();
  const ws = {};
  for (const k of AR.weaponOrder) ws[k] = { mag: aWbase(k).mag, reserve: aWbase(k).reserve };
  A = {
    mode,
    hooks: hooks || {},
    rules: (hooks && hooks.rules) || null, // 慢節奏之類的整套規則（data 的 heavy）；null＝一般
    ui: Object.assign({ winTitle: '守住了' }, hooks && hooks.ui),
    room: null,
    phase: 'idle',
    t: 0,
    hearts: AR.hearts,
    maxHearts: AR.hearts,
    score: 0,
    scrap: 0,
    combo: 0,
    comboT: 0,
    bestCombo: 0,
    kills: 0,
    cleared: 0,
    weapon: 'pistol',
    owned: ['pistol'], // 帶在身上的槍（最多三把）
    arsenal: ['pistol'], // 擁有的槍（可以超過三把，在改裝畫面選要帶哪些）
    ws,
    mod: { mag: 1, reload: 1, dmg: 1, crit: 0, holster: false },
    spots: [], // 這一幀額外的光源 { x, y, r }（模式每幀填，畫完就清掉）
    grab: null, // 被「抓人」菁英抓住時：{ m, t 剩餘秒數 }
    fireCd: 0,
    reloading: 0,
    reloadDur: 0,
    heat: 0,
    molotov: AR.molotov.start,
    decoy: AR.decoy.start,
    mine: AR.mine.start,
    trap: AR.trap.start,
    screenBlood: [], // 濺到畫面上的血
    grenade: AR.grenade.start,
    flash: AR.flash.start,
    frost: AR.frost.start,
    herb: AR.herb.start,
    lightT: 0, // 閃光彈把場景照亮還剩幾秒
    wmods: Object.fromEntries(AR.weaponOrder.map(k => [k, { barrel: null, mag: null, mech: null }])), // 每把槍裝的插件
    wup: Object.fromEntries(AR.weaponOrder.map(k => [k, { dmg: 0, mag: 0, reload: 0, carry: 0 }])), // 每把槍各自買的升級等級
    partsBag: [], // 還沒裝上去的插件
    burstLeft: 0,
    order: AR.weaponOrder.slice(), // 槍的排列順序（1、2、3 鍵）
    stolen: [], // 被竊賊捲走、還沒拿回來的槍
    rootT: 0, // 被蛛網黏住還剩幾秒
    drag: null, // 正在從面板拖出來的道具 { k }
    burstT: 0,
    kits: AR.deploy.start, // 攜帶式砲塔
    trickleT: 0,
    corpses: [],
    bombs: [],
    shoveCd: 0,
    shoveCdMax: AR.shove.cd,
    shoveMul: 1,
    hold: false,
    mons: [],
    projs: [],
    parts: [],
    fx: [],
    fires: [],
    texts: [],
    props: [],
    queue: [],
    nid: 0,
    enc: null,
    obj: null,
    hive: null,
    shake: 0,
    muzzle: 0,
    hurtFlash: 0,
    hitstop: 0,
    recoil: 0,
    darkK: 0,
    darkTarget: 0,
    acid: 0,
    banner: '',
    bannerSub: '',
    twist: null, // 這一波的異變（data 的 twists.kinds）
    bannerT: 0,
    perks: null,
    endT: 0,
    ent: {},
  };
  G.mode = mode;
  const R = A.rules;
  aSetScale(R && R.scale ? R.scale[0] : 0.45, R && R.scale ? R.scale[1] : 1.8);
  for (const k of AR.weaponOrder) ((A.ws[k].mag = aWbase(k).mag), (A.ws[k].reserve = aWbase(k).reserve));
  if (R && R.startWeapons) A.owned = R.startWeapons.slice();
  A.arsenal = A.owned.slice();
}
function aHook(name, a, b, c) {
  const f = A && A.hooks[name];
  return f ? f(a, b, c) : undefined;
}
/* 放開所有按住的東西（暫停、回標題、視窗失焦時） */
function aRelease() {
  if (!A) return;
  A.hold = false;
  A.useKey = false;
  A.drag = null;
  aHook('release');
}

/* ---------------- 房間 ----------------
   一個房間＝一個場景裡會留下來的所有東西。戰鬥核心永遠只更新「目前所在的房間」，
   它的內容以 A.mons、A.props… 的形式直接掛在 A 上（ROOM_FIELDS 列出的欄位）。
   只有一個房間的模式不用管這些；守家有三間，換房時 aRoomLeave() 再 aRoomEnter(另一間)。 */
const ROOM_FIELDS = [
  'mons',
  'props',
  'projs',
  'fires',
  'parts',
  'birds',
  'breaks',
  'ent',
  'hive',
  'queue',
  'corpses',
  'bombs',
  'oils',
  'gadgets',
  'drops',
];
function aRoomNew(stageId) {
  const S = AR.stages[stageId],
    ent = {},
    decals = document.createElement('canvas');
  decals.width = LW;
  decals.height = LH;
  for (const e of S.ents) {
    const seal = ENT_TYPES[e.type].sealed;
    ent[e.id] = { open: 0, bang: 0, broken: false, sealed: !!seal, sealT: seal ? rand(seal.after[0], seal.after[1]) : 0 };
  }
  return {
    stageId,
    decals, // 血跡、彈孔、焦痕
    mons: [],
    props: (S.props || []).map(p => aMkProp(p[0], p[1], p[2])),
    projs: [],
    fires: [],
    parts: [],
    birds: [],
    breaks: aStageBreaks(S),
    ent,
    hive: null,
    queue: [],
    corpses: [], // 地上的屍體 { u, z }：啃屍者會去吃，火會燒掉
    bombs: [], // 丟出去還沒爆的手榴彈 { u, z, t }
    oils: [], // 地上的油 { u, z, t }
    gadgets: [], // 放在地上的道具：誘餌、地雷、捕獸夾 { k, u, z }
    drops: [], // 怪掉在地上、快要爆的手榴彈
  };
}
function aRoomLeave() {
  const room = A.room;
  if (!room) return;
  for (const k of ROOM_FIELDS) room[k] = A[k]; // 有些欄位在戰鬥中會被整個換掉（例如過濾後的新陣列）
  aDecalsSave(room.decals);
}
function aRoomEnter(room) {
  for (const k of ROOM_FIELDS) A[k] = room[k];
  A.room = room;
  A.fx = [];
  A.texts = [];
  A.stageId = room.stageId;
  A.stage = AR.stages[room.stageId];
  aDrawEnterRoom(room);
}
function aBegin(enc) {
  A.enc = enc;
  A.wreck = null;
  A.phase = 'wave';
  A.wave = -1;
  A.waveT = 0;
  A.endT = 0;
  A.perks = null;
  A.reloading = 0;
  A.fireCd = 0.3;
  A.hold = false;
  A.acid = 0;
  A.reinfT = 6;
  A.fleeAll = false;
  A.birdT = rand(5, 9);
  aRoomEnter(aRoomNew(AR.stages[enc.stage] ? enc.stage : 'house'));
  A.endless = enc.endless || null;
  A.endlessT = 2;
  A.obj = null;
  if (enc.type === 'search') {
    A.obj = { kind: 'search', need: 3, found: 0 };
    for (const [u, z] of [
      [-0.62, 0.56],
      [0.1, 0.3],
      [0.66, 0.62],
    ])
      A.props.push(aMkProp('crate', u + rand(-0.06, 0.06), z));
  } else if (enc.type === 'guard') {
    const g = aMkProp('gen', 0.02, 0.5);
    A.props.push(g);
    A.obj = { kind: 'guard', gen: g, failed: false };
  } else if (enc.type === 'survive') {
    A.obj = { kind: 'survive', t: enc.time, done: false };
  } else if (enc.type === 'breakout') {
    const door = A.stage.ents.find(e => e.type === 'door'),
      x = aMkProp('exit', aEntPos(door).u, 0.015);
    x.x = door.x; // 木板釘在這扇門上
    x.entId = door.id;
    A.props.push(x);
    A.obj = { kind: 'breakout', exit: x, done: false };
  } else if (enc.type === 'hunt') {
    A.obj = { kind: 'hunt', leader: null, t: AR.goals.hunt.appear, done: false };
  }
  for (const w of A.owned) {
    const d = aWdef(w);
    A.ws[w].mag = d.mag;
  }
  state = 'arena';
  aNextWave();
}
/* 群戰模式：一個房間、6 波加 BOSS */
const ARENA_HOOKS = {
  onEnd(win) {
    if (A.score > (META.bestArena || 0)) META.bestArena = A.score;
    if (win) META.arenaWins = (META.arenaWins || 0) + 1;
  },
  summary: () => '群戰 · 分數 ' + A.score,
  ui: { best: () => '最佳分數 ' + (META.bestArena || 0) },
};
registerMode({
  id: 'arena',
  order: 3,
  label: '群戰 · 三個場景',
  rulesToggle: true, // 標題畫面可以切換難度（一般＝怪少而硬｜簡單＝成群雜魚）
  lines: ['一個房間、6 波加 BOSS。怪物成群湧入，會被擊退、撞成一團、轟碎。', '每清完一波三選一。', '最後一波隨機是巨口或巢母。'],
  start: () => arenaStart(),
  best: () => '群戰 ' + (META.bestArena || 0) + ' 分',
});
function arenaStart() {
  aNewRun('arena', Object.assign({}, ARENA_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  const waves = AR.waves.slice(),
    bossKind = aPick(['maw', 'hive', 'nest']),
    bw = { hive: AR.hiveWave, nest: AR.nestWave, tanker: AR.tankerWave, conductor: AR.conductorWave }[bossKind];
  if (bw) waves[waves.length - 1] = bw;
  TL.start('arena', { hearts: A.hearts, boss: bossKind });
  // 一局經過幾個不同的場景
  const pool = Object.keys(AR.stages).filter(id => !AR.stages[id].reserved),
    stageSeq = [];
  while (stageSeq.length < AR.arenaScenes && pool.length) stageSeq.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  const forced = new URLSearchParams(location.search).get('stage'); // 編輯器的「試玩這個場景」
  if (AR.stages[forced]) ((stageSeq.length = 0), stageSeq.push(forced));
  aBegin({
    waves,
    stage: stageSeq[0],
    stageSeq,
    type: 'arena',
    final: true,
    perksBetween: true,
    twists: AR.twists.chance.arena,
    events: AR.events.chance.arena,
    waveHp: AR.scaling.waveHp,
  });
}
function aMkProp(kind, u, z) {
  const P = AR.props[kind];
  return { kind, P, u, z, hp: P.hp, maxHp: P.hp, dead: false, flash: 0, occ: null, boomT: 0 };
}
function aNextWave() {
  A.wave++;
  const W = A.enc.waves[A.wave];
  A.waveT = 0;
  // 換場景：enc.stageSeq 有列的話，每 2 波退到下一個地點（要在排出怪清單之前換，清單是跟著房間的）
  const seq = A.enc.stageSeq,
    nextId = seq ? seq[Math.min(seq.length - 1, A.wave >> 1)] : A.stageId,
    moved = nextId !== A.stageId;
  if (moved) aRoomEnter(aRoomNew(nextId));
  A.queue = [];
  const cm = (A.rules && A.rules.countMul) || 1; // 慢節奏規則：每一批的數量變少、間隔拉開
  for (const e of W.events) {
    const n = e.k === 'boss' ? e.n : Math.max(1, Math.round(e.n * cm));
    for (let i = 0; i < n; i++) A.queue.push({ t: e.t + (i * e.gap) / Math.sqrt(cm), at: e.at, k: e.k });
  }
  A.queue.sort((a, b) => a.t - b.t);
  // 波次異變
  const TW = AR.twists,
    chance = A.enc.twists || 0;
  A.twist = !W.boss && A.wave >= 2 && Math.random() < chance ? aPick(Object.keys(TW.kinds)) : null;
  A.banner = W.name;
  A.bannerSub =
    (moved ? '退到：' + A.stage.name : '') +
    (A.twist ? (moved ? '　·　' : '') + '異變「' + TW.kinds[A.twist].name + '」' + TW.kinds[A.twist].desc : '');
  A.bannerT = A.bannerSub ? 3.2 : 2.4;
  A.darkTarget = Math.max(A.stage.dark || 0, W.fx === 'dark' || A.twist === 'blackout' ? 1 : 0);
  aReturnStolen(); // 上一波被搶走沒拿回來的槍：還你
  // 這一波會不會有突發事件
  A.evt =
    !W.boss && Math.random() < (A.enc.events || 0)
      ? { k: aPick(Object.keys(AR.events.kinds)), t: rand(AR.events.at[0], AR.events.at[1]) }
      : null;
  A.phase = 'wave';
  if (W.fx === 'shatter') A.shatterT = 1.2;
  if (W.hive) aHiveStart();
  if (A.wave > 0)
    for (const k of AR.weaponOrder) {
      const w = aWbase(k),
        s = A.ws[k];
      if (w.reserve > 0)
        s.reserve = Math.min(
          w.reserve,
          s.reserve + Math.ceil(w.reserve * (A.rules && A.rules.refill != null ? A.rules.refill : 0.35)),
        );
    } // 每波補一些備彈
  TL.ev('enc', { wave: A.wave, name: W.name, stage: A.stageId, type: A.enc.type, twist: A.twist || undefined });
  sfx.wave();
}
function aShatter(at) {
  const E = A.ent[at];
  if (!E || E.broken) return;
  E.broken = true;
  E.open = 1;
  const R = aEntRect(aStageEnt(A.stage, at)),
    p = { x: R.x + R.w / 2 };
  sfx.breach();
  for (let i = 0; i < 26; i++)
    A.parts.push({
      x: p.x + rand(-26, 26),
      y: rand(60, 110),
      vx: rand(-60, 60),
      vy: rand(-70, 10),
      g: 320,
      floorY: rand(150, 176),
      life: rand(0.6, 1.2),
      t: 0,
      c: Math.random() < 0.5 ? '#bfe0ff' : '#7fa8d8',
      s: Math.random() < 0.4 ? 2 : 1,
    });
}
/* 這個場景沒有的入口就換一個最接近的 */
/* 波次表寫的出怪位置（入口 id 或角色名）→ 這個場景實際的入口 id */
/* 封住的入口被撞開（加油站：一輛車撞破牆），之後怪可以從這裡進來 */
/* 關卡中途的突發事件 */
function aLevelEvent(k) {
  const E = AR.events.kinds[k];
  A.banner = E.name;
  A.bannerSub = E.sub;
  A.bannerT = 2.2;
  TL.ev('event', { k });
  if (k === 'crash') {
    const door = A.stage.ents.find(e => e.type === 'door'),
      R = aEntRect(door),
      cx = R.x + R.w / 2,
      u = aEntPos(door).u;
    A.ent[door.id].open = 1;
    A.wreck = { x: cx, y: R.y + R.h, w: Math.max(40, R.w * 1.2), t: 0 }; // 卡在門口的車頭
    A.shake = Math.max(A.shake, 1.6);
    sfx.boom();
    aDebris(cx, R.y + R.h * 0.5, 40, FLOOR0 + 6, ['#5a4a3a', '#8a7a66', '#2a2620', '#c8ccd8']);
    A.fx.push({ kind: 'flash', t: 0, life: 0.25 }); // 車頭燈閃一下
    for (const m of A.mons)
      if (m.st !== 'dead' && !m.M.part && m.z < 0.25 && Math.abs(m.u - u) < 0.35)
        aHit(m, 8 * aThrowMul(), { w: 'barrel', knock: 0.25, stun: 0.8, raw: true });
    for (let i = 0; i < E.n; i++) A.queue.push({ t: A.waveT + 0.5 + i * E.gap, at: door.id, k: aPick(E.kinds) });
    A.queue.sort((x, y) => x.t - y.t);
  } else if (k === 'flank') {
    sfx.breach();
    A.shake = Math.max(A.shake, 0.8);
    for (let i = 0; i < E.n; i++) {
      const m = aSpawn(aPick(E.kinds), 'door');
      m.elite = null;
      m.u = m.tu = (i % 2 ? 1 : -1) * rand(0.82, 0.95); // 左右兩側
      m.z = rand(0.5, 0.68);
      m.st = 'hurt'; // 先踉蹌一下再撲過來
      m.t = 0.5 + i * 0.15;
      const q = aProj(m.u, m.z);
      aDebris(q.x, q.y - 20, 10, q.y, ['#5a4a3a', '#8a7a66', '#2a2620']);
    }
  } else if (k === 'spiders') {
    sfx.scream();
    for (let i = 0; i < E.n; i++) {
      const m = aSpawn(E.kind, 'door');
      m.elite = null;
      m.u = m.tu = rand(-0.75, 0.75);
      m.z = rand(E.z[0], E.z[1]);
      m.softT = E.stun;
      m.st = 'cfall'; // 從天花板掉下來
      m.soft = true; // 自己跳下來的，不會摔傷
      m.c0 = m.z * 0.9;
      m.c = m.c0;
      m.air = -i * 0.22; // 一隻接一隻
      m.hf = i % 2;
    }
  }
}
function aCrashOpen(id) {
  const E = A.ent[id],
    R = aEntRect(aStageEnt(A.stage, id)),
    cx = R.x + R.w / 2;
  E.sealed = false;
  E.open = 1;
  A.shake = Math.max(A.shake, 1.3);
  sfx.boom();
  aDebris(cx, R.y + R.h * 0.5, 34, FLOOR0 + 6, ['#5a4a3a', '#8a7a66', '#2a2620']);
  A.banner = '一輛車撞破了牆！';
  A.bannerSub = '那裡多了一個入口';
  A.bannerT = 2;
  // 撞進來的地方附近的怪被撞飛
  const u = (cx - 240) / 150;
  for (const m of A.mons)
    if (m.st !== 'dead' && !m.M.part && m.z < 0.2 && Math.abs(m.u - u) < 0.3)
      aHit(m, 8, { w: 'barrel', knock: 0.2, stun: 0.6, raw: true });
  // 車後面跟著一群：從破口湧進來
  const C = AR.crashRush;
  for (let i = 0; i < C.n; i++) A.queue.push({ t: A.waveT + 0.6 + i * C.gap, at: id, k: aPick(C.kinds) });
  A.queue.sort((x, y) => x.t - y.t);
  TL.ev('crash', { at: id });
}
function aResolveEnt(at, kind) {
  if (kind === 'boss') return A.stage.ents.find(e => e.type === 'door').id; // BOSS 只走正門
  const sealed = A.obj && A.obj.kind === 'breakout'; // 突圍：門被封死，怪從別處來
  return aStagePickEnt(A.stage, at, e => A.ent[e.id].sealed || (sealed && e.type === 'door')).id;
}
function aSpawn(kind, at) {
  at = aResolveEnt(at, kind);
  const E = A.ent[at];
  E.open = 1;
  E.bang = Math.max(E.bang, 0.3);
  if (aStageEnt(A.stage, at).type === 'window') aShatter(at);
  const m = aMkMon(kind, at);
  A.mons.push(m);
  if (m.elite) aText(aPos(m).x, 60, '菁英：' + AR.elite.affixes[m.elite], '#ffd24a', true);
  TL.ev('spawn', { k: kind, at });
  sfxAtA(m, 'alert');
  return m;
}
/* 造一隻從入口 at 出現的怪（不放進場上）。stage 省略＝目前的場景；守家替不在場的房間造怪時會指定 */
function aMkMon(kind, at, stage) {
  // 竊賊：你只有一把槍、或場上已經有一隻的時候不出，換成衝刺者
  if (AR.monsters[kind].thief && (A.owned.length < 2 || A.thiefN > 0)) kind = 'runner';
  const M = AR.monsters[kind],
    big = kind === 'boss' || !!M.nest,
    E = aStageEnt(stage || A.stage, at),
    T = ENT_TYPES[E.type],
    pos = aEntPos(E),
    t0 = big ? 1.2 : T.t;
  const m = {
    id: A.nid++,
    kind,
    M,
    at,
    u: pos.u + rand(-0.04, 0.04),
    z: pos.z,
    ein: T.enter || null, // 出現的方式：null 從後牆走出來｜rise｜fall｜side
    sill: T.sill || 0,
    tu: big ? 0 : rand(-0.62, 0.62),
    hp: M.hp,
    maxHp: M.hp,
    st: 'enter',
    t: t0,
    t0,
    anim: rand(0, 1),
    vz: 0,
    flash: 0,
    slow: 0,
    burn: 0,
    poise: 0,
    hf: 0,
    zig: rand(0, 6.28),
    air: 0,
    c: 0,
    leg: 0, // 腳、手累積受到的傷害（慢節奏規則）
    arm: 0,
    crippled: false,
    maimed: false,
    lurker: false,
    retreats: 0,
    ambush: Math.random() < (M.ambush || 0), // 會不會先躲到掩體後面（衝刺者）
    frozen: 0,
    leapt: !!T.enter, // 從房間中間冒出來的怪已經很近了，不再飛撲
    charged: false,
    spitT: M.spitEvery ? rand(1.2, 2.4) : 0,
    cyc: 0,
    phase2: false,
    elite: null,
    tg: null,
    cover: null,
    spdMul: 1,
  };
  // 菁英：菁英節點機率高；其他場合從第 3 波起偶爾出現
  const eliteChance = A.enc.elite ? AR.elite.chance : A.wave >= 2 || A.enc.eliteBase ? AR.elite.base : 0; // eliteBase：沒有波次的模式（守家）用它開啟
  if (!M.part && !big && Math.random() < eliteChance) {
    const ks = Object.keys(AR.elite.affixes).filter(k => k !== 'shade' || A.ui.lights); // 暗影只在有燈光系統的模式出現
    m.elite = ks[(Math.random() * ks.length) | 0];
    m.hp = m.maxHp = M.hp * AR.elite.hpMul;
    if (m.elite === 'frenzy') m.spdMul = 1.5;
    if (m.elite === 'shade') m.hp = m.maxHp = m.maxHp * AR.elite.shade.hpMul;
    if (m.elite === 'eater') m.spdMul = AR.elite.eater.spd;
    m.scrT = 2.5; // 尖叫者：多久後叫第一次
  }
  if (A.twist === 'frenzy' && !M.part && !big) m.spdMul *= AR.twists.kinds.frenzy.spd;
  const RU = A.rules;
  if (RU && !M.part && !big) {
    // 慢節奏規則：怪更硬更慢；部分怪種是潛伏者
    m.hp = m.maxHp = m.hp * ((RU.hp && RU.hp[kind]) || RU.hpMul || 1);
  }
  if (!M.part && !big) {
    m.hp = m.maxHp = m.hp * (A.enc.hpMul || 1) * (1 + Math.max(0, A.wave) * (A.enc.waveHp || 0)); // 隨進度變硬
    m.hvT = rand(AR.heavyHit.every[0], AR.heavyHit.every[1]) * 0.6; // 多久後第一次蓄力重擊（巨怪與菁英才會）
  }
  if (RU && !M.part && !big) {
    m.spdMul *= (RU.spd && RU.spd[kind]) || RU.spdMul || 1;
    if (RU.lurk && RU.lurk.indexOf(kind) >= 0) ((m.lurker = true), (m.ambush = true));
  }
  m.spd0 = m.spdMul; // 不含黑暗加成的速度倍率
  if (kind === 'climber') {
    if (E.type === 'window') {
      m.st = 'wallup';
      m.t = m.t0 = 0.9;
    }
    m.tu = rand(-0.7, 0.7);
  }
  if (
    A.obj &&
    A.obj.kind === 'guard' &&
    !A.obj.gen.dead &&
    (kind === 'shambler' || kind === 'runner' || kind === 'crawler') &&
    Math.random() < 0.45
  ) {
    m.tg = A.obj.gen;
    m.tu = m.tg.u + rand(-0.14, 0.14);
  }
  if (M.thief) {
    A.thiefN = (A.thiefN || 0) + 1;
    m.tu = rand(-0.6, 0.6);
    m.retryT = 0.5;
  }
  if (M.necro) {
    m.castT = AR.necro.every * 0.25; // 一進場很快就先叫一批
    m.fleeHp = m.hp - m.maxHp * AR.necro.fleeAt;
  }
  if (M.nest) {
    // 蟲巢：直接長在定點，不會動
    m.size = AR.nest.size;
    m.st = 'walk';
    m.z = AR.nest.z;
    m.u = m.tu = clamp(m.u, -0.3, 0.3);
    m.bugT = 0;
    m.diveT = 3;
  }
  return m;
}
function aSpawnPart(kind, u, z) {
  const M = AR.monsters[kind],
    m = {
      id: A.nid++,
      kind,
      M,
      at: 'door',
      u,
      z,
      tu: u,
      hp: M.hp,
      maxHp: M.hp,
      st: kind === 'core' ? 'walk' : 'enter',
      t: 0.5,
      t0: 0.5,
      anim: rand(0, 1),
      vz: 0,
      flash: 0,
      slow: 0,
      burn: 0,
      poise: 0,
      hf: 0,
      air: 0,
      c: 0,
      g: 0,
      elite: null,
      spdMul: 1,
    };
  if (kind === 'tentacle') m.swayT = rand(2.2, 3.6);
  A.mons.push(m);
  return m;
}
/* 依怪物的左右位置決定聲道 */
function sfxAtA(m, name) {
  SND.pan = clamp((m.u || 0) * 0.8, -1, 1);
  SND.vol = clamp(0.55 + (m.z || 0) * 0.5, 0.4, 1);
  sfx[name]();
  SND.pan = 0;
  SND.vol = 1;
}

/* ---------------- 傷害 ---------------- */
function aText(x, y, text, c, big) {
  A.texts.push({ x, y, text, c: c || '#fff', t: 0, life: 0.7, big });
}
function aBlood(x, y, n, floorY, spread) {
  n = Math.round(n * AR.gore.blood);
  for (let i = 0; i < n; i++)
    A.parts.push({
      x,
      y,
      vx: rand(-70, 70) * (spread || 1),
      vy: rand(-110, -10) * (spread || 1),
      g: 380,
      floorY: floorY + rand(-2, 3),
      life: rand(0.4, 0.9),
      t: 0,
      c: Math.random() < 0.7 ? '#b01018' : '#6a0a10',
      s: Math.random() < 0.3 ? 2 : 1,
      blood: true,
    });
}
function aDebris(x, y, n, floorY, cols) {
  for (let i = 0; i < n; i++)
    A.parts.push({
      x: x + rand(-12, 12),
      y: y + rand(-8, 4),
      vx: rand(-120, 120),
      vy: rand(-170, -30),
      g: 420,
      floorY: floorY + rand(-3, 6),
      life: rand(0.6, 1.2),
      t: 0,
      c: cols[(Math.random() * cols.length) | 0],
      s: Math.random() < 0.5 ? 3 : 2,
      bounce: 1,
    });
}
function aPlayerHurt(n, by) {
  if (A.phase !== 'wave') return;
  if (A.t < (A.graceUntil || 0)) return; // 剛被打到的一瞬間不會再被打（避免同一秒連扣好幾下）
  A.graceUntil = A.t + AR.hurtGrace;
  A.hearts -= n;
  A.hurtFlash = 1;
  A.shake = Math.max(A.shake, 1);
  A.combo = 0;
  sfx.hurt();
  TL.ev('hurt', { n, by });
  if (A.hearts <= 0 && A.herb > 0) {
    // 身上有草藥：倒下的那一刻自動吃掉，撿回一條命
    A.herb--;
    A.hearts = AR.herb.auto; // 來不及自己吃：只撿回一點點
    A.hitstop = 0.3;
    aText(240, 140, '草藥救了你一命（自己按 N 吃回得比較多）', '#9cff7a', true);
    sfx.pickup();
    TL.ev('herb', { auto: 1 });
  }
  if (A.hearts <= 0) {
    A.hearts = 0;
    A.phase = 'dead';
    A.endT = 0;
    TL.ev('end', { result: 'dead', wave: A.wave, score: A.score, cleared: A.cleared });
    sfx.lose();
    aHook('onEnd', false);
    saveMeta();
  }
}
function aKill(m, o) {
  const p = aProj(m.u, m.z);
  if (m.loot) aLootBack(m, p.x, p.y - 40 * p.s); // 竊賊死了：槍掉回來
  if (m.M.thief) A.thiefN = Math.max(0, (A.thiefN || 0) - 1);
  if (m.st === 'ceil' || m.st === 'wallup') {
    m.z = clamp(m.c * 0.9, 0, 0.85);
  }
  m.st = 'dead';
  m.t = 0;
  m.vz *= 0.5;
  A.kills++;
  A.combo++;
  A.comboT = 2.6;
  A.bestCombo = Math.max(A.bestCombo, A.combo);
  const el = m.elite ? AR.elite.scrapMul : 1,
    sc = Math.round(m.M.score * el * (1 + Math.min(A.combo, 20) * 0.1));
  A.score += sc * (A.twist === 'frenzy' ? AR.twists.kinds.frenzy.score : 1);
  A.scrap += (m.M.scrap || 0) * el * (A.ui.scrapMul || 1);
  aText(p.x, p.y - m.M.h * p.s - 4, '+' + sc, '#ffd24a');
  m.gib = !!(o && o.gib) && !m.M.part;
  A.hitstop = Math.max(A.hitstop, m.gib ? 0.055 : 0.03);
  A.shake = Math.max(A.shake, m.gib ? 0.7 : 0.3);
  const green = AR.gore.green.indexOf(m.kind) >= 0;
  if (m.gib) {
    aGib(m);
    aDecalSplat(p.x, p.y, 26 * p.s, green, m.z < 0.3); // 轟碎：地上一大片，離牆近的話牆上也噴到
  } else {
    aBlood(p.x, p.y - m.M.h * p.s * 0.5, 14, p.y);
    aDecalSplat(p.x, p.y, 12 * p.s, green, false);
    if (!m.M.part && m.kind !== 'boss') {
      A.corpses.push({ u: m.u, z: m.z, k: m.kind, t: 0 }); // 留下一具屍體（k 怪種、t 躺了多久）
      if (A.corpses.length > AR.gore.maxCorpses) A.corpses.shift();
    }
  }
  xKill(m, o, p);
  sfxAtA(m, 'kill');
  TL.ev('kill', { k: m.kind, w: o && o.w, z: +m.z.toFixed(2), gib: m.gib, elite: m.elite || undefined });
  if (m.cover) {
    m.cover.occ = null;
    m.cover = null;
  }
  if (m.M.boom) m.boomT = 0.14;
  if (m.M.nest) for (const p of A.projs) if (p.kind === 'bug') p.dead = true; // 蟲巢死了，飛蟲跟著掉
  if (m.elite && Math.random() < AR.mods.drop) aGivePart(p.x, p.y - m.M.h * p.s - 18); // 菁英怪掉插件
  const drop = A.rules && A.rules.dropChance && !m.M.part && Math.random() < A.rules.dropChance;
  if (drop || m.elite || m.leader || AR.loot.dropKinds.indexOf(m.kind) >= 0) aLoot(p.x, p.y - m.M.h * p.s * 0.6);
  if (m.leader && A.obj && A.obj.kind === 'hunt') aGoalDone('首領倒下，其他的散了');
  if (m.kind === 'tentacle' && A.hive && A.hive.hp > 0) {
    const h = A.hive;
    h.tk++;
    if (!h.manual && h.tk % AR.hive.stunEvery === 0) {
      h.stun = AR.hive.stun;
      A.banner = '牠痛得睜開眼了 — 射眼睛！';
      A.bannerT = 1.8;
      sfx.scream();
      A.shake = 1;
    }
  }
  if (m.kind === 'boss') {
    A.hitstop = 0.2;
    A.shake = 1.6;
    for (const o2 of A.mons) if (o2 !== m && o2.st !== 'dead') aHit(o2, 99, { w: 'boss', gib: true, raw: true });
  }
}
const aFreeCover = () => A.props.find(p => p.P.cover && !p.dead && !p.occ);
/* 滅火器噴開：範圍內的怪結冰 F.t 秒 */
function aFreezeAt(u, z, F) {
  const p = aProj(u, z);
  A.fx.push({ kind: 'pop', x: p.x, y: p.y - 14 * p.s, r: 90 * p.s, t: 0, life: 0.5, c: '#bfe8ff' });
  aDebris(p.x, p.y - 12 * p.s, 26, p.y, ['#e8f6ff', '#bfe8ff', '#8ac8f0']);
  sfx.crack();
  for (const m of A.mons)
    if (
      m.st !== 'dead' &&
      m.kind !== 'boss' &&
      !m.M.nest &&
      !m.M.part &&
      Math.abs(m.u - u) <= F.ru &&
      Math.abs(m.z - z) <= F.rz
    ) {
      m.frozen = F.t;
      if (m.st === 'windup' || m.st === 'lwind' || m.st === 'c_wind' || m.st === 'spit') m.st = 'walk'; // 蓄力被打斷
    }
  aText(p.x, p.y - 30 * p.s, '結冰！', '#bfe8ff', true);
}
function aBoomAt(u, z, B, by, src) {
  const p = aProj(u, z);
  A.fx.push({ kind: 'boom', x: p.x, y: p.y - 20 * p.s, r: 70 * p.s, t: 0, life: 0.35 });
  A.shake = Math.max(A.shake, 1.1);
  A.muzzle = 0.08;
  sfx.boom();
  for (const o of A.mons)
    if (o !== src && o.st !== 'dead' && Math.abs(o.u - u) <= B.ru && Math.abs(o.z - z) <= B.rz)
      aHit(o, B.dmg * aThrowMul(), { w: by, knock: 0.16, stun: 0.6, gib: true, raw: true }); // 所有爆炸（手榴彈、油桶、吊燈、膨脹者）對怪的傷害都跟著怪的血量成長
  for (const q of A.props)
    if (!q.dead && q !== src && Math.abs(q.u - u) <= B.ru && Math.abs(q.z - z) <= B.rz) aHitProp(q, B.dmg * (B.propMul || 1), by);
  if (B.fire) A.fires.push({ u, z, t: B.fire });
  if (B.acid) A.fires.push({ u, z, t: B.acid, acid: true, hurtT: 0.6 }); // 一灘酸液
  if (z >= AR.atkZ - 0.12) {
    // 炸到自己：自己引爆的東西（手榴彈、油桶、吊燈）不會要你的命，最多剩半顆心
    const own = AR.selfBoom.indexOf(by) >= 0,
      n = own ? Math.min(1, A.hearts - 0.5) : 1;
    if (own) aText(240, 150, '太近了，炸到自己！', '#ff8070', true);
    if (n > 0) aPlayerHurt(n, by);
  }
}
function aBoom(m) {
  const p = aProj(m.u, m.z);
  for (let i = 0; i < 24; i++)
    A.parts.push({
      x: p.x,
      y: p.y - 24 * p.s,
      vx: rand(-150, 150),
      vy: rand(-190, -20),
      g: 380,
      floorY: p.y + rand(-3, 4),
      life: rand(0.5, 1),
      t: 0,
      c: ['#bfd48a', '#e0661c', '#b01018'][(Math.random() * 3) | 0],
      s: 2,
      blood: true,
    });
  aBoomAt(m.u, m.z, m.M.boom, m.kind, m);
}
/* 對怪造成傷害。o：{w 武器,crit,knock,stun,gib,slow,hx,hy,raw 無視裝甲} */
/* 慢節奏規則下，一槍打在某個部位的效果：累積硬直值、打腳變慢、打手打斷 */
function aLimbHit(m, dmg, o, LB, hx, hy) {
  const W = LB.poise[o.w] || {},
    KD = (LB.kinds && LB.kinds[m.kind]) || {},
    zone = o.zone || 'torso';
  let add = W.near != null ? lerp(W.far, W.near, o.near || 0) : W[zone] != null ? W[zone] : W.torso || 0;
  if (zone === 'leg') {
    m.leg += dmg;
    m.slow = Math.min(0.8, m.slow + LB.legSlow);
    if (!m.crippled && KD.leg && m.leg >= m.maxHp * LB.legBreak) {
      m.crippled = true;
      m.noCrawl = KD.leg === 'limp'; // 瘸著走，不換成爬的造型
      m.spd0 *= m.noCrawl ? LB.limpSpd : LB.crippleSpd;
      m.leapt = true; // 斷腿的不會再飛撲
      m.charged = true; // 也不能衝鋒
      if (m.cover) ((m.cover.occ = null), (m.cover = null)); // 躲不回掩體
      if (m.st === 'hide' || m.st === 'peek') m.st = 'walk';
      aText(hx, hy - 14, KD.legText, '#7fe0c0', true);
      TL.ev('limb', { k: m.kind, part: 'leg' });
      xLimbOff(m, zone, hx, hy);
      aBlood(hx, hy, 12, aProj(m.u, m.z).y);
    }
  } else if (zone === 'arm') {
    m.arm += dmg;
    if (!m.maimed && KD.arm && m.arm >= m.maxHp * LB.armBreak) {
      m.maimed = true;
      if (m.kind === 'sniper') {
        // 射不出骨刺：離開掩體走過來
        if (m.cover) ((m.cover.occ = null), (m.cover = null));
        if (m.st === 'hide' || m.st === 'peek') m.st = 'walk';
      }
      aText(hx, hy - 14, KD.armText, '#7fe0c0', true);
      TL.ev('limb', { k: m.kind, part: 'arm' });
      xLimbOff(m, zone, hx, hy);
      aBlood(hx, hy, 8, aProj(m.u, m.z).y);
    }
    if (m.st === 'windup') add = 1; // 正要打下來的那隻手被打中：一定打斷
  } else if (zone === 'head' && KD.head) {
    m.headDmg = (m.headDmg || 0) + dmg;
    if (!m.mute && m.headDmg >= m.maxHp * LB.headBreak) {
      m.mute = true; // 頭部的能力廢了（吐酸者吐不出來）
      if (m.st === 'spit') m.st = 'walk';
      aText(hx, hy - 14, KD.headText, '#7fe0c0', true);
      TL.ev('limb', { k: m.kind, part: 'head' });
      xLimbOff(m, zone, hx, hy);
      aBlood(hx, hy, 10, aProj(m.u, m.z).y);
    }
  }
  m.poise += add * (m.lit > 0 ? AR.dark.litPoise : 1) * (o.poiseMul || 1);
  const busy =
    m.st === 'enter' || m.st === 'charge' || m.st === 'drop' || m.st === 'cfall' || m.st === 'leap' || m.st === 'retreat';
  if (m.poise < 1 || busy) return;
  const was = m.st;
  m.poise = 0;
  m.st = 'hurt';
  m.t = LB.staggerT;
  m.hf = (Math.random() * 2) | 0;
  if (was === 'lwind') m.leapt = false;
  if (was === 'windup' || was === 'lwind' || was === 'spit' || was === 'c_wind') {
    aText(hx, hy - 16, '打斷！', '#7fe0c0', true);
    sfx.stagger();
  }
  // 潛伏者被打痛了：逃出去，等一下再回來
  if (m.lurker && m.hp < m.maxHp * A.rules.lurkFlee && m.retreats < A.rules.lurkRetreats) m.wantFlee = true;
}
function aHit(m, dmg, o) {
  if (m.st === 'dead' || m.away) return false;
  o = o || {};
  const q = aPos(m),
    hx = o.hx != null ? o.hx : q.x,
    hy = o.hy != null ? o.hy : q.y - m.M.h * q.s * (q.flip ? -0.5 : 0.55),
    fy = aProj(m.u, m.z).y;
  let knock = o.knock || 0,
    stun = o.stun || 0;
  const LB = A.rules && A.rules.limbs && !o.raw && !m.M.part && m.kind !== 'boss' ? A.rules.limbs : null;
  if (LB) {
    knock *= LB.knock[o.w] != null ? LB.knock[o.w] : 0.3; // 慢節奏：擊退與硬直看武器和部位，不用一般的算法
    stun = 0;
  }
  if (m.hv && !o.raw && (o.zone === m.hv.zone || (m.hv.zone === 'head' && o.crit))) {
    m.hv.got += dmg; // 蓄力時打中亮出來的要害
    if (m.hv.got >= m.hv.need) {
      m.hv = null;
      m.hvT = rand(AR.heavyHit.every[0], AR.heavyHit.every[1]);
      m.st = 'hurt';
      m.t = AR.heavyHit.stagger;
      m.hf = 0;
      aText(hx, hy - 18, '破招！', '#7fe0c0', true);
      sfx.stagger();
      A.shake = Math.max(A.shake, 0.6);
    }
  }
  o.dmg0 = dmg;
  const xm = xHitMul(m, o); // 新怪自己的規則（冰殼、油、盾的耐久）
  if (xm === 0) return false;
  dmg *= xm;
  const EL = AR.elite;
  if (m.cmd && !o.raw) dmg *= EL.commander.dmg; // 指揮官附近的怪比較硬
  const pierces = o.w && AR.weapons[o.w] && aWdef(o.w).pierce > 0;
  if (
    aShielded(m) &&
    !o.raw &&
    !pierces &&
    m.st !== 'attack' &&
    m.st !== 'hurt' &&
    !(m.M.shield && (o.zone === 'leg' || o.crit))
  ) {
    // 防暴盾只擋得住身體：打腳和爆頭照樣有效
    dmg *= EL.shield.block;
    if (Math.random() < 0.4) aText(hx, hy - 14, '盾：等牠出手，或用貫穿、火、爆炸', '#6ab0ff');
    sfx.clang();
  }
  if (m.elite === 'shade' && !(m.lit > 0 || A.lightT > 0)) {
    dmg *= AR.elite.shade.dark;
    if (Math.random() < 0.35) aText(hx, hy - 16, '暗影 — 用光照牠', '#b0a0ff');
  }
  if (m.M.necro && A.mons.some(x => x.raisedBy === m.id && x.st !== 'dead')) {
    dmg *= AR.necro.guardMul; // 牠叫起來的還活著：替牠擋掉大部分傷害
    if (Math.random() < 0.4) aText(hx, hy - 16, '死者護著牠 — 先殺牠叫起來的', '#9cff7a');
  }
  if (m.elite === 'armored' && !o.crit && !o.raw) {
    dmg *= 0.25;
    if (Math.random() < 0.4) aText(hx, hy - 14, '裝甲：打頭', '#9aa4b4');
    sfx.clang();
  }
  if (m.st === 'leap') {
    dmg *= 3;
    knock += 0.2;
    stun = Math.max(stun, 0.6);
    aText(hx, hy - 14, '迎擊！', '#7fe0c0', true);
    A.score += 20;
  }
  if (m.M.part && A.hive && !A.hive.dead) {
    const h = A.hive;
    if (m.kind === 'core') dmg *= h.stun > 0 ? AR.hive.openMul : AR.hive.closedMul;
    if (!h.coreOnly || m.kind === 'core') h.hp -= dmg; // coreOnly＝只有打本體才扣血
    if (m.kind === 'eye' && m.st !== 'windup' && Math.random() < 0.4) aText(hx, hy - 14, '閉著 — 等牠睜開', '#dc8ea0');
    if (m.kind === 'core' && h.stun <= 0 && Math.random() < 0.3) aText(hx, hy - 18, '眼睛閉著 — 先打觸手', '#dc8ea0');
  }
  dmg = xGate(m, dmg); // BOSS 的每個階段一定會打到：一下打不穿門檻
  m.hp -= dmg;
  m.flash = 0.09;
  if (o.slow) m.slow = Math.min(0.72, m.slow + o.slow);
  if (o.pin && !m.M.part) m.rootT = Math.max(m.rootT || 0, o.pin * (xBig(m) ? 0.3 : 1)); // 釘槍：釘在原地
  aBlood(hx, hy, o.crit ? 7 : 3, fy);
  if (!m.M.part && dmg >= 1) {
    // 血濺到地上；偶爾噴到後牆上
    const gr = AR.gore.green.indexOf(m.kind) >= 0;
    if (Math.random() < AR.gore.hitSplat) aDecalSplat(q.x + rand(-10, 10) * q.s, fy + rand(-2, 4), rand(3, 6) * q.s, gr, false);
    if (m.z < 0.35 && Math.random() < AR.gore.wallSplat) aDecalSplat(hx + rand(-14, 14), hy + rand(-10, 6), rand(4, 8), gr, true);
  }
  aText(hx + rand(-4, 4), hy - 6, '' + Math.round(dmg * 10) / 10, o.crit ? '#ffd24a' : '#fff', o.crit);
  const kz = knock * m.M.kb;
  if (kz > 0) m.vz = Math.min(m.vz, -kz * 7);
  if (A.hive && A.hive.hp <= 0 && !A.hive.dead) {
    aHiveDie(o);
    return m.M.part;
  }
  if (m.hp <= 0) {
    aKill(m, o);
    return true;
  }
  if (o.crit) sfx.crit();
  else sfx.hit();
  // 打斷 / 硬直
  if (m.kind === 'boss') {
    if (A.rules && A.rules.limbs && (o.zone === 'leg' || o.zone === 'arm')) {
      // 巨口的腿和手也打得壞
      const part = o.zone,
        need = m.maxHp * AR.maw.limb;
      m[part] = (m[part] || 0) + dmg;
      if (part === 'leg' && !m.crippled && m.leg >= need) {
        m.crippled = true;
        aText(hx, hy - 16, '腿瘸了 — 牠換不了方向', '#7fe0c0', true);
        TL.ev('limb', { k: 'boss', part });
      } else if (part === 'arm' && !m.maimed && m.arm >= need) {
        m.maimed = true;
        aText(hx, hy - 16, '手廢了 — 重砸變慢變弱', '#7fe0c0', true);
        TL.ev('limb', { k: 'boss', part });
      }
    }
    if (m.st === 'b_wind') {
      m.poise += knock * (o.crit ? 2 : 1) + dmg * 0.012;
      if (m.poise >= 0.5) {
        m.st = 'b_stag';
        m.t = 2.2;
        aText(hx, hy - 20, '打斷！', '#7fe0c0', true);
        sfx.stagger();
        A.shake = Math.max(A.shake, 0.8);
      }
    }
  } else if (m.M.part) {
    if (m.kind === 'tentacle' && m.st === 'windup' && (stun >= 0.3 || dmg >= 5)) {
      m.st = 'hurt';
      m.t = 0.5;
      m.hf = (Math.random() * 2) | 0;
      aText(hx, hy - 16, '打斷！', '#7fe0c0', true);
    }
  } else if (m.st === 'c_wind') {
    m.poise += knock + dmg * 0.006;
    if (m.poise >= 0.2) {
      m.st = 'hurt';
      m.t = 1.1;
      m.hf = (Math.random() * 2) | 0;
      m.charged = true;
      aText(hx, hy - 16, '打斷！', '#7fe0c0', true);
      sfx.stagger();
    }
  } else if (m.st === 'ceil' || m.st === 'wallup') {
    m.st = 'cfall';
    m.air = 0;
    m.z = clamp(m.c * 0.9, 0.05, 0.85);
    m.c0 = m.c;
    aText(hx, hy + 10, '摔下來了', '#7fe0c0');
  } // 在牆上/天花板被打中：摔到地上
  else if (m.st === 'hide' || m.st === 'peek') {
    if (m.st === 'peek' && stun > 0) {
      m.st = 'hide';
      m.t = rand(m.M.hide[0], m.M.hide[1]);
    }
  } else if (LB) aLimbHit(m, dmg, o, LB, hx, hy);
  else if (m.st === 'lwind') {
    if (stun > 0 || dmg >= 2) {
      m.st = 'hurt';
      m.t = 0.45;
      m.hf = 0;
      m.leapt = false;
    }
  } // 蓄力時被打中：跳不起來
  else if (stun * m.M.kb >= 0.04 && m.st !== 'enter' && m.st !== 'charge' && m.st !== 'drop' && m.st !== 'cfall') {
    m.st = 'hurt';
    m.t = Math.max(stun * m.M.kb, 0.08);
    m.hf = hx < q.x ? 0 : 1;
    m.air = 0;
  }
  // 骨牌：被轟退的怪會撞到身後的怪
  if (kz > 0.08)
    for (const r of A.mons)
      if (r !== m && r.st !== 'dead' && r.z < m.z && m.z - r.z < kz + 0.06 && Math.abs(r.u - m.u) < 0.17 && r.M.kb > 0) {
        r.vz = Math.min(r.vz, -kz * 3.2 * r.M.kb);
        if (r.st === 'walk' || r.st === 'cool') {
          r.st = 'hurt';
          r.t = 0.28;
          r.hf = (Math.random() * 2) | 0;
        }
      }
  return false;
}
function aHitProp(p, dmg, by) {
  if (p.dead || p.kind === 'gen') return;
  if (xPropHit(p, by)) return; // 有自己規則的機關（壁爐）
  if (p.kind === 'crate' && by !== 'open') return; // 物資箱打不壞，要按住 E 打開
  p.hp -= dmg;
  p.flash = 0.09;
  const q = aProj(p.u, p.z);
  if (p.hp > 0) {
    sfx.hit();
    return;
  }
  p.dead = true;
  TL.ev('prop', { k: p.kind, by });
  if (p.kind === 'exit') {
    aDebris(q.x, q.y - 30, 30, FLOOR0 + 4, ['#4a3626', '#7a5a3c', '#a8845a']);
    sfx.breach();
    A.ent[p.entId].open = 1;
    aGoalDone('出口打開了 — 走！');
  } else if (p.P.cover) {
    aDebris(q.x, q.y - 12 * q.ps, 18, q.y, ['#4a3626', '#7a5a3c', '#a8845a']);
    sfx.crack();
    for (const m of A.mons)
      if (m.cover === p) {
        m.cover = null;
        if (m.st === 'hide' || m.st === 'peek') m.st = 'walk';
      }
  } else if (p.kind === 'barrel') {
    p.boomT = 0.07;
  } else if (p.P.freeze) {
    aFreezeAt(p.u, p.z, p.P.freeze);
  } else if (p.kind === 'lamp') {
    p.boomT = p.fallT = 0.32; // 掉到地上才炸
    sfx.crack();
  } else if (p.kind === 'crate') {
    aDebris(q.x, q.y - 8 * q.ps, 12, q.y, ['#7a5a3c', '#a8845a']);
    A.obj.found++;
    sfx.pickup();
    const r = Math.random();
    let got;
    if (r < 0.4) {
      for (const k of A.owned) {
        const w = aWbase(k);
        if (w.reserve > 0) A.ws[k].reserve = w.reserve;
      }
      got = '彈藥回滿';
    } else if (r < 0.7) {
      A.molotov = Math.min(AR.molotov.max, A.molotov + 1);
      got = '汽油彈 +1';
    } else {
      A.scrap += 5;
      got = '零件 +5';
    }
    aText(q.x, q.y - 30 * q.ps, '物資 ' + A.obj.found + '/' + A.obj.need + '：' + got, '#ffd24a', true);
  } else {
    aDebris(q.x, q.y - 10 * q.ps, 18, q.y, ['#5a5040', '#8a7a5a', '#3a404e']); // 工事被拆掉
    sfx.crack();
  }
  xPropDead(p, q);
  aHook('onPropDead', p);
}
/* ---------------- 位置與判定（畫面像素） ---------------- */
function aFrame(m) {
  const S = ASPR[m.look || m.kind], // look＝同一種怪的另一套造型（例如不同的觸手）
    t = m.t;
  if (m.kind === 'spike' && (m.st === 'walk' || m.st === 'enter')) return S.walk[Math.min(3, Math.floor(m.g * 4))];
  if (m.kind === 'core') {
    if (m.st === 'dead') return S.death[Math.min(4, Math.floor(m.t / 0.25))];
    if (m.flash > 0 && A.hive && A.hive.stun > 0) return S.hurt[0];
    return A.hive && A.hive.stun > 0 ? S.roar[Math.floor(A.t * 4) % 4] : S.walk[Math.floor(A.t * 1.5) % 4];
  }
  if (m.kind === 'eye')
    return m.st === 'windup'
      ? S.attack[Math.min(3, Math.floor((1 - m.t / m.t0) * 4))]
      : m.flash > 0
        ? S.hurt[0]
        : S.walk[Math.floor(A.t * 0.8 + m.id) % 2];
  if (m.kind === 'tentacle' && m.st === 'enter') return S.rise[Math.min(2, Math.floor((1 - m.t / m.t0) * 3))];
  switch (m.st) {
    case 'lwind':
      return S.attack[0];
    case 'windup':
    case 'c_wind':
      return S.attack[t > 0.3 ? 0 : 1];
    case 'attack':
      return S.attack[t > 0.3 ? 2 : 3];
    case 'hurt':
    case 'cfall':
      return S.hurt[m.hf];
    case 'leap':
      return S.leap[m.air > 0.5 ? 1 : 0];
    case 'spit':
      return S.spit[t > 0.42 ? 0 : t > 0.2 ? 1 : 2];
    case 'peek':
      return t < 0.75 && t > 0.45 ? S.attack[1] : S.attack[0];
    case 'dead':
      return S.death[Math.min(4, Math.floor(m.t / 0.11))];
    case 'b_wind':
      return S.windup[t > 0.6 ? 0 : 1];
    case 'b_slam':
      return S.attack[t > 0.35 ? 2 : 3];
    case 'b_roar':
    case 'b_stag':
      return S.roar[Math.floor(A.t * 9) % 4];
    case 'b_throw':
      return S.throw[t > 0.45 ? 0 : 1];
  }
  if (m.crippled && !m.noCrawl && S.crawl) return S.crawl[Math.floor(m.anim * S.crawl.length) % S.crawl.length]; // 斷腿：用爬的
  return S.walk[Math.floor(m.anim * S.walk.length) % S.walk.length];
}
function aCeilPos(m, c) {
  return { x: 240 + m.u * lerp(150, 214, c), y: lerp(CEIL_Y, 4, c), s: lerp(0.5, 1.5, c) };
}
function aPos(m) {
  if (m.kind === 'core') return { x: A.hive ? A.hive.x : 232, y: 138, s: 1 };
  if (m.kind === 'eye') return { x: m.wx, y: m.wy, s: 1.5 }; // 長在牆上的眼睛
  if (m.st === 'wallup') {
    const k = 1 - m.t / m.t0;
    return { x: aProj(m.u, 0).x, y: lerp(112, CEIL_Y + 10, k), s: 0.5 };
  }
  if (m.st === 'ceil') {
    const q = aCeilPos(m, m.c);
    q.flip = true;
    return q;
  }
  if (m.st === 'drop' || m.st === 'cfall') {
    const a = aCeilPos(m, m.c0),
      b = aProj(m.u, m.z),
      k = clamp(m.air, 0, 1);
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k * k), s: lerp(a.s, b.s, k), flip: k < 0.45 };
  }
  const p = aProj(m.u, m.z);
  let oy = 0,
    ox = 0;
  if (m.st === 'enter' && !m.M.part) {
    const k = m.t / m.t0; // 1 → 0
    if (m.ein === 'rise') oy = m.M.h * p.s * k;
    else if (m.ein === 'fall') oy = -(p.y - CEIL_Y) * k * k;
    else if (m.ein === 'side') ox = (m.u < 0 ? -1 : 1) * 46 * k;
    else if (m.sill) oy = m.sill * k;
  }
  if (m.st === 'leap') oy = -Math.sin(m.air * Math.PI) * 44;
  if (m.st === 'hide') oy = m.M.h * p.s * 0.62;
  else if (m.st === 'peek') oy = m.M.h * p.s * 0.62 * clamp((m.t - (m.M.peek - 0.25)) / 0.25, 0, 1);
  return { x: p.x + ox, y: p.y + oy, s: p.s * (m.size || 1) * (m.st === 'attack' && m.t > 0.3 && !m.M.part ? 1.1 : 1) };
}
/* 回傳 null 或 {crit,weak}。px,py＝準心；pad＝額外寬容；pierce＝可打到掩體後面 */
/* 打到身體的哪裡：腳（下面三分之一）、手（身體兩側）、軀幹 */
function aZone(m, q, px, py) {
  if (q.flip) return 'torso';
  const rel = (q.y - py) / (m.M.h * q.s);
  if (rel < 0.36) return 'leg';
  return Math.abs(px - q.x) > m.M.hw * q.s * 0.5 ? 'arm' : 'torso';
}
function aHitTest(m, px, py, pad, pierce) {
  if (m.away) return null; // 逃到場外去了
  if (m.st === 'enter' && m.kind !== 'boss' && !m.M.part) return null; // 還在翻進來的怪打不到，避免守在入口點名
  if (m.st === 'hide' && m.cover && !m.cover.dead && !pierce) return null; // 躲在掩體後面
  const q = aPos(m),
    f = aFrame(m),
    s = q.s,
    d = q.flip ? -1 : 1;
  pad = pad || 0;
  if (m.kind === 'core') {
    const r = Math.hypot(px - q.x, py - (q.y - 36));
    return r <= 24 + pad ? { crit: A.hive.stun > 0, weak: A.hive.stun > 0 } : r <= 44 + pad ? { crit: false } : null;
  }
  if (f.weak && Math.hypot(px - (q.x + f.weak.x * s), py - (q.y + f.weak.y * s)) <= f.weak.r * s + pad)
    return { crit: true, weak: true };
  const openMaw = m.st === 'windup' || m.st === 'c_wind' || m.st === 'attack' || m.st === 'charge';
  if (m.M.armorHead) {
    if (openMaw && Math.abs(px - q.x) <= 14 * s + pad && Math.abs(py - (q.y - 44 * s)) <= 12 * s + pad) return { crit: true };
  } else if (
    f.head &&
    m.kind !== 'boss' &&
    m.kind !== 'spike' &&
    Math.hypot(px - (q.x + f.head.x * s), py - (q.y + d * f.head.y * s)) <= f.head.r * s * 1.05 + pad
  )
    return { crit: true, zone: 'head' };
  const top = d > 0 ? q.y - m.M.h * s : q.y,
    bot = d > 0 ? q.y + 2 : q.y + m.M.h * s;
  const zone = aZone(m, q, px, py);
  if (Math.abs(px - q.x) <= m.M.hw * s + pad && py <= bot + pad && py >= top - pad) return { crit: false, zone };
  // 判定框以外：只要準心壓在造型的不透明像素上就算打中（手臂、爪子、貼臉放大的身體都算）
  const lx = (px - q.x) / s + f.ax,
    ly = q.flip ? f.ay - (py - q.y) / s : (py - q.y) / s + f.ay,
    dd = aPix(f),
    r = Math.max(1, (pad + 2) / s);
  for (const [ox, oy] of [
    [0, 0],
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ]) {
    const x = Math.round(lx + ox),
      y = Math.round(ly + oy);
    if (x >= 0 && y >= 0 && x < f.w && y < f.h && dd[(y * f.w + x) * 4 + 3] > 127) return { crit: false, zone };
  }
  return null;
}
const aPixMap = new Map();
function aPix(f) {
  let d = aPixMap.get(f);
  if (!d) {
    d = f.c.getContext('2d').getImageData(0, 0, f.w, f.h).data;
    aPixMap.set(f, d);
  }
  return d;
}
/* 吊著的物件（油燈）在畫面上的位置；被打掉後往地面掉 */
function aHangPos(p) {
  const q = aProj(p.u, p.z),
    s = 0.5 + q.ps * 0.45,
    top = CEIL_Y + 8 + 18 * s,
    k = p.dead ? 1 - clamp(p.boomT / p.fallT, 0, 1) : 0;
  return { x: q.x, y: lerp(top, q.y - 6, k * k), s, top: 30 };
}
function aPropHit(p, px, py, pad) {
  if (p.kind === 'exit') return Math.abs(px - p.x) <= 27 && py >= 58 && py <= 148;
  if (p.P.hang) {
    const h = aHangPos(p);
    return Math.abs(px - h.x) <= p.P.hw * h.s + 2 + (pad || 0) && Math.abs(py - h.y) <= p.P.h * h.s * 0.6 + 2 + (pad || 0);
  }
  const q = aProj(p.u, p.z);
  return Math.abs(px - q.x) <= p.P.hw * q.ps + (pad || 0) && py <= q.y + 2 && py >= q.y - p.P.h * q.ps - (pad || 0);
}

/* ---------------- 玩家動作 ---------------- */
function aStartReload() {
  const w = aWdef(),
    s = A.ws[A.weapon];
  if (A.reloading > 0 || s.mag >= w.mag || s.reserve === 0) return;
  A.reloading = A.reloadDur = w.reload;
  sfx.reload();
}
function aSwitch(k) {
  if (A.owned.indexOf(k) < 0 || k === A.weapon) return;
  if (A.rootT > 0 && !A.ui.lights) return sfx.empty(); // 被蛛網黏住（沒有「轉身」的模式：不能換槍）
  A.burstLeft = 0;
  A.weapon = k;
  A.reloading = 0;
  A.fireCd = Math.max(A.fireCd, 0.18);
  A.heat = 0;
  sfx.swap();
}
function aDmgFor(m, ht, w, base) {
  const hard =
    m.kind === 'boss' || m.kind === 'brute' || m.M.part || m.M.nest || m.M.necro || m.M.tanker || m.M.conductor || m.elite;
  if (w.heavyMul && hard) base *= w.heavyMul;
  if (w.name === AR.weapons.pistol.name && hard && m.kind !== 'tentacle' && m.kind !== 'eye') base *= AR.pistolHard; // 手槍打硬的東西打折（觸手和牆上的眼睛不算）
  if (m.kind === 'boss') return base * (ht.weak ? m.M.weakMul : m.M.bodyMul);
  return ht.crit && m.kind !== 'core' ? base * w.crit : base;
}
/* 散彈的彈丸：在擴散範圍內隨機撒 w.pellets 顆，回傳打中這隻怪的顆數與部位。
   frac＝這一槍對牠的傷害比例（全中＝1，只擦到一兩顆就很低）；per＝每顆的傷害（算斷腿廢手用） */
function aPellets(m, px, py, w) {
  const N = w.pellets || 8,
    out = { n: 0, head: 0, leg: 0, arm: 0, torso: 0 };
  for (let i = 0; i < N; i++) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * w.radius,
      ht = aHitTest(m, px + Math.cos(a) * r, py + Math.sin(a) * r, 2, false);
    if (!ht) continue;
    out.n++;
    out[ht.crit ? 'head' : ht.zone || 'torso']++;
  }
  out.frac = clamp(0.55 + (out.n / 8) * 1.3, 0.55, 1.4); // 在範圍內至少吃到 55%（擦到），每多中一顆越痛；整把吃滿（貼臉、或彈丸多）最多 1.4 倍
  out.per = w.dmg / 8;
  out.zone = out.leg > out.torso && out.leg >= out.arm ? 'leg' : out.arm > out.torso ? 'arm' : out.head ? 'head' : 'torso';
  return out;
}
function aFire(burstShot) {
  if (A.phase !== 'wave' || (A.fireCd > 0 && !burstShot) || A.grab) return;
  const w = aWdef(),
    s = A.ws[A.weapon];
  if (A.reloading > 0) {
    if (w.shell && s.mag > 0) A.reloading = 0;
    else return;
  } // 散彈：裝到一半也能開槍
  if (s.mag <= 0) {
    aStartReload();
    if (A.reloading <= 0) sfx.empty();
    A.fireCd = 0.2;
    return;
  }
  s.mag--;
  A.fireCd = w.rate * (w.burst ? 1.7 : 1);
  if (w.burst && !burstShot) ((A.burstLeft = w.burst - 1), (A.burstT = 0.075)); // 連發：後面幾發自動跟上
  A.muzzle = 0.055;
  A.recoil = Math.min(1.5, A.recoil + w.kick);
  A.shake = Math.max(A.shake, w.kick * 0.35);
  sfx[{ pistol: 'shot', shotgun: 'shell', smg: 'smg', magnum: 'revolver', nailgun: 'smg' }[A.weapon]]();
  const mo = aMouse();
  let px = mo.x,
    py = mo.y;
  if (w.heat) {
    const r = A.heat * w.heat,
      a = rand(0, 6.28);
    px += Math.cos(a) * r * Math.random();
    py += Math.sin(a) * r * Math.random();
    A.heat = Math.min(1, A.heat + 0.085);
  }
  A.parts.push({
    x: 300 + rand(-6, 6),
    y: 232,
    vx: rand(60, 120),
    vy: rand(-150, -90),
    g: 520,
    floorY: rand(262, 268),
    life: 0.9,
    t: 0,
    c: A.weapon === 'shotgun' ? '#c83a2a' : '#d8b050',
    s: 2,
  }); // 彈殼
  let hits = 0,
    kills = 0,
    crit = false;
  const key = A.weapon;
  // 烏鴉（中立）：射中掉補給
  for (const bd of A.birds) {
    if (bd.dead) continue;
    if (Math.hypot(px - bd.x, py - bd.y) <= AR.bird.r + (w.radius ? w.radius * 0.7 : 0)) {
      bd.dead = true;
      hits++;
      sfx.crit();
      aText(bd.x, bd.y - 10, '擊落', '#7fe0c0');
      for (let i = 0; i < 12; i++)
        A.parts.push({
          x: bd.x,
          y: bd.y,
          vx: rand(-80, 80),
          vy: rand(-90, 30),
          g: 160,
          floorY: 999,
          life: rand(0.5, 1),
          t: 0,
          c: Math.random() < 0.7 ? '#1a1a24' : '#3a3a4a',
          s: Math.random() < 0.4 ? 2 : 1,
        });
      aLoot(bd.x, bd.y);
      if (!w.radius && !(w.pierce > 0)) {
        hits = -1;
        break;
      }
    }
  }
  if (hits < 0) {
    hits = 1;
    TL.ev('shot', { w: A.weapon, hit: 1, crit: 0, kill: 0, n: 1, bird: 1 });
    if (s.mag <= 0) aStartReload();
    return;
  }
  // 先打飛行物
  for (const pr of A.projs) {
    if (pr.dead || pr.t < 0) continue;
    const pp = aProjPos(pr);
    if (Math.hypot(px - pp.x, py - pp.y) <= pp.r + (w.radius ? w.radius * 0.6 : 8)) {
      pr.hp -= w.dmg * (w.radius ? 3 : 1);
      hits++;
      if (pr.hp <= 0) {
        pr.dead = true;
        aText(pp.x, pp.y - 8, '擊落', '#7fe0c0');
        A.score += 15;
        A.fx.push({
          kind: 'pop',
          x: pp.x,
          y: pp.y,
          r: pp.r * 1.8,
          t: 0,
          life: 0.2,
          c: pr.kind === 'acid' ? '#9cff7a' : '#c8ccd8',
        });
      }
      if (!w.radius && !(w.pierce > 0)) {
        hits = -1;
        break;
      }
    }
  }
  if (hits < 0) hits = 1;
  else if (w.radius) {
    // 散彈：圈內全中，越近越痛
    A.fx.push({ kind: 'ring', x: px, y: py, r: w.radius, t: 0, life: 0.16 });
    const nz = w.nearZ;
    for (const m of aAlive()) {
      if (m.st === 'enter' && m.kind !== 'boss' && !m.M.part) continue;
      if (m.st === 'hide' && m.cover && !m.cover.dead) continue;
      const q = aPos(m),
        cx = q.x,
        cy = m.kind === 'core' ? q.y - 36 : q.y - m.M.h * q.s * (q.flip ? -0.5 : 0.5),
        d = Math.hypot(px - cx, py - cy);
      if (d > w.radius + m.M.hw * q.s * 0.7) continue;
      const zz = m.st === 'ceil' ? m.c * 0.9 : m.z,
        k = clamp((zz - nz[0]) / (nz[1] - nz[0]), 0, 1),
        ht = aHitTest(m, px, py, w.radius * 0.35) || { crit: false };
      // 彈丸是隨機散開的：數一數有幾顆打在這隻身上、各打在哪個部位
      const PL = aPellets(m, px, py, w);
      if (PL.head) ht.crit = true;
      ht.zone = PL.zone;
      if (A.rules && A.rules.limbs) ((m.leg += PL.leg * PL.per), (m.arm += PL.arm * PL.per));
      hits++;
      crit = crit || ht.crit;
      if (
        aHit(m, aDmgFor(m, ht, w, w.dmg * lerp(w.near[0], w.near[1], k) * PL.frac), {
          w: key,
          crit: ht.crit,
          knock: w.knock * lerp(w.nearKnock[0], w.nearKnock[1], k),
          stun: w.stun,
          zone: ht.zone,
          near: k,
          poiseMul: w.poiseMul,
          gib: zz > 0.5,
          hx: cx,
          hy: cy,
        })
      )
        kills++;
    }
    for (const p of A.props) {
      if (p.dead) continue;
      const q = p.kind === 'exit' ? { x: p.x, y: 148, ps: 1 } : aProj(p.u, p.z);
      if (Math.hypot(px - q.x, py - (q.y - p.P.h * q.ps * 0.5)) <= w.radius + p.P.hw * q.ps * 0.6) {
        hits++;
        aHitProp(p, w.dmg * lerp(w.near[0], w.near[1], clamp((p.z - nz[0]) / (nz[1] - nz[0]), 0, 1)), key);
      }
    }
  } else {
    // 單點：由近到遠，打到第一個為止；有貫穿的話再多穿 w.pierce 個
    let pierced = 0;
    const list = [];
    for (const m of aAlive()) list.push({ z: m.st === 'ceil' ? m.c * 0.9 : m.z, m });
    for (const p of A.props) if (!p.dead && p.kind !== 'gen') list.push({ z: p.z, p });
    list.sort((a, b) => b.z - a.z);
    for (const e of list) {
      if (e.p) {
        if (!aPropHit(e.p, px, py, 0)) continue;
        hits++;
        aHitProp(e.p, w.dmg, key);
        if (pierced++ >= w.pierce) break;
        continue;
      }
      const m = e.m,
        ht = aHitTest(m, px, py, 0, w.pierce > 0);
      if (!ht) continue;
      hits++;
      crit = crit || ht.crit;
      if (
        aHit(m, aDmgFor(m, ht, w, w.dmg), {
          w: key,
          crit: ht.crit,
          zone: ht.zone,
          poiseMul: w.poiseMul,
          knock: w.knock,
          stun: w.stun,
          slow: w.slow,
          pin: w.pin,
          hx: px,
          hy: py,
        })
      )
        kills++;
      if (pierced++ >= w.pierce) break;
    }
    if (w.pierce > 0 && hits > 1) aText(px, py - 22, '貫穿 ×' + hits, '#7ad0ff', true);
  }
  if (!hits && aHook('shotMiss', px, py, w.dmg)) hits = 1; // 沒打到東西：問模式這一槍有沒有打到它自己的東西
  if (!hits) {
    const bk = A.breaks.find(b => !b.broken && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
    if (bk) {
      bk.broken = true;
      hits = 1;
      sfx.crack();
      aDebris(bk.x + bk.w / 2, bk.y + bk.h / 2, 10, FLOOR0 + rand(0, 8), ['#6a5a40', '#d8d0b8', '#2a2030']);
      if (Math.random() < AR.breaks.chance) aLoot(bk.x + bk.w / 2, bk.y + bk.h / 2);
      else aText(bk.x + bk.w / 2, bk.y, '空的', '#889');
    } else aDecalHole(px, py);
  }
  TL.ev('shot', { w: key, hit: hits > 0 ? 1 : 0, crit: crit ? 1 : 0, kill: kills, n: hits });
  if (s.mag <= 0) aStartReload();
}
/* F／右鍵：被抓住時是掙脫（不花東西）；平常是丟閃光彈 */
function aShove() {
  if (A.phase !== 'wave') return;
  if (A.grab) {
    aText(240, 150, '掙脫！', '#7fe0c0', true);
    A.grab = null;
    sfx.melee();
    A.shake = Math.max(A.shake, 0.6);
    TL.ev('melee', { n: 0 });
  } else aUseItem('flash');
}
/* 閃光彈：全場的怪暈住，蓄力被打斷，爬牆的摔下來；黑暗的場景暫時被照亮 */
function aFlash() {
  if (A.phase !== 'wave' || A.flash <= 0) return;
  A.flash--;
  A.lightT = AR.flash.light;
  A.fx.push({ kind: 'flash', t: 0, life: 0.5 });
  sfx.crit();
  A.shake = Math.max(A.shake, 0.5);
  let n = 0;
  for (const m of aAlive()) {
    if (m.kind === 'core' || m.st === 'enter') continue;
    n++;
    if (m.st === 'ceil' || m.st === 'wallup' || m.st === 'c_wind' || m.st === 'b_wind')
      aHit(m, 0.5, { w: 'flash', stun: 1, knock: 0.4, raw: true });
    if (m.kind !== 'boss' && !m.M.nest && !m.M.part) {
      m.frozen = Math.max(m.frozen, AR.flash.t);
      if (m.st === 'windup' || m.st === 'lwind' || m.st === 'spit') m.st = 'walk';
    }
  }
  aText(240, 120, '閃光！', '#fff6c0', true);
  TL.ev('throw', { k: 'flash', n });
}
function aThrowFrost() {
  if (A.phase !== 'wave' || A.frost <= 0) return;
  const mo = aMouse(),
    g = aThrowAt();
  A.frost--;
  aFreezeAt(g.u, g.z, AR.frost);
  TL.ev('throw', { k: 'frost', u: +g.u.toFixed(2), z: +g.z.toFixed(2) });
}
function aHerb() {
  if (A.phase !== 'wave' || A.herb <= 0 || A.hearts >= A.maxHearts) return;
  A.herb--;
  A.hearts = Math.min(A.maxHearts, A.hearts + AR.herb.heal);
  aText(240, 150, '草藥 +' + AR.herb.heal + ' 心', '#9cff7a', true);
  sfx.pickup();
  TL.ev('herb', { hp: A.hearts });
}
/* 投擲物要落在哪：準心指著怪的話就落在牠腳下（不然瞄著身體會被算成牠後面很遠的地板） */
function aThrowAt(minY) {
  const mo = aMouse(),
    m = aAlive()
      .filter(x => !x.away && x.st !== 'ceil' && aHitTest(x, mo.x, mo.y, 6, true))
      .sort((x, y) => y.z - x.z)[0];
  return m ? { u: m.u, z: m.z } : aUnproj(mo.x, Math.max(mo.y, FLOOR0 + (minY || 4)));
}
function aThrow() {
  if (A.phase !== 'wave' || A.molotov <= 0) return;
  const mo = aMouse(),
    g = aThrowAt();
  A.molotov--;
  A.fires.push({ u: g.u, z: g.z, t: AR.molotov.dur });
  sfx.ignite();
  TL.ev('throw', { u: +g.u.toFixed(2), z: +g.z.toFixed(2) });
}
/* 攜帶式砲塔：放在準心指的地上。它是一個會擋路的物件，自己射最近的怪，子彈打完就報廢 */
function aDeployTurret() {
  if (A.phase !== 'wave' || A.kits <= 0) return;
  const mo = aMouse(),
    g = aUnproj(mo.x, Math.max(mo.y, FLOOR0 + 14)),
    p = aMkProp('turret', clamp(g.u, -0.85, 0.85), clamp(g.z, 0.25, 0.75));
  p.ammo = p.ammo0 = AR.deploy.ammo;
  p.fireT = 0.5;
  A.props.push(p);
  A.kits--;
  sfx.build();
  TL.ev('deploy', { u: +p.u.toFixed(2), z: +p.z.toFixed(2) });
}
/* 手榴彈：丟到準心的位置，過一下才爆 */
function aThrowGrenade() {
  if (A.phase !== 'wave' || A.grenade <= 0) return;
  const mo = aMouse(),
    g = aThrowAt();
  A.grenade--;
  A.bombs.push({ u: g.u, z: g.z, t: AR.grenade.fuse, t0: AR.grenade.fuse });
  sfx.swap();
  TL.ev('throw', { k: 'grenade', u: +g.u.toFixed(2), z: +g.z.toFixed(2) });
}
function aProjPos(pr) {
  if (pr.orbit) return { x: pr.x, y: pr.y, r: pr.r, sc: 1, k: 0 }; // 繞著蟲巢飛的飛蟲
  const k = clamp(pr.t / pr.dur, 0, 1),
    x = lerp(pr.x0, pr.x1, k) + (pr.kind === 'bug' ? Math.sin(k * 15 + pr.ph) * 22 * (1 - k) : 0), // 飛蟲俯衝時左右亂晃
    y = lerp(pr.y0, pr.y1, k) - Math.sin(k * Math.PI) * pr.arc,
    sc = lerp(pr.s0, pr.s1, k * k);
  return { x, y, r: pr.r * sc, sc, k };
}
function aLaunch(m, kind) {
  const q = aPos(m),
    f = aFrame(m),
    P = AR.projectiles[kind],
    s0 = Math.max(0.5, q.s * 0.5); // 出手時的大小跟著怪的遠近；飛到臉上時一律放大到 grow 倍以上
  A.projs.push({
    kind,
    x0: q.x + (f.head ? f.head.x * q.s : 0),
    y0: q.y + (f.head ? f.head.y * q.s : -60 * q.s),
    x1: 240 + rand(-P.spread, P.spread), // 一律朝畫面中下方（你的臉）飛
    y1: 232,
    arc: P.arc,
    t: 0,
    dur: P.dur,
    s0,
    s1: Math.max(P.size, s0 * P.grow),
    r: P.r,
    hp: P.hp,
    dmg: P.dmg,
    by: m.kind,
    rot: rand(0, 6),
  });
  sfxAtA(m, kind === 'rock' ? 'breach' : 'spit');
}

/* ---------------- 怪物行為 ---------------- */
function aBehave(m, dt) {
  const M = m.M,
    spd = M.spd * (1 - m.slow) * (1 + A.wave * 0.03) * m.spdMul,
    gen = m.tg && !m.tg.dead ? m.tg : null,
    atkZ = gen ? gen.z - 0.02 : AR.atkZ;
  if (m.tg && !gen) {
    m.tg = null;
    m.tu = rand(-0.6, 0.6);
  }
  if (M.wrecker && !m.tg) aWreckTarget(m);
  if (A.fleeAll && m.st !== 'flee' && m.st !== 'drop' && m.st !== 'cfall' && m.st !== 'leap') m.st = 'flee'; // 目標達成：全部退走
  m.anim += dt * (0.75 + spd * 5) * (m.kind === 'crawler' || m.kind === 'climber' ? 1.5 : 1);
  const steer = r => {
    m.u += clamp(m.tu - m.u, -1, 1) * dt * r;
  };
  const strike = () => {
    sfxAtA(m, 'melee');
    if (gen && gen.onHit)
      gen.onHit(m); // 目標是模式自己的東西（守家的倖存者）：由它決定挨打的後果
    else if (gen && M.wrecker)
      aHitProp(gen, M.propDmg * (m.maimed ? 0.5 : 1), m.kind); // 拆除者在拆工事（手廢了只剩一半力氣）
    else if (gen) {
      gen.hp -= 2;
      gen.flash = 0.1;
      if (gen.hp <= 0 && !gen.dead) {
        gen.dead = true;
        A.obj.failed = true;
        const q = aProj(gen.u, gen.z);
        aDebris(q.x, q.y - 14 * q.s, 20, q.y, ['#3a404e', '#5c6474', '#ffd23a']);
        sfx.boom();
        A.banner = '發電機被毀了';
        A.bannerT = 1.8;
      }
    } else if (m.elite === 'grabber' && !A.grab) {
      A.grab = { m, t: AR.elite.grabber.hold }; // 抓住玩家：不能開槍，要推開
      m.t = AR.elite.grabber.hold + 0.1;
      A.hold = false;
      A.shake = Math.max(A.shake, 0.8);
    } else {
      const maim = m.maimed && A.rules && A.rules.limbs ? A.rules.limbs.maimDmg : 1; // 手廢了：打人沒力
      aPlayerHurt(
        Math.max(0.5, (M.dmg + (m.ablaze > 0 ? 1 : 0) + ((m.grow || 0) >= AR.elite.eater.dmgAt ? 1 : 0)) * maim),
        m.kind,
      );
    }
  };
  switch (m.st) {
    case 'retreat': // 潛伏者逃出去：過一陣子帶著傷從別的入口回來
      m.z -= dt * 0.6;
      m.anim += dt * 2.4;
      if (m.z <= 0.02) {
        const RU = A.rules;
        if (!aHook('onRetreat', m)) {
          // 模式沒有別的地方讓牠躲：過一陣子從別的入口回來
          A.queue.push({
            t: A.waveT + rand(RU.lurkBack[0], RU.lurkBack[1]),
            at: aPick(['door', 'winL', 'vent']),
            k: m.kind,
            hp: m.hp,
            retreats: m.retreats + 1,
          });
          A.queue.sort((x, y) => x.t - y.t);
          aText(aProj(m.u, 0).x, 100, '逃走了…牠會回來', '#ffb0a0', true);
        }
        m.st = 'dead';
        m.t = 9;
        m.gone = true;
      }
      return;
    case 'flee':
      m.z -= dt * 0.55;
      m.anim += dt * 2;
      if (m.z <= 0.02) {
        m.st = 'dead';
        m.t = 9;
        m.gone = true;
      }
      return;
    case 'enter':
      m.t -= dt;
      if (m.kind === 'boss') m.z = Math.min(M.holdZ, m.z + dt * 0.2);
      if (m.t <= 0) ((m.st = m.kind === 'boss' ? 'b_idle' : 'walk'), (m.t = 1.2));
      return;
    case 'hurt':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = m.z >= atkZ - 0.01 ? 'cool' : 'walk';
        m.t = 0.35;
      }
      return;
    case 'windup':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'attack';
        m.t = 0.5;
        if (M.boom) {
          aKill(m, { w: 'self', gib: true });
          return;
        }
        strike();
      }
      return;
    case 'attack':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'cool';
        m.t = 0.8;
      }
      return;
    case 'cool':
      m.t -= dt;
      if (m.z < atkZ - 0.02) {
        m.st = 'walk';
        return;
      }
      if (m.t <= 0) {
        m.st = 'windup';
        m.t = 0.55;
      }
      return;
    case 'lwind':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'leap';
        m.air = 0;
        m.z0 = m.z;
      }
      return; // 蹲下蓄力（看得到「！」）才起跳
    case 'leap':
      m.air += dt / M.leapTime;
      m.z = lerp(m.z0, AR.atkZ, clamp(m.air, 0, 1));
      if (m.air >= 1) {
        m.air = 0;
        m.st = 'attack';
        m.t = 0.5;
        sfxAtA(m, 'melee');
        aPlayerHurt(M.dmg, m.kind);
      }
      return;
    case 'spit':
      m.t -= dt;
      if (!m.spat && m.t <= 0.2) {
        m.spat = true;
        aLaunch(m, 'acid');
      }
      if (m.t <= 0) {
        m.st = 'walk';
        m.spitT = M.spitEvery * rand(0.8, 1.2);
        m.tu = rand(-0.75, 0.75);
      }
      return;
    case 'c_wind':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'charge';
        sfxAtA(m, 'boss');
      }
      return;
    case 'charge':
      m.z += M.chargeSpd * dt;
      m.anim += dt * 2;
      if (m.z >= AR.atkZ) {
        m.z = AR.atkZ;
        m.charged = true;
        m.st = 'attack';
        m.t = 0.5;
        A.shake = 1.2;
        aPlayerHurt(M.dmg, m.kind);
      }
      return;
    // 爬牆者
    case 'wallup':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'ceil';
        m.c = 0;
      }
      return;
    case 'ceil':
      if (!m.webbed && m.c > 0.25) {
        m.webbed = true; // 每隻最多吐一次蛛網
        if (Math.random() < AR.webChance) aLaunch(m, 'web');
      }
      m.c += M.ceilSpd * dt * (1 - m.slow) * m.spdMul;
      m.u += clamp(m.tu - m.u, -1, 1) * dt * 0.5;
      if (m.c >= M.dropAt) {
        m.st = 'drop';
        m.air = 0;
        m.c0 = m.c;
        m.z = 0.84;
        sfxAtA(m, 'alert');
      }
      return;
    case 'drop':
      m.air += dt / 0.3;
      if (m.air >= 1) {
        m.st = 'windup';
        m.t = 0.4;
        A.shake = Math.max(A.shake, 0.4);
      }
      return;
    case 'cfall':
      m.air += dt / 0.35;
      if (m.air >= 1) {
        m.air = 0;
        m.st = 'hurt';
        m.t = m.soft ? m.softT || 0.35 : 1.0;
        if (!m.soft) m.hp -= 2;
        m.soft = false;
        A.shake = Math.max(A.shake, 0.3);
        if (m.hp <= 0) aKill(m, { w: 'fall' });
      }
      return;
    // 掩體射手
    case 'hide':
      m.t -= dt;
      if (!m.cover || m.cover.dead) {
        m.cover = null;
        m.st = 'walk';
        return;
      }
      if (m.burn > 0.2) {
        m.cover.occ = null;
        m.cover = null;
        m.st = 'walk';
        return;
      }
      if (m.t <= 0 && m.kind === 'runner') {
        m.cover.occ = null; // 伏擊的衝刺者：從掩體後面直接撲出來
        m.cover = null;
        m.ambush = false;
        m.leapt = true;
        m.st = 'lwind';
        m.t = M.leapWind;
        sfxAtA(m, 'alert');
      } else if (m.t <= 0) {
        m.st = 'peek';
        m.t = M.peek;
        m.spat = false;
        sfxAtA(m, 'alert');
      }
      return;
    case 'peek':
      m.t -= dt;
      if (!m.spat && m.t <= 0.55) {
        m.spat = true;
        aLaunch(m, 'spike');
      }
      if (m.t <= 0) {
        m.st = m.cover && !m.cover.dead ? 'hide' : 'walk';
        m.t = rand(M.hide[0], M.hide[1]);
      }
      return;
  }
  // walk
  if (m.kind === 'runner') {
    // 伏擊：有空的掩體就先躲到後面，等一下直接撲出來
    if (m.ambush && !m.cover && !gen && m.z < 0.3) {
      const c = aFreeCover();
      if (c && c.z > m.z + 0.05) ((m.cover = c), (c.occ = m), (m.tu = c.u));
      else m.ambush = false;
    }
    if (m.cover) {
      steer(1.6);
      const tz = m.cover.z - 0.045;
      m.z = Math.min(tz, m.z + spd * dt);
      if (m.z >= tz - 0.005 && Math.abs(m.u - m.tu) < 0.05) ((m.st = 'hide'), (m.t = rand(0.9, 1.8)));
      return;
    }
    m.zig += dt * 4.4;
    m.u = clamp(m.u + Math.cos(m.zig) * M.zig * dt, -0.9, 0.9);
    m.z += spd * dt;
    if (!m.leapt && !gen && m.z >= M.leapZ) {
      m.leapt = true;
      m.st = 'lwind';
      m.t = M.leapWind;
      sfxAtA(m, 'alert');
      return;
    }
  } else if (m.kind === 'spitter' && !m.mute) {
    steer(0.7);
    if (m.z < M.holdZ) m.z += spd * dt;
    m.spitT -= dt;
    if (m.spitT <= 0 && m.z > 0.15) {
      m.st = 'spit';
      m.t = 0.62;
      m.spat = false;
      return;
    }
  } else if (m.kind === 'brute') {
    steer(0.3);
    m.z += spd * dt;
    if (!m.charged && m.z >= M.chargeZ) {
      m.st = 'c_wind';
      m.t = 1.2;
      m.poise = 0;
      sfxAtA(m, 'alert');
      return;
    }
  } else if (m.kind === 'climber') {
    steer(0.5);
    m.z += spd * dt;
  } else if (m.kind === 'sniper' && !m.maimed) {
    if (!m.cover && !m.crippled) {
      const c = aFreeCover();
      if (c && m.burn <= 0.2) {
        m.cover = c;
        c.occ = m;
        m.tu = c.u;
      }
    }
    if (m.cover) {
      steer(1.4);
      const tz = m.cover.z - 0.045;
      if (m.z < tz) m.z = Math.min(tz, m.z + spd * dt);
      if (m.z >= tz - 0.005 && Math.abs(m.u - m.tu) < 0.04) {
        m.st = 'hide';
        m.t = rand(0.6, 1.2);
      }
    } else {
      steer(0.7);
      if (m.z < M.holdZ) m.z += spd * dt;
      m.spitT = (m.spitT || 2) - dt;
      if (m.spitT <= 0 && m.z > 0.12) {
        m.st = 'peek';
        m.t = M.peek;
        m.spat = false;
        m.spitT = rand(2.4, 3.4);
        m.tu = rand(-0.75, 0.75);
      }
    }
    return;
  } else {
    steer(gen ? 1.0 : 0.5);
    m.z += spd * dt;
  }
  if (m.z >= atkZ) {
    m.z = atkZ;
    m.st = 'windup';
    m.t = 0.55;
  }
}
/* 巨口抓得起來丟的東西 */
const aBossGrab = p =>
  p.kind === 'barrel' ||
  p.kind === 'sandbag' ||
  p.kind === 'cover' ||
  p.kind === 'pew' ||
  p.kind === 'rack' ||
  p.kind === 'locker';
function aBoss(m, dt) {
  const M = m.M,
    p2 = m.hp < m.maxHp * 0.5;
  m.anim += dt * 0.9;
  m.u = Math.sin(A.t * 0.5) * 0.3;
  if (p2 && !m.phase2) {
    m.phase2 = true;
    A.banner = '牠被激怒了';
    A.bannerT = 1.6;
    sfx.boss();
    A.shake = 1.2;
  }
  switch (m.st) {
    case 'b_idle':
      m.t -= dt;
      if (m.t <= 0) {
        // 血量掉過門檻：換到隔壁的方向（有模式接手才會發生；腿瘸了就換不了）
        const MW = AR.maw,
          th = MW.move[m.moved || 0];
        if (th !== undefined && m.hp <= m.maxHp * th && !m.crippled) {
          m.moved = (m.moved || 0) + 1;
          if (aHook('bossMove', m)) return;
        }
        // 挑招：不連續出同一招；場上有東西可以丟就比較愛丟；很久沒咆哮就咆哮
        m.cyc++;
        const canThrow = A.props.some(p => !p.dead && aBossGrab(p)),
          opts = [0, 1, 2].filter(x => x !== m.last),
          wts = opts.map(x => (x === 0 ? 1.2 : x === 1 ? 0.6 + (m.cyc - (m.roarAt || 0)) * 0.35 : canThrow ? 1.6 : 0.8));
        let rr = Math.random() * wts.reduce((s, x) => s + x, 0),
          c = opts[0];
        for (let i = 0; i < opts.length; i++) {
          rr -= wts[i];
          if (rr <= 0) {
            c = opts[i];
            break;
          }
        }
        m.last = c;
        if (c === 1) m.roarAt = m.cyc;
        if (c === 0) {
          m.st = 'b_wind';
          m.t = (p2 ? 1.0 : 1.3) * (m.maimed ? MW.maimWind : 1);
          m.poise = 0;
          sfx.alert();
        } else if (c === 1) {
          m.st = 'b_roar';
          m.t = 2.2;
          sfx.scream();
          A.shake = 1;
          // 把燈震滅：模式有自己的燈就交給它（守家），否則場景暗幾秒
          if (!aHook('bossRoar', m)) ((A.darkTarget = 1), (A.roarDark = AR.maw.dark));
          aText(240, 110, '燈被震滅了', '#ffb0a0', true);
          for (let i = 0; i < (p2 ? 6 : 4); i++) A.queue.push({ t: A.waveT + 0.3 + i * 0.35, at: 'vent', k: 'crawler' });
          A.queue.push(
            { t: A.waveT + 0.8, at: 'winL', k: p2 ? 'runner' : 'shambler' },
            { t: A.waveT + 1.2, at: 'winR', k: p2 ? 'runner' : 'shambler' },
          );
          A.queue.sort((a, b) => a.t - b.t);
        } else {
          m.st = 'b_throw';
          m.t = 0.9;
          m.threw = 0;
        }
      }
      return;
    case 'b_wind':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'b_slam';
        m.t = 0.7;
        A.shake = 1.6;
        sfx.boom();
        aPlayerHurt(Math.max(0.5, (p2 ? M.dmg2 : M.dmg) - (m.maimed ? AR.maw.maimDmg : 0)), 'boss');
        // 震波：牠面前的工事都挨一下
        for (const pr of A.props) if (!pr.dead && pr.P.block && pr.z > m.z) aHitProp(pr, AR.maw.propDmg, 'boss');
        A.fx.push({ kind: 'boom', x: 240, y: 250, r: 200, t: 0, life: 0.3 });
      }
      return;
    case 'b_slam':
    case 'b_roar':
    case 'b_stag':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'b_idle';
        m.t = p2 ? 0.7 : 1.4;
      }
      return;
    case 'b_throw':
      m.t -= dt;
      if (m.threw === 0 && m.t <= 0.45) {
        m.threw = 1;
        const grab = A.props.filter(p => !p.dead && aBossGrab(p)).sort((x, y) => Math.abs(x.u - m.u) - Math.abs(y.u - m.u))[0];
        aLaunch(m, 'rock');
        if (grab) {
          // 抓起場上的東西丟過來
          const pj = A.projs[A.projs.length - 1],
            gp = aProj(grab.u, grab.z);
          pj.x0 = gp.x;
          pj.y0 = gp.y - 20;
          aText(
            gp.x,
            gp.y - 40,
            '牠抓起' + ({ barrel: '油桶', sandbag: '沙包', turret: '砲塔', locker: '櫃子' }[grab.kind] || '掩體') + '丟過來！',
            '#ffd24a',
            true,
          );
          if (grab.kind === 'barrel') pj.dmg = 2; // 油桶砸到更痛
          grab.hp = 0;
          grab.dead = true;
          aHook('onPropDead', grab);
        }
        if (p2) {
          const k = A.projs[A.projs.length - 1];
          A.projs.push(Object.assign({}, k, { x1: k.x1 + (k.x1 < 240 ? 90 : -90), t: -0.25 }));
        }
      }
      if (m.t <= 0) {
        m.st = 'b_idle';
        m.t = p2 ? 0.7 : 1.4;
      }
      return;
    case 'hurt':
      m.st = 'b_idle';
      m.t = 0.4;
      return;
  }
}
/* ---------------- 巨型 BOSS「巢母」：觸手、尖刺、眼睛共用血條 ---------------- */
function aHiveStart() {
  const H = AR.hive;
  const door = A.stage.ents.find(e => e.type === 'door'); // 巢母的眼睛長在這扇門裡
  A.hive = { hp: H.hp, maxHp: H.hp, stun: 0, tk: 0, tT: 1.5, sT: 5, aT: 7, x: door.x };
  A.ent[door.id].open = 1;
  aSpawnPart('core', aEntPos(door).u, 0);
  sfx.boss();
  A.shake = 1.2;
}
function aHiveUpdate(dt) {
  const H = AR.hive,
    h = A.hive;
  if (h.hp <= 0) return;
  const k = 1 - h.hp / h.maxHp;
  h.stun = Math.max(0, h.stun - dt);
  const ten = A.mons.filter(m => m.kind === 'tentacle' && m.st !== 'dead');
  h.tT -= dt;
  if (h.tT <= 0 && ten.length < Math.round(lerp(H.tentacles[0], H.tentacles[1], k))) {
    let u,
      z,
      ok = false;
    for (let i = 0; i < 8 && !ok; i++) {
      u = rand(-0.8, 0.8);
      z = rand(0.42, 0.88);
      ok = !ten.some(t => Math.abs(t.u - u) < 0.22 && Math.abs(t.z - z) < 0.12);
    }
    aSpawnPart('tentacle', u, z);
    const p = aProj(u, z);
    aDebris(p.x, p.y, 8, p.y, ['#33261f', '#443227', '#1b1412']);
    sfx.breach();
    h.tT = lerp(H.tentacleEvery[0], H.tentacleEvery[1], k);
  }
  h.sT -= dt;
  if (h.sT <= 0) {
    aSpawnPart('spike', rand(-0.55, 0.55), 0.87);
    sfx.alert();
    h.sT = lerp(H.spikeEvery[0], H.spikeEvery[1], k) * (A.ui.spikeMul || 1);
  }
  h.aT -= dt;
  if (h.aT <= 0) {
    h.aT = H.addEvery;
    for (let i = 0; i < 3; i++) A.queue.push({ t: A.waveT + i * 0.4, at: 'vent', k: 'crawler' });
    if (k > 0.4) A.queue.push({ t: A.waveT + 1, at: 'winL', k: 'climber' });
    A.queue.sort((a, b) => a.t - b.t);
  }
}
function aPart(m, dt) {
  if (m.kind === 'eye') return; // 由模式自己管
  if (m.kind === 'core') {
    m.anim += dt;
    return;
  }
  if (m.kind === 'spike') {
    m.g += dt / 1.7;
    if (m.g >= 1 && m.st !== 'attack') {
      m.st = 'attack';
      m.t = 0.5;
      sfxAtA(m, 'melee');
      aPlayerHurt(1, 'spike');
      A.shake = Math.max(A.shake, 0.8);
    }
    if (m.st === 'attack') {
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'dead';
        m.t = 0.2;
        m.gone = true;
      }
    }
    return;
  }
  m.anim += dt * 0.8;
  switch (m.st) {
    case 'enter':
      m.t -= dt;
      if (m.t <= 0) m.st = 'walk';
      return;
    case 'walk':
      m.swayT -= dt;
      if (m.swayT <= 0) {
        m.st = 'windup';
        m.t = 0.9;
        sfxAtA(m, 'alert');
      }
      return;
    case 'windup':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'attack';
        m.t = 0.5;
        const bag = A.props.find(p => !p.dead && p.P.block && p.z > m.z && Math.abs(p.u - m.u) < p.P.block + 0.08); // 前面有沙包之類的擋著
        if (bag) {
          sfxAtA(m, 'thud');
          aHitProp(bag, AR.blocking.dmg * 2, 'monster');
          aText(aProj(bag.u, bag.z).x, aProj(bag.u, bag.z).y - 26, '擋住了', '#7fe0c0');
        } else if (m.fromE) {
          aLaunch(m, 'acid'); // 從破口伸進來的觸手：噴一團酸液（可以打下來）
          A.projs[A.projs.length - 1].dmg = m.lungeDmg || 1;
        } else if (m.z >= 0.6) {
          sfxAtA(m, 'melee');
          aPlayerHurt(1, 'tentacle');
          A.shake = Math.max(A.shake, 0.9);
        } else aLaunch(m, 'rock');
      }
      return;
    case 'attack':
    case 'hurt':
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'walk';
        m.swayT = rand(2.2, 3.6) * lerp(1, 0.6, 1 - A.hive.hp / A.hive.maxHp);
      }
      return;
  }
}
function aHiveDie(o) {
  const h = A.hive;
  h.hp = 0;
  h.dead = true; // 只死一次：不然牠死後每一次命中都會再清一次場
  A.hitstop = 0.25;
  A.shake = 2;
  sfx.boss();
  A.score += AR.monsters.core.score;
  for (const m of A.mons) {
    if (m.st === 'dead') continue;
    if (m.M.part) {
      m.st = 'dead';
      m.t = 0;
      const p = aPos(m);
      aBlood(p.x, p.y - 30, 14, aProj(m.u, m.z).y, 1.6);
    } else aKill(m, { w: 'boss', gib: true });
  }
  A.queue = [];
  A.projs = [];
  TL.ev('kill', { k: 'hive', w: o && o.w });
}

/* 每幀更新。順序有意義：先結算效果與輸入，再出怪、動怪，最後才檢查清場。各步驟在下面的 aUpd… 函式 */
function arenaUpdate(dt) {
  if (!A || !A.enc) return;
  if (A.hitstop > 0) {
    A.hitstop -= dt;
    return;
  }
  A.t += dt;
  TL.tick(dt, () => ({
    n: aAlive().length,
    hp: A.hearts,
    w: A.weapon,
    wave: A.wave,
    sc: A.score,
    m: aAlive()
      .slice(0, 24)
      .map(m => [m.kind.slice(0, 2), +m.u.toFixed(2), +(m.st === 'ceil' ? m.c : m.z).toFixed(2), m.st]),
  }));
  A.shake = Math.max(0, A.shake - dt * 5);
  A.muzzle = Math.max(0, A.muzzle - dt);
  A.hurtFlash = Math.max(0, A.hurtFlash - dt * 2.2);
  A.recoil = Math.max(0, A.recoil - dt * 7);
  A.acid = Math.max(0, A.acid - dt);
  A.heat = Math.max(0, A.heat - dt * 0.9);
  A.fireCd = Math.max(0, A.fireCd - dt);
  A.shoveCd = Math.max(0, A.shoveCd - dt);
  // 按住 E 打開準心指著的物資箱
  {
    const mo = aMouse(),
      cr =
        A.useKey && A.phase === 'wave' && !A.grab
          ? A.props.find(p => p.kind === 'crate' && !p.dead && aPropHit(p, mo.x, mo.y, 10))
          : null;
    if (cr !== A.openP) ((A.openP = cr || null), (A.openT = 0));
    if (cr) {
      A.openT += dt;
      A.fireCd = Math.max(A.fireCd, 0.15); // 手在忙，不能開槍
      A.hold = false;
      if (A.openT >= AR.openTime) {
        A.openP = null;
        A.openT = 0;
        aHitProp(cr, 999, 'open');
      }
    }
  }
  if (A.roarDark > 0) {
    A.roarDark -= dt; // 被巨口震滅的燈：過一陣子才亮回來
    if (A.roarDark <= 0) A.darkTarget = Math.max(A.stage.dark || 0, 0);
  }
  A.rootT = Math.max(0, A.rootT - dt);
  A.lightT = Math.max(0, A.lightT - dt);
  // 被圍住而且身上有閃光彈：提醒一下（玩家常常忘了有這個）
  A.tipT = (A.tipT || 0) - dt;
  if (A.tipT <= 0 && A.flash > 0 && A.phase === 'wave' && aAlive().filter(m => m.z > 0.62 && !(m.frozen > 0)).length >= 3) {
    A.tipT = 14;
    aText(240, 96, '被圍住了：按 F 丟閃光彈', '#fff6a0', true);
  }
  A.darkK += clamp((A.lightT > 0 ? 0 : A.darkTarget) - A.darkK, -dt * (A.lightT > 0 ? 6 : 0.8), dt * 0.8);
  if (A.bannerT > 0) A.bannerT -= dt;
  if (A.comboT > 0) {
    A.comboT -= dt;
    if (A.comboT <= 0) A.combo = 0;
  }
  for (const k in A.ent) {
    const E = A.ent[k],
      T = ENT_TYPES[aStageEnt(A.stage, k).type];
    E.bang = Math.max(0, E.bang - dt);
    if (T.batch) E.open = Math.max(0, E.open - dt * 0.5); // 電梯、車門：人出來後慢慢關上
    if (E.sealed && A.phase === 'wave') {
      E.sealT -= dt;
      if (E.sealT <= 1.4) E.bang = Math.max(E.bang, 0.2); // 撞進來之前：牆在震、有車燈
      if (E.sealT <= 0) aCrashOpen(k);
    }
  }
  for (const p of A.props) p.flash = Math.max(0, p.flash - dt);
  aUpdParticles(dt);
  if (A.phase === 'dead' || A.phase === 'win' || A.phase === 'clear') {
    A.endT += dt;
    if (A.phase === 'clear' && A.endT > 1.6) aAfterClear();
  }
  if (A.phase !== 'wave') {
    for (const m of A.mons) if (m.st === 'dead') m.t += dt;
    return;
  }
  aUpdReload(dt);
  if (A.hold) aFire();
  aUpdWaves(dt);
  if (A.hive && !A.hive.manual) aHiveUpdate(dt); // manual＝模式自己安排巢母的行動
  aExtrasUpdate(dt);
  aUpdFires(dt);
  xUpdate(dt);
  aUpdBarrels(dt);
  aUpdMonsters(dt);
  aUpdCrowd(dt);
  aUpdProjectiles(dt);
  aUpdClear(dt);
}
/* 粒子、特效、飄字 */
function aUpdParticles(dt) {
  for (let i = A.parts.length - 1; i >= 0; i--) {
    const q = A.parts[i];
    q.t += dt;
    q.vy += q.g * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (q.y >= q.floorY && q.vy > 0) {
      if (q.blood) aDecalBlood(q.x, q.floorY, q.c, q.s);
      if (q.bounce) {
        q.vy *= -0.35;
        q.vx *= 0.5;
        q.bounce--;
        q.y = q.floorY;
      } else {
        A.parts.splice(i, 1);
        continue;
      }
    }
    if (q.t > q.life) A.parts.splice(i, 1);
  }
  for (let i = A.fx.length - 1; i >= 0; i--) {
    A.fx[i].t += dt;
    if (A.fx[i].t > A.fx[i].life) A.fx.splice(i, 1);
  }
  for (let i = A.texts.length - 1; i >= 0; i--) {
    A.texts[i].t += dt;
    if (A.texts[i].t > A.texts[i].life) A.texts.splice(i, 1);
  }
}
/* 裝填（散彈是一發一發裝） */
function aUpdReload(dt) {
  // 慢節奏規則：手槍快沒子彈時，慢慢摸出零星的子彈（不會打到完全沒得打）
  const TR = A.rules && A.rules.trickle && A.ws.pistol.reserve >= 0 && A.rules.trickle,
    ps = A.ws.pistol;
  if (TR && ps.reserve >= 0 && ps.reserve + ps.mag < TR.below) {
    A.trickleT += dt;
    if (A.trickleT >= TR.every) ((A.trickleT = 0), ps.reserve++);
  }
  if (A.burstLeft > 0) {
    A.burstT -= dt;
    if (A.burstT <= 0) {
      A.burstLeft--;
      A.burstT = 0.075;
      if (A.ws[A.weapon].mag > 0 && A.reloading <= 0) aFire(true);
      else A.burstLeft = 0;
    }
  }
  // 收在身上的槍自己慢慢裝填（要有「快拔槍套」強化）
  for (const k of A.mod.holster || aHook('autoReload') ? A.owned : []) {
    const s = A.ws[k],
      w = aWdef(k);
    if (k === A.weapon || s.mag >= w.mag || s.reserve === 0) {
      s.hol = 0;
      continue;
    }
    s.hol = (s.hol || 0) + dt;
    const need = (w.shell ? w.reload * (w.mag - s.mag) : w.reload) * AR.holster;
    if (s.hol >= need) {
      const tk = s.reserve < 0 ? w.mag - s.mag : Math.min(w.mag - s.mag, s.reserve);
      s.mag += tk;
      if (s.reserve > 0) s.reserve -= tk;
      s.hol = 0;
    }
  }
  if (A.reloading > 0) {
    A.reloading -= dt;
    if (A.reloading <= 0) {
      const w = aWdef(),
        s = A.ws[A.weapon];
      if (w.shell) {
        if (s.reserve !== 0 && s.mag < w.mag) {
          s.mag++;
          if (s.reserve > 0) s.reserve--;
          sfx.hammer();
        }
        if (s.mag < w.mag && s.reserve !== 0) A.reloading = A.reloadDur = w.reload;
      } else {
        const need = w.mag - s.mag,
          tk = s.reserve < 0 ? need : Math.min(need, s.reserve);
        s.mag += tk;
        if (s.reserve > 0) s.reserve -= tk;
        sfx.swap();
      }
    }
  }
}
/* 依時間表出怪；兩扇窗同時破的事件 */
function aUpdWaves(dt) {
  A.waveT += dt;
  if (A.evt && A.waveT >= A.evt.t && A.phase === 'wave') {
    aLevelEvent(A.evt.k);
    A.evt = null;
  }
  // 同行者：朝最靠近你的怪開槍
  if (A.buddy && A.phase === 'wave') {
    A.buddy.t -= dt;
    if (A.buddy.t <= 0) {
      const m = aFoes()
        .filter(x => x.st !== 'enter' && x.st !== 'hide' && !x.away)
        .sort((x, y) => y.z - x.z)[0];
      A.buddy.t = m ? AR.buddy.every : 0.3;
      if (m) {
        const q = aPos(m),
          hy = q.y - m.M.h * q.s * 0.6;
        A.fx.push({ kind: 'tracer', x0: 30, y0: 262, x1: q.x, y1: hy, t: 0, life: 0.09 });
        aHit(m, AR.buddy.dmg * aThrowMul(), { w: 'buddy', knock: 0.03, stun: 0.15, hx: q.x, hy });
        SND.vol = 0.5;
        sfx.shot();
        SND.vol = 1;
      }
    }
  }
  if (A.shatterT > 0) {
    A.shatterT -= dt;
    if (A.shatterT <= 0) {
      for (const e of A.stage.ents) if (e.type === 'window') aShatter(e.id);
      A.shake = 1;
    }
  }
  let resort = false;
  // 快要出怪的入口先震動（開在房間中間的入口會閃「！」），讓玩家來得及看過去
  for (const q of A.queue) {
    if (q.t - A.waveT > 0.9) break;
    if (q.warned) continue;
    q.at = aResolveEnt(q.at, q.k);
    const B = ENT_TYPES[aStageEnt(A.stage, q.at).type].batch;
    if (B && !q.batched) {
      q.batched = true; // 電梯、列車：等到下一次「到站」才一起出來
      q.t = Math.ceil((q.t + 0.01) / B.every) * B.every;
      resort = true;
      continue;
    }
    q.warned = true;
    A.ent[q.at].bang = Math.max(A.ent[q.at].bang, 0.9);
    if (B && B.sync)
      for (const e of A.stage.ents) if (ENT_TYPES[e.type].batch === B) ((A.ent[e.id].bang = 0.9), (A.ent[e.id].open = 1)); // 整列車的門一起開
  }
  if (resort) A.queue.sort((x, y) => x.t - y.t);
  while (A.queue.length && A.queue[0].t <= A.waveT && aFoes().length < aMaxAlive()) {
    const q = A.queue.shift(),
      m = aSpawn(q.k, q.at);
    if (q.hp) ((m.hp = q.hp), (m.retreats = q.retreats)); // 逃走後回來的潛伏者：帶著傷
  }
}
/* 地上的火：燒到怪與物件 */
/* 火或爆炸把範圍內的屍體清掉（啃屍者就沒得吃） */
function aBurnCorpses(u, z, ru, rz) {
  for (let i = A.corpses.length - 1; i >= 0; i--) {
    const c = A.corpses[i];
    if (Math.abs(c.u - u) > ru || Math.abs(c.z - z) > rz) continue;
    A.corpses.splice(i, 1);
    const p = aProj(c.u, c.z);
    aDecalScorch(p.x, p.y, 12 * p.s);
    for (const m of A.mons)
      if (m.st === 'dead' && !m.stamped && Math.abs(m.u - c.u) < 0.02 && Math.abs(m.z - c.z) < 0.02) m.gone = true;
  }
}
/* 蓄力重擊（巨怪與菁英）：停下來蓄力，亮出要害；打中要害夠多就破招，否則隔空重擊。回傳 true＝這一幀牠在蓄力 */
function aHeavy(m, dt) {
  const HV = AR.heavyHit;
  if (m.hv) {
    m.hv.t -= dt;
    if (m.hv.t <= 0) {
      m.hv = null;
      m.hvT = rand(HV.every[0], HV.every[1]);
      const q = aPos(m);
      A.fx.push({ kind: 'boom', x: 240, y: 230, r: 120, t: 0, life: 0.3 });
      aText(q.x, q.y - m.M.h * q.s - 12, '重擊！', '#ff5040', true);
      sfxAtA(m, 'boss');
      aPlayerHurt(HV.dmg, 'heavy');
    }
    return true;
  }
  if (!(m.elite || m.kind === 'brute') || m.st !== 'walk' || m.z < HV.minZ || m.elite === 'screamer') return false;
  if (A.mons.some(o => o.hv)) return false; // 同時只會有一隻在蓄力，才看得清楚要打誰
  m.hvT -= dt;
  if (m.hvT > 0) return false;
  m.hv = { t: HV.wind, zone: aPick(['head', 'arm', 'leg']), got: 0, need: m.maxHp * HV.need };
  sfxAtA(m, 'alert');
  return true;
}
/* 巨怪在遠處會挖起一塊東西丟過來（可以打下來） */
function aBruteThrow(m, dt) {
  const T = AR.monsters.brute.throwEvery;
  if (m.kind !== 'brute' || m.st !== 'walk' || m.z > 0.4 || !T || m.maimed) return; // 手廢了丟不了
  m.throwT = (m.throwT === undefined ? T * 0.5 : m.throwT) - dt;
  if (m.throwT > 0) return;
  m.throwT = T;
  aLaunch(m, 'rock');
  aText(aPos(m).x, aPos(m).y - m.M.h * aPos(m).s - 10, '丟東西！打下來', '#ffd24a', true);
}
/* 啃屍者：有屍體就去吃，吃完長大。回傳 true＝這一幀牠在忙這件事 */
function aEat(m, dt) {
  if (m.elite !== 'eater' || m.st !== 'walk' || !A.corpses.length) return false;
  const E = AR.elite.eater;
  if ((m.grow || 0) >= E.max) return false;
  let c = null,
    best = 9;
  for (const x of A.corpses) {
    const d = Math.abs(x.u - m.u) + Math.abs(x.z - m.z) * 2;
    if (d < best) ((best = d), (c = x));
  }
  const spd = Math.max(0.05, m.M.spd) * m.spdMul * 1.4;
  m.u += clamp(c.u - m.u, -dt * 0.5, dt * 0.5);
  m.z += clamp(c.z - m.z, -spd * dt, spd * dt);
  m.anim += dt * 1.4;
  if (Math.abs(c.u - m.u) > 0.04 || Math.abs(c.z - m.z) > 0.03) return true;
  m.eatT = (m.eatT || 0) + dt;
  if (Math.sin(m.eatT * 18) > 0.9) aBlood(aProj(m.u, m.z).x, aProj(m.u, m.z).y - 6, 2, aProj(m.u, m.z).y);
  if (m.eatT < E.time) return true;
  m.eatT = 0;
  A.corpses.splice(A.corpses.indexOf(c), 1);
  for (const o of A.mons)
    if (o.st === 'dead' && !o.stamped && Math.abs(o.u - c.u) < 0.02 && Math.abs(o.z - c.z) < 0.02) o.gone = true;
  m.grow = (m.grow || 0) + 1;
  m.maxHp *= E.hp;
  m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.4);
  m.size = 1 + E.size * m.grow;
  m.spd0 *= E.grow;
  const q = aPos(m);
  aText(q.x, q.y - m.M.h * q.s - 14, '啃屍者長大了（' + m.grow + '）', '#9aff5a', true);
  sfxAtA(m, 'alert');
  return true;
}
function aUpdFires(dt) {
  for (let i = A.fires.length - 1; i >= 0; i--) {
    const f = A.fires[i];
    f.t -= dt * (A.rain && !f.acid ? AR.rainFire : 1);
    const R = aThrowR(f.z),
      ru = AR.molotov.ru * R,
      rz = AR.molotov.rz * R,
      dps = (f.acid ? AR.acid.dps : AR.molotov.dps) * aThrowMul();
    if (f.acid) {
      // 酸液離你太近：你也會被腐蝕
      f.hurtT -= dt;
      if (f.z >= AR.acid.nearZ && f.hurtT <= 0) {
        f.hurtT = AR.acid.hurtEvery;
        aPlayerHurt(AR.acid.hurt, 'acid');
        aText(240, 170, '酸液在腳邊', '#9cff7a', true);
      }
    } else aBurnCorpses(f.u, f.z, ru, rz);
    if (f.t <= 0) {
      A.fires.splice(i, 1);
      continue;
    }
    for (const m of aAlive())
      if (m.st !== 'ceil' && m.kind !== 'core' && Math.abs(m.u - f.u) <= ru && Math.abs(m.z - f.z) <= rz) {
        m.burn += dps * dt;
        if (m.burn >= 1) {
          m.burn -= 1;
          aHit(m, 1, { w: f.acid ? 'acid' : 'molotov', stun: 0.1, raw: true });
        }
      }
    for (const p of A.props)
      if (
        !p.dead &&
        !p.P.hang &&
        p.kind !== 'gen' &&
        p.kind !== 'crate' &&
        p.kind !== 'exit' &&
        Math.abs(p.u - f.u) <= ru &&
        Math.abs(p.z - f.z) <= rz
      )
        aHitProp(p, AR.molotov.dps * dt, 'molotov'); // 工事的耐久不會成長，所以火對它們的傷害也不成長
  }
}
/* 被打爆的油桶延遲一下才炸 */
function aUpdBarrels(dt) {
  // 放下去的砲塔：射最近的怪，打完報廢
  for (const p of A.props) {
    if (p.dead || !p.ammo) continue;
    p.fireT -= dt;
    if (p.fireT > 0) continue;
    const m = aFoes()
      .filter(x => x.st !== 'enter' && x.st !== 'hide' && x.st !== 'ceil')
      .sort((x, y) => y.z - x.z)[0];
    if (!m) {
      p.fireT = 0.2;
      continue;
    }
    const q = aPos(m),
      o = aProj(p.u, p.z),
      hy = q.y - m.M.h * q.s * 0.5;
    A.fx.push({ kind: 'tracer', x: o.x, y: o.y - 34 * o.ps, x1: q.x, y1: hy, t: 0, life: 0.08 });
    aHit(m, AR.deploy.dmg, { w: 'turret', zone: 'torso', knock: 0.03, stun: 0.12, hx: q.x, hy });
    sfx.turret();
    p.flash = 0.05;
    p.fireT = AR.deploy.rate;
    if (--p.ammo <= 0) {
      aText(o.x, o.y - 44 * o.ps, '砲塔打完了', '#ffb0a0', true);
      aHitProp(p, 999, 'empty');
    }
  }
  for (let i = A.bombs.length - 1; i >= 0; i--) {
    const b = A.bombs[i];
    b.t -= dt;
    if (b.t <= 0) {
      A.bombs.splice(i, 1);
      const G0 = AR.grenade.boom,
        R = aThrowR(b.z),
        B = { ru: G0.ru * R, rz: G0.rz * R, dmg: G0.dmg }; // 越近範圍越大（傷害的成長在 aBoomAt 裡）
      aBoomAt(b.u, b.z, B, 'grenade', null);
      aBurnCorpses(b.u, b.z, B.ru, B.rz);
    }
  }
  for (const p of A.props)
    if (p.boomT > 0) {
      p.boomT -= dt;
      if (p.boomT <= 0) {
        const q = aProj(p.u, p.z);
        aDebris(q.x, q.y - 10 * q.ps, 16, q.y, ['#a82a1e', '#e0503a', '#ffd23a']);
        aBoomAt(
          p.u,
          p.z,
          Object.assign({}, p.P.boom, { ru: p.P.boom.ru * aThrowR(p.z), rz: p.P.boom.rz * aThrowR(p.z) }),
          p.kind,
          p,
        ); // 場景物件也是越近範圍越大
      }
    }
}
/* 每隻怪：擊退位移、行為 */
function aUpdMonsters(dt) {
  const dark = A.darkK > 0.5 ? AR.dark.spd : 1, // 黑暗中怪更快
    EL = AR.elite,
    cmds = A.mons.filter(m => m.elite === 'commander' && m.st !== 'dead' && m.st !== 'enter');
  // 被抓住：時間到還沒推開就受傷
  if (A.grab) {
    A.grab.t -= dt;
    if (A.grab.m.st === 'dead' || A.grab.m.st === 'hurt') A.grab = null;
    else if (A.grab.t <= 0) {
      aPlayerHurt(EL.grabber.dmg, 'grabber');
      A.grab = null;
    }
  }
  for (const m of A.mons) {
    m.cmd = cmds.some(c => c !== m && Math.abs(c.u - m.u) <= EL.commander.ru && Math.abs(c.z - m.z) <= EL.commander.rz);
    m.lit = Math.max(0, (m.lit || 0) - dt); // 在亮處（模式每幀設定）：變慢、更容易硬直
    if (m.elite === 'shade' && m.st !== 'dead' && m.st !== 'enter' && (m.lit > 0 || A.lightT > 0)) {
      m.hp -= m.maxHp * EL.shade.burn * dt; // 暗影被光燒
      m.flash = 0.05;
      if (Math.random() < dt * 6) aBlood(aPos(m).x + rand(-8, 8), aPos(m).y - m.M.h * aPos(m).s * rand(0.2, 0.9), 2, aPos(m).y);
      if (m.hp <= 0) aKill(m, { w: 'light' });
    }
    if (m.spd0 && !m.M.part && m.kind !== 'boss')
      m.spdMul = m.spd0 * dark * (m.cmd ? EL.commander.spd : 1) * (m.lit > 0 ? AR.dark.litSpd : 1);
    if (A.rules && A.rules.limbs) {
      m.poise = Math.max(0, m.poise - dt * A.rules.limbs.decay);
      if (m.wantFlee && (m.st === 'walk' || m.st === 'cool')) {
        m.wantFlee = false;
        if (m.cover) ((m.cover.occ = null), (m.cover = null));
        m.st = 'retreat';
      }
    }
    if (m.elite === 'screamer' && m.st === 'walk' && !(m.frozen > 0)) {
      m.z = Math.min(m.z, EL.screamer.holdZ); // 不靠近，只會叫
      m.scrT -= dt;
      if (m.scrT <= 0 && m.z > 0.08) {
        m.scrT = EL.screamer.every;
        for (let i = 0; i < EL.screamer.n; i++) A.queue.unshift({ t: A.waveT + 0.4 + i * 0.3, at: 'vent', k: EL.screamer.kind });
        A.queue.sort((a, b) => a.t - b.t);
        const q = aPos(m);
        A.fx.push({ kind: 'pop', x: q.x, y: q.y - m.M.h * q.s * 0.8, r: 60, t: 0, life: 0.5, c: '#ffe060' });
        aText(q.x, q.y - m.M.h * q.s - 16, '尖叫：叫來援軍', '#ffe060', true);
        sfxAtA(m, 'alert');
      }
    }
    m.flash = Math.max(0, m.flash - dt);
    m.slow = Math.max(0, m.slow - dt * 0.45);
    m.burn = Math.max(0, m.burn - dt * 0.2);
    if (m.vz) {
      m.z = clamp(m.z + m.vz * dt, 0, AR.atkZ);
      m.vz *= Math.exp(-dt * 7);
      if (Math.abs(m.vz) < 0.01) m.vz = 0;
    }
    if (m.st === 'dead') {
      m.t += dt;
      if (m.boomT > 0) {
        m.boomT -= dt;
        if (m.boomT <= 0) aBoom(m);
      }
      continue;
    }
    if (m.M.ice && m.ice === undefined) m.ice = m.M.ice.t;
    xPre(m, dt);
    if (m.st === 'dead') continue;
    if (m.M.part) aPart(m, dt);
    else if (m.kind === 'boss' && m.st !== 'enter') aBoss(m, dt);
    else if (m.M.nest) aNest(m, dt);
    else if (m.M.necro) aNecro(m, dt);
    else if (m.M.thief) aThief(m, dt);
    else if (m.frozen > 0)
      m.frozen -= dt; // 結冰：站在原地
    else if (!aHeavy(m, dt) && !aEat(m, dt)) {
      const z0 = m.z,
        u0 = m.u;
      aBruteThrow(m, dt);
      aBehave(m, dt);
      aBlocked(m, dt);
      xMoved(m, z0, u0, dt);
    }
  }
}
/* 擋路的工事（沙包、室內砲塔）：走到它前面的怪會被擋住，然後拆它或繞過去 */
function aBlocked(m, dt) {
  if (m.st !== 'walk' || m.M.part || m.kind === 'boss') return;
  const B = AR.blocking;
  for (const p of A.props) {
    if (p.dead || !p.P.block || m.z > p.z + 0.01 || m.z < p.z - 0.06 || Math.abs(m.u - p.u) > p.P.block) continue;
    m.z = Math.min(m.z, p.z - 0.05);
    if (m.blk !== p) {
      m.blk = p; // 第一次碰到：決定要拆還是繞
      m.detour = Math.random() < (B.detour[m.kind] != null ? B.detour[m.kind] : 0.5);
      m.blkT = B.every * 0.6;
    }
    if (m.detour) {
      const side = m.u >= p.u ? 1 : -1,
        to = clamp(p.u + side * (p.P.block + 0.14), -0.9, 0.9);
      // 要繞過去的那一邊也被別的障礙物擋住：繞不了，只能拆
      if (A.props.some(o => o !== p && !o.dead && o.P.block && Math.abs(o.z - p.z) < 0.08 && Math.abs(to - o.u) < o.P.block)) {
        m.detour = false;
        return;
      }
      m.tu = to;
      m.u += side * dt * 0.35;
    } else {
      m.blkT -= dt;
      if (m.blkT <= 0) {
        m.blkT = B.every;
        sfxAtA(m, 'thud');
        aHitProp(p, B.dmg * (B.kindMul[m.kind] || 1), 'monster');
      }
    }
    return;
  }
}
/* 怪彼此推擠；清掉已經倒下很久的 */
function aUpdCrowd(dt) {
  const L = aFoes().filter(m => m.st !== 'ceil' && m.st !== 'hide' && m.st !== 'peek');
  for (let i = 0; i < L.length; i++)
    for (let j = i + 1; j < L.length; j++) {
      const a = L[i],
        b = L[j];
      if (a.kind === 'boss' || b.kind === 'boss') continue;
      if (Math.abs(a.z - b.z) < 0.07) {
        const du = a.u - b.u,
          sep = (a.M.hw + b.M.hw) / 170;
        if (Math.abs(du) < sep) {
          const pu = (du >= 0 ? 1 : -1) * dt * 0.45;
          a.u = clamp(a.u + pu, -0.95, 0.95);
          b.u = clamp(b.u - pu, -0.95, 0.95);
        }
      }
    }
  for (let i = A.mons.length - 1; i >= 0; i--) {
    const m = A.mons[i];
    if (m.st === 'dead' && (m.gib || m.gone || m.t > (m.M.part ? 1.4 : AR.gore.corpseStay))) {
      if (!m.gib && !m.stamped && !m.M.part) aDecalCorpse(m);
      if (!(m.boomT > 0)) A.mons.splice(i, 1);
    }
  }
}
/* 拆除者找下一個要拆的工事（最近的沙包、砲塔、掩體…），沒有就算了 */
function aWreckTarget(m) {
  const ok = { sandbag: 1, turret: 1, cover: 1, pew: 1, rack: 1, locker: 1 };
  let best = null,
    bd = 9;
  for (const p of A.props) {
    if (p.dead || !ok[p.kind]) continue;
    const dd = Math.abs(p.u - m.u) + Math.abs(p.z - m.z);
    if (dd < bd) ((bd = dd), (best = p));
  }
  if (best) ((m.tg = best), (m.tu = best.u));
}
/* 把一具屍體叫起來：原本是什麼怪就是什麼怪（大型的變成遊蕩者），血量是 frac 比例 */
function aRevive(c, frac, text, by) {
  const i = A.corpses.indexOf(c);
  if (i < 0) return null;
  A.corpses.splice(i, 1);
  for (const o of A.mons)
    if (o.st === 'dead' && !o.stamped && Math.abs(o.u - c.u) < 0.02 && Math.abs(o.z - c.z) < 0.02) o.gone = true; // 地上那具收掉
  const M0 = AR.monsters[c.k],
    kind = !M0 || M0.part || M0.nest || M0.necro || c.k === 'boss' || c.k === 'brute' ? 'shambler' : c.k,
    m = aSpawn(kind, 'door');
  m.elite = null;
  m.st = 'hurt'; // 先晃一下再開始走
  m.t = 0.7;
  m.u = m.tu = c.u;
  m.z = c.z;
  m.hp = Math.max(1, m.maxHp * frac);
  m.revived = true;
  m.raisedBy = by || 0; // 是誰叫起來的（喚屍者靠牠們擋子彈）
  const p = aProj(c.u, c.z);
  A.fx.push({ kind: 'pop', x: p.x, y: p.y - 10 * p.s, r: 26 * p.s, t: 0, life: 0.4, c: '#9cff7a' });
  if (text) aText(p.x, p.y - 44 * p.s, text, '#9cff7a', true);
  TL.ev('revive', { k: kind });
  return m;
}
/* 竊賊：盯著你蓄力，伸舌頭捲走一把槍；得手之後只會躲和逃 */
function aThief(m, dt) {
  const N = AR.thief,
    q = aPos(m),
    top = q.y - m.M.h * q.s - 12;
  if (m.away) {
    m.t -= dt; // 縮在場外
    if (m.t <= 0) {
      m.away = false;
      m.st = 'walk';
      m.z = 0.03;
      m.u = m.tu = rand(-0.7, 0.7);
      m.fleeHp = m.hp - m.maxHp * N.fleeAt;
    }
    return;
  }
  m.anim += dt * 1.6;
  // 只剩牠了：丟下槍逃走（不然這一波結束不了）
  if (m.loot && !A.queue.length && aFoes().every(x => x.M.thief) && !aHook('thiefStay', m)) {
    aLootBack(m, q.x, top);
    aText(q.x, top - 14, '牠丟下槍逃了', '#ffb0a0', true);
    m.st = 'dead';
    m.t = 0;
    m.gone = true;
    A.thiefN = Math.max(0, A.thiefN - 1);
    return;
  }
  if (m.st === 'enter' || m.st === 'hurt') {
    m.t -= dt;
    if (m.t <= 0) m.st = 'walk';
    return;
  }
  if (m.st === 'retreat') {
    m.z -= dt * 0.5; // 往入口逃
    if (m.z <= 0.02) {
      if (!aHook('onRetreat', m)) {
        m.away = true; // 模式沒有別的地方讓牠躲：縮到場外，過一陣子回來
        m.t = rand(N.away[0], N.away[1]);
        m.u = 9;
      }
    }
    return;
  }
  if (m.loot) {
    // 得手了：躲在遠處，被打痛就逃
    if (m.hp <= m.fleeHp) {
      m.st = 'retreat';
      aText(q.x, top, '牠要逃了！', '#ffd24a', true);
      return;
    }
    if (!m.cover) {
      const c = aFreeCover(); // 有掩體就躲到後面
      if (c) ((m.cover = c), (c.occ = m), (m.tu = c.u));
    }
    const tz = m.cover && !m.cover.dead ? m.cover.z - 0.045 : 0.16;
    m.u += clamp(m.tu - m.u, -dt * 0.4, dt * 0.4);
    m.z += clamp(tz - m.z, -dt * 0.2, dt * 0.2);
    if (!m.cover && Math.abs(m.tu - m.u) < 0.03) m.tu = rand(-0.75, 0.75);
    return;
  }
  if (m.st === 'windup') {
    m.t -= dt;
    if (m.hp <= m.windHp - N.breakDmg) {
      m.st = 'hurt';
      m.t = 0.9;
      m.retryT = N.retry;
      aText(q.x, top, '打斷！', '#7fe0c0', true);
      sfx.stagger();
    } else if (m.t <= 0) {
      const pool = A.owned.filter(x => x !== A.weapon);
      if (!pool.length) {
        m.st = 'walk';
        m.retryT = N.retry;
        return;
      }
      const k = aPick(pool),
        f = aFrame(m);
      A.owned.splice(A.owned.indexOf(k), 1);
      m.loot = k;
      A.stolen.push(k);
      m.fleeHp = m.hp - m.maxHp * N.fleeAt;
      A.fx.push({
        kind: 'tongue',
        x0: q.x + (f.head ? f.head.x * q.s : 0),
        y0: q.y + (f.head ? f.head.y * q.s : -40 * q.s),
        x1: 360,
        y1: 250,
        t: 0,
        life: 0.3,
      });
      aText(240, 130, aWbase(k).name + '被捲走了！殺掉牠拿回來', '#ffd24a', true);
      sfx.alert();
      A.shake = Math.max(A.shake, 0.5);
      TL.ev('steal', { k });
      m.st = 'retreat';
    }
    return;
  }
  // 還沒得手：走到定點，盯著你蓄力
  if (m.z < N.holdZ) m.z = Math.min(N.holdZ, m.z + Math.max(0.05, m.M.spd) * m.spdMul * dt);
  m.u += clamp(m.tu - m.u, -dt * 0.3, dt * 0.3);
  m.retryT -= dt;
  if (m.retryT <= 0 && m.z >= N.holdZ - 0.02 && A.owned.length > 1) {
    m.st = 'windup';
    m.t = N.wind;
    m.windHp = m.hp;
    aText(q.x, top, '牠盯上你的槍 — 打斷牠！', '#ffd24a', true);
    sfxAtA(m, 'alert');
  }
}
/* 喚屍者：站在遠處，舉手把屍體叫起來；受傷到一定程度就逃出去，過一陣子再回來 */
function aNecro(m, dt) {
  const N = AR.necro,
    q = aPos(m);
  if (m.away) {
    m.t -= dt; // 在場外
    if (m.t <= 0) {
      m.away = false;
      m.st = 'walk';
      m.z = 0.03;
      m.u = m.tu = aEntPos(A.stage.ents.find(e => e.type === 'door')).u + rand(-0.2, 0.2);
      m.fleeHp = m.hp - m.maxHp * N.fleeAt;
      m.castT = 2;
      aText(aPos(m).x, 110, '喚屍者回來了', '#ffb0a0', true);
      sfxAtA(m, 'alert');
    }
    return;
  }
  m.anim += dt * 1.2;
  if (m.hp <= m.fleeHp && m.st !== 'retreat' && (m.flees || 0) < N.maxFlee) {
    m.flees = (m.flees || 0) + 1; // 最多逃幾次，之後就死戰到底
    m.st = 'retreat';
    aText(q.x, q.y - m.M.h * q.s - 12, '牠要逃了 — 追著打！', '#ffd24a', true);
  }
  if (m.st === 'retreat') {
    m.z -= dt * 0.3;
    if (m.z <= 0.02) {
      m.away = true;
      m.t = rand(N.back[0], N.back[1]);
      m.u = 9; // 移到場外，範圍傷害打不到
      aText(q.x, 100, '躲起來了…牠會回來', '#ffb0a0', true);
    }
    return;
  }
  if (m.st === 'hurt' || m.st === 'enter') {
    m.t -= dt; // 進門的動作、或被打到的硬直：時間到就回到平常的狀態（之前進門沒有倒數，牠會卡在門口）
    if (m.t <= 0) m.st = 'walk';
    return;
  }
  if (m.st === 'windup') {
    // 施法中：手舉著。被打掉夠多血就中斷
    m.t -= dt;
    if (Math.random() < dt * 14)
      A.parts.push({
        x: q.x + rand(-10, 10) * q.s,
        y: q.y - m.M.h * q.s * rand(0.6, 1.1),
        vx: 0,
        vy: -30,
        g: -20,
        floorY: 999,
        life: 0.5,
        t: 0,
        c: '#9cff7a',
        s: 1,
      });
    if (m.hp <= m.castHp - N.breakDmg) {
      m.st = 'hurt';
      m.t = 1;
      m.castT = N.every * 0.6;
      aText(q.x, q.y - m.M.h * q.s - 12, '打斷！', '#7fe0c0', true);
      sfx.stagger();
    } else if (m.t <= 0) {
      const near = A.corpses.slice().sort((x, y) => Math.abs(x.u - m.u) + x.z - (Math.abs(y.u - m.u) + y.z));
      let n = 0;
      for (const c of near.slice(0, N.raise)) if (aRevive(c, N.hpFrac, n++ ? '' : '屍體站起來了', m.id)) sfxAtA(m, 'alert');
      if (!n)
        for (let i = 0; i < N.summon.n; i++) {
          const s = aSpawn(N.summon.kind, 'door'); // 沒有屍體可以叫：直接叫幾隻小的出來
          s.raisedBy = m.id;
        }
      m.st = 'walk';
      m.castT = N.every;
    }
    return;
  }
  // 平常：走到定點站著，左右慢慢晃
  if (m.z < N.holdZ) m.z = Math.min(N.holdZ, m.z + Math.max(0.05, m.M.spd) * m.spdMul * dt);
  m.u += clamp(m.tu - m.u, -dt * 0.15, dt * 0.15);
  if (Math.abs(m.tu - m.u) < 0.02) m.tu = rand(-0.5, 0.5);
  m.castT -= dt;
  if (m.castT <= 0 && m.z >= N.holdZ - 0.02) {
    m.st = 'windup';
    m.t = N.cast * (m.maimed ? 1.6 : 1); // 手廢了施法變慢
    m.castHp = m.hp;
    aText(q.x, q.y - m.M.h * q.s - 12, '喚屍中 — 打斷牠！', '#ffd24a', true);
    sfxAtA(m, 'spit');
  }
}
/* 蟲巢：維持一群繞著牠飛的飛蟲（會往準心聚過來擋子彈），每隔一陣子派一隻俯衝咬人 */
function aNest(m, dt) {
  const N = AR.nest,
    k = 1 - m.hp / m.maxHp,
    q = aPos(m),
    cx = q.x,
    cy = q.y - m.M.h * q.s * 0.55,
    mo = aMouse(),
    guard = Math.hypot(mo.x - cx, mo.y - cy) < N.guard,
    orb = A.projs.filter(p => p.orbit && !p.dead);
  if (m.st !== 'walk') {
    m.t -= dt; // 被打到硬直：很快恢復，不會被推走
    if (m.t <= 0) m.st = 'walk';
  }
  for (const b of orb) {
    b.a += dt * b.w;
    const ox = cx + Math.cos(b.a * b.fx + b.ph) * b.rx,
      oy = cy + Math.sin(b.a * b.fy) * b.ry,
      g = guard && b.guard ? 0.7 : 0; // 準心靠近本體：一部分飛蟲擠到準心前面
    b.x += (lerp(ox, mo.x + Math.cos(b.ph + b.a * 3) * 9, g) - b.x) * Math.min(1, dt * 9);
    b.y += (lerp(oy, mo.y + Math.sin(b.ph + b.a * 3) * 7, g) - b.y) * Math.min(1, dt * 9);
  }
  m.bugT -= dt;
  if (m.bugT <= 0 && orb.length < lerp(N.keep[0], N.keep[1], k)) {
    m.bugT = N.hatch;
    A.projs.push({
      kind: 'bug',
      orbit: true,
      guard: Math.random() < 0.8,
      x: cx,
      y: cy,
      a: rand(0, 6),
      w: rand(1.6, 3),
      fx: rand(0.7, 1.4),
      fy: rand(0.8, 1.7),
      ph: rand(0, 6.28),
      rx: rand(18, 64) * q.s,
      ry: rand(10, 40) * q.s,
      r: 5,
      hp: 1,
      dmg: N.bugDmg,
      by: 'bug',
      t: 0,
      dur: N.diveDur,
      arc: 0,
      s0: 1,
      s1: 2.6,
    });
  }
  m.diveT -= dt;
  if (m.diveT <= 0 && orb.length) {
    m.diveT = lerp(N.dive[0], N.dive[1], k);
    const b = aPick(orb);
    b.orbit = false;
    b.x0 = b.x;
    b.y0 = b.y;
    b.x1 = 240 + rand(-50, 50);
    b.y1 = 232;
    b.arc = rand(-24, 30);
    b.t = 0;
    sfxAtA(m, 'spit');
  }
}
/* 酸液、石塊、骨刺：到達就打中玩家 */
function aUpdProjectiles(dt) {
  for (let i = A.projs.length - 1; i >= 0; i--) {
    const pr = A.projs[i];
    if (pr.orbit && !pr.dead) continue; // 還在繞圈的飛蟲由蟲巢管（aNest）
    pr.t += dt;
    if (pr.dead) {
      A.projs.splice(i, 1);
      continue;
    }
    if (pr.t >= pr.dur) {
      A.projs.splice(i, 1);
      if (pr.kind === 'acid') {
        A.acid = 2.6;
        sfx.spit();
      }
      if (pr.kind === 'web') {
        A.rootT = AR.webTime; // 被蛛網黏住
        aText(240, 150, A.ui.lights ? '被蛛網黏住：暫時不能轉身' : '被蛛網黏住：暫時不能換槍', '#e8e8f0', true);
        sfx.spit();
      } else aPlayerHurt(pr.dmg, pr.by);
    }
  }
}
/* 檢查目標與清場，進下一波或結束遭遇 */
function aUpdClear(dt) {
  const o = A.obj,
    last = A.wave >= A.enc.waves.length - 1,
    empty = !A.queue.length && !aAlive().length && !(o && o.done === false); // done===false＝有還沒達成的目標，不算清場
  if (empty && last && o && o.kind === 'search' && o.found < o.need) {
    A.reinfT -= dt;
    if (A.reinfT <= 0) {
      A.reinfT = 7;
      A.banner = '把物資箱打開才能走';
      A.bannerT = 1.6;
      for (let i = 0; i < 3; i++)
        A.queue.push({ t: A.waveT + i * 0.7, at: 'door', k: Math.random() < 0.5 ? 'shambler' : 'runner' });
    }
  } else if (empty && A.phase === 'wave') {
    TL.ev('enc', { wave: A.wave, clear: 1, t: +A.waveT.toFixed(1), hp: A.hearts });
    if (!last) {
      if (A.hearts < A.maxHearts && A.enc.perksBetween) A.hearts = Math.min(A.maxHearts, A.hearts + AR.waveHeal);
      if (A.enc.perksBetween) aOfferPerks();
      else aNextWave();
    } else {
      A.phase = 'clear';
      A.endT = 0;
      A.hold = false;
      A.banner = A.enc.final ? '' : '安全了';
      A.bannerT = 1.5;
      sfx.wave();
    }
  }
}
/* ---------------- 補給、無限出怪、非清怪目標 ---------------- */
function aLoot(x, y) {
  const L = AR.loot,
    opts = [];
  if (A.molotov < AR.molotov.max) opts.push(['molotov', L.molotov]);
  if (A.grenade < AR.grenade.max) opts.push(['grenade', L.grenade]);
  for (const it of ['flash', 'frost', 'herb', 'decoy', 'mine', 'trap']) if (A[it] < AR[it].max) opts.push([it, L[it]]);
  if (A.kits < AR.deploy.max && !A.ui.noKits) opts.push(['turret', L.turret]);
  opts.push(['part', L.part]);
  opts.push(['ammo', L.ammo]);
  if (A.hearts < A.maxHearts) opts.push(['heal', L.heal]);
  aHook('lootOptions', opts);
  let tot = 0;
  for (const o of opts) tot += o[1];
  let r = Math.random() * tot,
    k = opts[0][0];
  for (const o of opts) {
    r -= o[1];
    if (r <= 0) {
      k = o[0];
      break;
    }
  }
  let msg;
  if (k === 'part') msg = '插件：' + AR.mods.parts[aGivePart()].name + '（白天或休息時改裝）';
  else if (k === 'turret') {
    A.kits++;
    msg = '攜帶式砲塔 +1（C）';
  } else if (k === 'flash' || k === 'frost' || k === 'herb') {
    A[k]++;
    msg = { flash: '閃光彈 +1（F）', frost: '冰霜彈 +1（B）', herb: '草藥 +1（N）' }[k];
  } else if (X_NAME[k]) {
    A[k]++;
    msg = X_NAME[k] + ' +1';
  } else if (k === 'grenade') {
    A.grenade++;
    msg = '手榴彈 +1';
  } else if (k === 'molotov') {
    A.molotov++;
    msg = '汽油彈 +1';
  } else if (k === 'ammo') {
    if (A.rules) msg = aGiveAmmo() || '子彈都是滿的';
    else {
      for (const w of A.owned) if (aWbase(w).reserve > 0) A.ws[w].reserve = aWbase(w).reserve; // 簡單難度：撿到彈藥全部補滿
      msg = '備彈回滿';
    }
  } else if (k === 'heal') {
    A.hearts++;
    msg = '回 1 心';
  } else if (k === 'scrap') {
    A.scrap += 4;
    msg = '零件 +4';
  } else msg = aHook('lootTake', k);
  aText(x, y - 12, msg, '#9cff7a', true);
  sfx.pickup();
  TL.ev('loot', { k });
  for (let i = 0; i < 8; i++)
    A.parts.push({ x, y, vx: rand(-50, 50), vy: rand(-90, -20), g: 200, floorY: 999, life: 0.6, t: 0, c: '#9cff7a', s: 1 });
}
function aGoalDone(msg) {
  const o = A.obj;
  if (!o || o.done) return;
  o.done = true;
  A.fleeAll = true;
  A.endless = null;
  A.queue = [];
  A.banner = msg;
  A.bannerT = 1.8;
  sfx.wave();
  TL.ev('goal', { k: o.kind, t: +A.waveT.toFixed(1) });
  for (const m of A.mons)
    if (m.st !== 'dead' && !m.M.part) {
      if (m.st === 'ceil' || m.st === 'wallup') {
        m.st = 'dead';
        m.t = 9;
        m.gone = true;
      } else {
        m.st = 'flee';
        if (m.cover) {
          m.cover.occ = null;
          m.cover = null;
        }
      }
    }
  A.projs = [];
}
function aExtrasUpdate(dt) {
  // 無限出怪
  const E = A.endless;
  if (E) {
    // 突圍：一陣一陣來，中間有空檔可以打木板
    if (A.obj && A.obj.kind === 'breakout' && !A.obj.done) {
      const P = AR.pulse,
        ph = A.waveT % (P.surge + P.lull),
        lull = ph >= P.surge;
      if (lull && !E.lull) {
        A.banner = '空檔 — 快打木板！';
        A.bannerSub = '';
        A.bannerT = 1.4;
      }
      E.lull = lull;
    } else E.lull = false;
    if (!E.lull) A.endlessT -= dt;
    if (!E.lull && A.endlessT <= 0 && aFoes().length < aMaxAlive()) {
      const k = E.pool[(Math.random() * E.pool.length) | 0],
        c = ROUTE.waveGen.cost[k] || 1;
      aSpawn(
        k,
        k === 'crawler'
          ? 'vent'
          : k === 'climber'
            ? Math.random() < 0.5
              ? 'winL'
              : 'winR'
            : ['door', 'winL', 'winR'][(Math.random() * 3) | 0],
      );
      A.endlessT = (c * E.rate * rand(0.8, 1.2)) / ((A.rules && A.rules.countMul) || 1);
    }
  }
  // 目標
  const o = A.obj;
  if (o && o.kind === 'survive' && !o.done) {
    o.t -= dt;
    if (o.t <= 0) aGoalDone('撐過去了 — 牠們退了');
  }
  if (o && o.kind === 'hunt' && !o.done && !o.leader) {
    o.t -= dt;
    if (o.t <= 0) {
      const H = AR.goals.hunt,
        deep = A.enc.depth >= H.deep.from,
        necro = A.enc.depth >= H.necro.from && Math.random() < H.necro.chance,
        m = aSpawn(necro ? 'necro' : deep ? H.deep.kind : H.kind, 'door');
      m.leader = true;
      m.elite = null;
      if (necro) m.fleeHp = m.hp - m.maxHp * AR.necro.fleeAt;
      else m.hp = m.maxHp = m.M.hp * (deep ? H.deep.hpMul : H.hpMul);
      o.leader = m;
      A.banner = '首領出現了';
      A.bannerT = 1.6;
      sfx.boss();
    }
  }
  // 烏鴉
  A.birdT -= dt;
  if (A.birdT <= 0) {
    A.birdT = rand(AR.bird.every[0], AR.bird.every[1]);
    const d = Math.random() < 0.5 ? 1 : -1,
      rat = Math.random() < AR.bird.ratChance; // 老鼠沿著牆腳跑，烏鴉在空中飛
    A.birds.push({
      rat,
      x: d > 0 ? -12 : LW + 12,
      y: rat ? FLOOR0 + 5 : rand(48, 96),
      y0: 0,
      vx: d * (rat ? rand(AR.bird.ratSpeed[0], AR.bird.ratSpeed[1]) : rand(AR.bird.speed[0], AR.bird.speed[1])),
      t: rand(0, 6),
      dead: false,
    });
    sfx.candle();
  }
  for (let i = A.birds.length - 1; i >= 0; i--) {
    const b = A.birds[i];
    b.t += dt;
    b.x += b.vx * dt;
    if (b.rat) {
      if (Math.sin(b.t * 2.3) > 0.86) b.x -= b.vx * dt; // 偶爾停下來聞一聞
    } else b.y += Math.sin(b.t * 5) * 22 * dt;
    if (b.dead || b.x < -20 || b.x > LW + 20) A.birds.splice(i, 1);
  }
}
/* 最後一波清完之後 */
function aAfterClear() {
  A.cleared++;
  if (A.enc.final) {
    A.phase = 'win';
    A.endT = 0;
    A.score += A.hearts * 200;
    TL.ev('end', { result: 'win', score: A.score, mode: A.mode });
    aHook('onEnd', true);
    saveMeta();
    sfx.win();
    return;
  }
  if (A.enc.onClear) A.enc.onClear();
}
/* ---------------- 三選一 ---------------- */
function aOfferPerks(then) {
  const weps = ['shotgun', 'smg', 'magnum', 'nailgun'].filter(k => A.arsenal.indexOf(k) < 0),
    pool = ['ammo', 'crit', 'molotov', 'part', 'scrap', 'scrap']; // 傷害、彈匣、裝填改成每把槍各自花零件升級
  if (!A.ui.noKits) pool.push('turret');
  if (!A.mod.holster && A.owned.length > 1) pool.push('holster');
  if (A.hearts < A.maxHearts) pool.push('heal', 'heal');
  let pick = [];
  if (A.owned.length === 1)
    pick = weps.slice(0, 3); // 還只有手槍：三把武器選一把
  else {
    if (weps.length) pick.push(weps[(Math.random() * weps.length) | 0]);
    while (pick.length < 3) {
      const k = pool[(Math.random() * pool.length) | 0];
      if (pick.indexOf(k) < 0) pick.push(k);
    }
  }
  A.perks = pick;
  A.perkThen = then || null;
  A.phase = 'perk';
  A.hold = false;
  A.reloading = 0;
  sfx.pickup();
}
function aApplyPerk(k) {
  const P = AR.perks[k];
  TL.ev('perk', { k, wave: A.wave });
  if (P.weapon) {
    if (A.arsenal.indexOf(P.weapon) < 0) A.arsenal.push(P.weapon);
    if (A.owned.indexOf(P.weapon) < 0 && A.owned.length < 3) {
      A.owned.push(P.weapon);
      aSortOwned();
    }
    if (A.owned.indexOf(P.weapon) >= 0) A.weapon = P.weapon; // 已經帶滿三把：先放著，到改裝畫面換
  } else if (k === 'heal') A.hearts = Math.min(A.maxHearts, A.hearts + 3);
  else if (k === 'ammo') {
    for (const w of AR.weaponOrder) A.ws[w].reserve = aWbase(w).reserve;
  } else if (k === 'mag') A.mod.mag += 0.25;
  else if (k === 'reload') A.mod.reload *= 0.8;
  else if (k === 'dmg') A.mod.dmg += 0.1;
  else if (k === 'crit') A.mod.crit += 0.4;
  else if (k === 'part') aGivePart();
  else if (k === 'scrap') A.scrap += 12;
  else if (k === 'holster') A.mod.holster = true;
  else if (k === 'turret') A.kits = Math.min(AR.deploy.max, A.kits + 1);
  else if (k === 'molotov') A.molotov = Math.min(AR.molotov.max, A.molotov + 2);
  else if (k === 'shove') {
    A.shoveCdMax = Math.max(1, A.shoveCdMax - 1);
    A.shoveMul += 0.3;
  }
  for (const w of A.owned) {
    const d = aWdef(w);
    A.ws[w].mag = d.mag;
  }
}
/* 帶著的槍照玩家排的順序排（改裝畫面可以調；決定 1、2、3 鍵各是哪一把） */
function aSortOwned() {
  A.owned.sort((x, y) => A.order.indexOf(x) - A.order.indexOf(y));
}
/* 竊賊身上的槍回到玩家手上（牠死了、或丟下槍逃走） */
function aLootBack(m, x, y) {
  const k = m.loot;
  if (!k) return;
  m.loot = null;
  const i = A.stolen.indexOf(k);
  if (i >= 0) A.stolen.splice(i, 1);
  if (A.owned.indexOf(k) < 0) A.owned.push(k);
  aSortOwned();
  aText(x == null ? 240 : x, y == null ? 140 : y, '拿回' + aWbase(k).name, '#9cff7a', true);
  sfx.pickup();
}
/* 被搶走的槍還回來（一場遭遇或一夜結束時） */
function aReturnStolen() {
  for (const k of A.stolen) if (A.owned.indexOf(k) < 0 && A.owned.length < 3) A.owned.push(k);
  aSortOwned();
  A.stolen = [];
}
/* 帶／不帶這把槍（最多三把、至少一把）。回傳有沒有成功 */
function aCarryToggle(k) {
  const i = A.owned.indexOf(k);
  if (i >= 0 && A.owned.length > 1) A.owned.splice(i, 1);
  else if (i < 0 && A.owned.length < 3 && A.arsenal.indexOf(k) >= 0) A.owned.push(k);
  else return false;
  aSortOwned();
  if (A.owned.indexOf(A.weapon) < 0) A.weapon = A.owned[0];
  return true;
}
/* 給一份子彈：帶著的槍裡備彈比例最低的那一把，補一次「買子彈」的量。回傳訊息；都滿了回傳 null */
function aGiveAmmo() {
  const c = A.owned
    .filter(k => AR.mods.ammo[k] && A.ws[k].reserve < aWbase(k).reserve)
    .sort((x, y) => A.ws[x].reserve / aWbase(x).reserve - A.ws[y].reserve / aWbase(y).reserve)[0];
  if (!c) return null;
  A.ws[c].reserve = Math.min(aWbase(c).reserve, A.ws[c].reserve + AR.mods.ammo[c][0]);
  return aWbase(c).name + '子彈 +' + AR.mods.ammo[c][0];
}
/* 給一個隨機插件（優先給手上的槍裝得上的），放進背包 */
function aGivePart(x, y) {
  const P = AR.mods.parts,
    ids = Object.keys(P),
    fit = ids.filter(id => P[id].for.some(w => A.owned.indexOf(w) >= 0)),
    have = id => A.partsBag.indexOf(id) >= 0 || AR.weaponOrder.some(w => A.wmods[w][P[id].slot] === id),
    fresh = fit.filter(id => !have(id)), // 先給還沒有的，都有了才會重複
    id = aPick(fresh.length ? fresh : fit.length ? fit : ids);
  A.partsBag.push(id);
  TL.ev('part', { id });
  if (x !== undefined) aText(x, y, '插件：' + P[id].name, '#7ad0ff', true);
  return id;
}
function aTakePerk(k) {
  aApplyPerk(k);
  A.perks = null;
  sfx.build();
  const th = A.perkThen;
  A.perkThen = null;
  if (th) th();
  else aNextWave();
}
/* ---------------- 輸入（由 js/main.js 轉進來；mx,my 為 960×540 座標） ---------------- */
function aPerkRects() {
  return (A.perks || []).map((k, i) => ({ x: 150 + i * 230, y: 170, w: 200, h: 220, k }));
}
/* 畫面最下面的面板：武器格、可以拖出去的道具、推擊，以及模式自己加的開關（hooks.panelChips）。
   回傳每一格的位置；畫（aDrawActionBar）和點（arenaDown）共用。 */
const PANEL_Y = 478;
function aPanel() {
  const R = [];
  let x = 8;
  for (const k of A.owned) {
    R.push({ t: 'weapon', k, x, y: 484, w: 80, h: 50 });
    x += 84;
  }
  x += 6;
  const items = [
    ['molotov', 'G', A.molotov],
    ['grenade', 'V', A.grenade],
    ['flash', 'F', A.flash],
    ['frost', 'B', A.frost],
    ['herb', 'N', A.herb],
    ['decoy', 'X', A.decoy],
    ['mine', 'Y', A.mine],
    ['trap', 'U', A.trap],
  ];
  if (!A.ui.noKits) items.push(['turret', 'C', A.kits]);
  for (const [k, key, n] of items) {
    R.push({ t: 'item', k, key, n, x, y: 484, w: 35, h: 50 });
    x += 38;
  }
  x += 6;
  for (const c of aHook('panelChips') || []) {
    R.push(Object.assign({ t: 'chip', x, y: 484, w: 44, h: 50 }, c));
    x += 48;
  }
  return R;
}
/* 用掉一個道具，丟／放在準心的位置（快捷鍵和拖曳放開都走這裡） */
function aUseItem(k) {
  if (xUse(k)) return;
  if (k === 'molotov') aThrow();
  else if (k === 'grenade') aThrowGrenade();
  else if (k === 'turret') aDeployTurret();
  else if (k === 'flash') aFlash();
  else if (k === 'frost') aThrowFrost();
  else if (k === 'herb') aHerb();
}
function arenaDown(button, mx, my) {
  if (A.phase === 'perk') {
    if (A.benchBtn && hitBtn(mx, my, A.benchBtn)) {
      benchOpen();
      return;
    }
    for (const r of aPerkRects())
      if (inBox(mx, my, r)) {
        aTakePerk(r.k);
        return;
      }
    return;
  }
  if (aHook('pointerDown', button, mx, my)) return;
  if (A.phase === 'dead' || A.phase === 'win') {
    if (A.endT < 0.8) return;
    if (inBox(mx, my, { x: 380, y: 400, w: 200, h: 36 })) {
      TL.download();
      return;
    }
    goTitle();
    return;
  }
  if (button === 2) {
    aShove();
    return;
  }
  if (button === 0) {
    if (my > PANEL_Y) {
      // 點在面板上：換槍、開關，或抓起一個道具開始拖
      const c = A.phase === 'wave' && aPanel().find(r => inBox(mx, my, r));
      if (c && c.t === 'weapon') aSwitch(c.k);
      else if (c && c.t === 'item' && c.n > 0) A.drag = { k: c.k };
      else if (c && c.t === 'chip' && c.act) c.act();
      return;
    }
    A.hold = true;
    aFire();
  }
}
function arenaUp(button) {
  if (A && button === 0 && A.drag) {
    if (G.mouse.y < PANEL_Y) aUseItem(A.drag.k); // 拖到場上放開＝丟在那裡；放回面板上＝取消
    A.drag = null;
  }
  if (A && button === 0) A.hold = false;
}
function arenaKey(e) {
  const k = e.key.toLowerCase();
  if (A.phase === 'perk') {
    const n = +e.key;
    if (n >= 1 && n <= 3 && A.perks[n - 1]) aTakePerk(A.perks[n - 1]);
    return;
  }
  if (k === 'k') {
    TL.mark();
    aText(aMouse().x, aMouse().y - 20, '已標記', '#7ad0ff');
    return;
  }
  if (k === 'l' && (A.phase === 'dead' || A.phase === 'win')) {
    TL.download();
    return;
  }
  if (A.phase !== 'wave') return;
  if (aHook('keyDown', e, k)) return;
  const w = A.owned[+e.key - 1];
  if (w) {
    aSwitch(w);
    return;
  }
  if (k === 'e') A.useKey = true; // 按住：打開準心指著的物資箱
  if (k === 'r') aStartReload();
  else if (k === 'f' || e.key === ' ') {
    e.preventDefault();
    aShove();
  } else if (k === 'g') aUseItem('molotov');
  else if (k === 'v') aUseItem('grenade');
  else if (k === 'c') aUseItem('turret');
  else if (k === 'b') aUseItem('frost');
  else if (k === 'n') aUseItem('herb');
  else if (k === 'x') aUseItem('decoy');
  else if (k === 'y') aUseItem('mine');
  else if (k === 'u') aUseItem('trap');
  else if (k === 'q') {
    const i = A.owned.indexOf(A.weapon);
    aSwitch(A.owned[(i + 1) % A.owned.length]);
  }
}
function arenaKeyUp(e) {
  if (A && e.key.toLowerCase() === 'e') A.useKey = false;
  aHook('keyUp', e.key.toLowerCase());
}
