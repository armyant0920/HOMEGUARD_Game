"use strict";
/* WebAudio 合成音效，支援左右聲道定位：
   sfxAt(世界x, 名稱) 會依「聲源相對鏡頭中心」決定左右聲道與音量，
   讓玩家聽得出哪一側的門窗正在被破壞。 */
let AC=null;function audio(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){}}return AC;}
const SND={pan:0,vol:1,gain:1};   // gain＝呼叫端額外音量倍率（例：暴雨夜壓低撞門聲）
function sndOut(a,node){if(a.createStereoPanner){const p=a.createStereoPanner();p.pan.value=SND.pan;node.connect(p);p.connect(a.destination);}else node.connect(a.destination);}
function blip(f,d,t='square',v=0.15){const a=audio();if(!a)return;v*=SND.vol;const o=a.createOscillator(),g=a.createGain();o.type=t;o.frequency.value=f;g.gain.value=v;o.connect(g);sndOut(a,g);const n=a.currentTime;o.start(n);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(0.0001,n+d);o.stop(n+d);}
function noise(d,v=0.3){const a=audio();if(!a)return;v*=SND.vol;const b=a.createBuffer(1,a.sampleRate*d,a.sampleRate),da=b.getChannelData(0);for(let i=0;i<da.length;i++)da[i]=(Math.random()*2-1)*(1-i/da.length);const s=a.createBufferSource();s.buffer=b;const g=a.createGain();g.gain.value=v;s.connect(g);sndOut(a,g);s.start();}
/* 延遲音：保留呼叫當下的聲道/音量 */
function later(ms,fn){const p=SND.pan,v=SND.vol;setTimeout(()=>{const op=SND.pan,ov=SND.vol;SND.pan=p;SND.vol=v;fn();SND.pan=op;SND.vol=ov;},ms);}
const sfx={
  shot(){noise(0.08,0.25);blip(190,0.05,'sawtooth',0.15);},
  shell(){noise(0.2,0.5);blip(100,0.14,'sawtooth',0.28);},
  smg(){noise(0.05,0.18);blip(240,0.03,'square',0.1);},
  empty(){blip(120,0.05,'square',0.12);},
  reload(){blip(300,0.05,'square',0.12);later(140,()=>blip(440,0.05,'square',0.12));},
  swap(){blip(520,0.04,'square',0.1);},
  hit(){blip(90,0.08,'sawtooth',0.2);},
  crit(){blip(700,0.06,'square',0.2);later(40,()=>blip(900,0.05,'square',0.15));},
  stagger(){blip(160,0.12,'triangle',0.15);},
  kill(){blip(70,0.22,'sawtooth',0.3);later(60,()=>blip(48,0.3,'sawtooth',0.25));},
  hurt(){noise(0.3,0.4);blip(60,0.4,'sawtooth',0.3);},
  pickup(){blip(440,0.06,'square',0.15);later(70,()=>blip(660,0.08,'square',0.15));},
  hammer(){noise(0.03,0.2);blip(210,0.04,'square',0.14);},
  barricade(){blip(200,0.06,'square',0.18);later(70,()=>blip(160,0.08,'square',0.15));},
  thud(){noise(0.06,0.22);blip(64,0.1,'square',0.2);},
  crack(){noise(0.18,0.4);blip(130,0.1,'sawtooth',0.2);},
  breach(){noise(0.3,0.5);blip(80,0.25,'sawtooth',0.3);},
  melee(){noise(0.1,0.35);blip(130,0.08,'triangle',0.25);},
  powerDown(){blip(300,0.5,'sawtooth',0.2);later(120,()=>blip(120,0.7,'sawtooth',0.2));},
  revolver(){noise(0.14,0.4);blip(140,0.1,'sawtooth',0.25);},
  nail(){noise(0.02,0.12);blip(900,0.02,'square',0.06);},
  bow(){blip(260,0.06,'triangle',0.14);later(30,()=>blip(180,0.08,'triangle',0.1));},
  turret(){noise(0.04,0.12);blip(320,0.03,'square',0.07);},
  trap(){noise(0.08,0.4);blip(900,0.05,'square',0.2);later(50,()=>blip(500,0.08,'square',0.18));},
  boom(){noise(0.45,0.6);blip(50,0.4,'sawtooth',0.35);},
  scream(){blip(980,0.35,'sawtooth',0.16);later(60,()=>blip(1240,0.3,'sawtooth',0.14));},
  thunder(){noise(0.9,0.35);blip(45,0.8,'sawtooth',0.2);},
  build(){blip(260,0.06,'square',0.15);later(80,()=>blip(390,0.06,'square',0.15));later(160,()=>blip(520,0.1,'square',0.15));},
  perfect(){blip(660,0.05,'square',0.15);later(50,()=>blip(990,0.08,'square',0.15));},
  ignite(){noise(0.35,0.35);blip(180,0.2,'sawtooth',0.15);},
  flare(){noise(0.5,0.2);blip(1200,0.4,'triangle',0.1);},
  spit(){noise(0.08,0.25);blip(420,0.12,'sawtooth',0.14);},
  clang(){blip(1400,0.04,'square',0.1);blip(700,0.06,'triangle',0.1);},
  rummage(){noise(0.06,0.14);blip(240,0.03,'triangle',0.06);},
  candle(){blip(380,0.05,'triangle',0.1);},
  alert(){blip(440,0.08,'triangle',0.12);},
  toggle(){blip(500,0.04,'square',0.1);},
  wave(){blip(330,0.15,'triangle',0.18);later(140,()=>blip(494,0.2,'triangle',0.18));},
  boss(){blip(55,0.6,'sawtooth',0.3);later(120,()=>blip(40,0.8,'sawtooth',0.28));},
};
function sfxAt(wx,name){const dx=wx-(G.camX+W/2);SND.pan=clamp(dx/700,-1,1);SND.vol=clamp(1.15-Math.abs(dx)/2200,0.4,1)*SND.gain;sfx[name]();SND.pan=0;SND.vol=1;}
