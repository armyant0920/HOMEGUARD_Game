/* 地點（關卡）資料表。可用 level_editor.html 編輯後匯出覆蓋本檔。
   每個地點：name/desc、rooms[]，以及選填的特性：
     noPower   沒有電（電力固定 0，只能靠蠟燭、手電筒、信號彈）
     lootMul   補給箱出現頻率倍率
     fix       「修復」遭遇要修的東西：{room,x,y,name}
   每間房（座標皆為房間內座標，每間寬 960、場景高 440）：
     name、tint[r,g,b]、sw 電燈開關{x,y}（沒有就填 null）
     portals[] 入口：{id,type:'door'|'window'|'vent',x,y,w,h}（vent＝通風口，只有爬行者會走）
     candles[] 蠟燭{x,y}、furniture[] 家具{type,x,y,w,h}（type 見 js/draw_world.js 的 FURN）
     spots[]   「搜索」遭遇的搜索點{x,y} */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.locations={
  house:{name:'民宅',desc:'三間房、六個門窗、一個床底通風口。',fix:{room:2,x:520,y:330,name:'發電機'},rooms:[
    {name:'客廳',tint:[26,36,56],sw:{x:862,y:62},
     portals:[{id:'h0a',type:'door',x:360,y:90,w:150,h:340},{id:'h0b',type:'window',x:700,y:130,w:180,h:210}],
     candles:[{x:70,y:150},{x:885,y:300}],
     furniture:[{type:'bookshelf',x:60,y:180,w:90,h:250},{type:'sofa',x:560,y:360,w:300,h:80},{type:'tv',x:180,y:300,w:140,h:90}],
     spots:[{x:105,y:300},{x:250,y:340},{x:710,y:400}]},
    {name:'臥室',tint:[40,28,52],sw:{x:862,y:62},
     portals:[{id:'h1a',type:'window',x:90,y:140,w:190,h:210},{id:'h1b',type:'door',x:560,y:90,w:150,h:340},{id:'h1v',type:'vent',x:400,y:392,w:96,h:44}],
     candles:[{x:840,y:140}],
     furniture:[{type:'bed',x:330,y:360,w:260,h:80},{type:'bookshelf',x:820,y:160,w:90,h:270},{type:'frame',x:360,y:170,w:90,h:70}],
     spots:[{x:405,y:205},{x:865,y:300},{x:350,y:350}]},
    {name:'廚房',tint:[20,40,34],sw:{x:862,y:62},
     portals:[{id:'h2a',type:'door',x:110,y:90,w:150,h:340},{id:'h2b',type:'window',x:640,y:130,w:210,h:210}],
     candles:[{x:905,y:160}],
     furniture:[{type:'counter',x:330,y:360,w:300,h:80},{type:'bookshelf',x:890,y:180,w:55,h:250},{type:'frame',x:380,y:160,w:80,h:60}],
     spots:[{x:420,y:190},{x:345,y:345},{x:600,y:400}]},
  ]},
  store:{name:'便利商店',desc:'整面櫥窗很難守，但物資多。',lootMul:1.8,fix:{room:1,x:300,y:330,name:'鐵捲門馬達'},rooms:[
    {name:'賣場',tint:[44,46,40],sw:{x:28,y:62},
     portals:[{id:'s0a',type:'window',x:90,y:120,w:200,h:220},{id:'s0b',type:'door',x:340,y:90,w:150,h:340},{id:'s0c',type:'window',x:540,y:120,w:200,h:220},{id:'s0d',type:'window',x:770,y:120,w:160,h:220}],
     candles:[{x:505,y:60}],
     furniture:[{type:'shelf',x:60,y:372,w:230,h:68},{type:'shelf',x:560,y:372,w:230,h:68},{type:'fridge',x:820,y:352,w:110,h:88}],
     spots:[{x:170,y:400},{x:670,y:400},{x:875,y:390}]},
    {name:'倉庫',tint:[36,30,26],sw:{x:862,y:62},
     portals:[{id:'s1a',type:'door',x:620,y:90,w:150,h:340},{id:'s1v',type:'vent',x:120,y:120,w:96,h:44}],
     candles:[{x:560,y:240}],
     furniture:[{type:'crates',x:80,y:300,w:200,h:140},{type:'shelf',x:330,y:330,w:230,h:110},{type:'crates',x:800,y:340,w:130,h:100}],
     spots:[{x:180,y:360},{x:440,y:380},{x:860,y:390}]},
  ]},
  gas:{name:'加油站',desc:'入口少。車庫的鐵捲門很厚，但通風口多。',fix:{room:1,x:420,y:330,name:'車子'},rooms:[
    {name:'櫃檯',tint:[48,34,24],sw:{x:862,y:62},
     portals:[{id:'g0a',type:'door',x:130,y:90,w:150,h:340},{id:'g0b',type:'window',x:360,y:130,w:300,h:200}],
     candles:[{x:730,y:290}],
     furniture:[{type:'counter',x:620,y:360,w:300,h:80},{type:'fridge',x:720,y:130,w:110,h:120},{type:'shelf',x:330,y:380,w:230,h:60}],
     spots:[{x:770,y:400},{x:775,y:190},{x:440,y:410}]},
    {name:'車庫',tint:[30,32,36],sw:{x:28,y:62},
     portals:[{id:'g1a',type:'door',x:660,y:60,w:240,h:370},{id:'g1v',type:'vent',x:90,y:110,w:96,h:44},{id:'g1w',type:'vent',x:90,y:392,w:96,h:44}],
     candles:[{x:600,y:200}],
     furniture:[{type:'car',x:230,y:330,w:360,h:110},{type:'crates',x:40,y:250,w:150,h:120}],
     spots:[{x:300,y:380},{x:115,y:310},{x:540,y:390}]},
  ]},
  church:{name:'教堂',desc:'沒有電，只有燭光。高窗很多。',noPower:true,fix:{room:1,x:480,y:330,name:'無線電'},rooms:[
    {name:'門廳',tint:[36,30,22],sw:null,
     portals:[{id:'c0a',type:'door',x:380,y:70,w:200,h:360},{id:'c0b',type:'window',x:120,y:80,w:120,h:260},{id:'c0c',type:'window',x:720,y:80,w:120,h:260}],
     candles:[{x:300,y:220},{x:650,y:220}],
     furniture:[{type:'pew',x:60,y:380,w:260,h:60},{type:'pew',x:640,y:380,w:260,h:60}],
     spots:[{x:190,y:410},{x:770,y:410}]},
    {name:'中殿',tint:[40,26,30],sw:null,
     portals:[{id:'c1a',type:'window',x:80,y:70,w:120,h:270},{id:'c1b',type:'window',x:270,y:70,w:120,h:270},{id:'c1c',type:'window',x:570,y:70,w:120,h:270},{id:'c1d',type:'window',x:760,y:70,w:120,h:270}],
     candles:[{x:230,y:200},{x:475,y:150},{x:720,y:200}],
     furniture:[{type:'altar',x:400,y:300,w:160,h:140},{type:'pew',x:60,y:390,w:280,h:50},{type:'pew',x:620,y:390,w:280,h:50}],
     spots:[{x:480,y:340},{x:200,y:415},{x:760,y:415}]},
    {name:'聖器室',tint:[28,28,40],sw:null,
     portals:[{id:'c2a',type:'door',x:660,y:90,w:150,h:340},{id:'c2v',type:'vent',x:140,y:392,w:96,h:44}],
     candles:[{x:560,y:230}],
     furniture:[{type:'bookshelf',x:60,y:140,w:90,h:240},{type:'crates',x:280,y:320,w:180,h:120},{type:'frame',x:330,y:140,w:90,h:110}],
     spots:[{x:105,y:260},{x:370,y:370},{x:375,y:195}]},
  ]},
  basement:{name:'地下室',desc:'只有一個入口，但沒有電、幾乎全黑，通風口不少。',noPower:true,fix:{room:0,x:520,y:330,name:'抽水機'},rooms:[
    {name:'地下室',tint:[22,22,26],sw:null,
     portals:[{id:'b0a',type:'door',x:400,y:90,w:150,h:340},{id:'b0v',type:'vent',x:90,y:110,w:96,h:44},{id:'b0w',type:'vent',x:780,y:110,w:96,h:44},{id:'b0x',type:'vent',x:800,y:392,w:96,h:44}],
     candles:[{x:620,y:240}],
     furniture:[{type:'crates',x:60,y:300,w:200,h:140},{type:'shelf',x:640,y:300,w:140,h:140}],
     spots:[{x:160,y:360},{x:710,y:360},{x:300,y:410}]},
  ]},
};
