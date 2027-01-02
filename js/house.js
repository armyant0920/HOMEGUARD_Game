'use strict';
/* 守家模式：用群戰引擎（js/arena.js）打的七夜守家。資料在 data/house.js。
   玩家站在屋子中央，顧三個方向（程式裡叫 room），一次只看得到一個（A/D 或點小地圖轉身）。每個方向各有自己的怪、物件、血跡（room.store）。
   - 對外的入口（窗、通風口）有耐久。門外的怪要先把它打穿才能進來，而且會挑「目前最弱的入口」下手；
     打太久沒進展會改找更弱的。所以把幾個入口加固到很硬，怪就會被導向你想守的那一間。
   - 沒看著的方向，怪照樣往你走：先拆擋路的工事，再打倖存者，最後才是你。那個方向有砲塔且亮燈的話會自己清怪。
   - 倖存者在 js/survivor.js；室內工事（沙包、砲塔、躲藏櫃）是房間裡的物件（AR.props）。
   - 燈要電：亮燈才看得清楚、砲塔才會動；暗房裡的怪動作更快。電不夠同時點亮三間整晚。
   - 白天：行動點用來修補、搜刮、休息、升級入口與砲塔；零件還可以在工坊買強化。 */
const AR_H = HG_DATA.house;
let HS = null;
/* 守家的入口 E（有耐久的那一份）在畫面上的範圍 */
const hRect = E => aEntRect(aStageEnt(AR.stages[HS.rooms[E.room].stage], E.at));
/* 守家模式接到戰鬥核心的掛勾（各掛勾的意義見 js/arena.js 的 aNewRun） */
const HOUSE_HOOKS = {
  update: dt => houseUpdate(dt),
  pointerDown: (b, x, y) => houseDown(b, x, y),
  keyDown: (e, k) => houseKey(e, k),
  keyUp: k => {
    if (k === 'e') HS.nail = false;
  },
  release: () => {
    HS.nail = false;
  },
  // 潛伏者逃出這個方向：躲到別的方向去（優先挑沒開燈的），在那邊繼續靠近
  onRetreat(m) {
    const others = HS.rooms.filter(r => r.i !== HS.cur),
      r = others.find(x => !hLit(x)) || others[(Math.random() * others.length) | 0],
      S = AR.stages[r.stage];
    if (m.M.thief) {
      // 竊賊：整隻搬到別的方向躲（優先沒開燈的），身上的槍跟著走
      if (m.cover) ((m.cover.occ = null), (m.cover = null));
      A.mons.splice(A.mons.indexOf(m), 1);
      m.st = 'walk';
      m.z = 0.14;
      m.u = m.tu = rand(-0.6, 0.6);
      m.fleeHp = m.hp - m.maxHp * AR.thief.fleeAt;
      r.store.mons.push(m);
      A.banner = '竊賊逃到' + r.name.split(' · ')[1] + '去了';
      A.bannerSub = hLit(r) ? '' : '那邊沒開燈';
      A.bannerT = 2;
      TL.ev('lurk', { to: r.i, dark: !hLit(r), thief: 1 });
      return true;
    }
    const n = aMkMon(m.kind, S.ents.find(e => e.type === 'door').id, S);
    n.hp = m.hp;
    n.retreats = m.retreats + 1;
    n.st = 'walk';
    n.z = 0.1;
    r.store.mons.push(n);
    A.banner = '牠逃到' + r.name.split(' · ')[1] + '去了';
    A.bannerSub = hLit(r) ? '' : '那邊沒開燈';
    A.bannerT = 2;
    TL.ev('lurk', { to: r.i, dark: !hLit(r) });
    return true;
  },
  onPropDead(p) {
    hFortLost(HS.rooms[HS.cur], p);
  },
  worldItems(list) {
    const sv = HS.rooms[HS.cur].sv;
    if (!sv.dead && A.phase !== 'place') list.push({ k: sv.z, draw: () => hSvDraw(sv) }); // 佈置工事的預覽不畫同伴，免得擋住
  },
  panelChips: () => housePanelChips(),
  // 巨口咆哮：把這個方向的燈震滅（要自己再打開）
  bossRoar() {
    const r = HS.rooms[HS.cur];
    r.lamps = [false, false, false];
    return true;
  },
  // 巨口血量掉過門檻：撞破牆換到隔壁的方向，你不追過去牠就拆那邊的工事
  bossMove(m) {
    const to = HS.rooms[HS.cur + (HS.cur === 0 ? 1 : HS.cur === HS.rooms.length - 1 ? -1 : Math.random() < 0.5 ? 1 : -1)];
    A.mons.splice(A.mons.indexOf(m), 1);
    // 牠叫來的小怪跟著散掉：不然你追過去之後，牠們會留在這邊從背後打你
    A.queue = [];
    for (const o of A.mons) if (!o.M.part && o.st !== 'dead') ((o.st = 'dead'), (o.t = 0), (o.gone = true));
    m.st = 'b_idle';
    m.t = 1.5;
    m.backT = 2.5;
    to.store.mons.push(m);
    A.banner = '巨口撞破牆，到' + to.name.split(' · ')[1] + '去了';
    A.bannerSub = '追過去 — 不然牠會拆那邊的工事';
    A.bannerT = 2.6;
    A.shake = 1.8;
    sfx.boom();
    TL.ev('bossmove', { to: to.i });
    return true;
  },
  thiefStay: () => !HS.dawn, // 守家：竊賊會一直躲到天快亮才丟下槍逃走
  shotMiss: (px, py, dmg) => hvShotMiss(px, py, dmg),
  autoReload: () => HS.rooms[HS.cur].sv.kind === 'kid', // 小孩在你身邊：收著的槍會自己裝填
  drawEntrances: () => houseDrawEnts(),
  drawWorld: () => houseDrawWorld(),
  drawHud: () => houseHUD(),
  lootOptions(opts) {
    opts.push(['scrap', AR.loot.scrap + 14]);
    if (HS.power < hCap() - 10) opts.push(['fuse', 12]);
  },
  lootTake(kind) {
    HS.power = Math.min(hCap(), HS.power + AR_H.power.fuse);
    return '保險絲：電力 +' + AR_H.power.fuse;
  },
  onEnd(win) {
    META.bestNight = Math.max(META.bestNight, win ? HS.night : HS.night - 1);
    if (win) META.wins++;
  },
  summary: () => '守家 · 第 ' + HS.night + ' 夜 · 擊殺 ' + A.kills,
  ui: {
    lights: true,
    spikeMul: AR_H.power.hiveSpike,
    noKits: true,
    scrapMul: AR_H.scrapMul,
    gunPrice: AR_H.gunPrice,
    gunGrow: AR_H.gunGrow,
    actionX: W - 470,
    best: () => '最佳：撐過 ' + (META.bestNight || 0) + ' 夜',
  },
};
registerMode({
  id: 'house',
  order: 1,
  label: '守家 · 七夜',
  rulesToggle: true, // 標題畫面可以切換難度
  lines: [
    '你站在屋子中央，背靠一面牆，要顧左、前、右三個方向，撐過 7 個夜晚。',
    '每晚帶一個同伴（白天選：維修工、電工或小孩）。他跟著你轉身；按 H 叫他留在原地做事。躲好了才能發揮專長。',
    'A/D 轉身 · 按住 E 修補或升級入口 · T 開關這個方向的燈（沒開燈時準心周圍還是看得到一圈）· J 這個方向的鐵網 · H 同伴跟著／留守（小孩永遠跟著）',
  ],
  start: () => houseStart(),
  best: () => '守家撐過 ' + (META.bestNight || 0) + ' 夜',
});
SCREENS.hday = { draw: () => houseDrawDay(), click: (x, y) => houseDayClick(x, y), music: 'day' };
/* 難度由標題畫面的開關決定：一般＝怪少而硬（data/arena.js 的 heavy 規則）；簡單＝成群雜魚 */
function houseStart(town) {
  const easy = META.heavy === false;
  aNewRun(town ? town : 'house', Object.assign({}, HOUSE_HOOKS, { rules: easy ? null : AR.heavy })); // town＝「守家 · 小鎮」模式的代號（js/house_town.js）
  TL.start(G.mode, { easy });
  HS = {
    night: 1,
    cur: 1, // 面向哪個方向（rooms 的索引）；開局看正面
    power: AR_H.power.max,
    gen: 0,
    nailUp: 0,
    lootUp: 0,
    ap: 0,
    log: [],
    sel: { room: 0, ent: null },
    rooms: AR_H.rooms.map((r, i) => {
      return {
        i,
        name: r.name,
        stage: r.stage,
        turret: 0,
        turHp: AR_H.turretHp, // 砲塔還能挨幾下；0＝壞了
        get sv() {
          return hSvIn(i); // 現在在這個方向的同伴，沒有就是 SV_NOBODY（js/survivor.js）
        },
        forts: (r.startForts || []).map(f => ({ k: f[0], u: f[1], z: f[2] })), // 擺在這個方向的工事（有的方向開局就有） [{k 種類, u 橫向, z 遠近}]；油桶只用一晚
        turAt: null, // 砲塔擺在哪（null＝預設位置）
        locker: false,
        turProp: null, // 今晚房間裡的那座砲塔
        barrels: 0,
        lamps: [i === 1, i === 1, i === 1], // 每個方向一個開關（三盞一起）。開局只亮正面；之後每晚沿用上一晚的配置
        turT: 1,
        store: null,
        ents: AR.stages[r.stage].ents
          .filter(e => e.type !== 'door' || r.door === 'outer') // 對外的門（正門、後門）也是入口；房門不是
          .map(e => ({
            room: i,
            at: e.id,
            type: e.type,
            lvl: 0,
            hp: AR_H.ent.hp[0] * (e.type === 'door' ? AR_H.ent.doorMul : 1),
            maxHp: AR_H.ent.hp[0] * (e.type === 'door' ? AR_H.ent.doorMul : 1),
            name: e.type === 'door' ? r.doorName : e.type === 'vent' ? '通風口' : '窗',
            open: false,
            shake: 0,
            thudT: 0,
          })),
      };
    }),
    out: [],
    tracers: [],
    nail: false,
    nailT: 0,
    nailE: null,
    clock: 0,
    spawnT: 3,
    dawn: false,
    bossDone: false,
    switchT: 0,
    dayPerks: [],
    dev: { fence: true }, // 設備的開關
    team: AR_H.survivors.team.map(k => hSvNew(k, 1)), // 隊上的倖存者；每晚帶一個上場
    comp: 0, // 今晚帶誰（team 的索引）
    perksBought: 0,
    backT: 0, // 剛被背後打到：畫面那一側閃紅
    backSide: 0,
  };
  A.scrap = AR_H.startScrap;
  HS.carry = AR_H.startGuns.slice(); // 開局只有這幾把；其他的要買或從外面帶回來
  A.arsenal = AR_H.startGuns.slice();
  A.owned = HS.carry.slice();
  HS.night = 0; // 先到白天的畫面選同伴，按「入夜」才是第一夜
  if (town) hTownInit();
  houseDay();
}
const hEnts = () => [].concat(...HS.rooms.map(r => r.ents));
const hEntMax = E => AR_H.ent.hp[E.lvl] * (E.type === 'door' ? AR_H.ent.doorMul : 1); // 這個入口目前等級的耐久上限
/* 每個方向三盞燈（左、中、右），各照亮自己那一段。hLit＝至少有一盞亮；hLitAll＝三盞全亮（才算完全不暗） */
const LAMP_X = [80, 240, 400];
const hCap = () => AR_H.power.cap[HS.gen]; // 電容量上限（發電機等級決定）
const hGrid = () => HS.power > 0 && !(HS.outT > 0); // 全屋的電有沒有在供應
const hZone = u => (u < -0.33 ? 0 : u > 0.33 ? 2 : 1); // 橫向位置屬於哪一盞燈（左中右）
const hLitAt = (r, u) => hPow(r) && r.lamps[hZone(u)]; // 這個方向的這個位置亮不亮
const hEntLit = E => hLitAt(HS.rooms[E.room], aEntPos(aStageEnt(AR.stages[HS.rooms[E.room].stage], E.at)).u);
const hPow = r => hGrid() || hSelfPowered(r); // 這個方向有沒有電（全屋有電，或電工在這裡）
const hLamps = r => (hPow(r) ? r.lamps.filter(Boolean).length : 0);
const hLit = r => hLamps(r) > 0;
const hLitAll = r => hLamps(r) === 3;
const hTurOn = r => r.turret > 0 && r.turHp > 0 && r.turProp && !r.turProp.dead && hPow(r); // 砲塔會不會動（要它上面那盞左燈亮著）
const hDev = k => HS.dev[k] && hGrid(); // 設備有沒有在運作
/* 看不看得到沒面對的方向（小地圖的細節、畫面邊緣「幾隻、多近」的警示）：今晚帶的是會盯梢的同伴（小孩）而且他還活著 */
const hSense = () => !hComp().dead && !!hComp().K.watch;
/* 通電鐵網：每個方向各自開關（和燈一樣）。這個方向裝了幾張、現在有沒有通電 */
const hFenceN = r => r.ents.filter(e => e.elec).length;
const hFenceOn = r => r.fence !== false && hFenceN(r) > 0 && hPow(r);
const hAlive = () => HS.team.filter(c => !c.dead).length;
/* 每晚開始時，為一個房間準備新的內容（白天買的油桶在這時擺上） */
function hMkStore(room, preview) {
  const store = aRoomNew(room.stage);
  store.breaks = []; // 家裡牆上的鐘和畫只是裝飾，不能打破拿東西
  for (const f of AR_H.rooms[room.i].fixtures || []) store.props.push(aMkProp(f[0], f[1], f[2])); // 這個方向每晚都有的東西
  (room.devs || []).forEach((k, i) => store.props.push(aMkProp(k, ...hDevAt(room, i)))); // 從外面帶回來裝的機關
  // 你擺的工事：沙包、躲藏櫃、油桶（油桶只用一晚）、砲塔
  for (const f of room.forts) {
    const p = aMkProp(f.k, f.u, f.z);
    p.fort = f;
    store.props.push(p);
  }
  if (!preview) room.forts = room.forts.filter(f => f.k !== 'barrel');
  else store.props = store.props.filter(p => !p.P.ambush); // 預覽時不放會自己跑出怪的東西
  room.turProp = null;
  if (room.turret > 0 && room.turHp > 0) hPlaceTurret(room, store.props);
  return store;
}
/* 帶回家的第 i 個機關擺在哪：你在佈置畫面搬過就用你擺的位置（room.devPos），沒搬過用預設的 */
const hDevAt = (room, i) => (room.devPos && room.devPos[i]) || AR_H.trips.devAt[i % 3];
function hPlaceTurret(room, props) {
  const at = room.turAt || AR_H.forts.turretAt;
  room.turProp = aMkProp('turret', at[0], at[1]);
  props.push(room.turProp);
}
/* 這個方向某一種工事有幾個 */
const hFortN = (r, k) => r.forts.filter(f => f.k === k).length;
/* 這個位置能不能擺（離別的工事和砲塔夠遠、在範圍內）。skip＝正在搬的那一個不算 */
function hFortOk(r, u, z, skip) {
  const F = AR_H.forts,
    near = (a, b) => Math.abs(a - u) < F.gap[0] && Math.abs(b - z) < F.gap[1];
  if (u < F.area[0] || u > F.area[1] || z < F.area[2] || z > F.area[3]) return false;
  if (r.forts.some(f => f !== skip && near(f.u, f.z))) return false;
  const t = r.turAt || F.turretAt;
  return !(r.turret > 0 && skip !== 'turret' && near(t[0], t[1]));
}
/* 一個工事被打壞了：沙包和躲藏櫃要重買，砲塔要修 */
function hFortLost(r, p) {
  const side = r.name.split(' · ')[1];
  if (p.fort) r.forts = r.forts.filter(f => f !== p.fort); // 沙包、躲藏櫃：壞了就沒了
  if (p.kind === 'turret') {
    r.turHp = 0;
    A.banner = side + '的砲塔被拆了';
    A.bannerSub = '';
    A.bannerT = 1.8;
  } else return;
  TL.ev('lost', { what: p.kind, room: r.i });
}
function hLoad(i) {
  const r = HS.rooms[i];
  aRoomEnter(r.store);
  A.enc.stage = r.stage;
  A.darkTarget = hLitAll(r) ? 0 : 1;
  A.darkK = A.darkTarget;
  if (A.hive) A.hive.x = AR.stages[r.stage].ents.find(e => e.type === 'door').x; // 巢母的眼睛（若在這個方向）長在這裡的門上
}
function houseGo(i) {
  if (i < 0 || i >= HS.rooms.length || i === HS.cur || A.phase !== 'wave') return;
  if (A.rootT > 0) {
    aText(240, 150, '被蛛網黏住，轉不了身', '#e8e8f0', true);
    sfx.empty();
    return;
  }
  HS.rooms[HS.cur].store.gas = A.gas; // 漏氣中的瓦斯留在那個方向（不會跟著你走）
  aRoomLeave();
  HS.cur = i;
  hLoad(i);
  A.gas = HS.rooms[i].store.gas || null;
  HS.rooms[i].store.gas = null;
  HS.switchT = 0.3;
  A.hold = false;
  HS.nail = false;
  if (hComp().follow) hSvSend(i); // 同伴跟著你過來
  sfx.toggle();
  TL.ev('room', { to: i });
}
/* 你沒看著的方向的怪挨了一下（砲塔、瓦斯爆炸）：死了的話照樣算擊殺 */
function hHitAway(r, m, dmg, w) {
  m.hp -= dmg;
  if (m.hp > 0) return;
  if (m.M.phased) return void (m.hp = 1); // BOSS 不會在你看不到的地方死掉
  m.st = 'dead';
  m.t = 1.5;
  if (m.loot) aLootBack(m); // 別的方向的竊賊死了：槍還你
  if (m.M.thief) A.thiefN = Math.max(0, A.thiefN - 1);
  A.kills++;
  A.scrap += m.M.scrap || 0;
  A.score += m.M.score;
  TL.ev('kill', { k: m.kind, w, room: r.i });
}
/* 瓦斯在你沒看著的方向炸了：那邊的怪全部挨炸、地上起火；你不在場，不會受傷 */
function hGasAway(r) {
  const G = r.store.gas;
  r.store.gas = null;
  for (const m of r.store.mons) if (m.st !== 'dead' && !m.M.part) hHitAway(r, m, xGasDmg(G, m), 'gas');
  for (const u of [-0.6, 0, 0.6]) r.store.fires.push({ u, z: 0.4, t: 3 });
  for (const p of r.store.props) if (!p.dead && p.P.boom) ((p.dead = true), (p.hp = 0)); // 油桶一起炸掉
  (r.store.oils || []).forEach(o => (o.lit = true));
  A.shake = Math.max(A.shake, 1);
  sfx.boom();
  A.banner = r.name.split(' · ')[1] + '的煤氣炸了';
  A.bannerSub = '';
  A.bannerT = 1.8;
}
/* 巨口登場：那一夜的怪清完之後才來。先安靜幾秒（提示你裝子彈），然後把你轉到牠進來的方向，牠從門口走進來。
   這之後其他方向不會再有怪（天已經快亮了，不再出怪），可以專心打牠。 */
function hMawEnter(dt) {
  const N = AR_H.nights[HS.night - 1],
    br =
      HS.rooms[
        Math.max(
          0,
          AR_H.rooms.findIndex(r => r.boss),
        )
      ],
    where = br.name.split(' · ')[1];
  if (HS.bossWait === undefined) {
    HS.bossWait = AR_H.bossEntry.wait;
    A.banner = '外面突然安靜下來了……';
    A.bannerSub = '有個大傢伙往' + where + '來了 — 趁現在裝子彈';
    A.bannerT = HS.bossWait;
    sfx.alert();
  }
  HS.bossWait -= dt;
  if (HS.bossWait > 0) return;
  HS.bossDone = true;
  HS.bossWait = undefined;
  A.rootT = 0;
  if (br.i !== HS.cur) houseGo(br.i); // 把你轉到牠進來的方向
  A.enc.waves[0].boss = true;
  const bm = aSpawn('boss', 'door');
  bm.hp = bm.maxHp = bm.maxHp * (N.bossHp || 1);
  A.banner = '!! 巨口 從' + where + '闖進來了 !!';
  A.bannerSub = '其他方向不會再有怪 — 專心打牠';
  A.bannerT = 2.6;
  A.shake = 1.6;
  sfx.boss();
  TL.ev('spawn', { k: 'boss', at: 'door', hp: Math.round(bm.maxHp) });
}
function houseNight() {
  const N = AR_H.nights[HS.night - 1],
    P = AR_H.power;
  HS.power = HS.night === 1 ? hCap() : Math.min(hCap(), HS.power + P.nightly);
  HS.power = Math.min(hCap(), HS.power);
  HS.outT = N.dark ? N.dur * P.outage : 0; // 停電夜：開場這段時間全屋沒電（電工所在的方向除外）
  for (const r of HS.rooms) {
    r.store = hMkStore(r);
    r.turT = 1;
  }
  // 今晚的同伴：選的那個死了就換下一個還活著的；從你面對的方向開始，預設跟著你
  if (hComp().dead)
    HS.comp = Math.max(
      0,
      HS.team.findIndex(c => !c.dead),
    );
  const comp = hComp();
  Object.assign(comp, {
    room: HS.cur,
    travelT: 0,
    follow: true,
    bagsBuilt: 0,
    workT: 0,
    cover: null,
    u: AR_H.survivors.home[0],
    z: AR_H.survivors.home[1],
    st: 'idle',
  });
  HS.out = [];
  HS.tracers = [];
  HS.clock = N.dur;
  HS.dawn = false;
  HS.spawnT = 3;
  HS.bossDone = false;
  A.buddy = HS.help ? { t: 2 } : null; // 白天幫過的鄰居今晚來幫忙開槍
  HS.help = false;
  HS.necroAt = (AR_H.nights[HS.night - 1] || {}).necro || 0;
  A.twist = HS.weather === 'fog' ? 'fog' : HS.weather === 'moon' ? 'frenzy' : null; // 白天預報的天氣
  A.rain = HS.weather === 'rain';
  HS.ceilAt =
    HS.night >= AR_H.ceiling.from && Math.random() < AR_H.ceiling.chance ? rand(AR_H.ceiling.at[0], AR_H.ceiling.at[1]) : 0;
  aReturnStolen(); // 昨晚被搶走沒拿回來的槍
  HS.hv = null;
  HS.surgeI = 0;
  HS.nail = false;
  HS.nailT = 0;
  A.enc = {
    type: 'house',
    waves: [{ name: '第 ' + HS.night + ' 夜 — ' + N.name, events: [], boss: false }],
    stage: HS.rooms[HS.cur].stage,
    final: HS.night >= AR_H.nights.length && !HS.town, // 小鎮版：最後一夜之後還要去搭火車
    tier: N.tier || AR.tierDefault, // 這一夜特色怪的行為等級
    eliteBase: HS.night >= 3,
    hpMul: 1 + (HS.night - 1) * AR_H.nightHp, // 每過一夜怪更硬 // 第 3 夜起偶爾出現菁英
  };
  A.wave = 0;
  A.waveT = 0;
  A.phase = 'wave';
  A.obj = { kind: 'house', done: false, hidden: true };
  A.endless = null;
  A.fleeAll = false;
  A.reinfT = 6;
  A.shatterT = 0;
  A.endT = 0;
  A.perks = null;
  A.birdT = rand(5, 9);
  A.acid = 0;
  A.reloading = 0;
  A.hold = false;
  for (const w of A.owned) {
    const d = aWdef(w);
    A.ws[w].mag = d.mag;
    if (aWbase(w).reserve > 0)
      A.ws[w].reserve = Math.min(
        aWbase(w).reserve,
        A.ws[w].reserve + Math.ceil(aWbase(w).reserve * (A.rules ? AR_H.nightAmmo : AR_H.nightAmmoEasy)),
      );
  }
  hLoad(HS.cur);
  state = 'arena';
  A.banner = A.enc.waves[0].name;
  A.bannerT = 2.4;
  TL.ev('enc', {
    night: HS.night,
    name: N.name,
    hp: A.hearts,
    power: Math.round(HS.power),
    ents: hEnts().map(e => e.lvl + ':' + Math.round(e.hp)),
  });
  sfx.wave();
}
/* 怪挑入口：只考慮牠能走的入口，越弱（耐久越低、已打穿）越容易被選中 */
function hEntFor(kind, not, room) {
  const M = AR.monsters[kind];
  let c = hEnts().filter(e => e !== not && (M.vent || M.via === 'vent' ? e.type === 'vent' : e.type !== 'vent'));
  if (room != null && c.some(e => e.room === room)) c = c.filter(e => e.room === room); // 指定要走哪個方向
  if (!c.length) return hEnts()[0];
  let tot = 0;
  const w = c.map(e => {
    const v =
      (1 / ((e.open ? 0 : e.hp) + 8)) *
      (e.type === 'door' ? AR_H.ent.doorPrefer[kind] || 1 : 1) *
      (AR_H.power.shy.indexOf(kind) >= 0 && hEntLit(e) ? AR_H.power.shyMul : 1) * // 怕光的怪避開亮著燈的入口
      ((AR_H.rooms[e.room].bias || {})[kind] || 1); // 有些怪特別愛走某個方向 // 越弱越容易被選；門另外看怪種的偏好
    tot += v;
    return v;
  });
  let r = Math.random() * tot;
  for (let i = 0; i < c.length; i++) {
    r -= w[i];
    if (r <= 0) return c[i];
  }
  return c[0];
}
function hEnter(o) {
  if (o.kind === 'tentacle') return hvEnter(o);
  const E = o.E;
  E.came = (E.came || 0) + 1; // 今晚從這個入口進來幾隻（白天畫面會顯示）
  TL.ev('enter', { k: o.kind, room: E.room, at: E.at });
  if (E.room === HS.cur) {
    const m = aSpawn(o.kind, E.at);
    m.hp = m.maxHp * clamp(o.hp / AR.monsters[o.kind].hp, 0.1, 1);
  } else {
    const m = aMkMon(o.kind, E.at, AR.stages[HS.rooms[E.room].stage]);
    m.st = 'walk';
    m.z = 0.02;
    m.hp = m.maxHp * clamp(o.hp / AR.monsters[o.kind].hp, 0.1, 1); // 在門外被倒刺、電網傷到的比例
    HS.rooms[E.room].store.mons.push(m);
  }
}
/* 這一夜會出哪些怪：照夜數解鎖的一般怪，加上這一夜的特色怪（資料的 special） */
function hPool(d) {
  const WG = ROUTE.waveGen,
    N = AR_H.nights[HS.night - 1] || {};
  return Object.keys(WG.cost)
    .filter(
      k =>
        (AR_H.nightFrom[k] !== undefined ? HS.night >= AR_H.nightFrom[k] : d >= WG.from[k]) &&
        !(AR.monsters[k].big && HS.night < 4),
    )
    .concat(N.special || [], N.special || []);
}
/* 猛攻：n 隻怪在幾秒內同時抵達各個入口（厚血規則下數量少一些） */
function hSurge(n, text) {
  const WG = ROUTE.waveGen,
    d = HS.night + 1,
    pool = hPool(d);
  n = Math.max(2, Math.round(n * (A.rules ? 0.7 : 1)));
  for (let i = 0; i < n; i++) {
    const k = Math.random() < 0.5 ? 'shambler' : aPick(pool);
    const front = AR_H.rooms.findIndex(r => r.surge && Math.random() < r.surge); // 猛攻大多衝正門那個方向
    HS.out.push({ kind: k, E: hEntFor(k, null, front >= 0 ? front : null), t: 0, arr: rand(0.4, 3.5) });
  }
  if (text) {
    A.banner = text;
    A.bannerSub = '';
    A.bannerT = 2;
    sfx.wave();
  }
  TL.ev('surge', { n });
  return n;
}
function houseUpdate(dt) {
  if (!HS || A.phase !== 'wave') return;
  const N = AR_H.nights[HS.night - 1],
    EN = AR_H.ent,
    cur = HS.rooms[HS.cur];
  HS.switchT = Math.max(0, HS.switchT - dt);
  A.birdT -= dt * 0.35 * HS.lootUp;
  for (let i = HS.tracers.length - 1; i >= 0; i--) {
    HS.tracers[i].t -= dt;
    if (HS.tracers[i].t <= 0) HS.tracers.splice(i, 1);
  }
  // 夜晚時鐘、出怪、BOSS
  if (!HS.dawn) {
    HS.clock -= dt;
    HS.spawnT -= dt;
    if (HS.spawnT <= 0) {
      const WG = ROUTE.waveGen,
        d = HS.night + 1,
        pool = hPool(d),
        k = Math.random() < 0.4 ? 'shambler' : pool[(Math.random() * pool.length) | 0];
      HS.out.push({ kind: k, E: hEntFor(k), t: 0, arr: 1 });
      HS.spawnT = (WG.cost[k] || 2.4) * N.rate * rand(0.8, 1.2) * ((A.rules && A.rules.houseRate) || 1);
    }
    // 喚屍者（有的夜晚才有）：從你面對的方向進來
    if (HS.necroAt && 1 - HS.clock / N.dur >= HS.necroAt) {
      HS.necroAt = 0;
      HS.out.push({ kind: 'necro', E: hEntFor('necro', null, HS.cur), t: 0, arr: 1 });
      A.banner = '喚屍者來了';
      A.bannerSub = '牠會把屍體叫起來 — 燒掉屍體，或趁牠舉手時集火';
      A.bannerT = 2.2;
      sfx.boss();
    }
    // 天花板掉下一群（每晚最多一次）
    if (HS.ceilAt && 1 - HS.clock / N.dur >= HS.ceilAt) {
      HS.ceilAt = 0;
      aLevelEvent('spiders');
    }
    // 猛攻：一群怪同時衝上來
    const SG = AR_H.surge;
    if (HS.surgeI < SG.at.length && 1 - HS.clock / N.dur >= SG.at[HS.surgeI]) {
      HS.surgeI++;
      HS.spawnT += hSurge(SG.size[0] + SG.size[1] * (HS.night - 1), '牠們一起衝上來了！') * SG.lull; // 猛攻之後安靜一陣子
    }
    if (HS.clock <= 0) {
      HS.clock = 0;
      HS.dawn = true; // 不再有新的怪，但門外的不會消失：牠們發狂猛攻，一定要打完
      hSurge(AR_H.surge.dawn[0] + AR_H.surge.dawn[1] * (HS.night - 1), ''); // 天亮前的最後一波
      A.banner = HS.out.length ? '天快亮了 — 門外的怪發狂了！' : '天快亮了 — 清掉屋裡的怪';
      A.bannerT = 2.2;
    }
  }
  hvUpdate(dt, cur);
  // 門外的怪：打入口；太久沒進展就改找更弱的
  for (const E of hEnts()) {
    E.shake = Math.max(0, E.shake - dt);
    E.fixT = Math.max(0, (E.fixT || 0) - dt);
    E.n = 0;
  }
  for (let i = HS.out.length - 1; i >= 0; i--) {
    const o = HS.out[i],
      E = o.E;
    if (o.hp === undefined) o.hp = AR.monsters[o.kind].hp;
    if (o.arr > 0) {
      o.arr -= dt;
      continue;
    }
    if (E.open) {
      hEnter(o);
      HS.out.splice(i, 1);
      continue;
    }
    E.n++;
    if (EN.thorns[E.lvl]) {
      o.hp -= EN.thorns[E.lvl] * dt; // 倒刺：打入口的怪自己也受傷
      if (o.hp <= 0) {
        const M = AR.monsters[o.kind];
        A.kills++;
        A.score += M.score;
        A.scrap += M.scrap || 0;
        TL.ev('kill', { k: o.kind, w: 'thorns', room: E.room });
        HS.out.splice(i, 1);
        continue;
      }
    }
    const fenced = E.elec && hFenceOn(HS.rooms[E.room]);
    const ek = fenced && hSelfPowered(HS.rooms[E.room]) ? HS.rooms[E.room].sv.K : null; // 電工在這個方向：鐵網更強
    if (fenced) o.hp -= AR_H.devices.fence.dps * (ek ? ek.fenceDps : 1) * dt;
    if (o.hp <= 0) {
      const M = AR.monsters[o.kind];
      A.kills++;
      A.score += M.score;
      A.scrap += M.scrap || 0;
      TL.ev('kill', { k: o.kind, w: 'fence', room: E.room });
      HS.out.splice(i, 1);
      continue;
    }
    E.braceT = Math.max(0, (E.braceT || 0) - dt);
    // 天快亮時怪發狂：力道加倍，而且修補的加成、鐵網都擋不住（不然這一夜可能永遠結束不了）
    const soften =
      HS.dawn && !HS.hv
        ? AR_H.dawnRage
        : (E.braceT > 0 ? EN.brace[1] : 1) * (fenced ? AR_H.devices.fence.breakMul * (ek ? ek.fenceBreak : 1) : 1);
    E.hp -= soften * EN.breakDps * (EN.kindMul[o.kind] || 1) * (AR_H.nightBreak[HS.night - 1] || 1) * dt; // 越後面的夜晚，怪拆得越快
    E.shake = 0.15;
    o.t += dt;
    E.thudT -= dt;
    if (E.thudT <= 0) {
      E.thudT = rand(0.5, 0.9);
      const dr = E.room - HS.cur;
      SND.pan = clamp(dr * 0.7 + (dr === 0 ? aEntPos(aStageEnt(AR.stages[HS.rooms[E.room].stage], E.at)).u * 0.6 : 0), -1, 1);
      SND.vol = dr === 0 ? 1 : 0.55;
      sfx.thud();
      SND.pan = 0;
      SND.vol = 1;
    }
    if (E.hp <= 0) {
      E.hp = 0;
      E.open = true;
      TL.ev('breach', { room: E.room, at: E.at, lvl: E.lvl });
      if (E.room === HS.cur) {
        if (E.at[0] === 'w') aShatter(E.at);
        else sfx.breach();
        A.shake = Math.max(A.shake, 0.6);
      } else {
        SND.vol = 0.6;
        sfx.breach();
        SND.vol = 1;
      }
    } else if (o.t > EN.bored) {
      const alt = hEntFor(o.kind, E);
      if ((alt.open ? 0 : alt.hp) < E.hp * 0.6) {
        o.E = alt;
        o.arr = 1.6;
      }
      o.t = 0;
    }
  }
  // 入口與群戰引擎的入口狀態同步
  for (const E of cur.ents) {
    if (E.type === 'door' && HS.hv && HS.hv.giant && HS.hv.giant.room === HS.cur) continue; // 巨眼正從這扇門探進來
    A.ent[E.at].broken = E.open;
    A.ent[E.at].open = E.open ? 1 : 0;
  }
  // 加固入口（按住 E，花零件）
  const mo = aMouse();
  let hov = null;
  for (const E of cur.ents) {
    const R = hRect(E);
    if (mo.x >= R.x - 8 && mo.x <= R.x + R.w + 8 && mo.y >= R.y - 8 && mo.y <= R.y + R.h + 8) hov = E;
  }
  HS.hov = hov;
  if (HS.nail && hov && !(hov.spike > 0) && A.scrap >= EN.nailCost && (hov.open || hov.hp < hov.maxHp)) {
    if (HS.nailE !== hov) {
      HS.nailE = hov;
      HS.nailT = 0;
    }
    HS.nailT += dt;
    A.fireCd = Math.max(A.fireCd, 0.12);
    A.hold = false;
    if (HS.nailT >= EN.nailTime) {
      const add = EN.nail + EN.nailUp * HS.nailUp;
      if (hov.open) {
        hov.open = false;
        hov.hp = Math.max(EN.openHp, add);
      } else hov.hp = Math.min(hov.maxHp, hov.hp + add);
      A.scrap -= EN.nailCost;
      hov.braceT = EN.brace[0]; // 剛修好的幾秒比較耐打
      HS.nailT = 0;
      sfx.barricade();
      TL.ev('board', { room: hov.room, at: hov.at, hp: Math.round(hov.hp) });
    }
  } else if (HS.nail && hov && !hov.open && AR_H.day.upgrade[hov.lvl] !== undefined && A.scrap >= AR_H.day.upgrade[hov.lvl]) {
    // 入口是滿的：繼續按住就直接升級（木板 → 鐵窗 → 倒刺鐵網）
    if (HS.nailE !== hov) {
      HS.nailE = hov;
      HS.nailT = 0;
    }
    HS.nailT += (dt * EN.nailTime) / AR_H.nightUpgradeTime;
    A.fireCd = Math.max(A.fireCd, 0.12);
    A.hold = false;
    if (HS.nailT >= EN.nailTime) {
      A.scrap -= AR_H.day.upgrade[hov.lvl];
      hov.lvl++;
      hov.maxHp = hov.hp = hEntMax(hov);
      HS.nailT = 0;
      HS.nail = false;
      sfx.build();
      const R = hRect(hov);
      aText(R.x + R.w / 2, R.y - 14, '升級：' + EN.names[hov.lvl], '#ffd24a', true);
      TL.ev('upgrade', { room: hov.room, at: hov.at, lvl: hov.lvl, night: true });
    }
  } else {
    HS.nailT = 0;
    HS.nailE = null;
  }
  // 電力：亮燈的方向耗電，那個方向有砲塔的話再多耗一些
  const PW = AR_H.power;
  let drain = 0;
  const DV = AR_H.devices;
  let dLamp = 0,
    dTur = 0;
  for (const r of HS.rooms)
    if (!hSelfPowered(r)) {
      dLamp += (PW.light * hLamps(r)) / 3;
      dTur += hTurOn(r) ? PW.turret[r.turret] : 0;
      if (hFenceOn(r)) drain += DV.fence.drain * hFenceN(r); // 鐵網：開著的方向，每張各算一份
    }
  drain += dLamp + dTur;
  HS.drainParts = [dLamp, dTur]; // 電工在的方向不吃全屋的電
  hSvTravel(dt);
  for (const r of HS.rooms) hSvUpdate(r, dt, r.i === HS.cur);
  if (HS.outT > 0) {
    HS.outT -= dt;
    drain = 0; // 停電中：全屋的設備都停，也不耗電
    if (HS.outT <= 0) {
      A.banner = '電來了！';
      A.bannerSub = '';
      A.bannerT = 1.6;
      sfx.build();
    }
  }
  HS.drainNow = (HS.power > 0 ? drain : 0) - hSvGen();
  HS.power = Math.min(hCap(), HS.power + hSvGen() * dt); // 電工發的電
  // 屍變：躺在暗處太久的屍體會站起來
  const RS = AR_H.rise;
  if (HS.night >= RS.from && !A.hive)
    for (const c of A.corpses.slice()) {
      if (hLitAt(cur, c.u)) continue;
      c.t = (c.t || 0) + dt;
      if (c.t >= RS.time) aRevive(c, RS.hpFrac, '屍變！（開燈或燒掉屍體可以防止）');
    }
  // 亮處的怪：變慢、容易硬直；暗影在亮處會被燒
  for (const m of A.mons) if (m.st !== 'dead' && hLitAt(cur, m.u)) m.lit = Math.max(m.lit || 0, 0.12);
  // 小孩的手電筒：不管這個方向有沒有開燈，照著離你最近的那隻怪（牠算在亮處：變慢、容易硬直，畫面上也看得到）
  if (!cur.sv.dead && cur.sv.K && cur.sv.K.lightR) {
    const m = aFoes()
      .filter(o => o.st !== 'enter' && o.st !== 'ceil' && !o.M.part)
      .sort((a, b) => b.z - a.z)[0];
    if (m) {
      const q = aPos(m);
      m.lit = Math.max(m.lit || 0, 0.12);
      A.spots.push({ x: q.x, y: q.y - m.M.h * q.s * 0.5, r: cur.sv.K.lightR * Math.max(0.7, q.s) });
    }
  }
  if (drain) {
    HS.power -= drain * dt;
    if (HS.power <= 0) {
      HS.power = 0;
      A.banner = '停電！';
      A.bannerT = 1.6;
      sfx.powerDown();
    }
  }
  A.darkTarget = hLitAll(cur) ? 0 : 1;
  // 只開部分的燈：整體是暗的，亮著的那幾盞各照亮自己那一段
  if (!hLitAll(cur) && hPow(cur)) cur.lamps.forEach((on, i) => on && A.spots.push({ x: LAMP_X[i], y: 118, r: 118 }));
  // 砲塔（亮燈才會動）：目前這間
  const T = AR_H.turret;
  if (hTurOn(cur)) {
    cur.turT -= dt;
    if (cur.turT <= 0) {
      const L = aFoes()
          .filter(m => m.st !== 'enter' && m.st !== 'hide' && m.st !== 'ceil' && hLitAt(cur, m.u)) // 砲塔只看得到亮處的怪
          .sort((a, b) => b.z - a.z),
        m = L[0];
      if (m) {
        const q = aPos(m),
          hy = q.y - m.M.h * q.s * 0.5;
        HS.tracers.push({ x: q.x, y: hy, t: 0.08 });
        cur.turProp.flash = 0.05;
        aHit(m, T[cur.turret][0], { w: 'turret', knock: 0.03, stun: 0.12, hx: q.x, hy });
        sfx.turret();
        cur.turT = T[cur.turret][1];
      } else {
        cur.turT = 0.2;
        // 有怪但都在暗處：提醒一下砲塔為什麼不開火
        cur.darkNote = (cur.darkNote || 0) - 0.2;
        if (cur.darkNote <= 0 && aFoes().some(m => m.st !== 'enter' && !hLitAt(cur, m.u))) {
          cur.darkNote = 4;
          const tp = aProj(cur.turProp.u, cur.turProp.z);
          aText(tp.x, tp.y - 40, '太暗，砲塔看不到', '#ffb0a0');
        }
      }
    }
  }
  // 沒看著的方向：怪照樣往你走，走到身邊就從背後打你；那個方向有砲塔且亮燈的話會被打
  const BK = AR_H.back;
  HS.backT = Math.max(0, HS.backT - dt);
  for (const r of HS.rooms) {
    if (r.i === HS.cur) continue;
    const L = r.store.mons;
    r.near = 0; // 最靠近你的那隻走到哪了（0 遠..1 貼身），給畫面邊緣的警示用
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i];
      if (m.st === 'dead') {
        m.t += dt;
        if (m.t > 2) L.splice(i, 1);
        continue;
      }
      if (m.kind === 'boss') {
        // 你不在的方向的巨口：每隔幾秒砸一下那邊的工事（都沒了就打同伴、再來是你）
        m.backT = (m.backT || 3) - dt;
        if (m.backT <= 0) ((m.backT = 4), hBackHit(r));
        r.near = 1;
        continue;
      }
      if (m.M.part || m.M.thief) continue; // 竊賊從不打人（不管有沒有偷到槍）
      if (m.z < AR.atkZ) {
        m.z = Math.min(AR.atkZ, m.z + ((Math.max(0.05, m.M.spd) * dt) / BK.slow) * (hLit(r) ? 1 : AR.dark.spd));
        m.backT = BK.firstHit;
      } else {
        m.backT -= dt;
        if (m.backT <= 0) {
          m.backT = BK.hitEvery;
          hBackHit(r);
        }
      }
      r.near = Math.max(r.near, m.z / AR.atkZ);
    }
    if (r.store.gas && (r.store.gas.t -= dt) <= 0) hGasAway(r);
    if (hTurOn(r)) {
      r.turT -= dt;
      if (r.turT <= 0) {
        const m = L.filter(m => m.st !== 'dead' && !m.M.part && hLitAt(r, m.u)).sort((a, b) => b.z - a.z)[0];
        if (m) {
          r.turT = T[r.turret][1];
          hHitAway(r, m, T[r.turret][0], 'turret');
        } else r.turT = 0.3;
      }
    }
  }
  // 天快亮了：還躲在別的方向的竊賊丟下槍逃走
  if (HS.dawn)
    for (const r of HS.rooms)
      if (r.i !== HS.cur)
        for (const m of r.store.mons)
          if (m.M.thief && m.st !== 'dead') {
            if (m.loot) aLootBack(m);
            m.st = 'dead';
            m.gone = true;
            A.thiefN = Math.max(0, A.thiefN - 1);
          }
  // 最後一夜：那一夜的怪清完之後，巢母才登場
  const nightClear =
    HS.dawn &&
    !HS.out.length &&
    !aAlive().length &&
    HS.rooms.every(r => r.i === HS.cur || !r.store.mons.some(m => m.st !== 'dead'));
  if (nightClear && AR_H.nights[HS.night - 1].boss === 'maw' && !HS.bossDone) {
    hMawEnter(dt);
    return;
  }
  if (nightClear && AR_H.nights[HS.night - 1].boss === 'hive' && !HS.hv) {
    hvStart();
    return;
  }
  // 天亮
  if (
    (!HS.hv || HS.hv.done) &&
    HS.dawn &&
    !HS.out.length &&
    !aAlive().length &&
    HS.rooms.every(r => r.i === HS.cur || !r.store.mons.some(m => m.st !== 'dead'))
  ) {
    TL.ev('enc', { night: HS.night, clear: 1, hp: A.hearts, ents: hEnts().map(e => (e.open ? 'X' : Math.round(e.hp))) });
    TL.autosave();
    if (HS.night >= AR_H.nights.length && HS.town) {
      sfx.wave();
      A.banner = '天亮了 — 火車今天會來';
      A.bannerT = 1.8;
      HS.lastDay = true;
      aOfferPerks(() => houseDay());
    } else if (HS.night >= AR_H.nights.length) {
      A.phase = 'clear';
      A.endT = 0;
      A.banner = '天亮了，救援抵達';
      A.bannerT = 1.6;
      sfx.wave();
    } else {
      sfx.wave();
      A.banner = '天亮了';
      A.bannerT = 1.5;
      aOfferPerks(() => houseDay());
    }
  }
}
function houseDown(button, mx, my) {
  if (A.phase !== 'wave') return false;
  if (button === 0 && my >= 484 && mx >= W - 250) {
    const i = Math.floor((mx - (W - 250)) / 82);
    if (i >= 0 && i < HS.rooms.length) {
      if (mx - (W - 250) - i * 82 >= 50 && my >= 484 + 32 && hFenceN(HS.rooms[i])) {
        hToggleFence(HS.rooms[i]); // 右下角的「網」：開關那個方向的鐵網
        return true;
      }
      if (mx - (W - 250) - i * 82 >= 50 && my < 484 + 20) {
        hToggleLight(HS.rooms[i]); // 點小地圖右上角的燈號：開關那個方向的燈，不用轉過去
        return true;
      }
      houseGo(i);
      return true;
    }
  }
  return false;
}
/* 開關一個方向的燈（三盞一起） */
function hToggleLight(r) {
  if (!hPow(r)) {
    sfx.empty();
    A.banner = HS.outT > 0 ? '停電中' : '沒電了';
    A.bannerT = 1;
    return;
  }
  const on = !r.lamps[0];
  r.lamps = [on, on, on];
  sfx.toggle();
  A.banner = r.name.split(' · ')[1] + (on ? '：開燈' : '：關燈');
  A.bannerSub = on ? '砲塔會開火、怪變慢、怕光的怪不來（每秒耗電 ' + AR_H.power.light + '）' : '省電，但砲塔看不到、怪比較快';
  A.bannerT = 1.5;
  TL.ev('light', { room: r.i, on });
}
/* 設備開關、同伴指令：快捷鍵和面板上的按鈕共用 */
const hHasDev = dk => dk !== 'fence' || hFenceN(HS.rooms[HS.cur]) > 0; // 鐵網的按鈕：這個方向有裝才出現
/* 開關一個方向的通電鐵網 */
function hToggleFence(r) {
  if (!hFenceN(r)) return;
  if (!hPow(r)) {
    sfx.empty();
    A.banner = HS.outT > 0 ? '停電中' : '沒電了';
    A.bannerT = 1;
    return;
  }
  r.fence = r.fence === false;
  sfx.toggle();
  A.banner = r.name.split(' · ')[1] + '的鐵網：' + (r.fence ? '開' : '關');
  A.bannerSub = r.fence
    ? AR_H.devices.fence.tip + '（' + hFenceN(r) + ' 張，每秒耗電 ' + +(AR_H.devices.fence.drain * hFenceN(r)).toFixed(2) + '）'
    : '省電';
  A.bannerT = 1.8;
  TL.ev('device', { k: 'fence', room: r.i, on: r.fence });
}
function hToggleDev(dk) {
  if (dk === 'fence') return hToggleFence(HS.rooms[HS.cur]);
  if (!hHasDev(dk)) return;
  HS.dev[dk] = !HS.dev[dk];
  sfx.toggle();
  A.banner = AR_H.devices[dk].name + (HS.dev[dk] ? '：開' : '：關');
  A.bannerSub = AR_H.devices[dk].tip + '（每秒耗電 ' + AR_H.devices[dk].drain + '）';
  A.bannerT = 1.8;
  TL.ev('device', { k: dk, on: HS.dev[dk] });
}
function hToggleFollow() {
  const c = hComp();
  if (c.dead || c.K.alwaysFollow) return; // 小孩永遠跟著你
  c.follow = !c.follow; // 留在原地 ⇄ 跟著我
  if (c.follow) hSvSend(HS.cur);
  sfx.toggle();
  TL.ev('comp', { follow: c.follow, room: c.room });
}
/* 面板上的開關：要電的設備、同伴跟隨 */
function housePanelChips() {
  const out = [];
  for (const dk in AR_H.devices) {
    if (!hHasDev(dk)) continue;
    const D = AR_H.devices[dk];
    out.push({
      key: D.key.toUpperCase(),
      label: D.name.slice(0, 2),
      on: dk === 'fence' ? hFenceOn(HS.rooms[HS.cur]) : hDev(dk),
      act: () => hToggleDev(dk),
    });
  }
  {
    const r = HS.rooms[HS.cur],
      on = hPow(r) && r.lamps[0];
    out.unshift({ key: 'T', label: '電燈', on, sub: on ? '開' : '關', act: () => hToggleLight(r) }); // 這個方向的燈
  }
  const c = hComp();
  if (!c.dead && !c.K.alwaysFollow)
    out.push({
      key: 'H',
      label: c.K.name[0] + (c.K.name[1] || ''),
      on: c.follow,
      sub: c.follow ? '跟著' : '留守',
      act: hToggleFollow,
    });
  return out;
}
function houseKey(e, k) {
  if (k === 'a' || e.key === 'ArrowLeft') {
    houseGo(HS.cur - 1);
    return true;
  }
  if (k === 'd' || e.key === 'ArrowRight') {
    houseGo(HS.cur + 1);
    return true;
  }
  if (k === 'e') {
    HS.nail = true;
    return true;
  }
  for (const dk in AR_H.devices)
    if (k === AR_H.devices[dk].key) {
      hToggleDev(dk);
      return true;
    }
  if (k === 'h') {
    hToggleFollow();
    return true;
  }
  if (k === 't') {
    hToggleLight(HS.rooms[HS.cur]);
    return true;
  }
  return false;
}
/* ---------- 夜晚的繪製 ---------- */
function houseDrawEnts() {
  for (const E of HS.rooms[HS.cur].ents) {
    const R = hRect(E),
      j = E.shake > 0 ? Math.round(rand(-1, 1)) : 0,
      k = clamp(E.hp / E.maxHp, 0, 1),
      vent = E.type === 'vent';
    if (!E.open) {
      // 依等級畫不同的樣子：1 木板｜2 鐵窗（直的鐵條）｜3 倒刺鐵網
      if (E.lvl >= 3) {
        ar(ax, R.x + j, R.y, R.w, R.h, '#4a5060');
        ar(ax, R.x + j, R.y, R.w, 2, '#7a8296');
        // 倒刺鐵網：交叉的鐵絲，節點上有尖刺
        for (let yy = R.y + 3; yy < R.y + R.h - 1; yy += vent ? 5 : 9) ar(ax, R.x + j, yy, R.w, 1, '#1a1e28');
        for (let xx = R.x + 3; xx < R.x + R.w - 1; xx += vent ? 6 : 9) {
          ar(ax, xx + j, R.y, 1, R.h, '#1a1e28');
          for (let yy = R.y + 3; yy < R.y + R.h - 1; yy += vent ? 5 : 9) {
            ar(ax, xx - 1 + j, yy - 1, 3, 3, '#c8d0e0');
            ar(ax, xx + j, yy - 2, 1, 5, '#e8eef8');
          }
        }
      } else if (E.lvl === 2) {
        for (let xx = R.x + 3; xx < R.x + R.w - 2; xx += vent ? 5 : 8) {
          ar(ax, xx + j, R.y, 3, R.h, '#1a1e28');
          ar(ax, xx + j, R.y, 2, R.h, '#8a94a8');
        }
      }
      const n = vent ? (k > 0.5 ? 2 : 1) : Math.max(1, Math.ceil(k * (E.lvl === 0 ? 1 : E.lvl === 1 ? 4 : 2)));
      if (E.lvl < 3)
        for (let i = 0; i < n; i++) {
          const yy = R.y + ((i + 0.5) * R.h) / n - (vent ? 2 : 4) + (i % 2 ? 1 : -1);
          ar(ax, R.x - 5 + j, yy - 1, R.w + 10, vent ? 5 : 9, '#0b0a10');
          ar(ax, R.x - 4 + j, yy, R.w + 8, vent ? 3 : 7, i % 2 ? '#7a5a3c' : '#6a4c32');
          ar(ax, R.x - 4 + j, yy, R.w + 8, 1, '#a8845a');
        }
    }
    if (E.elec && !E.open) {
      // 通電鐵網：通著電時有跳動的電弧
      const on = hFenceOn(HS.rooms[HS.cur]);
      ar(ax, R.x - 3, R.y - 2, 2, R.h + 4, on ? '#ffe060' : '#5a5030');
      ar(ax, R.x + R.w + 1, R.y - 2, 2, R.h + 4, on ? '#ffe060' : '#5a5030');
      if (on)
        for (let i = 0; i < 3; i++) {
          const yy = R.y + ((A.t * 60 + i * 37) % R.h),
            xx = R.x + ((A.t * 90 + i * 53) % R.w);
          ar(ax, xx, yy, 4, 1, '#bfe8ff');
          ar(ax, xx + 3, yy + 1, 3, 1, '#fff');
        }
    }
    if (E.fixT > 0) {
      // 維修工正在修這個入口：一把扳手在敲
      const up = Math.sin(A.t * 14) > 0 ? 0 : 2;
      ar(ax, R.x + R.w + 4, R.y + 6 + up, 2, 8, '#c8ccd0');
      ar(ax, R.x + R.w + 2, R.y + 4 + up, 6, 3, '#c8ccd0');
      ar(ax, R.x + R.w + 2, R.y - 4, 6, 6, '#60c060');
      ar(ax, R.x + R.w + 4, R.y - 3, 2, 4, '#eaffea');
      ar(ax, R.x + R.w + 3, R.y - 2, 4, 2, '#eaffea');
    }
    const by = R.y - 9;
    ar(ax, R.x, by, R.w, 3, '#1a1410');
    ar(ax, R.x, by, R.w * k, 3, E.open ? '#ff3030' : k > 0.5 ? '#60c060' : k > 0.25 ? '#e0a030' : '#d83030');
    if (E.open && Math.sin(A.t * 10) > 0) ar(ax, R.x, by, R.w, 3, '#ff3030');
    for (let i = 0; i < Math.min(6, E.n || 0); i++) ar(ax, R.x + i * 5, by - 5, 3, 3, '#ff5040'); // 門外有幾隻在打
    if (HS.nailE === E && HS.nailT > 0) {
      ar(ax, R.x, R.y + R.h + 3, R.w, 3, '#221a10');
      ar(ax, R.x, R.y + R.h + 3, (R.w * HS.nailT) / AR_H.ent.nailTime, 3, '#d8a850');
    }
  }
}
/* 沒看著的方向，一隻怪打了一下：先拆砲塔，再打倖存者，最後才是你 */
function hBackHit(r) {
  HS.backSide = r.i < HS.cur ? -1 : 1;
  HS.backT = 0.9;
  // 順序：擋路的工事（沙包、砲塔）→ 倖存者（躲著的話挨打的是掩體）→ 你
  const block = r.store.props.find(p => !p.dead && p.P.block);
  if (block) {
    sfx.clang();
    hPropHurt(r, block, AR.blocking.dmg);
  } else if (!r.sv.dead) hSvHit(r.sv);
  else {
    const n0 = (A.hurtLog || []).length,
      side = r.name.split(' · ')[1];
    aPlayerHurt(1, 'back');
    const hl = A.hurtLog && A.hurtLog[A.hurtLog.length - 1];
    if (hl && hl.by === 'back' && (A.hurtLog.length > n0 || A.t - hl.t < 0.05)) {
      hl.label = side + '的怪從背後打你'; // 說清楚是哪個方向
      aText(240, 196, side + '有怪在打你 — 轉過去', '#ff6a5a', true);
    }
  }
}
/* 沒看著的方向有多危險：畫面左右邊緣的警示。
   紅條越長＝最近的那隻越靠近你；走到身邊後整條閃爍，並且會開始扣血。 */
function houseBackWarn() {
  for (const r of HS.rooms) {
    if (r.i === HS.cur) continue;
    const n = r.store.mons.filter(m => m.st !== 'dead' && !m.M.part).length;
    if (!n) continue;
    if (!hSense()) {
      // 沒帶小孩：只知道那邊有動靜，不知道多近、幾隻
      ctx.fillStyle = '#667';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = r.i < HS.cur ? 'left' : 'right';
      if (Math.sin(A.t * 3 + r.i) > 0.2) ctx.fillText('？ 有動靜', r.i < HS.cur ? 10 : W - 10, 372);
      continue;
    }
    const left = r.i < HS.cur,
      x = left ? 6 : W - 18,
      near = r.near || 0,
      hot = near >= 1,
      blink = Math.sin(A.t * (hot ? 22 : 6 + near * 10)) > 0;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 2, 148, 16, 204);
    ctx.fillStyle = hot ? (blink ? '#ff2020' : '#7a1010') : near > 0.6 ? '#ff7030' : '#c8a030';
    ctx.fillRect(x, 350 - 200 * near, 12, 200 * near);
    if (blink || !hot) {
      ctx.beginPath();
      ctx.moveTo(left ? 8 : W - 8, 126);
      ctx.lineTo(left ? 30 : W - 30, 108);
      ctx.lineTo(left ? 30 : W - 30, 144);
      ctx.fill();
    }
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = left ? 'left' : 'right';
    ctx.fillText((hot ? '背後被攻擊！ ' : '') + r.name.split(' · ')[1] + ' ' + n + ' 隻', left ? 26 : W - 26, 372);
  }
  if (HS.backT > 0) {
    const g = ctx.createLinearGradient(HS.backSide < 0 ? 0 : W, 0, HS.backSide < 0 ? 260 : W - 260, 0);
    g.addColorStop(0, 'rgba(255,0,0,' + 0.6 * (HS.backT / 0.9) + ')');
    g.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(HS.backSide < 0 ? 0 : W - 260, 0, 260, H);
  }
  ctx.textAlign = 'left';
}
function houseDrawWorld() {
  const r = HS.rooms[HS.cur];
  hvDrawEyes(); // 巢母的小眼睛長在牆上
  for (let i = 0; i < 3; i++) {
    const on = hPow(r) && r.lamps[i]; // 天花板上的三盞燈
    ar(ax, LAMP_X[i] - 1, 30, 2, 5, '#2a2e3a');
    ar(ax, LAMP_X[i] - 7, 35, 14, 4, on ? '#fff2a0' : '#2a2e3a');
    ar(ax, LAMP_X[i] - 6, 39, 12, 1, on ? '#ffd24a' : '#14161e');
  }
  if (!r.sv.dead && r.sv.beam && !r.sv.inside) {
    const q = aProj(r.sv.u, r.sv.z), // 小孩的手電筒光束
      b = r.sv.beam;
    ax.globalAlpha = 0.16;
    ax.fillStyle = '#fff2a0';
    ax.beginPath();
    ax.moveTo(q.x + 6, q.y - 26 * q.s);
    ax.lineTo(b.x - 14, b.y - 16);
    ax.lineTo(b.x + 14, b.y + 16);
    ax.fill();
    ax.globalAlpha = 1;
  }
  if (r.turProp && !r.turProp.dead) {
    const q = aProj(r.turProp.u, r.turProp.z); // 砲塔的彈道
    ax.strokeStyle = '#fff0a0';
    ax.lineWidth = 1;
    for (const t of HS.tracers) {
      ax.globalAlpha = t.t / 0.08;
      ax.beginPath();
      ax.moveTo(q.x, q.y - 34 * q.ps);
      ax.lineTo(t.x, t.y);
      ax.stroke();
    }
    ax.globalAlpha = 1;
  }
  if (HS.switchT > 0) {
    ax.fillStyle = 'rgba(0,0,0,' + HS.switchT / 0.3 + ')';
    ax.fillRect(0, 0, LW, LH);
  }
}
function houseHUD() {
  const N = AR_H.nights[HS.night - 1],
    k = 1 - HS.clock / N.dur,
    hrs = 22 + 8 * k,
    hh = Math.floor(hrs) % 24,
    mm = Math.floor((hrs % 1) * 6) * 10;
  ctx.textAlign = 'center';
  ctx.font = '14px monospace';
  ctx.fillStyle = HS.dawn ? '#ffd24a' : '#9cc';
  ctx.fillText(
    (hh < 10 ? '0' : '') +
      hh +
      ':' +
      (mm < 10 ? '0' : '') +
      mm +
      ' · ' +
      HS.rooms[HS.cur].name +
      (hLit(HS.rooms[HS.cur]) ? '' : '（暗）'),
    480,
    48,
  );
  rect(400, 54, 160, 4, '#1a1e2a');
  rect(400, 54, 160 * k, 4, HS.dawn ? '#ffd24a' : '#5a7ab0');
  ctx.textAlign = 'left';
  ctx.font = '13px monospace';
  const pk = HS.power / hCap(),
    low = pk < 0.25;
  ctx.fillStyle = low ? (Math.sin(A.t * 10) > 0 ? '#ff5040' : '#933') : '#9cff7a';
  ctx.fillText('電力', 20, 56);
  rect(56, 48, 110, 8, '#141a14');
  rect(56, 48, 110 * pk, 8, low ? '#d04030' : '#6fcf50');
  ctx.fillStyle = '#ffd24a';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 180, 56);
  ctx.fillStyle = '#9ab';
  ctx.fillText(
    HS.outT > 0
      ? '停電中，還有 ' + Math.ceil(HS.outT) + ' 秒'
      : (HS.drainNow < 0 ? '充電 +' + (-HS.drainNow).toFixed(1) : '耗電 ' + (HS.drainNow || 0).toFixed(1)) +
          '/秒（燈 ' +
          HS.drainParts[0].toFixed(1) +
          ' 砲塔 ' +
          HS.drainParts[1].toFixed(1) +
          ' 設備 ' +
          Math.max(0, (HS.drainNow || 0) + hSvGen() - HS.drainParts[0] - HS.drainParts[1]).toFixed(1) +
          '）',
    270,
    56,
  );
  if (A.phase === 'wave') {
    if (HS.hov) {
      const E = HS.hov,
        EN = AR_H.ent,
        R = hRect(E),
        up = AR_H.day.upgrade[E.lvl],
        fix = E.open || E.hp < E.maxHp;
      let msg, can;
      if (fix) {
        can = A.scrap >= EN.nailCost;
        if (E.spike > 0) ((can = false), (msg = '先打掉入口上的尖刺才能補'));
        else
          msg = can
            ? '按住 E ' + (E.open ? '堵住破口' : '修補') + (EN.nailCost ? '（' + EN.nailCost + ' 零件）' : '（不花零件）')
            : '零件不夠，無法修補';
      } else if (up !== undefined) {
        can = A.scrap >= up;
        msg = '按住 E 升級成' + EN.names[E.lvl + 1] + '（' + up + ' 零件）';
      } else {
        can = true;
        msg = EN.names[E.lvl] + '：已是最高級';
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = can ? '#ffd24a' : '#933';
      ctx.fillText(msg, (R.x + R.w / 2) * 2, (R.y + R.h) * 2 + 26);
    }
    houseBackWarn();
  }
  // 小地圖：每間房一格，顯示入口耐久、門外/屋內的怪數、砲塔、燈
  ctx.font = '12px monospace';
  for (const r of HS.rooms) {
    const x = W - 250 + r.i * 82,
      y = 484,
      cur = r.i === HS.cur,
      see = cur || hSense(), // 沒看著的方向：今晚帶小孩才看得到狀況
      ins = !see ? 0 : cur ? aFoes().length : r.store.mons.filter(m => m.st !== 'dead').length;
    ctx.fillStyle = hLit(r) ? '#182238' : '#07090e';
    ctx.fillRect(x, y, 78, 48);
    ctx.strokeStyle = cur ? '#ffd24a' : ins ? (Math.sin(A.t * 12) > 0 ? '#ff2020' : '#600') : '#445';
    ctx.lineWidth = cur ? 3 : 2;
    ctx.strokeRect(x, y, 78, 48);
    ctx.textAlign = 'left';
    ctx.fillStyle = hLit(r) ? '#cde' : '#667';
    ctx.fillText(r.name.split(' · ')[1], x + 4, y + 13);
    {
      // 右上角：這個方向的燈（可以點）
      const on = hPow(r) && r.lamps[0];
      ctx.fillStyle = on ? '#3a3410' : '#12151c';
      ctx.fillRect(x + 52, y + 2, 24, 16);
      ctx.strokeStyle = on ? '#ffe060' : '#556';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 52.5, y + 2.5, 24, 16);
      ctx.fillStyle = on ? '#ffe060' : '#667';
      ctx.fillText(on ? '燈開' : '燈關', x + 53, y + 14);
    }
    if (hFenceN(r)) {
      // 右下角：這個方向的鐵網（可以點），數字是裝了幾張
      const on = hFenceOn(r);
      ctx.fillStyle = on ? '#10303a' : '#12151c';
      ctx.fillRect(x + 52, y + 32, 24, 14);
      ctx.strokeStyle = on ? '#7fe0ff' : '#556';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 52.5, y + 32.5, 24, 14);
      ctx.fillStyle = on ? '#7fe0ff' : '#667';
      ctx.fillText('網' + hFenceN(r), x + 55, y + 43);
    }
    if (r.turret) {
      ctx.fillStyle = r.turHp > 0 ? '#7fe0c0' : '#ff5040';
      ctx.fillText(r.turHp > 0 ? '砲' + r.turret : '砲壞', x + 28, y + 13);
    }
    ctx.fillStyle = r.sv.dead ? '#533' : r.sv.safe ? '#9cff7a' : '#ffb0a0'; // 綠＝躲好了，正在發揮專長
    ctx.fillText(r.sv.dead ? '' : r.sv.K.name[0] + '♥'.repeat(r.sv.hp), x + 4, y + 44);
    if (!see) {
      ctx.fillStyle = '#556';
      ctx.fillText('？看不到', x + 4, y + 29);
    }
    (see ? r.ents : []).forEach((E, j) => {
      const ex = x + 5 + j * 24,
        kk = E.hp / E.maxHp;
      ctx.fillStyle = E.open
        ? Math.sin(A.t * 10) > 0
          ? '#ff2020'
          : '#fff'
        : kk > 0.5
          ? '#60c060'
          : kk > 0.25
            ? '#e0a030'
            : '#d83030';
      ctx.fillRect(ex, y + 19, 20, E.type === 'vent' ? 5 : 9);
      ctx.fillStyle = '#000';
      ctx.fillRect(ex + 20 * kk, y + 19, 20 * (1 - kk), E.type === 'vent' ? 5 : 9);
      if (E.n) {
        // 門外有幾隻、最難纏的是哪一種（取名字的第一個字）
        const top = HS.out.filter(o => o.E === E).sort((a, b) => AR.monsters[b.kind].hp - AR.monsters[a.kind].hp)[0];
        ctx.fillStyle = Math.sin(A.t * 8) > 0 ? '#ff5040' : '#ffb0a0';
        ctx.fillText((top ? AR.monsters[top.kind].name[0] : '▲') + E.n, ex, y + 41);
      }
    });
    if (ins) {
      ctx.fillStyle = '#ff3030';
      ctx.textAlign = 'right';
      ctx.fillText('●' + ins, x + (hFenceN(r) ? 50 : 74), y + 41);
    }
  }
  if (HS.night === 1) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#778';
    ctx.fillText('A/D 轉身 · 按住 E 修補／升級入口 · T 開關這個方向的燈（或點右下的燈號）', W - 20, 78);
  }
  ctx.textAlign = 'left';
  // 今晚的同伴在哪、在做什麼
  const comp = hComp(),
    where =
      comp.travelT > 0 ? '正在趕去' + HS.rooms[comp.dest].name.split(' · ')[1] : '在' + HS.rooms[comp.room].name.split(' · ')[1];
  ctx.fillStyle = comp.dead
    ? '#644'
    : comp.st === 'flee'
      ? Math.sin(A.t * 12) > 0
        ? '#ff5040'
        : '#933'
      : comp.safe && comp.busy
        ? '#9cff7a'
        : '#9ab';
  ctx.fillText(
    '同伴 ' + comp.K.name + '：' + (comp.dead ? '已遇害' : where + ' · ' + (comp.travelT > 0 ? '路上' : hSvStatus(comp))),
    20,
    78,
  );
  ctx.textAlign = 'left';
}
/* ================= 白天 ================= */
function houseDay() {
  state = 'hday';
  hVisitRoll();
  {
    // 今晚的天氣：白天就知道，可以照著準備（BOSS 夜與停電夜沒有）
    const WX = AR_H.weather,
      N2 = AR_H.nights[HS.night];
    HS.weather =
      HS.night >= WX.from && N2 && !N2.boss && !N2.dark && Math.random() < WX.chance ? aPick(Object.keys(WX.kinds)) : null;
  }
  HS.ap = HS.town ? AR_H.townDay.ap : HS.night ? AR_H.day.apBase + hAlive() : 0; // 活著的倖存者越多，白天能做的事越多；第一夜之前只是選同伴（小鎮版：每天固定幾個行動）
  HS.townToday = 0; // 小鎮版：今天到鎮上去過幾個地點
  HS.townSeen = {}; // 今天去過哪些地點（同一個一天只能去一次）
  HS.sel = { room: HS.cur, ent: null };
  const pool = ['crit', 'molotov'].concat(
    // 傷害、彈匣、裝填改到「改裝槍枝」裡每把槍各自升級
    ['part', 'part'], // 槍枝插件（自動裝填改由同伴「小孩」提供，工坊不再賣）
    [],
  );
  for (const E of hEnts()) ((E.cameLast = E.came || 0), (E.came = 0));
  HS.scavToday = 0;
  shopRoll(AR_H.shopGuns); // 每天進一批新貨（也賣還沒有的基本槍）
  hTripRoll();
  HS.dayPerks = [];
  while (HS.dayPerks.length < 3 && pool.length)
    HS.dayPerks.push({ k: pool.splice((Math.random() * pool.length) | 0, 1)[0], sold: false });
  HS.log = [
    HS.town
      ? hTownDayLog()
      : !HS.night
        ? '第一夜之前：右下選今晚帶哪個同伴，準備好就按「入夜」。（今天還沒有行動可用）'
        : '撐過第 ' + HS.night + ' 夜。隊上還有 ' + hAlive() + ' 人（每人多 1 個行動）。右下選今晚帶誰。',
  ];
  TL.ev('day', { night: HS.night, scrap: Math.floor(A.scrap), hp: A.hearts });
}
function hLog(s) {
  HS.log.unshift(s);
  if (HS.log.length > 3) HS.log.length = 3;
}
function hRoomRect(i) {
  return { x: 300 + i * 132, y: 96, w: 124, h: 236 };
}
function hEntRect(E) {
  const b = hRoomRect(E.room),
    R = hRect(E),
    k = b.w / LW;
  return {
    x: b.x + R.x * k - 6,
    y: b.y + (E.type === 'vent' ? 116 : 62),
    w: Math.max(26, R.w * k + 12),
    h: E.type === 'vent' ? 18 : 44,
  };
}
/* 到附近安全的地方搜刮（不用打）：一些零件和子彈，偶爾有別的；回程有機率被咬 */
function hScavenge() {
  const D = AR_H.day;
  const S = D.scavenge,
    got = [],
    n = Math.round(rand(S.scrap[0], S.scrap[1]) * Math.pow(S.again, HS.scavToday++)); // 同一天越搜越少
  A.scrap += n;
  got.push('零件 +' + n);
  {
    const w = aPick(Object.keys(AR.mods.ammo).filter(k => A.arsenal.indexOf(k) >= 0)), // 只找得到你有的槍的子彈
      s = A.ws[w];
    s.reserve = Math.min(aWbase(w).reserve, s.reserve + AR.mods.ammo[w][0]);
    got.push(aWbase(w).name + '子彈 +' + AR.mods.ammo[w][0]);
  }
  const r = Math.random();
  if (r < 0.35) {
    for (const k of AR.weaponOrder) if (aWbase(k).reserve > 0) A.ws[k].reserve = aWbase(k).reserve;
    got.push('備彈回滿');
  } else if (r < 0.7) {
    A.scrap += 4;
    got.push('另外找到零件 +4');
  }
  if (Math.random() < 0.35) {
    got.push('插件「' + AR.mods.parts[aGivePart()].name + '」');
  } else {
    A.molotov = Math.min(AR.molotov.max, A.molotov + 2);
    got.push('汽油彈 +2');
  }
  let msg = '搜刮：' + got.join('、') + '。';
  if (Math.random() < S.hurt) {
    A.hearts--;
    msg += ' 回程被咬了一口（-1 心）。';
    sfx.hurt();
  } else sfx.pickup();
  hLog(msg);
}
/* 一個入口可以做的強化（佈置畫面用）：加固一級、裝通電鐵網（都只花零件，不花行動） */
function hEntActions(E) {
  const D = AR_H.day,
    sc = Math.floor(A.scrap),
    c = D.upgrade[E.lvl],
    where = HS.rooms[E.room].name + '的' + E.name;
  return [
    {
      label: c === undefined ? '已是最高級' : '加固成' + AR_H.ent.names[E.lvl + 1],
      sub: c === undefined ? '' : c + ' 零件 · 耐久 ' + AR_H.ent.hp[E.lvl + 1] * (E.type === 'door' ? AR_H.ent.doorMul : 1),
      on: c !== undefined && sc >= c,
      act: () => {
        A.scrap -= c;
        E.lvl++;
        E.maxHp = hEntMax(E);
        E.hp = E.maxHp;
        E.open = false;
        hLog(where + '加固成' + AR_H.ent.names[E.lvl] + '（耐久 ' + E.maxHp + '）。');
      },
    },
    {
      label: E.elec ? '已通電' : '裝通電鐵網',
      sub: E.elec ? '夜裡按 J 開關這個方向的鐵網' : D.fence + ' 零件 · 打它的怪被電、破門變慢',
      on: !E.elec && sc >= D.fence,
      act: () => {
        A.scrap -= D.fence;
        E.elec = true;
        hLog(where + '裝了通電鐵網（每個方向各自開關，按 J；開著時每張都耗電）。');
      },
    },
  ];
}
function houseDayButtons() {
  const D = AR_H.day,
    bs = [],
    ap = HS.ap > 0,
    sc = Math.floor(A.scrap),
    sel = HS.sel;
  const add = (x, y, w, label, sub, on, act, extra) =>
    bs.push(Object.assign({ x, y, w, h: 40, label, sub, on, act }, extra || {}));
  // 今晚帶哪三把槍
  const guns = AR.weaponOrder.filter(k => A.arsenal.indexOf(k) >= 0),
    gStep = Math.min(106, Math.floor(466 / guns.length)); // 槍多的時候格子變窄
  guns.forEach((k, i) => {
    const inC = A.owned.indexOf(k) >= 0,
      s = A.ws[k];
    bs.push({
      x: 470 + i * gStep,
      y: 44,
      w: gStep - 4,
      h: 24,
      small: true,
      hot: inC,
      on: true,
      label: (inC ? '✓' : '　') + aWbase(k).name + ' ' + (s.reserve < 0 ? '∞' : s.mag + s.reserve),
      tip: '今晚帶不帶' + aWbase(k).name + '（最多 ' + AR.carryMax + ' 把；數字是剩下的子彈）',
      act: () => {
        if (aCarryToggle(k)) sfx.toggle();
        else sfx.empty();
      },
    });
  });
  const need = hEnts().some(e => e.open || e.hp < e.maxHp),
    last = !!HS.lastDay; // 最後一天：不會再回家了，家裡的事都不用做
  add(24, 96, 256, '修補全部入口', last ? '不會再回來了' : '1 行動', ap && need && !last, () => {
    HS.ap--;
    for (const e of hEnts()) {
      e.hp = e.maxHp;
      e.open = false;
    }
    sfx.barricade();
    hLog('所有入口修好了。');
  });
  const fit = A.hearts >= D.scavenge.minHp; // 傷太重不能出門
  if (HS.town)
    add(
      24,
      144,
      256,
      '到鎮上 ▶',
      (HS.townToday || 0) >= AR_H.townDay.trips
        ? '今天去夠了'
        : '今天還可以去 ' + (AR_H.townDay.trips - (HS.townToday || 0)) + ' 個地點',
      true,
      () => hTownOpen(),
    );
  else
    add(24, 144, 256, '外出', fit ? '1 行動 · 選要去哪裡' : '傷太重，先休息', ap && fit, () => {
      HS.tripPick = true;
    });
  add(24, 192, 256, '休息', '1 行動 · 回復 ' + D.rest + ' 心', ap && A.hearts < A.maxHearts, () => {
    HS.ap--;
    A.hearts = Math.min(A.maxHearts, A.hearts + D.rest);
    sfx.pickup();
    hLog('好好睡了一覺。');
  });
  const gc = D.generator[HS.gen];
  add(
    24,
    240,
    256,
    gc === undefined ? '發電機（已滿級）' : '發電機 Lv' + (HS.gen + 1),
    gc === undefined ? '' : '1 行動 · ' + gc + ' 零件 · 電容量 ' + AR_H.power.cap[HS.gen + 1],
    ap && gc !== undefined && sc >= gc && !last,
    () => {
      HS.ap--;
      A.scrap -= gc;
      HS.gen++;
      sfx.build();
      HS.power = hCap(); // 換上新的發電機順便充飽
      hLog('發電機升級：電容量變成 ' + hCap() + '，並且充飽了。');
    },
  );
  // 選取的入口 / 房間
  // 選了入口：到那個方向的佈置畫面去加固（加固、通電鐵網都在那裡做）
  if (sel.ent)
    add(
      300,
      384,
      388,
      '到' + HS.rooms[sel.room].name.split(' · ')[1] + '加固這個入口 ▶',
      '加固、通電鐵網、沙包、砲塔：都在房間裡做',
      !last,
      () => {
        hPlaceOpen(sel.room);
        HPL.ent = sel.ent;
      },
    );
  if (!sel.ent)
    add(
      300,
      384,
      388,
      '到' + HS.rooms[sel.room].name.split(' · ')[1] + '佈置工事 ▶',
      last ? '不會再回來了' : '沙包、油桶、砲塔、煤氣罐：擺在地上任何位置',
      !last,
      () => hPlaceOpen(sel.room),
    );
  // 商店：每天進不同的貨（不花行動）
  if (!HS.town) add(712, 96, 224, '商店', '今天的貨：插件、消耗品', true, () => shopOpen(), { h: 88 }); // 小鎮版：買東西要到鎮上的商店街
  const nc = D.nailUp[HS.nailUp];
  add(
    712,
    240,
    224,
    nc === undefined ? '加固強化（已滿）' : '加固強化 Lv' + (HS.nailUp + 1),
    nc === undefined ? '' : (HS.town ? '1 行動 · ' : '') + nc + ' 零件 · 每片多 +' + AR_H.ent.nailUp + ' 耐久',
    nc !== undefined && sc >= nc && !last && (!HS.town || ap),
    () => {
      if (HS.town) HS.ap--; // 小鎮版：要花一個行動
      A.scrap -= nc;
      HS.nailUp++;
      sfx.build();
      hLog('每次加固現在回復 ' + (AR_H.ent.nail + AR_H.ent.nailUp * HS.nailUp) + ' 耐久。');
    },
  );
  const lc = D.lootUp[HS.lootUp];
  add(
    712,
    288,
    224,
    lc === undefined ? '補給頻率（已滿）' : '補給頻率 Lv' + (HS.lootUp + 1),
    lc === undefined ? '' : lc + ' 零件 · 烏鴉更常出現',
    lc !== undefined && sc >= lc,
    () => {
      A.scrap -= lc;
      HS.lootUp++;
      sfx.build();
      hLog('烏鴉會更常飛過。');
    },
  );
  add(712, 432, 224, '改裝槍枝', '升級每把槍 · 插件 ' + A.partsBag.length + ' 個', true, () => benchOpen());
  // 今晚帶誰
  const SKILL = {
    fixer: '修入口與沙包，躲好了會用釘槍幫你釘住怪',
    electric: '他在的方向自己供電、鐵網更強，躲好了會用電弧槍',
    kid: '盯著別的方向、手電筒照最近的怪、幫你裝彈、偶爾丟誘餌',
  };
  HS.team.forEach((c, i) => {
    add(
      712 + i * 76,
      384,
      72,
      (HS.comp === i ? '✓' : '') + c.K.name,
      c.missing
        ? '還沒找到'
        : c.dead
          ? '已遇害'
          : HS.comp === i
            ? '今晚帶他'
            : { fixer: '修入口', electric: '供電', kid: '盯梢' }[c.kind],
      !c.dead && HS.comp !== i,
      () => {
        HS.comp = i;
        sfx.toggle();
        hLog('今晚帶' + c.K.name + '：' + SKILL[c.kind] + '。他會跟著你轉身，夜裡按 H 可以叫他留在原地。');
      },
    );
  });
  bs.push({
    x: 712,
    y: 478,
    w: 224,
    h: 46,
    label: last ? '前往車站 ▶' : '入夜 ▶',
    sub: last
      ? '搭上火車離開（沒有回頭路）'
      : HS.town
        ? (HS.townToday || 0) < AR_H.townDay.trips
          ? '今天還沒去鎮上'
          : HS.ap > 0
            ? '家裡的事還沒做'
            : ''
        : HS.ap > 0
          ? '還有 ' + HS.ap + ' 行動沒用'
          : '',
    on: true,
    go: true,
    act: last ? () => hTownLeave() : houseDusk,
  });
  return bs;
}
/* 今晚第一次出現的怪（白天的預告用） */
function hNewKinds() {
  const ks = Object.keys(AR_H.nightFrom).filter(k => AR_H.nightFrom[k] === HS.night + 1);
  return ks.length ? '新出現：' + ks.map(k => AR.monsters[k].name).join('、') + '。' : '';
}
/* 入夜：進到下一夜 */
function houseDusk() {
  HS.night++;
  houseNight();
}
function houseDayClick(mx, my) {
  for (const b of houseDayButtons())
    if (inBox(mx, my, b)) {
      if (b.on) {
        TL.ev('day', { a: b.label, ap: HS.ap, scrap: Math.floor(A.scrap) });
        b.act();
      } else sfx.empty();
      return;
    }
  for (const E of hEnts())
    if (inBox(mx, my, hEntRect(E))) {
      HS.sel = { room: E.room, ent: E };
      sfx.toggle();
      return;
    }
  for (let i = 0; i < HS.rooms.length; i++)
    if (inBox(mx, my, hRoomRect(i))) {
      HS.sel = { room: i, ent: null };
      sfx.toggle();
      return;
    }
}
function houseDrawDay() {
  const N = AR_H.nights[HS.night],
    m = G.mouse,
    spotTip = '';
  rect(0, 0, W, 540, '#0b0e16');
  rect(0, 0, W, 74, '#141a28');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('第 ' + (HS.night + 1) + ' 天 · 白天', 24, 36);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#9aa';
  if (HS.town) {
    // 小鎮版：不算行動點，只有兩件事——今天去過鎮上了沒、家裡的那件事做了沒
    const went = (HS.townToday || 0) >= AR_H.townDay.trips;
    ctx.fillStyle = went ? '#556' : '#ffd24a';
    ctx.fillText(
      '到鎮上 ' + '☑'.repeat(HS.townToday || 0) + '☐'.repeat(Math.max(0, AR_H.townDay.trips - (HS.townToday || 0))),
      24,
      62,
    );
    ctx.fillStyle = HS.ap > 0 ? '#ffd24a' : '#556';
    ctx.fillText('家裡的事 ' + (HS.ap > 0 ? '☐' : '☑'), 150, 62);
  } else ctx.fillText('行動', 24, 62);
  for (let k = 0; !HS.town && k < AR_H.day.apBase + HS.team.length; k++) {
    ctx.fillStyle = k < HS.ap ? '#ffd24a' : '#333a4a';
    ctx.fillRect(64 + k * 22, 50, 16, 14);
  }
  ctx.fillStyle = '#cde';
  ctx.font = '15px monospace';
  ctx.fillText(
    '零件 ' + Math.floor(A.scrap) + '　電力 ' + Math.round(HS.power) + '/' + hCap() + '（入夜充飽）　汽油彈 ' + A.molotov,
    300,
    34,
  );
  for (let k = 0; k < A.maxHearts; k++) {
    ctx.fillStyle = k + 1 <= A.hearts ? '#ff2d3d' : k + 0.5 <= A.hearts ? '#a8202c' : '#3a0d12'; // 整顆｜半顆｜空的
    heart(310 + k * 24, 52, 7);
  }
  // 房屋
  for (const r of HS.rooms) {
    const b = hRoomRect(r.i),
      S = AR.stages[r.stage],
      cur = HS.sel.room === r.i && !HS.sel.ent;
    rect(b.x, b.y, b.w, b.h, S.wall[2]);
    rect(b.x, b.y + 140, b.w, b.h - 140, S.floor[2]);
    ctx.strokeStyle = cur ? '#ffd24a' : '#3a4458';
    ctx.lineWidth = cur ? 3 : 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#dde';
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(r.name.split(' · ')[1], b.x + b.w / 2, b.y + 20);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#c8a060';
    wrapText(AR_H.rooms[r.i].note || '', b.x + b.w / 2, b.y + 34, b.w - 8, 12);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#dde';
    ctx.font = '11px monospace';
    ctx.fillStyle = '#7fe0c0';
    if (AR_H.rooms[r.i].door !== 'outer') rect(b.x + b.w / 2 - 9, b.y + 110, 18, 30, '#0c0e18'); // 室內門
    for (const E of r.ents) {
      const q = hEntRect(E),
        sel = HS.sel.ent === E,
        k = E.hp / E.maxHp;
      rect(q.x, q.y, q.w, q.h, E.open ? '#3a1010' : ['#3a5f8a', '#7a5a3c', '#8a94a8', '#4a5060'][E.lvl]);
      ctx.strokeStyle = sel ? '#ffd24a' : E.open ? '#c03030' : '#8090a8';
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.strokeRect(q.x, q.y, q.w, q.h);
      rect(q.x, q.y - 7, q.w, 4, '#301010');
      rect(q.x, q.y - 7, q.w * k, 4, k < 1 ? '#e0a030' : '#60c060');
      ctx.fillStyle = '#fff';
      ctx.fillText('Lv' + E.lvl, q.x + q.w / 2, q.y + q.h / 2 + 4);
      if (E.cameLast) {
        ctx.fillStyle = '#ff8070';
        ctx.fillText(E.cameLast + '隻', q.x + q.w / 2, q.y - 11);
      }
    }
    ctx.textAlign = 'left';
  }
  rect(300, 340, 388, 36, '#101522');
  ctx.font = '13px monospace';
  ctx.fillStyle = '#dde';
  if (HS.sel.ent) {
    const E = HS.sel.ent;
    ctx.fillText(
      HS.rooms[E.room].name +
        '的' +
        E.name +
        ' · ' +
        AR_H.ent.names[E.lvl] +
        ' · 耐久 ' +
        Math.round(E.hp) +
        '/' +
        E.maxHp +
        (E.open ? ' · 已被打穿' : ''),
      308,
      363,
    );
  } else ctx.fillText(spotTip || '點入口可加固；工事到房間裡擺。紅字＝昨晚從那裡進來的數量。', 308, 363);
  // 今晚預告
  rect(24, 292, 256, 112, '#15101c');
  ctx.strokeStyle = '#4a2a4a';
  ctx.lineWidth = 1;
  ctx.strokeRect(24.5, 292.5, 256, 112);
  ctx.fillStyle = '#ff8090';
  ctx.font = 'bold 14px monospace';
  if (!N) {
    // 最後一天：沒有今晚了
    ctx.fillText('今天：火車會來', 32, 314);
    ctx.fillStyle = '#cbb';
    ctx.font = '12px monospace';
    wrapText('到鎮上做最後的準備，然後前往車站。BOSS 還沒打倒的地點各是一站，最後是列車長。家裡不用再顧了。', 32, 334, 240, 17);
  } else {
    ctx.fillText('今晚：第 ' + (HS.night + 1) + ' 夜「' + N.name + '」', 32, 314);
    ctx.fillStyle = '#cbb';
    ctx.font = '12px monospace';
    wrapText(
      hNewKinds() +
        (N.boss === 'hive'
          ? '清完這一夜的怪之後，BOSS「巢母」才登場：觸手打每一個入口，破口越多、越暗，牠長得越快。'
          : N.boss
            ? '今晚的怪清完之後，BOSS「巨口」才會從客廳正門進來。'
            : '') +
        (HS.weather
          ? '天氣預報「' + AR_H.weather.kinds[HS.weather].name + '」：' + AR_H.weather.kinds[HS.weather].desc + '。'
          : '') +
        (N.dark ? '停電夜：開場有一段時間全屋沒電（燈、砲塔、設備都停），只有電工所在的方向有電。' : '') +
        '夜晚 ' +
        N.dur +
        ' 秒。怪會找最弱的入口；沒看著的方向，怪會走到你身邊從背後打你。',
      32,
      334,
      240,
      17,
    );
  }
  ctx.fillStyle = '#9aa';
  ctx.font = '13px monospace';
  if (!HS.town) ctx.fillText('只花零件、不花行動', 712, 88);
  let tip = '';
  for (const b of houseDayButtons()) {
    const hov = inBox(m.x, m.y, b);
    if (hov && b.tip) tip = b.tip;
    ctx.fillStyle = b.go ? (hov ? '#7a2030' : '#5a1826') : hov && b.on ? '#222a3e' : '#161a26';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = !b.on ? '#333a4a' : b.go || b.hot ? '#ffd24a' : '#667';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.on ? '#fff' : '#566';
    ctx.font = b.small ? '12px monospace' : '15px monospace';
    ctx.fillText(b.label, b.x + (b.small ? 5 : 10), b.y + (b.sub ? 18 : b.h / 2 + 5));
    if (b.sub) {
      ctx.font = '11px monospace';
      ctx.fillStyle = b.on ? '#9ab' : '#455';
      ctx.fillText(b.sub, b.x + 10, b.y + 33);
    }
  }
  ctx.fillStyle = '#8fb';
  ctx.font = '12px monospace';
  if (tip) wrapText(tip, 712, 352, 224, 17);
  ctx.font = '13px monospace';
  for (let i = 0; i < HS.log.length; i++) {
    ctx.fillStyle = i ? '#667' : '#cde';
    ctx.fillText(HS.log[i], 24, 448 + i * 20);
  }
}
