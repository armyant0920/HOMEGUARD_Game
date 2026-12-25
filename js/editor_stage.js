'use strict';
/* 編輯器的「場景」分頁（只有 editor.html 會載入）。
   在預覽畫面上拖曳入口、裝飾、物件；右邊改名稱、牆面與地板樣式、顏色、亮度。
   改動存在瀏覽器（localStorage 'homeguard:stages'，整個場景一份），遊戲載入時由 js/stage.js 套用。 */
const STAGE_FORMAT = [
  '一個場景是一個 JSON 物件：',
  '{ "name": "倉庫",',
  '  "wall": [5 個色碼，由暗到亮], "wains": [3 個，牆的下半段], "floor": [4 個], "rug": [2 個] 或 null（沒有地毯）, "curtain": "色碼",',
  '  "wallStyle": "paper 壁紙 | brick 磚 | tile 磁磚 | concrete 水泥", "floorStyle": "wood 木板 | tile 棋盤磁磚 | concrete 水泥",',
  '  "dark": 0–1（這個場景本來多暗，可省略）,',
  '  "ents": [ 入口… ], "decor": [ ["種類", 左邊緣 x], … ], "props": [ ["種類", u, z], … ] }',
  '',
  '畫面是 480×270。x 是畫面像素（0–480）。u、z 是房間裡的位置：u 左右 -1..1；z 遠近，0 在後牆、1 貼在玩家臉上。',
  '入口（至少要有一個 door）：',
  '  {"id":"door","type":"door","x":232}        門：怪走進來。BOSS 與突圍的出口也用它',
  '  {"id":"winL","type":"window","x":123}      窗：怪翻進來，爬牆者從這裡上天花板',
  '  {"id":"vent","type":"vent","x":297}        通風口：爬行者',
  '  {"id":"hatch","type":"hatch","u":0,"z":0.4}   地板暗門：怪從房間中間的地板爬上來（z 0.15–0.75）',
  '  {"id":"hole","type":"hole","u":0.3,"z":0.4}   天花板破洞：怪掉到 (u, z)',
  '  {"id":"sideL","type":"side","side":-1,"z":0.4} 側門：怪從畫面左（-1）或右（1）邊緣衝進來',
  '  {"id":"shutter","type":"shutter","x":345} 鐵捲門｜"elevator" 電梯：怪每 6 秒一批｜"train" 列車車門：每 8 秒整列車同時開門｜"crash" 進場 7–12 秒後被車撞破的牆',
  '  每個入口的 id 不能重複。開在房間中間的入口（hatch、hole、side）怪一出來就很近，一個場景放 1–2 個就夠。',
  '裝飾種類：shelf 書櫃、cabinet 矮櫃與燈、locker 鐵櫃、pipes 水管、crates 木箱堆、picture 畫、frame 小畫框、clock 掛鐘、poster 海報。',
  '  後四種可以被打破並掉補給。裝飾不要和窗、門重疊。',
  '物件種類：cover 翻倒的桌子、pew 長椅、rack 貨架（三種都是掩體：掩體射手躲在後面，衝刺者會先躲再撲出來）、',
  '  barrel 油桶（射爆、起火）、ext 滅火器（射爆後附近的怪結冰）、lamp 吊燈（射下來砸怪）。z 建議 0.3–0.6。',
].join('\n');
const STAGE_KEY = 'homeguard:stages';
const STG = {
  id: 'house',
  custom: {}, // 存在瀏覽器裡的場景
  draft: null, // 正在編輯的那一份（還沒存）
  sel: null, // { list: 'ents' | 'decor' | 'props', i }
  drag: false,
};
const $s = id => document.getElementById(id);
const stgClone = o => JSON.parse(JSON.stringify(o));
function stgLoad() {
  try {
    STG.custom = JSON.parse(localStorage.getItem(STAGE_KEY) || '{}');
  } catch (e) {
    STG.custom = {};
  }
}
function stgStore() {
  localStorage.setItem(STAGE_KEY, JSON.stringify(STG.custom));
}
const stgDefault = id => window.HG_DEFAULTS.arena.stages[id];
const stgIsDirty = () => JSON.stringify(STG.draft) !== JSON.stringify(AR.stages[STG.id]);

/* ---------- 左邊：場景清單 ---------- */
function stgList() {
  const groups = { 一般場景: [], 守家的房間: [], 自訂場景: [] };
  for (const id in AR.stages) {
    const S = AR.stages[id];
    groups[!stgDefault(id) ? '自訂場景' : S.reserved ? '守家的房間' : '一般場景'].push({ id, name: S.name, sub: id });
  }
  listOf($s('stgList'), groups, STG.id, id => !!STG.custom[id], stgPick);
}
function stgPick(id) {
  STG.id = id;
  STG.draft = stgClone(AR.stages[id]);
  STG.sel = null;
  stgRefresh();
}

/* ---------- 中間：預覽 ---------- */
function stgDraw() {
  const cv = $s('stgCv'),
    c = cv.getContext('2d'),
    S = STG.draft;
  AR.stages.__preview = S; // aBuildBg 以 id 取場景
  c.imageSmoothingEnabled = false;
  c.drawImage(aBuildBg('__preview'), 0, 0);
  delete AR.stages.__preview;
  aDrawEntrances(c, S, {}, 0);
  if (S.dark) {
    c.fillStyle = 'rgba(0,0,8,' + S.dark * 0.6 + ')';
    c.fillRect(0, 0, LW, LH);
  }
  for (const b of aStageBreaks(S)) {
    c.strokeStyle = 'rgba(156,255,122,0.5)';
    c.strokeRect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1);
  } // 綠框＝可以打破
  S.props
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p[2] - b.p[2])
    .forEach(({ p }) => stgDrawProp(c, p));
  const R = STG.sel && stgRect(STG.sel);
  if (R) {
    c.strokeStyle = '#ffd24a';
    c.lineWidth = 1;
    c.strokeRect(Math.round(R.x) - 1.5, Math.round(R.y) - 1.5, Math.round(R.w) + 3, Math.round(R.h) + 3);
  }
  // 入口的標籤
  c.font = '7px monospace';
  c.textAlign = 'center';
  for (const e of S.ents) {
    const r = aEntRect(e),
      label = ENT_TYPES[e.type].name;
    c.fillStyle = 'rgba(0,0,0,0.7)';
    c.fillRect(r.x + r.w / 2 - label.length * 4 - 1, r.y + r.h + 1, label.length * 8 + 2, 9);
    c.fillStyle = ENT_TYPES[e.type].enter ? '#ff9a7a' : '#cde';
    c.fillText(label, r.x + r.w / 2, r.y + r.h + 8);
  }
}
function stgDrawProp(c, p) {
  const q = aProj(p[1], p[2]),
    P = AR.props[p[0]];
  if (P.hang) {
    const y = CEIL_Y + 8 + 18 * (0.5 + q.ps * 0.45);
    ar(c, q.x, 30, 1, y - 30, '#8a8478');
    ar(c, q.x - 5, y - 5, 10, 9, '#ffc850');
    ar(c, q.x - 3, q.y - 1, 6, 2, 'rgba(255,200,80,0.5)'); // 正下方的地面
    return;
  }
  const f = ASPR.prop[p[0]][0];
  c.drawImage(f.c, Math.round(q.x - f.ax * q.ps), Math.round(q.y - f.ay * q.ps), Math.round(f.w * q.ps), Math.round(f.h * q.ps));
}
/* 一個項目在預覽上的範圍（選取框與點擊判定共用） */
function stgRect(sel) {
  const S = STG.draft,
    it = S[sel.list][sel.i];
  if (!it) return null;
  if (sel.list === 'ents') return aEntRect(it);
  if (sel.list === 'decor') return { x: it[1], y: 50, w: DECOR_TYPES[it[0]].w, h: 98 };
  const q = aProj(it[1], it[2]),
    P = AR.props[it[0]];
  if (P.hang) return { x: q.x - 7, y: 28, w: 14, h: 40 };
  return { x: q.x - P.hw * q.ps, y: q.y - P.h * q.ps, w: P.hw * 2 * q.ps, h: P.h * q.ps };
}
function stgHit(x, y) {
  for (const list of ['props', 'ents', 'decor'])
    for (let i = STG.draft[list].length - 1; i >= 0; i--) {
      const r = stgRect({ list, i });
      if (x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2) return { list, i };
    }
  return null;
}
/* 把選到的項目移到滑鼠位置 */
function stgMove(x, y) {
  const it = STG.draft[STG.sel.list][STG.sel.i],
    round2 = v => Math.round(v * 100) / 100;
  if (STG.sel.list === 'decor') it[1] = Math.round(clamp(x - DECOR_TYPES[it[0]].w / 2, 0, LW - DECOR_TYPES[it[0]].w));
  else if (STG.sel.list === 'props') {
    const q = aUnproj(x, Math.max(y, FLOOR0 + 20));
    it[1] = round2(clamp(q.u, -0.9, 0.9));
    it[2] = round2(clamp(q.z, 0.2, 0.7));
  } else if (ENT_TYPES[it.type].wall) it.x = Math.round(clamp(x, 30, LW - 30));
  else {
    const q = aUnproj(x, Math.max(y, FLOOR0 + 10));
    it.z = round2(clamp(q.z, 0.15, 0.75));
    if (it.type === 'side') it.side = x < LW / 2 ? -1 : 1;
    else it.u = round2(clamp(q.u, -0.9, 0.9));
  }
}
function stgMouse(e) {
  const r = $s('stgCv').getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * LW, y: ((e.clientY - r.top) / r.height) * LH };
}

/* ---------- 右邊：設定 ---------- */
const STG_COLORS = [
  ['wall', '牆（暗→亮）'],
  ['wains', '腰牆'],
  ['floor', '地板'],
  ['rug', '地毯'],
];
function stgPanel() {
  const S = STG.draft,
    opt = (list, cur) =>
      list.map(([v, n]) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + n + '</option>').join('');
  let h = '<div class="f"><label>名稱</label><input id="stgName" value="' + S.name.replace(/"/g, '&quot;') + '"></div>';
  h +=
    '<div class="f"><label>牆面</label><select id="stgWall">' +
    opt(
      [
        ['paper', '壁紙'],
        ['brick', '磚牆'],
        ['tile', '磁磚'],
        ['concrete', '水泥'],
      ],
      S.wallStyle,
    ) +
    '</select></div>';
  h +=
    '<div class="f"><label>地板</label><select id="stgFloor">' +
    opt(
      [
        ['wood', '木板'],
        ['tile', '棋盤磁磚'],
        ['concrete', '水泥'],
      ],
      S.floorStyle,
    ) +
    '</select></div>';
  h +=
    '<div class="f"><label>多暗（0 亮–1 全黑）</label><input type="range" id="stgDark" min="0" max="1" step="0.05" value="' +
    (S.dark || 0) +
    '"><span class="dim">' +
    (S.dark || 0) +
    '</span></div>';
  h += '<div class="f"><label>地毯</label><input type="checkbox" id="stgRug"' + (S.rug ? ' checked' : '') + '></div>';
  for (const [k, name] of STG_COLORS) {
    if (!S[k]) continue;
    h +=
      '<div class="f"><label>' +
      name +
      '</label>' +
      S[k].map((col, i) => '<input type="color" data-col="' + k + '.' + i + '" value="' + col + '">').join('') +
      '</div>';
  }
  h += '<div class="f"><label>窗簾</label><input type="color" data-col="curtain" value="' + S.curtain + '"></div>';
  $s('stgProps').innerHTML = h;
  $s('stgName').onchange = e => stgEdit(() => (S.name = e.target.value || '未命名'));
  $s('stgWall').onchange = e => stgEdit(() => (S.wallStyle = e.target.value));
  $s('stgFloor').onchange = e => stgEdit(() => (S.floorStyle = e.target.value));
  $s('stgDark').oninput = e => stgEdit(() => (S.dark = +e.target.value), true);
  $s('stgRug').onchange = e =>
    stgEdit(() => (S.rug = e.target.checked ? (stgDefault(STG.id) && stgDefault(STG.id).rug) || ['#3a1620', '#4e1e2a'] : null));
  $s('stgProps')
    .querySelectorAll('[data-col]')
    .forEach(inp => {
      inp.oninput = () =>
        stgEdit(() => {
          const [k, i] = inp.dataset.col.split('.');
          if (i === undefined) S[k] = inp.value;
          else S[k][+i] = inp.value;
        }, true);
    });
  // 項目清單
  const rows = [];
  const row = (list, i, text) =>
    '<div class="item' +
    (STG.sel && STG.sel.list === list && STG.sel.i === i ? ' on' : '') +
    '" data-sel="' +
    list +
    '.' +
    i +
    '"><span>' +
    text +
    '</span><button data-del="' +
    list +
    '.' +
    i +
    '">刪除</button></div>';
  S.ents.forEach((e, i) =>
    rows.push(
      row(
        'ents',
        i,
        ENT_TYPES[e.type].name +
          ' <small>' +
          (ENT_TYPES[e.type].wall ? 'x ' + e.x : (e.type === 'side' ? (e.side < 0 ? '左' : '右') : 'u ' + e.u) + ' · z ' + e.z) +
          '</small>',
      ),
    ),
  );
  S.decor.forEach((d, i) => rows.push(row('decor', i, DECOR_TYPES[d[0]].name + ' <small>x ' + d[1] + '</small>')));
  S.props.forEach((p, i) => rows.push(row('props', i, STG_PROP_NAMES[p[0]] + ' <small>u ' + p[1] + ' · z ' + p[2] + '</small>')));
  $s('stgItems').innerHTML = rows.join('');
  $s('stgItems')
    .querySelectorAll('[data-sel]')
    .forEach(d => {
      d.onclick = () => {
        const [list, i] = d.dataset.sel.split('.');
        STG.sel = { list, i: +i };
        stgRefresh(true);
      };
    });
  $s('stgItems')
    .querySelectorAll('[data-del]')
    .forEach(b => {
      b.onclick = ev => {
        ev.stopPropagation();
        const [list, i] = b.dataset.del.split('.');
        stgEdit(() => S[list].splice(+i, 1));
        STG.sel = null;
        stgRefresh(true);
      };
    });
}
const STG_PROP_NAMES = {
  cover: '翻倒的桌子',
  pew: '長椅',
  rack: '貨架',
  sandbag: '沙包',
  barrel: '油桶',
  ext: '滅火器',
  lamp: '吊燈',
};
/* 套用一個改動，然後重畫。light＝只重畫預覽（拖滑桿、選顏色時不重建右邊的表單） */
function stgEdit(fn, light) {
  fn();
  stgRefresh(true, light);
}
function stgRefresh(keepJson, light) {
  const S = STG.draft,
    errs = aStageCheck(S),
    def = stgDefault(STG.id);
  if (!light) {
    stgList();
    stgPanel();
  }
  stgDraw();
  $s('stgTitle').textContent =
    S.name + '（' + STG.id + '）' + (STG.custom[STG.id] ? ' ● 已修改' : '') + (stgIsDirty() ? ' · 有還沒存的改動' : '');
  $s('stgMsg').textContent = errs.join('；');
  $s('stgMsg').className = 'msg' + (errs.length ? ' err' : '');
  $s('stgSave').disabled = errs.length > 0;
  $s('stgReset').textContent = def ? '恢復預設' : '刪除這個自訂場景';
  if (!keepJson || document.activeElement !== $s('stgJson')) $s('stgJson').value = JSON.stringify(S, null, 1);
}
/* 新增項目 */
function stgAdd(list, type) {
  const S = STG.draft;
  if (list === 'ents') {
    const T = ENT_TYPES[type];
    let n = 0;
    while (S.ents.some(e => e.id === type + n)) n++;
    const e = { id: type + n, type };
    if (T.wall) e.x = 240;
    else if (type === 'side') ((e.side = 1), (e.z = 0.4));
    else ((e.u = 0), (e.z = 0.4));
    S.ents.push(e);
  } else if (list === 'decor') S.decor.push([type, 200]);
  else S.props.push([type, 0, 0.45]);
  STG.sel = { list, i: S[list].length - 1 };
  stgRefresh(true);
}
function stgSave() {
  if (aStageCheck(STG.draft).length) return;
  aStageNorm(STG.draft);
  AR.stages[STG.id] = stgClone(STG.draft);
  STG.custom[STG.id] = stgClone(STG.draft);
  stgStore();
  stgRefresh();
}
function stgReset() {
  const def = stgDefault(STG.id);
  delete STG.custom[STG.id];
  stgStore();
  if (def) {
    AR.stages[STG.id] = aStageNorm(stgClone(def));
    stgPick(STG.id);
  } else {
    delete AR.stages[STG.id];
    stgPick('house');
  }
}
function stgNew() {
  let n = 1;
  while (AR.stages['custom' + n]) n++;
  const id = 'custom' + n,
    S = stgClone(STG.draft);
  S.name = S.name + ' 複本';
  delete S.reserved;
  AR.stages[id] = S;
  STG.custom[id] = stgClone(S);
  stgStore();
  stgPick(id);
}
function stgInit() {
  stgLoad();
  const cv = $s('stgCv');
  cv.onmousedown = e => {
    const m = stgMouse(e);
    STG.sel = stgHit(m.x, m.y);
    STG.drag = !!STG.sel;
    stgRefresh(true);
  };
  cv.onmousemove = e => {
    if (!STG.drag) return;
    const m = stgMouse(e);
    stgMove(m.x, m.y);
    stgRefresh(true, true);
  };
  window.addEventListener('mouseup', () => {
    if (STG.drag) {
      STG.drag = false;
      stgRefresh(true);
    }
  });
  const adders = [];
  for (const t in ENT_TYPES) adders.push(['ents', t, ENT_TYPES[t].name]);
  for (const t in DECOR_TYPES) adders.push(['decor', t, DECOR_TYPES[t].name.replace('（可打破）', '*')]);
  for (const t in STG_PROP_NAMES) adders.push(['props', t, STG_PROP_NAMES[t]]);
  const head = { ents: '加入口：', decor: '加裝飾：', props: '加物件：' };
  $s('stgAdd').innerHTML = ['ents', 'decor', 'props']
    .map(
      l =>
        '<div class="row"><span class="dim">' +
        head[l] +
        '</span>' +
        adders
          .filter(a => a[0] === l)
          .map(a => '<button data-add="' + a[0] + '.' + a[1] + '">' + a[2] + '</button>')
          .join('') +
        '</div>',
    )
    .join('');
  $s('stgAdd')
    .querySelectorAll('[data-add]')
    .forEach(b => {
      b.onclick = () => stgAdd(...b.dataset.add.split('.'));
    });
  $s('stgSave').onclick = stgSave;
  $s('stgReset').onclick = stgReset;
  $s('stgNew').onclick = stgNew;
  $s('stgPlay').onclick = () => {
    if (stgIsDirty() && !aStageCheck(STG.draft).length) stgSave();
    window.open('triggore_prototype.html?stage=' + STG.id, '_blank');
  };
  $s('stgJson').oninput = () => {
    try {
      const S = JSON.parse($s('stgJson').value);
      aStageNorm(S);
      const errs = aStageCheck(S);
      if (errs.length) throw new Error(errs.join('；'));
      STG.draft = S;
      STG.sel = null;
      stgRefresh(true);
    } catch (err) {
      $s('stgMsg').textContent = '資料有問題：' + err.message;
      $s('stgMsg').className = 'msg err';
    }
  };
  $s('stgCopy').onclick = () =>
    copy(
      '請幫我設計或修改 HOMEGUARD 的一個場景。格式：\n' +
        STAGE_FORMAT +
        '\n\n目前這個場景（' +
        STG.id +
        '）：\n```json\n' +
        JSON.stringify(STG.draft, null, 1) +
        '\n```\n請只回傳一個 JSON 物件。',
      $s('stgMsg'),
    );
  $s('stgExport').onclick = () => download('homeguard_stages.json', JSON.stringify(STG.custom, null, 1));
  $s('stgImport').onclick = () =>
    importFile(obj => {
      const many = obj.name ? { [STG.id]: obj } : obj; // 單一場景，或 {id: 場景} 的集合
      for (const id in many) {
        const S = aStageNorm(many[id]),
          errs = aStageCheck(S);
        if (errs.length) return alert(id + ' 有問題：' + errs.join('；'));
        AR.stages[id] = S;
        STG.custom[id] = stgClone(S);
      }
      stgStore();
      stgPick(Object.keys(many)[0]);
    });
  stgPick('house');
}
