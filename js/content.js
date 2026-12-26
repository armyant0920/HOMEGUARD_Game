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
if (window.HG_DATA) applyContentOverrides();
