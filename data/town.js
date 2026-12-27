/* 逃離小鎮：一張固定的小鎮地圖。可以來回走；總共 steps 步，每走一步都更危險（depth）。
   要在步數用完前拿到出口需要的東西、走到出口並打贏守在那裡的 BOSS。
   places：name｜x,y 地圖上的位置（960×540）｜stage 用的場景（arena.stages 的 id）｜links 連到哪些地點
     kind：start 起點｜fight 打一場（enc＝遭遇類型：defend 守夜、search 搜索、elite 菁英；variant＝survive 死守、breakout 突圍、hunt 獵殺）
           shop 商店（不用打）｜camp 休息（回 heal 心，只有一次）｜exit 出口（boss＝maw 巨口、hive 巢母、nest 蟲巢；extra＝另外加一隻的怪）
     key＝打贏這裡一定拿到的開出口用的東西｜出口的 needs＝要有哪些東西才進得去
     picks＝打贏之後二選一的獎勵 [{name 名稱, …內容}]：scrap 零件、weapon 槍、ammo 幾份子彈、molotov/grenade/flash/frost/herb 數量、part 幾個插件、heal 回幾心、maxHp 心的上限 +幾
     late＝{step 走了幾步之後, text 地圖上的說明, …要蓋掉的欄位}：時間一到這個地點就變了（還沒去過才會變）。priceMul＝商店價錢倍率
     dark：true＝這裡沒有燈
   depth＝[起始深度, 每走一步加多少, 上限]；exitDepth＝出口至少多深
   events：路上的突發狀況。chance＝每走一步遇到的機率（每種一局最多一次） */
window.HG_DATA = window.HG_DATA || {};
window.HG_DATA.town = {
  steps:10,depth:[2,0.6,7],exitDepth:5,
  keys:{train:'列車鑰匙',map:'下水道地圖',card:'門禁卡',fuel:'發電機燃料'},
  start:'home',
  events:{chance:0.4},
  places:{
    home    :{name:'自己家',  x:110,y:300,stage:'house',    kind:'start',links:['store','gas']},
    store   :{name:'便利商店',x:250,y:200,stage:'store',    kind:'fight',enc:'defend',links:['home','gunshop','pharmacy'],
              picks:[{name:'收銀機與貨架',scrap:14},{name:'櫃檯後的急救箱',herb:2}]},
    gas     :{name:'加油站',  x:250,y:380,stage:'gas',      kind:'fight',enc:'defend',variant:'survive',links:['home','hardware','truck'],key:'fuel',
              picks:[{name:'汽油與空瓶',molotov:3,grenade:1},{name:'維修間的工具',scrap:10,flash:1}]},
    gunshop :{name:'槍械行',  x:410,y:120,stage:'warehouse',kind:'fight',enc:'search',links:['store','police'],key:'card',
              picks:[{name:'架上的散彈槍',weapon:'shotgun',ammo:2},{name:'工作檯上的零件',part:2,scrap:6}]},
    pharmacy:{name:'藥局',    x:410,y:270,stage:'store',    kind:'fight',enc:'defend',links:['store','hardware','church'],
              picks:[{name:'草藥與繃帶',herb:2,heal:3},{name:'一針強心劑',maxHp:1}],
              late:{step:5,text:'被洗劫一空',kind:'empty'}},
    hardware:{name:'五金行',  x:410,y:380,stage:'warehouse',kind:'shop', links:['gas','pharmacy','truck'],
              late:{step:5,text:'趁火打劫：漲價五成',priceMul:1.5}},
    police  :{name:'警察局',  x:580,y:120,stage:'basement', kind:'fight',enc:'elite',variant:'hunt',links:['gunshop','church','station'],key:'map',
              picks:[{name:'證物室的麥格農',weapon:'magnum',ammo:2},{name:'鎮暴裝備',flash:2,grenade:2,ammo:2}]},
    church  :{name:'教堂',    x:580,y:270,stage:'church',   kind:'camp', heal:3,links:['pharmacy','police','hospital'],
              late:{step:6,text:'被攻陷了：要打一場',kind:'fight',enc:'defend',picks:[{name:'倖存者留下的東西',herb:1,ammo:2},{name:'奉獻箱',scrap:12}]}},
    truck   :{name:'軍用卡車',x:580,y:410,stage:'warehouse',kind:'fight',enc:'search',variant:'breakout',links:['gas','hardware','sewer'],key:'train',
              picks:[{name:'車上的衝鋒槍',weapon:'smg',ammo:2},{name:'軍用補給箱',frost:2,ammo:3,scrap:8}]},
    station :{name:'火車站',  x:800,y:110,stage:'subway',   kind:'exit', boss:'nest',needs:['train'],links:['police']},
    hospital:{name:'醫院頂樓',x:800,y:270,stage:'hospital', kind:'exit', boss:'maw',extra:'necro',needs:['card','fuel'],links:['church']},
    sewer   :{name:'下水道',  x:800,y:410,stage:'basement', kind:'exit', boss:'hive',dark:true,needs:['map'],links:['truck']},
  },
};
