'use strict';
/* 守家的倖存者：每個方向一個，是房間裡真的會走動的人。
   - 有掩體（沙包、翻倒的桌子、躲藏櫃）就躲到後面；沒有的話只能往怪少的那一邊逃。
   - 躲好了、或這個方向沒有怪，才能發揮專長（data/house.js 的 survivors.kinds）：
     電工 electric：他所在的方向自己供電（停電夜也能用），並替全屋發電；修好這個方向壞掉的砲塔
     維修工 fixer：修這個方向的入口與沙包
     小孩 kid：躲得進躲藏櫃；在你身邊時幫你裝彈、遞子彈（收著的槍會自己裝填）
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
  // 能不能做事：躲好了、這邊沒有怪，或者（維修工）身邊沒有怪貼著他
  const crowded = mons.some(m => Math.abs(m.u - sv.u) < 0.3 && Math.abs(m.z - sv.z) < 0.22);
  sv.safe = sv.st === 'hide' || !mons.length || (sv.kind === 'fixer' && !crowded);
  if (sv.safe) (hSvWork(r, sv, dt, viewing, mons), hSvFight(r, sv, dt, viewing, mons));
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
  if (sv.kind === 'fixer' && (!HS.dawn || HS.hv)) {
    // 天快亮時門外的怪發狂，修也沒用
    const E = r.ents
      .filter(e => !(e.spike > 0) && (e.open || e.hp < e.maxHp))
      .sort((a, b) => (b.open ? 1 : 0) - (a.open ? 1 : 0) || a.hp - b.hp)[0]; // 先補破口
    if (E) {
      sv.busy = true;
      E.fixT = 0.3; // 入口上顯示「修補中」
      E.hp = Math.min(E.maxHp, E.hp + K.repair * dt);
      if (E.open && E.hp >= AR_H.ent.openHp) {
        E.open = false; // 破口補起來了
        E.braceT = AR_H.ent.brace[0];
        A.banner = r.name.split(' · ')[1] + '的破口被維修工補好了';
        A.bannerSub = '';
        A.bannerT = 1.4;
        sfx.barricade();
        TL.ev('fix', { room: r.i, at: E.at });
      }
    }
    const props = viewing ? A.props : r.store.props;
    for (const p of props) if (!p.dead && p.kind === 'sandbag') p.hp = Math.min(p.maxHp, p.hp + K.repair * 0.5 * dt);
    // 沒東西可修、這邊也沒有怪：動手堆一格沙包
    const F0 = AR_H.forts,
      lane = hFortN(r, 'sandbag') < F0.max.sandbag ? F0.sandbagLanes.find(u => hFortOk(r, u, F0.sandbagZ)) : undefined; // 找一個空的預設位置
    if (!E && !mons.length && lane !== undefined && (sv.bagsBuilt || 0) < K.bags) {
      sv.busy = true;
      sv.building = true;
      sv.workT += dt;
      if (sv.workT >= K.bagTime) {
        sv.workT = 0;
        sv.bagsBuilt = (sv.bagsBuilt || 0) + 1;
        const fort = { k: 'sandbag', u: lane, z: F0.sandbagZ },
          p = aMkProp('sandbag', fort.u, fort.z);
        r.forts.push(fort);
        p.fort = fort;
        props.push(p);
        A.banner = r.name.split(' · ')[1] + '：維修工堆好了一格沙包';
        A.bannerSub = '';
        A.bannerT = 1.4;
        sfx.build();
        TL.ev('fix', { room: r.i, what: 'sandbag' });
      }
    } else sv.building = false;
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
    sv.busy = viewing; // 在你身邊：幫你把收著的槍裝好子彈（由 autoReload 掛勾生效），並且每隔一陣子遞一份子彈
    if (viewing) {
      sv.ammoT = (sv.ammoT || 0) + dt;
      if (sv.ammoT >= K.ammoEvery) {
        sv.ammoT = 0;
        const msg = aGiveAmmo();
        if (msg) {
          aText(aProj(sv.u, sv.z).x, aProj(sv.u, sv.z).y - 70, '小孩遞來：' + msg, '#9cff7a', true);
          sfx.pickup();
          TL.ev('kidammo', {});
        }
      }
    }
  }
}
/* 同伴開槍幫忙（維修工的釘槍、電工的電弧槍）、小孩丟誘餌。躲好了才會做；威力有限，主要是拖住怪。
   viewing＝你正看著這個方向（看得到子彈、算在戰鬥裡）；不然只是那邊最近的那隻挨一下。 */
function hSvFight(r, sv, dt, viewing, mons) {
  const G0 = sv.K.gun,
    D0 = sv.K.decoy,
    live = mons
      .filter(m => m.st !== 'dead' && m.st !== 'enter' && m.st !== 'ceil' && !m.M.part && m.kind !== 'core')
      .sort((a, b) => b.z - a.z);
  sv.shot = Math.max(0, (sv.shot || 0) - dt);
  if (G0 && live.length) {
    sv.gunT = (sv.gunT === undefined ? G0.every * 0.5 : sv.gunT) - dt;
    if (sv.gunT <= 0) {
      sv.gunT = G0.every;
      const hit = (m, mul) => {
        if (!viewing) return hHitAway(r, m, G0.dmg * mul * aThrowMulFor(m), 'buddy');
        const q = aPos(m),
          hy = q.y - m.M.h * q.s * 0.5;
        aHit(m, G0.dmg * mul * aThrowMulFor(m), { w: 'buddy', pin: mul === 1 ? G0.pin : 0, stun: 0.1, hx: q.x, hy });
        return { x: q.x, y: hy };
      };
      const pts = [hit(live[0], 1)];
      for (let i = 1; i <= (G0.chain || 0) && live[i]; i++) pts.push(hit(live[i], G0.chainMul)); // 電弧再跳幾隻
      if (viewing) ((sv.shot = 0.14), (sv.shotPts = pts), (sv.shotCol = G0.col), sfx[G0.pin ? 'nailgun' : 'zap']());
    }
  }
  if (D0 && viewing && live.length) {
    sv.decoyT = (sv.decoyT === undefined ? D0.every * 0.4 : sv.decoyT) - dt;
    if (sv.decoyT <= 0) {
      sv.decoyT = D0.every;
      const u = clamp(live[0].u + rand(-0.25, 0.25), -0.7, 0.7),
        z = clamp(live[0].z - 0.12, 0.15, 0.55); // 丟在最近那隻的後面：把牠們往回引
      A.gadgets.push({ k: 'decoy', u, z, t: D0.t, age: 0 });
      aText(aProj(sv.u, sv.z).x, aProj(sv.u, sv.z).y - 70, '小孩丟了誘餌', '#9cff7a', true);
      sfx.throw && sfx.throw();
      TL.ev('kiddecoy', {});
    }
  }
}
/* 電工所在而且他能做事的方向：自己供電（不靠全屋的電，停電夜也能用） */
const hSelfPowered = r => !r.sv.dead && r.sv.kind === 'electric' && r.sv.safe;
/* 電工每秒替全屋發多少電 */
const hSvGen = () => HS.rooms.reduce((g, r) => g + (hSelfPowered(r) ? r.sv.K.gen : 0), 0);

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
  // 剛開了一槍：從他身上到目標畫一條線（電弧會接著跳到下一隻）
  if (sv.shot > 0 && sv.shotPts) {
    ax.strokeStyle = sv.shotCol;
    ax.lineWidth = 1.5;
    ax.globalAlpha = sv.shot / 0.14;
    ax.beginPath();
    ax.moveTo(q.x, top + 16);
    for (const p of sv.shotPts) ax.lineTo(p.x, p.y);
    ax.stroke();
    ax.globalAlpha = 1;
  }
  // 電工修砲塔：頭上一條進度
  if (sv.fixing && sv.safe) {
    ar(ax, q.x - 10, top - 16, 20, 3, '#300');
    ar(ax, q.x - 10, top - 16, 20 * clamp(sv.workT / sv.K.fixTurret, 0, 1), 3, '#ffe060');
  }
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
  if (sv.kind === 'electric')
    return sv.fixing
      ? '修砲塔中 ' + Math.round((sv.workT / sv.K.fixTurret) * 100) + '%'
      : '這個方向自己供電、鐵網更強，並替全屋發電';
  if (sv.kind === 'fixer') return sv.building ? '正在堆沙包' : sv.busy ? '修補入口中' : '待命（入口都是好的）';
  return sv.busy ? '在你身邊幫忙裝彈（收著的槍會自己裝填）' : '不在你身邊，幫不上忙';
}
