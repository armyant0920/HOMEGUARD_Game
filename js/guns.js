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
    const seen = [first],
      pts = [{ x: 300, y: 236 }],
      wet = xConducts(first),
      jumps = Math.floor(w.chain) + (wet ? w.wetChain : 0);
    let cur = first,
      dmg = w.dmg;
    for (let n = 0; n <= jumps && cur; n++) {
      const q = aPos(cur),
        ht = n ? { crit: false } : aHitTest(cur, px, py, 3, true);
      pts.push({ x: q.x, y: q.y - cur.M.h * q.s * 0.55 });
      aHit(cur, aDmgFor(cur, ht, w, dmg), {
        w: 'arc',
        crit: ht.crit,
        zone: ht.zone,
        stun: wet ? w.shock : w.stun,
        hx: n ? undefined : px,
        hy: n ? undefined : py,
      });
      if (wet && cur.st !== 'dead' && !cur.M.big && !cur.M.part)
        ((cur.st = 'hurt'), (cur.hf = 0), (cur.t = Math.max(cur.t || 0, w.shock))); // 麻痺
      dmg *= w.fall;
      const from = cur;
      cur = aAlive()
        .filter(
          m => seen.indexOf(m) < 0 && !m.away && m.st !== 'ceil' && m.st !== 'enter' && xNear(m, from, w.chainR[0], w.chainR[1]),
        )
        .sort((a, b) => Math.abs(a.u - from.u) + Math.abs(a.z - from.z) - (Math.abs(b.u - from.u) + Math.abs(b.z - from.z)))[0];
      if (cur) seen.push(cur);
    }
    (A.arcs = A.arcs || []).push({ pts, t0: A.t, wet });
    if (wet && seen.length > 1) aText(pts[1].x, pts[1].y - 30, '導電 ×' + seen.length, '#9ad8ff', true);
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
  A.arcs = (A.arcs || []).filter(a => A.t - a.t0 < 0.14);
  for (const a of A.arcs) {
    ax.strokeStyle = a.wet ? '#e8f8ff' : '#9ad8ff';
    ax.lineWidth = a.wet ? 2 : 1;
    ax.beginPath();
    a.pts.forEach((p, i) => {
      if (!i) return ax.moveTo(p.x, p.y);
      const q = a.pts[i - 1];
      for (let k = 1; k <= 4; k++)
        ax.lineTo(lerp(q.x, p.x, k / 4) + (k < 4 ? rand(-6, 6) : 0), lerp(q.y, p.y, k / 4) + (k < 4 ? rand(-6, 6) : 0)); // 鋸齒狀
    });
    ax.stroke();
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
