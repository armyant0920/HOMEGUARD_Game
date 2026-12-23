/* 平衡與手感參數（集中調整點）。 */
window.HG_DATA=window.HG_DATA||{};
HG_DATA.balance={
  camera:{keySpeed:1500,edge:36,edgeSpeed:800},          // A/D 平移速度；滑鼠貼邊平移的邊寬與速度(px/s)
  planks:{start:5,max:12},
  power:{start:100,max:100,drainPerRoom:0.45},           // 每間開著的燈每秒耗電
  light:{breakMul:0.75,flashR:140,candleR:180,dark:0.9}, // 亮燈時破門速度倍率；手電筒/蠟燭照明半徑；黑暗濃度
  barricade:{hold:1.1,maxBoards:3,boardTime:0.6},        // 按住秒數；每扇門窗木板上限；每片木板多撐的比例(×破門時間)
  noise:{breakBoost:0.5,range:1440},                     // 噪音 1.0 在原地讓破門進度前進的秒數；影響距離(px)
  feel:{hitstopKill:0.05,hitstopCrit:0.035},
  pickups:{max:2,every:14,table:[
    {kind:'ammo',wep:'pistol', amt:14,w:33},
    {kind:'ammo',wep:'smg',    amt:40,w:20},
    {kind:'ammo',wep:'shotgun',amt:4, w:15},
    {kind:'planks',amt:3,w:20},
    {kind:'fuse',  amt:35,w:12},
  ]},
};
