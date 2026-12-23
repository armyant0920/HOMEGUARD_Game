/* 怪物資料表。draw＝程序化手繪函式；sprite＝綁定的外型模組名稱（monsters.json，沒有就退回手繪）。
   weight＝出現權重；fromNight＝第幾夜開始出現；scrap＝擊殺掉落零件。
   特殊欄位：
     scream      尖叫者：闖入後每 every 秒尖叫一次，所有「破壞中」的門窗各受 dmg 傷害
     explode     膨脹者：死亡時爆炸，半徑 r 內的怪受 dmg；若還在門邊則該門窗受 door 傷害；碰到玩家扣 hearts 心
     perch       吐酸者：只出現在窗戶，不破窗，停在窗外每 every 秒吐一次：輪流「打滅該房光源」與「扣 1 心」
     photophobic 畏光者：被光照到（房間開燈或準心手電筒）就不動；破門時被照滿 flee 秒會逃走 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.monsters={
  normal  :{name:'普通',  hpDoor:3,hpWin:2,breakMul:1.0,atkDur:4.5,kbResist:1.0, size:1.0, draw:'normal',  sprite:'normal',  weight:45,fromNight:1,scrap:1},
  fast    :{name:'衝刺',  hpDoor:2,hpWin:1,breakMul:1.7,atkDur:2.6,kbResist:1.3, size:0.82,draw:'fast',    sprite:'fast',    weight:34,fromNight:2,scrap:1},
  bloater :{name:'膨脹者',hpDoor:5,hpWin:5,breakMul:0.8,atkDur:7.0,kbResist:0.6, size:1.2, draw:'bloater', sprite:'bloater', weight:16,fromNight:3,scrap:2,explode:{r:260,dmg:3,door:6,hearts:2}},
  spitter :{name:'吐酸者',hpDoor:3,hpWin:3,breakMul:0,  atkDur:9.0,kbResist:1.0, size:0.9, draw:'spitter', sprite:'spitter', weight:15,fromNight:3,scrap:2,perch:{every:3.6}},
  brute   :{name:'巨怪',  hpDoor:8,hpWin:6,breakMul:0.6,atkDur:6.2,kbResist:0.25,size:1.4, draw:'brute',   sprite:'brute',   weight:18,fromNight:4,scrap:3},
  screamer:{name:'尖叫者',hpDoor:3,hpWin:3,breakMul:0.8,atkDur:9.0,kbResist:1.0, size:1.05,draw:'screamer',sprite:'screamer',weight:14,fromNight:4,scrap:2,scream:{every:3.2,dmg:2.5}},
  lurker  :{name:'畏光者',hpDoor:3,hpWin:3,breakMul:2.0,atkDur:2.6,kbResist:1.0, size:0.95,draw:'lurker',  sprite:'lurker',  weight:22,fromNight:5,scrap:2,photophobic:{flee:5}},
};
/* BOSS 招式：接近 → 蓄力(windup 秒，可用重擊累積 poise 打斷) → 重砸(slamHearts 心) → 破綻(recover 秒，受傷 ×weakMul) → 換房間。
   血量每掉過 roarAt 的一個門檻就咆哮一次：所有被破壞中的門窗受 roarDmg，並招來 roarSpawn 隻衝刺怪。血量低於一半時攻擊間隔 ×rageMul。 */
HG_DATA.boss={sprite:'boss',scrap:12,windup:1.2,poise:2.4,slamHearts:2,recover:1.8,stunned:2.4,weakMul:1.5,roarAt:[0.66,0.33],roarDmg:4,roarSpawn:2,rageMul:0.75};
