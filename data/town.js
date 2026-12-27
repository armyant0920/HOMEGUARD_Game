/* 逃離小鎮：一張固定的小鎮地圖。每個地點有固定的身分與固定的獎勵，可以來回走；
   總共 steps 步，每走一步都更危險（depth）。要在步數用完前走到三個出口之一並打贏守在那裡的 BOSS。
   places：name｜x,y 地圖上的位置（960×540）｜stage 用的場景（arena.stages 的 id）｜links 連到哪些地點
     kind：start 起點｜fight 打一場（enc＝遭遇類型：defend 守夜、search 搜索、elite 菁英；variant＝survive 死守、breakout 突圍、hunt 獵殺）
           shop 商店（不用打）｜camp 休息（回 heal 心，只有一次）｜exit 出口（boss＝maw 巨口、hive 巢母、nest 蟲巢；extra＝另外加一隻的怪）
     reward：打贏拿到什麼（只有第一次）— scrap 零件、weapon 槍、ammo 幾份子彈、molotov/grenade/flash/frost/herb 數量、part 幾個插件、heal 回幾心
     reward.key＝這裡可以拿到哪一樣開出口用的東西｜出口的 needs＝要有哪些東西才進得去
     dark：true＝這裡沒有燈
   depth＝[起始深度, 每走一步加多少, 上限]；exitDepth＝出口至少多深 */
window.HG_DATA = window.HG_DATA || {};
window.HG_DATA.town = {
  steps:10,depth:[2,0.6,7],exitDepth:5,
  /* 出口都鎖著，要先去別的地點拿到東西才進得去（地點的 reward.key；出口的 needs） */
  keys:{train:'列車鑰匙',map:'下水道地圖',card:'門禁卡',fuel:'發電機燃料'},
  start:'home',
  places:{
    home    :{name:'自己家',  x:110,y:300,stage:'house',    kind:'start',links:['store','gas']},
    store   :{name:'便利商店',x:250,y:200,stage:'store',    kind:'fight',enc:'defend',links:['home','gunshop','pharmacy'],reward:{scrap:12,herb:1}},
    gas     :{name:'加油站',  x:250,y:380,stage:'gas',      kind:'fight',enc:'defend',variant:'survive',links:['home','hardware','truck'],reward:{molotov:3,grenade:1,scrap:6,key:'fuel'}},
    gunshop :{name:'槍械行',  x:410,y:120,stage:'warehouse',kind:'fight',enc:'search',links:['store','police'],reward:{weapon:'shotgun',ammo:2,key:'card'}},
    pharmacy:{name:'藥局',    x:410,y:270,stage:'store',    kind:'fight',enc:'defend',links:['store','hardware','church'],reward:{herb:2,heal:3}},
    hardware:{name:'五金行',  x:410,y:380,stage:'warehouse',kind:'shop', links:['gas','pharmacy','truck']},
    police  :{name:'警察局',  x:580,y:120,stage:'basement', kind:'fight',enc:'elite',variant:'hunt',links:['gunshop','church','station'],reward:{weapon:'magnum',ammo:2,flash:2,key:'map'}},
    church  :{name:'教堂',    x:580,y:270,stage:'church',   kind:'camp', heal:3,links:['pharmacy','police','hospital']},
    truck   :{name:'軍用卡車',x:580,y:410,stage:'warehouse',kind:'fight',enc:'search',variant:'breakout',links:['gas','hardware','sewer'],reward:{weapon:'smg',ammo:2,frost:2,key:'train'}},
    station :{name:'火車站',  x:800,y:110,stage:'subway',   kind:'exit', boss:'nest',needs:['train'],links:['police']},
    hospital:{name:'醫院頂樓',x:800,y:270,stage:'hospital', kind:'exit', boss:'maw',extra:'necro',needs:['card','fuel'],links:['church']},
    sewer   :{name:'下水道',  x:800,y:410,stage:'basement', kind:'exit', boss:'hive',dark:true,needs:['map'],links:['truck']},
  },
};
