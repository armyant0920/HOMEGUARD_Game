'use strict';
/* 有自己打法的槍（武器資料的 special）：榴彈發射器、電弧槍。aFire 扣完子彈之後交給 xGunFire。
   數值在 data/arena.js 的 weapons。要加新的：在 X_GUN 加一個函式，資料加 special:'名稱'。 */
/* 這隻怪現在導不導電：淋濕、結冰、被釘住／夾住，或站在酸液、油裡 */
function xConducts(m) {
  return (
    m.wet > 0 ||
    m.frozen > 0 ||
    m.rootT > 0 ||
    A.oils.some(o => xNear(o, m, 0.2, 0.1)) ||
    A.fires.some(f => f.acid && xNear(f, m, 0.25, 0.14))
  );
}
const X_GUN = {
  /* 榴彈：落在準心指的地板（指著怪就落在牠腳下），越遠範圍越大 */
  launcher(w) {
    const g = aThrowAt();
    A.bombs.push({
      u: g.u,
      z: g.z,
      t: w.fly,
      t0: w.fly,
      boom: { ru: w.boom.ru * (1 + (w.blast || 0)), rz: w.boom.rz * (1 + (w.blast || 0)), dmg: w.dmg },
      rm: lerp(w.far[1], w.far[0], clamp(g.z, 0, 1)),
      by: 'launcher',
    });
    // 子母彈（插件）：主彈之後，周圍再炸幾顆小的
    for (let i = 0; i < (w.cluster || 0); i++)
      A.bombs.push({
        u: clamp(g.u + Math.cos(i * 2.1) * 0.2, -1, 1),
        z: clamp(g.z + Math.sin(i * 2.1) * 0.1, 0.05, 0.86),
        t: w.fly + 0.25 + i * 0.08,
        t0: 0.3,
        boom: { ru: w.boom.ru * 0.7, rz: w.boom.rz * 0.7, dmg: w.dmg * 0.4 },
        rm: 1,
        by: 'launcher',
      });
    return true;
  },
  /* 電弧：打中準心下最近的那一隻，再往旁邊跳 */
  arc(w, px, py) {
    const first = aAlive()
      .filter(m => !m.away && aHitTest(m, px, py, 3, true))
      .sort((a, b) => b.z - a.z)[0];
    // 蟲巢的飛蟲擠在一起：電弧會在牠們之間連鎖，一次清掉一片
    const bugs = A.projs
      .filter(b => b.kind === 'bug' && !b.dead && Math.hypot(b.x - px, b.y - py) < 48)
      .slice(0, Math.floor(w.chain) + 4);
    if (bugs.length) {
      for (const b of bugs) b.dead = true;
      (A.arcs = A.arcs || []).push({ pts: [{ x: 300, y: 236 }].concat(bugs.map(b => ({ x: b.x, y: b.y }))), t0: A.t, wet: true });
      aText(px, py - 20, '電到 ' + bugs.length + ' 隻飛蟲', '#9ad8ff', true);
    }
    if (!first) return bugs.length > 0;
    // 先找出這一發會電到誰：第一隻，再往旁邊最近的跳
    const wet = xConducts(first),
      jumps = Math.floor(w.chain) + (wet ? w.wetChain : 0),
      seen = [first];
    for (let cur = first; seen.length <= jumps; ) {
      const from = cur;
      cur = aAlive()
        .filter(
          m => seen.indexOf(m) < 0 && !m.away && m.st !== 'ceil' && m.st !== 'enter' && xNear(m, from, w.chainR[0], w.chainR[1]),
        )
        .sort((a, b) => Math.abs(a.u - from.u) + Math.abs(a.z - from.z) - (Math.abs(b.u - from.u) + Math.abs(b.z - from.z)))[0];
      if (!cur) break;
      seen.push(cur);
    }
    // 電量：只有一隻就全吃；有分出去的話總量多一些，大家平分
    const each = (w.dmg * (1 + w.share * (seen.length - 1))) / seen.length,
      pts = [{ x: 300, y: 236 }];
    seen.forEach((m, n) => {
      const q = aPos(m),
        own = m.kind === 'boss' || m.M.tanker || m.M.part, // 這些照牠們自己的規則算（弱點、閥門）
        ht = own && !n ? aHitTest(m, px, py, 3, true) : { crit: false },
        dmg = own ? aDmgFor(m, ht, w, each) : each,
        hp0 = m.hp;
      pts.push({ x: q.x, y: q.y - m.M.h * q.s * 0.55 });
      aHit(m, dmg, {
        w: 'arc',
        crit: ht.crit,
        raw: !own, // 不分部位、無視盔甲和盾
        stun: wet ? w.shock : w.stun,
        hx: own && !n ? px : undefined,
        hy: own && !n ? py : undefined,
      });
      if (hp0 - m.hp > 0.05) aText(q.x + rand(-4, 4), q.y - m.M.h * q.s - 6, (hp0 - m.hp).toFixed(1), '#9ad8ff');
      if (wet && m.st !== 'dead' && !m.M.big && !m.M.part) ((m.st = 'hurt'), (m.hf = 0), (m.t = Math.max(m.t || 0, w.shock))); // 麻痺
    });
    (A.arcs = A.arcs || []).push({ pts, t0: A.t, wet });
    if (seen.length > 1) aText(pts[1].x, pts[1].y - 30, (wet ? '導電 ×' : '連鎖 ×') + seen.length, '#9ad8ff', wet);
    return true;
  },
};
function xGunFire(w, px, py) {
  return X_GUN[w.special](w, px, py);
}
/* 拿著榴彈發射器的時候用投擲物：改成打出去（範圍更大、落點再遠也不縮小）。回傳 true＝已經處理 */
function xGunItem(k) {
  const w = A.weapon && aWdef();
  if (!w || w.special !== 'launcher' || A.phase !== 'wave' || !(A[k] > 0)) return false;
  const g = aThrowAt(),
    rm = w.itemBoost;
  if (k === 'molotov') (A.fires.push({ u: g.u, z: g.z, t: AR.molotov.dur, rm }), sfx.ignite());
  else if (k === 'grenade') A.bombs.push({ u: g.u, z: g.z, t: w.fly, t0: w.fly, rm, by: 'grenade' });
  else if (k === 'frost') aFreezeAt(g.u, g.z, { ru: AR.frost.ru * rm, rz: AR.frost.rz * rm, t: AR.frost.t });
  else return false;
  A[k]--;
  A.recoil = Math.min(1.5, A.recoil + w.kick);
  sfx.shell();
  aText(aProj(g.u, g.z).x, aProj(g.u, g.z).y - 30, '發射器：範圍 ×' + rm, '#7fe0c0');
  TL.ev('throw', { k, launcher: 1, u: +g.u.toFixed(2), z: +g.z.toFixed(2) });
  return true;
}
/* 畫：電弧的閃電；拿著發射器時地上的落點圈 */
function xGunDraw() {
  A.arcs = (A.arcs || []).filter(a => A.t - a.t0 < 0.2);
  for (const a of A.arcs) {
    ax.strokeStyle = a.wet ? '#e8f8ff' : '#9ad8ff';
    ax.lineWidth = a.wet ? 3 : 2;
    ax.beginPath();
    a.pts.forEach((p, i) => {
      if (!i) return ax.moveTo(p.x, p.y);
      const q = a.pts[i - 1];
      for (let k = 1; k <= 4; k++)
        ax.lineTo(lerp(q.x, p.x, k / 4) + (k < 4 ? rand(-6, 6) : 0), lerp(q.y, p.y, k / 4) + (k < 4 ? rand(-6, 6) : 0)); // 鋸齒狀
    });
    ax.stroke();
    for (const p of a.pts.slice(1)) {
      // 每個被電到的身上一團電光，看得出電到誰
      const r = 5 + (A.t - a.t0) * 40;
      ax.strokeStyle = 'rgba(200,236,255,' + (1 - (A.t - a.t0) / 0.2).toFixed(2) + ')';
      ax.lineWidth = 1;
      ax.beginPath();
      ax.arc(p.x, p.y, r, 0, 6.28);
      ax.stroke();
      ar(ax, p.x - 2, p.y - 2, 4, 4, '#ffffff');
    }
  }
  const w = A.phase === 'wave' && A.weapon && AR.weapons[A.weapon].special === 'launcher' && aWdef();
  if (!w || w.special !== 'launcher' || aMouse().y * 2 > PANEL_Y) return;
  const g = aThrowAt(),
    p = aProj(g.u, g.z),
    R = lerp(w.far[1], w.far[0], clamp(g.z, 0, 1)) * (1 + (w.blast || 0));
  ax.strokeStyle = 'rgba(255,160,60,0.7)';
  ax.lineWidth = 1;
  ax.setLineDash([4, 3]);
  ax.beginPath();
  ax.ellipse(p.x, p.y, w.boom.ru * R * lerp(150, 214, g.z), w.boom.rz * R * 50, 0, 0, 6.28);
  ax.stroke();
  ax.setLineDash([]);
}
