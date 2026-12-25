'use strict';
/* 音效：播放 data/sounds.js 的「合成配方」（格式與 proxy-war 相同），玩家在編輯器改過的配方存在瀏覽器、蓋在內建的上面。
   sfx.名稱() 播一個聲音；想指定左右聲道或音量時，先設 SND.pan / SND.vol 再播，播完改回來。
   音量與靜音存在 localStorage('homeguard:audio')。 */
let AC = null;
function audio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {}
  }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
/* 所有聲音都先進總輸出（壓限器），避免很多聲音疊在一起時爆音 */
let AOUT = null;
function audioOut(a) {
  if (!AOUT || AOUT.context !== a) {
    const c = a.createDynamicsCompressor();
    c.threshold.value = -14;
    c.ratio.value = 6;
    c.attack.value = 0.004;
    c.release.value = 0.2;
    c.connect(a.destination);
    AOUT = a.createGain();
    AOUT.gain.value = 0.9;
    AOUT.connect(c);
  }
  return AOUT;
}
const AUD = { sfx: 0.8, music: 0.6, mute: false };
try {
  Object.assign(AUD, JSON.parse(localStorage.getItem('homeguard:audio') || '{}'));
} catch (e) {}
function saveAud() {
  try {
    localStorage.setItem('homeguard:audio', JSON.stringify(AUD));
  } catch (e) {}
}
const SND = { pan: 0, vol: 1 }; // 播放當下的聲道(-1..1)與音量倍率
const SOUND_KEY = 'homeguard:sounds';
function customSounds() {
  try {
    return JSON.parse(localStorage.getItem(SOUND_KEY) || '{}');
  } catch (e) {
    return {};
  }
}
let SOUND_OVR = customSounds();
function soundFor(id) {
  return SOUND_OVR[id] || HG_DATA.sounds.recipes[id];
}
function saveSound(id, r) {
  SOUND_OVR = customSounds();
  if (r) SOUND_OVR[id] = r;
  else delete SOUND_OVR[id];
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify(SOUND_OVR));
  } catch (e) {}
}
/* 配方檢查：回傳問題清單（空＝合格）。規則與 proxy-war 的 recipe.ts 相同 */
function checkRecipe(r) {
  const out = [],
    num = (v, lo, hi, what, opt) => {
      if (v === undefined && opt !== false) return;
      if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) out.push(what + ' 要在 ' + lo + '～' + hi + ' 之間');
    };
  if (!r || typeof r !== 'object') return ['不是一個音效'];
  num(r.volume, 0, 1, '音量');
  num(r.vary, 0, 0.5, '隨機音高');
  if (!Array.isArray(r.layers) || !r.layers.length) return out.concat('至少要有一層聲音');
  if (r.layers.length > 8) out.push('最多 8 層');
  r.layers.forEach((l, i) => {
    const w = '第 ' + (i + 1) + ' 層';
    if (!l || typeof l !== 'object') {
      out.push(w + '不是物件');
      return;
    }
    if (['sine', 'square', 'sawtooth', 'triangle', 'noise'].indexOf(l.wave) < 0)
      out.push(w + '的 wave 要是 sine、square、sawtooth、triangle、noise');
    num(l.start, 0, 4, w + '的 start');
    num(l.duration, 0.005, 4, w + '的 duration', false);
    num(l.freq, 20, 16000, w + '的 freq');
    num(l.freqEnd, 20, 16000, w + '的 freqEnd');
    num(l.attack, 0, 4, w + '的 attack');
    num(l.gain, 0, 1, w + '的 gain');
    if (l.filter !== undefined) {
      if (['lowpass', 'highpass', 'bandpass'].indexOf(l.filter && l.filter.type) < 0)
        out.push(w + '的 filter.type 要是 lowpass、highpass 或 bandpass');
      num(l.filter && l.filter.freq, 20, 16000, w + '的 filter.freq', false);
      num(l.filter && l.filter.freqEnd, 20, 16000, w + '的 filter.freqEnd');
      num(l.filter && l.filter.q, 0.1, 30, w + '的 filter.q');
    }
    if (l.vibrato !== undefined) {
      num(l.vibrato && l.vibrato.rate, 0, 40, w + '的 vibrato.rate', false);
      num(l.vibrato && l.vibrato.depth, 0, 2000, w + '的 vibrato.depth', false);
    }
    if (l.repeat !== undefined) {
      num(l.repeat && l.repeat.times, 1, 16, w + '的 repeat.times', false);
      num(l.repeat && l.repeat.every, 0.01, 2, w + '的 repeat.every', false);
    }
  });
  if (!out.length && recipeLength(r) > 4) out.push('整個音效最長 4 秒');
  return out;
}
function recipeLength(r) {
  let end = 0;
  for (const l of r.layers) {
    const reps = l.repeat ? (l.repeat.times - 1) * l.repeat.every : 0;
    end = Math.max(end, (l.start || 0) + reps + l.duration);
  }
  return end;
}
function scaledRecipe(r, k) {
  const p = k.pitch || 1,
    t = k.time || 1,
    f = v => (v === undefined ? undefined : Math.max(20, Math.min(16000, v * p))),
    o = JSON.parse(JSON.stringify(r));
  o.volume = Math.max(0, Math.min(1, (r.volume === undefined ? 0.6 : r.volume) * (k.volume || 1)));
  for (const l of o.layers) {
    if (l.start !== undefined) l.start *= t;
    l.duration *= t;
    if (l.attack !== undefined) l.attack *= t;
    if (l.freq !== undefined) l.freq = f(l.freq);
    if (l.freqEnd !== undefined) l.freqEnd = f(l.freqEnd);
    if (l.filter) {
      l.filter.freq = f(l.filter.freq);
      if (l.filter.freqEnd !== undefined) l.filter.freqEnd = f(l.filter.freqEnd);
    }
    if (l.repeat) l.repeat.every *= t;
  }
  return o;
}
const SOUND_FORMAT = `音效是一份 JSON「配方」，在瀏覽器用 Web Audio 即時合成，沒有音檔。
{
  "volume": 0..1（整體音量，預設 0.6）,
  "vary": 0..0.5（每次播放的隨機音高，例如 0.08，重複播放才不會一模一樣）,
  "layers": [ 最多 8 層，同時播放：
    {
      "wave": "sine" | "square" | "sawtooth" | "triangle" | "noise",
      "start": 聲音開始後幾秒（預設 0）,
      "duration": 秒（0.005..4）,
      "freq": Hz（音調：起始音高）, "freqEnd": Hz（滑到的音高）,
      "attack": 幾秒到最大音量（預設 0.005）；其餘時間淡出,
      "gain": 0..1（這一層的音量）,
      "filter": { "type": "lowpass" | "highpass" | "bandpass", "freq": Hz, "freqEnd": Hz（掃頻）, "q": 0.1..30 }（選填；noise 只靠它塑形）,
      "vibrato": { "rate": 每秒幾次, "depth": Hz }（選填，抖音）,
      "repeat": { "times": 1..16, "every": 秒 }（選填：連發、冒泡、嗶聲）
    }
  ]
}
整個聲音最長 4 秒。提示：槍聲＝短的 noise（highpass 或 bandpass 往下掃）加一個低頻的重擊（sine 或 square 往下滑）；爆炸＝長的 lowpass noise 往下掃加一個很低的 sine；怪物＝帶 vibrato 的 sawtooth 或 square；介面音＝短的 square 或 triangle。`;
let NOISE = null;
function noiseBuf(a) {
  if (!NOISE || NOISE.sampleRate !== a.sampleRate) {
    NOISE = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = NOISE.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return NOISE;
}
/* 合成並播放一份配方。o：{pan,vol}；回傳是否有播出 */
function playRecipe(r, o) {
  const a = audio();
  if (!a || AUD.mute || !r) return false;
  o = o || {};
  const master = (r.volume === undefined ? 0.6 : r.volume) * AUD.sfx * (o.vol === undefined ? 1 : o.vol),
    vary = 1 + (r.vary ? (Math.random() * 2 - 1) * r.vary : 0),
    t0 = a.currentTime + 0.005;
  let dest = audioOut(a);
  if (a.createStereoPanner && o.pan) {
    const p = a.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.pan));
    p.connect(dest);
    dest = p;
  }
  for (const l of r.layers) {
    const reps = l.repeat ? l.repeat.times : 1,
      every = l.repeat ? l.repeat.every : 0;
    for (let i = 0; i < reps; i++) {
      const s = t0 + (l.start || 0) + i * every,
        e = s + l.duration,
        g = a.createGain(),
        pk = Math.max(0.0001, (l.gain === undefined ? 0.5 : l.gain) * master),
        at = Math.min(l.attack === undefined ? 0.005 : l.attack, l.duration * 0.9);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(pk, s + at);
      g.gain.exponentialRampToValueAtTime(0.0001, e);
      let src;
      if (l.wave === 'noise') {
        src = a.createBufferSource();
        src.buffer = noiseBuf(a);
        src.loop = true;
      } else {
        src = a.createOscillator();
        src.type = l.wave;
        const f = (l.freq || 440) * vary;
        src.frequency.setValueAtTime(f, s);
        if (l.freqEnd !== undefined) src.frequency.exponentialRampToValueAtTime(Math.max(20, l.freqEnd * vary), e);
        if (l.vibrato) {
          const lfo = a.createOscillator(),
            lg = a.createGain();
          lfo.frequency.value = l.vibrato.rate;
          lg.gain.value = l.vibrato.depth;
          lfo.connect(lg);
          lg.connect(src.frequency);
          lfo.start(s);
          lfo.stop(e + 0.02);
        }
      }
      let node = src;
      if (l.filter) {
        const fl = a.createBiquadFilter();
        fl.type = l.filter.type;
        fl.Q.value = l.filter.q || 1;
        fl.frequency.setValueAtTime(l.filter.freq, s);
        if (l.filter.freqEnd !== undefined) fl.frequency.exponentialRampToValueAtTime(Math.max(20, l.filter.freqEnd), e);
        node.connect(fl);
        node = fl;
      }
      node.connect(g);
      g.connect(dest);
      src.start(s);
      src.stop(e + 0.02);
    }
  }
  return true;
}
function playSound(id) {
  return playRecipe(soundFor(id), { pan: SND.pan, vol: SND.vol });
}
/* 沿用舊寫法：sfx.shot()、sfx.kill()… 名稱就是 data/sounds.js 的 id */
const sfx = new Proxy({}, { get: (t, id) => () => playSound(id) });
