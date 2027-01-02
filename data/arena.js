/* 群戰模式資料表：單一房間、怪物有真實位置（左右 u：-1..1、遠近 z：0 遠 .. 1 貼臉）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.arena={
  hearts:6,atkZ:0.9,maxAlive:16,waveHeal:1,   // waveHeal＝每清完一波回幾心
  /* 武器：dmg 傷害｜rate 射擊間隔｜mag 彈匣｜reload 裝填秒數（shell:true＝一發一發裝）｜reserve 備彈(-1 無限)
     knock 擊退（z 單位）｜stun 硬直秒數｜crit 爆頭倍率｜radius 範圍（畫面像素，散彈）｜near 貼臉加成：傷害與擊退從 [遠,近] 內插
     pierce 貫穿｜slow 每發緩速｜heat 連射擴散上限(px) */
  weapons:{
    pistol :{name:'手槍',  dmg:2.3,rate:0.16, mag:12,reload:0.9, reserve:-1, knock:0.035,stun:0.14,crit:2.2,kick:0.5,hardMul:0.5,sig:{name:'穿甲',stat:'hardMul',step:0.25,text:'對硬目標 +25%（兩級後不再打折）'}},
    shotgun:{name:'散彈槍',pellets:8,dmg:3,  rate:0.55, mag:6, reload:0.3, shell:true,reserve:18,knock:0.06,stun:0.5, crit:1.3,radius:56,near:[1,4.4],nearKnock:[1,4.6],nearZ:[0.32,0.78],rangeZ:[0.05,0.24],pelletMul:2,pelletPierce:2,pelletKeep:0.7,   // 每顆彈丸各自判定（圈內隨機的一點，沒打在身上就落空）｜nearZ＝近距離加成從哪個 z 開始、到哪個 z 加滿｜rangeZ＝射程：比 [0] 還遠完全打不到，到 [1] 才有全力｜pelletMul＝八顆全中是 dmg 的幾倍｜pelletPierce＝每顆彈丸打中一隻後還能再穿幾隻，力道剩 pelletKeep
      kick:1.6,gib:true,sig:{name:'轟退',stat:'knock',step:0.03,text:'擊退 +50%'}},
    smg    :{name:'衝鋒槍',dmg:2.1,rate:0.085,mag:36,reload:0.95, reserve:108,knock:0.01,stun:0.05,crit:1.6,slow:0.22,heat:13,kick:0.28,sig:{name:'緩速',stat:'slow',step:0.15,text:'每發多緩 15%'}},
    magnum :{name:'麥格農',pierce:3,dmg:13,  rate:0.5,  mag:6, reload:1.5, reserve:18, heavyMul:1.8,   // heavyMul＝對巨怪、菁英、BOSS 與巢母部位的傷害倍率
       knock:0.15,stun:0.4, crit:2.0,kick:1.25,sig:{name:'致命',stat:'crit',step:0.75,text:'爆頭倍率 +0.75'}},
    /* 釘槍：傷害低，但打中的怪被釘在原地 pin 秒（巨怪與 BOSS 只有三成）。extra＝不是一開始就有的槍，要買或撿 */
    nailgun:{name:'釘槍',  dmg:2.2,rate:0.15, mag:24,reload:1.2, reserve:72, knock:0,stun:0.1,crit:1.5,kick:0.3,pin:2,extra:true,sig:{name:'釘牢',stat:'pin',step:0.75,text:'釘住 +0.75 秒'}},
    /* 榴彈發射器（遠距離版的散彈槍）：瞄準地板上的落點，榴彈飛 fly 秒後爆炸。dmg＝爆炸傷害、boom＝範圍；far＝範圍倍率 [落在最近, 落在最遠]（越遠越大）
       拿著它的時候用汽油彈、手榴彈、冰霜彈，會改成從發射器打出去：範圍 ×itemBoost，而且不會因為落點遠而變小 */
    launcher:{name:'榴彈槍',special:'launcher',dmg:18,rate:0.9,mag:1,reload:1.5,reserve:8,knock:0,stun:0,crit:1,kick:1.7,fly:0.35,boom:{ru:0.26,rz:0.2},far:[0.85,1.5],itemBoost:1.5,extra:true,up:{mag:{add:1,max:2}},   // up＝這把槍自己的升級規則：彈匣一級多 1 發，最多 2 級
             
              sig:{name:'爆裂',stat:'blast',step:0.2,text:'爆炸範圍 +20%'}},
    /* 電弧槍：打中一隻，電流跳到旁邊 chain 隻（每跳一次傷害 ×fall；能跳的距離 chainR [橫向, 遠近]）。
       導電的目標（淋濕、結冰、被釘住或夾住、站在酸液或油裡）：多跳 wetChain 隻，而且這條電路上的怪都麻痺 shock 秒 */
    /* 電弧槍：每發的電量是 dmg。只電到一隻：牠全吃。旁邊（chainR 內）有別的怪：最多再跳 chain 隻，總電量變成 dmg×(1+share×多電到的隻數)，大家平分。
       不分部位（沒有爆頭、不會打斷手腳），也不受盔甲、盾、硬皮、指揮官的減傷。BOSS、油罐、觸手照牠們自己的規則算。淋濕／結冰／被釘住的怪：多跳 wetChain 隻並麻痺 shock 秒 */
    arc:{name:'電弧槍',special:'arc',dmg:2.6,rate:0.12,mag:40,reload:1.5,reserve:160,knock:0,stun:0.05,crit:1,kick:0.12,chain:3,chainR:[0.6,0.4],share:0.35,wetChain:3,shock:0.6,extra:true,
         sig:{name:'導電',stat:'chain',step:1,text:'多跳 1 隻'}},
  },
  /* 每把槍自己的「特性」升級（sig）：name 名稱｜stat 加強哪一個數值｜step 每級加多少｜text 畫面上的說明。等級上限、價錢和前置條件在 mods.upgrades.sig（只有兩級：每一級都是一大步）。
     hardMul＝這把槍打硬目標（巨怪、菁英、BOSS）的傷害倍率（手槍 0.5，可以用特性升級補回來）
     pinVuln＝被釘住或被捕獸夾夾住的怪，受到「釘槍以外」的傷害倍率 */
  /* 護甲（任何怪都可以有，行為在 js/extras.js 的 xArmor）：怪的資料寫 armor:{zones:[可能有護甲的部位], n:幾個部位有（隨機挑）}，
     有分級的怪可以在 tiers 用 armorN 蓋掉 n。部位：head 頭盔、torso 防彈背心、arm 護手、leg 護腿。
     打在有護甲的部位：傷害只剩 block 倍，護甲自己扣血（每片＝怪的血量 × hp）；打破了那個部位才正常受傷。
     pierce＝各種槍打護甲的倍率（沒列的是 1）；爆炸、火、機關不管護甲。 */
  armor:{hp:0.45,block:0.15,pierce:{magnum:3,nailgun:1.6,launcher:2},names:{head:'頭盔',torso:'防彈背心',arm:'護手',leg:'護腿'}},
  depthCap:8,   // 全遊戲的難度天花板：撤離路線與小鎮的關底都是這個難度，其他關卡往回推
  /* 能力（小鎮的能力店賣；可以升級）：step＝每級的效果、cost＝每一級要多少零件 */
  skills:{
    scav:{name:'拾荒',text:'殺怪掉補給的機率',step:0.25,cost:[10,16,24]},
    limb:{name:'解剖',text:'打斷手腳、打爛頭需要的傷害',step:-0.15,cost:[10,16,24]},
    boom:{name:'爆破',text:'投擲物、爆炸、機關的傷害',step:0.15,cost:[12,18,26]}},
  /* BOSS 才給的能力（買不到）：regen＝wait 秒沒受傷後，每 every 秒回半顆心｜superPistol＝手槍傷害 +dmg，而且打硬目標不減半｜partner＝永久的同伴（行為見 buddy） */
  boons:{
    holster:{name:'快拔槍套',text:'收著的槍會自己裝填'},
    regen:{name:'自癒',text:'8 秒沒受傷就慢慢回血',wait:8,every:6},
    tough:{name:'厚皮',text:'心的上限 +2',hearts:2},
    superPistol:{name:'改造手槍',text:'手槍傷害 +40%，打硬目標不再減半',dmg:0.4},
    partner:{name:'同伴',text:'一個拿釘槍的幫手永遠跟著你：釘住靠近的怪，有怪貼臉時把牠推開'}},
  /* 蓄力（裝了蓄力機構的槍）：按住 t 秒蓄滿；放開時依蓄了多少，傷害乘到 dmg 倍、貫穿 +pierce（蓄滿才有）、擊退與硬直乘到 knock／stun 倍。按不到 min 秒＝普通的一槍 */
  charge:{t:1.1,min:0.18,dmg:2.5,pierce:1,knock:2,stun:2},
  carryMax:4,   // 最多帶幾把槍上場
  /* 腰帶：投擲物與道具最多帶 beltMax 種上場，照順序對應 beltKeys 這幾個鍵（在改裝畫面選要帶哪些）。草藥不佔腰帶，固定按 N */
  beltMax:4,beltKeys:['Z','X','C','V'],
  /* 右鍵防禦：按住舉起來，最多舉 hold 秒，放下後 cd 秒才能再舉；舉著的時候不能開槍。
     擋下的攻擊傷害 ×mul；在被打中前 perfect 秒內才舉起來＝完全擋下，而且把打你的怪震退 stagger 秒。unblock＝擋不了的來源 */
  guard:{hold:1.2,cd:2.5,perfect:0.3,mul:0.5,stagger:1.4,unblock:['smoke','acid','burn','gas','molotov','grenade','barrel','launcher','fire','spore','back']},
  pinVuln:1.5,
  tierDefault:2,
  weaponSfx:{pistol:'shot',shotgun:'shell',smg:'smg',magnum:'revolver',nailgun:'nailgun',launcher:'launch',arc:'zap'},
  /* 命中的聲音（依傷害來源；沒寫的用 hit） */
  weaponHit:{pistol:'hit',smg:'hit_soft',shotgun:'hit_heavy',magnum:'hit_heavy',nailgun:'hit_nail',arc:'hit_zap',turret:'hit_soft',buddy:'hit_soft',molotov:'hit_burn',acid:'hit_burn',steam:'hit_burn'},   // 每把槍開火的音效（data/sounds.js 的名稱）
  weaponOrder:['pistol','shotgun','smg','magnum','nailgun','launcher','arc'],
  /* holster＝收在身上的槍會自己慢慢裝填：花的時間是手動裝填的幾倍。換槍比等裝填快。
     dark＝黑暗（場景本來就暗、停電、熄燈）時：spd 怪的速度倍率；blind＝準心不再變色提示打不打得到 */
  holster:1.8,
  dark:{spd:1.3,blind:true,black:0.97,torch:95,litSpd:0.8,litPoise:1.5},   // litSpd / litPoise＝被別人的手電筒照到的怪：速度倍率、硬直累積倍率   // black＝全黑時畫面有多暗(0–1)；torch＝全黑時手電筒照得到的半徑（畫面像素）
  crashRush:{n:4,gap:0.5,kinds:['shambler','shambler','runner','crawler']},   // 車撞破牆之後，從破口湧進來的那一群
  /* 怪隨進度變硬：waveHp＝群戰每過一波血量多這麼多（比例）；守家與路線各自在開場時給倍率（enc.hpMul）
     heavyHit＝蓄力重擊：巨怪與菁英每 every 秒在遠處停下來蓄力 wind 秒，身上亮出一個要害（頭、手或腳）。
       蓄力期間打中那個部位累積到牠血量上限的 need 就破招（硬直 stagger 秒）；沒破掉就隔空重擊，扣 dmg 心。minZ＝離多近才會發動 */
  /* 投擲物：傷害跟著怪的血量一起變強（難度的血量倍率 ^ throwPow，再乘上關卡與波次的血量倍率）；
     丟得越近範圍越大：範圍 × near[0]（最遠）到 near[1]（最近） */
  throwables:{throwPow:0.8,near:[0.8,1.3]},
  selfBoom:['grenade','barrel','lamp','mine','gas','launcher'],   // 這些爆炸炸到自己時不會致命（最多剩半顆心）
  openTime:1.3,   // 物資箱：準心指著它按住 E 幾秒打開（開的時候不能開槍）
  /* 酸液（膨脹者炸完留下的）：dps 每秒傷害（對怪會跟著血量成長）｜nearZ 落在這麼近的地方你也會被腐蝕｜hurtEvery 每幾秒扣 hurt 心 */
  acid:{dps:1.6,nearZ:0.7,hurtEvery:1.4,hurt:0.5},
  hurtGrace:0.7,   // 被打到之後有幾秒不會再受傷
  scaling:{waveHp:0.1},
  /* 受傷來源顯示的名字（沒列的用怪物自己的名字） */
  hurtNames:{nest:'蟲群的衝撞',nestacid:'成蟲的酸液',sting:'成蟲的突刺',brake:'緊急煞車',heavy:'蓄力重擊',smoke:'濃煙',acid:'地上的酸液',grenade:'爆炸',barrel:'油桶的爆炸',molotov:'自己的火',gas:'煤氣爆炸',back:'背後的怪',flame:'油罐的噴火',ember:'油罐甩的火',burn:'身上的油燒起來',spore:'孢子雲',bug:'飛蟲',swarm:'蟲群衝撞',spike:'尖刺',tentacle:'觸手',eye:'牆上的眼睛',boss:'巨口',grabber:'被抓住',web:'蛛網',rock:'丟過來的石頭',soul:'靈魂彈',fire:'火'},
  /* 蓄力重擊：weak＝蓄力時要害被打掉這個比例以上（但沒破招），重擊的傷害減半 */
  heavyHit:{every:[7,11],wind:2.2,need:0.14,dmg:2,stagger:1.8,minZ:0.3,weak:0.5,ring:[9,16]},   // ring＝要害上黃圈的半徑 [收到最小, 一開始多出來的]
  /* 不疊加規則：玩家被剝奪操作時（黏住、被抓、手麻、閃白、孢子霧）怪不會開始新的蓄力；有怪在蓄力時，新來的剝奪效果只剩 softMul 倍的時間 */
  /* prepBreak＝怪在蓄力（瞄準、丟東西、嚎叫、吹哨…）時，被打掉血量上限的這個比例就會被打斷；頭上的綠條就是這個進度 */
  fair:{softMul:0.3,prepBreak:0.1},
  /* 飛過來可以打下來的東西。dur＝飛行秒數｜r＝判定半徑｜size＝飛到臉上時至少多大｜grow＝至少放大幾倍｜spread＝落點左右偏多少（畫面像素）
     acid 吐酸者的酸液｜spike 掩體射手的骨刺｜rock 巨口與巨怪丟的石塊（要打 hp 下） */
  /* web 蛛網：爬牆者在天花板上吐的。黏到你 webTime 秒內不能換方向（守家）、不能換槍（其他模式）；可以打下來 */
  webTime:5,webChance:0.5,
  /* 手槍打硬的東西（巨怪、菁英、BOSS、巢母的部位）傷害倍率 */

  /* 飛行物：dur 飛幾秒｜r 判定半徑｜size/grow 飛到面前時放大多少｜arc 拋物線的高度｜spread 落點左右的誤差｜hp 要打幾點才掉｜dmg 打中你扣幾心
     path＝飛法：arc 拋物線（預設）｜line 直直飛過來｜roll 沿著地板滾過來（會彈跳）
     shape＝外型：chunk 石塊（預設）｜blob 一團黏液｜fire 火球（拖著火星）｜wisp 鬼火｜nade 手榴彈｜blade 旋轉的金屬片｜boulder 圓石。col＝[外框, 主色, 亮面] */
  /* pop＝在半空中被打爆時對附近的怪的效果：r 畫面上的半徑（像素）｜dmg 傷害（會照爆炸的倍率放大）｜stun 暈幾秒｜boom 有爆炸的畫面 */
  projectiles:{web:{dur:1.8,r:8,size:3.2,grow:2.6,arc:26,spread:40,hp:1,dmg:0},acid:{dur:1.7,r:7.5,size:3.2,grow:2.6,arc:34,spread:60,hp:1,dmg:1,pop:{r:46,dmg:3,text:'酸液濺開'}},spike:{dur:1.15,r:6,size:3.4,grow:3,arc:10,spread:40,hp:1,dmg:1},oil:{dur:1.7,r:8,size:3.4,grow:2.6,arc:46,spread:50,hp:3,dmg:0,shape:'blob',col:['#0b0a10','#1a1a26','#6a5ab0']},ember:{dur:1.5,r:8,size:3.4,grow:2.6,arc:40,spread:50,hp:3,dmg:1,shape:'fire',col:['#3a1206','#ff6a1e','#ffd85a']},
    flashbang:{dur:1.7,r:6,size:3,grow:2.6,arc:60,spread:36,hp:1,dmg:0,pop:{r:110,stun:2.5,text:'在牠們中間閃了'},shape:'nade',col:['#0b0a10','#c8c8d4','#ffffff']},oilthrow:{dur:2,r:13,size:3.6,grow:2,arc:70,spread:26,hp:45,dmg:3,shape:'oilman',col:['#0b0a10','#16161e','#6a5ab0']},
    spore:{dur:4.2,r:13,size:3,grow:2.2,arc:8,spread:60,hp:5,dmg:0,path:'line',shape:'cloud',col:['#1e3a12','#5a9a3a','#b8e890']},swarm:{dur:1.9,r:13,size:3.4,grow:2.2,arc:18,spread:36,hp:10,dmg:2,shape:'swarm',col:['#0b0a10','#3a2a20','#ff3030']},
    nade:{dur:1.7,r:6,size:3,grow:2.6,arc:64,spread:36,hp:1,dmg:2,pop:{r:72,dmg:12,stun:0.8,boom:true,text:'在半空中炸了'},shape:'nade',col:['#0b0a10','#4a6a34','#8aa860']},punch:{dur:1.15,r:6.5,size:3.2,grow:2.8,arc:4,spread:50,hp:3,dmg:1,path:'line',shape:'blade',col:['#0b0a10','#8a94a6','#e8e8f0']},
    boulder:{dur:2,r:8,size:3.6,grow:2.4,arc:0,spread:50,hp:7,dmg:1,path:'roll',shape:'boulder',col:['#0b0a10','#5a4a40','#8a7a66']},
    soul:{dur:1.5,r:7,size:3.2,grow:2.6,arc:18,spread:50,hp:2,dmg:1,shape:'wisp',col:['#0b140a','#4a9a3a','#c8ff9a']},rock:{dur:1.4,r:7,size:3.4,grow:2.4,arc:50,spread:60,hp:5,dmg:1}},
  /* 攜帶式砲塔（C）：放在準心指的地上，自己射最近的怪。ammo 發打完就報廢；也會被怪打壞。start＝開局帶幾座 */
  /* 物品欄的道具：itemOrder＝在面板上的順序。每一種的資料在自己的那一行（砲塔在 deploy）：
     name 名稱｜key 快捷鍵｜start 開局帶幾個｜max 最多帶幾個；其他欄位是各自的效果 */
  /* 撤離路線與逃離小鎮的開局：四把基礎槍都帶著；手槍以外的備彈只有平常的 reserve 倍（子彈要省著用）。其他三把是特殊槍，在商店買 */
  startGuns:{list:['pistol','shotgun','smg','magnum'],reserve:0.5},
  itemOrder:['molotov','grenade','flash','frost','herb','decoy','mine','trap','turret'],
  deploy:{name:'攜帶式砲塔',key:'C',start:0,max:3,ammo:36,rate:0.55,dmg:3},
  /* 手榴彈（V）：丟到準心的位置，fuse 秒後爆炸。離自己太近也會被炸到 */
  /* 閃光彈（F／右鍵）：全場的怪暈 t 秒，並把場景照亮 light 秒｜冰霜彈（B）：丟到準心，範圍內結冰 t 秒｜草藥（N）：回 heal 心 */
  flash:{name:'閃光彈',key:'F',start:1,max:4,t:3,light:5},
  frost:{name:'冰霜彈',key:'B',start:0,max:3,ru:0.36,rz:0.28,t:3.5},
  herb:{name:'草藥',key:'N',start:1,max:3,heal:2,auto:1},   // auto＝倒下時自動吃只回這麼多
  grenade:{name:'手榴彈',key:'V',start:1,max:4,fuse:0.9,boom:{ru:0.36,rz:0.28,dmg:24}},
  /* 放在地上的道具（丟在準心指的地上）。decoy 誘餌：t 響幾秒，還沒走過它的怪都會圍過去（BOSS、巨怪、竊賊不理）
     mine 絆線地雷：arm 放下後幾秒才有作用，第一隻踩到的引爆｜trap 捕獸夾：hold 夾住幾秒（bigMul＝對巨怪與 BOSS 的倍率）、dmg 傷害、limp 之後瘸腿的速度倍率 */
  decoy:{name:'誘餌',key:'X',start:0,max:3,t:7},
  mine:{name:'絆線地雷',key:'Y',start:0,max:4,arm:0.6,boom:{ru:0.3,rz:0.22,dmg:20}},
  trap:{name:'捕獸夾',key:'U',start:0,max:4,hold:5,bigMul:0.5,dmg:4,limp:0.5},
  oilLife:60,oilFire:6,rainFire:2,   // rainFire＝下雨時火熄得快幾倍   // 地上的油留多久｜油燒起來燒幾秒
  /* BOSS 階段（巨口、蟲巢、油罐、單一房間的巢母）：血掉到 at 的比例時發狂——叫來 pack 這一批怪、速度 ×rage */
  /* 怪的共用特性（寫在 monsters 的每一行）：hard＝硬目標（麥格農加成、手槍打折）｜big＝體型大（誘餌不理、捕獸夾與釘槍只有部分效果）｜phased＝有階段的 BOSS
     ai＝用哪一套專屬行為（part 巢母的部位、maw 巨口、nest 蟲巢、necro 喚屍者、thief 竊賊；沒寫＝一般的怪）｜bossWave＝牠當 BOSS 時用哪一波（下面的 xxxWave） */
  /* heavy＝會蓄力重擊（heavyHit）的怪。菁英一律會 */
  phases:{at:[0.66,0.33],rage:1.15,guard:1.5,   // guard＝剛發狂的幾秒內打不動；血量一次最多掉到下一個門檻
    pack:{n:2,gap:0.8,kinds:['runner','shambler','crawler']}},
  /* gore＝血腥程度：corpseStay 屍體留在地上幾秒才變成血泊｜pool 血泊大小倍率｜maxCorpses 場上最多記幾具屍體（啃屍者會去吃）
     green＝這些怪種流綠色的血 */
  /* blood＝每次命中噴幾倍的血｜hitSplat＝每次命中在地上留下一小灘血的機率｜wallSplat＝命中時噴到後牆上的機率 */
  gore:{tintA:0.62,tint:{hit:'#d01020',molotov:'#ff8a2a',barrel:'#ff8a2a',lamp:'#ff8a2a',fire:'#ff8a2a',gas:'#ff8a2a',acid:'#9cff7a',arc:'#bfe8ff',steam:'#ffffff',flash:'#ffffff'},   // 受傷時整隻染上的顏色（依傷害來源；hit＝一般）與濃度
    screenZ:0.6,screenN:5,blood:2.2,hitSplat:0.45,wallSplat:0.2,corpseStay:9,pool:2.3,maxCorpses:14,green:['spitter','bloater','crawler']},
  molotov:{name:'汽油彈',key:'G',start:1,max:6,dur:5,ru:0.3,rz:0.16,dps:3.2},
  /* 怪物：hp｜spd 每秒前進的 z｜dmg 攻擊扣幾心｜kb 擊退抗性(1 正常)｜hw/h 判定框(造型像素，半寬/高)｜score */
  /* 怪物的「基礎模型」——下面這些欄位任何一隻怪都可以用，和牠長什麼樣子無關：
       基本數值：hp 血｜spd 速度｜dmg 咬一下幾心｜kb 被擊退的倍率｜hw 半寬、h 身高（判定用）｜score｜scrap
       move 怎麼靠近（沒寫＝直直走過來咬）：'zig' 之字形跑、中距離撲（要 zig、leapZ、leapWind、leapTime；ambush＝先躲掩體的機率）
            'spit' 停在 holdZ 丟東西（spitEvery 秒一次）｜'charge' 走到 chargeZ 蓄力衝過來｜'ceil' 走天花板（ceilSpd、dropAt）｜'cover' 躲掩體探頭射（holdZ、hide、peek）
       via 從哪種入口進來：'vent' 通風口｜'win' 窗戶｜沒寫＝門或窗｜quick 走路動畫的倍率｜goGen 護衛關卡裡有機率去打發電機
       其他通用的：boom 死亡爆炸｜pus 定時鼓起的弱點｜maw 頭打不穿、弱點在嘴｜heavy 會蓄力重擊｜hard 硬目標｜big 大型（不被控場）｜wrecker 拆工事｜howl 嚎叫強化｜throwEvery 丟石頭
       art＝{like:'某一隻人形怪'}：沒有自己畫法的怪，用那隻的骨架與動作（比例和顏色在編輯器的造型分頁調）
     自己加的怪寫在最下面的 custom（或從編輯器匯入，存在瀏覽器的 homeguard:monsters）。 */
  monsters:{
    shambler:{name:'遊蕩者',hp:10,spd:0.09, dmg:1,kb:1,  hw:9, h:52,score:10,scrap:1,goGen:true},
    runner  :{ambush:0.5,name:'衝刺者',hp:5, spd:0.2,  dmg:1,kb:1.3,hw:7, h:54,score:15,scrap:1,leapZ:0.5,zig:0.5,leapWind:0.45,leapTime:0.6,move:'zig',goGen:true},   // leapWind＝起跳前蹲下蓄力的秒數；leapTime＝滯空秒數
    crawler :{name:'爬行者',hp:3, spd:0.27, dmg:0.5,kb:1.4,hw:15,h:16,score:8,scrap:0.5,via:'vent',quick:1.5,goGen:true},
    spitter :{name:'吐酸者',hp:9, spd:0.075,dmg:1,kb:1,  hw:9, h:56,score:20,scrap:2,holdZ:0.4,spitEvery:4.2,move:'spit'},
    bloater :{name:'膨脹者',hp:12,spd:0.06, dmg:2,kb:0.6,hw:17,h:50,score:20,scrap:2,boom:{ru:0.34,rz:0.2,dmg:9,propMul:2,acid:6},pus:{every:[4,6],dur:1.8,z:[0.2,0.8],r:3.5}},   // propMul＝爆炸對工事的傷害倍率｜acid＝炸完留下一灘酸液幾秒｜pus＝背上的膿包每 every 秒鼓起來 dur 秒：這時打中它（半徑 r）直接打死、而且不會爆炸
    brute   :{hard:true,big:true,heavy:true,throwEvery:10,name:'巨怪',  hp:56,spd:0.05, dmg:2,kb:0.3,hw:24,h:78,score:60,scrap:5,chargeZ:0.42,chargeSpd:0.75,maw:{y:30,hw:15,hh:10},move:'charge'},   // maw＝頭打不穿，弱點是肚子上的嘴（離腳底 y、半寬 hw、半高 hh，都乘上縮放）：只有蓄力／攻擊時張開
    /* 爬牆者：從窗戶爬上牆、沿天花板倒掛著過來，到頭頂才落下。在天花板上被打中會摔下來。ceilSpd＝天花板上的前進速度；dropAt＝爬到多近才落下 */
    climber :{name:'爬牆者',hp:7, spd:0.1,  dmg:0.5,kb:1.2,hw:15,h:16,score:25,scrap:2,ceilSpd:0.21,dropAt:0.74,move:'ceil',via:'win',quick:1.5},
    /* 掩體射手：躲到掩體後面，探頭射骨刺（很快、很難擊落）。只有探頭時打得到，或用貫穿武器、燒牠、打爛掩體 */
    sniper  :{name:'掩體射手',hp:8,spd:0.13,dmg:1,kb:1,  hw:8, h:54,score:30,scrap:2,holdZ:0.34,hide:[1.6,2.6],peek:1.5,move:'cover'},
    /* 巢母的身體部位：打任何一個都扣共同血條（見 hive） */
    tentacle:{hard:true,ai:'part',name:'觸手',hp:16,spd:0,dmg:1,kb:0,hw:9, h:64,score:30,scrap:0,part:true},
    eye     :{hard:true,ai:'part',name:'巢母的眼',hp:99999,spd:0,dmg:1,kb:0,hw:14,h:20,score:0,scrap:0,part:true},   // 守家最後一夜牆上的中眼（js/house_hive.js）
    spike   :{hard:true,ai:'part',name:'尖刺',hp:9, spd:0,dmg:1,kb:0,hw:14,h:30,score:20,scrap:0,part:true},
    core    :{hard:true,ai:'part',name:'巢母之眼',hp:9999,spd:0,dmg:0,kb:0,hw:40,h:84,score:800,scrap:0,part:true},
    thief   :{ai:'thief',name:'竊賊',  hp:14,spd:0.16,dmg:0,kb:0.8,hw:8, h:48,score:60,scrap:4,thief:true},   // 不咬人，專偷槍。行為見下面的 thief
    wrecker :{name:'拆除者',hp:22,spd:0.1, dmg:1,kb:0.6,hw:13,h:56,score:35,scrap:3,wrecker:true,propDmg:16},   // 專拆工事：先去打沙包、砲塔、掩體（每下 propDmg），拆光了才來找你
    /* 嚎叫者：停在 holdZ 不靠近；每 every 秒蓄力 wind 秒後嚎叫，範圍內（ru、rz）的怪 t 秒內速度 ×spd、出手間隔縮短到 1/cool。蓄力時打出硬直、或把牠的頭打爛，就叫不出來 */
    howler  :{name:'嚎叫者',hp:12,spd:0.1,dmg:1,kb:0.9,hw:8,h:56,score:35,scrap:3,howl:{holdZ:0.3,every:7,wind:1.4,ru:0.7,rz:0.5,t:6,spd:1.5,cool:2}},
    /* 地點特色怪。行為在 js/extras.js。
       tiers＝隨地點等級解鎖的行為（第 1、2、3、4 級各一格，寫的是「這一級起多了什麼」，會累加）：hpMul／spdMul 血量與速度的倍率，其他欄位是各怪自己的開關。
         小鎮的戰鬥地點用地點的等級；其他場合（限時、撤離路線、關底）一律用 tierDefault。
       oil＝油人：burn 點著後燒幾秒就死、spd 點著後速度倍率（死後留一灘油，油碰到火會燒起來）
       shield＝防暴盾：hp 盾吸收多少傷害會碎（打斷手也會掉盾；貫穿、火、爆炸不受盾影響）｜ammoDrop＝死後掉子彈
       ice＝凍屍：t 幾秒後解凍、block 冰殼還在時受到的傷害倍率、spd 解凍後的速度倍率（火可以馬上融掉）
       pin＝感染的士兵：死後掉一顆拔了插銷的手榴彈，fuse 秒後爆炸（指著它按 E 可以撿走）
       tanker＝油罐（BOSS）：閥門打開後 valveOpen 秒會自己合上；開著的閥門是沒有裝甲的破口，打那裡吃 openMul 倍的傷害（1＝和打一般的怪一樣），開著的時候才漏油、才點得著；每多開一個，牠噴火扣血更密、火雨多一顆（×(1+openFire×開著的數量)）｜leakAt 血掉到這些比例時各爆一個閥門（漏一灘油、變慢 slow 倍）、burn 被火點著一次燒幾秒（要一直有你放的火才會繼續燒；牠自己漏的油燒起來不算）、dps 燃燒時每秒扣血量的比例、blowZ 走到多近就整個炸開、hurt 炸到你扣幾心 */
    oilman  :{name:'油人',  hp:16,spd:0.06, dmg:1,kb:0.6,hw:15,h:50,score:30,scrap:2,oil:{burn:7,spd:5.5,igniteAt:0.55,hurt:2,reachZ:0.68,reachHurt:1,boom:{ru:0.42,rz:0.28,dmg:12,fire:3}},
              roll:{from:0.3,wind:1,spd:5,block:0.25,hurt:2},burst:{at:8,n:2,z:[0.2,0.36],stun:2},
              tiers:[{},{trail:0.1},{burst:true},{roll:true}]},   // 2 級：一路滴油｜3 級：每一波開打不久，外面的爆炸把 burst.n 隻油人炸進房間中間｜4 級：會縮成一球滾過來（滾的時候傷害只剩 roll.block；被打出硬直、擊退、夾住就停）   // 身上帶著火苗：血掉到 igniteAt 以下（或碰到火）就整個燒起來。著火後衝到你面前自爆扣 hurt 心；在半路被打死或燒完就原地爆炸（boom，會炸到旁邊的怪），離你夠近（z ≥ reachZ）的話你也被波及 reachHurt 心
    riot    :{name:'防暴警察',hp:20,spd:0.07,dmg:1,kb:0.5,hw:11,h:56,score:35,scrap:3,ammoDrop:true,
              /* 警察局專用。baton＝電擊棒打中你之後幾秒不能開槍｜閃光彈：在遠處（z < bangZ）每 bangEvery 秒準備 bangWind 秒後丟出（可以打下來），打中你畫面全白 blind 秒｜shieldHp＝盾吸收多少傷害會碎 */
              riot:{bangZ:0.45,bangEvery:8,bangWind:1.1,blind:2.8,shieldHp:24},
              armor:{zones:['head','torso','leg'],n:1},tiers:[{baton:1.2,armorN:1},{armorN:2,spdMul:1.15},{armorN:3,bang:true},{shield:true}]},   // 1 級：比較快、比較硬｜2 級：電擊棒｜3 級：丟閃光彈｜4 級：拿盾
    frozen  :{name:'凍屍',  hp:13,spd:0.035,dmg:1,kb:0.7,hw:9,h:52,score:30,scrap:2,ice:{t:7,block:0.3,spd:6,shatter:{ru:0.4,rz:0.3,t:4}},
              tiers:[{},{block:0.2},{thaw:5,hpMul:1.3},{mend:true}]},   // 2 級：冰殼更硬｜3 級：解凍更快、更硬｜4 級：解凍的時候血回滿（所以要在凍著的時候殺掉）   // shatter＝還凍著的時候被殺：冰殼碎裂，範圍內的怪結冰 t 秒
    /* 列車長（火車站的關底）：停在 holdZ 不靠近；每 whistle 秒吹一次哨，從車門叫來 pack 這一批；每 shoot 秒丟一次東西（可以打下來）。牠死了其他的怪也跟著倒 */
    conductor:{hard:true,big:true,phased:true,bossWave:'conductorWave',name:'列車長',hp:110,spd:0.08,dmg:1,kb:0.2,hw:10,h:70,score:800,scrap:10,conductor:{holdZ:0.34,whistle:9,shoot:4.5,cover:0.35,wind:1.8,brake:{every:14,first:8,wind:1.5,lurch:0.2,stun:0.8,dmg:1},pack:{n:3,kinds:['runner','shambler','crawler','riot','soldier']}}}   /* 列車長：平常躲在車門後（傷害 ×cover），只有探出來吹哨或拉煞車（蓄力 wind 秒）時才打得痛，這時打夠傷害可以打斷。
       吹哨成功＝下一節車廂進站倒出 pack；被打斷＝那一節不來。brake＝緊急煞車：全場的怪往你這邊滑 lurch、你被甩得手麻 stun 秒並扣 dmg 心（防禦擋得住） */,
    soldier :{name:'感染的士兵',hp:18,spd:0.09,dmg:1,kb:1,hw:9,h:54,score:40,scrap:3,pin:{fuse:2.4},
              /* 帶的武器有數量：子彈 shots 發、手榴彈 nades 顆，用完就走過來打人。在遠處（z < aimZ）丟手榴彈（可以打下來），走近了舉槍瞄準 aimWind 秒後開一槍扣 aimDmg 心（擋不掉）。
                 準備的時候把牠打出硬直、或把手打廢，就會中斷。armor＝穿盔甲後，頭、手、腳受到的傷害倍率（要打身體） */
              sol:{aimZ:0.42,nadeEvery:6,nadeWind:1.2,aimEvery:4,aimWind:1.3,aimDmg:1,armor:0.25},
              armor:{zones:['head','arm','leg'],n:0},tiers:[{spdMul:1.25,hpMul:1.2},{aim:true,shots:2},{nade:true,nades:1,shots:3},{armorN:3,nades:2}]},   // 1 級：只是比較快、比較硬｜2 級：帶槍（2 發）｜3 級：多一顆手榴彈、子彈 3 發｜4 級：頭盔、護手、護腳，手榴彈 2 顆
    tanker  :{hard:true,big:true,phased:true,ai:'tanker',bossWave:'tankerWave',name:'油罐',  hp:370,spd:0.03,dmg:2,kb:0,hw:34,h:104,score:500,scrap:10,boom:{ru:0.8,rz:0.45,dmg:30,fire:6},
              /* 牠在遠處（farZ）和近處（nearZ）之間來回：在遠處甩東西，然後走到近處噴火，噴完退回去。
                 bodyMul＝打身體的傷害倍率（要打閥門）｜valves＝四個閥門的位置 [橫向（身體半寬的倍數）, 高度（身高的比例）]、valveR 命中半徑（身高的比例）
                 valveHp＝一個閥門要吃多少傷害才爆（血量上限的比例）｜valveDmg＝爆一個扣多少血（比例）｜trail＝開始漏油後每走多遠滴一灘
                 wetWind＝牠站在灑水的那一區時，噴火蓄力的速度倍率（變慢）｜burn/dps＝漏油後被火點著一次燒幾秒、每秒扣血量的比例｜hurry＝著火時牠所有動作快幾倍
                 toss＝在遠處的連招：先甩一團油，gap 秒後甩一團火，再過 rest 秒往前走（兩樣都可以打下來）
                 oiled＝被油潑到之後 t 秒內，被火打中、被牠噴到、或近處（z ≥ fireZ）有火，就燒起來扣 dmg 心
                 flame＝噴火：走到近處後蓄力 wind 秒（肚子正中噴嘴的火變大；這時對噴嘴打出血量上限 need 比例的傷害就打斷——要有爆發力的槍才做得到，牠會暈 stagger 秒），
                        沒打斷就噴 dur 秒、每 every 秒燒你 dmg 心，並點燃牠前方地上的油｜rush＝往前走的速度倍率
                 prelit＝過了第幾個階段之後，護衛的油人一進場就是著火的 */
              tanker:{bodyMul:0.12,valves:[[-0.5,0.58],[0.44,0.62],[-0.29,0.37],[0.53,0.38]],valveR:0.11,valveHp:0.04,valveDmg:0.05,valveOpen:9,openMul:1,openFire:0.3,trail:0.045,
                      burn:4,dps:0.022,hurry:1.35,wetWind:0.6,farZ:0.2,nearZ:0.42,rush:4,toss:{first:1.5,gap:2.2,rest:1.2},volley:{n:5,gap:0.45,dur:3.4,arc:125,spread:150,dmg:1},oiled:{t:9,dmg:2,fireZ:0.5},
                      flame:{wind:2.2,need:0.03,dur:2,cut:0.7,every:1,dmg:1,stagger:3},prelit:1}},
    surgeon :{hard:true,phased:true,ai:'necro',bossWave:'surgeonWave',name:'怪醫',hp:200,spd:0.1,dmg:1,kb:0.3,hw:8,h:66,score:600,scrap:10,necro:true,empower:6,art:{like:'necro',tint:{5:'#8a9aa0',6:'#c8d4d8',7:'#f0f4f6'}}},   // 醫院的 BOSS：喚屍者的白袍版；empower＝被牠叫起來的怪發狂幾秒（變快、出手變密）｜art.tint＝借用的造型改哪幾個顏色
    necro   :{hard:true,phased:true,ai:'necro',name:'喚屍者',hp:120,spd:0.1, dmg:1,kb:0.3,hw:8, h:66,score:300,scrap:8,necro:true},   // 行為見下面的 necro
    nest    :{hard:true,big:true,phased:true,ai:'nest',bossWave:'nestWave',name:'蟲巢',  hp:690,spd:0,dmg:0,kb:0,hw:40,h:96,score:600,scrap:10,nest:true},   // 專屬造型在 js/sprites_arena.js 的 buildNest；行為見下面的 nest
    boss    :{hard:true,big:true,phased:true,ai:'maw',noPack:true,name:'巨口',  hp:345,spd:0.07,dmg:1,dmg2:2,kb:0,  hw:46,h:128,score:500,holdZ:0.5,bodyMul:0.6,weakMul:2.2},
  },
  /* 波次：events＝{t 秒, at 入口(door/winL/winR/vent), k 怪種, n 數量, gap 間隔}；fx：'shatter' 兩扇窗同時破、'dark' 熄燈 */
  waves:[
    {name:'第一波 · 破門',      events:[{t:1,at:'door',k:'shambler',n:6,gap:1.0},{t:6,at:'winL',k:'shambler',n:4,gap:0.9},{t:9,at:'winR',k:'shambler',n:3,gap:0.9}]},
    {name:'第二波 · 牠們會跑',  events:[{t:1,at:'door',k:'shambler',n:8,gap:0.75},{t:3,at:'winR',k:'runner',n:4,gap:1.1},{t:8,at:'winL',k:'runner',n:4,gap:1.0},{t:10,at:'door',k:'shambler',n:5,gap:0.7}]},
    {name:'第三波 · 三面夾擊',  fx:'shatter',events:[{t:1.5,at:'winL',k:'shambler',n:5,gap:1.0},{t:1.5,at:'winR',k:'shambler',n:5,gap:1.0},{t:7,at:'vent',k:'crawler',n:7,gap:0.45},{t:10,at:'door',k:'spitter',n:2,gap:2.5},{t:12,at:'door',k:'shambler',n:6,gap:0.8}]},
    {name:'第四波 · 熄燈',      fx:'dark',events:[{t:2,at:'door',k:'shambler',n:8,gap:0.75},{t:4,at:'winL',k:'runner',n:4,gap:0.9},{t:7,at:'door',k:'bloater',n:3,gap:2.5},{t:9,at:'vent',k:'crawler',n:7,gap:0.45},{t:12,at:'winR',k:'runner',n:4,gap:0.8},{t:14,at:'winL',k:'shambler',n:5,gap:0.6}]},
    {name:'第五波 · 大傢伙',    events:[{t:1,at:'door',k:'shambler',n:8,gap:0.65},{t:5,at:'door',k:'brute',n:1,gap:1},{t:6,at:'winL',k:'spitter',n:1,gap:1},{t:7,at:'winR',k:'spitter',n:1,gap:1},{t:10,at:'vent',k:'crawler',n:8,gap:0.35},{t:12,at:'winL',k:'runner',n:4,gap:0.8},{t:13,at:'door',k:'shambler',n:8,gap:0.6}]},
    {name:'第六波 · 全部一起',  fx:'shatter',events:[{t:1,at:'door',k:'shambler',n:10,gap:0.6},{t:2,at:'winL',k:'runner',n:5,gap:0.8},{t:3,at:'winR',k:'bloater',n:3,gap:2.2},{t:7,at:'door',k:'brute',n:2,gap:7},{t:9,at:'vent',k:'crawler',n:10,gap:0.35},{t:12,at:'winR',k:'spitter',n:2,gap:2},{t:15,at:'winL',k:'shambler',n:8,gap:0.55},{t:17,at:'door',k:'bloater',n:2,gap:2}]},
    {name:'BOSS · 巨口',boss:true,fx:'dark',events:[{t:2,at:'door',k:'boss',n:1,gap:1}]},
  ],
  /* 巨型 BOSS「巢母」：整個房間都是牠的身體。觸手、尖刺、眼睛共用一條血。
     眼睛平常閉著（傷害 ×closedMul）；每打斷 stunEvery 根觸手，牠會痛得睜眼 stun 秒（傷害 ×openMul）。 */
  hive:{hp:600,closedMul:0.12,openMul:1.6,stunEvery:5,stun:3,tentacles:[3,5],tentacleEvery:[3.2,2.0],spikeEvery:[6.5,4],addEvery:9},
  /* 場景物件：cover 掩體（可打爛）｜barrel 油桶（打爆：範圍傷害＋留下火）｜crate 物資箱（搜索目標）｜gen 發電機（護衛目標，怪會去打它） */
  props:{exit:{hp:420,hw:25,h:88},cover:{hp:40,hw:27,h:24,cover:true},pew:{hp:55,hw:34,h:30,cover:true},rack:{hp:30,hw:22,h:50,cover:true},ext:{hp:1,hw:5,h:26,freeze:{ru:0.36,rz:0.28,t:3.5}},
    sandbag:{hp:70,hw:30,h:13,block:0.22},turret:{hp:16,hw:9,h:24,block:0.1},locker:{hp:45,hw:12,h:42,shelter:true},barrel:{hp:4,hw:8,h:20,boom:{ru:0.3,rz:0.2,dmg:13,fire:3}},crate:{hp:9,hw:11,h:15},gen:{hp:34,hw:15,h:30},
    /* 守家各房間的固定機關（data/house.js 的 fixtures）。行為在 js/extras.js。
       stove 瓦斯爐：打壞後瓦斯外洩 gas.t 秒，然後整個房間爆炸一次（dmg 對所有怪；你面對著的話扣 1 心但不致命）
       場景機關（dev）：開槍打它就啟動，之後要等 cd 秒才能再用；打不壞。kind＝哪一種效果（行為在 js/extras.js 的 X_DEV）：
         ember 壁爐：開槍打它，火星濺成一道橫跨房間的火牆（wall），燒 fire 秒｜sprinkler 灑水總閥：滅掉所有的火、沖掉酸液和地上的油、洗掉你身上的油，場上的怪淋濕 wet 秒（變慢，結冰的時間 ×freeze）
         steam 蒸氣閥：前方這一排（橫向 ru 以內）的怪被燙傷 dmg、推回去 push、暈 stun 秒｜power 配電箱：全場亮 light 秒（怕光的被逼退、暗影被燒），之後跳電暗 dark 秒
         alarm 警報器：響 t 秒，還沒走過它的怪都往它走
       wardrobe 衣櫃：裡面躲著一隻怪，amb 秒之間隨機一個時間自己衝出來；先把衣櫃打爛，牠會摔出來暈 stun 秒，還會掉一樣東西 */
    stove:{hp:5,hw:13,h:24,gas:{t:3,dmg:24}},
    /* 煤氣罐（可以自己擺的工事）：打破後漏氣 gas.t 秒，然後整個房間爆炸——一般的怪直接炸死（kill），菁英和大型怪扣最大血量的 big，BOSS 照一般爆炸的算法吃 dmg；
       地上的油和油桶一起引爆；你還在這個方向的話扣 hurt 心（不致命，最少留半顆心） */
    gastank:{hp:5,hw:10,h:36,gas:{t:3,dmg:40,kill:true,big:0.6,hurt:2}},
    hearth:{hp:99999,hw:17,h:30,dev:{kind:'ember',name:'壁爐',cd:26,fire:6,dz:0.16,wall:[-0.72,0.72,0.24]}},   // wall＝火牆：從哪到哪、每隔多寬一團火（橫跨整個房間）
    sprinkler:{hp:99999,hw:7,h:30,dev:{kind:'sprinkler',name:'灑水總閥',uses:3,cd:20,wet:8,slow:0.3,freeze:1.7,zone:9,wetT:4}},
    sprinklerZ:{hp:99999,hw:7,h:30,dev:{kind:'sprinkler',name:'灑水口',uses:2,cd:14,wet:8,slow:0.3,freeze:1.7,zone:0.36,wetT:6}},   // zone＝只澆左右這麼寬的一區（加油站分左、中、右三個）；wetT＝那一區濕幾秒（期間點不著火）
    steam:{hp:99999,hw:9,h:26,dev:{kind:'steam',name:'蒸氣閥',cd:15,ru:0.58,dmg:7,push:0.9,stun:1.6,shove:0.45}},
    power:{hp:99999,hw:9,h:34,dev:{kind:'power',name:'配電箱',cd:25,light:5,dark:3,push:0.5,stun:2}},
    alarm:{hp:99999,hw:6,h:40,dev:{kind:'alarm',name:'警報器',cd:20,t:6}},
    wardrobe:{hp:26,hw:14,h:48,cover:true,ambush:{amb:[18,45],kind:'runner',stun:2.5,from:1}},
    egg:{hp:5,hw:8,h:13,egg:true},   // 蟲巢產的卵
    lamp:{hp:1,hw:8,h:14,hang:true,light:95,boom:{ru:0.3,rz:0.22,dmg:12,fire:4}}},
  /* 室內工事（守家白天佈置）：block＝擋路的半寬（u）。走到它前面的怪要嘛拆它（blockDmg 每下的傷害），要嘛繞到旁邊
     sandbag 沙包｜turret 室內砲塔（會被打壞）｜locker 躲藏櫃（shelter：倖存者可以躲進去，怪要先打爛櫃子）
     blocking：detour＝各怪種遇到擋路的東西時選擇繞路的機率（其餘會停下來拆）；every＝幾秒打一下；dmg＝每下傷害（kindMul 倍率） */
  blocking:{detour:{runner:0.9,crawler:0.8,shambler:0.5,spitter:0.6,sniper:1,climber:0.9,bloater:0.3,brute:0},every:0.9,dmg:5,kindMul:{brute:4,bloater:2}},
  /* cover（翻倒的桌子）、pew（長椅）、rack（貨架）＝掩體：掩體射手躲在後面探頭，衝刺者會先躲著再撲出來（cover:true）
     ext＝滅火器：射爆後範圍內的怪結冰 t 秒，不能動、也不會攻擊
     lamp＝吊在天花板的油燈：掛著時照亮周圍（light＝半徑），射下來砸到的範圍受傷並燒 fire 秒，之後那裡就沒有光了
     （以下舊說明）lamp＝吊在天花板的油燈：射它會砸下來，砸到的範圍受傷並起火（hang＝掛在空中，位置的 u、z 是它正下方的地面）
     twists＝波次異變：群戰第 3 波起、路線較深的節點，每波有機率抽一個。chance＝各模式的機率
       blackout 停電｜fog 濃霧（遠處的怪看不清楚）｜frenzy 狂暴（怪更快 spd 倍，分數 score 倍）
     arenaScenes＝群戰一局會經過幾個場景（每 2 波換一個） */
  twists:{chance:{arena:0.5,route:0.25},kinds:{blackout:{name:'停電',desc:'燈全滅了'},fog:{name:'濃霧',desc:'遠處的怪看不清楚'},frenzy:{name:'狂暴',desc:'怪物更快 · 分數加倍',spd:1.25,score:2}}},
  /* 關卡中途的突發事件（一波裡最多一次，BOSS 波沒有）。chance＝各模式每一波發生的機率｜at＝這一波開始後第幾秒發生
     crash 一輛車撞破正門：門口的怪被撞飛，跟著湧進 n 隻（kinds）｜spiders 天花板掉下 n 隻 kind，落在你附近 */
  events:{chance:{arena:0.45,route:0.4},at:[6,14],
    kinds:{crash:{name:'一輛車撞破了門！',sub:'一大群跟著湧進來',n:6,gap:0.3,kinds:['shambler','shambler','runner','wrecker']},
           spiders:{name:'天花板上有東西！',sub:'一大群掉下來了',n:6,kind:'crawler',z:[0.3,0.55],stun:1.3},
           flank:{name:'兩邊同時衝進來！',sub:'左右都有 — 牠們還在踉蹌，先打',n:4,z:[0.34,0.5],daze:1.6,kinds:['runner','shambler','shambler']}}},   // flank＝左右兩側貼近的位置同時冒出一批   // z＝落在多遠的地方（離你有一段距離）｜stun＝落地後暈幾秒才開始爬
  /* 同行者（逃離小鎮路上救的人）：每 every 秒朝最靠近你的怪開一槍，傷害 dmg（跟著怪的血量成長） */
  /* 同伴（幫手）：拿釘槍在旁邊幫忙——每 every 秒釘住最靠近你的怪 pin 秒（傷害很低，不搶擊殺）；
     shove＝有怪貼到你面前時把牠推開（往後 push、暈 stun 秒），cd 秒一次 */
  buddy:{every:2.4,dmg:1,pin:1.6,shove:{cd:12,z:0.8,push:1.3,stun:1.2}},
  arenaScenes:1,
  /* 關卡中的補給來源。
     bird：不時飛過畫面的烏鴉（中立），射中會掉東西。every＝間隔秒數範圍；speed＝橫越速度(px/s)
     breaks：牆上可以打破的裝飾（位置由場景的 decor 決定），chance＝打破後掉東西的機率
     loot：掉落權重（molotov 汽油彈、ammo 備彈回滿、heal 回 1 心〔受傷時才會出〕、scrap 零件）；dropKinds＝這些怪死掉必掉 */
  bird:{every:[9,15],speed:[150,210],r:13,ratChance:0.4,ratSpeed:[70,110]},   // ratChance＝這次出來的是沿牆腳跑的老鼠（不是烏鴉）的機率
  breaks:{chance:0.5},
  loot:{molotov:50,grenade:28,flash:30,frost:18,herb:14,decoy:12,mine:12,trap:10,turret:9,part:4,ammo:22,heal:12,scrap:16,dropKinds:['brute']},
  /* 不是清光怪的過關條件：怪會無限來（endless），達成目標後剩下的怪會退走。
     survive 撐過 time 秒｜breakout 打爛封住出口的木板｜hunt 殺掉首領（leader：依深度選的怪種與血量倍率） */
  /* pulse＝突圍時怪一陣一陣來：surge 秒湧入、lull 秒空檔（空檔時不出怪，讓你打木板） */
  pulse:{surge:9,lull:6},
  /* rush 湧入：不分波次，怪照固定的節奏一直進來，不管場上已經有幾隻（上限是平常的 capMul 倍，最多 cap 隻）；殺滿 need[0]＋深度×need[1] 隻就過關（一般難度怪少而硬，數量照比例減少）。
     rate＝出怪間隔的倍率（越小越快）｜ammoEvery＝每殺幾隻掉一份子彈 */
  /* timed 限時：一場有固定數量的怪（total[0]＋深度×total[1]，一般難度照比例減少）和一個倒數（time 秒）。
       怪照你殺的速度補：場上少於平常上限的 keep 倍就補下一隻。每殺一隻加 addKill 秒；連殺到 combo 的那幾個數字時各加那麼多秒。
       打破牆上的東西（時鐘、畫…）加 clock 秒，不掉物資｜打警報器馬上多叫 call 隻進場
       每殺 eliteEvery 隻，下一隻是菁英｜殺到總數的 bossAt 比例時各來一隻首領（bosses 依序）｜ammoEvery＝每殺幾隻掉一份子彈
       時間到：score（群戰）＝結算分數；小鎮＝算失敗、沒有獎勵。提早全滅：每剩 1 秒多 endScore 分；小鎮每剩 scrapPer 秒多 1 個零件
     overtime 拖太久：突圍、搜索這種可以一直耗的目標，超過 after[0]＋深度×after[1] 秒後失火——每 spread 秒多一處火（從最遠處往你這邊燒，怪也會被燒），
       同時有 smokeAt 處在燒的時候，你每 hurtEvery 秒被濃煙嗆掉 hurt 心 */
  goals:{timed:{time:60,total:[36,5],keep:0.8,addKill:1.3,combo:{5:3,10:5,15:7,20:9,30:12},clock:5,call:4,eliteEvery:10,bossAt:[0.5,0.85],bosses:['brute','necro'],bossFrom:[4,6],eliteFrom:3,ammoEvery:6,endScore:25,scrapPer:4,
           arena:{time:75,total:90,depthPer:9}},   // arena＝群戰（純拚分）的設定：總數、每殺幾隻難度升一級
    overtime:{after:{breakout:[45,5],search:[55,6]},spread:6,smokeAt:4,hurtEvery:5,hurt:0.5,relief:18},   // relief＝火被滅掉（灑水）之後，隔幾秒才會再燒起來
    rush:{need:[20,4],capMul:[1.4,2.4],capDepth:[2,5],cap:26,rate:0.7,ammoEvery:5},survive:{time:[40,6]},hunt:{appear:5,hpMul:2.5,necro:{from:4,chance:0.55},   // necro：從第幾排起、多少機率首領是喚屍者
    deep:{from:4,kind:'brute',hpMul:2.2},kind:'spitter'}   /* hpMul＝首領的血是牠在這個難度下原本的幾倍 */,endlessRate:[1.5,0.11]},   // endlessRate＝每 1 成本隔幾秒＝[0]-[1]×排數
  /* 菁英詞綴（路線的菁英節點）：血量 ×hpMul、零件 ×scrapMul */
  elite:{fromDepth:3,base:0.07,chance:0.3,hpMul:2,scrapMul:3,affixes:{armored:'裝甲',frenzy:'狂暴',cloaked:'隱形',commander:'指揮官',shield:'持盾',grabber:'抓人',screamer:'尖叫',eater:'啃屍',shade:'暗影'},
    /* 新詞綴的數值。commander：ru/rz 範圍內的其他怪速度 ×spd、受到的傷害 ×dmg
       shield：正面傷害 ×block（貫穿、爆炸、火焰、牠出手的瞬間不受影響）
       grabber：抓住玩家 hold 秒，這段時間不能開槍，推擊(F)可以掙脫；沒掙脫就扣 dmg 心
       screamer：停在 holdZ 不靠近，每 every 秒叫來 n 隻 kind
       eater 啃屍者：一開始只是血多、走得慢（spd）。牠會去吃地上的屍體，每吃一具（time 秒）就長大：血量上限 ×hp、體型 +size、速度 ×grow；
             吃到第 dmgAt 具起攻擊多扣 1 心，最多長 max 次。火可以把屍體燒掉 */
    /* shade 暗影：只在有燈光系統的模式出現。在黑暗裡受到的傷害 ×dark；被燈或閃光彈照到時每秒燒掉 burn 比例的血 */
    shade:{dark:0.2,burn:0.12,hpMul:1.5},
    commander:{ru:0.5,rz:0.3,spd:1.3,dmg:0.6},shield:{block:0.1},grabber:{hold:2.2,dmg:2},screamer:{holdZ:0.3,every:4.5,n:2,kind:'crawler'},eater:{spd:0.8,time:2.4,hp:1.5,size:0.22,grow:1.12,dmgAt:2,max:4}},
  /* 場景主題：各地點的配色、入口、有沒有燈、擺哪些物件。props＝[種類,u,z] */
  /* 場景。可以用 editor.html 的「場景」分頁用拖的編輯。
     wall(5 色，由暗到亮) / wains 腰牆(3) / floor(4) / rug 地毯(2 色，null＝沒有) / curtain 窗簾
     wallStyle：paper 壁紙｜brick 磚｜tile 磁磚｜concrete 水泥　　floorStyle：wood 木板｜tile 棋盤磁磚｜concrete 水泥
     dark：0–1，這個場景本來就多暗
     ents：入口。type 與位置的意義見 js/stage.js 的 ENT_TYPES；開在後牆的用 x（畫面像素 0–480），開在房間中間的用 u(-1..1)、z(0 遠..1 近)
           door 門｜window 窗｜vent 通風口｜hatch 地板暗門｜hole 天花板破洞｜side 側門（side:-1 左、1 右）
           shutter 鐵捲門｜elevator 電梯（怪一批一批到）｜train 列車車門（整列車同時開門）｜crash 進場一陣子後被車撞破的牆
     windowStyle:'stained'＝窗戶畫成彩繪玻璃
     decor：牆上的裝飾 [種類, 左邊緣 x]（種類見 js/stage.js 的 DECOR_TYPES）；畫、畫框、掛鐘、海報可以打破掉補給
     props：場上的物件 [種類, u, z]（cover 翻倒的桌子、pew 長椅、rack 貨架、barrel 油桶、ext 滅火器、lamp 吊燈）
     reserved：保留給特定模式（守家的三個房間），不會被路線與群戰隨機抽到 */
  /* 場景的 special＝這個地點的特色怪（specialAt＝牠從哪個入口出來；沒寫＝門）。撤離路線與逃離小鎮在這個場景打的時候會混進幾隻，行為的等級看深度／地點等級 */
  stages:{
    h_living :{name:'客廳',reserved:true,wall:['#171b2a','#1c2134','#20263a','#252c44','#2c3550'],wains:['#2a2430','#4a4050','#241f2a'],floor:['#2a1f1c','#33261f','#3b2c23','#443227'],rug:['#3a1620','#4e1e2a'],curtain:'#4a1c26',wallStyle:'paper',floorStyle:'wood',ents:[{id:'door',type:'door',x:232},{id:'winL',type:'window',x:123},{id:'winR',type:'window',x:349}],decor:[['shelf',16],['cabinet',396],['picture',160],['frame',274],['clock',377]],props:[['cover',-0.5,0.36]]},
    h_bed    :{name:'臥室',reserved:true,wall:['#1c1626','#221a2e','#281f36','#30263f','#3e3050'],wains:['#2a2230','#4a3c52','#221c28'],floor:['#241c22','#2c2229','#342930','#3d3038'],rug:['#2a1a3a','#3a2650'],curtain:'#3a2a5a',wallStyle:'paper',floorStyle:'wood',ents:[{id:'door',type:'door',x:232},{id:'winL',type:'window',x:123},{id:'vent',type:'vent',x:297}],decor:[['shelf',16],['shelf',318],['cabinet',396],['picture',160],['frame',274]],props:[]},
    h_kitchen:{name:'廚房',reserved:true,wall:['#141c1a','#19231f','#1e2a25','#24322c','#2e4038'],wains:['#222a26','#3c4a42','#1c2420'],floor:['#1c2220','#232a27','#2a322e','#313a35'],rug:null,curtain:'#2a4a3a',wallStyle:'tile',floorStyle:'tile',ents:[{id:'door',type:'door',x:232},{id:'winR',type:'window',x:349},{id:'vent',type:'vent',x:297}],decor:[['shelf',96],['cabinet',396],['picture',160],['clock',377]],props:[['barrel',0.55,0.5]]},
    house    :{name:'民宅',wall:['#171b2a','#1c2134','#20263a','#252c44','#2c3550'],wains:['#2a2430','#4a4050','#241f2a'],floor:['#2a1f1c','#33261f','#3b2c23','#443227'],rug:['#3a1620','#4e1e2a'],curtain:'#4a1c26',wallStyle:'paper',floorStyle:'wood',ents:[{id:'door',type:'door',x:232},{id:'winL',type:'window',x:123},{id:'winR',type:'window',x:349},{id:'vent',type:'vent',x:297}],decor:[['shelf',16],['cabinet',396],['picture',160],['frame',274],['clock',377]],props:[['cover',-0.5,0.36],['barrel',0.62,0.5],['lamp',0.2,0.42]]},
    store    :{name:'便利商店',special:'climber',specialAt:'winL',wall:['#1a1e1c','#20261f','#262d25','#2c352b','#38442f'],wains:['#2c2c26','#4a4a40','#24241e'],floor:['#22241f','#2a2c26','#32342c','#3a3c33'],rug:null,curtain:'#2a4a3a',wallStyle:'tile',floorStyle:'tile',ents:[{id:'fridge',type:'fridge',x:112},{id:'door',type:'door',x:232},{id:'shutter',type:'shutter',x:345},{id:'vent',type:'vent',x:180},{id:'sideR',type:'side',side:1,z:0.42}],decor:[['fridge',14],['fridge',72],['magrack',136],['poster',274],['counter',410]],props:[['sprinkler',-0.22,0.06],['alarm',-0.86,0.5],['rack',-0.5,0.36],['rack',0.05,0.44],['rack',0.52,0.36],['ext',-0.74,0.44],['lamp',-0.2,0.52]]},
    gas      :{name:'加油站',special:'oilman',fires:[[-0.82,0.1],[0.8,0.16]],smoke:{at:5,max:10,every:[7,3],hurt:0.5,relight:20},   // smoke＝這個場景的火堆達到 at 處，你每隔一陣子被嗆掉 hurt 心（火越多越快，every＝[剛好 at 處時, max 處以上時] 的間隔秒數）；relight＝原本就在燒的火被澆熄後幾秒復燃
      wall:['#201a16','#2a2019','#33271d','#3c2e22','#4a3828'],wains:['#2a2622','#4a443c','#221e1a'],floor:['#1e1e20','#252528','#2d2d31','#35353a'],rug:null,curtain:'#5a3a1a',wallStyle:'brick',floorStyle:'concrete',ents:[{id:'door',type:'door',x:232},{id:'vent',type:'vent',x:297},{id:'winR',type:'window',x:349},{id:'hatch',type:'hatch',u:-0.42,z:0.44},{id:'crash',type:'crash',x:110}],decor:[['locker',16],['tires',150],['poster',274],['vending',400]],props:[['sprinklerZ',-0.62,0.06],['sprinklerZ',0.18,0.06],['sprinklerZ',0.68,0.06],['power',-0.9,0.3],['barrel',-0.55,0.4],['barrel',-0.4,0.5],['barrel',0.6,0.56],['cover',0.3,0.36],['ext',0.85,0.34]]},
    church   :{name:'教堂',wall:['#19151c','#201a22','#271f29','#2e2531','#3c3040'],wains:['#2a2228','#4a3c44','#221c20'],floor:['#231c1c','#2b2222','#332929','#3c3030'],rug:['#3a1014','#521820'],curtain:'#3a1a3a',wallStyle:'paper',floorStyle:'wood',windowStyle:'stained',dark:0.55,ents:[{id:'door',type:'door',x:232},{id:'winL',type:'window',x:123},{id:'winR',type:'window',x:349},{id:'hole',type:'hole',u:0.3,z:0.4}],decor:[['candles',36],['candles',70],['statue',166],['cross',278],['altar',396]],props:[['pew',-0.45,0.3],['pew',0.45,0.3],['pew',-0.5,0.48],['pew',0.5,0.48],['lamp',-0.3,0.45],['lamp',0.0,0.3]]},
    basement :{name:'地下室',special:'riot',wall:['#121416','#17191c','#1c1f22','#22262a','#2a3036'],wains:['#1c1e20','#34383c','#16181a'],floor:['#18191b','#1e2022','#242629','#2a2d30'],rug:null,curtain:'#22262a',wallStyle:'brick',floorStyle:'concrete',dark:0.85,ents:[{id:'door',type:'door',x:232},{id:'vent',type:'vent',x:297},{id:'vent2',type:'vent',x:140},{id:'hatch',type:'hatch',u:0.35,z:0.5}],decor:[['pipes',20],['boiler',160],['crates',330],['locker',400]],props:[['steam',-0.9,0.5],['steam',0.9,0.56],['power',0.86,0.3],['barrel',0.5,0.45],['cover',-0.4,0.4],['sandbag',0.0,0.52],['ext',-0.8,0.32],['lamp',-0.5,0.5]]},
    warehouse:{name:'倉庫',special:'soldier',wall:['#15171a','#1b1e22','#21252a','#282d33','#343a42'],wains:['#22262a','#3c424a','#1a1d20'],floor:['#1a1b1d','#202224','#27292c','#2e3134'],rug:null,curtain:'#2a3038',wallStyle:'concrete',floorStyle:'concrete',ents:[{id:'door',type:'door',x:232},{id:'vent',type:'vent',x:297},{id:'sideL',type:'side',side:-1,z:0.38},{id:'sideR',type:'side',side:1,z:0.5},{id:'hole',type:'hole',u:-0.3,z:0.36}],decor:[['crates',40],['locker',110],['pipes',300],['crates',400]],props:[['steam',0.9,0.52],['steam',-0.9,0.4],['alarm',-0.84,0.52],['rack',-0.5,0.4],['cover',0.45,0.34],['sandbag',0.0,0.5],['barrel',0.3,0.42],['barrel',-0.2,0.6],['ext',0.85,0.4],['lamp',0.4,0.5]]},
    subway   :{name:'地鐵站',wall:['#16201f','#1b2827','#21302f','#283a38','#35504c'],wains:['#20302e','#3a5450','#182422'],floor:['#191c1c','#202424','#282d2d','#303636'],rug:null,curtain:'#2a4440',wallStyle:'tile',floorStyle:'tile',dark:0.3,ents:[{id:'door',type:'door',x:240},{id:'trainL',type:'train',x:100},{id:'trainR',type:'train',x:380},{id:'hatch',type:'hatch',u:0.0,z:0.4},{id:'hatch2',type:'hatch',u:-0.6,z:0.3}],decor:[['mapboard',280],['clock',196]],props:[['power',-0.26,0.07],['alarm',0.86,0.56],['pew',0.5,0.36],['pew',-0.5,0.5],['barrel',0.68,0.5],['ext',0.85,0.3],['lamp',0.3,0.5]]},
    hospital :{name:'醫院',special:'frozen',wall:['#1c2226','#232b30','#2a343a','#323e45','#42525a'],wains:['#283238','#46565e','#1e262a'],floor:['#20262a','#283036','#303a40','#3a454c'],rug:null,curtain:'#3a5a6a',wallStyle:'tile',floorStyle:'tile',ents:[{id:'door',type:'door',x:232},{id:'winR',type:'window',x:349},{id:'sideL',type:'side',side:-1,z:0.45},{id:'hole',type:'hole',u:0.45,z:0.42},{id:'vent',type:'vent',x:290},{id:'lift',type:'elevator',x:120}],decor:[['medcab',20],['clock',170],['poster',274],['vending',410]],props:[['sprinkler',0.2,0.06],['alarm',-0.86,0.5],['cover',-0.3,0.36],['sandbag',0.5,0.5],['ext',-0.85,0.34],['lamp',-0.1,0.5]]},
  },
  /* 蟲巢（BOSS）：本體不會動，躲在一群飛蟲後面。飛蟲會擋單發子彈（還會往你的準心聚過來），要用貫穿、散彈或爆炸才打得到本體。
     size 體型倍率｜z 牠待的位置｜keep＝維持幾隻飛蟲 [滿血時, 快死時]｜hatch 每幾秒補一隻｜dive＝每幾秒派一隻俯衝 [滿血時, 快死時]
     diveDur 俯衝飛幾秒｜bugDmg 被咬扣幾心｜guard＝準心離本體多近（畫面像素）飛蟲就聚過來擋 */
  /* 蟲巢：keep＝牠自己維持的飛蟲數 [滿血, 殘血]（其他的要靠卵孵出來，最多 max 隻）｜dive 多久俯衝一串（string：一串 n 隻、每隻隔 gap 秒、落點左右排開 sweep；每隻一槍就掉，飛 diveDur 秒）｜guardPart＝會擠到準心前擋子彈的飛蟲比例｜guard 準心離本體多近時飛蟲會擠過來擋
     egg＝每 every 秒在地上產一顆卵（最多 max 顆），hatch 秒後孵出 bugs 隻飛蟲；卵可以打破、燒掉、炸掉｜階段發狂時一次產 burst 顆（不另外叫小怪）
     scatter＝被強光照到（閃光彈、配電箱）飛蟲散開幾秒，本體露出來
     spore＝每 every 秒噴一團孢子雲慢慢飄過來（可以打散）：碰到你扣 hurt 心，畫面被綠霧遮住 fog 秒
     lance＝飛蟲 ≥ need 隻時，每 every 秒集結 wind 秒後整群撞過來（一顆很大的飛行物，飛蟲越多越難打掉），撞到扣 dmg 心；集結時把飛蟲打到剩不到一半就會散掉 */
  /* 蟲巢的三個階段（血量掉過 phases.at 的門檻就換）：
       繭（一開始）：本體不會打人，靠飛蟲、卵、孢子、蟲群。
       head 探頭（血量 ≤66%）：成蟲的頭從繭裡鑽出來，每 every 秒蓄力 wind 秒後橫掃噴酸液——被噴到扣 dmg 心、畫面被酸液糊住 blind 秒；
            蓄力時打掉牠血量的 break 就打斷。sweep＝橫掃過整個畫面要幾秒
       fly 飛蟲（血量 ≤33%）：破繭飛出來，在 u、z 的範圍裡飄忽地換位置（每 move 秒換一次）；沒在蓄力時到處產卵（每 eggEvery 秒、最多 eggMax 顆）；
            每 atk.every 秒蓄力一次（這時停在原地，打掉 atk.break 打斷），輪流出兩招：吐 spit 顆酸液（打得下來）、衝過來突刺（lungeDmg 心） */
  nest:{head:{first:3,every:7.5,wind:1.8,break:0.03,sweep:1.1,dmg:1,blind:3},
        fly:{move:[0.8,1.7],u:0.7,z:[0.2,0.58],eggEvery:2.8,eggMax:6,atk:{first:3.5,every:6,wind:1.6,break:0.025},spit:3,spitGap:0.5,lungeDmg:2,lungeT:0.4},
        size:0.8,z:0.2,keep:[4,6],max:14,hatch:0.5,dive:[5,3.2],diveDur:2.4,bugDmg:0.5,guard:70,guardPart:0.35,string:{n:[3,5],gap:0.32,sweep:34},
        egg:{every:5,first:3,max:4,hatch:6,bugs:3,burst:3},scatter:3,spore:{every:11,first:7,hurt:0.5,fog:4},lance:{need:8,every:13,first:9,wind:1.8,dmg:2}},
  /* 喚屍者（獵殺目標）：站在遠處（holdZ）不靠近。每 every 秒舉手施法 cast 秒，把最多 raise 具屍體叫起來（血量 hpFrac）；
     沒有屍體就叫 summon。施法時打掉牠 breakDmg 的血可以打斷。牠叫起來的只要還有活著的，牠受到的傷害 ×guardMul。每損失 fleeAt 比例的血就逃出去，過 back 秒從門回來。 */
  /* 喚屍者：every 幾秒喚屍一次、cast 舉手多久、raise 一次叫起幾具、hpFrac 叫起來的有幾成血、raisedSpd 叫起來的速度倍率
     breakFrac＝舉手時要打掉牠多少血（血量上限的比例）才能打斷｜guardPer／guardMax＝牠叫起來的每活著一隻替牠擋掉多少傷害／最多擋多少
     bolt＝每幾秒丟一團魂火（可以打下來）｜summon＝沒有屍體可叫時直接叫出來的怪 */
  necro:{holdZ:0.24,every:4,guardPer:0.25,guardMax:0.75,cast:1.5,raise:3,hpFrac:0.9,raisedSpd:1.25,breakFrac:0.07,bolt:3.5,fleeAt:0.34,maxFlee:2,back:[4,6],summon:{kind:'runner',n:2,cost:0.06}},
  /* 竊賊：走到 holdZ 就停下來盯著你，蓄力 wind 秒後伸出舌頭捲走一把你沒拿在手上的槍（蓄力時打掉牠 breakDmg 的血可以打斷，retry 秒後再來）。
     得手之後不再攻擊，只會躲：守家時逃到別的方向（優先挑沒開燈的）；其他模式縮到場外 away 秒再回來躲在遠處。
     每被打掉 fleeAt 比例的血就再逃一次。殺掉牠槍就掉回來；一場（一夜）結束時還沒殺掉，牠會丟下槍逃走。同時最多一隻。 */
  thief:{holdZ:0.3,wind:1.7,breakDmg:5,retry:3,fleeAt:0.03,away:[4,6]},   // fleeAt 很小＝得手之後一被打到就逃
  /* 巨口（BOSS）的行為。三招不再固定輪流，依狀況挑：
     slam 重砸：震波打到牠面前所有的工事（propDmg）；手被打廢之後蓄力時間 ×maimWind、傷害 -maimDmg
     throw：場上有東西（油桶、沙包、掩體…）就抓起來丟，沒有才丟石塊
     roar 咆哮：露出核心、叫小怪，並且把燈震滅 dark 秒（守家：那個方向的燈被關掉，要自己再打開）
     limb＝腿／手累積多少傷害（血量比例）會瘸／廢｜move＝血量掉到這些比例時撞破牆換到隔壁的方向（守家；腿瘸了就換不了） */
  /* 巨口：break＝蓄力重砸的打斷（need 要打掉血量的多少｜打中牠舉起來的拳頭（黃圈）算 ring 倍｜ringR 黃圈的半徑（隨遠近縮放，最小 ringMin）｜weak 打掉這個比例以上這一下減半｜rest 被打斷後休息幾秒）｜
     roar＝咆哮叫來的小怪 [前半段, 半血後]：crawlers 爬行者幾隻、sides 兩側各幾隻｜throwGap＝半血後一次丟兩個，第二個晚幾秒 */
  maw:{propDmg:30,maimWind:1.5,maimDmg:1,dark:6,limb:0.12,move:[0.66,0.33],break:{need:0.018,ring:2.5,ringR:22,ringMin:16,weak:0.5,rest:1.2},roar:{crawlers:[2,3],sides:[0,1]},throwGap:0.9},
  surgeonWave:{name:'BOSS · 怪醫',boss:true,events:[{t:1,at:'door',k:'surgeon',n:1,gap:1},{t:2,at:'door',k:'frozen',n:2,gap:1.5}]},   // 牠帶兩具冰櫃裡的屍體進來
  nestWave:{name:'BOSS · 蟲巢',boss:true,events:[{t:1,at:'door',k:'nest',n:1,gap:1}]},   // 只有牠自己：卵和飛蟲就是牠的小怪
  tankerWave:{name:'BOSS · 油罐',boss:true,events:[{t:1,at:'door',k:'tanker',n:1,gap:1},{t:10,at:'winR',k:'oilman',n:5,gap:13},{t:22,at:'vent',k:'crawler',n:4,gap:11}]},
  /* 列車長的關卡：車廂一節一節進站（車門同時打開倒出一批），列車長在最後一節 */
  conductorWave:{name:'BOSS · 列車長',boss:true,events:[{t:1,at:'trainL',k:'shambler',n:4,gap:0.2},{t:1,at:'trainR',k:'crawler',n:5,gap:0.2},{t:15,at:'trainL',k:'runner',n:3,gap:0.2},{t:15,at:'trainR',k:'riot',n:2,gap:0.3},{t:30,at:'trainL',k:'soldier',n:3,gap:0.3},{t:30,at:'trainR',k:'brute',n:1,gap:1},{t:44,at:'trainL',k:'conductor',n:1,gap:1},{t:44,at:'trainR',k:'frozen',n:2,gap:0.3}]},
  hiveWave:{name:'BOSS · 巢母',boss:true,hive:true,events:[]},
  /* 慢節奏規則（「圍困」模式用；任何模式都可以在 aNewRun 的 hooks.rules 套上這份規則）。
     怪少而硬，打哪裡有差：頭＝高傷害｜腳＝變慢，遊蕩者累積到血量的 legBreak 就斷腿（改用爬的，速度 ×crippleSpd）｜手＝打斷牠正要出的那一下，累積到 armBreak 就廢手（之後傷害 ×maimDmg）
     玩家的血以半顆心為單位，所以怪的 dmg 可以是 0.5
     scale＝[遠處, 貼臉] 的大小倍率｜maxAlive 同時最多幾隻｜hpMul / hp[怪種]＝血量倍率｜spdMul / spd[怪種]＝速度倍率
     refill＝每波補多少備彈（比例）｜lootAmmo＝撿到彈藥補多少｜weapons＝覆寫武器數值（手槍子彈有限）
     limbs.poise[武器][部位]＝這一槍累積多少硬直值，滿 1 就硬直 staggerT 秒並打斷動作；每秒消退 decay。散彈槍依距離從 far 到 near
     limbs.knock[武器]＝擊退倍率
     lurk＝潛伏者（這些怪種）：先躲到掩體後面再撲出來；被打到剩 lurkFlee 血以下而且硬直過，就逃出去，lurkBack 秒後從別的入口回來，最多逃 lurkRetreats 次 */
  heavy:{
    scale:[1.05,3.6],maxAlive:5,hpMul:4,dropChance:0.16,   // dropChance＝每殺一隻掉補給的機率（子彈主要從這裡來）
    hp:{boss:2.2,hive:1.8,tanker:2.4,conductor:4,surgeon:2.2,nest:2.1,necro:2.2,wrecker:2.5,thief:3,runner:5,crawler:2.5,brute:2,bloater:2.5,spitter:3,sniper:3,climber:3},spdMul:0.6,spd:{runner:1,crawler:0.85},
    refill:0.1,lootAmmo:0.2,
    // 手槍子彈無限（但最弱）；其他槍的子彈很少，要省著用、或花零件買
    startWeapons:['pistol','shotgun'],
    weapons:{pistol:{rate:0.34,dmg:3.4,mag:12,crit:2.2},shotgun:{reserve:18,dmg:4.4,nearZ:[0.18,0.62]},smg:{reserve:72,dmg:2.1},magnum:{reserve:12,dmg:15}},
    limbs:{decay:0.35,staggerT:0.6,legSlow:0.35,legBreak:0.3,crippleSpd:0.35,armBreak:0.25,maimDmg:0.5,headBreak:0.35,limpSpd:0.6,   // maimDmg＝手廢了之後的傷害倍率｜headBreak＝頭部累積多少傷害（血量比例）會廢掉頭部的能力｜limpSpd＝瘸腿（不是用爬的）的速度倍率
      /* 每種怪打壞哪個部位會怎樣。leg：'crawl' 斷腿改用爬的、'limp' 瘸著走｜arm：手廢了（傷害減半，另外各有後果）｜head：頭部的能力廢掉。
         各怪的額外後果寫在程式裡：衝刺者斷腿不再飛撲｜吐酸者頭爛了吐不出酸｜掩體射手手廢了射不出骨刺、腿斷了躲不回掩體
         ｜巨怪腿瘸了不能衝鋒、手廢了丟不了石塊｜拆除者手廢了拆東西只剩一半力氣｜喚屍者手廢了施法變慢 */
      /* base＝基礎模型的部位破壞（自訂的怪用這一套）：斷腿改用爬的、手廢了傷害減半；baseHead＝會吐或會叫的再加上「喉嚨爛了」 */
      base:{leg:'crawl',legText:'腿斷了 — 只能用爬的',arm:1,armText:'手廢了 — 傷害減半'},baseHead:{head:1,headText:'喉嚨爛了 — 吐不出來'},
      kinds:{
        shambler:{leg:'crawl',legText:'腿斷了 — 牠只能用爬的',arm:1,armText:'手廢了 — 傷害減半'},
        runner  :{leg:'crawl',legText:'腿斷了 — 不會再飛撲',arm:1,armText:'手廢了 — 傷害減半'},
        spitter :{leg:'crawl',legText:'腿斷了 — 只能用爬的',head:1,headText:'喉嚨爛了 — 吐不出酸液'},
        sniper  :{leg:'crawl',legText:'腿斷了 — 躲不回掩體',arm:1,armText:'手廢了 — 射不出骨刺'},
        bloater :{leg:'crawl',legText:'腿斷了 — 只能用爬的'},
        wrecker :{leg:'crawl',legText:'腿斷了 — 只能用爬的',arm:1,armText:'手廢了 — 拆東西只剩一半力氣'},
        brute   :{leg:'limp',legText:'腿瘸了 — 不能衝鋒',arm:1,armText:'手廢了 — 丟不了石塊、傷害減半'},
        necro   :{arm:1,armText:'手廢了 — 施法變慢'},
        howler  :{leg:'crawl',legText:'腿斷了 — 只能用爬的',head:1,headText:'喉嚨爛了 — 叫不出來'},
        oilman  :{leg:'crawl',legText:'腿斷了 — 只能用爬的'},
        riot    :{leg:'crawl',legText:'腿斷了 — 只能用爬的',arm:1,armText:'手廢了 — 盾掉了'},
        frozen  :{leg:'crawl',legText:'腿斷了 — 解凍後也跑不快'},
        soldier :{leg:'crawl',legText:'腿斷了 — 只能用爬的',arm:1,armText:'手廢了 — 傷害減半'},
      },
      
      poise:{pistol:{torso:0.2,head:0.7,leg:0.4,arm:0.5},smg:{torso:0.08,head:0.2,leg:0.12,arm:0.15},magnum:{torso:1.2,head:1.5,leg:1.2,arm:1.2},shotgun:{far:0.4,near:1.8},turret:{torso:0.3}},
      knock:{pistol:0.2,smg:0.2,magnum:1,shotgun:1}},
    countMul:0.45,   // 套在群戰、撤離路線的波次上時，每一批的數量倍率
    houseRate:2.4,   // 套在守家結構上時，出怪間隔的倍率（怪硬很多，所以來得少）
    lurk:['runner'],lurkFlee:0.7,lurkRetreats:2,lurkBack:[5,9],
    waves:[
      {name:'第 1 波 — 腳步聲',events:[{t:1,at:'door',k:'shambler',n:3,gap:4},{t:6,at:'winL',k:'shambler',n:1,gap:1}]},
      {name:'第 2 波 — 有東西躲著',events:[{t:1,at:'door',k:'shambler',n:4,gap:4},{t:5,at:'winR',k:'runner',n:1,gap:1},{t:12,at:'winL',k:'shambler',n:1,gap:1}]},
      {name:'第 3 波 — 四面',events:[{t:1,at:'door',k:'shambler',n:4,gap:5},{t:4,at:'vent',k:'crawler',n:3,gap:3},{t:10,at:'winL',k:'spitter',n:1,gap:1},{t:13,at:'winR',k:'runner',n:2,gap:7}]},
      {name:'第 4 波 — 圍上來',events:[{t:1,at:'door',k:'shambler',n:6,gap:4},{t:5,at:'winL',k:'runner',n:2,gap:8},{t:9,at:'door',k:'bloater',n:1,gap:1},{t:16,at:'winR',k:'sniper',n:1,gap:1},{t:20,at:'vent',k:'crawler',n:2,gap:2}]},
      {name:'第 5 波 — 最後',events:[{t:1,at:'door',k:'shambler',n:6,gap:4},{t:3,at:'vent',k:'crawler',n:3,gap:4},{t:8,at:'winL',k:'runner',n:3,gap:7},{t:14,at:'door',k:'brute',n:1,gap:1},{t:22,at:'winR',k:'spitter',n:1,gap:1}]},
    ]},
  /* 槍枝改裝。每把槍三個插槽（slots），每個插槽裝一個插件；插件只對裝上去的那把槍有效。
     parts：slot 插槽｜for 能裝在哪些槍上｜fx 效果：
       dmg / mag / reload / rate / spread / poise / knock＝倍率（rate 越小射得越快；spread 是散彈的擴散範圍）
       （另有 upgrades：每把槍各自的傷害／彈匣／裝填等級，花零件買）
       pierce＝多貫穿幾個目標｜pellets＝散彈多幾顆彈丸｜burst＝按一下連發幾發｜far＝散彈遠距離的傷害倍率
     drop＝菁英怪掉插件的機率｜price＝守家工坊的售價 */
  mods:{
    slots:{barrel:'槍管',mag:'彈匣',mech:'機構'},
    /* 每把槍各自花零件升級（在改裝畫面）。step＝每級的變化（reload 是負的＝變快）｜max 最高幾級｜cost＝[第一級的價錢, 每級乘多少]，每把槍每一項分開算 */
    upgrades:{dmg:{name:'傷害',step:0.15,max:5},mag:{name:'彈匣',step:0.25,max:4},reload:{name:'裝填',step:-0.12,max:4},carry:{name:'攜彈',step:0.35,max:4},sig:{name:'特性',step:0,max:2,cost:[18,32],need:[2,5]}},   // 特性只有兩級、很貴，而且這把槍的其他升級要先買到 need 級（合計）才能買
    //   // carry＝這把槍最多能帶幾發備彈
    cost:[5,1.6],
    drop:0.25,price:10,sell:6,
    /* 買子彈：[一次買幾發, 幾個零件]。手槍不用買 */
    ammo:{shotgun:[6,3],smg:[36,3],magnum:[6,4],nailgun:[24,3],launcher:[2,5],arc:[40,4]},   // sell＝多的插件拆掉換幾個零件
    parts:{
      long   :{rare:1,name:'長槍管',slot:'barrel',for:['pistol','smg','magnum','nailgun','arc','launcher'],desc:'傷害 +25%',fx:{dmg:1.25}},
      rifled :{rare:2,name:'穿甲膛線',slot:'barrel',for:['pistol','smg','magnum','nailgun'],desc:'多貫穿 1 個目標',fx:{pierce:1}},
      choke  :{rare:2,name:'收束器',slot:'barrel',for:['shotgun'],desc:'擴散範圍 -40%、遠距離傷害 ×2',fx:{spread:0.6,far:2}},
      flare  :{rare:2,name:'喇叭口',slot:'barrel',for:['shotgun'],desc:'擴散範圍 +50%、彈丸 +4',fx:{spread:1.5,pellets:4}},
      ext    :{rare:1,name:'加長彈匣',slot:'mag',for:['pistol','smg','magnum','shotgun','nailgun','arc'],desc:'彈匣 +50%',fx:{mag:1.5}},
      drum   :{rare:3,name:'彈鼓',slot:'mag',for:['smg','shotgun','nailgun','arc'],desc:'彈匣 ×2、裝填慢 30%',fx:{mag:2,reload:1.3}},
      quick  :{rare:1,name:'快拆彈匣',slot:'mag',for:['pistol','smg','magnum','nailgun','arc','launcher'],desc:'裝填時間 -40%',fx:{reload:0.6}},
      burst  :{rare:3,name:'三連發',slot:'mech',for:['pistol','magnum','shotgun'],desc:'按一下連射 3 發',fx:{burst:3}},
      rapid  :{rare:2,name:'輕扳機',slot:'mech',for:['pistol','smg','shotgun','magnum','nailgun','arc','launcher'],desc:'射速 +30%',fx:{rate:0.77}},
      heavy  :{rare:2,name:'重型復進簧',slot:'mech',for:['pistol','smg','shotgun','magnum'],desc:'硬直力 +50%、擊退 +50%',fx:{poise:1.5,knock:1.5}},
      charge :{rare:3,name:'蓄力機構',slot:'mech',for:['pistol','magnum','shotgun'],desc:'按住蓄力、放開擊發：蓄滿時傷害 ×2.5、多貫穿 1、擊退與硬直 ×2。不能按住連發',fx:{charge:1}},
      /* 專用插件（只有一把槍能裝）：pin 釘住多幾秒｜chain 電弧多跳幾隻｜blast 爆炸範圍多幾成｜cluster 主彈之後再炸幾顆小的 */
      barbed :{rare:2,name:'倒鉤釘',slot:'barrel',for:['nailgun'],desc:'釘住的時間 +0.8 秒',fx:{pin:0.8}},
      coil   :{rare:2,name:'增幅線圈',slot:'barrel',for:['arc'],desc:'電弧多跳 1 隻',fx:{chain:1}},
      airburst:{rare:2,name:'空爆引信',slot:'barrel',for:['launcher'],desc:'爆炸範圍 +30%',fx:{blast:0.3}},
      cluster:{rare:3,name:'子母彈',slot:'mech',for:['launcher'],desc:'主彈之後，周圍再炸 3 顆小的',fx:{cluster:3}},
    }},
  /* 商店（js/shop.js）。每次進貨：三種插件、三種消耗品，依稀有度（rare 1 普通｜2 少見｜3 稀有）加權抽。
     weights＝三種稀有度被抽中的權重｜part＝三種稀有度的插件價錢｜items：price 價錢、stock 一次進幾個（預設 2）
     weapon＝一把槍的價錢（只有路線的商店賣）｜sellRate＝賣消耗品拿回幾成 */
  shop:{weights:[6,3,1],part:[8,14,22],weapon:32,weaponGrow:8,sellRate:0.5,   // weapon＝買一把槍的價錢；手上每多一把（手槍和開局那把不算）再貴 weaponGrow
    
    items:{
      ammo   :{name:'彈藥',rare:1,price:4,stock:3,desc:'補一份子彈給備彈最少的那把槍'},
      molotov:{name:'汽油彈',rare:1,price:5,desc:'G：在地上燒一陣子'},
      grenade:{name:'手榴彈',rare:1,price:7,desc:'V：範圍爆炸'},
      flash  :{name:'閃光彈',rare:1,price:6,desc:'F：全場的怪暈住、照亮黑暗'},
      heal   :{name:'包紮',rare:1,price:9,stock:1,desc:'馬上回 2 心'},
      frost  :{name:'冰霜彈',rare:2,price:8,desc:'B：範圍內的怪結冰'},
      herb   :{name:'草藥',rare:2,price:9,desc:'N：回 2 心；倒下時自動吃只回 1 心'},
      decoy  :{name:'誘餌',rare:1,price:5,desc:'X：響 7 秒，怪都圍過去'},
      mine   :{name:'絆線地雷',rare:2,price:7,desc:'Y：第一隻踩到的引爆'},
      trap   :{name:'捕獸夾',rare:1,price:5,desc:'U：夾住一隻怪 5 秒並弄瘸牠'},
      turret :{name:'攜帶式砲塔',rare:3,price:16,stock:1,desc:'C：放在地上自己開火'},
    }},
  /* 波與波之間三選一 */
  perks:{
    shotgun:{name:'散彈槍',desc:'貼臉一群怪時最強：範圍傷害，越近越痛，把怪轟飛。',weapon:'shotgun'},
    smg    :{name:'衝鋒槍',desc:'高射速、每發緩速。對付成群的快怪。',weapon:'smg'},
    magnum :{name:'麥格農',desc:'高傷害、貫穿排成一線的所有怪。',weapon:'magnum'},
    nailgun:{name:'釘槍',desc:'傷害低，但把打中的怪釘在原地。',weapon:'nailgun'},
    launcher:{name:'榴彈槍',desc:'瞄準地板的落點，越遠炸得越大。拿著它用投擲物會從發射器打出去、範圍更大。',weapon:'launcher'},
    arc:{name:'電弧槍',desc:'不用瞄部位：打到哪裡傷害都一樣，而且無視盔甲、盾牌和硬皮。旁邊有怪就分電過去，沒有就單體全吃。',weapon:'arc'},
    heal   :{name:'急救包',desc:'回復 3 心。'},
    ammo   :{name:'彈藥箱',desc:'所有武器備彈回滿。'},
    mag    :{name:'擴充彈匣',desc:'所有武器彈匣 +25%。'},
    reload :{name:'快手',desc:'裝填時間 -20%。'},
    dmg    :{name:'空尖彈',desc:'所有武器傷害 +10%。'},
    crit   :{name:'瞄具',desc:'爆頭倍率 +0.4。'},
    scrap  :{name:'一箱零件',desc:'零件 +12。到「改裝槍枝」升級某一把槍。'},
    part   :{name:'槍枝插件',desc:'隨機得到一個插件。到「改裝槍枝」裝在某一把槍上。'},
    molotov:{name:'汽油彈 ×2',desc:'G 投擲：在地上燒 5 秒，走進去的怪持續受傷。'},
    turret :{name:'攜帶式砲塔',desc:'C 放在準心指的地上，自己射最近的怪，子彈打完就報廢。'},
    holster:{name:'快拔槍套',desc:'收在身上的槍會自己慢慢裝填。子彈打完就換槍。'},
  },
  /* 自己加的怪：{代號:{like:'以哪隻怪為底（拿牠的基本數值和骨架）', name:'名字', …要改的基礎模型欄位, spawn:{cost:出怪成本, from:第幾級難度起}}}。
     只會拿 like 的基本數值和造型，不會拿牠的特殊行為；要什麼行為自己寫（例如 move:'spit'）。spawn 沒寫＝不會自己出現在一般的波次裡。 */
  custom:{},
};
