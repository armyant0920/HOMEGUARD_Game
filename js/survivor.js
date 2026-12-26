'use strict';
/* 守家的倖存者：每個方向一個，是房間裡真的會走動的人。
   - 有掩體（沙包、翻倒的桌子、躲藏櫃）就躲到後面；沒有的話只能往怪少的那一邊逃。
   - 躲好了、或這個方向沒有怪，才能發揮專長（data/house.js 的 survivors.kinds）：
     電工 electric：讓全屋耗電變少，並修好這個方向壞掉的砲塔
     維修工 fixer：修這個方向的入口與沙包
     小孩 kid：躲得進躲藏櫃；拿手電筒照你沒照到的怪，被照到的怪變慢、更容易硬直
   - 有些怪會優先找倖存者（survivors.hunters）。人躲在掩體後面時，怪要先把掩體打爛。
   每晚只有一個同伴上場（HS.team 裡白天選的那個）；room.sv 會回傳「現在在這個方向的人」或 SV_NOBODY。怪把它當目標時用的是戰鬥核心原本的「目標物」機制（m.tg）。 */
const SVD = AR_H.survivors;
function hSvNew(kind, room) {
  const K = SVD.kinds[kind];
  const sv = {
    kind,
    K,
    room,
    hp: K.hp,
    maxHp: K.hp,
    u: 0.7,
    z: 0.72,
    st: 'idle',
    cover: null,
    inside: false,
    dead: false,
    flash: 0,
    anim: 0,
    workT: 0,
    safe: false,
  };
  sv.onHit = () => hSvHit(sv);
  return sv;
}
/* 沒有人在的方向用這個代替，其他程式就不用到處判斷「這裡有沒有人」 */
const SV_NOBODY = {
  dead: true,
  nobody: true,
  hp: 0,
  maxHp: 0,
  safe: false,
  beam: null,
  inside: false,
  st: 'idle',
  K: { name: '', fitsLocker: false },
};
/* 今晚上場的同伴（可能已經陣亡）；hSvIn(i)＝現在在第 i 個方向的人，沒有就回傳 SV_NOBODY */
const hComp = () => HS.team[HS.comp];
function hSvIn(i) {
  const c = hComp();
  return c && !c.dead && c.room === i && !(c.travelT > 0) ? c : SV_NOBODY;
}
/* 叫同伴去第 i 個方向：路上的幾秒他不在任何一邊（不會挨打，也不做事） */
function hSvSend(i) {
  const c = hComp();
  if (!c || c.dead || (c.room === i && !(c.travelT > 0))) return;
  for (const r of HS.rooms) for (const m of r.i === HS.cur ? A.mons : r.store.mons) if (m.tg === c) m.tg = null; // 追他的怪失去目標
  c.travelT = SVD.travel;
  c.dest = i;
  c.cover = null;
  c.busy = false;
  c.beam = null;
}
function hSvTravel(dt) {
  const c = hComp();
  if (!c || c.dead || !(c.travelT > 0)) return;
  c.travelT -= dt;
  if (c.travelT <= 0) {
    c.room = c.dest;
    c.u = SVD.home[0];
    c.z = SVD.home[1];
    c.st = 'idle';
  }
}
/* 被打了一下：躲在掩體後面的話，挨打的是掩體 */
function hSvHit(sv) {
  const r = HS.rooms[sv.room],
    side = r.name.split(' · ')[1];
  if (sv.cover && !sv.cover.dead && sv.st === 'hide') {
    if (sv.room === HS.cur) aHitProp(sv.cover, SVD.coverDmg, 'monster');
    else hPropHurt(r, sv.cover, SVD.coverDmg);
    return;
  }
  sv.hp--;
  sv.flash = 0.3;
  sfx.hurt();
  A.banner = sv.hp > 0 ? side + '的' + sv.K.name + '在求救！' : side + '的' + sv.K.name + '遇害了';
  A.bannerSub = '';
  A.bannerT = 1.8;
  if (sv.hp <= 0) {
    sv.dead = true;
    TL.ev('lost', { what: 'survivor', kind: sv.kind, room: sv.room });
  }
}
/* 不在場的房間裡，東西被打（不能用戰鬥核心的 aHitProp，它會把碎片畫在你眼前的房間） */
function hPropHurt(r, p, dmg) {
  p.hp -= dmg;
  if (p.hp <= 0 && !p.dead) {
    p.dead = true;
    hFortLost(r, p);
  }
}
/* 每幀：決定躲哪、移動、發揮專長。viewing＝玩家正看著這個方向 */
function hSvUpdate(r, dt, viewing) {
  const sv = r.sv;
  if (sv.dead) return;
  const mons = (viewing ? A.mons : r.store.mons).filter(m => m.st !== 'dead' && !m.M.part),
    props = viewing ? A.props : r.store.props,
    shelters = props.filter(p => !p.dead && (p.P.shelter || p.P.cover || p.kind === 'sandbag'));
  sv.flash = Math.max(0, sv.flash - dt);
  // 躲哪：小孩優先躲藏櫃，其他人挑最近的掩體
  let best = null;
  for (const p of shelters) {
    const score = Math.abs(p.u - sv.u) + Math.abs(p.z - sv.z) - (p.P.shelter && sv.K.fitsLocker ? 5 : 0);
    if (!best || score < best.score) best = { p, score };
  }
  sv.cover = best ? best.p : null;
  let tu = SVD.home[0],
    tz = SVD.home[1];
  if (sv.cover) ((tu = sv.cover.u), (tz = Math.min(0.82, sv.cover.z + 0.08)));
  else if (mons.length) {
    const mean = mons.reduce((s, m) => s + m.u, 0) / mons.length;
    tu = mean > 0 ? -0.78 : 0.78; // 沒地方躲：往怪少的那一邊跑
    tz = 0.8;
  }
  const du = clamp(tu - sv.u, -SVD.speed[0] * dt, SVD.speed[0] * dt),
    dz = clamp(tz - sv.z, -SVD.speed[1] * dt, SVD.speed[1] * dt);
  sv.u += du;
  sv.z += dz;
  const arrived = Math.abs(tu - sv.u) < 0.03 && Math.abs(tz - sv.z) < 0.02;
  if (!arrived) sv.anim += dt * 8;
  sv.st = sv.cover && arrived ? 'hide' : mons.length && !sv.cover ? 'flee' : arrived ? 'idle' : 'move';
  sv.inside = sv.st === 'hide' && !!sv.cover.P.shelter && !!sv.K.fitsLocker;
  sv.safe = sv.st === 'hide' || !mons.length;
  if (sv.safe) hSvWork(r, sv, dt, viewing, mons);
  // 會找倖存者的怪：看著的方向才有完整的行為；沒看著的方向由 hBackHit 處理
  if (viewing)
    for (const m of mons) {
      if (m.svAsked || m.st === 'enter') continue;
      m.svAsked = true;
      if (Math.random() < (SVD.hunters[m.kind] || 0)) m.tg = sv;
    }
  for (const m of mons) if (m.tg === sv) m.tu = sv.u; // 人會動，怪跟著追
}
/* 專長 */
function hSvWork(r, sv, dt, viewing, mons) {
  const K = sv.K;
  sv.busy = false; // 這一幀有沒有真的在做事（畫圖示、介面顯示用）
  sv.fixing = false;
  sv.beam = null;
  if (sv.kind === 'fixer') {
    const E = r.ents.filter(e => e.open || e.hp < e.maxHp).sort((a, b) => a.hp - b.hp)[0];
    if (E) {
      sv.busy = true;
      E.fixT = 0.3; // 入口上顯示「修補中」
      E.hp = Math.min(E.maxHp, E.hp + K.repair * dt);
      if (E.open && E.hp >= AR_H.ent.openHp) E.open = false;
    }
    const props = viewing ? A.props : r.store.props;
    for (const p of props) if (!p.dead && p.kind === 'sandbag') p.hp = Math.min(p.maxHp, p.hp + K.repair * 0.5 * dt);
  } else if (sv.kind === 'electric') {
    sv.busy = true;
    if (r.turret > 0 && r.turHp <= 0) {
      sv.fixing = true;
      sv.workT += dt;
      if (sv.workT >= K.fixTurret) {
        sv.workT = 0;
        r.turHp = AR_H.turretHp;
        hPlaceTurret(r, viewing ? A.props : r.store.props);
        if (viewing) aText(aProj(sv.u, sv.z).x, 120, '電工把砲塔修好了', '#7fe0c0', true);
      }
    }
  } else if (sv.kind === 'kid') {
    if (!viewing) {
      for (const m of mons) m.lit = 0.2; // 沒看著時：那個方向的怪被照著，走得慢
      sv.busy = mons.length > 0;
      return;
    }
    // 照離你準心最遠的那隻
    const mo = aMouse();
    let far = null;
    for (const m of mons) {
      if (m.st === 'enter') continue;
      const q = aPos(m),
        d = Math.hypot(q.x - mo.x, q.y - m.M.h * q.s * 0.5 - mo.y);
      if (d > AR.dark.torch && (!far || d > far.d)) far = { m, q, d };
    }
    if (far) {
      far.m.lit = 0.2;
      sv.busy = true;
      sv.beam = { x: far.q.x, y: far.q.y - far.m.M.h * far.q.s * 0.5 };
      A.spots.push({ x: far.q.x, y: far.q.y - far.m.M.h * far.q.s * 0.5, r: K.lightR });
    }
  }
}
/* 全屋的耗電倍率：每個躲好的電工都讓它變少 */
const hSvDrainMul = () =>
  HS.rooms.reduce((k, r) => k * (!r.sv.dead && r.sv.kind === 'electric' && r.sv.safe ? r.sv.K.drain : 1), 1);

/* 畫一個倖存者（跟怪物一起依遠近排序）。造型和怪物用同一套像素引擎與大小比例（js/sprites_arena.js 的 SURVIVOR_LOOKS） */
function hSvDraw(sv) {
  if (sv.inside) return;
  const q = aProj(sv.u, sv.z),
    S = ASPR['sv_' + sv.kind],
    moving = sv.st === 'move' || sv.st === 'flee',
    f = sv.flash > 0 ? S.hurt[0] : S.walk[moving ? Math.floor(sv.anim) % 8 : 0],
    s = q.s * 0.92,
    duck = sv.st === 'hide' ? f.h * s * 0.22 : 0; // 躲在掩體後面：蹲低
  ax.globalAlpha = 0.3;
  ax.fillStyle = '#000';
  ax.beginPath();
  ax.ellipse(q.x, q.y, 9 * s, 2.4 * s, 0, 0, 6.28);
  ax.fill();
  ax.globalAlpha = 1;
  ax.save();
  ax.beginPath();
  ax.rect(0, 0, LW, q.y + 1);
  ax.clip();
  ax.drawImage(f.c, Math.round(q.x - f.ax * s), Math.round(q.y - f.ay * s + duck), Math.round(f.w * s), Math.round(f.h * s));
  ax.restore();
  const top = q.y - sv.K.tall * s + duck - 8;
  for (let i = 0; i < sv.hp; i++) ar(ax, q.x - sv.maxHp * 3 + i * 6, top, 4, 4, '#ff6a6a');
  // 正在發揮專長：頭上一個小圖示在動
  if (sv.safe && sv.busy) {
    const bob = Math.sin(A.t * 8) > 0 ? 0 : 1;
    ar(ax, q.x - 3, top - 9 - bob, 7, 7, '#0b0a10');
    ar(ax, q.x - 2, top - 8 - bob, 5, 5, sv.kind === 'electric' ? '#ffe060' : sv.kind === 'fixer' ? '#c8ccd0' : '#fff2a0');
  }
}
/* 每個倖存者現在在做什麼（給介面顯示） */
function hSvStatus(sv) {
  if (sv.dead) return '已遇害';
  if (sv.st === 'flee') return '在逃！沒有掩體';
  if (!sv.safe) return '正在找掩體';
  if (sv.kind === 'electric') return sv.fixing ? '修砲塔中' : '省電中（耗電 ×' + sv.K.drain + '）';
  if (sv.kind === 'fixer') return sv.busy ? '修補入口中' : '待命（入口都是好的）';
  return sv.busy ? '用手電筒照著一隻怪' : '躲好了';
}
