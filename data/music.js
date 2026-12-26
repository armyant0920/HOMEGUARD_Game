/* 背景音樂資料：每首曲子是一份「樂譜配方」，播放時用 Web Audio 即時合成，沒有音檔。可在 editor.html 的「音樂」分頁試聽與修改。
   曲子：{ name, when（什麼時候播）, bpm, volume 0..1, echo:{steps,feedback,mix}（選填：回音）, voices:[聲部…] }
   時間單位是「格」：一拍 4 格（十六分音符）。每個聲部的 pattern 是用空白分開的一串格子，會自己循環（各聲部長度可以不同，疊起來就有變化）：
     音名（C2、F#3、Bb1；可用 + 疊成和弦 D3+F3+A3）｜ .＝休止｜ -＝延長前一個音｜ x＝敲一下（wave 為 noise 的聲部用）
   聲部：{ name, wave: sine|square|sawtooth|triangle|noise, gain 0..1, attack 秒, release 秒（放開後淡出多久）,
           slide: 0..1（音高在這個音裡滑到原本的幾倍，做鼓聲用，例如 0.35）, filter:{type,freq,q}, vibrato:{rate,depth}, pan -1..1,
           from: 0..1（緊張度到多少才加入這個聲部；0 或不寫＝一直都在） }
   緊張度由遊戲決定：場上怪越多、血越少就越高，所以戰鬥曲會自己加料。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.music={
  /* 遊戲各場合用哪一首 */
  use:{title:'title',map:'map',day:'day',combat:'combat',dark:'dark',boss_maw:'boss_maw',boss_hive:'boss_hive'},
  tracks:{
    title:{name:'屋外的夜',when:'標題畫面',bpm:66,volume:0.8,echo:{steps:6,feedback:0.45,mix:0.4},voices:[
      {name:'低音鋪底',wave:'sine',gain:0.34,attack:1.2,release:2.5,pattern:'D2+A2 - - - - - - - - - - - - - - - Bb1+F2 - - - - - - - - - - - - - - - G1+D2 - - - - - - - - - - - - - - - A1+E2 - - - - - - - - - - - - - - -'},
      {name:'鐘',wave:'triangle',gain:0.2,attack:0.005,release:1.8,pattern:'D5 . . . . . A4 . . . . . F5 . . . E5 . . . . . . . Bb4 . . . . . . . D5 . . . . . G4 . . . . . . . . . C#5 . . . . . . . A4 . . . . . . .'},
      {name:'風',wave:'noise',gain:0.05,attack:2.5,release:3,filter:{type:'lowpass',freq:420,q:1},pattern:'x - - - - - - - - - - - - - - - - - - - - - - - . . . . . . . .'},
      {name:'遠處的不協和',wave:'sine',gain:0.035,attack:1.5,release:2,vibrato:{rate:5,depth:6},pattern:'. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . Eb6 - - - - - - - . . . . . . . . . . . . . . . .'},
    ]},
    map:{name:'路線圖',when:'撤離路線的地圖、營地、商人',bpm:72,volume:0.7,echo:{steps:3,feedback:0.3,mix:0.25},voices:[
      {name:'低音',wave:'triangle',gain:0.3,attack:0.02,release:0.9,filter:{type:'lowpass',freq:700,q:1},pattern:'D2 . . . . . . . A1 . . . . . . . Bb1 . . . . . . . A1 . . . . . C2 .'},
      {name:'鋪底',wave:'sine',gain:0.16,attack:1,release:2,pattern:'D3+F3+A3 - - - - - - - - - - - - - - - Bb2+D3+F3 - - - - - - - A2+C#3+E3 - - - - - - -'},
      {name:'滴答',wave:'noise',gain:0.07,attack:0.001,release:0.03,filter:{type:'highpass',freq:6000,q:1},pattern:'x . . . x . . .'},
      {name:'旋律',wave:'triangle',gain:0.13,attack:0.01,release:1.2,pattern:'. . . . A4 . . . . . F4 . . . . . . . . . D4 . . . . . E4 . . . . .'},
    ]},
    day:{name:'天亮',when:'守家模式的白天',bpm:76,volume:0.7,echo:{steps:3,feedback:0.35,mix:0.3},voices:[
      {name:'琶音',wave:'triangle',gain:0.2,attack:0.01,release:0.7,pattern:'D3 A3 D4 F4 A3 D4 F4 A4 Bb2 F3 Bb3 D4 F3 Bb3 D4 F4 F2 C3 F3 A3 C3 F3 A3 C4 A2 E3 A3 C#4 E3 A3 C#4 E4'},
      {name:'低音',wave:'sine',gain:0.3,attack:0.05,release:1.5,pattern:'D2 - - - - - - - Bb1 - - - - - - - F1 - - - - - - - A1 - - - - - - -'},
      {name:'鳥',wave:'sine',gain:0.04,attack:0.005,release:0.12,vibrato:{rate:18,depth:120},pattern:'. . . . . . . . . . . . A6 . C7 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . G6 . . . . . . . . . . . . . . . . .'},
    ]},
    combat:{name:'湧入',when:'一般戰鬥（怪越多聲部越多）',bpm:118,volume:0.8,voices:[
      {name:'低音',wave:'sawtooth',gain:0.3,attack:0.005,release:0.12,filter:{type:'lowpass',freq:520,q:4},pattern:'D2 D2 . D2 . D2 D2 . F2 F2 . F2 . E2 E2 . D2 D2 . D2 . D2 D2 . Bb1 Bb1 . Bb1 . C2 C#2 .'},
      {name:'大鼓',wave:'sine',gain:0.55,attack:0.002,release:0.16,slide:0.3,pattern:'C2 . . . . . C2 . C2 . . . . . . .'},
      {name:'心跳鋪底',wave:'sine',gain:0.18,attack:0.3,release:1.5,pattern:'D1 - - - - - - - - - - - - - - -'},
      {name:'小鈸',wave:'noise',gain:0.1,attack:0.001,release:0.04,filter:{type:'highpass',freq:7000,q:1},from:0.2,pattern:'. . x . . . x . . . x . . . x x'},
      {name:'小鼓',wave:'noise',gain:0.2,attack:0.001,release:0.11,filter:{type:'bandpass',freq:1800,q:1.2},from:0.35,pattern:'. . . . x . . . . . . . x . . .'},
      {name:'刺音',wave:'square',gain:0.1,attack:0.005,release:0.25,filter:{type:'lowpass',freq:2200,q:2},from:0.5,pattern:'D4+F4+A4 . . . . . . . . . . . Eb4+Gb4+A4 . . . . . . . . . . . D4+F4+Ab4 . . . . . . .'},
      {name:'警報旋律',wave:'sawtooth',gain:0.09,attack:0.01,release:0.15,filter:{type:'lowpass',freq:3000,q:3},from:0.75,pattern:'A4 . Bb4 . A4 . Ab4 . G4 . Ab4 . A4 . . . D5 . Eb5 . D5 . C#5 . C5 . C#5 . D5 . . .'},
    ]},
    dark:{name:'熄燈',when:'黑暗的場景、熄燈的波次',bpm:56,volume:0.85,echo:{steps:5,feedback:0.5,mix:0.45},voices:[
      {name:'低頻',wave:'sine',gain:0.4,attack:2,release:3,pattern:'D1 - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - Eb1 - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -'},
      {name:'心跳',wave:'sine',gain:0.5,attack:0.002,release:0.2,slide:0.4,pattern:'C2 . C2 . . . . . . . . . . . . .'},
      {name:'高頻尖音',wave:'sine',gain:0.03,attack:1.5,release:2,vibrato:{rate:6,depth:10},pattern:'A6 - - - - - - - - - - - - - - - Bb6 - - - - - - - - - - - - - - - . . . . . . . . . . . . . . . .'},
      {name:'刮擦',wave:'noise',gain:0.08,attack:0.4,release:0.6,filter:{type:'bandpass',freq:2600,q:8},pattern:'. . . . . . . . . . . . . . . . . . . . . . x - - . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . x - . . . . . . .'},
      {name:'急促脈動',wave:'square',gain:0.07,attack:0.005,release:0.06,filter:{type:'lowpass',freq:900,q:2},from:0.5,pattern:'D3 . D3 . D3 . D3 . Eb3 . Eb3 . Eb3 . Eb3 .'},
      {name:'大鼓',wave:'sine',gain:0.45,attack:0.002,release:0.16,slide:0.3,from:0.7,pattern:'C2 . . . C2 . . .'},
    ]},
    boss_maw:{name:'巨口',when:'BOSS 巨口',bpm:140,volume:0.85,voices:[
      {name:'低音',wave:'sawtooth',gain:0.3,attack:0.005,release:0.09,filter:{type:'lowpass',freq:620,q:5},pattern:'D2 . D2 . D2 . Eb2 . D2 . D2 . Ab2 . G2 . D2 . D2 . D2 . Eb2 . F2 . Eb2 . D2 . C#2 .'},
      {name:'大鼓',wave:'sine',gain:0.6,attack:0.002,release:0.15,slide:0.3,pattern:'C2 . . . C2 . . . C2 . . . C2 . C2 .'},
      {name:'小鼓',wave:'noise',gain:0.24,attack:0.001,release:0.12,filter:{type:'bandpass',freq:1700,q:1.2},pattern:'. . . . x . . . . . . . x . . x'},
      {name:'小鈸',wave:'noise',gain:0.09,attack:0.001,release:0.03,filter:{type:'highpass',freq:8000,q:1},pattern:'x . x x'},
      {name:'銅管',wave:'sawtooth',gain:0.13,attack:0.02,release:0.5,filter:{type:'lowpass',freq:1500,q:2},pattern:'D3+Ab3 - - - . . . . . . . . . . . . D3+Ab3 - - - . . . . Eb3+A3 - - - . . . .'},
      {name:'尖叫旋律',wave:'square',gain:0.08,attack:0.01,release:0.2,filter:{type:'lowpass',freq:3200,q:3},from:0.4,pattern:'D5 . . D5 . . Eb5 . . . D5 . . . Ab4 . D5 . . D5 . . F5 . . . Eb5 . . . D5 .'},
    ]},
    boss_hive:{name:'巢母',when:'BOSS 巢母',bpm:100,volume:0.85,echo:{steps:3,feedback:0.4,mix:0.3},voices:[
      {name:'低音（7 拍）',wave:'sawtooth',gain:0.28,attack:0.01,release:0.2,filter:{type:'lowpass',freq:480,q:6},pattern:'D2 . . Eb2 . D2 . C#2 . . D2 . Ab1 .'},
      {name:'脈動鋪底',wave:'square',gain:0.07,attack:0.01,release:0.08,filter:{type:'lowpass',freq:700,q:3},pattern:'D3+F3 . D3+F3 . D3+F3 . D3+Ab3 .'},
      {name:'大鼓',wave:'sine',gain:0.55,attack:0.002,release:0.18,slide:0.3,pattern:'C2 . . . . . . C2 . . C2 . . .'},
      {name:'下行的鐘',wave:'triangle',gain:0.15,attack:0.005,release:1.2,pattern:'A5 . Ab5 . G5 . Gb5 . F5 . E5 . Eb5 . . . . . . . . . . . . . . .'},
      {name:'蠕動',wave:'sine',gain:0.12,attack:0.3,release:0.6,vibrato:{rate:9,depth:40},pattern:'. . . . . . . . . . . . . . D4 - - - Eb4 - - - D4 - - - . .'},
      {name:'沙沙',wave:'noise',gain:0.08,attack:0.001,release:0.05,filter:{type:'bandpass',freq:4200,q:3},from:0.3,pattern:'x x . x . x x . x . x x . .'},
    ]},
  },
};
