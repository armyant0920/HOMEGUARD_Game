'use strict';
/* 背景音樂引擎：讀 data/music.js 的樂譜配方，用 Web Audio 排程播放（沒有音檔）。
   MUSIC.play(場合)      切到那個場合的曲子（淡出舊的、淡入新的）；場合對應在 HG_DATA.music.use
   MUSIC.setIntensity(k) 緊張度 0..1，聲部的 from 高於它的不會出聲
   MUSIC.preview(track)  編輯器用：直接播一份曲子資料
   玩家改過的曲子存在 localStorage('homeguard:music')，蓋在內建的上面。 */
const MUSIC_KEY = 'homeguard:music';
function customMusic() {
  try {
    return JSON.parse(localStorage.getItem(MUSIC_KEY) || '{}');
  } catch (e) {
    return {};
  }
}
let MUSIC_OVR = customMusic();
function trackFor(id) {
  return MUSIC_OVR[id] || HG_DATA.music.tracks[id];
}
function saveTrack(id, t) {
  MUSIC_OVR = customMusic();
  if (t) MUSIC_OVR[id] = t;
  else delete MUSIC_OVR[id];
  try {
    localStorage.setItem(MUSIC_KEY, JSON.stringify(MUSIC_OVR));
  } catch (e) {}
}
const NOTE_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteHz(n) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  if (!m) return 0;
  const semi = NOTE_SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0),
    midi = (+m[3] + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}
/* 曲子檢查：回傳問題清單（空＝合格） */
function checkTrack(t) {
  const out = [];
  if (!t || typeof t !== 'object') return ['不是一首曲子'];
  if (typeof t.bpm !== 'number' || t.bpm < 30 || t.bpm > 240) out.push('bpm 要在 30～240 之間');
  if (t.volume !== undefined && (typeof t.volume !== 'number' || t.volume < 0 || t.volume > 1)) out.push('volume 要在 0～1 之間');
  if (!Array.isArray(t.voices) || !t.voices.length) return out.concat('至少要有一個聲部');
  if (t.voices.length > 12) out.push('最多 12 個聲部');
  t.voices.forEach((v, i) => {
    const w = '第 ' + (i + 1) + ' 個聲部' + (v && v.name ? '（' + v.name + '）' : '');
    if (!v || typeof v !== 'object') {
      out.push(w + '不是物件');
      return;
    }
    if (['sine', 'square', 'sawtooth', 'triangle', 'noise'].indexOf(v.wave) < 0)
      out.push(w + '的 wave 要是 sine、square、sawtooth、triangle、noise');
    if (typeof v.pattern !== 'string' || !v.pattern.trim()) {
      out.push(w + '沒有 pattern');
      return;
    }
    const toks = v.pattern.trim().split(/\s+/);
    if (toks.length > 256) out.push(w + '的 pattern 最多 256 格');
    for (const k of toks) {
      if (k === '.' || k === '-' || k === 'x') continue;
      for (const n of k.split('+'))
        if (!noteHz(n)) {
          out.push(w + '的 pattern 有看不懂的格子「' + k + '」（音名像 C2、F#3、Bb1）');
          return;
        }
    }
    for (const [key, lo, hi] of [
      ['gain', 0, 1],
      ['attack', 0, 8],
      ['release', 0, 8],
      ['slide', 0.05, 4],
      ['from', 0, 1],
      ['pan', -1, 1],
    ])
      if (v[key] !== undefined && (typeof v[key] !== 'number' || v[key] < lo || v[key] > hi))
        out.push(w + '的 ' + key + ' 要在 ' + lo + '～' + hi + ' 之間');
  });
  return out;
}
const MUSIC_FORMAT = `背景音樂是一份 JSON「樂譜配方」，在瀏覽器用 Web Audio 即時合成，沒有音檔。
{
  "name": 曲名, "when": 什麼時候播（說明用）,
  "bpm": 30..240, "volume": 0..1,
  "echo": { "steps": 回音延遲幾格, "feedback": 0..0.8, "mix": 0..1 }（選填）,
  "voices": [ 最多 12 個聲部，同時循環播放：
    {
      "name": 聲部名稱,
      "wave": "sine" | "square" | "sawtooth" | "triangle" | "noise",
      "pattern": "用空白分開的一串格子，一拍 4 格（十六分音符），會自己循環",
      "gain": 0..1, "attack": 秒（淡入）, "release": 秒（放開後淡出）,
      "slide": 音高在這個音裡滑到原本的幾倍（鼓聲用，例如 0.3）,
      "filter": { "type": "lowpass" | "highpass" | "bandpass", "freq": Hz, "q": 0.1..30 },
      "vibrato": { "rate": 每秒幾次, "depth": Hz }, "pan": -1..1,
      "from": 0..1（緊張度到多少才加入；不寫＝一直都在）
    }
  ]
}
pattern 的格子：音名（C2、F#3、Bb1；用 + 疊和弦，如 D3+F3+A3）｜ . 休止｜ - 延長前一個音｜ x 敲一下（noise 聲部用）。
各聲部的 pattern 長度可以不同，疊起來會產生變化。大鼓＝sine 加 slide 0.3、短 release；小鼓＝noise 加 bandpass 1800；小鈸＝noise 加 highpass 7000。
恐怖感的做法：小調、半音與三全音（D 配 Ab）、很低的長音、很高的細微顫音、不規則的休止。緊張度高才出現的聲部用 from。`;
const MUSIC = {
  cur: null,
  curId: null,
  want: null,
  intensity: 0,
  target: 0,
  timer: null,
  /* 遊戲用：切到某個場合 */
  play(use) {
    const id = HG_DATA.music.use[use] || use;
    if (this.want === id) return;
    this.want = id;
    this._switch(trackFor(id), id);
  },
  stop() {
    this.want = null;
    this._switch(null, null);
  },
  preview(track) {
    this.want = '__preview';
    this._switch(track, '__preview');
  },
  setIntensity(k) {
    this.target = Math.max(0, Math.min(1, k));
  },
  _switch(track, id) {
    const a = audio();
    if (this.cur) {
      const c = this.cur;
      c.dead = true;
      if (a) {
        c.out.gain.cancelScheduledValues(a.currentTime);
        c.out.gain.setTargetAtTime(0, a.currentTime, 0.35);
        setTimeout(() => {
          try {
            c.out.disconnect();
          } catch (e) {}
        }, 2500);
      }
    }
    this.cur = null;
    this.curId = id;
    if (!track || !a) return;
    const out = a.createGain();
    out.gain.value = 0;
    out.connect(audioOut(a));
    const bus = a.createGain();
    bus.connect(out);
    if (track.echo) {
      const d = a.createDelay(2),
        fb = a.createGain(),
        mx = a.createGain(),
        step = 60 / track.bpm / 4;
      d.delayTime.value = Math.min(1.9, step * (track.echo.steps || 3));
      fb.gain.value = Math.min(0.8, track.echo.feedback || 0.3);
      mx.gain.value = track.echo.mix || 0.3;
      bus.connect(d);
      d.connect(fb);
      fb.connect(d);
      d.connect(mx);
      mx.connect(out);
    }
    const voices = track.voices.map(v => {
      const g = a.createGain();
      g.gain.value = 1;
      let node = g;
      if (v.filter) {
        const f = a.createBiquadFilter();
        f.type = v.filter.type;
        f.frequency.value = v.filter.freq;
        f.Q.value = v.filter.q || 1;
        node.connect(f);
        node = f;
      }
      if (v.pan && a.createStereoPanner) {
        const p = a.createStereoPanner();
        p.pan.value = v.pan;
        node.connect(p);
        node = p;
      }
      node.connect(bus);
      return { v, in: g, toks: v.pattern.trim().split(/\s+/) };
    });
    this.cur = { track, out, voices, step: 0, next: a.currentTime + 0.08, dead: false };
    if (!this.timer) this.timer = setInterval(() => this._tick(), 40);
    this._tick();
  },
  _tick() {
    const a = AC,
      c = this.cur;
    if (!a) return;
    this.intensity += (this.target - this.intensity) * 0.06;
    if (!c || c.dead) return;
    const vol = AUD.mute ? 0 : AUD.music * (c.track.volume === undefined ? 0.8 : c.track.volume);
    c.out.gain.setTargetAtTime(vol, a.currentTime, 0.4);
    const stepDur = 60 / c.track.bpm / 4;
    if (c.next < a.currentTime - 0.5) c.next = a.currentTime + 0.05; // 分頁被暫停後回來：直接從現在接著排
    while (c.next < a.currentTime + 0.18) {
      for (const vc of c.voices) {
        const v = vc.v,
          n = vc.toks.length,
          tok = vc.toks[c.step % n];
        if (tok === '.' || tok === '-') continue;
        if ((v.from || 0) > this.intensity + 0.001) continue;
        let len = 1;
        while (len < n && vc.toks[(c.step + len) % n] === '-') len++;
        const s = c.next,
          hold = len * stepDur,
          att = Math.min(v.attack === undefined ? 0.005 : v.attack, hold),
          rel = v.release === undefined ? 0.15 : v.release,
          e = s + hold + rel,
          pk = Math.max(0.0001, v.gain === undefined ? 0.2 : v.gain);
        const notes = tok === 'x' ? [0] : tok.split('+').map(noteHz);
        for (const hz of notes) {
          const g = a.createGain();
          g.gain.setValueAtTime(0.0001, s);
          g.gain.linearRampToValueAtTime(pk / Math.sqrt(notes.length), s + att);
          g.gain.setValueAtTime(pk / Math.sqrt(notes.length), s + Math.max(att, hold));
          g.gain.exponentialRampToValueAtTime(0.0001, e);
          let src;
          if (v.wave === 'noise') {
            src = a.createBufferSource();
            src.buffer = noiseBuf(a);
            src.loop = true;
          } else {
            src = a.createOscillator();
            src.type = v.wave;
            src.frequency.setValueAtTime(hz || 110, s);
            if (v.slide)
              src.frequency.exponentialRampToValueAtTime(Math.max(20, (hz || 110) * v.slide), s + Math.min(hold + rel, 0.25));
            if (v.vibrato) {
              const l = a.createOscillator(),
                lg = a.createGain();
              l.frequency.value = v.vibrato.rate;
              lg.gain.value = v.vibrato.depth;
              l.connect(lg);
              lg.connect(src.frequency);
              l.start(s);
              l.stop(e + 0.05);
            }
          }
          src.connect(g);
          g.connect(vc.in);
          src.start(s);
          src.stop(e + 0.05);
        }
      }
      c.step++;
      c.next += stepDur;
    }
  },
};
/* 依遊戲狀態選曲與算緊張度（js/main.js 每幀呼叫） */
function musicUpdate() {
  let use = 'title',
    k = 0;
  if (state === 'title') use = 'title';
  else if (SCREENS[state]) use = SCREENS[state].music;
  else if (state === 'arena' && A && A.enc) {
    const W0 = A.enc.waves[Math.max(0, A.wave)] || {};
    if (A.phase === 'perk' || A.phase === 'clear')
      use = null; // 選強化時沿用剛才的曲子
    else if (A.hive) use = 'boss_hive';
    else if (W0.boss) use = 'boss_maw';
    else {
      // 場景有自己的曲子就播它；突然熄燈（比場景原本暗很多）才換成熄燈的曲子
      const own = HG_DATA.music.use['stage_' + A.stageId] ? 'stage_' + A.stageId : null,
        sudden = A.darkTarget > 0.5 && A.darkTarget > (A.stage.dark || 0) + 0.1;
      use = sudden || (!own && A.darkTarget > 0.5) ? 'dark' : own || 'combat';
    }
    k = Math.min(1, aFoes().length / 9) * 0.75 + ((A.maxHearts - A.hearts) / A.maxHearts) * 0.35;
  } else if (state === 'paused') use = null;
  if (A && state === 'arena' && (A.phase === 'dead' || A.phase === 'win')) use = 'title';
  if (use && AC) MUSIC.play(use);
  MUSIC.setIntensity(k);
}
