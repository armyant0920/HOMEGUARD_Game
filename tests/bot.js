'use strict';
/* 測試用的自動玩家（在瀏覽器頁面裡執行，由 tests/run.js 注入）。
   它直接呼叫遊戲的函式並以固定時間步長快轉，所以幾分鐘的一局只要幾秒。
   它瞄得比人準、反應比人快、知道所有怪的位置；數字只能用來比較版本之間的變化，不代表真人難度。
   BOT.scenario(名稱, 武器)  一個固定情境的清場秒數與掉心
   BOT.arena(policy)         群戰一局；policy＝'smart'（會換槍）或單一武器名
   BOT.route() / BOT.house() 撤離路線 / 守家 一局 */
window.AudioContext = undefined;
window.webkitAudioContext = undefined;
const DT = 1 / 30,
  gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.2;
function aimAt(m, noise) {
  const q = aPos(m),
    f = aFrame(m);
  let x, y;
  if (m.kind === 'core') {
    x = q.x;
    y = q.y - 36;
  } else if (q.flip) {
    x = q.x;
    y = q.y + m.M.h * q.s * 0.5;
  } else if (f.weak) {
    x = q.x + f.weak.x * q.s;
    y = q.y + f.weak.y * q.s;
  } else if (f.head && m.kind !== 'boss') {
    x = q.x + f.head.x * q.s;
    y = q.y + f.head.y * q.s;
  } else {
    x = q.x;
    y = q.y - m.M.h * q.s * 0.5;
  }
  G.mouse = { x: (x + gauss() * noise) * 2, y: (y + gauss() * noise) * 2 };
}
function bodyAt(m) {
  const q = aPos(m);
  if (m.kind === 'core') {
    G.mouse = { x: q.x * 2, y: (q.y - 36) * 2 };
    return;
  }
  G.mouse = { x: q.x * 2, y: (q.y - m.M.h * q.s * (q.flip ? -0.5 : 0.5)) * 2 };
}
// one bot decision; policy: 'pistol'|'shotgun'|'smg'|'magnum' (single weapon) or 'smart'
function act(policy, noise) {
  let L = aAlive()
    .filter(
      m =>
        (m.st !== 'enter' || m.kind === 'boss' || m.M.part) &&
        m.st !== 'hide' &&
        !(m.kind === 'core' && !(A.hive && A.hive.stun > 0)),
    )
    .sort((a, b) => (b.st === 'ceil' ? b.c : b.z) - (a.st === 'ceil' ? a.c : a.z));
  const core = L.find(m => m.kind === 'core');
  if (core) {
    L.splice(L.indexOf(core), 1);
    if (!L.some(m => m.z > 0.75 && !m.M.part)) L.unshift(core);
    else L.push(core);
  }
  const cr = A.props.find(p => p.kind === 'crate' && !p.dead);
  if (!cr || L.some(m => m.z > 0.45)) A.useKey = false; // 有怪靠近就先放手
  const ob = A.obj,
    ex = ob && ob.kind === 'breakout' && !ob.done ? ob.exit : null,
    ld = ob && ob.kind === 'hunt' && ob.leader && ob.leader.st !== 'dead' ? ob.leader : null;
  L = L.filter(m => m.st !== 'flee');
  if (ld && L.indexOf(ld) >= 0 && !L.some(m => m.z > 0.6 && m !== ld)) {
    L.splice(L.indexOf(ld), 1);
    L.unshift(ld);
  }
  const bd = A.birds.find(b => !b.dead && b.x > 30 && b.x < 450);
  if (bd && !L.some(m => m.z > 0.55) && Math.random() < 0.5) {
    if (A.weapon !== 'pistol') aSwitch('pistol');
    G.mouse = { x: (bd.x + bd.vx * 0.05) * 2, y: bd.y * 2 };
    aFire();
    return;
  }
  if (ex && !L.some(m => m.z > 0.5)) {
    const wq =
      A.owned.indexOf('magnum') >= 0 && A.ws.magnum.reserve !== 0
        ? 'magnum'
        : A.owned.indexOf('smg') >= 0 && A.ws.smg.reserve !== 0
          ? 'smg'
          : 'pistol';
    if (A.weapon !== wq) aSwitch(wq);
    G.mouse = { x: 464, y: 210 };
    aFire();
    return;
  }
  const pr = A.projs.find(q => !q.dead && q.t > 0.15);
  let w = policy;
  if (policy === 'smart') {
    const near = L.filter(m => m.z > 0.42);
    w = 'pistol';
    const has = k => A.owned.indexOf(k) >= 0 && (A.ws[k].mag > 0 || A.ws[k].reserve !== 0);
    if (has('shotgun') && near.length >= 2) w = 'shotgun';
    else if (has('magnum') && L[0] && (L[0].kind === 'brute' || L[0].kind === 'boss' || L[0].kind === 'bloater')) w = 'magnum';
    else if (has('smg') && L.filter(m => m.kind === 'runner' || m.kind === 'crawler').length >= 2) w = 'smg';
    {
      // 被貼臉：先丟冰霜彈（丟在最近那隻腳下），沒有就丟閃光彈；血少就吃草藥
      const close = L.filter(m => m.z > 0.7 && !(m.frozen > 0));
      if (close.length >= 2 && A.frost > 0) {
        const q = aPos(close[0]);
        G.mouse = { x: q.x * 2, y: q.y * 2 };
        aUseItem('frost');
      } else if (close.length >= 2 && A.flash > 0) aUseItem('flash');
      if (A.grab) aShove();
      if (A.hearts <= A.maxHearts - AR.herb.heal && A.herb > 0) aUseItem('herb');
    }
    const bw = L.find(m => m.kind === 'boss' && (m.st === 'b_wind' || m.st === 'b_roar' || m.st === 'b_stag'));
    if (bw) {
      w = has('shotgun') && bw.st === 'b_wind' ? 'shotgun' : has('magnum') ? 'magnum' : w;
      L.splice(L.indexOf(bw), 1);
      L.unshift(bw);
    }
    if (A.molotov > 0 && L.filter(m => m.z > 0.25 && m.z < 0.6).length >= 5) {
      const c = L.filter(m => m.z > 0.25 && m.z < 0.6)[0],
        q = aProj(c.u, c.z);
      G.mouse = { x: q.x * 2, y: q.y * 2 };
      aThrow();
    }
  }
  if (A.owned.indexOf(w) < 0) w = 'pistol';
  if (A.weapon !== w) aSwitch(w);
  if (pr && !AR.weapons[w].radius) {
    const pp = aProjPos(pr);
    G.mouse = { x: pp.x * 2, y: pp.y * 2 };
    aFire();
    return;
  }
  if (!L.length || (cr && !L.some(m => m.z > 0.45))) {
    if (cr) {
      const q = aProj(cr.u, cr.z);
      G.mouse = { x: q.x * 2, y: (q.y - 6 * q.s) * 2 };
      A.useKey = true; // 按住 E 打開物資箱
      return;
    }
    A.useKey = false;
    if (A.ws[A.weapon].mag < aWdef().mag) aStartReload();
    return;
  }
  const t = L[0];
  if (AR.weapons[w].radius) {
    const cl = L.filter(m => Math.abs(m.z - t.z) < 0.2);
    let sx = 0,
      sy = 0;
    for (const m of cl) {
      const q = aPos(m);
      sx += q.x;
      sy += q.y - m.M.h * q.s * 0.5;
    }
    if (t.kind === 'boss' || t.kind === 'core' || t.st === 'ceil') aimAt(t, noise);
    else {
      // 彈丸是一顆一顆算的：瞄最近那隻的身體，稍微偏向群的中心（讓擴散蓋到旁邊的）
      const q = aPos(t),
        bx = q.x,
        by = q.y - t.M.h * q.s * 0.5;
      G.mouse = { x: lerp(bx, sx / cl.length, 0.3) * 2, y: lerp(by, sy / cl.length, 0.3) * 2 };
    }
  } else if (w === 'smg') bodyAt(t);
  else aimAt(t, noise);
  aFire();
}
/* 把背包裡的插件裝上去：找第一把裝得上、那一格還空著的槍（真人會挑，這裡只求有用到） */
function fitParts() {
  for (let i = A.partsBag.length - 1; i >= 0; i--) {
    const id = A.partsBag[i],
      P = AR.mods.parts[id],
      w = A.owned.find(k => P.for.indexOf(k) >= 0 && !A.wmods[k][P.slot]);
    if (!w) continue;
    A.wmods[w][P.slot] = id;
    A.partsBag.splice(i, 1);
  }
}
/* 零件有剩（超過 keep）就升級槍：每次買目前最便宜的那一項 */
function buyUps(keep) {
  // 先把快沒子彈的槍補一補
  for (const k of A.owned) {
    const B = AR.mods.ammo[k],
      s = A.ws[k];
    while (B && s.reserve < aWbase(k).reserve * 0.6 && A.scrap >= B[1] + keep) ((A.scrap -= B[1]), (s.reserve += B[0]));
  }
  for (let n = 0; n < 20; n++) {
    let best = null;
    for (const k of A.owned)
      for (const u in AR.mods.upgrades) {
        const c = benchCost(k, u);
        if (c !== null && !benchLack(k, u) && !(u === 'sig' && !aWbase(k).sig) && (!best || c < best.c)) best = { k, u, c };
      }
    if (!best || A.scrap - best.c < keep) return;
    A.scrap -= best.c;
    A.wup[best.k][best.u]++;
  }
}
function step(policy, noise, react, st) {
  if (A.phase === 'perk') buyUps(0);
  if (A.partsBag.length) fitParts();
  if (A.phase === 'perk') {
    const P = A.perks;
    let k =
      P.find(k => AR.perks[k].weapon) || (A.hearts <= 3 && P.indexOf('heal') >= 0 ? 'heal' : P[(Math.random() * P.length) | 0]);
    aTakePerk(k);
    return true;
  }
  if (A.phase === 'clear') {
    arenaUpdate(DT);
    return true;
  }
  if (A.phase !== 'wave') return false;
  arenaUpdate(DT);
  st.t += DT;
  st.rt -= DT;
  A.hold = false;
  if (st.rt <= 0) {
    st.rt = react;
    act(policy, noise);
  }
  return true;
}
function run(policy, noise, react, maxT, setup, mode) {
  newGame(mode || 'arena');
  if (setup) {
    A.obj = null; // 固定情境：不要限時模式自己補怪
    A.owned = A.arsenal.slice(); // 每把槍都要能測
    setup();
  }
  const st = { t: 0, rt: 0 };
  let steps = 0;
  const hp0 = A.hearts;
  while (st.t < maxT && steps < 300000) {
    steps++;
    if (!step(policy, noise, react, st)) break;
    if (setup && !aAlive().length && !A.queue.length) break;
  }
  return {
    t: +st.t.toFixed(1),
    lost: hp0 - A.hearts,
    phase: A.phase,
    wave: A.wave,
    score: A.score,
    kills: A.kills,
    boss: TL.log.meta.boss,
    S: TL.summary(),
  };
}
function runRoute(noise, react) {
  newGame('route');
  if (G.kit) (G.kit.opts[0].act(), (G.kit = null)); // 開局選槍：自動玩家固定拿散彈槍
  const st = { t: 0, rt: 0 };
  let steps = 0;
  const path = [];
  while (steps < 600000) {
    steps++;
    if (state === 'map') {
      const ch = mapChoices();
      if (!ch.length) break;
      const nd = ch[(Math.random() * ch.length) | 0];
      path.push((nd.variant ? nd.variant.slice(0, 2) : nd.type[0]) + (nd.loc ? nd.loc[0] : ''));
      enterNode(nd);
      continue;
    }
    if (state === 'shop') {
      // 商店：買得起的隨便買兩樣就走
      for (let n = 0; n < 2; n++) {
        const c = shopRects().cards.find(c => !c.gone && A.scrap >= c.price);
        if (c) shopClick(c.x + 5, c.y + 5);
      }
      state = SHOP.from;
      continue;
    }
    if (state === 'menu') {
      const its = G.menu.items;
      if (its[its.length - 1].leave) {
        const buy = its.find(i => i.on() && !i.leave);
        if (buy && Math.random() < 0.8) buy.act();
        else its[its.length - 1].act();
      } else {
        (A.hearts <= 3 && its[0].on() ? its[0] : its[1 + ((Math.random() * 2) | 0)]).act();
      }
      continue;
    }
    if (state !== 'arena') break;
    if (!step('smart', noise, react, st)) break;
  }
  return {
    t: +st.t.toFixed(0),
    phase: A.phase,
    cleared: A.cleared,
    hearts: A.hearts,
    kills: A.kills,
    path: path.join(','),
    boss: (G.map.cur || {}).boss,
    stuck: steps >= 600000,
    S: TL.summary(),
  };
}
/* 逃離小鎮：隨便挑還沒清空的戰鬥地點去打，血少就去診所，回合用完就去火車站。won＝打贏了幾場 */
function runTown(noise, react) {
  META.heavy = true;
  newGame('town');
  if (G.kit) (G.kit.opts[0].act(), (G.kit = null));
  const st = { t: 0, rt: 0 },
    T = G.town;
  let steps = 0,
    won = 0,
    fought = false;
  while (steps < 600000) {
    steps++;
    if (state === 'town') {
      if (fought) (won++, (fought = false));
      if (T.modal) {
        // 對話框：診所按離開，其他選第一個能選的
        const m = T.modal,
          o =
            m.title === TOWN.places.shop.name ? m.opts[m.opts.length - 1] : m.opts.find(x => !x.off) || m.opts[m.opts.length - 1];
        T.modal = null;
        o.act();
        continue;
      }
      const fights = Object.keys(TOWN.places).filter(id => TOWN.places[id].kind === 'fight' && !townCleared(id));
      if (T.turns <= 0 || !fights.length) townGo('final', true);
      else if (A.hearts <= 2) townGo('shop');
      else townGo(fights[(Math.random() * fights.length) | 0]);
      continue;
    }
    if (state !== 'arena') break;
    fought = true;
    if (!step('smart', noise, react, st)) break;
  }
  return {
    t: +st.t.toFixed(0),
    phase: A.phase,
    cleared: won,
    hearts: A.hearts,
    kills: A.kills,
    stuck: steps >= 600000,
    S: TL.summary(),
  };
}
function runHouse(noise, react, easy) {
  META.heavy = !easy; // 一般＝怪少而硬；簡單＝成群雜魚
  newGame('house');
  const st = { t: 0, rt: 0 };
  let steps = 0,
    nailCd = 0;
  const nights = [];
  while (steps < 900000) {
    steps++;
    if (state === 'hday') {
      buyUps(20);
      const D = AR_H.day;
      nights.push('N' + HS.night + ':h' + A.hearts + '/s' + Math.floor(A.scrap));
      let guard = 0;
      while (HS.ap > 0 && guard++ < 20) {
        const sc = Math.floor(A.scrap),
          need = hEnts().some(e => e.open || e.hp < e.maxHp * 0.7),
          weak = hEnts()
            .filter(e => D.upgrade[e.lvl] !== undefined && sc >= D.upgrade[e.lvl])
            .sort((a, b) => a.lvl - b.lvl)[0];
        if (need) {
          HS.ap--;
          for (const e of hEnts()) {
            e.hp = e.maxHp;
            e.open = false;
          }
        } else if (A.hearts <= 3) {
          HS.ap--;
          A.hearts = Math.min(A.maxHearts, A.hearts + D.rest);
        } else if (HS.rooms.some(r => r.i !== 1 && !r.turret) && sc >= D.turret[0]) {
          HS.ap--; // 先在兩側架砲塔顧背後
          A.scrap -= D.turret[0];
          HS.rooms.find(r => r.i !== 1 && !r.turret).turret = 1;
          for (const r of HS.rooms) r.turHp = AR_H.turretHp;
        } else if (HS.rooms.some(r => !hFortN(r, 'sandbag')) && sc >= D.sandbag + 4) {
          const r = HS.rooms.find(r => !hFortN(r, 'sandbag')); // 每個方向至少一格沙包
          A.scrap -= D.sandbag;
          r.forts.push({ k: 'sandbag', u: 0, z: 0.5 });
          if (!hFortN(r, 'locker') && A.scrap >= D.locker)
            ((A.scrap -= D.locker), r.forts.push({ k: 'locker', u: 0.8, z: 0.66 }));
        } else if (weak) {
          HS.ap--;
          A.scrap -= D.upgrade[weak.lvl];
          weak.lvl++;
          weak.maxHp = hEntMax(weak);
          weak.hp = weak.maxHp;
        } else {
          HS.ap--;
          hScavenge();
        }
      }
      for (const pk of HS.dayPerks)
        if (!pk.sold && A.scrap >= D.perk + 6) {
          A.scrap -= D.perk;
          pk.sold = true;
          aApplyPerk(pk.k);
        }
      HS.night++;
      houseNight();
      continue;
    }
    if (state !== 'arena') break;
    for (const r of HS.rooms) {
      const on = HS.power > hCap() * 0.15 || r.i === HS.cur; // 有電就全開，快沒電只亮面對的方向
      r.lamps = [on, on, on];
    } // 有電就全開，快沒電只留中間
    if (A.phase === 'wave') {
      nailCd -= DT;
      const here = aFoes().filter(m => m.st !== 'enter').length,
        hereNear = Math.max(0, ...aFoes().map(m => m.z / AR.atkZ)),
        danger = HS.rooms
          .filter(r => r.i !== HS.cur && (r.near || 0) > 0.55 && r.near > hereNear)
          .sort((a, b) => b.near - a.near)[0];
      const V = HS.hv && !HS.hv.done ? HS.hv : null,
        charging = V ? HS.rooms.find(r => r.i !== HS.cur && V.mids[r.i] && V.mids[r.i].st === 'windup') : null,
        eye =
          V && V.giant && V.giant.room !== HS.cur
            ? V.giant.room
            : V && !V.giant && charging && !(V.mids[HS.cur] && V.mids[HS.cur].st === 'windup')
              ? charging.i
              : -1;
      if (eye >= 0)
        houseGo(eye); // 巢母睜眼了但不在這個方向：追過去
      else if (danger)
        houseGo(danger.i); // 背後的怪比眼前的更近：轉身
      else if (!here && (!A.hive || V)) {
        const other = HS.rooms
          .filter(r => r.i !== HS.cur)
          .map(r => ({ r, n: r.store.mons.filter(m => m.st !== 'dead').length }))
          .sort((a, b) => b.n - a.n)[0];
        if (other.n > 0) houseGo(other.r.i);
        else if (nailCd <= 0 && A.scrap >= AR_H.ent.nailCost + 4) {
          const E = HS.rooms[HS.cur].ents.find(e => e.open || (e.n && e.hp < e.maxHp * 0.5));
          if (E) {
            const R = hRect(E);
            G.mouse = { x: (R.x + R.w / 2) * 2, y: (R.y + R.h / 2) * 2 };
            HS.nail = true;
            for (let i = 0; i < 32; i++) {
              houseUpdate(DT);
              arenaUpdate(DT);
              st.t += DT;
            }
            HS.nail = false;
            nailCd = 2;
          }
        }
      }
      houseUpdate(DT);
    }
    if (HS.hv && !HS.hv.done && A.phase === 'wave') {
      // 巢母：巨眼在這裡就打巨眼；中眼在蓄力就打中眼
      const V = HS.hv,
        m = V.mids[HS.cur],
        core = A.mons.find(x => x.kind === 'core' && x.st !== 'dead'),
        tgt = core
          ? { x: A.hive.x * 2, y: 210, w: 'magnum' }
          : m && m.st === 'windup'
            ? { x: m.wx * 2, y: (m.wy - 14) * 2, w: 'smg' }
            : null;
      if (tgt) {
        const w = A.owned.indexOf(tgt.w) >= 0 && (A.ws[tgt.w].mag > 0 || A.ws[tgt.w].reserve !== 0) ? tgt.w : 'pistol';
        if (A.weapon !== w) aSwitch(w);
        G.mouse = { x: tgt.x, y: tgt.y };
        aFire();
        houseUpdate(DT);
        arenaUpdate(DT);
        st.t += DT;
        continue;
      }
    }
    if (!step('smart', noise, react, st)) break;
  }
  return {
    t: +st.t.toFixed(0),
    phase: A.phase,
    night: HS.night,
    hearts: A.hearts,
    kills: A.kills,
    nights: nights.join(' '),
    stuck: steps >= 900000,
    S: TL.summary(),
    ev: TL.log.events,
  };
}
const mk = (k, u, z) => {
  const m = aSpawn(k, 'door');
  m.st = 'walk';
  m.t = 0;
  m.u = u;
  m.tu = u;
  m.z = z;
  return m;
};
const all = () => {
  A.owned = ['pistol', 'shotgun', 'smg', 'magnum'];
  A.queue = [];
  A.mons = [];
  A.wave = 0;
  A.bannerT = 0;
};
const SCENARIOS = {
  貼臉一群: () => {
    all();
    for (let i = 0; i < 7; i++) mk('shambler', -0.3 + i * 0.1, 0.58 + (i % 3) * 0.07);
  },
  排成一線: () => {
    all();
    for (let i = 0; i < 6; i++) mk('shambler', 0.02 * (i % 2), 0.22 + i * 0.09);
  },
  遠處散開: () => {
    all();
    for (let i = 0; i < 6; i++) mk('shambler', -0.8 + i * 0.32, 0.05 + (i % 2) * 0.08);
  },
  快怪群: () => {
    all();
    for (let i = 0; i < 5; i++) mk('runner', -0.7 + i * 0.35, 0.02 + (i % 3) * 0.05);
    for (let i = 0; i < 6; i++) mk('crawler', -0.6 + i * 0.24, 0.0 + (i % 2) * 0.06);
  },
  巨怪: () => {
    all();
    mk('brute', 0, 0.1);
  },
};
const count = k => TL.log.events.filter(e => e.e === k).length;
window.BOT = {
  scenarios: Object.keys(SCENARIOS),
  scenario(name, weapon, n) {
    META.heavy = false; // 武器分工的情境是針對「成群雜魚」設計的
    let T = 0,
      L = 0;
    n = n || 5;
    for (let i = 0; i < n; i++) {
      const r = run(weapon, 6, 0.12, 60, SCENARIOS[name]);
      T += r.t;
      L += r.lost;
    }
    return { t: +(T / n).toFixed(1), lost: +(L / n).toFixed(1) };
  },
  houseEasy() {
    const r = runHouse(7, 0.2, true);
    return {
      win: r.phase === 'win',
      stuck: r.stuck,
      night: r.night,
      hearts: r.hearts,
      t: r.t,
      kills: r.kills,
      maxOn: r.S.maxOnScreen,
      hurt: r.S.hurtBy,
      lost: count('lost'),
      lurk: count('lurk'),
    };
  },
  arenaHeavy() {
    return this.arena('smart', true);
  },
  arena(policy, heavy) {
    META.heavy = !!heavy;
    const r = run(policy || 'smart', 7, 0.2, 900, null);
    return {
      win: r.phase === 'win',
      wave: r.wave + 1,
      hearts: A.hearts,
      t: r.t,
      kills: r.kills,
      boss: r.boss,
      maxOn: r.S.maxOnScreen,
      hurt: r.S.hurtBy,
    };
  },
  town() {
    const r = runTown(7, 0.2);
    return {
      win: r.phase === 'win',
      stuck: r.stuck,
      cleared: r.cleared,
      hearts: r.hearts,
      t: r.t,
      kills: r.kills,
      maxOn: r.S.maxOnScreen,
      hurt: r.S.hurtBy,
    };
  },
  route() {
    const r = runRoute(7, 0.2);
    return {
      win: r.phase === 'win',
      stuck: r.stuck,
      cleared: r.cleared,
      hearts: r.hearts,
      t: r.t,
      boss: r.boss,
      kills: r.kills,
      maxOn: r.S.maxOnScreen,
      loot: count('loot'),
      path: r.path,
      hurt: r.S.hurtBy,
    };
  },
  house() {
    const r = runHouse(7, 0.2);
    return {
      win: r.phase === 'win',
      stuck: r.stuck,
      night: r.night,
      hearts: r.hearts,
      t: r.t,
      kills: r.kills,
      maxOn: r.S.maxOnScreen,
      breach: count('breach'),
      enter: count('enter'),
      room: count('room'),
      board: count('board'),
      hurt: r.S.hurtBy,
    };
  },
};
