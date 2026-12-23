/* 房間資料表。座標皆為「房間內」座標（每間寬 960），載入時會換算成長景的世界座標。
   furniture.type 對應 js/draw_world.js 的 FURN 表；sw＝電燈開關位置。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.rooms=[
  {name:'客廳',tint:[26,36,56],sw:{x:862,y:62},
   portals:[{id:'r0a',type:'door',x:360,y:90,w:150,h:340},{id:'r0b',type:'window',x:700,y:130,w:180,h:210}],
   candles:[{x:70,y:150},{x:885,y:300}],
   furniture:[{type:'bookshelf',x:60,y:180,w:90,h:250},{type:'sofa',x:560,y:360,w:300,h:80},{type:'tv',x:180,y:300,w:140,h:90}]},
  {name:'臥室',tint:[40,28,52],sw:{x:862,y:62},
   portals:[{id:'r1a',type:'window',x:90,y:140,w:190,h:210},{id:'r1b',type:'door',x:560,y:90,w:150,h:340}],
   candles:[{x:840,y:140}],
   furniture:[{type:'bed',x:330,y:360,w:260,h:80},{type:'bookshelf',x:820,y:160,w:90,h:270},{type:'frame',x:360,y:170,w:90,h:70}]},
  {name:'廚房',tint:[20,40,34],sw:{x:862,y:62},
   portals:[{id:'r2a',type:'door',x:110,y:90,w:150,h:340},{id:'r2b',type:'window',x:640,y:130,w:210,h:210}],
   candles:[{x:905,y:160}],
   furniture:[{type:'counter',x:330,y:360,w:300,h:80},{type:'bookshelf',x:890,y:180,w:55,h:250},{type:'frame',x:380,y:160,w:80,h:60}]},
];
