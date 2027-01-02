'use strict';
/* 賭場（小鎮上的一個地點，kind:'casino'；數值在 data/town.js 的 casino）。
   用零件換籌碼，或把道具、插件當掉換籌碼；籌碼不能換回零件，只能在獎品櫃換東西——所以贏再多也只換得到櫃子裡有的。
   莊家每次有 bank 個籌碼的本錢：你贏走的從裡面扣，扣光就收攤（你輸的會加回去）。籌碼沒用完會留著，下次來還在。
   兩種玩法：
     二十一點：比莊家接近 21 點又不爆。可以要牌、停牌、加倍（只拿一張，賭注兩倍）。兩張就 21 點賠 bjPay 倍。莊家 17 點以上停。
     比大小：翻一張牌，猜下一張比它大還是小（一樣算輸）。越難猜中的賠得越多；猜中可以繼續滾，也可以隨時收手。
   狀態：G.town.cas={chips, bank}（跟著這一局）；CAS 是這次進來的畫面狀態。
   要加新玩法：在 CAS_VIEWS 加一個 { title, draw(), btns() }，大廳的按鈕裡加一顆進去的。 */
const CAS = { view: 'lobby', msg: '', bet: 0, me: [], dl: [], done: true, card: 0, pot: 0, wins: 0 };
const casS = () => G.town.cas;
const casC = () => TOWN.casino;
const casCard = () => ({ r: 1 + ((Math.random() * 13) | 0), s: (Math.random() * 4) | 0 });
const casName = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[r] || String(r);
/* 二十一點的點數：A 算 11，會爆就改算 1 */
function casSum(h) {
  let t = 0,
    a = 0;
  for (const c of h) ((t += c.r === 1 ? 11 : Math.min(10, c.r)), c.r === 1 && a++);
  while (t > 21 && a-- > 0) t -= 10;
  return t;
}
function casOpen() {
  const T = G.town;
  T.cas = T.cas || { chips: 0, bank: 0 };
  T.cas.bank = casC().bank; // 每次來莊家的本錢重算
  Object.assign(CAS, {
    view: 'lobby',
    msg: '歡迎。零件換籌碼，籌碼只能在獎品櫃換東西。',
    done: true,
    bet: 0,
    me: [],
    dl: [],
    pot: 0,
  });
  state = 'casino';
}
/* 贏了 n 個籌碼（不含拿回來的賭注）：莊家賠得起多少算多少 */
function casWin(n, stake, g) {
  const S = casS(),
    w = Math.max(0, Math.min(n, S.bank));
  S.bank -= w;
  S.chips += stake + w;
  TL.ev('casino', { g, bet: stake, win: w });
  sfx.pickup();
  return w + (w < n ? '（莊家只賠得起這些）' : '');
}
function casLose(stake, g) {
  casS().bank += stake;
  TL.ev('casino', { g, bet: stake, win: -stake });
  sfx.empty();
}
/* ---------- 二十一點 ---------- */
function casBjDeal(bet) {
  casS().chips -= bet;
  Object.assign(CAS, { bet, me: [casCard(), casCard()], dl: [casCard(), casCard()], done: false, msg: '要牌還是停牌？' });
  if (casSum(CAS.me) === 21) casBjEnd(); // 兩張就 21 點
}
function casBjHit(double) {
  if (double) ((casS().chips -= CAS.bet), (CAS.bet *= 2));
  CAS.me.push(casCard());
  if (casSum(CAS.me) > 21 || double) casBjEnd();
}
function casBjEnd() {
  const me = casSum(CAS.me),
    nat = me === 21 && CAS.me.length === 2;
  CAS.done = true;
  if (me > 21) return (casLose(CAS.bet, 'bj'), void (CAS.msg = '爆了（' + me + ' 點）。輸 ' + CAS.bet + '。'));
  while (casSum(CAS.dl) < 17) CAS.dl.push(casCard());
  const dl = casSum(CAS.dl),
    dnat = dl === 21 && CAS.dl.length === 2;
  if (nat && !dnat) CAS.msg = '二十一點！贏 ' + casWin(Math.floor(CAS.bet * casC().bjPay), CAS.bet, 'bj') + '。';
  else if (dl > 21 || me > dl)
    CAS.msg = (dl > 21 ? '莊家爆了。' : me + ' 比 ' + dl + '。') + '贏 ' + casWin(CAS.bet, CAS.bet, 'bj') + '。';
  else if (me === dl) ((casS().chips += CAS.bet), (CAS.msg = '平手（' + me + ' 點），賭注還你。'));
  else (casLose(CAS.bet, 'bj'), (CAS.msg = me + ' 比 ' + dl + '。輸 ' + CAS.bet + '。'));
}
/* ---------- 比大小 ---------- */
const casHiP = hi => (hi ? 13 - CAS.card.r : CAS.card.r - 1) / 13; // 猜中的機率（一樣算輸）
const casHiMul = hi => (casHiP(hi) > 0 ? Math.max(1.05, +(casC().hiloEdge / casHiP(hi)).toFixed(2)) : 0);
function casHiStart(bet) {
  casS().chips -= bet;
  Object.assign(CAS, { bet, pot: bet, card: casCard(), wins: 0, done: false, msg: '下一張比它大，還是小？' });
}
function casHiGuess(hi) {
  const mul = casHiMul(hi),
    next = casCard(),
    ok = hi ? next.r > CAS.card.r : next.r < CAS.card.r;
  CAS.prev = CAS.card;
  CAS.card = next;
  if (!ok)
    return (
      (CAS.done = true),
      casLose(CAS.bet, 'hilo'),
      void (CAS.msg = '是 ' + casName(next.r) + '。沒中，桌上的 ' + Math.floor(CAS.pot) + ' 個全沒了。')
    );
  CAS.pot = Math.min(CAS.bet + casS().bank, CAS.pot * mul); // 莊家賠不起的部分不算（桌上的數字先不取整，收手時才捨去小數）
  CAS.wins++;
  sfx.toggle();
  CAS.msg = '中了！桌上有 ' + Math.floor(CAS.pot) + '。繼續，還是收手？';
}
function casHiCash() {
  CAS.done = true;
  CAS.msg = '收手。贏 ' + casWin(Math.floor(CAS.pot) - CAS.bet, CAS.bet, 'hilo') + '。';
}
/* ---------- 獎品、換籌碼 ---------- */
function casPrizes() {
  const gun = AR.weaponOrder.find(k => AR.weapons[k].extra && A.arsenal.indexOf(k) < 0);
  return casC()
    .prizes.filter(P => P.k !== 'gun' || gun)
    .map(P =>
      Object.assign({}, P, {
        name: P.k === 'gun' ? aWbase(gun).name + '（特殊槍）' : P.name,
        give: () =>
          P.k === 'gun'
            ? aApplyPerk(gun)
            : P.k === 'part'
              ? aGivePart()
              : P.k === 'ammo'
                ? (aGiveAmmo(), aGiveAmmo())
                : P.k === 'maxHp'
                  ? (A.maxHearts++, A.hearts++)
                  : aItemAdd(P.k, 1),
      }),
    );
}
function casPawns() {
  const out = [];
  for (const k in casC().pawn) {
    const n = k === 'part' ? A.partsBag.length : A[k] || 0;
    if (n > 0)
      out.push({
        k,
        name: k === 'part' ? '插件' : aItemCfg(k).name,
        n,
        chips: casC().pawn[k],
        take: () => (k === 'part' ? A.partsBag.pop() : A[k]--),
      });
  }
  return out;
}
/* ---------- 畫面：每個畫面的按鈕（畫和點共用） ---------- */
function casBtns() {
  const S = casS(),
    C = casC(),
    sc = Math.floor(A.scrap),
    bs = [],
    add = (x, y, w, label, sub, on, act) => bs.push({ x, y, w, h: 44, label, sub, on, act }),
    open = S.bank > 0,
    bets = fn => C.bets.forEach((b, i) => add(250 + i * 156, 400, 148, '下注 ' + b, '', open && S.chips >= b, () => fn(b)));
  if (CAS.view === 'lobby') {
    add(
      40,
      150,
      200,
      '換 5 個籌碼',
      5 * C.rate + ' 零件',
      sc >= 5 * C.rate,
      () => ((A.scrap -= 5 * C.rate), (S.chips += 5), sfx.build(), TL.ev('chips', { n: 5, by: 'scrap' })),
    );
    add(
      40,
      202,
      200,
      '換 20 個籌碼',
      20 * C.rate + ' 零件',
      sc >= 20 * C.rate,
      () => ((A.scrap -= 20 * C.rate), (S.chips += 20), sfx.build(), TL.ev('chips', { n: 20, by: 'scrap' })),
    );
    casPawns().forEach((p, i) =>
      add(
        40,
        256 + i * 46,
        200,
        '當掉 1 個' + p.name,
        '+' + p.chips + ' 籌碼 · 你有 ' + p.n,
        true,
        () => (p.take(), (S.chips += p.chips), sfx.build(), TL.ev('chips', { n: p.chips, by: 'pawn' })),
      ),
    );
    add(
      300,
      150,
      300,
      '二十一點',
      '比莊家接近 21 點又不爆 · 贏了賠一倍',
      open,
      () => ((CAS.view = 'bj'), (CAS.done = true), (CAS.me = []), (CAS.dl = []), (CAS.msg = '選賭注。')),
    );
    add(
      300,
      202,
      300,
      '比大小',
      '猜下一張比較大還是小 · 可以一直滾',
      open,
      () => ((CAS.view = 'hilo'), (CAS.done = true), (CAS.pot = 0), (CAS.card = null), (CAS.msg = '選賭注。')),
    );
    add(300, 270, 300, '獎品櫃', '籌碼只能在這裡換東西', true, () => ((CAS.view = 'prize'), (CAS.msg = '籌碼換東西。')));
    add(
      680,
      450,
      240,
      '離開',
      S.chips ? '籌碼會留著，下次來還在' : '',
      true,
      () => ((state = 'town'), (G.town.log = '從賭場出來了。' + (S.chips ? '身上還有 ' + S.chips + ' 個籌碼。' : ''))),
    );
    return bs;
  }
  if (CAS.view === 'bj') {
    if (CAS.done) bets(casBjDeal);
    else {
      add(250, 400, 148, '要牌', '再拿一張', true, () => casBjHit(false));
      add(406, 400, 148, '停牌', '換莊家', true, () => casBjEnd());
      add(562, 400, 148, '加倍', '賭注兩倍，只拿一張', CAS.me.length === 2 && S.chips >= CAS.bet, () => casBjHit(true));
    }
  } else if (CAS.view === 'hilo') {
    if (CAS.done) bets(casHiStart);
    else {
      add(250, 400, 148, '比它大', casHiMul(true) ? '×' + casHiMul(true) : '不可能', casHiMul(true) > 0, () => casHiGuess(true));
      add(406, 400, 148, '比它小', casHiMul(false) ? '×' + casHiMul(false) : '不可能', casHiMul(false) > 0, () =>
        casHiGuess(false),
      );
      add(562, 400, 148, '收手', '拿走 ' + Math.floor(CAS.pot), CAS.wins > 0, () => casHiCash());
    }
  } else if (CAS.view === 'prize')
    casPrizes().forEach((P, i) =>
      add(
        120 + (i % 2) * 370,
        150 + ((i / 2) | 0) * 56,
        350,
        P.name,
        P.cost + ' 籌碼',
        S.chips >= P.cost,
        () => (
          (S.chips -= P.cost),
          P.give(),
          sfx.win(),
          TL.ev('prize', { name: P.name, cost: P.cost }),
          (CAS.msg = '換到了：' + P.name + '。')
        ),
      ),
    );
  add(680, 450, 240, '回大廳', '', CAS.done || CAS.view === 'prize', () => ((CAS.view = 'lobby'), (CAS.msg = '')));
  return bs;
}
function casDrawCard(c, x, y, hidden) {
  rect(x - 2, y - 2, 64, 88, '#06070b');
  rect(x, y, 60, 84, hidden ? '#3a2a5a' : '#f0ece0');
  if (hidden) {
    for (let i = 0; i < 5; i++) rect(x + 6 + i * 10, y + 8, 4, 68, '#5a4a8a');
    return;
  }
  const red = c.s < 2;
  ctx.fillStyle = red ? '#c02030' : '#14161c';
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(casName(c.r), x + 30, y + 44);
  ctx.font = '20px monospace';
  ctx.fillText(['♥', '♦', '♠', '♣'][c.s], x + 30, y + 70);
  ctx.textAlign = 'left';
}
function casDraw() {
  const S = casS(),
    m = G.mouse;
  rect(0, 0, W, H, '#120a18');
  rect(0, 0, W, 64, '#1c1026');
  for (let i = 0; i < 24; i++) rect(i * 40 + ((performance.now() / 50) % 40) - 40, 64, 20, 4, i % 2 ? '#d0a030' : '#c02050'); // 跑馬燈
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('賭場' + ({ bj: ' · 二十一點', hilo: ' · 比大小', prize: ' · 獎品櫃' }[CAS.view] || ''), 24, 42);
  ctx.font = '16px monospace';
  ctx.fillStyle = '#ffe08a';
  ctx.fillText('籌碼 ' + S.chips, 380, 40);
  ctx.fillStyle = '#9ab';
  ctx.fillText('零件 ' + Math.floor(A.scrap), 520, 40);
  ctx.fillStyle = S.bank > 0 ? '#c8a0ff' : '#ff5040';
  ctx.fillText(S.bank > 0 ? '莊家還賠得起 ' + S.bank : '莊家賠光了，今天收攤', 660, 40);
  ctx.fillStyle = '#9ab';
  ctx.font = '14px monospace';
  if (CAS.view === 'lobby') {
    ctx.fillText('換籌碼', 40, 138);
    ctx.fillText('玩', 300, 138);
  }
  if (CAS.view === 'bj') {
    ctx.fillText('莊家' + (CAS.done && CAS.dl.length ? '：' + casSum(CAS.dl) + ' 點' : ''), 250, 108);
    CAS.dl.forEach((c, i) => casDrawCard(c, 250 + i * 70, 118, !CAS.done && i === 1));
    ctx.fillStyle = '#9ab';
    ctx.font = '14px monospace';
    ctx.fillText('你' + (CAS.me.length ? '：' + casSum(CAS.me) + ' 點　賭注 ' + CAS.bet : ''), 250, 238);
    CAS.me.forEach((c, i) => casDrawCard(c, 250 + i * 70, 248));
  }
  if (CAS.view === 'hilo' && CAS.card) {
    ctx.fillText(CAS.done ? '' : '現在這張', 430, 138);
    if (CAS.prev) ((ctx.globalAlpha = 0.45), casDrawCard(CAS.prev, 340, 158), (ctx.globalAlpha = 1));
    casDrawCard(CAS.card, 430, 150);
    ctx.fillStyle = '#ffe08a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(CAS.done ? '' : '桌上 ' + Math.floor(CAS.pot) + '（下注 ' + CAS.bet + '）', 520, 200);
  }
  rect(250, 350, 460, 34, '#1c1026');
  ctx.fillStyle = '#fff';
  ctx.font = '15px monospace';
  ctx.fillText(CAS.msg, 262, 372);
  for (const b of casBtns()) {
    const hov = inBox(m.x, m.y, b);
    rect(b.x, b.y, b.w, b.h, hov && b.on ? '#3a2450' : '#1c1428');
    ctx.strokeStyle = b.on ? '#ffd24a' : '#443a50';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.on ? '#fff' : '#776a80';
    ctx.font = '16px monospace';
    ctx.fillText(b.label, b.x + 10, b.y + (b.sub ? 19 : 28));
    ctx.fillStyle = b.on ? '#ffd24a' : '#665a70';
    ctx.font = '11px monospace';
    if (b.sub) ctx.fillText(b.sub, b.x + 10, b.y + 36);
  }
}
function casClick(mx, my) {
  for (const b of casBtns())
    if (inBox(mx, my, b)) {
      if (b.on) b.act();
      else sfx.empty();
      return;
    }
}
SCREENS.casino = { draw: () => casDraw(), click: (x, y) => casClick(x, y), music: 'map' };
