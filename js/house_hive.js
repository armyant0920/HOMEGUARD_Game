'use strict';
/* 守家最後一夜的巢母（三個方向同時進行）。清完那一夜的怪之後牠才登場，之後不再有普通的怪。
   1 包圍：觸手像普通的怪一樣從門外打入口（挑弱的打），越來越多；打穿了就伸進來、射一根刺、縮回去，過一陣子再來。
   2 入侵：有破口的方向，觸手伸進來；牆上長出小眼睛並蔓延（暗的方向更快），長夠多就合成一顆「中眼」。
     中眼閉著時打不動；睜開蓄力，蓄滿直接扣血。蓄力時打夠傷害就逼牠閉眼。閃光彈清掉這個方向的小眼睛並逼中眼閉上。
     把破口補起來，那個方向就不再長眼睛、觸手也會枯掉。
   3 本體：中眼被逼閉 closes 次後，巨眼從某個有破口的方向的門探進來幾秒——只有這時候打得到本體。
   狀態 HS.hv；數值在 data/house.js 的 hiveX。共用血條與觸手沿用戰鬥核心的 A.hive（manual＝不讓它自己出怪）。 */
const HVX = AR_H.hiveX;
const hvOpen = r => r.ents.filter(e => e.open).length; // 這個方向有幾個破口
const hvSide = i => HS.rooms[i].name.split(' · ')[1];
function hvStart() {
  const hp = HVX.hp * (A.rules ? 1 : HVX.easyHp);
  A.hive = { hp, maxHp: hp, stun: 0, tk: 0, tT: 0, sT: 0, aT: 0, x: 232, manual: true, coreOnly: true };
  for (const r of HS.rooms) r.store.hive = A.hive; // 三個方向共用同一條血
  HS.hv = {
    phase: 1,
    t: 0,
    closes: 0,
    giant: null,
    eyes: [0, 0, 0],
    eyePos: [[], [], []], // 每個方向牆上小眼睛的位置（可以開槍打掉）
    mids: [null, null, null],
    outT: 1,
    outEvery: HVX.out.every,
    backT: HVX.backEvery,
    lastLight: 0,
  };
  A.enc.waves[0].boss = true;
  A.banner = '!! 巢母 !!';
  A.bannerSub = '觸手在外面找最弱的入口打 — 修補，或在破口迎擊';
  A.bannerT = 3;
  sfx.boss();
  A.shake = 1.4;
  TL.ev('hive', { phase: 1 });
}
/* 這個方向裡的怪（面對的方向在 A.mons，其他的在 store） */
const hvMons = r => (r.i === HS.cur ? A.mons : r.store.mons);
function hvNote() {
  const V = HS.hv,
    h = A.hive;
  if (V.giant)
    return V.giant.room === HS.cur
      ? '巨眼探進來了！集火 ' + V.giant.t.toFixed(1) + 's'
      : '巨眼在' + hvSide(V.giant.room) + '！快轉過去';
  if (V.phase === 1) return '巢母 — 觸手在打入口（挑弱的）。按住 E 修補；破了牠就伸進來';
  return '巢母 — 逼中眼閉上 ' + V.closes + '/' + HVX.closes + ' 次，本體才會露面（補起破口就不再長眼睛）';
}
function hvUpdate(dt, cur) {
  const V = HS.hv,
    h = A.hive;
  if (!V || !h) return;
  if (h.hp <= 0) {
    // 本體死了：各方向的觸手、眼睛全部消失
    for (const r of HS.rooms) if (r.i !== HS.cur) r.store.mons = r.store.mons.filter(m => !m.M.part);
    for (const m of A.mons) if (m.M.part && m.st !== 'dead') ((m.st = 'dead'), (m.t = 0));
    V.eyes = [0, 0, 0];
    V.mids = [null, null, null];
    V.giant = null;
    V.done = true;
    return;
  }
  V.t += dt;
  h.note = hvNote();
  // 觸手從門外來：和普通的怪一樣挑弱的入口打，越來越密
  V.outT -= dt;
  if (V.outT <= 0) {
    V.outT = V.outEvery;
    V.outEvery = Math.max(HVX.out.min, V.outEvery * HVX.out.mul);
    HS.out.push({
      kind: 'tentacle',
      E: hEntFor('tentacle'),
      t: 0,
      arr: rand(1, 3),
      hp: AR.monsters.tentacle.hp * HVX.out.hp,
      fresh: true,
    });
  }
  // 破口開太久會長出尖刺：要先打掉才能補
  for (const E of hEnts()) {
    if (!E.open) {
      E.openT = 0;
      E.spike = 0;
      continue;
    }
    E.openT = (E.openT || 0) + dt;
    if (!(E.spike > 0) && E.openT >= HVX.spike.after) {
      E.spike = HVX.spike.hp;
      if (E.room === HS.cur) aText(hRect(E).x + hRect(E).w / 2, hRect(E).y - 4, '破口長出尖刺', '#dc8ea0', true);
    }
  }
  if (V.phase === 1 && hEnts().some(e => e.open)) {
    V.phase = 2;
    TL.ev('hive', { phase: 2 });
  }
  // 閃光彈：清掉這個方向的小眼睛，逼中眼閉上
  if (A.lightT > V.lastLight + 0.5) {
    V.eyes[HS.cur] = 0;
    V.eyePos[HS.cur] = [];
    const m = V.mids[HS.cur];
    if (m && m.st === 'windup') hvShut(m, HS.cur, '閃光逼牠閉眼');
    aText(240, 110, '小眼睛被閃光清掉了', '#fff6a0', true);
  }
  V.lastLight = A.lightT;
  for (const r of HS.rooms) {
    const n = hvOpen(r),
      here = r.i === HS.cur,
      mons = hvMons(r);
    // 小眼睛蔓延
    if (n > 0 && V.phase >= 2)
      V.eyes[r.i] = Math.min(HVX.eyes.max, V.eyes[r.i] + HVX.eyes.rate * n * (hLit(r) ? 1 : HVX.eyes.darkMul) * dt);
    // 長夠多：合成一顆中眼
    if (!V.mids[r.i] && V.eyes[r.i] >= HVX.eyes.mid) {
      V.eyes[r.i] -= HVX.eyes.mid * 0.6;
      const m = aSpawnPart('eye', 0, 0);
      A.mons.splice(A.mons.indexOf(m), 1); // aSpawnPart 會放進面對的方向，這裡改放到牠該在的方向
      mons.push(m);
      m.wx = 90 + Math.random() * 300;
      m.wy = 84 + Math.random() * 30;
      m.st = 'walk';
      m.t = HVX.mid.openEvery * 0.6;
      V.mids[r.i] = m;
      if (here) aText(m.wx, m.wy - 40, '長出一顆眼睛', '#dc8ea0', true);
    }
    // 中眼：閉著 → 睜開蓄力 → 扣血；蓄力時被打夠就閉上
    const m = V.mids[r.i];
    if (m) {
      m.t -= dt;
      if (m.st === 'walk' && m.t <= 0) {
        m.st = 'windup';
        m.t = HVX.mid.charge * (hLit(r) ? HVX.mid.litCharge : 1);
        m.t0 = m.t;
        m.hp0 = m.hp;
        if (here) (sfxAtA(m, 'alert'), aText(m.wx, m.wy - 40, '眼睛睜開了 — 打牠！', '#ffd24a', true));
      } else if (m.st === 'windup') {
        if (m.hp0 - m.hp >= HVX.mid.breakDmg) hvShut(m, r.i, '閉眼了');
        else if (m.t <= 0) {
          m.st = 'walk';
          m.t = HVX.mid.openEvery;
          if (here) {
            aPlayerHurt(HVX.mid.dmg, 'eye'); // 沒有飛行物，直接生效
            A.fx.push({ kind: 'flash', t: 0, life: 0.35 });
            aText(240, 130, '被眼睛瞪到了', '#ff8090', true);
          } else hBackHit(r);
        }
      } else if (m.st !== 'walk') m.st = 'walk'; // 被打到硬直之類的狀態：回到閉眼
    }
    // 觸手：破口補起來就枯掉；打完一次就縮回門外，過一陣子再來（受的傷會留著）
    const ten = mons.filter(x => x.kind === 'tentacle' && x.st !== 'dead');
    for (const t of ten) {
      if (t.creep && here && t.st === 'walk' && t.z < 0.78) t.z += HVX.out.creepSpd * dt; // 粗觸手往你這邊爬
      if (!t.fromE) continue;
      if (!t.fromE.open) ((t.st = 'dead'), (t.t = 0.3));
      else if (here) {
        if (t.st === 'attack') t.struck = true;
        else if (t.struck && t.st === 'walk') {
          t.st = 'dead';
          t.t = 0;
          t.gone = true;
          HS.out.push({ kind: 'tentacle', E: t.fromE, t: 0, arr: rand(HVX.out.back[0], HVX.out.back[1]), hp: t.hp });
        }
      }
    }
  }
  // 沒看著、又有破口的方向：觸手在裡面打
  V.backT -= dt;
  if (V.backT <= 0 && V.phase >= 2) {
    V.backT = HVX.backEvery;
    for (const r of HS.rooms) if (r.i !== HS.cur && r.store.mons.some(m => m.kind === 'tentacle' && m.st !== 'dead')) hBackHit(r);
  }
  // 本體
  const core = A.mons.find(m => m.kind === 'core' && m.st !== 'dead');
  if (!V.giant && V.closes >= HVX.closes) {
    const ok = HS.rooms.filter(r => hvOpen(r)),
      r = ok.find(r => r.i === HS.cur) || aPick(ok);
    if (r) {
      V.giant = { room: r.i, t: HVX.giant.time };
      V.closes = 0;
      const gate = r.ents.find(e => e.type === 'door');
      if (gate) ((gate.open = true), (gate.hp = 0)); // 牠把門撞開探進來
      A.banner = '巨眼在' + hvSide(r.i) + '探進來了！';
      A.bannerSub = '只有現在打得到本體';
      A.bannerT = 2.4;
      sfx.scream();
      TL.ev('hive', { phase: 3, room: r.i });
    }
  }
  if (V.giant) {
    V.giant.t -= dt;
    const here = V.giant.room === HS.cur;
    h.stun = here ? V.giant.t : 0;
    if (here && !core) {
      const d = cur.ents.find(e => e.type === 'door') || AR.stages[cur.stage].ents.find(e => e.type === 'door');
      aSpawnPart('core', 0, 0);
      const door = AR.stages[cur.stage].ents.find(e => e.type === 'door');
      A.ent[door.id].open = 1;
      A.ent[door.id].broken = false;
    }
    if (!here && core) A.mons.splice(A.mons.indexOf(core), 1);
    if (V.giant.t <= 0) {
      V.giant = null;
      h.stun = 0;
      if (core) A.mons.splice(A.mons.indexOf(core), 1);
      A.banner = '巨眼縮回去了';
      A.bannerSub = '再逼中眼閉上 ' + HVX.closes + ' 次';
      A.bannerT = 2;
    }
  } else {
    h.stun = 0;
    if (core) A.mons.splice(A.mons.indexOf(core), 1);
  }
}
/* 一根觸手打穿（或找到）破口伸進來 */
function hvEnter(o) {
  const E = o.E,
    r = HS.rooms[E.room],
    mons = hvMons(r);
  if (mons.filter(m => m.kind === 'tentacle' && m.st !== 'dead').length >= HVX.roomMax) {
    HS.out.push(Object.assign(o, { t: 0, arr: 2 })); // 屋裡擠不下：在門外等
    return;
  }
  const u = clamp(aEntPos(aStageEnt(AR.stages[r.stage], E.at)).u + rand(-0.2, 0.2), -0.85, 0.85),
    m = aSpawnPart('tentacle', u, rand(0.3, 0.46));
  m.fromE = E;
  m.look = 'tentacle_lunge'; // 細的、頂端是一根骨刺
  m.lungeDmg = HVX.out.dmg;
  if (Math.random() < HVX.out.creep) {
    // 爬過來的粗觸手：不射刺、不縮回去，慢慢爬到你面前再砸
    m.creep = true;
    m.look = 'tentacle_creep'; // 粗的、一節一節、頂端是一張嘴
    m.fromE = null;
    m.size = HVX.out.creepSize;
    m.maxHp *= HVX.out.creepHp;
  }
  m.maxHp *= HVX.out.hp;
  m.hp = Math.max(1, Math.min(m.maxHp, o.fresh ? m.maxHp : o.hp));
  m.swayT = rand(HVX.out.wind[0], HVX.out.wind[1]); // 伸進來很快就出手
  if (E.room !== HS.cur) {
    A.mons.splice(A.mons.indexOf(m), 1);
    mons.push(m);
  } else {
    const p = aProj(m.u, m.z);
    aDebris(p.x, p.y, 8, p.y, ['#33261f', '#443227', '#1b1412']);
    sfx.breach();
  }
  TL.ev('enter', { k: 'tentacle', room: E.room, at: E.at });
}
/* 沒打到怪的那一槍，有沒有打到破口上的尖刺 */
function hvShotMiss(px, py, dmg) {
  if (!HS.hv || HS.hv.done) return false;
  // 打到牆上的小眼睛：打爆一顆
  const V = HS.hv,
    L = V.eyePos[HS.cur];
  for (let i = 0; i < L.length && i < Math.floor(V.eyes[HS.cur]); i++)
    if (Math.hypot(px - L[i].x, py - L[i].y) <= L[i].r + 3) {
      aBlood(L[i].x, L[i].y, 5, L[i].y + 30);
      L.splice(i, 1);
      V.eyes[HS.cur] = Math.max(0, V.eyes[HS.cur] - 1);
      A.score += 5;
      return true;
    }
  for (const E of HS.rooms[HS.cur].ents) {
    if (!(E.spike > 0)) continue;
    const R = hRect(E);
    if (px < R.x - 4 || px > R.x + R.w + 4 || py < R.y - 4 || py > R.y + R.h + 4) continue;
    E.spike -= dmg;
    aBlood(px, py, 3, R.y + R.h);
    if (E.spike <= 0) {
      E.spike = 0;
      E.openT = 0;
      aText(R.x + R.w / 2, R.y - 4, '尖刺清掉了 — 可以補了', '#7fe0c0', true);
      sfx.crack();
    }
    return true;
  }
  return false;
}
/* 逼一顆中眼閉上 */
function hvShut(m, room, text) {
  const V = HS.hv;
  m.st = 'walk';
  m.t = HVX.mid.openEvery;
  V.closes++;
  if (room === HS.cur) {
    aText(m.wx, m.wy - 40, text + '（' + V.closes + '/' + HVX.closes + '）', '#7fe0c0', true);
    sfx.stagger();
  }
}
/* 牆上裝飾用的小眼睛：位置固定（依編號算），各自開合 */
function hvDrawEyes() {
  const V = HS.hv;
  if (!V || V.done) return;
  // 破口上的尖刺
  for (const E of HS.rooms[HS.cur].ents) {
    if (!(E.spike > 0)) continue;
    const R = hRect(E),
      k = E.spike / HVX.spike.hp;
    for (let i = 0; i < 5; i++) {
      const sx = R.x + 2 + (i * (R.w - 4)) / 4,
        up = i % 2 === 0,
        len = (R.h * 0.55 + (i % 3) * 3) * (0.5 + k * 0.5);
      ax.fillStyle = '#0b0a10';
      ax.beginPath();
      ax.moveTo(sx - 3, up ? R.y + R.h : R.y);
      ax.lineTo(sx + 3, up ? R.y + R.h : R.y);
      ax.lineTo(sx + (i - 2), up ? R.y + R.h - len : R.y + len);
      ax.fill();
      ax.fillStyle = '#e8dcd0';
      ax.fillRect(Math.round(sx - 1), Math.round(up ? R.y + R.h - len * 0.8 : R.y + len * 0.2), 2, Math.round(len * 0.6));
    }
  }
  const n = Math.floor(V.eyes[HS.cur]),
    L = V.eyePos[HS.cur];
  while (L.length < n) L.push({ x: 16 + Math.random() * 448, y: 46 + Math.random() * 78, r: 3 + ((Math.random() * 3) | 0) }); // 新長出來的
  if (L.length > n) L.length = n;
  for (let i = 0; i < n; i++) {
    const x = L[i].x,
      y = L[i].y,
      r = L[i].r,
      open = Math.sin(A.t * (0.7 + (i % 5) * 0.23) + i * 1.7) > -0.2;
    ax.fillStyle = '#1a0a12';
    ax.beginPath();
    ax.ellipse(x, y, r + 1.5, r * 0.75 + 1.5, 0, 0, 6.28);
    ax.fill();
    if (open) {
      ax.fillStyle = '#e8dcd0';
      ax.beginPath();
      ax.ellipse(x, y, r, r * 0.7, 0, 0, 6.28);
      ax.fill();
      const mo = aMouse(),
        a = Math.atan2(mo.y - y, mo.x - x); // 瞳孔跟著準心轉
      ax.fillStyle = '#c02038';
      ax.fillRect(Math.round(x + Math.cos(a) * r * 0.35 - 1), Math.round(y + Math.sin(a) * r * 0.25 - 1), 3, 3);
      ax.fillStyle = '#000';
      ax.fillRect(Math.round(x + Math.cos(a) * r * 0.35), Math.round(y + Math.sin(a) * r * 0.25), 1, 1);
    } else {
      ax.fillStyle = '#5a2a3a';
      ax.fillRect(Math.round(x - r), Math.round(y), r * 2, 1);
    }
  }
}
