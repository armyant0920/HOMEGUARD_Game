#!/usr/bin/env node
/* HOMEGUARD 的自我檢查。需要 Node 與 Playwright（含 Chromium）。
     node tests/run.js            全部
     node tests/run.js quick      只跑快的（靜態檢查、啟動、編輯器、聲音）
     node tests/run.js play       只跑自動玩家（武器情境、三個模式的完整流程）
   每個項目印出 PASS / FAIL；有 FAIL 時結束碼為 1。
   項目：
     quality  靜態量測：行長、函式長度、全域名稱數與撞名（超過門檻只警告，數字見 tests/quality.js）
     smoke    三個模式都能開始、暫停選單能回主畫面、沒有 JavaScript 錯誤
     editor   編輯器四個分頁的改動會存下來，而且遊戲讀得到
     stages   每個場景的資料合格；每個入口都能出怪；巢母與三種波次異變在每個場景都能跑
     audio    所有音效配方與曲子通過格式檢查，實際合成後有聲音且不爆音
     perf     16 隻怪時每幀的更新與繪製耗時
     weapons  武器分工：每把槍在自己的情境最快
     play     自動玩家打完整的群戰 / 撤離路線 / 守家，不能出錯或卡住 */
const path = require('path'),
  { chromium } = require('playwright'),
  quality = require('./quality');
const ROOT = path.resolve(__dirname, '..'),
  URL = 'file://' + ROOT + '/',
  which = process.argv[2] || 'all';
let failed = 0;
const results = [];
function report(name, ok, detail) {
  results.push([name, ok]);
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
}
async function page(browser, file, opts) {
  const ctx = await browser.newContext(
      Object.assign({ viewport: { width: 960, height: 540 }, acceptDownloads: true }, opts || {}),
    ),
    p = await ctx.newPage(),
    errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.goto(URL + file);
  await p.waitForTimeout(300);
  return { p, ctx, errors };
}
const SUITES = {
  async quality() {
    const q = quality.measure(ROOT);
    console.log(quality.format(q));
    report('quality: 沒有重複的全域名稱', q.duplicates.length === 0, q.duplicates.join(', '));
    report('quality: 共用的檔案不認得任何模式（耦合）', q.coupling.length === 0, q.coupling.join(', '));
    report(
      'quality: 門檻（超過只是警告）',
      true,
      q.warnings.length ? '警告 ' + q.warnings.length + ' 項：' + q.warnings.join('；') : '全部在門檻內',
    );
  },
  async smoke(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    for (const [i, mode] of [
      [0, 'tutorial'],
      [1, 'house'],
      [2, 'route'],
      [3, 'arena'],
      [4, 'town'],
      [5, 'siege'],
    ]) {
      const chip = await p.evaluate(m => titleChips().find(c => c.mode.id === m), mode); // 照模式的代號找，不照位置
      await p.mouse.click(chip.x + chip.w / 2, 317);
      await p.mouse.click(480, 520);
      await p.waitForTimeout(300);
      const s = await p.evaluate(() => ({ state, mode: G.mode }));
      report(
        'smoke: ' + mode + ' 能開始',
        s.mode === mode && (s.state === 'arena' || s.state === 'map' || s.state === 'hday' || s.state === 'town'),
        JSON.stringify(s),
      );
      if (s.state === 'map') {
        await p.mouse.click(90, 232);
        await p.waitForTimeout(300);
      }
      await p.waitForTimeout(1200);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(100);
      const paused = await p.evaluate(() => state);
      await p.mouse.click(480, 441);
      await p.waitForTimeout(150);
      const back = await p.evaluate(() => state);
      report('smoke: ' + mode + ' 暫停後能回主畫面', paused === 'paused' && back === 'title', paused + ' → ' + back);
    }
    report('smoke: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
  async editor(b) {
    const { p, ctx, errors } = await page(b, 'editor.html', { viewport: { width: 1400, height: 820 } });
    p.on('dialog', d => d.accept());
    await p.click('#sndList .item:nth-of-type(2)');
    await p.fill('#sPitch', '0.6');
    await p.click('#sApply');
    await p.click('#sndSave');
    await p.fill('#sndJson', '{"layers":[{"wave":"bad","duration":9}]}');
    await p.dispatchEvent('#sndJson', 'input');
    const bad = await p.textContent('#sndMsg');
    report('editor: 不合格的音效配方會被擋下', /wave/.test(bad) && /duration/.test(bad));
    await p.click('#tabs button[data-tab=music]');
    await p.click('#musList .item:nth-of-type(4)');
    await p.fill('#musBpm', '90');
    await p.dispatchEvent('#musBpm', 'change');
    await p.click('#musSave');
    await p.click('#tabs button[data-tab=content]');
    const inp = p.locator('#cntForm .f input').nth(1);
    await inp.fill('7');
    await inp.dispatchEvent('change');
    await p.click('#tabs button[data-tab=look]');
    const sp = p.locator('#lookSpec .f input').nth(11);
    await sp.fill('13');
    await sp.dispatchEvent('change');
    await p.click('#lookSave');
    const g = await ctx.newPage();
    await g.goto(URL + 'triggore_prototype.html');
    await g.waitForTimeout(300);
    const r = await g.evaluate(() => ({
      dmg: HG_DATA.arena.weapons.pistol.dmg,
      shell: !!SOUND_OVR.shell,
      bpm: trackFor('combat').bpm,
      head: PX.SPEC.shambler.head,
    }));
    report('editor: 四個分頁的改動遊戲都讀得到', r.dmg === 7 && r.shell && r.bpm === 90 && r.head === 13, JSON.stringify(r));
    await p.click('#tabs button[data-tab=stage]');
    await p.click('#stgList .item:has-text("倉庫")');
    const box = await p.locator('#stgCv').boundingBox();
    await p.mouse.move(box.x + 464, box.y + 200);
    await p.mouse.down();
    await p.mouse.move(box.x + 600, box.y + 200, { steps: 4 });
    await p.mouse.up();
    await p.click('button[data-add="ents.hatch"]');
    await p.click('#stgSave');
    const g2 = await ctx.newPage();
    await g2.goto(URL + 'triggore_prototype.html?stage=warehouse');
    await g2.waitForTimeout(600);
    const s2 = await g2.evaluate(() => ({
      state,
      stage: A.stageId,
      door: A.stage.ents.find(e => e.type === 'door').x,
      hatch: A.stage.ents.some(e => e.type === 'hatch'),
    }));
    report(
      'editor: 場景分頁拖曳、新增入口後，試玩讀得到',
      s2.state === 'arena' && s2.stage === 'warehouse' && s2.door > 290 && s2.hatch,
      JSON.stringify(s2),
    );
    await p.evaluate(() => localStorage.clear());
    report('editor: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await ctx.close();
  },
  async audio(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    const r = await p.evaluate(async () => {
      window.musicUpdate = function () {};
      const a = audio(),
        an = a.createAnalyser();
      an.fftSize = 2048;
      audioOut(a).connect(an);
      const buf = new Float32Array(2048),
        wait = ms => new Promise(r => setTimeout(r, ms));
      const meas = async ms => {
        let pk = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < ms) {
          an.getFloatTimeDomainData(buf);
          for (const v of buf) pk = Math.max(pk, Math.abs(v));
          await wait(40);
        }
        return pk;
      };
      const out = { badTracks: [], silentTracks: [], loud: [], badSounds: [], silentSounds: [] };
      for (const id in HG_DATA.music.tracks) {
        const t = HG_DATA.music.tracks[id];
        if (checkTrack(t).length) out.badTracks.push(id);
        MUSIC.intensity = 1;
        MUSIC.setIntensity(1);
        MUSIC.preview(t);
        await wait(700);
        const pk = await meas(1800);
        if (pk < 0.03) out.silentTracks.push(id);
        if (pk > 0.95) out.loud.push(id);
      }
      MUSIC.stop();
      await wait(1000);
      for (const s of HG_DATA.sounds.slots) {
        if (checkRecipe(HG_DATA.sounds.recipes[s.id]).length) out.badSounds.push(s.id);
        sfx[s.id]();
        if ((await meas(220)) < 0.02) out.silentSounds.push(s.id);
        await wait(160);
      }
      out.tracks = Object.keys(HG_DATA.music.tracks).length;
      out.sounds = HG_DATA.sounds.slots.length;
      return out;
    });
    report(
      'audio: ' + r.tracks + ' 首曲子格式正確、有聲音、不爆音',
      !r.badTracks.length && !r.silentTracks.length && !r.loud.length,
      JSON.stringify([r.badTracks, r.silentTracks, r.loud]),
    );
    report(
      'audio: ' + r.sounds + ' 個音效格式正確且有聲音',
      !r.badSounds.length && !r.silentSounds.length,
      JSON.stringify([r.badSounds, r.silentSounds]),
    );
    report('audio: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
  async stages(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    const r = await p.evaluate(() => {
      const bad = [];
      let n = 0;
      for (const id in AR.stages) {
        const S = AR.stages[id],
          errs = aStageCheck(S);
        if (errs.length) bad.push(id + '：' + errs.join('；'));
        newGame('arena');
        A.maxHearts = A.hearts = 999;
        aRoomEnter(aRoomNew(id));
        A.queue = [];
        // 每個入口、每種走法都出一次；波次表用的角色名也都要找得到入口
        for (const e of S.ents) for (const k of ['shambler', 'runner', 'crawler', 'climber', 'sniper']) aSpawn(k, e.id);
        for (const k of ['door', 'winL', 'winR', 'vent']) aSpawn('shambler', k);
        for (const tw of [null, 'fog', 'blackout', 'frenzy']) {
          A.twist = tw;
          for (let i = 0; i < 40; i++) (arenaUpdate(1 / 30), arenaRender());
        }
        A.mons.length = 0;
        aHiveStart();
        for (let i = 0; i < 120; i++) (arenaUpdate(1 / 30), arenaRender());
        n++;
      }
      return { bad, n };
    });
    report('stages: ' + r.n + ' 個場景的資料都合格', r.bad.length === 0, r.bad.join(' | '));
    report('stages: 每個場景的每個入口都能出怪、巢母能開場、三種異變能畫', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
  async perf(b) {
    const { p } = await page(b, 'triggore_prototype.html');
    const r = await p.evaluate(() => {
      let t = performance.now();
      PX.buildMonsters();
      const build = performance.now() - t;
      newGame('arena');
      A.queue = [];
      A.maxHearts = A.hearts = 999;
      const ks = ['shambler', 'runner', 'spitter', 'bloater', 'crawler', 'brute', 'climber', 'sniper'];
      for (let i = 0; i < 16; i++) {
        const m = aSpawn(ks[i % 8], 'door');
        m.st = 'walk';
        m.z = 0.1 + i * 0.05;
        m.u = -0.8 + i * 0.1;
      }
      t = performance.now();
      for (let i = 0; i < 300; i++) arenaUpdate(1 / 60);
      const upd = (performance.now() - t) / 300;
      t = performance.now();
      for (let i = 0; i < 300; i++) arenaRender();
      const ren = (performance.now() - t) / 300;
      return { build: Math.round(build), update: +upd.toFixed(3), render: +ren.toFixed(2) };
    });
    report(
      'perf: 16 隻怪時每幀更新＋繪製低於 8 毫秒（60fps 的一半預算）',
      r.update + r.render < 8,
      '建立造型 ' + r.build + 'ms · 更新 ' + r.update + 'ms · 繪製 ' + r.render + 'ms',
    );
    await p.context().close();
  },
  /* 自己加的怪：只靠資料（不寫程式）就能出場、走過來咬人、被打死；基礎模型的行為可以自由組合；內建的怪不受影響 */
  async custom(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    const r = await p.evaluate(() => {
      const o = {},
        run = n => {
          for (let i = 0; i < n; i++) arenaUpdate(1 / 30);
        };
      registerCustomMonsters({
        t_base: { like: 'shambler', name: '測試：基本' },
        t_mix: {
          like: 'bloater',
          name: '測試：會吐又會炸',
          move: 'spit',
          holdZ: 0.4,
          spitEvery: 3,
          boom: { ru: 0.3, rz: 0.2, dmg: 6, propMul: 1, acid: 3 },
        },
        t_zig: { like: 'thief', name: '測試：會撲', move: 'zig', zig: 0.5, leapZ: 0.5, leapWind: 0.45, leapTime: 0.4 },
        shambler: { like: 'runner', name: '不該蓋掉內建的' },
      });
      PX.buildMonsters();
      META.heavy = true;
      newGame('route');
      G.kit = null;
      const fresh = () => {
        aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 2, null));
        A.enc.waves = [{ name: 't', events: [] }];
        A.queue = [];
        A.mons = [];
        A.eventAt = 999;
        A.maxHearts = A.hearts = 40;
      };
      fresh();
      o.sprites = ['t_base', 't_mix', 't_zig'].every(k => ASPR[k] && ASPR[k].walk.length && ASPR[k].death.length);
      o.own =
        AR.monsters.shambler.name === '遊蕩者' && AR.monsters.t_mix.pus === undefined && AR.monsters.t_zig.thief === undefined;
      let m = aSpawn('t_base', 'door');
      m.elite = null;
      const h0 = A.hearts;
      for (let i = 0; i < 900 && A.hearts === h0; i++) arenaUpdate(1 / 30);
      o.bites = A.hearts < h0;
      aHit(m, 9999, { w: 'pistol' });
      run(20);
      o.dies = m.st === 'dead';
      fresh();
      m = aSpawn('t_mix', 'door');
      m.elite = null;
      let spat = false;
      for (let i = 0; i < 600; i++) (arenaUpdate(1 / 30), (spat = spat || m.st === 'spit'));
      aHit(m, 9999, { w: 'pistol' });
      o.mix = spat && m.z < 0.45 && m.boomT > 0;
      fresh();
      m = aSpawn('t_zig', 'door');
      m.elite = null;
      m.ambush = false;
      let leapt = false;
      for (let i = 0; i < 400; i++) (arenaUpdate(1 / 30), (leapt = leapt || m.st === 'leap' || m.st === 'lwind'));
      o.zig = leapt;
      // 內建的怪：專屬動作還在
      o.builtin = !!(ASPR.spitter.spit && ASPR.runner.leap && AR.monsters.brute.maw && AR.monsters.climber.via === 'win');
      return o;
    });
    const belt = await p.evaluate(() => {
      newGame('route');
      const b0 = aBelt().slice();
      aBeltToggle(b0[0]); // 拿下第一樣
      const off = aBelt().indexOf(b0[0]) < 0 && aBelt().length === b0.length - 1;
      A.frost = 1; // 拿到別種：補進空位
      const fill = aBelt().indexOf('frost') >= 0 && aBelt().indexOf(b0[0]) < 0;
      aBeltToggle('frost');
      aBeltToggle(b0[0]); // 再掛回來
      return off && fill && aBelt().indexOf(b0[0]) >= 0 && aBelt().indexOf('frost') < 0 && b0.length <= 3;
    });
    report('custom: 道具腰帶——拿下來的不會自己掛回去、可以換成別種；開局留一格空位', belt);
    report('custom: 自訂的怪有完整的動畫（借用人形骨架）', r.sprites);
    report('custom: 只拿底的基本數值，不會拿到牠的特殊行為；不能蓋掉內建的怪', r.own);
    report('custom: 基礎模型——走過來咬人、可以被打死', r.bites && r.dies);
    report('custom: 行為可以組合（別的骨架也能吐、死了會爆炸）', r.mix);
    report('custom: 行為可以組合（別的骨架也能之字形撲擊）', r.zig);
    report('custom: 內建的怪沒有受影響', r.builtin);
    // 組合：遊蕩者的外表 + 衝刺者的突襲 + 膨脹者的自爆；寫錯的欄位要被擋掉；部位破壞要有；紀錄會自動保存
    const c = await p.evaluate(async () => {
      const o = {},
        R = AR.monsters.runner;
      registerCustomMonsters({
        t_combo: {
          like: 'shambler',
          name: '測試：組合',
          move: 'zig',
          zig: R.zig,
          leapZ: R.leapZ,
          leapWind: R.leapWind,
          leapTime: R.leapTime,
          ambush: R.ambush,
          boom: AR.monsters.bloater.boom,
        },
        t_bad: { like: 'shambler', spd: [1, 2], hp: 'many', nope: 1, onload: 'x' },
      });
      PX.buildMonsters();
      const B = AR.monsters.t_bad;
      o.bad =
        B.spd === AR.monsters.shambler.spd && B.hp === AR.monsters.shambler.hp && B.nope === undefined && B.onload === undefined;
      META.heavy = true;
      newGame('route');
      aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 3, null));
      A.queue = [];
      A.mons = [];
      A.maxHearts = A.hearts = 50;
      const m = aSpawn('t_combo', 'door'),
        seen = new Set();
      m.elite = null;
      for (let i = 0; i < 30 * 25 && m.st !== 'dead'; i++) (arenaUpdate(1 / 30), seen.add(m.st));
      o.leap = seen.has('leap');
      const n = aSpawn('t_combo', 'door');
      n.elite = null;
      n.st = 'walk';
      n.z = 0.4;
      n.hp = n.maxHp = 400;
      for (let i = 0; i < 80; i++) (aHit(n, 3, { w: 'pistol', zone: 'leg' }), aHit(n, 3, { w: 'pistol', zone: 'arm' }));
      o.limbs = TL.log.events.filter(e => e.e === 'limb' && e.k === 't_combo').length === 2;
      const f0 = A.fires.length;
      aHit(n, 9999, { w: 'pistol' });
      for (let i = 0; i < 40; i++) arenaUpdate(1 / 30);
      o.boom = A.fires.length > f0;
      TL.autosave();
      await new Promise(z => setTimeout(z, 400));
      o.saved = await new Promise(z => TL.count(z));
      return o;
    });
    report('custom: 遊蕩者的外表可以配上突襲和自爆（三樣來自三隻不同的怪）', c.leap && c.boom, JSON.stringify(c));
    report('custom: 自訂的怪有部位破壞（斷腿、廢手）', c.limbs);
    report('custom: 寫錯或沒見過的欄位會被丟掉，不會讓怪壞掉', c.bad);
    report('custom: 遊玩紀錄自動存進瀏覽器', c.saved >= 1, 'saved=' + c.saved);
    // 守家的巨口：那一夜的怪清完才登場、從客廳進來、其他方向沒有怪
    const mw = await p.evaluate(() => {
      const o = {},
        tick = () => (houseUpdate(1 / 30), arenaUpdate(1 / 30)),
        boss = () =>
          A.mons.find(m => m.kind === 'boss') || [].concat(...HS.rooms.map(r => r.store.mons)).find(m => m.kind === 'boss');
      META.heavy = true;
      newGame('house');
      HS.night = AR_H.nights.findIndex(n => n.boss === 'maw');
      houseDusk();
      A.phase = 'wave';
      A.maxHearts = A.hearts = 999;
      houseGo(0);
      o.early = false;
      for (let i = 0; i < 30 * 200 && !HS.bossDone; i++) {
        tick();
        if (boss() && !HS.bossDone) o.early = true; // 登場的那一幀不算
        if (i % 5 === 0) {
          for (const m of A.mons) if (m.st !== 'dead') aHit(m, 1e6, { w: 'pistol', raw: true });
          for (const r of HS.rooms) for (const m of r.store.mons) m.st = 'dead';
        }
      }
      o.entered = HS.bossDone && HS.dawn && !!boss() && A.mons.includes(boss()) && !!AR_H.rooms[HS.cur].boss;
      o.others = 0;
      for (let i = 0; i < 30 * 60; i++) {
        tick();
        const B = boss();
        if (!B || B.st === 'dead') break;
        if (!A.mons.includes(B)) houseGo(HS.rooms.findIndex(r => r.store.mons.includes(B)));
        else if (i % 20 === 0 && B.st !== 'enter') aHit(B, B.maxHp * 0.03, { w: 'pistol', raw: true });
        o.others += HS.out.length;
        for (const r of HS.rooms)
          if (r.i !== HS.cur) o.others += r.store.mons.filter(m => m.kind !== 'boss' && m.st !== 'dead').length;
      }
      for (let i = 0; i < 30 * 15 && A.phase === 'wave'; i++) {
        for (const m of A.mons) if (m.st !== 'dead') aHit(m, 1e6, { w: 'pistol', raw: true });
        tick();
      }
      o.end = A.phase !== 'wave';
      return o;
    });
    report('custom: 守家的巨口在那一夜清完之後才從客廳登場', !mw.early && mw.entered, JSON.stringify(mw));
    report('custom: 巨口在場時其他方向沒有怪，打倒牠就天亮', mw.others === 0 && mw.end, JSON.stringify(mw));
    // 巨口的蓄力重砸：打夠就打斷；血量剛好在階段門檻上、傷害被擋掉的時候也要打得斷
    const bk = await p.evaluate(() => {
      const go = (frac, hits, zone) => {
        META.heavy = true;
        newGame('route');
        enterNode(routeNode(10, 'boss', { boss: 'maw', loc: 'church', variant: null, peek: 0 }));
        A.queue = [];
        A.mons = [];
        const m = aSpawn('boss', 'door');
        for (let i = 0; i < 200 && m.st === 'enter'; i++) arenaUpdate(1 / 30);
        m.hp = m.maxHp * frac;
        m.moved = 9;
        m.st = 'b_wind';
        m.t = 1.3;
        m.poise = 0;
        const c = aMawRing(m);
        for (let i = 0; i < hits; i++)
          aHit(m, m.maxHp * 0.004, zone === 'arm' ? { w: 'smg', hx: c.x, hy: c.y } : { w: 'smg', hx: c.x + 90, hy: c.y + 60 });
        return m.st;
      };
      return { few: go(0.9, 2, 'torso'), body: go(0.9, 5, 'torso'), arm: go(0.9, 2, 'arm'), gate: go(0.6601, 5, 'torso') };
    });
    report(
      'custom: 巨口的重砸打夠就打斷（打拳頭上的黃圈更快），打太少不會',
      bk.few === 'b_wind' && bk.body === 'b_idle' && bk.arm === 'b_idle',
      JSON.stringify(bk),
    );
    report('custom: 巨口血量在階段門檻上時，重砸一樣打得斷', bk.gate === 'b_idle', JSON.stringify(bk));
    // 撲到一半被釘住：摔下來、不會隔空咬到人
    const pn = await p.evaluate(() => {
      META.heavy = true;
      newGame('route');
      aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 3, null));
      A.queue = [];
      A.mons = [];
      A.maxHearts = A.hearts = 50;
      const m = aSpawn('runner', 'door');
      m.elite = null;
      m.st = 'leap';
      m.air = 0.3;
      m.z = m.z0 = 0.5;
      m.hp = m.maxHp = 9999;
      aHit(m, 1, { w: 'nailgun', pin: 2 });
      const z = m.z;
      for (let i = 0; i < 45; i++) arenaUpdate(1 / 30);
      return { hurt: 50 - A.hearts, moved: +(m.z - z).toFixed(2), st: m.st };
    });
    report('custom: 撲到一半被釘住會摔下來，不會留在原地卻照樣咬到人', pn.hurt === 0, JSON.stringify(pn));
    // 守家：打破瓦斯爐之後轉到別的方向——爆炸留在廚房，不會跟著人走
    const gs = await p.evaluate(() => {
      META.heavy = true;
      newGame('house');
      houseDusk();
      A.phase = 'wave';
      A.maxHearts = A.hearts = 20;
      const k = HS.rooms.findIndex(r => AR.stages[r.stage] && r.store.props.some(p => p.kind === 'gastank'));
      houseGo(k);
      const m = aMkMon('shambler', A.stage.ents[0].id, A.stage);
      m.st = 'walk';
      m.z = 0.3;
      A.mons.push(m);
      A.gas = Object.assign({}, AR.props.gastank.gas, { t: 1 });
      houseGo(k === 1 ? 0 : 1);
      const here = aSpawn('shambler', 'door');
      here.hp = here.maxHp = 9999;
      const h0 = A.hearts;
      for (let i = 0; i < 60; i++) (houseUpdate(1 / 30), arenaUpdate(1 / 30));
      return {
        k,
        gasHere: !!A.gas,
        hurt: TL.log.events.some(e => e.e === 'hurt' && e.by === 'gas'),
        away: m.st,
        here: here.hp === 9999,
        fires: HS.rooms[k].store.fires.length,
      };
    });
    report(
      'custom: 瓦斯在你離開的方向爆炸：炸那邊的怪，不炸你和你面前的怪',
      gs.k >= 0 && !gs.hurt && gs.away === 'dead' && gs.here && gs.fires > 0,
      JSON.stringify(gs),
    );
    // 煤氣罐：廚房開局有一罐；在場的爆炸——小怪死、大怪重傷、油桶一起炸、你掉兩心但不會死
    const gt = await p.evaluate(() => {
      META.heavy = true;
      newGame('house');
      const o = { start: HS.rooms.map(r => r.forts.filter(f => f.k === 'gastank').length).join('') };
      houseDusk();
      A.phase = 'wave';
      A.maxHearts = A.hearts = 6;
      houseGo(HS.rooms.findIndex(r => r.forts.some(f => f.k === 'gastank')));
      const mk = k => {
        const m = aSpawn(k, 'door');
        m.st = 'walk';
        m.z = 0.4;
        m.elite = null;
        return m;
      };
      const s = mk('shambler'),
        br = mk('brute'),
        bh = br.hp;
      aHitProp(
        A.props.find(p => p.kind === 'gastank'),
        999,
        'pistol',
      );
      for (let i = 0; i < 100; i++) (houseUpdate(1 / 30), arenaUpdate(1 / 30));
      o.small = s.st;
      o.big = +(1 - br.hp / bh).toFixed(2);
      o.hearts = A.hearts;
      o.barrels = A.props.filter(p => p.kind === 'barrel' && !p.dead).length;
      o.left = HS.rooms[HS.cur].forts.filter(f => f.k === 'gastank').length;
      A.hearts = 1.5;
      A.graceUntil = 0; // 上一次爆炸後的短暫無敵不算
      A.drops = [];
      A.gas = Object.assign({}, AR.props.gastank.gas, { t: 0.01 });
      (houseUpdate(1 / 30), arenaUpdate(1 / 30));
      o.low = A.hearts;
      return o;
    });
    report(
      'custom: 煤氣罐——廚房開局一罐；小怪炸死、大怪重傷、油桶一起炸、炸掉就沒了',
      gt.start === '001' && gt.small === 'dead' && gt.big >= 0.55 && gt.big < 1 && gt.barrels === 0 && gt.left === 0,
      JSON.stringify(gt),
    );
    report('custom: 煤氣爆炸時你在場掉兩心，但最少留半顆心', gt.hearts === 4 && gt.low === 0.5, JSON.stringify(gt));
    // 搜索的寶箱不會被貨架擋住；守家：帶小孩才看得到別的方向；砲塔買了可以自己擺
    const ms = await p.evaluate(() => {
      const o = { hidden: 0 };
      META.heavy = true;
      for (const loc of Object.keys(AR.stages).filter(k => !AR.stages[k].reserved))
        for (let i = 0; i < 6; i++) {
          newGame('route');
          aBegin(routeEnc({ type: 'search', variant: null, loc, dark: false, done: false }, 2, null));
          for (const c of A.props.filter(p => p.kind === 'crate'))
            if (
              A.props.some(
                p => p !== c && (p.P.cover || p.P.block) && p.z > c.z - 0.03 && Math.abs(p.u - c.u) < (p.P.hw + c.P.hw) / 170,
              )
            )
              o.hidden++;
        }
      newGame('house');
      const kid = HS.team.findIndex(c => c.kind === 'kid');
      HS.comp = kid;
      o.kidSees = hSense();
      HS.comp = HS.team.findIndex(c => c.kind === 'fixer');
      o.fixerSees = hSense();
      o.noSensor = !AR_H.devices.sensor;
      A.scrap = 99;
      HS.ap = 2;
      hPlaceOpen(0);
      const it = hPlaceItems().find(x => x.k === 'turret');
      hPlaceClick(it.x + 5, it.y + 5);
      o.hold = HPL.hold && HPL.hold.k;
      o.items = hPlaceItems()
        .map(x => x.k)
        .join();
      const q = aProj(0.3, 0.45);
      hPlaceClick(q.x * 2, q.y * 2);
      o.turAt = HS.rooms[0].turAt && HS.rooms[0].turAt.map(v => +v.toFixed(1)).join();
      state = 'hday';
      A.phase = HPL.phase;
      return o;
    });
    report('custom: 搜索的寶箱不會躲在貨架或掩體後面', ms.hidden === 0, 'hidden=' + ms.hidden);
    report('custom: 守家沒有感應器了，帶小孩才看得到別的方向', ms.noSensor && ms.kidSees && !ms.fixerSees, JSON.stringify(ms));
    report(
      'custom: 砲塔買了之後拿在手上，自己決定擺哪；躲藏櫃不賣了',
      ms.hold === 'turret' && ms.turAt === '0.3,0.5' && ms.items.indexOf('locker') < 0,
      JSON.stringify(ms),
    );
    // 同伴與家裡的機關：小孩永遠跟著、照最近的怪；電工的方向鐵網更強；壁爐是一道火牆；牆上的東西打不破
    const cp = await p.evaluate(() => {
      const o = {},
        tick = n => {
          for (let i = 0; i < n; i++) (houseUpdate(1 / 30), arenaUpdate(1 / 30));
        },
        night = kind => {
          META.heavy = true;
          newGame('house');
          HS.comp = HS.team.findIndex(c => c.kind === kind);
          HS.rooms.forEach(r => r.ents.forEach(e => (e.elec = true)));
          houseDusk();
          A.phase = 'wave';
          A.maxHearts = A.hearts = 50;
          HS.spawnT = 999;
          tick(90);
          A.mons = [];
          HS.out = [];
        };
      night('kid');
      hToggleFollow();
      o.follow = hComp().follow && !housePanelChips().some(c => c.key === 'H');
      HS.rooms[HS.cur].lamps = [false, false, false];
      const far = aSpawn('shambler', 'door'),
        near = aSpawn('shambler', 'door');
      for (const [m, z] of [
        [far, 0.3],
        [near, 0.6],
      ])
        ((m.st = 'walk'), (m.z = z), (m.spd0 = 0.0001));
      tick(6);
      o.light = near.lit > 0 && !(far.lit > 0);
      o.breaks = A.breaks.length;
      const hp = A.props.find(p => p.kind === 'hearth') || (houseGo(1), A.props.find(p => p.kind === 'hearth')),
        f0 = A.fires.length;
      aHitProp(hp, 1, 'pistol');
      o.wall = A.fires.length - f0;
      night('electric');
      const here = HS.rooms[HS.cur],
        other = HS.rooms[(HS.cur + 1) % 3],
        a = { kind: 'shambler', E: here.ents[0], t: 0, arr: 0, hp: 100 },
        b = { kind: 'shambler', E: other.ents[0], t: 0, arr: 0, hp: 100 };
      HS.out.push(a, b);
      tick(30);
      o.fence = +((100 - a.hp) / (100 - b.hp)).toFixed(1);
      return o;
    });
    report('custom: 小孩永遠跟著你，手電筒只照離你最近的那隻', cp.follow && cp.light, JSON.stringify(cp));
    report(
      'custom: 電工所在的方向鐵網電得更痛；壁爐是一整道火牆；家裡牆上的東西打不破',
      cp.fence >= 2 && cp.wall >= 5 && cp.breaks === 0,
      JSON.stringify(cp),
    );
    // 雲端紀錄：平常什麼都不做；有資料庫時把一局切段存進去，接起來要能還原
    const cl = await p.evaluate(async () => {
      const o = { idle: !CLOUD.on && !CLOUD.db },
        docs = {};
      CLOUD.db = { doc: path => ({ set: async d => void (docs[path] = JSON.parse(JSON.stringify(d))) }) };
      CLOUD.chunk = 3000;
      newGame('route');
      aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 2, null));
      for (let i = 0; i < 400; i++) TL.ev('shot', { w: 'pistol', i });
      TL.ev('end', { result: 'quit' });
      TL.autosave();
      await new Promise(z => setTimeout(z, 300));
      const head = Object.keys(docs).find(k => k.split('/').length === 2),
        H = docs[head];
      let text = '';
      for (let i = 0; i < H.parts; i++) text += docs[head + '/parts/p' + i].s;
      const back = JSON.parse(text);
      o.parts = H.parts;
      o.ok = H.result === 'quit' && H.build === TL.log.build && back.events.length === TL.log.events.length && !!H.summary;
      o.small = Object.values(docs).every(d => JSON.stringify(d).length < 200000);
      CLOUD.db = null;
      return o;
    });
    report(
      'custom: 雲端紀錄——平常不作用；有資料庫時切段上傳，接起來能還原',
      cl.idle && cl.parts > 1 && cl.ok && cl.small,
      JSON.stringify(cl),
    );
    // 按鍵看實體按鍵：開著中文輸入法（e.key 是 Process）或大寫鎖定時照樣有反應
    const ky = await p.evaluate(() => {
      const ev = (key, code) => ({ key, code, repeat: false });
      return [
        keyOf(ev('Process', 'KeyR')),
        keyOf(ev('R', 'KeyR')),
        keyOf(ev('ㄐ', 'KeyR')),
        keyOf(ev('Process', 'Digit2')),
        keyOf(ev('Escape', 'Escape')),
        keyOf(ev('ArrowLeft', 'ArrowLeft')),
        keyOf(ev(' ', 'Space')),
      ].join('|');
    });
    report('custom: 開著中文輸入法或大寫鎖定時按鍵照樣有反應', ky === 'r|r|r|2|Escape|ArrowLeft| ', ky);
    // 守家：帶回家的機關（警報器、蒸氣閥…）在佈置畫面可以搬，搬了之後夜裡就在那個位置；不能拆掉
    const dv = await p.evaluate(() => {
      META.heavy = true;
      newGame('house');
      const r = HS.rooms[1];
      r.devs = ['alarm', 'steam'];
      A.scrap = 50;
      hPlaceOpen(1);
      const it = hPlacePlaced().find(o => o.k === 'steam'),
        o = { listed: !!it };
      hPlaceClick(it.x + it.w / 2, it.y + it.h / 2);
      o.hold = HPL.hold && HPL.hold.k;
      o.fort = hplFort(HPL.hold.from);
      const q = aProj(0.2, 0.55);
      hPlaceClick(q.x * 2, q.y * 2);
      o.pos = r.devPos && r.devPos[1] && r.devPos[1].map(v => +v.toFixed(1)).join();
      o.scrap = A.scrap;
      state = 'hday';
      A.phase = HPL.phase;
      houseDusk();
      const pr = r.store.props.find(p => p.kind === 'steam'),
        al = r.store.props.find(p => p.kind === 'alarm');
      o.night = +pr.u.toFixed(1) + ',' + +pr.z.toFixed(1);
      o.other = al.u === AR_H.trips.devAt[0][0];
      return o;
    });
    report(
      'custom: 帶回家的機關可以在佈置畫面搬位置（不能拆）',
      dv.listed &&
        dv.hold === 'steam' &&
        !dv.fort &&
        !!dv.pos &&
        dv.pos.indexOf('0.2,') === 0 &&
        dv.night === dv.pos &&
        dv.other &&
        dv.scrap === 50,
      JSON.stringify(dv),
    );
    // 半空中打爆手榴彈會炸到附近的怪；白天加固和砲塔不花行動；夜裡有 T 電燈的按鈕
    const pp = await p.evaluate(() => {
      const o = {};
      META.heavy = true;
      newGame('route');
      aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 3, null));
      A.queue = [];
      A.mons = [];
      const near = aSpawn('shambler', 'door'),
        far = aSpawn('shambler', 'door');
      for (const [m, u] of [
        [near, 0],
        [far, 0.8],
      ])
        ((m.st = 'walk'), (m.z = 0.5), (m.u = m.tu = u), (m.elite = null));
      const q = aPos(near),
        h = [near.hp, far.hp];
      o.text = aProjPop({ kind: 'nade' }, { x: q.x, y: q.y - 30, r: 6 });
      o.hit = near.hp < h[0] && far.hp === h[1];
      o.none = aProjPop({ kind: 'rock' }, { x: q.x, y: q.y, r: 6 }) === '';
      newGame('house');
      A.scrap = 99;
      HS.ap = 0;
      const E = HS.rooms[1].ents[0],
        acts = hEntActions(E);
      o.freeFort = acts[0].on;
      acts[0].act();
      hPlaceOpen(1);
      o.freeTurret = hPlaceItems().find(x => x.k === 'turret').on;
      state = 'hday';
      A.phase = HPL.phase;
      o.ap = HS.ap;
      houseDusk();
      A.phase = 'wave';
      o.chipT = housePanelChips().some(c => c.key === 'T');
      return o;
    });
    report('custom: 在半空中打爆手榴彈會炸到附近的怪（遠的不會）', pp.hit && pp.none && /炸/.test(pp.text), JSON.stringify(pp));
    report(
      'custom: 守家白天加固入口和買砲塔不花行動；夜裡面板上有 T 電燈',
      pp.freeFort && pp.freeTurret && pp.ap === 0 && pp.chipT,
      JSON.stringify(pp),
    );
    // 訓練場：九課都走得完（用程式代打），打不死，做完記下來
    const tu = await p.evaluate(() => {
      const o = { seen: 0 };
      META.taught = false;
      newGame('tutorial');
      const kill = w => () => {
          for (const m of aFoes()) aHit(m, 1e6, { w, raw: w === 'molotov' });
        },
        acts = [
          kill('pistol'),
          () => TL.ev('shot', { w: 'pistol', hit: 1, crit: 1 }),
          () => aStartReload(),
          kill('shotgun'),
          kill('magnum'),
          kill('molotov'),
          () => aHerb(),
          () =>
            TUT.target &&
            TUT.target.hv &&
            aHit(TUT.target, TUT.target.hv.need + 1, { w: 'magnum', zone: TUT.target.hv.zone, crit: true }),
          () => (aGuardStart(), aPlayerHurt(1, 'shambler'), aGuardEnd()),
        ];
      let n = 0,
        low = 99;
      while (A.obj && !A.obj.done && n++ < 6000) {
        o.seen = Math.max(o.seen, TUT.i + 1);
        if (TUT.doneT <= 0 && n % 15 === 0) acts[TUT.i]();
        (aHook('update', 1 / 30), arenaUpdate(1 / 30));
        low = Math.min(low, A.hearts);
      }
      o.lessons = TUT_LESSONS.length;
      o.done = !!(A.obj && A.obj.done);
      o.alive = A.phase !== 'dead' && low > 0;
      for (let i = 0; i < 200; i++) arenaUpdate(1 / 30);
      o.taught = META.taught === true;
      o.listed = GAME_MODES[0].id === 'tutorial';
      return o;
    });
    report(
      'custom: 訓練場的每一課都走得完、打不死、做完會記下來',
      tu.done && tu.seen === tu.lessons && tu.alive && tu.taught && tu.listed,
      JSON.stringify(tu),
    );
    // 守家 · 小鎮：白天到鎮上、救人、回家；七夜之後最後一天、搭火車、打完列車長才贏
    const sg = await p.evaluate(() => {
      const o = {};
      META.heavy = true;
      newGame('siege');
      A.maxHearts = A.hearts = 80;
      o.start =
        HS.ap === AR_H.townDay.ap &&
        HS.team.every(c => c.missing) &&
        !houseDayButtons().some(b => b.label === '商店' || b.label === '外出');
      HS.rescue = { store: 'kid', gas: 'electric', truck: 'fixer' }; // 測試用固定的位置（實際每一局隨機）
      hTownOpen();
      townGo('final');
      o.locked = state === 'town' && !G.town.modal;
      G.town.seen = { ambush: 1, car: 1, survivor: 1, trader: 1, wreck: 1 };
      const rnd = Math.random;
      Math.random = () => 0.999; // 路上不出事件
      townGo('store');
      Math.random = rnd;
      o.fight = state === 'arena' && A.hooks === SIEGE_FIGHT_HOOKS && HS.ap === AR_H.townDay.ap && HS.townToday === 1; // 去鎮上不花家裡的行動
      const kill = () => {
        for (const m of A.mons) if (m.st !== 'dead' && m.st !== 'enter') aHit(m, 1e7, { w: 'pistol', raw: true });
        if (A.hive) A.hive.hp = 0;
      };
      for (let n = 0; state === 'arena' && A.phase !== 'dead' && n < 20000; n++) {
        kill();
        if (A.perks) aTakePerk(A.perks[0]);
        arenaUpdate(1 / 30);
      }
      o.rescued = state === 'town' && HS.team.some(c => c.kind === 'kid' && !c.dead) && A.hooks !== SIEGE_FIGHT_HOOKS;
      {
        const n = HS.townToday;
        townGo('store'); // 同一個地點今天去過了：去不了
        o.once = state === 'town' && HS.townToday === n && G.town.turns === AR_H.townDay.trips - 1;
        const spots = new Set();
        for (let i = 0; i < 30; i++) (hTownInit(), Object.keys(HS.rescue).forEach(k => spots.add(k + HS.rescue[k]))); // 每一局位置不同
        o.random = spots.size > 6;
        HS.rescue = { store: 'kid', gas: 'electric', truck: 'fixer' };
        HS.team.forEach(c => c.kind === 'kid' && ((c.dead = false), (c.missing = false)));
        HS.townSeen = { store: true };
        o.lv2 = AR_H.townDay.rescueAt.electric === 2 && hTownWho('gas') && (hTownFinish('gas'), !!hTownWho('gas')); // 加油站還沒到第二級：電工還沒救到
        HS.devPick = null;
      }
      G.town.home();
      HS.devPick = null;
      for (let d = 0; d < 8 && !HS.lastDay; d++) {
        houseDusk();
        for (let n = 0; state === 'arena' && A.phase === 'wave' && n < 60000; n++) {
          if (HS.clock > 3) HS.clock = 3;
          HS.out = [];
          for (const r of HS.rooms) for (const m of r.store.mons) m.kind === 'boss' ? houseGo(r.i) : (m.st = 'dead');
          kill();
          if (HS.hv && !HS.hv.done) HS.hv.hp = 0;
          (houseUpdate(1 / 30), arenaUpdate(1 / 30));
          A.hearts = 80;
        }
        if (A.perks) aTakePerk(A.perks[0]);
      }
      o.lastDay = HS.lastDay === true && state === 'hday' && houseDayButtons().some(b => b.go && /車站/.test(b.label));
      hTownLeave();
      if (G.town.modal) {
        const m = G.town.modal;
        G.town.modal = null;
        m.opts[0].act();
      }
      let stations = 0,
        last = '';
      for (let n = 0; state === 'arena' && A.phase !== 'win' && A.phase !== 'dead' && n < 90000; n++) {
        const nm = A.enc && A.enc.waves[0].name;
        if (nm !== last) ((last = nm), stations++);
        kill();
        if (A.perks) aTakePerk(A.perks[0]);
        arenaUpdate(1 / 30);
        A.hearts = 80;
      }
      o.win = A.phase === 'win' && stations >= 2;
      return o;
    });
    report(
      'custom: 守家 · 小鎮——白天的行動固定、沒有同伴、家裡沒有商店和外出；火車鎖到最後一夜之後',
      sg.start && sg.locked,
      JSON.stringify(sg),
    );
    report(
      'custom: 守家 · 小鎮——到鎮上打贏會救到人（位置每局隨機、有的要第二級），打完回到守家的狀態；同一個地點一天只能去一次',
      sg.fight && sg.rescued && sg.once && sg.random && sg.lv2,
      JSON.stringify(sg),
    );
    report('custom: 守家 · 小鎮——七夜之後是最後一天，搭火車打完列車長才贏', sg.lastDay && sg.win, JSON.stringify(sg));
    // 賭場：去一次花一個回合；籌碼、當東西、兩種玩法、莊家的本錢、獎品櫃
    const cs = await p.evaluate(() => {
      const o = {};
      META.heavy = true;
      newGame('town');
      A.scrap = 100;
      const t0 = G.town.turns,
        B = l => casBtns().find(b => b.label.indexOf(l) === 0);
      townGo('casino');
      o.open = state === 'casino' && G.town.turns === t0 - 1;
      B('換 20').act();
      A.herb = 2;
      B('當掉 1 個草藥').act();
      o.chips = casS().chips === 20 + TOWN.casino.pawn.herb && A.scrap === 80 && A.herb === 1;
      const ev = play => {
        let net = 0;
        casS().chips = 1e6;
        for (let i = 0; i < 3000; i++) {
          casS().bank = 1e9;
          const c0 = casS().chips;
          play();
          net += casS().chips - c0;
        }
        return net / 3000 / 10;
      };
      o.bj = +ev(() => {
        casBjDeal(10);
        while (!CAS.done) {
          const s = casSum(CAS.me),
            up = CAS.dl[0].r === 1 ? 11 : Math.min(10, CAS.dl[0].r);
          if (s < 12 || (s < 17 && up >= 7)) casBjHit(false);
          else casBjEnd();
        }
      }).toFixed(2);
      o.hilo = +ev(() => {
        casHiStart(10);
        casHiGuess(CAS.card.r <= 7);
        if (!CAS.done) casHiCash();
      }).toFixed(2);
      casS().chips = 50;
      casS().bank = 4;
      casHiStart(10);
      CAS.card = { r: 7, s: 0 };
      CAS.pot = 500; // 假裝滾得很大：莊家只賠得起本錢
      CAS.wins = 1;
      casHiCash();
      o.bank = casS().chips === 54 && casS().bank === 0;
      CAS.view = 'prize';
      casS().chips = 200;
      const g0 = A.arsenal.length;
      B(aWbase(AR.weaponOrder.find(k => AR.weapons[k].extra && A.arsenal.indexOf(k) < 0)).name).act();
      o.prize = A.arsenal.length === g0 + 1 && casS().chips === 200 - TOWN.casino.prizes.find(p => p.k === 'gun').cost;
      CAS.view = 'lobby';
      B('離開').act();
      o.back = state === 'town' && G.town.cas.chips > 0;
      return o;
    });
    report('custom: 賭場——花一個回合進去、換籌碼和當東西、出來籌碼還在', cs.open && cs.chips && cs.back, JSON.stringify(cs));
    report(
      'custom: 賭場——兩種玩法長期都是小輸（莊家佔一點便宜，但不離譜）',
      cs.bj < 0.03 && cs.bj > -0.12 && cs.hilo < 0.03 && cs.hilo > -0.12,
      JSON.stringify(cs),
    );
    report('custom: 賭場——莊家只賠得起本錢；籌碼可以在獎品櫃換到特殊槍', cs.bank && cs.prize, JSON.stringify(cs));
    // 巨口：咆哮叫來的小怪很少、發狂不叫怪、半血後丟的兩個東西有時間差
    const mw2 = await p.evaluate(() => {
      const o = {};
      META.heavy = true;
      newGame('route');
      enterNode(routeNode(ROUTE.steps, 'boss', { boss: 'maw', loc: 'church', variant: null, peek: 0 }));
      A.queue = [];
      A.mons = [];
      A.maxHearts = A.hearts = 99;
      const m = aSpawn('boss', 'door');
      for (let i = 0; i < 200 && m.st === 'enter'; i++) arenaUpdate(1 / 30);
      m.moved = 9;
      let adds = 0,
        roars = 0;
      const seen = new Set(),
        tick = () => {
          const st = m.st;
          arenaUpdate(1 / 30);
          A.hearts = 99;
          if (m.st === 'b_roar' && st !== 'b_roar') roars++;
          for (const x of A.mons) if (x !== m && !seen.has(x)) (seen.add(x), adds++);
        };
      for (let i = 0; i < 30 * 40; i++) tick();
      o.p1 = roars ? +(adds / roars).toFixed(1) : -1;
      m.hp = m.maxHp * 0.3;
      for (let i = 0; i < 30 * 3; i++) tick();
      o.pack = TL.log.events.filter(e => e.e === 'phase').length && A.bannerSub === '一批怪衝進來了' ? 1 : 0; // 發狂時有沒有另外叫一批
      let gap = -1;
      for (let i = 0; i < 30 * 60 && gap < 0; i++) {
        tick();
        const rocks = A.projs.filter(p => p.kind === 'rock');
        if (rocks.length >= 2) gap = +Math.abs(rocks[0].t - rocks[1].t).toFixed(1);
      }
      o.gap = gap;
      return o;
    });
    report(
      'custom: 巨口咆哮叫來的小怪不多（前半段每次兩三隻），發狂不另外叫怪',
      mw2.p1 >= 0 && mw2.p1 <= 3 && mw2.pack === 0,
      JSON.stringify(mw2),
    );
    report('custom: 巨口半血後丟的兩個東西有時間差，來得及一個一個打', mw2.gap >= 0.8, JSON.stringify(mw2));
    // 同伴躲好了會幫忙：維修工的釘槍會釘住怪、電工的電弧會跳、小孩會丟誘餌；別的方向也打得到
    const sf = await p.evaluate(() => {
      const o = {},
        tick = n => {
          for (let i = 0; i < n; i++) (houseUpdate(1 / 30), arenaUpdate(1 / 30));
        },
        night = kind => {
          META.heavy = true;
          newGame('house');
          HS.comp = HS.team.findIndex(c => c.kind === kind);
          houseDusk();
          A.phase = 'wave';
          A.maxHearts = A.hearts = 99;
          HS.spawnT = 999;
          tick(90);
          A.mons = [];
          HS.out = [];
          const sv = hComp();
          sv.gunT = sv.decoyT = 0.1;
          const a = aSpawn('shambler', 'door'),
            b = aSpawn('shambler', 'door');
          for (const [m, z] of [
            [a, 0.45],
            [b, 0.3],
          ])
            ((m.st = 'walk'), (m.z = z), (m.spd0 = 0.0001), (m.hp = m.maxHp = 500));
          hSvFight(HS.rooms[HS.cur], sv, 0.2, true, A.mons);
          return [a, b];
        };
      let [a, b] = night('fixer');
      o.nail = a.hp < 500 && a.rootT > 0 && b.hp === 500;
      [a, b] = night('electric');
      o.arc = a.hp < 500 && b.hp < 500 && 500 - b.hp < 500 - a.hp;
      night('kid');
      o.decoy = A.gadgets.some(g => g.k === 'decoy');
      const other = HS.rooms[(HS.cur + 1) % 3],
        m = aMkMon('shambler', AR.stages[other.stage].ents[0].id, AR.stages[other.stage]);
      m.st = 'walk';
      m.z = 0.4;
      m.hp = m.maxHp = 500;
      other.store.mons.push(m);
      hSvFight(other, Object.assign({}, hComp(), { K: AR_H.survivors.kinds.fixer, gunT: 0.1 }), 0.2, false, other.store.mons);
      o.away = m.hp < 500;
      return o;
    });
    report(
      'custom: 同伴躲好了會幫忙——維修工釘住最近的怪、電工的電弧會跳到下一隻、小孩丟誘餌',
      sf.nail && sf.arc && sf.decoy,
      JSON.stringify(sf),
    );
    report('custom: 同伴在你沒看著的方向也打得到怪', sf.away, JSON.stringify(sf));
    // 護甲（通用）與防暴警察的分級；油罐的閥門
    const ar2 = await p.evaluate(() => {
      const o = {},
        fresh = tier => {
          META.heavy = true;
          newGame('route');
          aBegin(routeEnc({ type: 'defend', variant: null, loc: 'church', dark: false, done: false }, 3, null));
          A.queue = [];
          A.mons = [];
          A.enc.tier = tier;
        };
      o.tiers = [1, 2, 3, 4]
        .map(t => {
          fresh(t);
          const m = aSpawn('riot', 'door');
          return (
            Object.keys(xArmor(m)).length +
            (xTv(m, 'baton') ? 'b' : '') +
            (xTv(m, 'bang') ? 'f' : '') +
            (xTv(m, 'shield') ? 's' : '')
          );
        })
        .join();
      fresh(4);
      o.soldier = Object.keys(xArmor(aSpawn('soldier', 'door'))).length;
      fresh(1);
      const m = aSpawn('riot', 'door');
      m.st = 'walk';
      m.z = 0.5;
      const z = Object.keys(xArmor(m))[0],
        bare = ['torso', 'leg'].find(k => k !== z),
        hit = (zone, w, raw) => {
          const h = m.hp;
          aHit(m, 5, { w, raw, zone: zone === 'head' ? 'torso' : zone, crit: zone === 'head' });
          return +(h - m.hp).toFixed(1);
        };
      o.bare = hit(bare, 'pistol');
      o.plated = hit(z, 'pistol');
      o.boom = hit(z, 'grenade', true);
      let n = 0;
      while (xArmor(m)[z] > 0 && n++ < 60) hit(z, 'magnum');
      o.broke = n < 10 && hit(z, 'pistol') === o.bare;
      enterNode(routeNode(ROUTE.steps, 'boss', { boss: 'tanker', loc: 'gas', variant: null, peek: 0 }));
      A.queue = [];
      A.mons = [];
      A.maxHearts = A.hearts = 99;
      const t = aSpawn('tanker', 'door');
      for (let i = 0; i < 300 && t.st === 'enter'; i++) arenaUpdate(1 / 30);
      t.ph = 9;
      const v = xValves(t)[0];
      for (let i = 0; i < 200 && !xValves(t)[0].open; i++) aHit(t, 4, { w: 'smg', hx: v.x, hy: v.y });
      o.open = xValves(t)[0].open && t.leak === 1;
      const v2 = xValves(t)[0],
        h1 = t.hp;
      aHit(t, 10, { w: 'pistol', hx: v2.x, hy: v2.y });
      const onOpen = h1 - t.hp,
        h2 = t.hp;
      aHit(t, 10, { w: 'pistol', hx: v2.x + 60, hy: v2.y + 40 });
      o.weak = onOpen > (h2 - t.hp) * 5;
      for (let i = 0; i < 30 * (AR.monsters.tanker.tanker.valveOpen + 1); i++) (arenaUpdate(1 / 30), (A.hearts = 99));
      o.closed = !xValves(t)[0].open && !t.leak;
      return o;
    });
    report(
      'custom: 防暴警察一開始就有電擊棒和一片護甲，每升一級多一片，再來是閃光彈和盾；4 級士兵有三片',
      ar2.tiers === '1b,2b,3bf,3bfs' && ar2.soldier === 3,
      JSON.stringify(ar2),
    );
    report(
      'custom: 護甲——打在有護甲的部位傷害大減，爆炸不管護甲，麥格農幾發就打碎、碎了就正常受傷',
      ar2.plated < ar2.bare * 0.3 && ar2.boom === ar2.bare && ar2.broke,
      JSON.stringify(ar2),
    );
    report('custom: 油罐——閥門打開後是弱點，過一陣子會自己合上', ar2.open && ar2.weak && ar2.closed, JSON.stringify(ar2));
    // 蟲巢的三個階段：繭 → 探頭（橫掃酸液，可以打斷）→ 飛蟲（到處飛、產卵、吐酸與突刺）
    const ns = await p.evaluate(() => {
      const o = {},
        run = (sec, fn) => {
          for (let i = 0; i < 30 * sec; i++) (arenaUpdate(1 / 30), (A.hearts = 99), fn && fn());
        },
        hurts = k => TL.log.events.filter(e => e.e === 'hurt' && e.by === k).length;
      META.heavy = true;
      newGame('route');
      enterNode(routeNode(ROUTE.steps, 'boss', { boss: 'nest', loc: 'church', variant: null, peek: 0 }));
      A.queue = [];
      A.mons = [];
      A.maxHearts = A.hearts = 99;
      const m = aSpawn('nest', 'door');
      for (let i = 0; i < 300 && m.st === 'enter'; i++) arenaUpdate(1 / 30);
      run(4);
      o.cocoon = !m.headOut && !m.fly;
      m.hp = m.maxHp * 0.6;
      run(2);
      o.head = m.headOut === true && !m.fly;
      let blinded = false;
      run(AR.nest.head.first + AR.nest.head.wind + AR.nest.head.sweep + 6, () => (blinded = blinded || A.acid > 0));
      o.sweep = hurts('nestacid') >= 1 && blinded;
      A.acid = A.blindT = A.sporeT = A.stunT = A.rootT = 0;
      m.lance = null;
      m.sweepT = 0.01;
      run(0.2);
      o.prep = !!(m.prep && m.prep.k === 'sweep');
      const h0 = hurts('nestacid');
      if (m.prep) aHit(m, m.prep.need + 1, { w: 'magnum' });
      run(3);
      o.broken = hurts('nestacid') === h0;
      m.prep = null;
      m.sweep = null;
      m.guardT = 0;
      m.hp = m.maxHp * 0.3;
      run(2);
      o.fly = !!m.fly && m.hideSprite === true;
      const us = new Set(),
        ks = new Set();
      let eggs = 0;
      run(30, () => {
        us.add(Math.round(m.u * 5));
        if (m.prep) ks.add(m.prep.k);
        eggs = Math.max(eggs, A.props.filter(p => p.P.egg && !p.dead).length);
      });
      o.moves = us.size >= 4;
      o.attacks = ks.has('spit') && ks.has('lunge') && hurts('sting') >= 1;
      o.eggs = eggs >= 2;
      return o;
    });
    report(
      'custom: 蟲巢——血量掉到三分之二探出頭、橫掃的酸液會傷人並糊住畫面，蓄力時打夠就打斷',
      ns.cocoon && ns.head && ns.sweep && ns.prep && ns.broken,
      JSON.stringify(ns),
    );
    report(
      'custom: 蟲巢——血量掉到三分之一破繭飛出來：到處換位置、產卵、輪流吐酸和突刺',
      ns.fly && ns.moves && ns.attacks && ns.eggs,
      JSON.stringify(ns),
    );
    report('custom: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
  async weapons(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    await p.addScriptTag({ path: path.join(__dirname, 'bot.js') });
    const W = ['pistol', 'shotgun', 'smg', 'magnum'],
      T = {};
    for (const s of await p.evaluate(() => BOT.scenarios)) {
      T[s] = {};
      for (const w of W) T[s][w] = await p.evaluate(([s, w]) => BOT.scenario(s, w, 12), [s, w]); // 每個情境跑 12 次取平均（5 次的話誤差有半秒）
    }
    console.log('  情境（清場秒數/掉心）  ' + W.join(' | '));
    for (const s in T) console.log('  ' + s.padEnd(5, '　') + W.map(w => T[s][w].t + '/' + T[s][w].lost).join(' | '));
    const best = (s, w) => W.every(o => o === w || T[s][w].t <= T[s][o].t + 0.5);
    report('weapons: 貼臉一群時散彈槍是最快的那一組（和最快的差不到半秒）', best('貼臉一群', 'shotgun'));
    report(
      'weapons: 遠處散開時散彈槍最慢',
      W.every(o => T['遠處散開'].shotgun.t >= T['遠處散開'][o].t),
    );
    report(
      'weapons: 快怪群時衝鋒槍掉最少血',
      W.every(o => T['快怪群'].smg.lost <= T['快怪群'][o].lost),
    );
    report('weapons: 排成一線時麥格農比手槍快', T['排成一線'].magnum.t < T['排成一線'].pistol.t);
    report('weapons: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
  async play(b) {
    const { p, errors } = await page(b, 'triggore_prototype.html');
    await p.addScriptTag({ path: path.join(__dirname, 'bot.js') });
    // 開局的規則（看資料，不靠模擬）：自動玩家瞄得比人準，第一場太難它不一定會死，所以直接檢查設定
    const open = await p.evaluate(() => {
      const bad = [];
      for (const id in TOWN.places) {
        const L = TOWN.places[id].levels;
        if (L && (L[0].boss || L[0].enc === 'elite' || (L[0].variant && L[0].variant !== 'timed')))
          bad.push(TOWN.places[id].name + '第一次去是' + (L[0].variant || L[0].enc));
      }
      if (TOWN.depth[0] > 2) bad.push('小鎮起始難度 ' + TOWN.depth[0]);
      // 每一種玩法在起始難度的內容：不能有突發事件、菁英、首領、巨怪，湧入同時在場的數量不能比平常多太多
      META.heavy = true;
      newGame('route');
      for (const [type, variant] of [
        ['defend', null],
        ['defend', 'rush'],
        ['defend', 'survive'],
        ['defend', 'timed'],
        ['search', null],
        ['repair', null],
      ])
        for (let i = 0; i < 20; i++) {
          const e = routeEnc({ type, variant, loc: 'church', dark: false, done: false }, TOWN.depth[0], null),
            ks = [].concat(...e.waves.map(w => w.events.map(x => x.k)), (e.endless && e.endless.pool) || []),
            tag = (variant || type) + '：';
          if (e.events) bad.push(tag + '有突發事件');
          if (e.elite) bad.push(tag + '是菁英關');
          if (ks.some(k => AR.monsters[k].big || AR.monsters[k].necro)) bad.push(tag + '有巨怪或首領');
          if (e.endless && e.endless.cap > aMaxAlive() * 1.5) bad.push(tag + '同時在場上限 ' + e.endless.cap);
        }
      if (AR.elite.fromDepth <= TOWN.depth[0]) bad.push('起始難度就可能出菁英');
      // 守家夜裡的按鍵不能互相撞（鐵網曾經和「同伴跟著」都是 H）
      const keys = Object.values(HG_DATA.house.devices)
        .map(d => d.key)
        .concat(
          ['h', 't', 'e', 'a', 'd', 'n', 'r', 'q'],
          AR.beltKeys.map(k => k.toLowerCase()),
        );
      if (new Set(keys).size !== keys.length) bad.push('守家的按鍵重複：' + keys.join(''));
      if (AR.goals.timed.bossFrom[0] <= TOWN.depth[0] || AR.goals.timed.eliteFrom <= TOWN.depth[0])
        bad.push('限時玩法在起始難度就會出首領或指定菁英');
      if (AR.goals.hunt.necro.from < 4) bad.push('獵殺從難度 ' + AR.goals.hunt.necro.from + ' 就可能是喚屍者');
      if (routeDepth(0) > 1 || routeDepth(1) > 2) bad.push('撤離路線前兩站的難度 ' + routeDepth(0) + '、' + routeDepth(1));
      return [...new Set(bad)];
    });
    report('play: 開局是暖身（第一次去的地點是單純的玩法、難度低）', open.length === 0, open.join('；'));
    for (const [name, fn, n] of [
      ['arena', 'arena', 4],
      ['arena（一般）', 'arenaHeavy', 3],
      ['route', 'route', 6],
      ['town', 'town', 6],
      ['house', 'house', 4],
      ['house（簡單）', 'houseEasy', 4],
    ]) {
      let wins = 0,
        stuck = 0,
        opener = 0; // 第一場就死了幾局
      const notes = [];
      for (let i = 0; i < n; i++) {
        const r = await p.evaluate(f => BOT[f](), fn);
        if (r.win) wins++;
        if (r.stuck) stuck++;
        if (!r.win && r.cleared === 0) opener++;
        notes.push(
          (r.win ? '勝' : '敗') +
            (r.wave ? '@波' + r.wave : r.night ? '@夜' + r.night : '@節點' + r.cleared) +
            ' 剩' +
            r.hearts +
            '心 同畫面最多' +
            r.maxOn,
        );
      }
      console.log('  ' + name + '：' + notes.join('｜'));
      report('play: ' + name + ' 跑 ' + n + ' 局沒有卡住', stuck === 0, '自動玩家勝 ' + wins + '/' + n + '（僅供版本間比較）');
      // 第一場是暖身：自動玩家如果常常第一場就死，代表開局的難度出了問題（v93 的小鎮就是這樣）
      if (name === 'route' || name === 'town')
        report('play: ' + name + ' 第一場不該常常就死', opener * 2 <= n, '第一場就死 ' + opener + '/' + n + ' 局');
    }
    report('play: 沒有 JavaScript 錯誤', errors.length === 0, errors.join(' | '));
    await p.context().close();
  },
};
(async () => {
  const groups = {
      all: Object.keys(SUITES),
      quick: ['quality', 'smoke', 'stages', 'editor', 'audio', 'perf', 'custom'],
      play: ['weapons', 'play'],
    },
    list = groups[which] || [which];
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const s of list) {
    if (!SUITES[s]) {
      console.log('沒有這個項目：' + s);
      failed++;
      continue;
    }
    console.log('== ' + s + ' ==');
    try {
      await SUITES[s](browser);
    } catch (e) {
      report(s + ': 執行中斷', false, e.message.split('\n')[0]);
    }
  }
  await browser.close();
  console.log('\n' + results.filter(r => r[1]).length + ' 項通過，' + failed + ' 項失敗');
  process.exit(failed ? 1 : 0);
})();
