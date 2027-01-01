'use strict';
/* 內容覆寫：玩家在 editor.html「數值」分頁改過的欄位，存在瀏覽器裡（localStorage 'homeguard:content'），
   格式是「路徑 → 值」，例如 {"arena.weapons.pistol.dmg": 3}。遊戲載入資料表後、建立其他東西之前套用。
   想讓改動永久生效：在編輯器按「匯出」，把內容交給協作 AI 或自己改回 data/*.js。 */
const CONTENT_KEY = 'homeguard:content';
function contentOverrides() {
  try {
    return JSON.parse(localStorage.getItem(CONTENT_KEY) || '{}');
  } catch (e) {
    return {};
  }
}
function getPath(obj, path) {
  let o = obj;
  for (const k of path.split('.')) {
    if (o == null) return undefined;
    o = o[k];
  }
  return o;
}
function setPath(obj, path, v) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) {
    if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') return false;
    o = o[ks[i]];
  }
  if (!(ks[ks.length - 1] in o)) return false;
  o[ks[ks.length - 1]] = v;
  return true;
}
function applyContentOverrides() {
  const ov = contentOverrides();
  let n = 0;
  for (const p in ov) if (setPath(HG_DATA, p, ov[p])) n++;
  return n;
}
/* 自己加的怪（data/arena.js 的 custom，加上編輯器存在瀏覽器裡的 homeguard:monsters）：登記成一般的怪。
   只從 like 拿基本數值；行為用基礎模型的欄位自己指定。回傳登記了哪些。 */
const MONSTERS_KEY = 'homeguard:monsters',
  MON_BASIC = ['hp', 'spd', 'dmg', 'kb', 'hw', 'h', 'score', 'scrap'];
function customMonsters() {
  let ls = {};
  try {
    ls = JSON.parse(localStorage.getItem(MONSTERS_KEY) || '{}');
  } catch (e) {}
  return Object.assign({}, (HG_DATA.arena && HG_DATA.arena.custom) || {}, ls);
}
/* 自訂的怪能用哪些欄位：只收「內建的怪身上出現過」的欄位，而且型別要一樣（數字要是真的數字）。
   沒見過的欄位、型別不對的值一律丟掉——寫錯的資料不會讓怪壞掉（例如速度填成陣列，牠會站著不動），
   以後開放別人投稿時，這裡也是第一道檢查。 */
function monFieldOk(AR0, f, v) {
  const kind = x => (Array.isArray(x) ? 'array' : typeof x);
  if (kind(v) === 'number' && !isFinite(v)) return false;
  for (const k in AR0.monsters) {
    const B = AR0.monsters[k];
    if (!B.custom && B[f] !== undefined && kind(B[f]) === kind(v)) return true;
  }
  return false;
}
function registerCustomMonsters(list, root) {
  const AR0 = (root || HG_DATA).arena,
    out = [];
  for (const id in list) {
    const C = list[id],
      B = AR0.monsters[C.like];
    if (!B || !/^[a-z][a-z0-9_]*$/.test(id) || (AR0.monsters[id] && !AR0.monsters[id].custom)) continue; // 底要存在；不能蓋掉內建的怪
    const M = { name: C.name || id, custom: true, art: { like: (B.art && B.art.like) || C.like } };
    for (const f of MON_BASIC) M[f] = B[f];
    for (const f in C)
      if (f !== 'like' && f !== 'spawn' && f !== 'name' && (f === 'art' || monFieldOk(AR0, f, C[f]))) M[f] = C[f];
    AR0.monsters[id] = M;
    const W = (root || HG_DATA).route && (root || HG_DATA).route.waveGen;
    if (W && C.spawn) ((W.cost[id] = C.spawn.cost || 1.5), (W.from[id] = C.spawn.from || 1));
    out.push(id);
  }
  return out;
}
if (window.HG_DATA) (registerCustomMonsters(customMonsters()), applyContentOverrides());
