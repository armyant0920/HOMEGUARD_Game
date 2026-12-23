# HOMEGUARD

TRIGGORE 風格的 HTML5 Canvas 防守射擊原型：在家中各房間巡邏，抵禦從門窗闖入的怪物。
全程序化繪製 + WebAudio 合成音效，**無需任何外部素材**即可執行。

## 檔案

| 檔案 | 說明 |
|---|---|
| `triggore_prototype.html` | 遊戲入口頁。雙擊即可在瀏覽器執行（會載入 `js/` 與 `data/`）。 |
| `js/` | 遊戲程式：`core` 工具、`sprites` 貼圖、`audio` 音效、`game` 規則、`draw_world` / `draw_monsters` 繪製、`day` 白天經營、`ui` 介面、`main` 主迴圈與輸入。 |
| `data/` | 資料表：`weapons.js`、`monsters.js`、`rooms.js`（房間/門窗/家具）、`nights.js`（每一夜的長度/強度/主題）、`balance.js`（平衡與手感參數）、`sprites_default.js`（內建貼圖）。 |
| `HOMEGUARD_修改計畫.md` | 改版計畫（階段 0、1 已完成）。 |
| `sprite_editor.html` | 怪物**外型模組編輯器**（像素繪製 / 動畫 / AI 協作匯出）。雙擊即可執行。 |
| `monsters.json` | 四種怪的範例外型模組設定檔（遊戲與編輯器皆可讀）。 |
| `HOMEGUARD_專案進度.md` | 完整設計與系統說明文件。 |

## 玩法（速覽）

- 滑鼠瞄準、**壓住左鍵**射擊；`1/2/3` 切武器（開局只有手槍，其餘白天搜刮取得）、`R` 裝填、`F` 近戰推擊。
- 三間房連成一張長景：`A/D` 或滑鼠貼邊平移，`←→` 或點小地圖跳到該房。
- **按住右鍵**在門窗釘木板（耗木板、期間不能開槍）；點燈/蠟燭/補給箱互動；`ESC` 暫停選單。
- 開燈讓破門變慢但耗電；槍聲（尤其散彈）會刺激門外的怪；撞門聲有左右聲道定位。
- **七夜制**：夜裡防守到 06:00 天亮；白天用 4 個行動修補門窗、搜刮（零件/彈藥/新武器）、休息、升級門窗、裝捕獸夾、架砲塔、建發電機。第 4、7 夜有 BOSS，撐過第 7 夜通關。

## 貼圖系統（外型模組）

- 怪物外型是**資料驅動的「外型模組」**：模組(key) → 多個動作(action) → 多張影格(frame)。
- 怪物用模組 key 綁定（`MONSTERS[kind].sprite` / `BOSS_SPRITE`）。
- 動作以 `trigger`（`idle/windup/attack/dead`）對應遊戲狀態；缺動作自動退回 `idle`，再退回程序化手繪。
- 遊戲暫停選單可「使用貼圖」（載入內建範例）或「匯入貼圖檔」。

### 用編輯器修改外型

1. 開 `sprite_editor.html`（會自動載入 `monsters.json` 或本機存檔）。
2. 編輯模組/動作/影格 → 💾 存本機 或 ⬇ 匯出 `monsters.json`。
3. 回遊戲：暫停 → 匯入貼圖檔（或把 `monsters.json` 放同資料夾、以伺服器開啟）。

### 用 AI 協作（不需 API）

編輯器 → **🤖 AI 協作包** 會匯出一份 `.md`（含格式說明 + 目前設定檔 JSON + 回傳要求）。
把它貼給 AI、寫清楚要改什麼，AI 回傳合格 JSON 後，再用編輯器「⬆ 匯入 JSON」即可。

## 本機以伺服器開啟（可選）

`monsters.json` 自動載入需要 http 環境（`file://` 直接雙擊時瀏覽器會擋 `fetch`，此時遊戲改用內建範例）：

```bash
python -m http.server 8080
# 然後開 http://localhost:8080/triggore_prototype.html
```
