'use strict';
/* 擴充內容（v63）：地點特色怪、油與火、掉在地上的手榴彈、三種放在地上的道具、血腥演出、BOSS 階段。
   這個檔只放「新東西自己的行為」；戰鬥核心（js/arena.js）在幾個固定的時機呼叫這裡的 x 開頭函式：
     xPre 每隻怪每幀｜xMoved 怪走完這一步之後｜xHitMul 怪被打到時的傷害倍率｜xKill 怪死的時候｜xLimbOff 部位被打壞
     xUpdate 每幀｜xGadget 用地上的道具｜xDrawFloor 畫地上的東西｜xDrawTop 畫在怪身上與畫面最上層
   數值在 data/arena.js：monsters 裡各怪自己的欄位（oil、ice、pin、tanker、shield），以及 decoy、mine、trap、phases。 */
const X_FIRE = ['molotov', 'barrel', 'lamp', 'fire', 'tanker']; // 這些來源的傷害算「火」
const xBig = m => !!m.M.big;
const xNear = (a, b, ru, rz) => Math.abs(a.u - b.u) <= ru && Math.abs(a.z - b.z) <= rz;
/* 有盾（菁英的持盾，或防暴警察還拿著盾） */
/* 這隻怪依等級解鎖的行為（資料的 tiers 累加起來）。第一次問的時候決定牠的等級並套用血量、速度 */
function xTier(m) {
  if (m.tv) return m.tv;
  const T = m.M.tiers,
    lv = clamp((A.enc && A.enc.tier) || AR.tierDefault, 1, T.length);
  m.tier = lv;
  m.tv = Object.assign({}, ...T.slice(0, lv));
  let hp = 1,
    sp = 1;
  for (const t of T.slice(0, lv)) ((hp *= t.hpMul || 1), (sp *= t.spdMul || 1));
  m.hp = m.maxHp = m.maxHp * hp;
  m.spd0 = (m.spd0 || 1) * sp;
  return m.tv;
}
const xTv = (m, k) => (m.M.tiers ? xTier(m)[k] : undefined);
/* 護甲（資料的 armor，通用）：第一次問的時候決定哪幾個部位有、各有多少耐久。回傳 {部位: 剩多少}，沒有護甲回傳 null */
function xArmor(m) {
  const C = m.M.armor;
  if (!C) return null;
  if (!m.plates) {
    const n = Math.min(C.zones.length, m.M.tiers ? (xTv(m, 'armorN') === undefined ? C.n : xTv(m, 'armorN')) : C.n);
    m.plates = {};
    for (const z of C.zones
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, n))
      m.plates[z] = m.maxHp * (C.hp || AR.armor.hp);
  }
  return m.plates;
}
/* 有沒有拿盾：防暴警察；4 級的士兵（準備攻擊時會放下來） */
const xCarriesShield = m => !!xTv(m, 'shield') && !m.prep;
const aShielded = m => m.elite === 'shield' || (xCarriesShield(m) && !m.noShield && !m.maimed);

/* ---------- 怪 ---------- */
function xIgnite(m) {
  const O = m.M.oil || m.M.tanker;
  if (m.M.tanker && !m.leak) return; // 油罐：還沒漏油之前點不著
  if (m.ablaze > 0) return void (m.M.tanker && (m.ablaze = O.burn)); // 油罐：火一直在就一直燒
  m.ablaze = O.burn;
  if (m.M.oil) {
    m.spd0 *= O.spd; // 油人：變成一顆衝過來的火球
    if (m.st === 'hurt') m.st = 'walk';
  }
  const q = aPos(m);
  aText(q.x, q.y - m.M.h * q.s - 14, m.M.tanker ? '燒起來了 — 牠急了！' : '點著了 — 牠衝過來自爆！', '#ffb040', true);
  sfx.boom();
}
/* 油罐的閥門在畫面上的位置 */
function xValves(m) {
  const T = m.M.tanker,
    q = aPos(m);
  m.valve = m.valve || T.valves.map(() => 0);
  return T.valves.map((v, i) => ({
    i,
    x: q.x + v[0] * m.M.hw * q.s,
    y: q.y - v[1] * m.M.h * q.s,
    r: T.valveR * m.M.h * q.s,
    open: m.valve[i] < 0,
  }));
}
/* 油罐被打：打中還沒爆的閥門才有效，身體幾乎打不動 */
function xTankerHit(m, o) {
  const T = m.M.tanker;
  if (o.pure) return 1; // 閥門爆掉扣的那一段
  const q0 = aPos(m), // 噴嘴在肚子正中、四個閥門之間
    onNozzle = o.hx !== undefined && Math.hypot(o.hx - q0.x, o.hy - (q0.y - m.M.h * q0.s * 0.5)) <= m.M.h * q0.s * 0.1;
  if (m.st === 'windup' && onNozzle) {
    m.flGot = (m.flGot || 0) + o.dmg0; // 蓄力噴火時射中噴嘴：累積傷害，夠了就打斷（要有爆發力的槍）
    return T.bodyMul;
  }
  if (o.raw) return 0.5; // 爆炸、陷阱
  const v = o.hx === undefined ? null : xValves(m).find(v => Math.hypot(o.hx - v.x, o.hy - v.y) <= v.r + 2);
  if (v && v.open) return T.openMul; // 開著的閥門：沒有裝甲的破口，正常（而且更痛）地受傷
  if (!v) {
    if (Math.random() < 0.25) aSay(m, m.leak ? '打不穿 — 打噴油的破口' : '打不穿 — 瞄準發亮的閥門', '#ffd24a');
    sfx.clang();
    return T.bodyMul;
  }
  m.valve[v.i] += o.dmg0;
  if (m.valve[v.i] >= m.maxHp * T.valveHp) {
    m.valve[v.i] = -T.valveOpen; // 打開了：負數＝還會開幾秒，時間到自己合上
    m.leak = (m.leak || 0) + 1;
    m.chunk = (m.chunk || 0) + m.maxHp * T.valveDmg;
    A.oils.push({ u: m.u, z: m.z, t: AR.oilLife });
    aDebris(v.x, v.y, 16, aProj(m.u, m.z).y, ['#c87a30', '#5a2a16', '#0e0e16']);
    aText(v.x, v.y - 16, '閥門開了 — 打破口！（也可以點火）', '#ffd24a', true);
    A.shake = Math.max(A.shake, 0.8);
    sfx.breach();
  }
  return 1;
}
/* 被打到時的傷害倍率（回傳 0＝這一下完全沒用） */
function xHitMul(m, o) {
  if (m.prep && AR.weapons[o.w]) m.prep.got += o.dmg0; // 蓄力時被槍打中：累積打斷的進度
  const fire = X_FIRE.indexOf(o.w) >= 0;
  if ((m.M.oil || m.M.tanker) && fire) {
    xIgnite(m);
    return 0; // 火本身不扣血：點著之後牠自己燒
  }
  if (m.M.tanker) return xTankerHit(m, o);
  if (m.rolling && !o.raw) return m.M.roll.block; // 滾動中的油人：很難打傷
  if (m.M.conductor && !m.prep && m.st !== 'hurt' && !o.raw) {
    if (A.t > (m.coverT || 0)) ((m.coverT = A.t + 2), aSay(m, '躲在車門後 — 等牠探出來', '#9aa4b4'));
    return m.M.conductor.cover;
  }
  if (o.plated && A.t > (m.plateT || 0)) {
    m.plateT = A.t + 1.6; // 巨怪：平常打頭沒用，提醒要等牠張嘴
    aSay(m, '頭打不穿 — 等牠蓄力時打肚子上的嘴', '#ffd24a');
    sfx.clang();
  }
  if (m.M.pus && m.pus > 0 && o.hx !== undefined) {
    const v = xPus(m);
    if (Math.hypot(o.hx - v.x, o.hy - v.y) <= v.r + 2) {
      m.safe = true; // 膿包破了：直接死，而且不會爆炸
      aText(v.x, v.y - 14, '膿包破了 — 沒有爆炸', '#7fe0c0', true);
      return 99;
    }
  }
  {
    // 護甲：打在有護甲的部位，傷害大減、護甲扣血；打破了那個部位才正常受傷
    const P = xArmor(m),
      z = o.crit ? 'head' : o.zone;
    if (P && P[z] > 0 && !o.raw) {
      P[z] -= (o.dmg0 || 1) * (AR.armor.pierce[o.w] || 1);
      sfx.clang();
      if (P[z] <= 0) {
        const q = aPos(m);
        aDebris(o.hx === undefined ? q.x : o.hx, o.hy === undefined ? q.y - m.M.h * q.s * 0.5 : o.hy, 10, q.y, [
          '#7a8494',
          '#aab4c4',
          '#3a4250',
        ]);
        aText(q.x, q.y - m.M.h * q.s - 12, AR.armor.names[z] + '碎了！', '#7fe0c0', true);
      } else if (Math.random() < 0.3) aSay(m, AR.armor.names[z] + ' — 打沒有護甲的地方，或把它打碎', '#9aa4b4');
      return m.M.armor.block || AR.armor.block;
    }
  }
  if (m.ice > 0) {
    if (fire) {
      m.ice = 0.01; // 火：馬上解凍
      return 1;
    }
    if (Math.random() < 0.3) aSay(m, '冰殼：傷害大減（火可以融掉）', '#9ad8ff');
    return xTv(m, 'block') || m.M.ice.block;
  }
  if (!m.elite && aShielded(m) && !xTv(m, 'solid') && !o.raw && m.st !== 'attack' && m.st !== 'hurt') {
    m.shieldDmg = (m.shieldDmg || 0) + (o.dmg0 || 1);
    if (m.shieldDmg >= m.M.riot.shieldHp) {
      m.noShield = true;
      const q = aPos(m);
      aDebris(q.x, q.y - m.M.h * q.s * 0.5, 14, q.y, ['#4a6a94', '#8ab8e8', '#22386a']);
      aText(q.x, q.y - m.M.h * q.s - 12, '盾碎了！', '#7fe0c0', true);
      sfx.clang();
    }
  }
  return 1;
}
/* 每隻活著的怪每幀 */
function xPre(m, dt) {
  if (m.M.tiers) xTier(m); // 進場時就決定等級
  if (m.M.ice && m.iceInit === undefined) ((m.iceInit = 1), xTv(m, 'thaw') && (m.ice = Math.min(m.ice, xTv(m, 'thaw'))));
  if (m.ice > 0) {
    m.ice -= dt;
    if (m.ice <= 0) {
      m.spd0 *= m.M.ice.spd; // 解凍：變得和衝刺者一樣快
      if (xTv(m, 'mend')) m.hp = m.maxHp; // 4 級：解凍時血回滿
      const q = aPos(m);
      aDebris(q.x, q.y - m.M.h * q.s * 0.5, 16, q.y, ['#bfe8ff', '#7ac0e8', '#ffffff']);
      aText(q.x, q.y - m.M.h * q.s - 12, '解凍了！', '#9ad8ff', true);
    }
  }
  if (m.ablaze > 0) {
    const O = m.M.oil || m.M.tanker;
    m.ablaze -= dt;
    m.hp -= m.maxHp * (m.M.oil ? 1 / O.burn : O.dps) * dt;
    for (const o of A.oils) if (xNear(o, m, 0.2, 0.1)) o.lit = true; // 踩過的油也點著
    if (m.hp <= 0) aKill(m, { w: 'fire' });
  }
  if (m.M.conductor && m.st !== 'enter' && m.st !== 'dead') xConductor(m, dt);
  if (m.buffT > 0) {
    m.buffT -= dt; // 被嚎叫者強化：跑得快、出手密
    m.spdMul *= AR.monsters.howler.howl.spd;
    if (m.st === 'cool') m.t -= dt * (AR.monsters.howler.howl.cool - 1);
  }
  if (m.st === 'dead') return;
  if (m.M.sol) xSoldier(m, dt);
  if (m.M.riot) xRiot(m, dt);
  if (m.M.howl) xHowler(m, dt);
  if (m.M.pus) xBloat(m, dt);
  if (m.M.oil && xTv(m, 'roll')) xRoll(m, dt);
  if (m.M.oil && m.st !== 'dead') {
    const O = m.M.oil,
      boss = A.mons.find(o => o.M.tanker && o.st !== 'dead');
    if (!m.ablaze && boss && (boss.ph || 0) >= boss.M.tanker.prelit && m.st === 'walk') xIgnite(m); // 油罐發狂之後：護衛一進場就著火
    if (!m.ablaze && m.hp <= m.maxHp * O.igniteAt) xIgnite(m);
    const tr = xTv(m, 'trail');
    if (tr && !m.ablaze && m.st === 'walk' && (m.trZ === undefined || m.z - m.trZ >= tr))
      ((m.trZ = m.z), A.oils.push({ u: m.u, z: m.z, t: AR.oilLife })); // 2 級起：一路滴油 // 被打到一定程度：身上的火苗把整身的油點著
    if (m.ablaze > 0 && m.z >= AR.atkZ - 0.03) {
      aPlayerHurt(O.hurt, 'oilman'); // 著火的油人衝到面前：自爆
      aText(240, 160, '油人在你面前炸開！', '#ff6a1e', true);
      aKill(m, { w: 'fire', gib: true });
    }
  }
}
/* 「停下來準備 → 出手」的共用流程（士兵的槍與手榴彈、防暴警察的閃光彈、嚎叫者的嚎叫）。
   準備的時候被打出硬直、結冰、手被打廢（嚎叫者是頭被打爛）就中斷。回傳 true＝這一幀牠在準備 */
function xPrep(m, dt, done) {
  if (!m.prep) return false;
  const q = aPos(m);
  if (m.st === 'hurt' || m.frozen > 0 || (m.prep.k === 'howl' ? m.mute : m.maimed) || m.prep.got >= m.prep.need) {
    if (m.prep.fail) m.prep.fail();
    m.prep = null;
    m.prepT = 2.5;
    if (!m.M.big && m.st !== 'hurt') ((m.st = 'hurt'), (m.hf = 0), (m.t = 0.6));
    aText(q.x, q.y - m.M.h * q.s - 14, '打斷！', '#7fe0c0', true);
    return true;
  }
  m.prep.t -= dt;
  if (m.prep.t <= 0) {
    const k = m.prep.k;
    m.prep = null;
    done(k);
  }
  return true;
}
/* 不疊加規則：玩家現在是不是被剝奪操作（黏住、被抓、手麻、閃白、孢子霧） */
const xDeprived = () => !!(A.rootT > 0 || A.grab || A.stunT > 0 || A.blindT > 0 || A.sporeT > 0);
/* 「蓄力」有哪幾種：on＝這隻怪現在是不是在蓄這一種｜off＝怎麼打斷（沒寫＝強光打不斷）。
   要加新的蓄力招式：在這裡加一行，「不疊加規則」和配電箱的強光就會自動認得它 */
const X_WIND = [
  { on: m => !!m.hv, off: m => (m.hv = null) }, // 蓄力重擊（要害上有自己的圈和進度）
  { on: m => !!m.prep, off: m => (m.prep = null), frac: m => m.prep.got / m.prep.need }, // 瞄準、丟東西、嚎叫、吹哨
  { on: m => !!m.lance, off: m => (m.lance = null) }, // 蟲群集結
  { on: m => !!m.M.tanker && m.st === 'windup' }, // 油罐蓄力噴火（噴嘴上有自己的進度）
  { on: m => m.st === 'b_wind', frac: m => m.poise }, // 巨口蓄力重砸
  { on: m => m.st === 'c_wind', frac: m => m.poise / 0.2 }, // 巨怪蓄力衝鋒
];
const xWinding = m => m.st !== 'dead' && X_WIND.some(w => w.on(m));
/* 這隻怪現在的打斷進度（0–1）；沒有在蓄力、或那種蓄力有自己的畫法＝null */
const xBreakFrac = m => {
  const w = m.st !== 'dead' && X_WIND.find(w => w.frac && w.on(m));
  return w ? clamp(w.frac(m), 0, 1) : null;
};
const xCancelWind = m => X_WIND.forEach(w => w.off && w.on(m) && w.off(m));
/* 有沒有怪正在蓄力、要你在時限內回應 */
const xChecking = () => A.mons.some(xWinding);
/* 有怪在蓄力時，新來的剝奪效果只剩一小段 */
const xSoft = () => (xChecking() ? AR.fair.softMul : 1);
function xPrepStart(m, k, wind, text) {
  if (xDeprived()) return void (m.prepT = 1); // 你現在沒辦法回應：晚一點再來
  const q = aPos(m);
  m.prep = { k, t: wind, t0: wind, got: 0, need: m.maxHp * AR.fair.prepBreak }; // got／need＝打斷的進度（蓄力時受到的傷害）
  aText(q.x, q.y - m.M.h * q.s - 14, text, '#ffd24a', true);
  sfxAtA(m, 'alert');
}
/* 感染的士兵：帶的子彈和手榴彈有數量，用完就走過來打人 */
function xSoldier(m, dt) {
  const S = m.M.sol,
    V = xTier(m);
  if (m.shots === undefined) ((m.shots = V.shots || 0), (m.nades = V.nades || 0));
  if (
    xPrep(m, dt, k => {
      if (k === 'nade') return aLaunch(m, 'nade');
      aPlayerHurt(S.aimDmg, 'soldier');
      A.fx.push({ kind: 'flash', x: 240, y: 135, r: 300, t: 0, life: 0.12 });
      aText(240, 170, '被射中了！', '#ff8070', true);
      sfx.shot();
    })
  )
    return;
  if (m.st !== 'walk' || m.maimed || m.away) return;
  const near = m.z >= S.aimZ,
    k = !near && m.nades > 0 ? 'nade' : m.shots > 0 && (near || m.nades <= 0) ? 'aim' : null;
  if (!k) return; // 沒有可以用的了：照一般的怪走過來
  m.prepT = (m.prepT === undefined ? 2 : m.prepT) - dt;
  if (m.prepT > 0) return;
  m.prepT = k === 'aim' ? S.aimEvery : S.nadeEvery;
  if (k === 'aim') m.shots--;
  else m.nades--;
  xPrepStart(
    m,
    k,
    k === 'aim' ? S.aimWind : S.nadeWind,
    k === 'aim' ? '舉槍了 — 打斷牠！（剩 ' + m.shots + ' 發）' : '要丟手榴彈了',
  );
}
/* 防暴警察：3 級起在遠處丟閃光彈 */
function xRiot(m, dt) {
  const R = m.M.riot;
  if (xPrep(m, dt, () => aLaunch(m, 'flashbang'))) return;
  if (!xTv(m, 'bang') || m.st !== 'walk' || m.maimed || m.z >= R.bangZ) return;
  m.prepT = (m.prepT === undefined ? 2.5 : m.prepT) - dt;
  if (m.prepT > 0) return;
  m.prepT = R.bangEvery;
  xPrepStart(m, 'bang', R.bangWind, '要丟閃光彈了 — 打斷牠，或把它打下來');
}
/* 嚎叫者：停在遠處，嚎叫讓附近的怪變快、出手變密 */
/* 膨脹者背上的膿包：畫面上的位置與大小 */
function xPus(m) {
  const q = aPos(m),
    s = q.s;
  return { x: q.x + (q.flip ? -1 : 1) * m.M.hw * s * 0.8, y: q.y - m.M.h * s * 0.66, r: Math.max(4, m.M.pus.r * s) };
}
/* 膨脹者：每隔幾秒膿包鼓起來一下，這時打中它可以安全地打死牠（不爆炸）；用別的方式打死牠照樣會炸 */
function xBloat(m, dt) {
  const P = m.M.pus;
  if (m.st === 'dead' || m.st === 'enter') return;
  if (m.pus > 0) return void (m.pus -= dt);
  m.pusT = (m.pusT === undefined ? rand(1.5, 3) : m.pusT) - dt;
  if (m.pusT <= 0 && m.z >= P.z[0] && m.z <= P.z[1]) {
    m.pus = P.dur;
    m.pusT = rand(P.every[0], P.every[1]);
    if (!A.pusSaid) ((A.pusSaid = true), aText(xPus(m).x, xPus(m).y - 16, '膿包鼓起來了 — 打它就不會爆炸', '#d8e060', true));
  }
}
/* 列車長：平常躲在車門後；探出來吹哨（叫下一節車廂）或拉緊急煞車時才打得痛，也可以打斷 */
function xConductor(m, dt) {
  const C = m.M.conductor,
    say = (s, c) => aSay(m, s, c || '#ffe060', true);
  if (
    xPrep(m, dt, k => {
      const q = aPos(m);
      if (k === 'whistle') {
        for (let i = 0; i < C.pack.n; i++)
          A.queue.push({ t: A.waveT + 0.5 + i * 0.25, at: i % 2 ? 'trainL' : 'trainR', k: aPick(C.pack.kinds), batched: true });
        A.queue.sort((a, b) => a.t - b.t);
        A.fx.push({ kind: 'pop', x: q.x, y: q.y - m.M.h * q.s * 0.85, r: 70, t: 0, life: 0.5, c: '#ffe060' });
        say('吹哨：下一節車廂進站');
        sfxAtA(m, 'alert');
      } else {
        // 緊急煞車：全場往前甩
        for (const o of aAlive()) if (o !== m && !o.M.part && !o.M.big) o.z = Math.min(AR.atkZ - 0.02, o.z + C.brake.lurch);
        A.shake = Math.max(A.shake, 2);
        A.stunT = Math.max(A.stunT || 0, C.brake.stun * xSoft());
        A.fireCd = Math.max(A.fireCd, C.brake.stun * xSoft());
        aPlayerHurt(C.brake.dmg, 'brake');
        say('緊急煞車！', '#ff8070');
        sfx.boom();
      }
    })
  )
    return;
  if (m.st !== 'walk') return;
  m.whT = (m.whT === undefined ? 3 : m.whT) - dt;
  m.brT = (m.brT === undefined ? C.brake.first : m.brT) - dt;
  m.shT = (m.shT === undefined ? 2 : m.shT) - dt;
  if (m.brT <= 0) {
    m.brT = C.brake.every;
    xPrepStart(m, 'brake', C.brake.wind, '牠要拉緊急煞車 — 打斷牠（或舉起來擋）');
    if (m.prep) m.prep.fail = () => say('煞車被你打斷了', '#7fe0c0');
  } else if (m.whT <= 0) {
    m.whT = C.whistle;
    xPrepStart(m, 'whistle', C.wind, '牠探出來吹哨 — 現在打得痛，打斷就少一節車廂');
    if (m.prep) m.prep.fail = () => say('哨子沒吹成：那一節不來了', '#7fe0c0');
  } else if (m.shT <= 0) {
    m.shT = C.shoot;
    aLaunch(m, 'punch'); // 丟剪票鉗：直直飛過來（可以打下來）
  }
}
function xHowler(m, dt) {
  const H = m.M.howl;
  if (
    xPrep(m, dt, () => {
      const q = aPos(m);
      let n = 0;
      for (const o of aAlive()) if (o !== m && !o.M.part && !o.M.big && xNear(o, m, H.ru, H.rz)) ((o.buffT = H.t), n++);
      A.fx.push({ kind: 'pop', x: q.x, y: q.y - m.M.h * q.s * 0.8, r: 110, t: 0, life: 0.6, c: '#ff5030' });
      aText(q.x, q.y - m.M.h * q.s - 16, n ? '嚎叫：附近 ' + n + ' 隻怪發狂了' : '嚎叫（附近沒有怪）', '#ff8070', true);
      sfx.scream();
    })
  )
    return;
  if (m.st !== 'walk' || m.mute || m.z < H.holdZ - 0.03) return;
  m.prepT = (m.prepT === undefined ? 2 : m.prepT) - dt;
  if (m.prepT > 0) return;
  m.prepT = H.every;
  xPrepStart(m, 'howl', H.wind, '要嚎叫了 — 打斷牠！');
}
/* 4 級的油人：縮成一球滾過來。被打出硬直、擊退、結冰、夾住就停下來 */
function xRoll(m, dt) {
  const R = m.M.roll,
    q = aPos(m);
  if (m.rolling) {
    if (m.st === 'hurt' || m.frozen > 0 || m.rootT > 0 || m.vz < -0.2) {
      m.rolling = false;
      m.spd0 /= R.spd;
      m.rollT = 4;
      return void aText(q.x, q.y - m.M.h * q.s - 12, '滾不動了', '#7fe0c0', true);
    }
    if (m.z >= AR.atkZ - 0.04) {
      aPlayerHurt(R.hurt, 'oilman'); // 滾到你面前炸開
      aText(240, 160, '油人滾到你面前炸開！', '#ff6a1e', true);
      m.ablaze = Math.max(m.ablaze || 0, 0.5);
      aKill(m, { w: 'fire', gib: true });
    }
    return;
  }
  if (xPrep(m, dt, () => ((m.rolling = true), (m.spd0 *= R.spd)))) return;
  if (m.ablaze > 0 || m.st !== 'walk' || m.z < R.from) return;
  m.rollT = (m.rollT === undefined ? 1 : m.rollT) - dt;
  if (m.rollT <= 0) xPrepStart(m, 'roll', R.wind, '縮起來了 — 要滾過來了！');
}
/* 蟲巢的新招（接在 aNest 後面）：產卵、怕強光、孢子雲、蟲群集結衝撞 */
/* 蟲巢後兩個階段（探頭、飛蟲）的行為。回傳 true＝這一幀牠在蓄力或出招，其他招式先不要動 */
function xNestStage(m, dt, q, say) {
  const N = AR.nest,
    ph = m.ph || 0,
    burst = n => aDebris(q.x, q.y - m.M.h * q.s * 0.6, n, aProj(m.u, m.z).y, ['#6a5a30', '#a89a60', '#3a5a20', '#d8d0a0']);
  if (ph >= 1 && !m.headOut) ((m.headOut = true), burst(18), say('繭裂開了 — 成蟲的頭鑽出來了', '#ff8070'), sfx.breach());
  if (ph >= 2 && !m.fly) {
    m.fly = { t: 0, wp: { u: m.u, z: m.z } };
    m.hideSprite = true; // 繭不畫了：牠現在是一隻飛蟲（畫法在 X_MARKS）
    m.prep = null;
    m.sweep = null;
    burst(40);
    A.shake = Math.max(A.shake, 1.4);
    say('破繭而出！', '#ff5040');
    sfx.scream();
  }
  // 橫掃的酸液正在掃過畫面
  if (m.sweep) {
    const S = m.sweep;
    S.t += dt;
    if (!S.hit && S.t >= N.head.sweep * 0.5) {
      S.hit = true; // 掃到你面前
      aPlayerHurt(N.head.dmg, 'nestacid');
      A.acid = Math.max(A.acid, N.head.blind);
      sfx.spit();
    }
    if (S.t >= N.head.sweep) m.sweep = null;
    return true;
  }
  // 突刺：衝到你面前刺一下，再退回去
  if (m.lunge) {
    const L = m.lunge;
    L.t += dt;
    m.z = lerp(L.z0, AR.atkZ - 0.04, clamp(L.t / N.fly.lungeT, 0, 1));
    if (L.t >= N.fly.lungeT) {
      aPlayerHurt(N.fly.lungeDmg, 'sting');
      A.shake = Math.max(A.shake, 1);
      m.lunge = null;
      m.fly.wp = { u: rand(-N.fly.u, N.fly.u), z: N.fly.z[0] };
      m.fly.t = 1.2;
    }
    return true;
  }
  // 蓄力中（打夠就打斷）。打斷飛蟲的蓄力：牠被打得往後退
  if (
    xPrep(m, dt, k => {
      if (k === 'sweep') m.sweep = { t: 0, dir: Math.random() < 0.5 ? 1 : -1, hit: false };
      else if (k === 'lunge') m.lunge = { t: 0, z0: m.z };
      else
        for (let i = 0; i < N.fly.spit; i++) {
          aLaunch(m, 'acid'); // 一顆接一顆吐，都打得下來
          const pr = A.projs[A.projs.length - 1];
          pr.t = -i * N.fly.spitGap;
          pr.by = 'nestacid';
        }
    })
  )
    return true;
  const start = (k, C, text) => {
    xPrepStart(m, k, C.wind, text);
    if (m.prep) m.prep.need = m.maxHp * C.break; // 牠的血很多：打斷的門檻另外算
    return !!m.prep; // false＝你現在沒辦法回應（被黏住、看不見…），這一招先不出，等一下再來
  };
  if (m.fly) {
    // 飛蟲：飄忽地換位置
    const F = N.fly;
    m.fly.t -= dt;
    if (m.fly.t <= 0) ((m.fly.t = rand(F.move[0], F.move[1])), (m.fly.wp = { u: rand(-F.u, F.u), z: rand(F.z[0], F.z[1]) }));
    m.u += (m.fly.wp.u - m.u) * Math.min(1, dt * 2.4) + Math.sin(A.t * 5.3) * dt * 0.12;
    m.z += (m.fly.wp.z - m.z) * Math.min(1, dt * 2);
    // 到處產卵
    m.eggT = (m.eggT === undefined ? 1 : m.eggT) - dt;
    if (m.eggT <= 0 && A.props.filter(p => p.P.egg && !p.dead).length < F.eggMax) {
      m.eggT = F.eggEvery;
      const p = aMkProp('egg', clamp(m.u + rand(-0.2, 0.2), -0.85, 0.85), clamp(m.z + rand(0.05, 0.2), 0.25, 0.75));
      p.hatch = N.egg.hatch;
      A.props.push(p);
    }
    m.atkT = (m.atkT === undefined || m.atkK === undefined ? F.atk.first : m.atkT) - dt;
    if (m.atkK === undefined) m.atkK = 0;
    if (m.atkT <= 0) {
      m.atkT = F.atk.every;
      m.atkK++;
      if (
        !(m.atkK % 2
          ? start('spit', F.atk, '要吐酸液了 — 打斷牠，或一顆一顆打下來')
          : start('lunge', F.atk, '要衝過來了 — 打斷牠！'))
      )
        ((m.atkT = 1), m.atkK--);
    }
    return false;
  }
  if (m.headOut) {
    m.sweepT = (m.sweepT === undefined ? N.head.first : m.sweepT) - dt;
    if (m.sweepT <= 0 && !m.lance) m.sweepT = start('sweep', N.head, '要噴酸液了 — 打牠的頭打斷！') ? N.head.every : 1;
  }
  return false;
}
function xNest(m, dt) {
  const N = AR.nest,
    q = aPos(m),
    cx = q.x,
    cy = q.y - m.M.h * q.s * 0.55,
    orb = A.projs.filter(p => p.orbit && !p.dead),
    say = (s, c) => aText(q.x, q.y - m.M.h * q.s - 14, s, c || '#ffd24a', true);
  if (xNestStage(m, dt, q, say)) return;
  if (m.fly) {
    // 飛蟲階段：卵照樣會孵，但不再用繭的招式（孢子、蟲群）
    for (const p of A.props)
      if (p.P.egg && !p.dead && (p.hatch -= dt) <= 0) {
        p.dead = true;
        const e = aProj(p.u, p.z);
        aDebris(e.x, e.y - 6, 10, e.y, ['#d8d0a0', '#8a7a40', '#3a5a20']);
        for (let i = 0; i < N.egg.bugs && orb.length + i < N.max; i++) {
          aNestBug(m, q, cx, cy);
          const b = A.projs[A.projs.length - 1];
          b.x = e.x;
          b.y = e.y - 8;
        }
      }
    return;
  }
  if (A.lightT > 0 && !(m.scatterT > 0)) ((m.scatterT = N.scatter), say('強光！飛蟲散開了 — 打本體', '#7fe0c0'));
  m.scatterT = Math.max(0, (m.scatterT || 0) - dt);
  // 產卵
  const eggs = A.props.filter(p => p.P.egg && !p.dead).length;
  m.eggT = (m.eggT === undefined ? N.egg.first : m.eggT) - dt;
  if ((m.eggT <= 0 || m.eggBurst > 0) && eggs < N.egg.max + (m.eggBurst || 0)) {
    m.eggT = N.egg.every;
    m.eggBurst = Math.max(0, (m.eggBurst || 0) - 1);
    const p = aMkProp('egg', rand(-0.8, 0.8), rand(0.3, 0.72));
    p.hatch = N.egg.hatch;
    A.props.push(p);
    if (!m.eggSaid) ((m.eggSaid = true), say('產卵了 — 打破或燒掉，不然會孵出更多飛蟲'));
  }
  for (const p of A.props)
    if (p.P.egg && !p.dead && (p.hatch -= dt) <= 0) {
      p.dead = true; // 孵出來了
      const e = aProj(p.u, p.z);
      aDebris(e.x, e.y - 6, 10, e.y, ['#d8d0a0', '#8a7a40', '#3a5a20']);
      for (let i = 0; i < N.egg.bugs && orb.length + i < N.max; i++) {
        aNestBug(m, q, cx, cy);
        const b = A.projs[A.projs.length - 1];
        b.x = e.x;
        b.y = e.y - 8;
      }
    }
  // 孢子雲
  m.sporeT = (m.sporeT === undefined ? N.spore.first : m.sporeT) - dt;
  if (m.sporeT <= 0 && !m.lance && !xChecking()) {
    m.sporeT = N.spore.every;
    aLaunch(m, 'spore');
    say('孢子雲 — 打散它', '#b8e890');
  }
  // 蟲群集結衝撞
  if (m.lance) {
    m.lance.t -= dt;
    if (orb.length < m.lance.n0 / 2 || m.scatterT > 0) {
      m.lance = null;
      m.lanceT = N.lance.every * 0.6;
      return void say('打散了！', '#7fe0c0');
    }
    if (m.lance.t <= 0) {
      for (const b of orb) b.dead = true;
      aLaunch(m, 'swarm');
      const pr = A.projs[A.projs.length - 1];
      pr.hp = orb.length * 1.5; // 飛蟲越多越難打掉
      pr.dmg = N.lance.dmg;
      m.lance = null;
      m.lanceT = N.lance.every;
    }
    return;
  }
  m.lanceT = (m.lanceT === undefined ? N.lance.first : m.lanceT) - dt;
  if (m.lanceT <= 0 && orb.length >= N.lance.need && !(m.scatterT > 0)) {
    if (xDeprived()) return void (m.lanceT = 1.5);
    m.lance = { t: N.lance.wind, n0: orb.length };
    say('蟲群集結 — 把牠們打散！', '#ff8070');
    sfxAtA(m, 'alert');
  }
}
/* 油罐的行為（A_AI.tanker）：在遠處甩油、甩火，走到近處噴火，再退回去 */
function xTanker(m, dt) {
  if (m.st === 'enter') return false; // 進場用一般的走法
  const T = m.M.tanker,
    q = aPos(m),
    rate = (m.ablaze > 0 ? T.hurry : 1) * (1 + (m.ph || 0) * 0.15),
    say = (s, c) => aText(q.x, q.y - m.M.h * q.s - 14, s, c || '#ffd24a', true);
  if (m.chunk > 0) {
    const c = m.chunk; // 閥門爆掉扣的那一大段血（照樣受階段門檻限制）
    m.chunk = 0;
    aHit(m, c, { w: 'valve', raw: true, pure: true });
    if (m.st === 'dead') return;
  }
  if (m.leak && (m.trailZ === undefined || Math.abs(m.z - m.trailZ) >= T.trail)) {
    m.trailZ = m.z; // 一路走一路漏：地上拖出一條油跡
    A.oils.push({ u: m.u + rand(-0.03, 0.03), z: Math.max(0.05, m.z - 0.02), t: AR.oilLife });
  }
  // 開著的閥門過一陣子會自己合上（合上就不漏油、點不著了，要再打開）
  for (let i = 0; i < (m.valve || []).length; i++)
    if (m.valve[i] < 0 && (m.valve[i] += dt) >= 0) {
      m.valve[i] = 0;
      m.leak = Math.max(0, (m.leak || 0) - 1);
      say('閥門合上了', '#9ab');
    }
  const fire = 1 + (m.leak || 0) * T.openFire; // 閥門開得越多，牠的火越猛
  m.anim += dt * 0.7 * rate;
  if (m.st === 'hurt') {
    m.t -= dt;
    if (m.t <= 0) m.st = 'walk';
    return;
  }
  if (m.st === 'windup') {
    // 蓄力噴火：頭上的火變大。打頭打斷
    m.t -= dt * rate * (xWetAt(m.u) ? T.wetWind : 1); // 被灑水淋著：蓄力變慢，你有更多時間打斷
    if ((m.flGot || 0) >= m.maxHp * T.flame.need) {
      m.st = 'hurt';
      m.hf = 0;
      m.t = T.flame.stagger;
      m.goal = 'far';
      m.step = 0;
      m.actT = T.toss.first;
      say('打斷了 — 趁現在打閥門！', '#7fe0c0');
      sfx.stagger();
    } else if (m.t <= 0) {
      m.st = 'attack';
      m.goal = 'far'; // 噴完就退回去（中途被打到硬直也一樣）
      const got = clamp((m.flGot || 0) / (m.maxHp * T.flame.need), 0, 1);
      m.t = T.flame.dur * (1 - T.flame.cut * got); // 沒打斷但有打中噴嘴：噴的時間變短
      if (got > 0.25) say('噴火被你打短了', '#7fe0c0');
      m.tick = T.flame.every * 0.4;
      sfx.boom();
    }
    return;
  }
  if (m.st === 'attack') {
    // 噴火：燒你，也點燃牠前方地上的油
    m.t -= dt;
    m.tick -= dt;
    A.shake = Math.max(A.shake, 0.3);
    for (const o of A.oils) if (o.z > m.z + 0.04) o.lit = true;
    if (m.tick <= 0) {
      m.tick = T.flame.every / fire;
      aPlayerHurt(T.flame.dmg + (A.oiled > 0 ? T.oiled.dmg : 0), 'flame');
      if (A.oiled > 0) ((A.oiled = 0), aText(240, 170, '身上的油燒起來了！', '#ff6a1e', true));
    }
    if (m.t <= 0) ((m.st = 'walk'), (m.goal = 'far'), (m.step = 0), (m.actT = T.toss.rest));
    return;
  }
  // 走向目前要去的位置（遠或近）
  const gz = m.goal === 'near' ? T.nearZ : T.farZ,
    sp = m.M.spd * (m.spd0 || 1) * (m.goal === 'near' ? T.rush : 3.5) * rate * dt;
  m.u += clamp((m.tu || 0) - m.u, -dt * 0.1, dt * 0.1);
  if (Math.abs(m.z - gz) > 0.012) {
    m.z += clamp(gz - m.z, -sp, sp);
    return;
  }
  if (m.goal === 'near') {
    if (xDeprived()) return; // 你現在沒辦法回應：先不噴
    m.st = 'windup';
    m.t = T.flame.wind;
    m.flGot = 0;
    say('要噴火了 — 集火肚子正中的噴嘴！', '#ff8070');
    sfxAtA(m, 'alert');
    return;
  }
  if (m.vol > 0) {
    // 火雨：一顆接一顆往空中吐，慢慢落下來、越近越大；每顆一槍就掉
    m.volT -= dt;
    if (m.volT <= 0) {
      const V = T.volley;
      aLaunch(m, 'ember');
      const pr = A.projs[A.projs.length - 1];
      pr.dur = V.dur;
      pr.arc = V.arc;
      pr.hp = 1;
      pr.dmg = V.dmg;
      pr.x1 = 240 + rand(-V.spread, V.spread);
      if (xWetAt(m.u)) pr.dud = true;
      m.vol--;
      m.volT = V.gap;
    }
    return;
  }
  m.actT = (m.actT === undefined ? T.toss.first : m.actT) - dt * rate;
  if (m.actT > 0) return;
  m.step = m.step || 0;
  if (m.step === 0) {
    const grab = aAlive().find(o => o.M.oil && !(o.ablaze > 0) && !o.rolling && xNear(o, m, 0.34, 0.26));
    if (grab) {
      grab.st = 'dead'; // 旁邊有油人：抓起來丟向你（很難打下來，砸中很痛）
      grab.t = 9;
      grab.gone = true;
      aLaunch(m, 'oilthrow');
      say('抓起油人丟過來了！', '#ff8070');
    } else {
      aLaunch(m, 'oil');
      say('甩油 — 打下來！');
    }
    m.actT = T.toss.gap;
  } else if (m.step === 1) {
    m.vol = T.volley.n + (m.leak || 0);
    m.volT = 0;
    say(xWetAt(m.u) ? '火雨 — 但被水澆濕了，只是砸下來' : '火雨 — 一顆一顆打下來！', xWetAt(m.u) ? '#9ad8ff' : '#ff8070');
    m.actT = T.toss.rest + T.volley.n * T.volley.gap;
  } else m.goal = 'near';
  m.step++;
}
/* 你被打到的時候：有些怪有額外效果（防暴警察的電擊棒） */
function xOnHurt() {
  const m = A.hitBy;
  A.hitBy = null;
  const b = m && m.st !== 'dead' && xTv(m, 'baton');
  if (!b) return;
  const bt = b * xSoft();
  A.stunT = bt;
  A.fireCd = Math.max(A.fireCd, bt);
  A.hold = false;
  aText(240, 150, '被電擊棒打中 — 手麻了，暫時開不了槍', '#9ad8ff', true);
}
/* 這個橫向位置現在是不是濕的（灑水中） */
const xWetAt = u => (A.wets || []).some(w => Math.abs(u - w.u) <= w.r);
/* 外面的爆炸把幾隻油人炸進房間中間（3 級起的加油站，每一波一次） */
function xBurst() {
  const B = AR.monsters.oilman.burst;
  if (A.enc.special !== 'oilman' || (A.enc.tier || 0) < 3 || A.burstWave === A.wave || A.waveT < B.at || A.phase !== 'wave')
    return;
  if ((A.enc.waves[A.wave] || {}).boss) return;
  A.burstWave = A.wave;
  A.banner = '外面的油罐車爆炸了！';
  A.bannerSub = '幾隻油人被炸進來了';
  A.bannerT = 1.8;
  A.shake = Math.max(A.shake, 1.8);
  sfx.boom();
  A.fx.push({ kind: 'flash', x: 240, y: 135, r: 300, t: 0, life: 0.25 });
  for (let i = 0; i < B.n; i++) {
    const m = aSpawn('oilman', 'door');
    m.elite = null;
    m.ein = null;
    m.u = m.tu = rand(-0.75, 0.75);
    m.z = rand(B.z[0], B.z[1]);
    m.st = 'hurt';
    m.hf = 0;
    m.t = B.stun + i * 0.2;
    const q = aProj(m.u, m.z);
    aDebris(q.x, q.y - 30, 14, q.y, ['#5a4a3a', '#ff6a1e', '#2a2620']);
  }
}
/* 有自己效果的飛行物打到你。回傳 true＝已經處理 */
/* 飛行物的外型（資料的 shape）。回傳 true＝已經畫了 */
function xProjShape(pr, pp, r) {
  const P = AR.projectiles[pr.kind],
    C = P.col || ['#0b0a10', '#5a4a40', '#7a6a58'],
    x = pp.x,
    y = pp.y,
    disc = (rr, c) => ((ax.fillStyle = c), ax.beginPath(), ax.arc(x, y, rr, 0, 6.28), ax.fill());
  if (!P.shape || P.shape === 'chunk') return false;
  if (P.shape === 'blob') {
    disc(r + 1, C[0]);
    disc(r, C[1]);
    ar(ax, x - r * 0.5, y - r * 0.6, r * 0.6, r * 0.35, C[2]);
    ar(ax, x - 1, y + r, 2, 2 + ((A.t * 20) % 4), C[1]); // 往下滴
  } else if (P.shape === 'fire') {
    for (let i = 3; i > 0; i--)
      ar(ax, x - r * 0.4 + Math.sin(A.t * 30 + i) * 2, y - r - i * r * 0.5, r * 0.8, r * 0.5, i % 2 ? C[1] : C[2]); // 往上竄的火舌
    disc(r + 1, C[0]);
    disc(r, C[1]);
    disc(r * 0.55, C[2]);
  } else if (P.shape === 'wisp') {
    ax.globalAlpha = 0.5;
    disc(r * 1.5, C[1]);
    ax.globalAlpha = 1;
    disc(r, C[2]);
    ar(ax, x - r * 0.5, y - r * 0.3, r * 0.3, r * 0.4, C[0]); // 兩個眼窩
    ar(ax, x + r * 0.2, y - r * 0.3, r * 0.3, r * 0.4, C[0]);
  } else if (P.shape === 'nade') {
    disc(r + 1, C[0]);
    disc(r, C[1]);
    ar(ax, x - r * 0.3, y - r * 1.5, r * 0.6, r * 0.6, C[0]);
    if (Math.sin(pp.k * pp.k * 50) > 0) ar(ax, x - 1, y - 1, 2, 2, '#ff3030');
  } else if (P.shape === 'blade') {
    ax.save();
    ax.translate(x, y);
    ax.rotate(pr.rot + pr.t * 14);
    ax.fillStyle = C[0];
    ax.fillRect(-r - 1, -r * 0.35 - 1, r * 2 + 2, r * 0.7 + 2);
    ax.fillStyle = C[1];
    ax.fillRect(-r, -r * 0.35, r * 2, r * 0.7);
    ax.fillStyle = C[2];
    ax.fillRect(-r, -r * 0.35, r * 2, 1);
    ax.restore();
  } else if (P.shape === 'boulder') {
    disc(r + 1, C[0]);
    disc(r, C[1]);
    const a = pr.t * 9; // 滾動：亮面繞著轉
    ar(ax, x + Math.cos(a) * r * 0.5 - 1, y + Math.sin(a) * r * 0.5 - 1, r * 0.5, r * 0.4, C[2]);
    ar(ax, x - Math.cos(a) * r * 0.4, y - Math.sin(a) * r * 0.4, r * 0.3, r * 0.3, C[0]);
  } else if (P.shape === 'cloud') {
    ax.globalAlpha = 0.75; // 孢子雲：幾團疊在一起、慢慢翻滾
    for (let i = 0; i < 5; i++) {
      const a = A.t * 1.5 + i * 1.26;
      ax.fillStyle = i % 2 ? C[1] : C[0];
      ax.beginPath();
      ax.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a * 1.3) * r * 0.35, r * 0.7, 0, 6.28);
      ax.fill();
    }
    ax.globalAlpha = 1;
    for (let i = 0; i < 6; i++)
      ar(ax, x + Math.cos(i * 2.2 + A.t * 3) * r * 0.8, y + Math.sin(i * 1.7 + A.t * 2) * r * 0.6, 2, 2, C[2]);
  } else if (P.shape === 'swarm') {
    for (let i = 0; i < 16; i++) {
      // 一整群飛蟲擠成一顆球
      const a = i * 0.9 + A.t * 9,
        rr = r * (0.3 + ((i * 37) % 10) / 14),
        bx = x + Math.cos(a) * rr,
        by = y + Math.sin(a * 1.3) * rr;
      ar(ax, bx - 2, by - 1, 4, 3, C[0]);
      ar(ax, bx - 1, by, 2, 1, C[1]);
      if (i % 3 === 0) ar(ax, bx, by, 1, 1, C[2]);
    }
  } else if (P.shape === 'oilman') {
    disc(r + 1, C[0]); // 被丟過來的油人：一大團黑的，兩顆紅眼，頭上的火苗
    disc(r, C[1]);
    ar(ax, x - r * 0.45, y - r * 0.3, r * 0.25, r * 0.25, '#ff3030');
    ar(ax, x + r * 0.2, y - r * 0.3, r * 0.25, r * 0.25, '#ff3030');
    ar(ax, x - r * 0.3, y + r * 0.2, r * 0.6, r * 0.15, C[2]);
    ar(ax, x - 1, y - r - 4, 3, 5, '#ff6a1e');
  } else return false;
  return true;
}
function xProjHit(pr) {
  if (pr.kind === 'spore') {
    A.sporeT = AR.nest.spore.fog * xSoft(); // 孢子雲：扣一點血，畫面被綠霧遮住
    aPlayerHurt(AR.nest.spore.hurt, 'spore');
    aText(240, 150, '吸到孢子 — 看不清楚', '#b8e890', true);
    return true;
  }
  if (pr.kind === 'flashbang') {
    A.blindT = AR.monsters.riot.riot.blind * xSoft(); // 閃光彈：畫面全白，慢慢恢復
    aText(240, 150, '閃光彈！', '#ffffff', true);
    sfx.boom();
    return true;
  }
  if (pr.kind === 'oilthrow') {
    aPlayerHurt(pr.dmg, 'oilman'); // 被丟過來的油人砸中：炸開，並潑你一身油
    A.oiled = AR.monsters.tanker.tanker.oiled.t;
    A.fx.push({ kind: 'boom', x: 240, y: 230, r: 140, t: 0, life: 0.4 });
    A.shake = Math.max(A.shake, 1.4);
    aText(240, 160, '被油人砸中！身上都是油', '#ff6a1e', true);
    sfx.boom();
    return true;
  }
  if (pr.kind === 'nade') {
    aPlayerHurt(pr.dmg, 'soldier'); // 手榴彈在你腳邊炸開
    A.fx.push({ kind: 'boom', x: 240, y: 230, r: 120, t: 0, life: 0.35 });
    A.shake = Math.max(A.shake, 1.2);
    sfx.boom();
    return true;
  }
  if (pr.kind === 'ember') {
    const O = AR.monsters.tanker.tanker.oiled,
      wet = A.oiled > 0;
    if (pr.dud) return (aPlayerHurt(0.5, 'ember'), aText(240, 170, '火被水澆熄了，只是被砸到', '#9ad8ff', true), true); // 從淋濕的地方丟出來的：點不著
    A.oiled = 0;
    aPlayerHurt(pr.dmg + (wet ? O.dmg : 0), 'ember');
    if (wet) aText(240, 170, '身上的油燒起來了！', '#ff6a1e', true);
    sfx.boom();
    return true;
  }
  if (pr.kind !== 'oil') return false;
  A.oiled = AR.monsters.tanker.tanker.oiled.t;
  aText(240, 150, '被潑了一身油 — 附近有火就會燒到你！', '#ffd24a', true);
  sfx.spit();
  return true;
}
/* 身上有油：附近（夠近的地方）有火、或著火的怪貼過來，你就燒起來 */
function xOiled(dt) {
  if (!(A.oiled > 0)) return;
  const O = AR.monsters.tanker.tanker.oiled;
  A.oiled -= dt;
  if (A.fires.some(f => !f.acid && f.z >= O.fireZ) || aAlive().some(m => m.ablaze > 0 && m.z >= O.fireZ + 0.15)) {
    A.oiled = 0;
    aPlayerHurt(O.dmg, 'burn');
    aText(240, 170, '身上的油燒起來了！', '#ff6a1e', true);
    sfx.boom();
  }
}
/* 血條上的說明（油罐、列車長） */
function xBossNote(m) {
  if (m.M.tanker) {
    const n = (m.valve || []).filter(v => v < 0).length;
    return (
      '油罐 — ' +
      (m.st === 'windup'
        ? '要噴火了：集火肚子正中的噴嘴（要夠強的火力）'
        : m.ablaze > 0
          ? '燒起來了！牠的動作變快'
          : n
            ? '漏油了：把地上的油點起來燒牠（閥門 ' + n + '/4）'
            : '身體打不穿：瞄準肚子上發亮的閥門')
    );
  }
  return m.M.name + (m.prep ? ' — 探出來了：現在打得痛，打夠就打斷' : ' — 躲在車門後：等牠探出來吹哨或拉煞車再打');
}
/* 怪走完這一步之後：被夾住／釘住的不能前進；誘餌把還沒走過它的怪留在它旁邊 */
function xMoved(m, z0, u0, dt) {
  if (m.M.conductor) m.z = Math.min(m.z, m.M.conductor.holdZ); // 列車長不靠近
  if (m.prep) ((m.z = Math.min(m.z, z0)), (m.u = u0)); // 在準備出手：站著不動
  if (m.M.howl) m.z = Math.min(m.z, m.M.howl.holdZ); // 嚎叫者不靠近
  if (m.rootT > 0) {
    m.rootT -= dt;
    m.z = Math.min(m.z, z0);
    m.u = u0;
    return;
  }
  const d = A.gadgets.find(g => g.k === 'decoy');
  if (
    !d ||
    xBig(m) ||
    m.M.thief ||
    m.M.necro ||
    z0 > d.z + 0.02 ||
    ['enter', 'leap', 'drop', 'cfall', 'ceil', 'wallup', 'flee', 'retreat'].indexOf(m.st) >= 0
  )
    return;
  m.leapt = true; // 被吸引住了：不會撲人
  m.tu = clamp(d.u + ((m.id % 5) - 2) * 0.06, -0.95, 0.95);
  m.z = Math.min(m.z, d.z);
}
function xKill(m, o, p) {
  o = o || {};
  xTimedKill(m, p);
  const R = A.obj && A.obj.kind === 'rush' && !A.obj.done && !m.M.part ? A.obj : null;
  if (R) {
    R.kills++;
    if (R.kills % AR.goals.rush.ammoEvery === 0)
      aText(p.x, p.y - m.M.h * p.s - 34, aGiveAmmo() || '子彈都是滿的', '#9cff7a', true);
    if (R.kills >= R.need) aGoalDone('殺夠了 — 剩下的散了');
  }
  if (m.M.ice && m.ice > 0) {
    aFreezeAt(m.u, m.z, m.M.ice.shatter); // 還凍著就被殺：冰殼碎裂，旁邊的怪結冰
    aText(p.x, p.y - m.M.h * p.s - 22, '冰殼碎了 — 旁邊的怪結冰！', '#9ad8ff', true);
  }
  if (m.M.conductor) A.queue.length = 0; // 後面的車廂不來了
  if (m.M.conductor)
    for (const o2 of A.mons) if (o2 !== m && o2.st !== 'dead') aHit(o2, 9999, { w: 'boss', gib: true, raw: true }); // 列車長倒了，其他的跟著倒
  if (m.M.oil) A.oils.push({ u: m.u, z: m.z, t: AR.oilLife, lit: m.ablaze > 0 });
  if (m.M.oil && m.ablaze > 0) {
    const O = m.M.oil;
    aBoomAt(m.u, m.z, O.boom, 'oilman', m); // 著火的油人死在哪就炸在哪，並點燃附近的油
    for (const oi of A.oils) if (xNear(oi, m, O.boom.ru, O.boom.rz)) oi.lit = true;
    if (m.z >= O.reachZ && m.z < AR.atkZ - 0.14)
      (aPlayerHurt(O.reachHurt, 'oilman'), aText(240, 160, '被油人的爆炸波及！', '#ff6a1e', true)); // 夠近的話你也被波及
  }
  if (m.M.ammoDrop) aText(p.x, p.y - m.M.h * p.s - 22, aGiveAmmo() || '子彈都是滿的', '#9cff7a', true);
  if (m.M.pin) {
    A.drops.push({ u: m.u, z: Math.min(m.z, 0.86), t: m.M.pin.fuse, t0: m.M.pin.fuse });
    aText(p.x, p.y - m.M.h * p.s - 22, '手榴彈掉了！指著它按 E 撿走', '#ff8070', true);
  }
  // 血腥演出
  const G = AR.gore,
    green = G.green.indexOf(m.kind) >= 0;
  if (o.w === 'magnum' && o.crit && !m.M.part) {
    aDecalSplat(p.x, p.y, 30 * p.s, green, true); // 麥格農爆頭：後牆一大片
    aBlood(p.x, p.y - m.M.h * p.s * 0.9, 26, p.y, 2);
    xChunk(m, 'head', p.x, p.y - m.M.h * p.s * 0.92);
  }
  if (m.gib && m.z > G.screenZ && !m.M.part)
    for (let i = 0; i < G.screenN; i++)
      A.screenBlood.push({ x: rand(20, 460), y: rand(10, 150), r: rand(5, 16), t: 0, life: rand(2.5, 4.5), green });
}
/* 一塊飛出去的肢體：幾顆黏在一起的大顆粒，落地後留著 */
function xChunk(m, zone, hx, hy) {
  const fy = aProj(m.u, m.z).y,
    s = aProj(m.u, m.z).s,
    vx = rand(-110, 110),
    vy = rand(-230, -130),
    n = zone === 'head' ? 2 : 4,
    dx = zone === 'head' ? 0 : rand(-1, 1),
    cols = zone === 'head' ? ['#cfc4b4', '#8a2010'] : ['#a89c8c', '#cfc4b4', '#a89c8c', '#8a2010'];
  for (let i = 0; i < n; i++)
    A.parts.push({
      x: hx + dx * i * 3 * s,
      y: hy - (zone === 'head' ? 0 : i * 3 * s),
      vx,
      vy,
      g: 430,
      floorY: fy + rand(-2, 4),
      life: 9,
      t: 0,
      c: cols[i],
      s: Math.max(2, Math.round((zone === 'head' ? 5 : 3) * s)),
    });
  for (let i = 0; i < 10; i++)
    A.parts.push({
      x: hx,
      y: hy,
      vx: vx * rand(0.3, 1),
      vy: vy * rand(0.3, 1),
      g: 430,
      floorY: fy,
      life: 0.9,
      t: 0,
      c: '#b01020',
      s: 1,
    });
}
function xLimbOff(m, zone, hx, hy) {
  if (zone === 'arm' && xCarriesShield(m) && !m.noShield) aText(hx, hy - 26, '盾掉了！', '#7fe0c0', true);
  xChunk(m, zone, hx, hy);
}

/* ---------- 道具：誘餌、絆線地雷、捕獸夾 ---------- */
function xGadget(k) {
  if (A[k] <= 0 || A.phase !== 'wave') return;
  const g = aThrowAt();
  A[k]--;
  A.gadgets.push({ k, u: clamp(g.u, -0.95, 0.95), z: clamp(g.z, 0.12, 0.84), t: k === 'decoy' ? AR.decoy.t : 0, age: 0 });
  sfx.build();
  TL.ev('throw', { k, u: +g.u.toFixed(2), z: +g.z.toFixed(2) });
}
function xGadgets(dt) {
  for (let i = A.gadgets.length - 1; i >= 0; i--) {
    const g = A.gadgets[i];
    g.age += dt;
    if (g.k === 'decoy') {
      g.t -= dt;
      if (g.t <= 0) A.gadgets.splice(i, 1);
      continue;
    }
    if (g.age < AR.mine.arm) continue;
    const m = aAlive().find(x => !x.M.part && !x.away && x.st !== 'ceil' && x.st !== 'enter' && xNear(x, g, 0.11, 0.045));
    if (!m) continue;
    A.gadgets.splice(i, 1);
    if (g.k === 'mine') aBoomAt(g.u, g.z, AR.mine.boom, 'mine', null);
    else {
      const q = aPos(m),
        big = xBig(m);
      m.rootT = AR.trap.hold * (big ? AR.trap.bigMul : 1);
      aHit(m, AR.trap.dmg * aThrowMul(), { w: 'trap', zone: 'leg', raw: true, stun: 0.5 });
      if (m.st !== 'dead' && !big && !m.crippled)
        ((m.crippled = true), (m.noCrawl = true), (m.spd0 *= AR.trap.limp), (m.leapt = true), (m.charged = true));
      aText(q.x, q.y - m.M.h * q.s - 12, '夾住了！', '#7fe0c0', true);
      sfx.clang();
    }
  }
}

/* ---------- 場景機關：壁爐、瓦斯爐、衣櫃 ---------- */
/* 回傳 true＝這一下由機關自己處理（不扣耐久） */
function xPropHit(p, by) {
  const D = p.P.dev;
  if (!D) return false;
  if (D.uses && (p.used || 0) >= D.uses) return true; // 用完了
  if ((p.cd || 0) <= 0 && AR.weapons[by] && A.phase === 'wave') {
    p.cd = D.cd;
    p.used = (p.used || 0) + 1;
    const q = aProj(p.u, p.z);
    aText(q.x, q.y - p.P.h * q.ps - 14, X_DEV[D.kind](p, D, q), '#7fe0c0', true);
    TL.ev('device', { k: D.kind });
  }
  return true;
}
/* 場景機關的效果。回傳要顯示的那一句話 */
const X_DEV = {
  ember(p, D, q) {
    if (D.wall) for (let u = D.wall[0]; u <= D.wall[1] + 0.001; u += D.wall[2]) A.fires.push({ u, z: p.z + D.dz, t: D.fire });
    else A.fires.push({ u: p.u, z: p.z + D.dz, t: D.fire });
    aDebris(q.x, q.y - 10 * q.ps, 18, q.y, ['#ff6a1e', '#ffd85a', '#3a2a20']);
    sfx.boom();
    return D.wall ? '火牆！橫在門口前面' : '火星濺出來了';
  },
  sprinkler(p, D) {
    const inZone = o => Math.abs(o.u - p.u) <= D.zone; // zone＝只澆這麼寬的一區（很大＝整個房間）
    A.fires = A.fires.filter(f => !inZone(f));
    A.oils = A.oils.filter(o => !inZone(o));
    if (Math.abs(p.u) <= D.zone) ((A.oiled = 0), (A.acid = 0)); // 你站在中間：只有澆得到中間的才洗得到你
    (A.wets = A.wets || []).push({ u: p.u, r: D.zone, t: D.wetT });
    for (const m of aAlive()) if (!m.M.part && inZone(m)) ((m.wet = D.wet), (m.wetMul = D.freeze), (m.wetSlow = D.slow));
    sfx.spit();
    return D.zone > 2 ? '灑水：火滅了、油沖掉了，怪都淋濕了' : '這一區的火滅了（濕 ' + D.wetT + ' 秒，期間點不著）';
  },
  steam(p, D, q) {
    for (const m of aAlive())
      if (!m.M.part && !m.away && m.st !== 'ceil' && Math.abs(m.u - p.u) <= D.ru) {
        aHit(m, D.dmg * aThrowMulFor(m), { w: 'steam', raw: true, stun: D.stun });
        if (m.st !== 'dead' && !m.M.big) ((m.vz = -D.push), (m.tu = clamp(m.tu - Math.sign(p.u) * D.shove, -0.7, 0.7))); // 往後推，也往房間中間推
      }
    for (let i = 0; i < 40; i++)
      A.parts.push({
        x: q.x + rand(-60, 60),
        y: q.y - rand(0, 20),
        vx: rand(-30, 30),
        vy: rand(60, 200),
        g: -60,
        floorY: 999,
        life: rand(0.5, 1.1),
        t: 0,
        c: i % 2 ? '#e8f0f4' : '#b8c8d0',
        s: 3,
      });
    A.shake = Math.max(A.shake, 0.7);
    sfx.crack();
    return '蒸氣：這一排都被燙退了';
  },
  power(p, D) {
    A.lightT = D.light;
    p.darkAt = A.t + D.light;
    for (const m of aAlive())
      if (!m.M.part && m.st !== 'enter' && m.st !== 'ceil') {
        // 強光：全場暈住，正在蓄力的全部被打斷
        xCancelWind(m);
        if (m.M.big) continue;
        m.vz = -D.push;
        m.st = 'hurt';
        m.t = D.stun;
        m.hf = 0;
      }
    A.fx.push({ kind: 'flash', x: 240, y: 135, r: 300, t: 0, life: 0.4 });
    sfx.boom();
    return '強光！全場暈住、蓄力全斷 — 幾秒後會跳電';
  },
  alarm(p, D) {
    A.gadgets.push({ k: 'decoy', u: p.u, z: p.z + 0.02, t: D.t, age: 0, fixed: true });
    sfxAtA({ u: p.u, z: p.z }, 'alert');
    xTimedCall();
    return '警報響了：怪都往這邊走';
  },
};
function xPropDead(p, q) {
  if (p.P.gas) {
    A.gas = Object.assign({}, p.P.gas);
    A.banner = '煤氣外洩！';
    A.bannerSub = p.P.gas.t + ' 秒後整個房間會爆炸' + (A.ui.lights ? ' — 快轉到別的方向' : '');
    A.bannerT = 1.6;
    sfx.alert();
  }
  if (p.P.ambush && !p.out) xAmbush(p, true);
  if (p.P.egg && q) aText(q.x, q.y - 20, '卵破了', '#7fe0c0');
}
/* 衣櫃裡的東西出來了。early＝是你先把衣櫃打爛的：牠摔出來暈著，還掉一樣東西 */
function xAmbush(p, early) {
  const B = p.P.ambush,
    q = aProj(p.u, p.z);
  p.out = true;
  if ((A.enc.depth || 0) < B.from && !A.ui.lights) return;
  const m = aSpawn(B.kind, 'door');
  m.elite = null;
  m.u = m.tu = p.u;
  m.z = p.z + 0.04;
  m.ein = null;
  m.st = 'hurt';
  m.hf = 0;
  m.t = early ? B.stun : 0.4;
  aDebris(q.x, q.y - 20 * q.ps, 16, q.y, ['#4a3626', '#7a5a3c']);
  aText(q.x, q.y - 54 * q.ps, early ? '衣櫃裡躲著一隻 — 摔出來了' : '衣櫃裡有東西衝出來！', early ? '#7fe0c0' : '#ff8070', true);
  if (early) aLoot(q.x, q.y - 30 * q.ps);
  else sfx.breach();
}
/* 煤氣爆炸對一隻怪的傷害：kill＝一般的怪直接炸死；菁英和大型怪扣最大血量的一個比例；BOSS 照一般爆炸的算法 */
function xGasDmg(G, m) {
  if (m.M.phased || m.M.part) return G.dmg * aThrowMulFor(m);
  if (!G.kill) return G.dmg * aThrowMulFor(m);
  return m.elite || m.M.big || m.M.heavy || m.M.necro ? m.maxHp * G.big : m.maxHp * 10;
}
function xFixtures(dt) {
  A.wets = (A.wets || []).filter(w => (w.t -= dt) > 0);
  if (A.wets.length) A.fires = A.fires.filter(f => f.acid || !xWetAt(f.u)); // 濕的地方點不著火
  A.blindT = Math.max(0, (A.blindT || 0) - dt);
  A.sporeT = Math.max(0, (A.sporeT || 0) - dt);
  A.stunT = Math.max(0, (A.stunT || 0) - dt);
  xBurst();
  for (const m of A.mons) if (m.wet > 0) ((m.wet -= dt), (m.slow = Math.max(m.slow, m.wetSlow || 0)));
  for (const p of A.props) {
    if (p.cd > 0) p.cd -= dt;
    if (p.darkAt && A.t >= p.darkAt) {
      p.darkAt = 0; // 配電箱：亮完跳電
      A.darkTarget = 1;
      A.roarDark = p.P.dev.dark;
      aText(240, 150, '跳電了！', '#ffd24a', true);
    }
    if (p.P.ambush && !p.dead && !p.out && A.phase === 'wave') {
      if (p.amb === undefined) p.amb = rand(p.P.ambush.amb[0], p.P.ambush.amb[1]);
      p.amb -= dt;
      if (p.amb <= 0) xAmbush(p, false);
    }
  }
  if (!A.gas) return;
  A.gas.t -= dt;
  if (A.gas.t > 0) return;
  const G = A.gas;
  A.gas = null;
  A.shake = Math.max(A.shake, 2);
  A.hurtFlash = 0.6;
  sfx.boom();
  for (const m of aAlive())
    if (!m.away && m.kind !== 'core') aHit(m, xGasDmg(G, m), { w: 'gas', knock: 0.2, stun: 0.8, gib: true, raw: true });
  for (const o of A.oils) o.lit = true; // 地上的油一起點著
  for (const p of A.props) if (!p.dead && p.P.boom) aHitProp(p, 9999, 'gas'); // 油桶一起引爆
  for (const u of [-0.6, 0, 0.6]) {
    const q = aProj(u, 0.45);
    A.fx.push({ kind: 'boom', x: q.x, y: q.y - 30, r: 110, t: 0, life: 0.45 });
    A.fires.push({ u, z: 0.4, t: 3 });
  }
  const n = Math.min(G.hurt || 1, A.hearts - 0.5); // 不致命：最少留半顆心
  if (n > 0) aPlayerHurt(n, 'gas');
  aText(240, 150, '轟！整個房間都炸了', '#ffb040', true);
}

/* ---------- 每幀 ---------- */
function xUpdate(dt) {
  xGadgets(dt);
  xTimedUpdate(dt);
  xOvertime(dt);
  xSmoke(dt);
  xOiled(dt);
  xFixtures(dt);
  // 地上的油：碰到火就燒起來（火會沿著相鄰的油一路燒過去）
  for (let i = A.oils.length - 1; i >= 0; i--) {
    const o = A.oils[i];
    o.t -= dt;
    if (!o.lit && A.fires.some(f => !f.acid && xNear(f, o, 0.3, 0.15))) o.lit = true;
    if (o.lit) A.fires.push({ u: o.u, z: o.z, t: AR.oilFire, oil: true }); // oil＝油燒起來的火（油罐不會被自己漏的油一直燒下去）
    if (o.lit || o.t <= 0) A.oils.splice(i, 1);
  }
  // 掉在地上、插銷已經拔掉的手榴彈
  const mo = aMouse();
  for (let i = A.drops.length - 1; i >= 0; i--) {
    const d = A.drops[i],
      p = aProj(d.u, d.z);
    d.t -= dt;
    if (A.useKey && Math.hypot(mo.x - p.x, mo.y - (p.y - 4)) < 16) {
      A.drops.splice(i, 1);
      A.grenade = Math.min(AR.grenade.max, A.grenade + 1);
      aText(p.x, p.y - 16, '撿到手榴彈 +1', '#9cff7a', true);
      sfx.pickup();
    } else if (d.t <= 0) {
      A.drops.splice(i, 1);
      aBoomAt(d.u, d.z, AR.grenade.boom, 'soldier', null);
    }
  }
  for (let i = A.screenBlood.length - 1; i >= 0; i--)
    if ((A.screenBlood[i].t += dt) >= A.screenBlood[i].life) A.screenBlood.splice(i, 1);
  xPhases(dt);
}
const xPhased = m => !!m.M.phased;
/* 階段門檻：血量一次最多掉到下一個門檻為止；剛發狂的 guard 秒內打不動 */
function xGate(m, dmg) {
  const P = AR.phases;
  if (!xPhased(m)) return dmg;
  if (m.guardT > 0) return 0;
  const ph = m.ph || 0;
  return ph < P.at.length ? Math.min(dmg, Math.max(0, m.hp - m.maxHp * P.at[ph])) : dmg;
}
/* BOSS 階段：血掉到某個比例時發狂——叫來一批怪、自己變快 */
function xPhases(dt) {
  const P = AR.phases,
    go = (who, name) => {
      A.banner = name + '發狂了！';
      A.bannerSub = '一批怪衝進來了';
      A.bannerT = 1.8;
      A.shake = Math.max(A.shake, 1.2);
      sfx.scream();
      for (let i = 0; i < P.pack.n; i++)
        A.queue.push({ t: A.waveT + 0.6 + i * P.pack.gap, at: aPick(['door', 'winL', 'winR']), k: aPick(P.pack.kinds) });
      A.queue.sort((a, b) => a.t - b.t);
      TL.ev('phase', { k: who });
    };
  for (const m of A.mons) {
    if (m.st === 'dead' || !xPhased(m)) continue;
    m.guardT = Math.max(0, (m.guardT || 0) - dt);
    m.ph = m.ph || 0;
    if (m.ph < P.at.length && m.hp <= m.maxHp * P.at[m.ph]) {
      m.ph++;
      if (m.spd0) m.spd0 *= P.rage;
      m.guardT = P.guard;
      if (m.M.nest) {
        m.eggBurst = AR.nest.egg.burst; // 蟲巢發狂：不叫小怪，一口氣產好幾顆卵
        A.banner = '蟲巢發狂了！';
        A.bannerSub = '一口氣產了好幾顆卵';
        A.bannerT = 1.8;
        sfx.scream();
        TL.ev('phase', { k: 'nest' });
      } else if (m.M.noPack) {
        A.banner = m.M.name + '發狂了！'; // 不叫小怪，只是變快
        A.bannerSub = '';
        A.bannerT = 1.8;
        A.shake = Math.max(A.shake, 1.2);
        sfx.scream();
        TL.ev('phase', { k: m.kind });
      } else go(m.kind, m.M.name);
    }
  }
  const h = A.hive;
  if (h && h.hp > 0 && !h.manual) {
    h.ph = h.ph || 0;
    if (h.ph < P.at.length && h.hp <= h.maxHp * P.at[h.ph]) (h.ph++, go('hive', '巢母'));
  }
}

/* ---------- 畫 ---------- */
function xDrawFloor() {
  for (const o of A.oils) {
    const p = aProj(o.u, o.z),
      w = 30 * p.s + 8;
    ax.fillStyle = 'rgba(8,8,14,0.85)';
    ax.beginPath();
    ax.ellipse(p.x, p.y, w, w * 0.22, 0, 0, 6.28);
    ax.fill();
    ax.fillStyle = 'rgba(120,90,200,0.35)'; // 油光
    ax.beginPath();
    ax.ellipse(p.x - w * 0.25, p.y - 1, w * 0.4, w * 0.06, 0, 0, 6.28);
    ax.fill();
    ar(ax, p.x + w * 0.3, p.y, 3, 1, '#5ad0c0');
  }
  for (const g of A.gadgets) {
    const p = aProj(g.u, g.z),
      s = Math.max(1, p.s);
    if (g.k === 'decoy' && g.fixed) {
      ax.strokeStyle = 'rgba(255,220,90,' + (0.6 - ((A.t * 2) % 1) * 0.6) + ')'; // 警報器在響：只畫一圈圈的聲波
      ax.lineWidth = 1;
      ax.beginPath();
      ax.ellipse(p.x, p.y - 30 * s, 10 + ((A.t * 2) % 1) * 40 * s, 6 + ((A.t * 2) % 1) * 16 * s, 0, 0, 6.28);
      ax.stroke();
    } else if (g.k === 'decoy') {
      const ring = Math.sin(A.t * 30) > 0;
      ar(ax, p.x - 4 * s, p.y - 9 * s, 8 * s, 9 * s, '#0b0a10');
      ar(ax, p.x - 3 * s, p.y - 8 * s, 6 * s, 7 * s, '#c83a2a');
      ar(ax, p.x - 2 * s, p.y - 7 * s, 4 * s, 4 * s, '#f0f0e0');
      ar(ax, p.x - 3 * s + (ring ? -1 : 1), p.y - 11 * s, 2 * s, 2 * s, '#d8b050');
      ar(ax, p.x + 1 * s + (ring ? 1 : -1), p.y - 11 * s, 2 * s, 2 * s, '#d8b050');
      ax.strokeStyle = 'rgba(255,220,90,' + (0.5 - ((A.t * 2) % 1) * 0.5) + ')';
      ax.lineWidth = 1;
      ax.beginPath();
      ax.ellipse(p.x, p.y - 4 * s, 10 + ((A.t * 2) % 1) * 30 * s, 4 + ((A.t * 2) % 1) * 10 * s, 0, 0, 6.28);
      ax.stroke();
    } else if (g.k === 'mine') {
      ar(ax, p.x - 5 * s, p.y - 3 * s, 10 * s, 3 * s, '#0b0a10');
      ar(ax, p.x - 4 * s, p.y - 2 * s, 8 * s, 2 * s, '#4a5a34');
      if (g.age >= AR.mine.arm && Math.sin(A.t * 8) > 0) ar(ax, p.x - 1, p.y - 4 * s, 2, 2, '#ff3030');
      ar(ax, p.x - 14 * s, p.y - 1, 28 * s, 1, 'rgba(255,80,60,0.5)'); // 絆線
    } else {
      ar(ax, p.x - 7 * s, p.y - 2 * s, 14 * s, 2 * s, '#0b0a10');
      for (let i = 0; i < 5; i++) ar(ax, p.x - 6 * s + i * 3 * s, p.y - 4 * s, 1 * s, 3 * s, '#a8aec0'); // 鋸齒
      ar(ax, p.x - 6 * s, p.y - 1 * s, 12 * s, 1 * s, '#6a7084');
    }
  }
  for (const d of A.drops) {
    const p = aProj(d.u, d.z),
      k = 1 - d.t / d.t0;
    ar(ax, p.x - 3, p.y - 6, 6, 6, '#0b0a10');
    ar(ax, p.x - 2, p.y - 5, 4, 4, '#4a6a34');
    if (Math.sin(k * k * 50) > 0) ar(ax, p.x - 1, p.y - 8, 2, 2, '#ff3030');
    ax.strokeStyle = 'rgba(255,60,40,' + (0.3 + k * 0.5) + ')';
    ax.lineWidth = 1;
    ax.beginPath();
    ax.ellipse(
      p.x,
      p.y,
      AR.grenade.boom.ru * aThrowR(d.z) * lerp(150, 214, d.z),
      AR.grenade.boom.rz * aThrowR(d.z) * 50,
      0,
      0,
      6.28,
    );
    ax.stroke();
    ax.fillStyle = '#fff';
    ax.font = '8px monospace';
    ax.textAlign = 'center';
    ax.fillText('E', p.x, p.y - 12);
  }
}
/* 畫在怪身上的狀態（著火、冰殼、被夾住、防暴盾）與濺到畫面上的血 */
/* 場景機關的狀態燈：可以用＝綠燈閃；冷卻中＝一條慢慢回滿的紅條。準心指著時顯示名字 */
function xDrawDevices() {
  const mo = aMouse();
  for (const p of A.props) {
    const D = p.P.dev;
    if (!D || p.dead) continue;
    const q = aProj(p.u, p.z),
      y = q.y - p.P.h * q.ps - 6,
      left = D.uses ? D.uses - (p.used || 0) : 9,
      ready = !(p.cd > 0) && left > 0;
    if (D.uses) for (let i = 0; i < D.uses; i++) ar(ax, q.x - D.uses * 2 + i * 4, y - 7, 3, 3, i < left ? '#6ab0ff' : '#2a3040'); // 還能用幾次
    if (!left) continue;
    if (ready) {
      if (Math.sin(A.t * 6 + p.u * 9) > -0.2) ar(ax, q.x - 2, y - 2, 4, 4, '#7fe0c0');
    } else {
      ar(ax, q.x - 9, y - 1, 18, 3, '#0b0a10');
      ar(ax, q.x - 8, y, 16 * (1 - p.cd / D.cd), 1, '#ff6050');
    }
    if (aPropHit(p, mo.x, mo.y, 6)) {
      ax.fillStyle = ready ? '#7fe0c0' : '#889';
      ax.font = '8px monospace';
      ax.textAlign = 'center';
      ax.fillText(D.name + (ready ? '（開槍啟動）' : ' ' + Math.ceil(p.cd) + 's'), q.x, y - 6);
    }
  }
  for (const w of A.wets || []) {
    // 正在灑水的那一區：雨絲
    const x0 = Math.max(0, 240 + (w.u - w.r) * 215),
      x1 = Math.min(LW, 240 + (w.u + w.r) * 215);
    for (let i = 0; i < 26; i++)
      ar(
        ax,
        x0 + ((i * 53 + Math.floor(A.t * 400)) % Math.max(1, x1 - x0)),
        (i * 97 + Math.floor(A.t * 700)) % FLOOR1,
        1,
        6,
        'rgba(180,210,255,0.5)',
      );
  }
  if (false)
    for (let i = 0; i < 70; i++)
      ar(ax, (i * 53 + Math.floor(A.t * 400)) % LW, (i * 97 + Math.floor(A.t * 700)) % FLOOR1, 1, 6, 'rgba(180,210,255,0.5)');
}
/* 畫在怪身上的標記（等級、蓄力、盔甲、膿包、冰殼…）。每一項是一個函式，自己判斷要不要畫。
   要加新的標記：在這個清單加一個函式就好，不用動別的地方。q＝牠在畫面上的位置、s＝縮放、hw／hh＝半寬與身高（畫面上的） */
const X_MARKS = [
  m => {
    // 蟲巢的後兩個階段：繭上探出來的頭、破繭之後的飛蟲（都是直接畫的，不是造型格）
    if (!m.M.nest || m.st === 'dead' || !(m.headOut || m.fly)) return;
    const q = aPos(m),
      s = q.s,
      H = m.M.h * s,
      wind = m.prep ? 1 - m.prep.t / m.prep.t0 : 0,
      E = (x, y, rx, ry, c) => ((ax.fillStyle = c), ax.beginPath(), ax.ellipse(x, y, rx, ry, 0, 0, 6.28), ax.fill());
    let hx = q.x + Math.sin(A.t * 2.2) * 3 * s,
      hy = q.y - H * 0.92 + Math.sin(A.t * 3.1) * 2 * s;
    if (m.fly) {
      // 飛蟲：翅膀、腹部、胸、頭
      const by = q.y - H * 0.55 + Math.sin(A.t * 7) * 3 * s,
        flap = Math.sin(A.t * 38);
      ax.globalAlpha = 0.45;
      for (const d of [-1, 1])
        (E(q.x + d * 26 * s, by - 10 * s - flap * 6 * s, 24 * s, 7 * s, '#c8e0d0'),
          E(q.x + d * 22 * s, by + 2 * s + flap * 5 * s, 18 * s, 5 * s, '#a8c8b8'));
      ax.globalAlpha = 1;
      E(q.x, by + 16 * s, 11 * s, 20 * s, '#0b0a10');
      E(q.x, by + 16 * s, 9 * s, 18 * s, '#5a6a24');
      for (let i = 0; i < 4; i++) ar(ax, q.x - 8 * s, by + (6 + i * 7) * s, 16 * s, Math.max(1, 1.5 * s), '#2a3410');
      E(q.x, by - 4 * s, 13 * s, 11 * s, '#0b0a10');
      E(q.x, by - 4 * s, 11 * s, 9 * s, '#6a7a2c');
      hx = q.x;
      hy = by - 18 * s;
    }
    // 頭：兩顆紅眼、一對大顎（蓄力時張開、發亮）
    const R = (m.fly ? 9 : 12) * s;
    E(hx, hy, R + 1.5, R * 0.85 + 1.5, '#0b0a10');
    E(hx, hy, R, R * 0.85, wind > 0 && Math.sin(A.t * 30) > 0 ? '#c8d84a' : '#7a8a30');
    for (const d of [-1, 1]) {
      E(hx + d * R * 0.45, hy - R * 0.15, R * 0.24, R * 0.2, '#ff3030');
      ax.strokeStyle = '#1a1c0c';
      ax.lineWidth = Math.max(1.5, 2.5 * s);
      ax.beginPath();
      ax.moveTo(hx + d * R * 0.35, hy + R * 0.5);
      ax.lineTo(hx + d * R * (0.5 + wind * 0.5), hy + R * (1.1 + wind * 0.3));
      ax.stroke();
    }
    if (wind > 0) {
      // 蓄力：嘴裡的酸液越聚越多；頭上一個黃圈（打這裡）
      E(hx, hy + R * 0.7, R * 0.35 * (0.4 + wind), R * 0.3 * (0.4 + wind), '#b8ff5a');
      const rr = Math.max(14, R * 1.7);
      ax.fillStyle = 'rgba(255,210,74,' + (0.14 + 0.1 * Math.sin(A.t * 14)) + ')';
      ax.beginPath();
      ax.arc(hx, hy, rr, 0, 6.28);
      ax.fill();
      for (const [w, c] of [
        [5, '#0b0a10'],
        [3, Math.sin(A.t * 26) > 0 ? '#fff' : '#ffd24a'],
      ]) {
        ax.strokeStyle = c;
        ax.lineWidth = w;
        ax.beginPath();
        ax.arc(hx, hy, rr * (1 - 0.4 * clamp(m.prep.got / m.prep.need, 0, 1)), 0, 6.28);
        ax.stroke();
      }
    }
    if (m.sweep) {
      // 酸液橫掃：一道從牠嘴裡噴出來、橫著掃過整個畫面的綠色水柱
      const k = m.sweep.t / AR.nest.head.sweep,
        x = 240 + m.sweep.dir * lerp(-300, 300, k);
      ax.globalAlpha = 0.75;
      ax.strokeStyle = '#9cff7a';
      ax.lineWidth = 16;
      ax.beginPath();
      ax.moveTo(hx, hy + R * 0.7);
      ax.lineTo(x, 270);
      ax.stroke();
      ax.strokeStyle = '#e8ffb0';
      ax.lineWidth = 5;
      ax.beginPath();
      ax.moveTo(hx, hy + R * 0.7);
      ax.lineTo(x, 270);
      ax.stroke();
      ax.globalAlpha = 1;
    }
  },
  m => {
    // 巨口蓄力重砸：舉起來的拳頭上一個收縮的黃圈（打這裡打斷得最快），和其他怪的「黃圈」同一個意思
    if (m.st !== 'b_wind') return;
    const c = aMawRing(m),
      k = clamp(1 - m.poise, 0, 1);
    ax.fillStyle = 'rgba(255,210,74,' + (0.16 + 0.12 * Math.sin(A.t * 14)) + ')'; // 圈裡淡淡地閃，遠遠就看得到
    ax.beginPath();
    ax.arc(c.x, c.y, c.r, 0, 6.28);
    ax.fill();
    for (const [w, col] of [
      [5, '#0b0a10'],
      [3, Math.sin(A.t * 26) > 0 ? '#fff' : '#ffd24a'],
    ]) {
      ax.strokeStyle = col;
      ax.lineWidth = w;
      ax.beginPath();
      ax.arc(c.x, c.y, c.r * (0.6 + 0.4 * k), 0, 6.28);
      ax.stroke();
    }
    ar(ax, c.x - 1, c.y - 1, 3, 3, '#ffd24a');
  },
  m => {
    // 蓄力重擊：要害上一個收縮的圈、頭上是破招進度。畫在最上層，被前面的怪擋住也看得到
    if (!m.hv) return;
    const q = aPos(m),
      topY = Math.max(44, q.y - m.M.h * q.s - 8),
      k = m.hv.t / AR.heavyHit.wind;
    for (const c of aHvSpots(m)) {
      ax.fillStyle = 'rgba(255,210,74,' + (0.14 + 0.1 * Math.sin(A.t * 14)) + ')';
      ax.beginPath();
      ax.arc(c.x, c.y, c.r, 0, 6.28);
      ax.fill();
      ax.strokeStyle = '#0b0a10';
      ax.lineWidth = 5;
      ax.beginPath();
      ax.arc(c.x, c.y, c.r, 0, 6.28);
      ax.stroke();
      ax.strokeStyle = Math.sin(A.t * 26) > 0 ? '#fff' : '#ffd24a';
      ax.lineWidth = 3;
      ax.beginPath();
      ax.arc(c.x, c.y, c.r, 0, 6.28);
      ax.stroke();
      ar(ax, c.x - 1, c.y - 1, 3, 3, '#ffd24a');
    }
    ar(ax, q.x - 16, topY - 20, 32, 3, '#300');
    ar(ax, q.x - 16, topY - 20, 32 * clamp(m.hv.got / m.hv.need, 0, 1), 3, '#7fe0c0');
    ar(ax, q.x - 16, topY - 24, 32 * k, 2, '#ff5040');
  },
  (m, q, s, hw, hh) => {
    // 打斷條：所有「打夠就能打斷」的蓄力都用同一條——頭上一條綠的，滿了就斷
    const k = xBreakFrac(m);
    if (k === null) return;
    const y = Math.max(40, q.y - hh - 16 * s - 8); // 貼著頭上；太高的怪就固定在畫面上緣下面
    ar(ax, q.x - 15, y - 1, 30, 5, '#0b0a10');
    ar(ax, q.x - 14, y, 28, 3, '#2a3a30');
    ar(ax, q.x - 14, y, 28 * k, 3, Math.sin(A.t * 20) > 0 ? '#7fe0c0' : '#c8ffe8');
    ax.fillStyle = '#7fe0c0';
    ax.font = '7px monospace';
    ax.textAlign = 'center';
    ax.fillText('打斷', q.x, y - 3);
    ax.textAlign = 'left';
  },
  (m, q, s, hw, hh) => {
    if (m.M.tanker) {
      // 肚子正中的噴嘴（母火）：蓄力時變大；噴火時一道火柱朝你噴過來
      const hx = q.x,
        hy = q.y - hh * 0.5,
        big = m.st === 'windup' ? 1 + (1 - m.t / m.M.tanker.flame.wind) * 3 : m.st === 'attack' ? 3 : 1;
      for (let i = 0; i < 3; i++) {
        const fh = (5 + Math.sin(A.t * 16 + i * 2) * 2) * s * big;
        ar(ax, hx - (3 - i) * s * big, hy - fh, Math.max(2, 2 * s * big), fh, i === 1 ? '#ffd85a' : '#ff6a1e');
      }
      if (m.st === 'attack')
        for (let i = 0; i < 60; i++) {
          const k = (A.t * 2.4 + i / 60) % 1,
            fx = lerp(hx, 240 + Math.sin(i * 1.7) * 150 * k, k),
            fy = lerp(hy, 262, k * k),
            w = 3 + k * 20;
          ar(ax, fx - w / 2, fy - w / 2, w, w, i % 3 ? 'rgba(255,106,30,0.75)' : 'rgba(255,216,90,0.8)');
        }
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.pus && m.st !== 'dead') {
      // 膨脹者背上的膿包：平常暗暗一小顆，鼓起來時變大發亮、外面一圈提示
      const v = xPus(m),
        on = m.pus > 0,
        r = v.r * (on ? 1 + Math.sin(A.t * 14) * 0.15 : 0.55);
      ax.fillStyle = on ? '#e8f060' : '#6a7030';
      ax.beginPath();
      ax.arc(v.x, v.y, r, 0, 6.28);
      ax.fill();
      if (on) {
        ar(ax, v.x - 1, v.y - 1, 2, 2, '#ffffff');
        ax.strokeStyle = 'rgba(232,240,96,' + (0.5 + Math.sin(A.t * 10) * 0.4).toFixed(2) + ')';
        ax.lineWidth = 1;
        ax.beginPath();
        ax.arc(v.x, v.y, v.r + 4, 0, 6.28);
        ax.stroke();
      }
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.maw && (m.st === 'windup' || m.st === 'c_wind')) {
      // 巨怪蓄力：肚子上的嘴張開，這是牠唯一的弱點——打中就破招
      const my = q.y - m.M.maw.y * s,
        k = (A.t * 3) % 1;
      ax.strokeStyle = 'rgba(255,210,74,' + (1 - k * 0.6).toFixed(2) + ')';
      ax.lineWidth = 2;
      ax.beginPath();
      ax.arc(q.x, my, 14 * s + (1 - k) * 6, 0, 6.28);
      ax.stroke();
      if (s > 0.5) {
        ax.fillStyle = '#ffd24a';
        ax.font = '8px monospace';
        ax.textAlign = 'center';
        ax.fillText('打嘴破招', q.x, my - 16 * s - 4);
        ax.textAlign = 'left';
      }
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.tiers && xTier(m) && m.tier > 1)
      for (let i = 0; i < m.tier; i++)
        ar(ax, q.x - m.tier * 2 + i * 4, q.y - hh - 5 * s - 3, 3, 3, i < m.tier ? '#ffd24a' : '#333'); // 等級：頭上幾顆黃點
  },
  (m, q, s, hw, hh) => {
    if (m.prep) {
      // 在準備出手：頭上一條進度；舉槍＝瞄準你的紅線；手榴彈／閃光彈＝頭上那一顆；嚎叫＝一圈圈聲波
      const k = 1 - m.prep.t / m.prep.t0,
        pk = m.prep.k;
      if (pk === 'aim') {
        ax.strokeStyle = 'rgba(255,40,40,' + (0.35 + k * 0.65).toFixed(2) + ')';
        ax.lineWidth = 1 + k;
        ax.beginPath();
        ax.moveTo(q.x + hw * 0.6, q.y - hh * 0.62);
        ax.lineTo(240, 250);
        ax.stroke();
        ar(ax, q.x + hw * 0.4, q.y - hh * 0.66, Math.max(3, 5 * s), Math.max(2, 2 * s), '#1a1416'); // 槍
      } else if (pk === 'nade' || pk === 'bang') {
        ar(ax, q.x - 3 * s, q.y - hh - 9 * s, 6 * s, 6 * s, '#0b0a10');
        ar(ax, q.x - 2 * s, q.y - hh - 8 * s, 4 * s, 4 * s, pk === 'bang' ? '#d8d8e0' : '#4a6a34');
        if (Math.sin(k * k * 40) > 0) ar(ax, q.x - 1, q.y - hh - 11 * s, 2, 2, '#ff3030');
      } else if (pk === 'howl') {
        ax.strokeStyle = 'rgba(255,80,48,' + (0.8 - ((A.t * 3) % 1) * 0.8).toFixed(2) + ')';
        ax.lineWidth = 1;
        ax.beginPath();
        ax.arc(q.x, q.y - hh * 0.85, 6 + ((A.t * 3) % 1) * 26 * s, 0, 6.28);
        ax.stroke();
      }
      ar(ax, q.x - 10, q.y - hh - 16 * s, 20, 2, '#0b0a10');
      ar(ax, q.x - 10, q.y - hh - 16 * s, 20 * k, 2, '#ff6050');
    }
  },
  (m, q, s, hw, hh) => {
    // 護甲：還沒碎的部位各畫一片灰色的鐵片（快碎的會閃）
    const P = xArmor(m);
    if (!P || m.st === 'dead') return;
    const full = m.maxHp * (m.M.armor.hp || AR.armor.hp),
      col = z => (P[z] < full * 0.35 && Math.sin(A.t * 18) > 0 ? '#c8d0dc' : '#68727f'),
      R = (x, y, w, h, z) => (
        ar(ax, x - 1, y - 1, w + 2, h + 2, '#0b0a10'),
        ar(ax, x, y, w, h, col(z)),
        ar(ax, x, y, w, Math.max(1, h * 0.25), '#aab4c4')
      );
    const f = aFrame(m),
      d = q.flip ? -1 : 1,
      hd = f.head
        ? { x: q.x + d * f.head.x * s, y: q.y + f.head.y * s, r: f.head.r * s }
        : { x: q.x, y: q.y - hh * 0.9, r: hw * 0.7 };
    if (P.head > 0) R(hd.x - hd.r * 0.95, hd.y - hd.r * 1.05, hd.r * 1.9, hd.r * 0.8, 'head'); // 頭盔：蓋住頭的上半
    if (P.torso > 0) R(q.x - hw * 0.55, q.y - hh * 0.68, hw * 1.1, hh * 0.2, 'torso'); // 防彈背心：胸口一塊
    if (P.arm > 0)
      (R(q.x - hw * 1.1, q.y - hh * 0.55, hw * 0.4, hh * 0.12, 'arm'),
        R(q.x + hw * 0.7, q.y - hh * 0.55, hw * 0.4, hh * 0.12, 'arm'));
    if (P.leg > 0)
      (R(q.x - hw * 0.62, q.y - hh * 0.24, hw * 0.42, hh * 0.14, 'leg'),
        R(q.x + hw * 0.2, q.y - hh * 0.24, hw * 0.42, hh * 0.14, 'leg'));
  },
  (m, q, s, hw, hh) => {
    if (xTv(m, 'baton'))
      ar(ax, q.x + hw * 0.9, q.y - hh * 0.6, Math.max(1, 2 * s), hh * 0.3, Math.sin(A.t * 20) > 0 ? '#9ad8ff' : '#2a3a6a'); // 電擊棒
  },
  (m, q, s, hw, hh) => {
    if (m.rolling) {
      // 滾動中的油人：一顆轉動的黑球蓋在身上
      const rr = hh * 0.42,
        a = A.t * 14;
      ax.fillStyle = '#0b0a10';
      ax.beginPath();
      ax.arc(q.x, q.y - rr, rr + 1, 0, 6.28);
      ax.fill();
      ax.fillStyle = '#22222e';
      ax.beginPath();
      ax.arc(q.x, q.y - rr, rr, 0, 6.28);
      ax.fill();
      ar(
        ax,
        q.x + Math.cos(a) * rr * 0.55 - 2,
        q.y - rr + Math.sin(a) * rr * 0.55 - 1,
        Math.max(2, 4 * s),
        Math.max(1, 2 * s),
        '#8a7ad0',
      );
    }
  },
  (m, q, s, hw, hh) => {
    if (m.buffT > 0)
      for (let i = 0; i < 2; i++) ar(ax, q.x - 4 + i * 5, q.y - hh - 6 * s - ((A.t * 12 + i * 3) % 6), 3, 3, '#ff5030'); // 被嚎叫強化：往上竄的紅點
  },
  (m, q, s, hw, hh) => {
    if (m.kind === 'tentacle' && m.st === 'windup' && (m.fromE || m.z < 0.6)) {
      // 觸手要吐酸了：一團酸液從根部湧到口部，口張開
      const k = clamp(1 - m.t / 0.9, 0, 1),
        by = lerp(q.y - hh * 0.08, q.y - hh * 0.9, k),
        r = (2.5 + k * 2.5) * s;
      ax.fillStyle = '#9cff7a';
      ax.beginPath();
      ax.ellipse(q.x, by, r * 1.3, r, 0, 0, 6.28);
      ax.fill();
      ar(ax, q.x - r * 0.4, by - r * 0.5, Math.max(1, r * 0.5), Math.max(1, r * 0.4), '#e8ffb0');
      ax.fillStyle = '#0b140a';
      ax.beginPath();
      ax.ellipse(q.x, q.y - hh * 0.95, 3.5 * s, (1 + k * 3) * s, 0, 0, 6.28); // 口
      ax.fill();
      if (k > 0.6) ar(ax, q.x - s, q.y - hh * 0.95 - s, 2 * s, 2 * s, '#9cff7a');
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.oil && !(m.ablaze > 0)) {
      const fh = (4 + Math.sin(A.t * 14 + m.id) * 1.5) * s; // 油人頭上的火苗
      ar(ax, q.x - s, q.y - hh - fh, Math.max(2, 2 * s), fh, '#ff6a1e');
      ar(ax, q.x - s * 0.5, q.y - hh - fh * 0.6, Math.max(1, s), fh * 0.6, '#ffd85a');
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.tanker && m.st === 'windup') {
      // 蓄力噴火：頭上一個要打的圈，下面一條「打斷」的進度
      const F = m.M.tanker.flame,
        k = clamp((m.flGot || 0) / (m.maxHp * F.need), 0, 1),
        hy = q.y - hh * 0.5,
        r = hh * 0.1;
      ax.strokeStyle = Math.sin(A.t * 22) > 0 ? '#ffffff' : '#ff3030';
      ax.lineWidth = 2;
      ax.beginPath();
      ax.arc(q.x, hy, r, 0, 6.28);
      ax.stroke();
      ar(ax, q.x - 21, hy - r - 9, 42, 5, '#0b0a10');
      ar(ax, q.x - 20, hy - r - 8, 40 * k, 3, '#7fe0c0');
      ax.fillStyle = '#fff';
      ax.font = 'bold 9px monospace';
      ax.textAlign = 'center';
      ax.fillText('集火這裡打斷 ' + Math.round(k * 100) + '%', q.x, hy - r - 12);
    }
  },
  (m, q, s, hw, hh) => {
    if (m.M.tanker)
      for (const v of xValves(m)) {
        // 閥門：關著的發亮（打它把它打開）；開著的是破口——噴著油、外面一圈紅的（打這裡最痛），快合上時閃
        if (v.open) {
          for (let i = 0; i < 4; i++)
            ar(ax, v.x - 1 + Math.sin(A.t * 9 + i) * 1.5, v.y + i * 3 * s, Math.max(1, 2 * s), 3 * s, '#0e0e16');
          if (m.valve[v.i] < -2 || Math.sin(A.t * 20) > 0) {
            ax.strokeStyle = '#ff5040';
            ax.lineWidth = Math.max(1.5, 2 * s);
            ax.beginPath();
            ax.arc(v.x, v.y, v.r * 1.25, 0, 6.28);
            ax.stroke();
          }
          continue;
        }
        const k = 0.5 + Math.sin(A.t * 6 + v.i) * 0.5;
        ax.strokeStyle = 'rgba(255,' + Math.round(170 + k * 60) + ',60,' + (0.55 + k * 0.45).toFixed(2) + ')';
        ax.lineWidth = Math.max(1, 1.5 * s);
        ax.beginPath();
        ax.arc(v.x, v.y, v.r, 0, 6.28);
        ax.stroke();
        ar(ax, v.x - 1, v.y - 1, 2, 2, '#fff2a0');
      }
  },
  (m, q, s, hw, hh) => {
    if (!m.elite && aShielded(m) && m.st !== 'attack') {
      const bw = hw * 1.7,
        by = q.y - hh * 0.8;
      ar(ax, q.x - bw / 2 - 1, by - 1, bw + 2, hh * 0.6 + 2, '#0b0a10');
      ar(ax, q.x - bw / 2, by, bw, hh * 0.6, '#1c2c50');
      ar(ax, q.x - bw / 2, by, bw, Math.max(1, 2 * s), '#5a7ab8');
      ar(ax, q.x - bw * 0.3, by + hh * 0.08, bw * 0.6, hh * 0.1, '#8ab8e8'); // 觀察窗
      ar(ax, q.x - bw * 0.35, by + hh * 0.3, bw * 0.7, Math.max(1, 2 * s), '#e8e8e8');
    }
  },
  (m, q, s, hw, hh) => {
    if (m.ice > 0) {
      ax.fillStyle = 'rgba(150,215,255,0.38)';
      ax.fillRect(q.x - hw - 2, q.y - hh - 2, hw * 2 + 4, hh + 3);
      for (let i = 0; i < 5; i++)
        ar(
          ax,
          q.x - hw + ((i * 37 + m.id * 11) % (hw * 2 + 1)),
          q.y - ((i * 53 + m.id * 7) % (hh | 1)),
          1,
          Math.max(2, 4 * s),
          '#ffffff',
        );
    }
  },
  (m, q, s, hw, hh) => {
    if (m.ablaze > 0)
      for (let i = 0; i < 9; i++) {
        const fx = q.x - hw + ((i + 0.5) * hw * 2) / 9,
          fy = q.y - hh * (0.15 + ((i * 0.37) % 0.8)),
          h = (8 + Math.sin(A.t * 15 + i * 2) * 5) * s;
        ar(ax, fx - 1, fy - h, Math.max(2, 3 * s), h, '#ff6a1e');
        ar(ax, fx, fy - h * 0.6, Math.max(1, 2 * s), h * 0.6, '#ffd85a');
      }
  },
  (m, q, s, hw, hh) => {
    if (m.rootT > 0) {
      ar(ax, q.x - hw, q.y - 3 * s, hw * 2, Math.max(1, 2 * s), '#a8aec0');
      for (let i = 0; i < 4; i++) ar(ax, q.x - hw + (i * hw * 2) / 3 - 1, q.y - 6 * s, Math.max(1, s), 4 * s, '#d8dce8');
    }
  },
];
/* 蓋在整個畫面上的效果（身上有油、手麻、孢子霧、閃白、瓦斯、濺到鏡頭的血）。要加新的：加一個函式 */
const X_SCREEN = [
  () => {
    // 有怪在蓄力重擊：畫面上方一行警告加倒數，怪堆再擠也不會漏看
    const m = A.mons.find(o => o.hv && o.st !== 'dead');
    if (!m) return;
    const k = m.hv.t / AR.heavyHit.wind,
      c = aHvSpots(m)[0];
    ax.fillStyle = 'rgba(20,6,6,0.8)';
    ax.fillRect(150, 44, 180, 15);
    ax.fillStyle = Math.sin(A.t * 16) > 0 ? '#ffd24a' : '#ff8060';
    ax.font = 'bold 9px monospace';
    ax.textAlign = 'center';
    ax.fillText('⚠ ' + m.M.name + '蓄力重擊 — 打黃圈（子彈不會被擋）', 240, 54);
    ax.textAlign = 'left';
    ar(ax, 150, 59, 180 * k, 2, '#ff5040');
    ax.strokeStyle = 'rgba(255,210,74,0.5)'; // 一條線指到要害
    ax.lineWidth = 1;
    ax.beginPath();
    ax.moveTo(240, 61);
    ax.lineTo(c.x, c.y - c.r);
    ax.stroke();
  },
  () => {
    if (A.oiled > 0) {
      // 身上有油：畫面四周往下流的黑油
      for (let i = 0; i < 14; i++) {
        const x0 = (i * 37 + 11) % LW,
          len = 18 + ((i * 53) % 40) + Math.sin(A.t * 2 + i) * 6;
        ar(ax, x0, 0, 5 + (i % 3) * 2, len, 'rgba(8,8,14,0.8)');
        ar(ax, x0 + 1, len - 3, 2, 2, '#6a5ab0');
      }
      ax.fillStyle = '#ffd24a';
      ax.font = 'bold 11px monospace';
      ax.textAlign = 'center';
      ax.fillText('身上有油 ' + A.oiled.toFixed(0) + 's — 別讓火靠近', 240, 74);
    }
  },
  () => {
    if (A.stunT > 0) {
      ax.fillStyle = 'rgba(120,180,255,' + (0.18 + Math.sin(A.t * 40) * 0.08).toFixed(2) + ')'; // 被電擊棒打中：畫面發藍
      ax.fillRect(0, 0, LW, LH);
    }
  },
  () => {
    if (A.sporeT > 0) {
      ax.fillStyle = 'rgba(70,140,50,' + clamp((A.sporeT / AR.nest.spore.fog) * 0.75, 0, 0.6).toFixed(2) + ')'; // 孢子：綠霧
      ax.fillRect(0, 0, LW, LH);
      for (let i = 0; i < 24; i++)
        ar(ax, (i * 71 + Math.floor(A.t * 30)) % LW, (i * 43 + Math.floor(A.t * 18)) % LH, 2, 2, 'rgba(200,240,160,0.5)');
    }
  },
  () => {
    if (A.blindT > 0) {
      ax.fillStyle = 'rgba(255,255,255,' + clamp((A.blindT / AR.monsters.riot.riot.blind) * 1.4, 0, 0.97).toFixed(2) + ')'; // 閃光彈：全白，慢慢恢復
      ax.fillRect(0, 0, LW, LH);
    }
  },
  () => {
    if (A.gas) {
      ax.fillStyle = 'rgba(190,220,120,' + (0.12 + Math.sin(A.t * 10) * 0.05) + ')'; // 瓦斯：整個房間發黃
      ax.fillRect(0, 0, LW, FLOOR1);
      ax.fillStyle = '#ffe060';
      ax.font = 'bold 14px monospace';
      ax.textAlign = 'center';
      ax.fillText('煤氣 ' + A.gas.t.toFixed(1), 240, 60);
    }
  },
  () => {
    for (const b of A.screenBlood) {
      const k = b.t / b.life,
        y = b.y + k * k * 60; // 慢慢往下滑
      ax.globalAlpha = clamp((1 - k) * 1.4, 0, 0.8);
      ax.fillStyle = b.green ? '#3a7a1e' : '#7a0c14';
      ax.beginPath();
      ax.ellipse(b.x, y, b.r, b.r * 1.15, 0, 0, 6.28);
      ax.fill();
      ax.fillRect(b.x - b.r * 0.25, y, b.r * 0.5, b.r * (1 + k * 3));
      ax.fillStyle = b.green ? '#1e4a12' : '#4a060c';
      ax.beginPath();
      ax.ellipse(b.x + b.r * 0.2, y + b.r * 0.2, b.r * 0.5, b.r * 0.55, 0, 0, 6.28);
      ax.fill();
      ax.globalAlpha = 1;
    }
  },
];
function xDrawTop() {
  xDrawDevices();
  xGunDraw();
  for (const m of A.mons) {
    if (m.st === 'dead' || m.away) continue;
    const q = aPos(m),
      s = q.s,
      hh = m.M.h * s,
      hw = m.M.hw * s;
    for (const f of X_MARKS) f(m, q, s, hw, hh);
  }
  for (const f of X_SCREEN) f();
}
