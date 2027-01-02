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
  return (
    Math.pow(hp, AR.throwables.throwPow) * (A.enc.hpMul || 1) * (1 + Math.max(0, A.wave) * (A.enc.waveHp || 0)) * aSkill('boom')
  );
}
/* 爆炸與火對「這一隻」的倍率。一般的怪用上面那個（跟著四倍血一起長）；
   BOSS 和牠們的部位沒有長到四倍，只照牠們自己的血量倍率算——不然一發榴彈等於打掉 BOSS 一成多的血 */
function aThrowMulFor(m) {
  if (!(m.M.phased || m.kind === 'boss' || m.M.part)) return aThrowMul();
  const H = (A.rules && A.rules.hp) || {};
  return (H[m.M.part ? 'hive' : m.kind] || 1) * aSkill('boom');
}
/* 投擲物的範圍倍率：丟得越近（z 越大）範圍越大 */
const aThrowR = z => lerp(AR.throwables.near[0], AR.throwables.near[1], clamp(z, 0, 1));
const aMaxAlive = () => (A.rules && A.rules.maxAlive) || AR.maxAlive;
/* 這把槍的某一項升級的設定：共用的（mods.upgrades）加上這把槍自己的覆寫（武器資料的 up，例如榴彈槍的彈匣是一級加一發、最多兩級；特性 sig 的名稱與說明） */
function aUp(k, u) {
  const W = aWbase(k);
  return Object.assign({}, AR.mods.upgrades[u], u === 'sig' ? W.sig : null, (W.up || {})[u]);
}
/* 蓄力重擊時亮出來的要害在畫面上的位置：[{x, y, r}]（手是左右兩個）。畫圈和「準心在不在圈裡」都用它 */
function aHvSpots(m) {
  const q = aPos(m),
    s = q.s,
    Z = m.hv.zone,
    zy = Z === 'maw' ? m.M.maw.y / m.M.h : Z === 'head' ? 0.88 : Z === 'leg' ? 0.16 : 0.58,
    zx = Z === 'arm' ? m.M.hw * s * 0.8 : 0,
    r = AR.heavyHit.ring[0] + (m.hv.t / AR.heavyHit.wind) * AR.heavyHit.ring[1]; // 黃圈：一開始大，越縮越小
  return (zx ? [-zx, zx] : [0]).map(dx => ({ x: q.x + dx, y: q.y - m.M.h * s * zy, r }));
}
/* 準心是不是指著某隻怪亮出來的要害 */
const aHvAimed = (m, px, py) => !!m.hv && aHvSpots(m).some(c => Math.hypot(px - c.x, py - c.y) <= Math.max(11, c.r));
/* 找一個沒被擋住的位置：同一排或更靠近你的高大物件（貨架、長椅、掩體、沙包）會把後面的東西整個遮住——
   先往旁邊挪；整排都被擋住就往前拉到那些東西的前面。回傳 [u, z] */
function aClearAt(u, z, hw) {
  const hid = (x, zz) =>
    A.props.some(p => !p.dead && (p.P.cover || p.P.block) && p.z > zz - 0.03 && Math.abs(p.u - x) < (p.P.hw + hw) / 170 + 0.03);
  for (const zz of [z, 0.52, 0.64])
    for (const d of [0, 0.16, -0.16, 0.3, -0.3, 0.44, -0.44, 0.58, -0.58])
      if (zz >= z && Math.abs(u + d) <= 0.85 && !hid(u + d, zz)) return [u + d, zz];
  return [u, z];
}
/* 巨口蓄力重砸時，舉起來併攏的雙拳上那個黃圈在畫面上的位置（畫圈和判定共用） */
function aMawRing(m) {
  const q = aPos(m),
    hs = (aFrame(m).hands || []).filter(Boolean),
    R = Math.max(AR.maw.break.ringMin, AR.maw.break.ringR * q.s);
  if (!hs.length) return { x: q.x, y: q.y - m.M.h * q.s * 0.8, r: R };
  return {
    x: q.x + (hs.reduce((t, h) => t + h.x, 0) / hs.length) * q.s,
    y: q.y + (hs.reduce((t, h) => t + h.y, 0) / hs.length) * q.s,
    r: R,
  }; // 併攏的雙拳中間
}
/* 飛行物在半空中被打爆：有的會波及附近的怪（士兵的手榴彈炸開、閃光彈閃到牠們、酸液濺開）。回傳要顯示的字 */
function aProjPop(pr, pp) {
  const P = (AR.projectiles[pr.kind] || {}).pop;
  if (!P) return '';
  let n = 0;
  for (const m of aAlive()) {
    if (m.kind === 'core' || m.st === 'enter') continue;
    const q = aPos(m);
    if (Math.hypot(q.x - pp.x, q.y - m.M.h * q.s * 0.5 - pp.y) > P.r) continue;
    n++;
    if (P.dmg) aHit(m, P.dmg * aThrowMulFor(m), { w: 'grenade', raw: true, stun: P.stun || 0, knock: 0.1 });
    else if (P.stun && !m.M.phased && !m.M.part) ((m.frozen = Math.max(m.frozen || 0, P.stun)), xCancelWind(m));
  }
  if (P.boom)
    (A.fx.push({ kind: 'boom', x: pp.x, y: pp.y, r: P.r, t: 0, life: 0.3 }), sfx.boom(), (A.shake = Math.max(A.shake, 0.8)));
  else A.fx.push({ kind: 'flash', x: pp.x, y: pp.y, r: P.r, t: 0, life: 0.25 });
  return n ? P.text + '（' + n + ' 隻）' : P.text;
}
/* 開局帶基礎槍（撤離路線、逃離小鎮）：手槍以外的備彈只有一部分 */
function aStartGuns() {
  const SG = AR.startGuns;
  A.arsenal = SG.list.slice();
  A.owned = SG.list.slice(0, AR.carryMax);
  A.weapon = SG.list[0];
  for (const k of SG.list) if (aWbase(k).reserve > 0) A.ws[k].reserve = Math.round(aWbase(k).reserve * SG.reserve);
}
/* 這種怪從哪種入口進來（資料的 via；沒寫＝門或窗隨機） */
const aEntFor = k => {
  const v = AR.monsters[k].via;
  return v === 'vent' ? 'vent' : v === 'win' ? aPick(['winL', 'winR']) : aPick(['door', 'winL', 'winR']);
};
/* 這種怪在這個場景出不出得來：要窗戶的沒有窗戶、要掩體的沒有掩體就不出。props＝場景資料的物件清單 [[種類,…]…] */
const aKindFits = (k, S, props) => {
  const M = AR.monsters[k];
  return (
    !(M.via === 'win' && !aStageHasRole(S, 'win')) &&
    !(M.move === 'cover' && !(props || S.props || []).some(p => AR.props[p[0]].cover))
  );
};
/* 在這隻怪的頭上跳一行字 */
function aSay(m, text, col, big) {
  const q = aPos(m);
  aText(q.x, q.y - m.M.h * q.s - 12, text, col, big);
}
/* 能力的倍率：1 + 等級 × 每級的效果 */
const aSkill = k => 1 + ((A.skill && A.skill[k]) || 0) * AR.skills[k].step;
function aWdef(k) {
  const w = Object.assign({}, aWbase(k || A.weapon));
  if (A.boon) bHook('wdef', w); // BOSS 給的能力（js/boons.js）
  w.pierce = w.pierce || 0;
  w.poiseMul = 1;
  // 這把槍自己買的升級
  const U = A.wup[k || A.weapon],
    UP = AR.mods.upgrades;
  w.dmg *= 1 + U.dmg * UP.dmg.step;
  const UM = aUp(k || A.weapon, 'mag');
  w.mag = UM.add ? w.mag + U.mag * UM.add : w.mag * (1 + U.mag * UM.step); // add＝一級加固定幾發（彈匣很小的槍用）
  w.reload *= 1 + U.reload * UP.reload.step;
  if (w.sig && U.sig) w[w.sig.stat] = (w[w.sig.stat] || 0) + U.sig * w.sig.step; // 這把槍自己的特性
  // 裝在這把槍上的插件
  const M = A.wmods[k || A.weapon];
  for (const slot in M) {
    const fx = M[slot] && AR.mods.parts[M[slot]].fx;
    if (!fx) continue;
    if (fx.charge) w.charge = true; // 這把槍改成按住蓄力、放開擊發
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
    for (const st of ['pin', 'chain', 'blast']) if (fx[st]) w[st] = (w[st] || 0) + fx[st]; // 專用插件：釘住的時間、電弧多跳幾隻、爆炸範圍
    if (fx.cluster) w.cluster = fx.cluster;
    if (fx.far && w.near) w.near = [w.near[0] * fx.far, w.near[1]];
  }
  w.mag = Math.ceil(w.mag * A.mod.mag);
  w.reload *= A.mod.reload;
  w.dmg *= A.mod.dmg;
  w.crit += A.mod.crit;
  if (w.charge && A.chgK > 0) {
    // 這一槍是蓄力放出來的
    const C = AR.charge,
      c = A.chgK;
    w.dmg *= lerp(1, C.dmg, c);
    w.knock = (w.knock || 0) * lerp(1, C.knock, c);
    w.stun = (w.stun || 0) * lerp(1, C.stun, c);
    w.poiseMul *= lerp(1, C.stun, c);
    if (c >= 1) w.pierce += C.pierce;
  }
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
    skill: {}, // 買來的能力：{種類: 等級}（AR.skills）
    boon: {}, // BOSS 給的能力（AR.boons）
    owned: ['pistol'], // 帶在身上的槍（最多 AR.carryMax 把）
    arsenal: ['pistol'], // 擁有的槍（可以比帶得了的多，在改裝畫面選要帶哪些）
    ws,
    mod: { mag: 1, reload: 1, dmg: 1, crit: 0, holster: false },
    spots: [], // 這一幀額外的光源 { x, y, r }（模式每幀填，畫完就清掉）
    grab: null, // 被「抓人」菁英抓住時：{ m, t 剩餘秒數 }
    fireCd: 0,
    reloading: 0,
    reloadDur: 0,
    heat: 0,
    screenBlood: [], // 濺到畫面上的血
    lightT: 0, // 閃光彈把場景照亮還剩幾秒
    wmods: Object.fromEntries(AR.weaponOrder.map(k => [k, { barrel: null, mag: null, mech: null }])), // 每把槍裝的插件
    wup: Object.fromEntries(AR.weaponOrder.map(k => [k, { dmg: 0, mag: 0, reload: 0, carry: 0, sig: 0 }])), // 每把槍各自買的升級等級
    partsBag: [], // 還沒裝上去的插件
    burstLeft: 0,
    order: AR.weaponOrder.slice(), // 槍的排列順序（1、2、3 鍵）
    stolen: [], // 被竊賊捲走、還沒拿回來的槍
    rootT: 0, // 被蛛網黏住還剩幾秒
    drag: null, // 正在從面板拖出來的道具 { k }
    burstT: 0,
    trickleT: 0,
    corpses: [],
    bombs: [],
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
  for (const k of AR.itemOrder) A[k] = aItemCfg(k).start; // 開局帶的道具
  if (R && R.startWeapons) A.owned = R.startWeapons.slice();
  A.arsenal = A.owned.slice();
}
/* ---------- 物品欄的道具：種類與順序在 AR.itemOrder，每種的名稱、快捷鍵、數量上限在它自己的資料（aItemCfg）。
   身上有幾個＝A[種類]。要加新道具：資料加一行、A_ITEM_USE 加一個用法、aItemIcon 加一個圖示。 ---------- */
const aItemCfg = k => (k === 'turret' ? AR.deploy : AR.itemOrder.indexOf(k) >= 0 ? AR[k] : null);
const aItems = () => AR.itemOrder.filter(k => !(k === 'turret' && A.ui.noKits));
/* 腰帶：帶上場的那幾種（A.belt）。身上有、腰帶還有空位的會自動掛上去 */
function aBelt() {
  A.belt = A.belt || [];
  A.beltOff = A.beltOff || {}; // 玩家自己拿下來的：不會再自動掛回去
  for (const k of aItems())
    if (k !== 'herb' && A[k] > 0 && !A.beltOff[k] && A.belt.indexOf(k) < 0 && A.belt.length < AR.beltMax) A.belt.push(k);
  return A.belt;
}
/* 掛上／拿下腰帶。回傳有沒有成功 */
function aBeltToggle(k) {
  const B = aBelt(),
    i = B.indexOf(k);
  if (i >= 0) (B.splice(i, 1), (A.beltOff[k] = true));
  else if (B.length < AR.beltMax) (B.push(k), delete A.beltOff[k]);
  else return false;
  return true;
}
/* 右鍵防禦 */
function aGuardStart() {
  if (A.phase !== 'wave' || A.guardCd > 0 || A.guard) return;
  A.guard = { t: 0 };
  A.hold = false;
  sfx.swap();
}
function aGuardEnd() {
  if (!A.guard) return;
  A.guard = null;
  A.guardCd = AR.guard.cd;
}
const A_ITEM_USE = {
  molotov: () => aThrow(),
  grenade: () => aThrowGrenade(),
  flash: () => aFlash(),
  frost: () => aThrowFrost(),
  herb: () => aHerb(),
  turret: () => aDeployTurret(),
  decoy: () => xGadget('decoy'),
  mine: () => xGadget('mine'),
  trap: () => xGadget('trap'),
};
/* 多拿 n 個。回傳 false＝已經滿了 */
function aItemAdd(k, n) {
  const max = aItemCfg(k).max;
  if (A[k] >= max) return false;
  A[k] = Math.min(max, A[k] + (n || 1));
  return true;
}
const aItemText = k => aItemCfg(k).name + ' +1（' + aItemCfg(k).key + '）';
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
  for (const f of A.stage.fires || []) A.fires.push({ u: f[0], z: f[1], t: 99999 }); // 場景本來就在燒的火
  A.endlessT = 2;
  A.obj = null;
  if (enc.type === 'search') {
    A.obj = { kind: 'search', need: 3, found: 0 };
    for (const [u, z] of [
      [-0.62, 0.56],
      [0.1, 0.3],
      [0.66, 0.62],
    ])
      A.props.push(aMkProp('crate', ...aClearAt(u + rand(-0.06, 0.06), z, AR.props.crate.hw)));
  } else if (enc.type === 'guard') {
    const g = aMkProp('gen', 0.02, 0.5);
    A.props.push(g);
    A.obj = { kind: 'guard', gen: g, failed: false };
  } else if (enc.type === 'survive') {
    A.obj = { kind: 'survive', t: enc.time, done: false };
  } else if (enc.type === 'timed') {
    A.obj = xTimedStart(enc.timed);
  } else if (enc.type === 'rush') {
    A.obj = { kind: 'rush', need: enc.need, kills: 0, done: false };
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
  if (A.buddy && A.buddy.fights !== undefined && A.buddy.fights-- <= 0) A.buddy = null; // 臨時的幫手只陪幾場
  bHook('begin');
  state = 'arena';
  aNextWave();
}
/* 群戰模式：一個房間、6 波加 BOSS */
const ARENA_HOOKS = {
  onEnd() {
    const B = (META.bestTimed = META.bestTimed || {});
    if (A.score > (B[A.stageId] || 0)) B[A.stageId] = A.score; // 每個場景各記最高分
    if (A.score > (META.bestArena || 0)) META.bestArena = A.score;
  },
  summary: () => '群戰 · ' + A.stage.name + ' · 擊殺 ' + A.kills + ' · 最高連殺 ' + A.bestCombo + ' · 分數 ' + A.score,
  ui: {
    winTitle: '時間到',
    stageInTitle: true,
    best: () => '這個場景的最佳 ' + ((META.bestTimed || {})[A.stageId] || 0) + ' 分',
  },
};
registerMode({
  id: 'arena',
  order: 3,
  label: '群戰 · 限時拚分',
  rulesToggle: true, // 標題畫面可以切換難度（一般＝怪少而硬｜簡單＝成群雜魚）
  lines: [
    '一個隨機的場景、一個倒數。殺怪、連殺、打破牆上的東西都會加時間；打警報器叫下一批提前進場。',
    '殺到一定數量會出菁英和首領。時間到就結算，每個場景各記最高分。',
    '四把槍都帶著，每殺幾隻掉一份子彈。',
  ],
  start: () => arenaStart(),
  best: () => '群戰最高 ' + (META.bestArena || 0) + ' 分',
});
function arenaStart() {
  aNewRun('arena', Object.assign({}, ARENA_HOOKS, { rules: META.heavy === false ? null : AR.heavy }));
  A.arsenal = AR.weaponOrder.filter(k => !AR.weapons[k].extra);
  A.owned = A.arsenal.slice(0, AR.carryMax);
  const pool = Object.keys(AR.stages).filter(id => !AR.stages[id].reserved),
    forced = new URLSearchParams(location.search).get('stage'), // 編輯器的「試玩這個場景」
    stage = AR.stages[forced] ? forced : aPick(pool);
  TL.start('arena', { hearts: A.hearts, stage });
  aBegin({
    waves: [{ name: '限時', events: [{ t: 1, at: 'door', k: 'shambler', n: 2, gap: 0.8 }] }],
    stage,
    type: 'timed',
    timed: xTimedCfg(2, true),
    final: true,
    events: AR.events.chance.arena,
  });
}
/* 這隻 BOSS 的那一波（hive＝巢母沒有本體的怪，另外寫；沒有專屬的波＝巨口，用群戰的最後一波） */
const aBossWave = k => (k === 'hive' ? AR.hiveWave : AR[(AR.monsters[k] || {}).bossWave] || null);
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
    const n = e.k === 'boss' || e.exact ? e.n : Math.max(1, Math.round(e.n * cm)); // exact＝編隊，數量不打折
    for (let i = 0; i < n; i++)
      A.queue.push({
        t: e.t + (i * (e.gap || 0)) / (e.exact ? 1 : Math.sqrt(cm)),
        at: e.at,
        k: e.k,
        tu: e.tu === undefined ? undefined : e.tu + (e.spread || 0) * (i - (n - 1) / 2), // 編隊：走哪一條線
      });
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
  const evKinds = Object.keys(AR.events.kinds).filter(k => !(A.enc.evSeen || {})[k]); // 同一場戰鬥每種突發事件最多一次
  A.evt =
    !W.boss && evKinds.length && Math.random() < (A.enc.events || 0)
      ? { k: aPick(evKinds), t: rand(AR.events.at[0], AR.events.at[1]) }
      : null;
  if (A.evt) (A.enc.evSeen = A.enc.evSeen || {})[A.evt.k] = true;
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
  const E = AR.events.kinds[k],
    cm = (A.rules && A.rules.countMul) || 1,
    evN = n => Math.max(2, Math.round(n * (cm < 1 ? cm * 1.2 : 1))); // 一般難度怪的血是四倍：突發事件的數量也要跟著少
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
    for (let i = 0; i < evN(E.n); i++) A.queue.push({ t: A.waveT + 0.5 + i * E.gap, at: door.id, k: aPick(E.kinds) });
    A.queue.sort((x, y) => x.t - y.t);
  } else if (k === 'flank') {
    sfx.breach();
    A.shake = Math.max(A.shake, 0.8);
    for (let i = 0; i < evN(E.n); i++) {
      const m = aSpawn(aPick(E.kinds), 'door');
      m.elite = null;
      m.u = m.tu = (i % 2 ? 1 : -1) * rand(0.82, 0.95); // 左右兩側
      m.z = rand(E.z[0], E.z[1]);
      m.st = 'hurt'; // 先踉蹌一陣子再撲過來：這段時間看得到、打得到
      m.t = E.daze + i * 0.3;
      const q = aProj(m.u, m.z);
      aDebris(q.x, q.y - 20, 10, q.y, ['#5a4a3a', '#8a7a66', '#2a2620']);
    }
  } else if (k === 'spiders') {
    sfx.scream();
    for (let i = 0; i < evN(E.n); i++) {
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
  if (A.enc.bossHpMul && m.M.phased) m.hp = m.maxHp = m.maxHp * A.enc.bossHpMul; // 這一場的 BOSS 血量另外打折（列車上的）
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
  const eliteChance = A.enc.elite
    ? AR.elite.chance
    : (A.wave >= 2 && (A.enc.depth || 9) >= AR.elite.fromDepth) || A.enc.eliteBase
      ? AR.elite.base
      : 0; // eliteBase：沒有波次的模式（守家）用它開啟
  if (!M.part && !big && (A.forceElite || Math.random() < eliteChance)) {
    A.forceElite = false; // 限時：殺到一定數量，下一隻指定是菁英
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
  } else if (RU && big && RU.hp && RU.hp[kind]) m.hp = m.maxHp = m.hp * RU.hp[kind]; // 巨口、蟲巢：只吃表上寫給牠的倍率（原本完全沒有跟著一般難度變硬）
  if (!M.part && !big) {
    m.hp = m.maxHp = m.hp * (A.enc.hpMul || 1) * (1 + Math.max(0, A.wave) * (A.enc.waveHp || 0)); // 隨進度變硬
    m.hvT = rand(AR.heavyHit.every[0], AR.heavyHit.every[1]) * 0.6; // 多久後第一次蓄力重擊（巨怪與菁英才會）
  }
  if (RU && !M.part && !big) {
    m.spdMul *= (RU.spd && RU.spd[kind]) || RU.spdMul || 1;
    if (RU.lurk && RU.lurk.indexOf(kind) >= 0) ((m.lurker = true), (m.ambush = true));
  }
  m.spd0 = m.spdMul; // 不含黑暗加成的速度倍率
  if (M.move === 'ceil') {
    if (E.type === 'window') {
      m.st = 'wallup';
      m.t = m.t0 = 0.9;
    }
    m.tu = rand(-0.7, 0.7);
  }
  if (A.obj && A.obj.kind === 'guard' && !A.obj.gen.dead && M.goGen && Math.random() < 0.45) {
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
  if (A.guard && AR.guard.unblock.indexOf(by) < 0) {
    const GD = AR.guard,
      perfect = A.guard.t <= GD.perfect,
      m = A.hitBy;
    sfx.clang();
    A.shake = Math.max(A.shake, 0.5);
    TL.ev('guard', { by, perfect });
    if (perfect) {
      aText(240, 170, '完全擋下！', '#7fe0c0', true);
      if (m && m.st !== 'dead' && !m.M.big && !m.M.part) ((m.st = 'hurt'), (m.hf = 0), (m.t = GD.stagger), (m.vz = -1.2)); // 把牠震退
      A.hitBy = null;
      A.graceUntil = A.t + AR.hurtGrace;
      aGuardEnd();
      A.guardCd = GD.cd * 0.4; // 抓對時機：很快就能再舉
      return;
    }
    n = Math.max(0.5, Math.round(n * GD.mul * 2) / 2);
    aText(240, 170, '擋住了一半', '#ffd24a', true);
  }
  A.graceUntil = A.t + AR.hurtGrace;
  A.hearts -= n;
  A.hurtFlash = 1;
  A.shake = Math.max(A.shake, 1);
  A.combo = 0;
  sfx.hurt();
  TL.ev('hurt', { n, by });
  if (!A.guard && AR.guard.unblock.indexOf(by) < 0 && (A.guardTip = (A.guardTip || 0) + 1) <= 2)
    aText(240, 190, '右鍵按住可以擋（抓準時機＝完全擋下）', '#9ab', true); // 一局提醒兩次
  (A.hurtLog = A.hurtLog || []).push({ by, n, t: A.t }); // 受傷紀錄：畫面上顯示是什麼打的，死的時候列出最後幾次
  if (A.hurtLog.length > 6) A.hurtLog.shift();
  xOnHurt(by);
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
    TL.autosave();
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
  if (!A.enc.final) A.scrap += (m.M.scrap || 0) * el * (A.ui.scrapMul || 1); // 最後一關：零件已經沒地方花，不給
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
  if (m.M.boom && !m.safe) m.boomT = 0.14; // safe＝膿包被打破：不會爆炸
  if (m.M.nest) for (const p of A.projs) if (p.kind === 'bug') p.dead = true; // 蟲巢死了，飛蟲跟著掉
  if (m.elite && Math.random() < AR.mods.drop) aGivePart(p.x, p.y - m.M.h * p.s - 18); // 菁英怪掉插件
  const drop = A.rules && A.rules.dropChance && !m.M.part && Math.random() < A.rules.dropChance * aSkill('scav');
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
      m.frozen = F.t * (m.wet > 0 ? m.wetMul || 1 : 1); // 淋濕的結冰更久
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
      aHit(o, B.dmg * aThrowMulFor(o), { w: by, knock: 0.16, stun: 0.6, gib: true, raw: true }); // 所有爆炸（手榴彈、油桶、吊燈、膨脹者）對怪的傷害都跟著怪的血量成長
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
    KD =
      (LB.kinds && LB.kinds[m.kind]) ||
      (m.M.custom ? Object.assign({}, LB.base, m.M.move === 'spit' || m.M.howl ? LB.baseHead : null) : {}), // 自訂的怪：用基礎模型的斷腿、廢手（會吐會叫的再加爛喉嚨）
    zone = o.zone || 'torso';
  let add = W.near != null ? lerp(W.far, W.near, o.near || 0) : W[zone] != null ? W[zone] : W.torso || 0;
  if (zone === 'leg') {
    m.leg += dmg;
    m.slow = Math.min(0.8, m.slow + LB.legSlow);
    if (!m.crippled && KD.leg && m.leg >= m.maxHp * LB.legBreak * aSkill('limb')) {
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
    if (!m.maimed && KD.arm && m.arm >= m.maxHp * LB.armBreak * aSkill('limb')) {
      m.maimed = true;
      if (m.M.move === 'cover') {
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
    if (!m.mute && m.headDmg >= m.maxHp * LB.headBreak * aSkill('limb')) {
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
  if (m.poise < 1 || busy || m.M.phased) return; // BOSS 不會被一般的攻擊打出硬直，只能用牠自己的打斷方式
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
  if (m.hv && !o.raw && (o.zone === m.hv.zone || ((m.hv.zone === 'head' || m.hv.zone === 'maw') && o.crit))) {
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
  if (aShielded(m) && !o.raw && !pierces && m.st !== 'attack' && m.st !== 'hurt' && !(!m.elite && (o.zone === 'leg' || o.crit))) {
    // 防暴盾只擋得住身體：打腳和爆頭照樣有效
    dmg *= EL.shield.block;
    if (Math.random() < 0.4) aText(hx, hy - 14, '盾：等牠出手，或用貫穿、火、爆炸', '#6ab0ff');
    sfx.clang();
  }
  if (m.elite === 'shade' && !(m.lit > 0 || A.lightT > 0)) {
    dmg *= AR.elite.shade.dark;
    if (Math.random() < 0.35) aText(hx, hy - 16, '暗影 — 用光照牠', '#b0a0ff');
  }
  if (m.M.necro) {
    const n = A.mons.filter(x => x.raisedBy === m.id && x.st !== 'dead').length,
      g = Math.min(AR.necro.guardMax, n * AR.necro.guardPer); // 牠叫起來的每活著一隻，就替牠擋掉一部分
    dmg *= 1 - g;
    if (n && !o.raw && A.t > (m.hintT || 0))
      ((m.hintT = A.t + 2.5),
        aText(hx, hy - 16, '死者替牠擋掉 ' + Math.round(g * 100) + '%（' + n + ' 隻）— 每殺一隻就少擋一些', '#9cff7a'));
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
  if (m.rootT > 0 && o.w !== 'nailgun' && !o.pure) dmg *= AR.pinVuln; // 被釘住／夾住：其他來源的傷害更痛
  const dmgIn = dmg; // 門檻擋掉之前的傷害：打斷蓄力用這個算（不然牠血量剛好在門檻上、或剛發狂打不動的那幾秒，怎麼打都打斷不了）
  dmg = xGate(m, dmg); // BOSS 的每個階段一定會打到：一下打不穿門檻
  m.hp -= dmg;
  if (o.w && AR.weapons[o.w]) TL.dmg(o.w, dmg);
  m.flash = 0.09;
  m.flashC = AR.gore.tint[o.w] || AR.gore.tint.hit; // 受傷時身上閃的顏色：依傷害的種類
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
  else sfx[AR.weaponHit[o.w] || 'hit'](); // 每種傷害來源有自己的命中聲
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
      // 蓄力重砸：這段時間打在牠身上的傷害累積到血量的某個比例就打斷；打中牠舉起來的拳頭（黃圈）算好幾倍。閃光彈直接打斷
      const BK = AR.maw.break;
      const c = aMawRing(m),
        inRing = Math.hypot(hx - c.x, hy - c.y) <= c.r; // 打中拳頭上的黃圈：算好幾倍
      m.poise += o.w === 'flash' ? 1 : (dmgIn * (inRing ? BK.ring : 1)) / (m.maxHp * BK.need);
      if (m.poise >= 1) {
        m.st = 'b_idle'; // 打斷只是取消這一下：不會僵直、不會露出弱點（弱點只在咆哮時露出）
        m.t = BK.rest;
        m.poise = 0;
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
  else if (stun * m.M.kb >= 0.04 && !m.M.phased && m.st !== 'enter' && m.st !== 'charge' && m.st !== 'drop' && m.st !== 'cfall') {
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
    // 火是每一幀都在燒：不能每一幀都發聲（會變成一長串嗡嗡聲），改成偶爾一聲劈啪
    if (by !== 'molotov') sfx.hit();
    else if ((p.burnS = (p.burnS || 0) - 1) <= 0) ((p.burnS = 18), sfx.hit_burn());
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
      return S.leap ? S.leap[m.air > 0.5 ? 1 : 0] : S.attack[1]; // 沒有專屬動作的造型：用攻擊的那幾格代替
    case 'spit':
      return S.spit ? S.spit[t > 0.42 ? 0 : t > 0.2 ? 1 : 2] : S.attack[t > 0.42 ? 0 : t > 0.2 ? 1 : 2];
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
  if (m.st === 'hide' && m.cover && !m.cover.dead && !pierce && aPropHit(m.cover, px, py, 0)) return null; // 躲在掩體後面：被掩體擋住的部分打不到，露出來的照樣打得到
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
  const openMaw = m.st === 'windup' || m.st === 'c_wind' || m.st === 'attack' || m.st === 'charge' || !!m.hv; // 蓄力重擊時嘴也是張開的
  if (m.M.maw) {
    if (!openMaw && f.head && Math.hypot(px - (q.x + d * f.head.x * s), py - (q.y + f.head.y * s)) <= f.head.r * s + pad)
      return { crit: false, plated: true }; // 平常打頭沒用
    if (openMaw && Math.abs(px - q.x) <= m.M.maw.hw * s + pad && Math.abs(py - (q.y - m.M.maw.y * s)) <= m.M.maw.hh * s + pad)
      return { crit: true };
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
  const hard = m.M.hard || m.elite;
  if (w.heavyMul && hard) base *= w.heavyMul;
  if (w.hardMul && hard && m.kind !== 'tentacle' && m.kind !== 'eye') base *= Math.min(1, w.hardMul); // 打硬的東西打折（觸手和牆上的眼睛不算）
  if (m.kind === 'boss') return base * (ht.weak ? m.M.weakMul : m.M.bodyMul);
  return ht.crit && m.kind !== 'core' ? base * w.crit : base;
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
  sfx[AR.weaponSfx[A.weapon]]();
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
  if (w.special) {
    // 有自己打法的槍（榴彈發射器、電弧槍）
    const hit = xGunFire(w, px, py);
    TL.ev('shot', { w: A.weapon, hit: hit ? 1 : 0 });
    if (s.mag <= 0) aStartReload();
    return;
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
        aText(pp.x, pp.y - 8, aProjPop(pr, pp) || '擊落', '#7fe0c0');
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
    // 散彈：真的一顆一顆算。每顆彈丸落在圈內隨機的一點，打中那一點上最靠近你的怪（前面的會擋住後面的）；
    // 沒打在任何東西身上就是落空。離太遠（rangeZ）彈丸沒力，再遠就打不到。
    A.fx.push({ kind: 'ring', x: px, y: py, r: w.radius, t: 0, life: 0.16 });
    const nz = w.nearZ,
      rz = w.rangeZ,
      N = w.pellets || 8,
      per = (w.dmg * w.pelletMul) / 8, // 每顆彈丸的傷害（pelletMul＝八顆全中是 dmg 的幾倍）
      zOf = m => (m.st === 'ceil' ? m.c * 0.9 : m.z),
      foes = aAlive()
        .filter(m => !(m.st === 'enter' && m.kind !== 'boss' && !m.M.part))
        .sort((x, y) => zOf(y) - zOf(x)),
      got = new Map();
    for (let n = 0; n < N; n++) {
      const ang = Math.random() * 6.283,
        rr = Math.sqrt(Math.random()) * w.radius,
        x = px + Math.cos(ang) * rr,
        y = py + Math.sin(ang) * rr;
      // 這顆彈丸一路打過去：打中第一隻之後還能再穿 pelletPierce 隻（力道剩 pelletKeep）
      let power = 1,
        struck = 0;
      for (const m of foes) {
        const ht = aHitTest(m, x, y, 1, false);
        if (!ht) continue;
        const zz = zOf(m),
          reach = clamp(((zz - rz[0]) / (rz[1] - rz[0])) * (w.far || 1), 0, 1); // 射程：太遠就沒力
        struck++;
        if (reach > 0) {
          const kk = clamp((zz - nz[0]) / (nz[1] - nz[0]), 0, 1),
            g = got.get(m) || { dmg: 0, n: 0, head: 0, leg: 0, arm: 0, torso: 0, k: kk, plated: false, x: 0, y: 0 };
          g.dmg += aDmgFor(m, ht, w, per * lerp(w.near[0], w.near[1], kk) * reach * power);
          g.n += power;
          g[ht.crit ? 'head' : ht.zone || 'torso']++;
          g.plated = g.plated || !!ht.plated;
          g.x += x * power;
          g.y += y * power;
          got.set(m, g);
        }
        power *= w.pelletKeep;
        if (struck > w.pelletPierce) break;
      }
      if (struck) continue;
      const p = A.props.find(p => !p.dead && aPropHit(p, x, y, 0));
      if (p) (hits++, aHitProp(p, per * lerp(w.near[0], w.near[1], clamp((p.z - nz[0]) / (nz[1] - nz[0]), 0, 1)), key));
      else A.parts.push({ x, y, vx: 0, vy: 0, g: 0, floorY: 999, life: 0.14, t: 0, c: '#d8c8a0' }); // 落空的彈丸：牆上一個小點
    }
    for (const [m, g] of got) {
      const zone = g.leg > g.torso && g.leg >= g.arm ? 'leg' : g.arm > g.torso ? 'arm' : g.head ? 'head' : 'torso';
      if (A.rules && A.rules.limbs) ((m.leg += g.leg * per), (m.arm += g.arm * per));
      hits++;
      crit = crit || g.head > 0;
      if (
        aHit(m, g.dmg, {
          w: key,
          crit: g.head > 0,
          plated: g.plated,
          knock: w.knock * lerp(w.nearKnock[0], w.nearKnock[1], g.k) * Math.min(1, g.n / N), // 吃到的彈丸越多，被轟得越遠
          stun: w.stun * Math.min(1, (g.n / N) * 2),
          zone,
          near: g.k,
          poiseMul: w.poiseMul * Math.min(1, g.n / N) * 1.6,
          gib: zOf(m) > 0.5 && g.n >= N / 2,
          hx: g.x / g.n,
          hy: g.y / g.n,
        })
      )
        kills++;
    }
  } else {
    // 單點：由近到遠，打到第一個為止；有貫穿的話再多穿 w.pierce 個
    let pierced = 0;
    const list = [];
    // 指著亮出來的要害：那一槍不會被前面的怪擋住（不然牠躲在怪堆後面蓄力就沒辦法破招）
    for (const m of aAlive()) list.push({ z: aHvAimed(m, px, py) ? 9 : m.st === 'ceil' ? m.c * 0.9 : m.z, m });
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
          plated: ht.plated,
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
      if (xBreak(bk)) {
        // 限時：打破東西是加時間，不掉物資
      } else if (Math.random() < AR.breaks.chance) aLoot(bk.x + bk.w / 2, bk.y + bk.h / 2);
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
  }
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
  if (A.phase !== 'wave' || A.turret <= 0) return;
  const mo = aMouse(),
    g = aUnproj(mo.x, Math.max(mo.y, FLOOR0 + 14)),
    p = aMkProp('turret', clamp(g.u, -0.85, 0.85), clamp(g.z, 0.25, 0.75));
  p.ammo = p.ammo0 = AR.deploy.ammo;
  p.fireT = 0.5;
  A.props.push(p);
  A.turret--;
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
    y =
      pr.path === 'roll'
        ? lerp(pr.y0, 240, k) - Math.abs(Math.sin(k * 16)) * 9 * (1 - k)
        : lerp(pr.y0, pr.y1, k) - Math.sin(k * Math.PI) * pr.arc, // roll＝沿著地板滾，越滾彈得越低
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
    y0: P.path === 'roll' ? Math.min(q.y, 205) : Math.min(q.y + (f.head ? f.head.y * q.s : -60 * q.s), 150), // 滾的從腳邊出發；其他的從頭出發，但不會低於畫面中間（不然很近的怪丟的東西會從畫面底下冒出來）
    path: P.path || 'arc',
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
  m.anim += dt * (0.75 + spd * 5) * (m.M.quick || 1);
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
      A.grab = { m, t: AR.elite.grabber.hold * xSoft() }; // 抓住玩家：不能開槍，要推開
      m.t = AR.elite.grabber.hold + 0.1;
      A.hold = false;
      A.shake = Math.max(A.shake, 0.8);
    } else {
      const maim = m.maimed && A.rules && A.rules.limbs ? A.rules.limbs.maimDmg : 1; // 手廢了：打人沒力
      A.hitBy = m; // 是誰打的（有些怪打中你有額外效果）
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
      if (m.rootT > 0) return; // 被釘住／夾住：跳不起來，等掙脫了再說
      m.t -= dt;
      if (m.t <= 0) {
        m.st = 'leap';
        m.air = 0;
        m.z0 = m.z;
      }
      return; // 蹲下蓄力（看得到「！」）才起跳
    case 'leap':
      if (m.rootT > 0) {
        // 跳到一半被釘住：摔下來，這一撲落空（不然牠會留在原地，傷害卻照樣算）
        m.air = 0;
        m.st = 'hurt';
        m.t = 0.5;
        m.hf = 0;
        aSay(m, '被釘下來了', '#7fe0c0');
        return;
      }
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
      if (m.t <= 0 && m.M.move === 'zig') {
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
  if (M.move === 'zig') {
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
  } else if (M.move === 'spit' && !m.mute) {
    steer(0.7);
    if (m.z < M.holdZ) m.z += spd * dt;
    m.spitT -= dt;
    if (m.spitT <= 0 && m.z > 0.15) {
      m.st = 'spit';
      m.t = 0.62;
      m.spat = false;
      return;
    }
  } else if (M.move === 'charge') {
    steer(0.3);
    m.z += spd * dt;
    if (!m.charged && m.z >= M.chargeZ) {
      m.st = 'c_wind';
      m.t = 1.2;
      m.poise = 0;
      sfxAtA(m, 'alert');
      return;
    }
  } else if (M.move === 'ceil') {
    steer(0.5);
    m.z += spd * dt;
  } else if (M.move === 'cover' && !m.maimed) {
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
/* ---------------- 巨型 BOSS「巢母」：觸手、尖刺、眼睛共用血條 ---------------- */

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
  A.guardCd = Math.max(0, (A.guardCd || 0) - dt);
  bHook('update', dt);
  if (A.guard) {
    A.guard.t += dt;
    A.fireCd = Math.max(A.fireCd, 0.12); // 舉著的時候不能開槍
    A.hold = false;
    if (A.guard.t >= AR.guard.hold) aGuardEnd();
  }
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
  if (A.chg) A.grab || A.guard || !aWdef().charge ? (A.chg = null) : (A.chg.t = Math.min(AR.charge.t, A.chg.t + dt)); // 蓄力中；被抓、舉盾、換槍就取消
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
  // 同伴：拿釘槍釘住最靠近你的怪；有怪貼臉時把牠推開
  if (A.buddy && A.phase === 'wave') {
    const B = AR.buddy;
    A.buddy.t -= dt;
    A.buddy.cd = Math.max(0, (A.buddy.cd || 0) - dt);
    const near = aFoes()
      .filter(x => x.st !== 'enter' && x.st !== 'hide' && !x.away && !x.M.part)
      .sort((x, y) => y.z - x.z);
    const face = A.buddy.cd <= 0 && near.find(x => x.z >= B.shove.z && !x.M.big);
    if (face) {
      A.buddy.cd = B.shove.cd;
      face.vz = -B.shove.push;
      face.st = 'hurt';
      face.hf = 0;
      face.t = B.shove.stun;
      aSay(face, '同伴把牠推開了', '#7fe0c0', true);
      sfx.melee();
    }
    if (A.buddy.t <= 0) {
      const m = near.find(x => !(x.rootT > 0)) || near[0];
      A.buddy.t = m ? B.every : 0.3;
      if (m) {
        const q = aPos(m),
          hy = q.y - m.M.h * q.s * 0.6;
        A.fx.push({ kind: 'tracer', x0: 30, y0: 262, x1: q.x, y1: hy, t: 0, life: 0.09 });
        aHit(m, B.dmg * aThrowMul(), { w: 'buddy', pin: B.pin, stun: 0.1, hx: q.x, hy });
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
      q.batched = true; // 電梯、列車：等到下一次「到站」才一起出來（場上已經清空就不用等）
      if (!aFoes().length) continue;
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
  // 場上清空了、下一批還要等：提早來（不讓玩家空等）
  if (!A.endless && A.queue.length && !aFoes().length && A.queue[0].t - A.waveT > 1.5) {
    const dtq = A.queue[0].t - A.waveT - 1.5;
    for (const q of A.queue) q.t -= dtq;
  }
  // 車門開了就全部下完，不管場上已經有幾隻
  while (A.queue.length && A.queue[0].t <= A.waveT && (aFoes().length < aMaxAlive() || A.queue[0].batched)) {
    const q = A.queue.shift(),
      m = aSpawn(q.k, q.at);
    if (q.hp) ((m.hp = q.hp), (m.retreats = q.retreats)); // 逃走後回來的潛伏者：帶著傷
    if (q.tu !== undefined && !m.M.big) m.tu = clamp(q.tu, -0.7, 0.7);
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
      m.hvGot = m.hv.got / m.hv.need;
      m.hv = null;
      m.hvT = rand(HV.every[0], HV.every[1]);
      const q = aPos(m);
      A.fx.push({ kind: 'boom', x: 240, y: 230, r: 120, t: 0, life: 0.3 });
      const weak = m.hvGot >= HV.weak; // 沒破招但打掉一半以上：重擊變弱
      aText(q.x, q.y - m.M.h * q.s - 12, weak ? '重擊（被你打弱了）' : '重擊！', '#ff5040', true);
      sfxAtA(m, 'boss');
      aPlayerHurt(weak ? HV.dmg / 2 : HV.dmg, 'heavy');
    }
    return true;
  }
  if (!(m.elite || m.M.heavy) || m.st !== 'walk' || m.z < HV.minZ || m.elite === 'screamer') return false;
  if (A.mons.some(o => o.hv) || xDeprived()) return false; // 同時只會有一隻在蓄力，才看得清楚要打誰；你被剝奪操作時也不會開始
  m.hvT -= dt;
  if (m.hvT > 0) return false;
  m.hv = { t: HV.wind, zone: m.M.maw ? 'maw' : aPick(['head', 'arm', 'leg']), got: 0, need: m.maxHp * HV.need };
  sfxAtA(m, 'alert');
  return true;
}
/* 巨怪在遠處會挖起一塊東西丟過來（可以打下來） */
function aBruteThrow(m, dt) {
  const T = m.M.throwEvery; // 有這個欄位的怪才會丟石頭
  if (m.st !== 'walk' || m.z > 0.4 || !T || m.maimed) return; // 手廢了丟不了
  m.throwT = (m.throwT === undefined ? T * 0.5 : m.throwT) - dt;
  if (m.throwT > 0) return;
  m.throwT = T;
  const roll = Math.random() < 0.5; // 一半用丟的，一半把石頭滾過來
  aLaunch(m, roll ? 'boulder' : 'rock');
  aSay(m, roll ? '滾石頭！打碎它' : '丟東西！打下來', '#ffd24a', true);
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
    const R = f.rm || aThrowR(f.z),
      ru = AR.molotov.ru * R,
      rz = AR.molotov.rz * R,
      dps0 = f.acid ? AR.acid.dps : AR.molotov.dps;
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
      if (
        m.st !== 'ceil' &&
        m.kind !== 'core' &&
        !(f.oil && m.M.tanker) &&
        Math.abs(m.u - f.u) <= ru &&
        Math.abs(m.z - f.z) <= rz
      ) {
        m.burn += dps0 * aThrowMulFor(m) * dt;
        if (m.burn >= 1) {
          m.burn -= 1;
          aHit(m, 1, { w: f.acid ? 'acid' : 'molotov', raw: true }); // 火和酸不會造成硬直（不然站在火上的怪會被定在原地燒到死）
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
      const G0 = b.boom || AR.grenade.boom, // b.boom、b.rm、b.by＝從榴彈發射器打出去的
        R = b.rm || aThrowR(b.z),
        B = { ru: G0.ru * R, rz: G0.rz * R, dmg: G0.dmg }; // 越近範圍越大（傷害的成長在 aBoomAt 裡）
      aBoomAt(b.u, b.z, B, b.by || 'grenade', null);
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
    const ai = A_AI[m.M.ai]; // 有專屬行為的怪（巢母的部位、巨口、蟲巢、喚屍者、竊賊）
    if (ai && ai(m, dt) !== false) continue;
    if (m.frozen > 0)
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
      if (xProjHit(pr)) continue; // 有自己效果的飛行物（油）
      if (pr.kind === 'acid') {
        A.acid = 2.6;
        sfx.spit();
      }
      if (pr.kind === 'web') {
        A.rootT = AR.webTime * xSoft(); // 被蛛網黏住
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
    TL.ev('enc', { wave: A.wave, clear: 1, dur: +A.waveT.toFixed(1), hp: A.hearts });
    TL.autosave(); // 每打完一波就存一次：中途關掉分頁也留得住 // dur＝這一波打了幾秒（不要叫 t：會蓋掉事件的時間）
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
  for (const it of aItems()) if (A[it] < aItemCfg(it).max) opts.push([it, L[it]]);
  if (!A.enc.final) opts.push(['part', L.part]); // 最後一關不掉插件
  opts.push(['ammo', L.ammo]);
  if (A.hearts < A.maxHearts) opts.push(['heal', L.heal]);
  if (!A.enc.final) aHook('lootOptions', opts);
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
  else if (aItemCfg(k)) {
    aItemAdd(k);
    msg = aItemText(k);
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
  TL.ev('goal', { k: o.kind, dur: +A.waveT.toFixed(1) });
  if (A.enc.sweep) {
    // 時間到就整場清空（例如列車關門開走）：還在場上的不算擊殺
    for (const m of A.mons) if (m.st !== 'dead') ((m.st = 'dead'), (m.t = 9), (m.gone = true));
    A.projs = [];
    if (A.hive) A.hive = null;
    return;
  }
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
    if (!E.lull && A.endlessT <= 0 && aFoes().length < (E.cap || aMaxAlive())) {
      const k = E.pool[(Math.random() * E.pool.length) | 0],
        c = ROUTE.waveGen.cost[k] || 1;
      aSpawn(k, aEntFor(k));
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
      else m.hp = m.maxHp = m.maxHp * (deep ? H.deep.hpMul : H.hpMul); // 乘在牠「這個難度下原本的血」上（原本是乘在基本血量上，一般難度的倍率和深度都被蓋掉）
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
    TL.autosave();
    aHook('onEnd', true);
    saveMeta();
    sfx.win();
    return;
  }
  if (A.enc.onClear) A.enc.onClear();
}
/* ---------------- 三選一 ---------------- */
function aOfferPerks(then) {
  const weps = AR.weaponOrder.slice(1).filter(k => A.arsenal.indexOf(k) < 0),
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
    if (A.owned.indexOf(P.weapon) < 0 && A.owned.length < AR.carryMax) {
      A.owned.push(P.weapon);
      aSortOwned();
    }
    if (A.owned.indexOf(P.weapon) >= 0) A.weapon = P.weapon; // 已經帶滿了：先放著，到改裝畫面換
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
  else if (k === 'turret') aItemAdd('turret');
  else if (k === 'molotov') aItemAdd('molotov', 2);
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
  for (const k of A.stolen) if (A.owned.indexOf(k) < 0 && A.owned.length < AR.carryMax) A.owned.push(k);
  aSortOwned();
  A.stolen = [];
}
/* 帶／不帶這把槍（最多 AR.carryMax 把、至少一把）。回傳有沒有成功 */
function aCarryToggle(k) {
  const i = A.owned.indexOf(k);
  if (i >= 0 && A.owned.length > 1) A.owned.splice(i, 1);
  else if (i < 0 && A.owned.length < AR.carryMax && A.arsenal.indexOf(k) >= 0) A.owned.push(k);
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
  if (!c) {
    // 備彈都滿了：改成把彈匣沒裝滿的槍直接裝滿（不然「捨不得裝彈」的時候撿到子彈會整份浪費掉）
    const e = A.owned
      .filter(k => AR.mods.ammo[k] && A.ws[k].mag < aWdef(k).mag)
      .sort((x, y) => A.ws[x].mag / aWdef(x).mag - A.ws[y].mag / aWdef(y).mag)[0];
    if (!e) return null;
    A.ws[e].mag = aWdef(e).mag;
    return aWbase(e).name + '的彈匣裝滿了';
  }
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
    R.push({ t: 'weapon', k, x, y: 484, w: 72, h: 50 });
    x += 76;
  }
  x += 6;
  aBelt().forEach((k, i) => {
    R.push({ t: 'item', k, key: AR.beltKeys[i], n: A[k], x, y: 484, w: 40, h: 50 });
    x += 43;
  });
  R.push({ t: 'item', k: 'herb', key: AR.herb.key, n: A.herb, x: x + 4, y: 484, w: 40, h: 50 });
  x += 47;
  x += 6;
  for (const c of aHook('panelChips') || []) {
    R.push(Object.assign({ t: 'chip', x, y: 484, w: 44, h: 50 }, c));
    x += 48;
  }
  return R;
}
/* 用掉一個道具，丟／放在準心的位置（快捷鍵和拖曳放開都走這裡） */
function aUseItem(k) {
  if (xGunItem(k)) return; // 拿著榴彈發射器：投擲物改成用打的
  if (A_ITEM_USE[k]) A_ITEM_USE[k]();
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
    if (A.grab)
      aShove(); // 被抓住：右鍵是掙脫
    else aGuardStart();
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
    if (A.phase === 'wave' && aWdef().charge && !A.grab && !A.guard)
      A.chg = { t: 0 }; // 蓄力的槍：按下去開始蓄，放開才擊發
    else {
      A.hold = true;
      aFire();
    }
  }
}
function arenaUp(button) {
  if (A && button === 0 && A.drag) {
    if (G.mouse.y < PANEL_Y) aUseItem(A.drag.k); // 拖到場上放開＝丟在那裡；放回面板上＝取消
    A.drag = null;
  }
  if (A && button === 0 && A.chg) {
    A.chgK = A.chg.t < AR.charge.min ? 0 : clamp(A.chg.t / AR.charge.t, 0, 1);
    A.chg = null;
    aFire();
    A.chgK = 0;
  }
  if (A && button === 0) A.hold = false;
  if (A && button === 2) aGuardEnd();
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
    aShove(); // 被抓住時掙脫
  } else if (AR.beltKeys.indexOf(k.toUpperCase()) >= 0) {
    const it = aBelt()[AR.beltKeys.indexOf(k.toUpperCase())];
    if (it) aUseItem(it);
  } else if (k === AR.herb.key.toLowerCase()) aUseItem('herb');
  else if (k === 'q') {
    const i = A.owned.indexOf(A.weapon);
    aSwitch(A.owned[(i + 1) % A.owned.length]);
  }
}
function arenaKeyUp(e) {
  if (A && e.key.toLowerCase() === 'e') A.useKey = false;
  aHook('keyUp', e.key.toLowerCase());
}
