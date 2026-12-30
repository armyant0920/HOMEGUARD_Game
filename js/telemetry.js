'use strict';
/* 遊玩紀錄：把一局的過程記成可下載的 JSON，供事後分析平衡與手感。
   TL.ev(type,data)  記一筆事件（自動帶時間 t，秒）
   TL.snap(fn)       每 0.5 秒呼叫 fn() 取一份狀態快照
   TL.mark(note)     玩家按 B 留下「這一刻」的標記
   TL.download()     下載 homeguard_log_*.json（結尾附自動統計 summary）
   事件型別：start/end、enc(遭遇開始/結束)、shot(w,hit,crit,kill,n)、kill(k,w)、hurt(n,by)、spawn(k)、
            pick、board、throw、melee、reload(perfect)、day(行動)、node、perk、mark。 */
const TL = {
  log: null,
  t: 0,
  snapT: 0,
  start(mode, meta) {
    this.log = {
      format: 'homeguard-playlog',
      version: 1,
      build: 'v111',
      mode,
      meta: Object.assign({ hard: META.heavy !== false }, meta), // hard＝一般難度（false＝簡單）
      started: new Date().toISOString(),
      events: [],
      snaps: [],
    };
    this.t = 0;
    this.snapT = 0;
    this.dmgBy = {};
    this.ev('start', { mode });
  },
  tick(dt, snapFn) {
    if (!this.log) return;
    this.t += dt;
    this.snapT -= dt;
    if (this.snapT <= 0 && snapFn) {
      this.snapT = 0.5;
      const s = snapFn();
      if (s) {
        s.t = +this.t.toFixed(2);
        if (this.log.snaps.length < 6000) this.log.snaps.push(s);
      }
    }
  },
  ev(type, d) {
    if (!this.log || this.log.events.length > 60000) return;
    const e = d ? Object.assign({}, d, { t: +this.t.toFixed(2), e: type }) : { t: +this.t.toFixed(2), e: type }; // 時間和種類一定是紀錄自己的，資料裡同名的欄位蓋不掉
    this.log.events.push(e);
  },
  /* 每把槍造成的傷害（只累計，不記成事件）。開槍數會高估手槍，傷害佔比比較準 */
  dmg(w, n) {
    if (this.log) this.dmgBy[w] = (this.dmgBy[w] || 0) + n;
  },
  mark(note) {
    this.ev('mark', { note: note || '' });
  },
  summary() {
    const L = this.log,
      S = { duration: +this.t.toFixed(1), weapons: {}, killsByKind: {}, hurtBy: {}, marks: 0, maxOnScreen: 0 };
    for (const e of L.events) {
      if (e.e === 'shot') {
        const w = (S.weapons[e.w] = S.weapons[e.w] || { shots: 0, hits: 0, crits: 0, kills: 0, multi: 0 });
        w.shots++;
        if (e.hit) w.hits++;
        if (e.crit) w.crits++;
        if (e.n > 1) w.multi++;
      } else if (e.e === 'kill') {
        S.killsByKind[e.k] = (S.killsByKind[e.k] || 0) + 1;
        if (e.w && !S.weapons[e.w]) S.weapons[e.w] = { shots: 0, hits: 0, crits: 0, kills: 0, multi: 0 };
        if (e.w) S.weapons[e.w].kills++; // 從擊殺事件算：連鎖、爆炸殺的也算在那把槍上
      } else if (e.e === 'hurt') {
        S.hurtBy[e.by || '?'] = (S.hurtBy[e.by || '?'] || 0) + (e.n || 1);
      } else if (e.e === 'mark') S.marks++;
    }
    for (const k in S.weapons) {
      const w = S.weapons[k];
      w.accuracy = w.shots ? +(w.hits / w.shots).toFixed(2) : 0;
      w.critRate = w.hits ? +(w.crits / w.hits).toFixed(2) : 0;
    }
    for (const s of L.snaps) if (s.n > S.maxOnScreen) S.maxOnScreen = s.n;
    S.dmgBy = {};
    for (const k in this.dmgBy || {}) S.dmgBy[k] = Math.round(this.dmgBy[k]); // 每把槍的總傷害
    return S;
  },
  download() {
    if (!this.log) return false;
    const out = Object.assign({}, this.log, { summary: this.summary(), ended: new Date().toISOString() });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    a.download = 'homeguard_log_' + this.log.mode + '_' + this.log.started.replace(/[:.]/g, '-').slice(0, 19) + '.json';
    a.click();
    return true;
  },
};
