'use strict';
/* 有專屬行為的怪：巨口、巢母（單一房間版）與牠的部位、喚屍者、竊賊、蟲巢。
   戰鬥核心（js/arena.js 的 aUpdMonsters）依怪資料的 ai 欄位到 A_AI 找對應的函式；回傳 false＝這一幀交回給一般的行為。
   要加一種新的專屬行為：在這裡寫一個函式、登記到 A_AI、在 data/arena.js 那隻怪加上 ai:'名稱'。 */
const A_AI = {
  part: (m, dt) => aPart(m, dt),
  maw: (m, dt) => (m.st === 'enter' ? false : aBoss(m, dt)), // 進場的那一段用一般的走法
  nest: (m, dt) => (aNest(m, dt), xNest(m, dt)),
  necro: (m, dt) => aNecro(m, dt),
  thief: (m, dt) => aThief(m, dt),
  tanker: (m, dt) => xTanker(m, dt),
};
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
          // 叫來的小怪不多：這一場的主角是牠
          const RO = AR.maw.roar,
            pi = p2 ? 1 : 0;
          for (let i = 0; i < RO.crawlers[pi]; i++) A.queue.push({ t: A.waveT + 0.3 + i * 0.35, at: 'vent', k: 'crawler' });
          for (let i = 0; i < RO.sides[pi]; i++)
            A.queue.push(
              { t: A.waveT + 0.8 + i, at: 'winL', k: 'shambler' },
              { t: A.waveT + 1.2 + i, at: 'winR', k: 'shambler' },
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
        const weak = m.poise >= AR.maw.break.weak; // 沒打斷但打掉一半以上：這一下變弱
        if (weak) aText(240, 150, '重砸（被你打弱了）', '#7fe0c0', true);
        aPlayerHurt(Math.max(0.5, ((p2 ? M.dmg2 : M.dmg) - (m.maimed ? AR.maw.maimDmg : 0)) * (weak ? 0.5 : 1)), 'boss');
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
          A.projs.push(Object.assign({}, k, { x1: k.x1 + (k.x1 < 240 ? 90 : -90), t: -AR.maw.throwGap })); // 第二個晚一點到：來得及一個一個打下來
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
function aHiveStart() {
  const H = AR.hive;
  const door = A.stage.ents.find(e => e.type === 'door'); // 巢母的眼睛長在這扇門裡
  const hp0 = H.hp * ((A.rules && A.rules.hp && A.rules.hp.hive) || 1); // 一般難度：巢母也跟著變硬
  A.hive = { hp: hp0, maxHp: hp0, stun: 0, tk: 0, tT: 1.5, sT: 5, aT: 7, x: door.x };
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
        } else {
          aLaunch(m, 'acid'); // 遠處的觸手：酸液從根部湧到口部，吐過來（可以打下來）
          A.projs[A.projs.length - 1].dmg = 1;
        }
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
  if (by) m.spd0 *= AR.necro.raisedSpd; // 喚屍者叫起來的比較快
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
      A.banner = aWbase(k).name + '被偷走了！'; // 要夠明顯：不然會一直按那把槍的鍵卻沒發現
      A.bannerSub = '殺掉竊賊才拿得回來（牠會躲起來）';
      A.bannerT = 2.2;
      A.shake = Math.max(A.shake, 1);
      sfx.alert();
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
    if (m.hp <= m.castHp - m.maxHp * N.breakFrac) {
      m.st = 'hurt';
      m.t = 1;
      m.castT = N.every * 0.6;
      aText(q.x, q.y - m.M.h * q.s - 12, '打斷！', '#7fe0c0', true);
      sfx.stagger();
    } else if (m.t <= 0) {
      const near = A.corpses.slice().sort((x, y) => Math.abs(x.u - m.u) + x.z - (Math.abs(y.u - m.u) + y.z));
      let n = 0;
      for (const c of near.slice(0, N.raise)) if (aRevive(c, N.hpFrac, n++ ? '' : '屍體站起來了', m.id)) sfxAtA(m, 'alert');
      if (m.M.empower) for (const o of A.mons) if (o.raisedBy === m.id && o.st !== 'dead') o.buffT = m.M.empower; // 怪醫：叫起來的會發狂一陣子
      if (!n) {
        // 沒有屍體可以叫（你把屍體燒掉了）：牠只能扯自己的肉下來做，叫得少、而且自己扣血
        for (let i = 0; i < N.summon.n; i++) aSpawn(N.summon.kind, 'door').raisedBy = m.id;
        m.hp = Math.max(1, m.hp - m.maxHp * N.summon.cost);
        aText(q.x, q.y - m.M.h * q.s - 12, '沒有屍體 — 牠扯下自己的肉', '#9cff7a', true);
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
  m.boltT = (m.boltT === undefined ? N.bolt : m.boltT) - dt;
  if (m.boltT <= 0 && m.z >= N.holdZ - 0.02) {
    m.boltT = N.bolt;
    aLaunch(m, 'soul'); // 魂火：可以打下來
  }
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
/* 蟲巢多一隻繞著牠飛的飛蟲 */
function aNestBug(m, q, cx, cy) {
  const N = AR.nest;
  A.projs.push({
    kind: 'bug',
    orbit: true,
    guard: Math.random() < N.guardPart,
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
function aNest(m, dt) {
  const N = AR.nest,
    k = 1 - m.hp / m.maxHp,
    q = aPos(m),
    cx = q.x,
    cy = q.y - m.M.h * q.s * 0.55,
    mo = aMouse(),
    wide = m.scatterT > 0 ? 2.8 : m.lance ? 0.3 : 1, // 被強光照到：散開｜集結中：縮成一團
    guard = Math.hypot(mo.x - cx, mo.y - cy) < N.guard && !(m.scatterT > 0),
    orb = A.projs.filter(p => p.orbit && !p.dead);
  if (m.st !== 'walk') {
    m.t -= dt; // 被打到硬直：很快恢復，不會被推走
    if (m.t <= 0) m.st = 'walk';
  }
  for (const b of orb) {
    b.a += dt * b.w;
    const ox = cx + Math.cos(b.a * b.fx + b.ph) * b.rx * wide,
      oy = cy + Math.sin(b.a * b.fy) * b.ry * wide - (m.lance ? 30 * q.s : 0),
      g = guard && b.guard ? 0.7 : 0; // 準心靠近本體：一部分飛蟲擠到準心前面
    b.x += (lerp(ox, mo.x + Math.cos(b.ph + b.a * 3) * 9, g) - b.x) * Math.min(1, dt * 9);
    b.y += (lerp(oy, mo.y + Math.sin(b.ph + b.a * 3) * 7, g) - b.y) * Math.min(1, dt * 9);
  }
  m.bugT -= dt;
  if (m.bugT <= 0 && orb.length < lerp(N.keep[0], N.keep[1], k)) {
    m.bugT = N.hatch;
    aNestBug(m, q, cx, cy);
  }
  // 俯衝：一次放一串，一隻接一隻、落點左右排開、飛得慢——每隻一槍就掉，考的是把整串打下來
  const dive = (b, x1) => {
    b.orbit = false;
    b.x0 = b.x;
    b.y0 = b.y;
    b.x1 = x1;
    b.y1 = 232;
    b.arc = rand(10, 46);
    b.t = 0;
    sfxAtA(m, 'spit');
  };
  if (m.str && m.str.n > 0) {
    m.str.t -= dt;
    if (m.str.t <= 0 && orb.length) {
      dive(aPick(orb), 240 + (m.str.i - (m.str.n0 - 1) / 2) * N.string.sweep * m.str.dir);
      m.str.i++;
      m.str.n--;
      m.str.t = N.string.gap;
    }
    return;
  }
  m.diveT -= dt;
  if (m.diveT <= 0 && orb.length >= N.string.n[0]) {
    m.diveT = lerp(N.dive[0], N.dive[1], k);
    const n = Math.min(orb.length, Math.round(rand(N.string.n[0], N.string.n[1])));
    m.str = { n, n0: n, i: 0, t: 0, dir: Math.random() < 0.5 ? 1 : -1 };
  }
}
