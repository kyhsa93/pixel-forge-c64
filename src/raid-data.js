/* Original raid encounters and rewards. Static catalog shared by combat, gear and raids. */
(function(root){
"use strict";
const boss=(id,name,pattern,attack,hp,defense,loot)=>({id,name,pattern,attack,hp,defense,loot,rounds:12});
const RAIDS={
 glacier:{id:"glacier",city:"frostgate",name:"빙하 심연의 요새",power:125,set:"심연의 파수꾼",
  two:{defense:24,stamina:20},three:{attack:20,magic:20,haste:18},bosses:[
   boss("glacier:1","서리철 파수병","cleave",190,6400,90,"심연의 방패 문장"),
   boss("glacier:2","빙결의 합창자","nova",180,7200,105,"빙하의 공명 고리"),
   boss("glacier:3","심연의 군주","rage",185,8100,115,"겨울 심연의 심장")]},
 citadel:{id:"citadel",city:"palehold",name:"망각의 왕좌",power:145,set:"무너진 왕조의 유산",
  two:{crit:18,spirit:20},three:{stamina:20,penetration:20,haste:24},bosses:[
   boss("citadel:1","황혼의 재판관","cleave",215,7400,105,"판결의 인장"),
   boss("citadel:2","잿빛 성가대장","nova",205,8200,115,"망각의 왕관 고리"),
   boss("citadel:3","공허의 왕","rage",220,9300,125,"부서진 왕좌의 보석")]}
};
const PATTERNS={
 cleave:{name:"쌍방 강타",description:"3·6·9·12공방마다 생존 방어 역할 2명을 강타합니다. 방어 전술로 피해를 줄이세요."},
 nova:{name:"파멸의 파동",description:"3·6·9·12공방마다 전체에 광역 피해를 입힙니다. 치유와 방어 전술이 중요합니다."},
 rage:{name:"격노",description:"7공방부터 공격이 점점 강해지며, 매 3공방마다 광역 피해를 입힙니다. 제한 공방 전에 처치하세요."}
};
const BOSSES=Object.fromEntries(Object.values(RAIDS).flatMap(r=>r.bosses.map(b=>[b.id,b])));
const LOOT=Object.fromEntries(Object.values(RAIDS).flatMap(r=>r.bosses.map((b,i)=>[b.id,{id:b.id,raid:r.id,name:b.loot,slot:["neck","ring2","charm"][i],rank:i===2?5:4,power:r.id==="glacier"?[83,89,95][i]:[87,92,95][i],level:30,chance:[45,50,55][i],cost:5+i}])));
const patternAt=(b,round)=>b.pattern==="rage"?(round>=7||round%3===0):round%3===0;
const api={RAIDS,BOSSES,LOOT,PATTERNS,patternAt};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostRaidData=api;
})(typeof globalThis!=="undefined"?globalThis:this);
