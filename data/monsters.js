/* 怪物資料表。draw＝程序化手繪函式；sprite＝綁定的外型模組名稱（monsters.json）。
   weight＝出現權重；fromWave＝第幾波開始出現。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.monsters={
  normal:{name:'普通',hpDoor:3,hpWin:2,breakMul:1.0,atkDur:4.5,kbResist:1.0, size:1.0, draw:'normal',sprite:'normal',weight:45,fromWave:1},
  fast  :{name:'衝刺',hpDoor:2,hpWin:1,breakMul:1.7,atkDur:2.6,kbResist:1.3, size:0.82,draw:'fast',  sprite:'fast',  weight:36,fromWave:2},
  brute :{name:'巨怪',hpDoor:8,hpWin:6,breakMul:0.6,atkDur:6.2,kbResist:0.25,size:1.4, draw:'brute', sprite:'brute', weight:20,fromWave:4},
};
HG_DATA.boss={sprite:'boss',hp:16,attackDur:4,everyWaves:3};
