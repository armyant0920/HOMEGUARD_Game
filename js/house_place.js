'use strict';
/* 白天「到房間裡佈置工事」：用戰鬥時的視角看這個方向，直接點地上的位置蓋東西。
   位置和白天畫面小圖上的格子是同一批（三格沙包、砲塔、油桶、躲藏櫃），按下去做的事也一樣——這裡只是換一個看得到實際位置的畫面。 */
const HPL = { room: 1, phase: '' };
/* 每一格在房間裡的位置（u 橫向、z 遠近） */
function hPlaceAt(slot) {
  const F = AR_H.forts;
  if (slot[0] === 's') return [F.sandbagLanes[+slot[1]], F.sandbagZ];
  if (slot === 'turret') return F.turretAt;
  if (slot === 'locker') return F.lockerAt;
  return [0.36, 0.36]; // 油桶：大概的位置（實際每晚隨機擺）
}
/* 打開（或重新整理）這個方向的預覽：照現在的佈置擺出一間房 */
function hPlaceOpen(i) {
  const r = HS.rooms[i],
    barrels = r.barrels;
  if (state !== 'hplace') HPL.phase = A.phase;
  HPL.room = i;
  const pv = hMkStore(r); // 預覽用的房間（不影響今晚真正的那一間）
  r.barrels = barrels;
  for (let k = 0; k < barrels; k++) pv.props.push(aMkProp('barrel', 0.36 + k * 0.1 - 0.15, 0.36 + (k % 2) * 0.06));
  A.enc = A.enc || { stage: r.stage, waves: [{ name: '' }] };
  aRoomEnter(pv);
  A.phase = 'place';
  A.darkK = A.darkTarget = 0;
  A.spots = [];
  state = 'hplace';
}
function hPlaceSpots() {
  return houseDayButtons()
    .filter(b => b.spot && b.room === HPL.room)
    .map(b => {
      const at = hPlaceAt(b.slot),
        p = aProj(at[0], at[1]);
      return { b, x: p.x * 2 - 34, y: p.y * 2 - 44, w: 68, h: 52 };
    });
}
const HPL_BACK = [712, 478, 224, 46];
function hPlaceClick(mx, my) {
  if (hitBtn(mx, my, HPL_BACK)) {
    A.phase = HPL.phase;
    state = 'hday';
    sfx.toggle();
    return;
  }
  for (let i = 0; i < HS.rooms.length; i++)
    if (hitBtn(mx, my, [24 + i * 108, 478, 100, 46])) {
      hPlaceOpen(i);
      sfx.toggle();
      return;
    }
  for (const s of hPlaceSpots())
    if (inBox(mx, my, s)) {
      if (!s.b.on) return sfx.empty();
      TL.ev('day', { a: s.b.label, ap: HS.ap, scrap: Math.floor(A.scrap), view: 1 });
      s.b.act();
      hPlaceOpen(HPL.room); // 重新擺一次，馬上看到蓋好的樣子
      return;
    }
}
function hPlaceDraw() {
  const m = G.mouse,
    r = HS.rooms[HPL.room];
  arenaRender(); // 畫出這個方向現在的樣子（phase 是 place，不會畫戰鬥的介面）
  rect(0, 0, W, 40, 'rgba(8,10,16,0.88)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('佈置：' + r.name, 20, 27);
  ctx.fillStyle = '#cde';
  ctx.font = '14px monospace';
  ctx.fillText('零件 ' + Math.floor(A.scrap) + '　行動 ' + HS.ap + '　點地上的框蓋東西；紅字＝昨晚從那個入口進來幾隻', 300, 26);
  // 入口上方：昨晚進來幾隻
  for (const E of r.ents) {
    const R = hRect(E);
    if (!E.cameLast) continue;
    ctx.fillStyle = '#ff8070';
    ctx.textAlign = 'center';
    ctx.fillText(E.cameLast + ' 隻', (R.x + R.w / 2) * 2, R.y * 2 - 8);
    ctx.textAlign = 'left';
  }
  let tip = '';
  for (const s of hPlaceSpots()) {
    const hov = inBox(m.x, m.y, s),
      b = s.b;
    if (hov) tip = b.tip;
    ctx.setLineDash(b.built ? [] : [6, 5]);
    ctx.strokeStyle = hov && b.on ? '#fff' : b.built ? '#7fe0c0' : b.on ? '#ffd24a' : '#667';
    ctx.lineWidth = hov && b.on ? 3 : 2;
    ctx.strokeRect(s.x, s.y, s.w, s.h);
    ctx.setLineDash([]);
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = b.built ? '#7fe0c0' : b.on ? '#ffd24a' : '#889';
    ctx.fillText(
      {
        sandbag: '沙包',
        turret: b.built ? '砲塔 Lv' + b.built : '砲塔',
        barrel: '油桶' + (b.built ? ' ×' + b.built : ''),
        locker: '躲藏櫃',
      }[b.icon] + (b.built && b.icon !== 'turret' && b.icon !== 'barrel' ? ' ✓' : b.on ? ' ＋' : ''),
      s.x + s.w / 2,
      s.y - 5,
    );
    ctx.textAlign = 'left';
  }
  rect(0, PANEL_Y, W, H - PANEL_Y, 'rgba(8,10,16,0.92)');
  HS.rooms.forEach((x, i) => btn([24 + i * 108, 478, 100, 46], x.name.split(' · ')[1], i !== HPL.room));
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 3;
  ctx.strokeRect(24 + HPL.room * 108, 478, 100, 46);
  ctx.fillStyle = '#8fb';
  ctx.font = '13px monospace';
  wrapText(tip || '把滑鼠移到框上看價錢與效果。', 360, 498, 340, 17);
  btn(HPL_BACK, '回白天畫面', true);
}
SCREENS.hplace = { draw: () => hPlaceDraw(), click: (x, y) => hPlaceClick(x, y), music: 'day' };
