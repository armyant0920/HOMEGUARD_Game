/* 靜態品質量測：不執行遊戲，只讀 js/ 的原始碼。
   門檻（LIMITS）是目標，不是硬規定：超過只列為警告，用來追蹤重構有沒有進展。 */
const fs = require('fs'),
  path = require('path');
const LIMITS = { maxLine: 140, maxFunctionLines: 80, maxGlobals: 150, minCommentRatio: 0.06 };

/* 共用的檔案，以及只屬於某個模式的名稱（守家的 HS、AR_H、house…；路線的 route…、G.map） */
const SHARED = [
  'core.js',
  'app.js',
  'arena.js',
  'arena_draw.js',
  'arena_foes.js',
  'extras.js',
  'timed.js',
  'guns.js',
  'boons.js',
  'bench.js',
  'shop.js',
  'stage.js',
  'stage_draw.js',
  'audio.js',
  'music.js',
  'telemetry.js',
  'pixel.js',
];
const MODE_NAMES = /\b(HS|AR_H|H_RECT|house[A-Z]\w*|route[A-Z]\w*|genMap|drawMap|mapClick|A\.mode\s*[!=]==)/;

function measure(root) {
  const dir = path.join(root, 'js');
  const out = { files: [], functions: [], globals: 0, duplicates: [], warnings: [] };
  const seen = {};
  let code = 0,
    comments = 0;
  for (const f of fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.js'))
    .sort()) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8'),
      lines = src.split('\n');
    // 最上層的宣告（全域名稱）
    const names = [...src.matchAll(/^(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*))/gm)].map(
      m => m[1] || m[2],
    );
    for (const n of names) {
      if (seen[n]) out.duplicates.push(n + '（' + seen[n] + '、' + f + '）');
      seen[n] = f;
    }
    // 每個最上層函式的行數：從宣告到它自己的結尾大括號（第 0 欄的 "}"）
    lines.forEach((l, i) => {
      const m = /^function\s+([A-Za-z_$][\w$]*)/.exec(l);
      if (!m) return;
      let j = i;
      while (j < lines.length && lines[j] !== '}') j++;
      out.functions.push({ name: m[1], file: f, lines: j - i + 1 });
    });
    for (const c of src.match(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g) || []) comments += c.length;
    code += src.length;
    out.files.push({
      file: f,
      bytes: src.length,
      lines: lines.length,
      longLines: lines.filter(l => l.length > LIMITS.maxLine).length,
      maxLine: Math.max(...lines.map(l => l.length)),
      globals: names.length,
    });
    out.globals += names.length;
  }
  // 耦合：共用的檔案不可以認得任何一個模式（模式要透過掛勾與登記處接進來）
  out.coupling = [];
  for (const f of SHARED) {
    fs.readFileSync(path.join(dir, f), 'utf8')
      .split('\n')
      .forEach((l, i) => {
        const code = l
          .replace(/\/\/.*$/, '')
          .replace(/^\s*\*.*$/, '')
          .replace(/\/\*.*?\*\//g, '');
        if (MODE_NAMES.test(code)) out.coupling.push(f + ':' + (i + 1));
      });
  }
  out.functions.sort((a, b) => b.lines - a.lines);
  out.bytes = code;
  out.commentRatio = +(comments / code).toFixed(3);
  out.longLines = out.files.reduce((s, f) => s + f.longLines, 0);
  const big = out.functions.filter(f => f.lines > LIMITS.maxFunctionLines);
  if (out.longLines) out.warnings.push('超過 ' + LIMITS.maxLine + ' 字元的行 ' + out.longLines + ' 行');
  if (big.length)
    out.warnings.push(
      '超過 ' + LIMITS.maxFunctionLines + ' 行的函式 ' + big.length + ' 個（最長 ' + big[0].name + ' ' + big[0].lines + ' 行）',
    );
  if (out.globals > LIMITS.maxGlobals)
    out.warnings.push('全域名稱 ' + out.globals + ' 個（目標 ' + LIMITS.maxGlobals + ' 以內）');
  if (out.commentRatio < LIMITS.minCommentRatio)
    out.warnings.push('註解比例 ' + out.commentRatio + '（目標 ' + LIMITS.minCommentRatio + ' 以上）');
  return out;
}

function format(q) {
  const pad = (s, n) => String(s).padEnd(n);
  const rows = q.files.map(
    f => '  ' + pad(f.file, 20) + pad(f.bytes, 8) + pad(f.lines, 7) + pad(f.longLines, 8) + pad(f.maxLine, 8) + f.globals,
  );
  return (
    '  ' +
    pad('檔案', 20) +
    pad('字元', 8) +
    pad('行', 7) +
    pad('過長行', 8) +
    pad('最長行', 8) +
    '全域\n' +
    rows.join('\n') +
    '\n  合計 ' +
    q.bytes +
    ' 字元 · 全域名稱 ' +
    q.globals +
    ' · 過長行 ' +
    q.longLines +
    ' · 註解比例 ' +
    q.commentRatio +
    '\n  最長的函式：' +
    q.functions
      .slice(0, 8)
      .map(f => f.name + ' ' + f.lines + ' 行')
      .join('、')
  );
}
module.exports = { measure, format, LIMITS };
