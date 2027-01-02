/* Original equipment tuning, computed bonuses and role-aware item evaluation.
 * Sockets and dungeon set membership are derived, so old items keep their IDs. */
(function(root){
"use strict";
const Q=typeof module!=="undefined"&&module.exports?require("./progression"):root.FrostProgress;
const RD=typeof module!=="undefined"&&module.exports?require("./raid-data"):root.FrostRaidData;
const LABELS={attack:"물리 공격",magic:"마력",stamina:"체력",defense:"방어도",crit:"치명타",haste:"가속",spirit:"정신력",penetration:"관통"};
const COLORS={red:"붉은색",blue:"푸른색",yellow:"황금색"};
const colorKeys=Object.keys(COLORS);
const gem=(name,color,stats,skill,price,inputs)=>({name,color,stats,skill,price,inputs});
const GEMS={
 ruby_cut:gem("붉은 칼날석","red",{attack:12},15,18,{gem:2}),
 amethyst_cut:gem("붉은 비전석","red",{magic:12},15,18,{gem:2}),
 piercing_cut:gem("화염 관통석","red",{penetration:11},35,26,{gem:2,crystal:1}),
 sapphire_cut:gem("푸른 생명석","blue",{stamina:12},15,18,{gem:2}),
 azure_cut:gem("빙벽 수호석","blue",{defense:13},30,22,{gem:2,iron:1}),
 spirit_cut:gem("깊은 샘의 보석","blue",{spirit:15},35,26,{gem:2,essence:1}),
 amber_cut:gem("황금 섬광석","yellow",{crit:9},25,22,{gem:2,essence:1}),
 swift_cut:gem("바람의 황수정","yellow",{haste:12},40,28,{gem:2,crystal:1})
};
const enchant=(name,slots,stats,skill,price,inputs)=>({name,slots,stats,skill,price,inputs});
const body=["head","shoulders","armor","hands","waist","legs","feet"],jewels=["neck","ring1","ring2","charm"];
const ENCHANTS={
 rune_edge:enchant("날카로운 서릿날",["weapon","offhand"],{attack:20,penetration:6},20,32,{essence:3,iron:1}),
 rune_arcane:enchant("깊은 마력의 각인",["weapon","offhand"],{magic:20,spirit:6},20,32,{essence:3,crystal:1}),
 rune_guard:enchant("철벽의 문장",["offhand","head","shoulders","armor","legs"],{defense:20,stamina:8},30,40,{essence:4,plate:1}),
 rune_life:enchant("생명의 봉인",body,{stamina:16},15,25,{essence:2,herb:1}),
 rune_quick:enchant("질풍 문양",["feet","hands","waist"],{haste:18},40,42,{essence:4,crystal:1}),
 rune_focus:enchant("집중의 문장",jewels,{crit:13},35,36,{essence:3,gem:1}),
 rune_well:enchant("정수의 샘",["head","shoulders","armor",...jewels],{spirit:20},45,44,{essence:4,frostherb:1}),
 rune_sunder:enchant("파쇄 문양",["weapon","hands",...jewels],{penetration:18},50,48,{essence:4,frostiron:1})
};
const set=(name,two,three)=>({name,two,three});
const SETS={
 frostgate:set("서리무덤의 맹세",{defense:18,stamina:12},{defense:24,stamina:18}),
 ironhall:set("깊은맥의 철심",{defense:20},{stamina:22,attack:14}),
 whiteharbor:set("폭풍항해자의 유산",{haste:16},{haste:20,crit:12}),
 ashpeak:set("꺼지지 않는 불씨",{attack:12,magic:12},{attack:18,magic:18,crit:8}),
 bloodstone:set("붉은 협곡의 용맹",{attack:18},{attack:24,penetration:15}),
 windcamp:set("돌풍의 노래",{haste:18},{haste:24,penetration:12}),
 greenbough:set("천년숲의 숨결",{stamina:12,spirit:14},{magic:16,spirit:24}),
 larkvale:set("첫 노래의 축복",{magic:18},{magic:24,spirit:18}),
 moonwatch:set("밤하늘의 파수꾼",{crit:14},{crit:18,penetration:16}),
 palehold:set("잊힌 왕좌의 위엄",{stamina:18,defense:12},{defense:20,stamina:24}),
 lantern:set("영원한 등불",{magic:14,spirit:12},{magic:20,haste:18}),
 mistcross:set("새벽안개의 발자국",{penetration:14,crit:8},{penetration:22,haste:12})
};
for(const r of Object.values(RD.RAIDS))SETS["raid:"+r.id]=set(r.set,r.two,r.three);
const own=(obj,k)=>Object.hasOwn(obj,k);
const empty=()=>Object.fromEntries(Object.keys(LABELS).map(k=>[k,0]));
function addStats(out,stats){for(const [k,n] of Object.entries(stats||{}))if(own(LABELS,k))out[k]+=n;return out}
function socketColors(i){
 if(!i||i.rank<3)return [];
 const id=Number(String(i.uid).slice(1))||0,offset=id%3;
 return Array.from({length:i.rank-2},(_,j)=>colorKeys[(offset+j)%3]);
}
const socketBonus=i=>({stamina:i.rank*2});
function matched(i){const colors=socketColors(i);return colors.length>0&&colors.every((c,j)=>GEMS[i.gems?.[j]]?.color===c)}
const setId=i=>i?.raidLoot&&own(RD.LOOT,i.raidLoot)?"raid:"+RD.LOOT[i.raidLoot].raid:i?.unique&&own(Q.LOOT,i.unique)?Q.LOOT[i.unique].city:null;
function itemStats(i){
 const out=empty();if(!i)return out;addStats(out,i.stats);out.stamina+=i.enchant*2||0;
 for(const id of i.gems||[])if(id&&own(GEMS,id))addStats(out,GEMS[id].stats);
 if(i.rune&&own(ENCHANTS,i.rune))addStats(out,ENCHANTS[i.rune].stats);
 if(matched(i))addStats(out,socketBonus(i));return out;
}
function setCounts(p){const out={};for(const i of Object.values(p.gear)){const id=setId(i);if(id)out[id]=(out[id]||0)+1}return out}
function setBonuses(counts){const out=empty();for(const [id,n] of Object.entries(counts)){const s=SETS[id];if(s&&n>=2)addStats(out,s.two);if(s&&n>=3)addStats(out,s.three)}return out}
function totalStats(p){const out=empty();for(const i of Object.values(p.gear))addStats(out,itemStats(i));return addStats(out,setBonuses(setCounts(p)))}
const WEIGHTS={
 guardian:{attack:1,magic:.1,stamina:1.6,defense:1.8,crit:.6,haste:1.1,spirit:0,penetration:.6},
 warden:{attack:1,magic:.35,stamina:1.6,defense:1.8,crit:.6,haste:1.1,spirit:0,penetration:.6},
 cleric:{attack:0,magic:1.8,stamina:.8,defense:.55,crit:.3,haste:1.4,spirit:1.6,penetration:.25},
 druid:{attack:0,magic:1.8,stamina:.9,defense:.55,crit:.3,haste:1.4,spirit:1.6,penetration:.25},
 blade:{attack:1.8,magic:0,stamina:.8,defense:.55,crit:1.4,haste:1.3,spirit:0,penetration:1.1},
 ranger:{attack:1.8,magic:0,stamina:.8,defense:.55,crit:1.4,haste:1.3,spirit:0,penetration:1.1},
 mage:{attack:0,magic:1.8,stamina:.8,defense:.55,crit:1.4,haste:1.3,spirit:1,penetration:1.1},
 shadow:{attack:0,magic:1.8,stamina:.8,defense:.55,crit:1.4,haste:1.3,spirit:1,penetration:1.1}
};
function rating(p,stats){const w=WEIGHTS[p.classId];return Object.keys(LABELS).reduce((n,k)=>n+(stats[k]||0)*(w[k]||0),0)}
function upgradeDelta(p,i){
 const old=p.gear[i.slot],counts=setCounts(p),before=setBonuses(counts),a=setId(old),b=setId(i);
 if(a)counts[a]--;if(b)counts[b]=(counts[b]||0)+1;
 return Math.round((rating(p,itemStats(i))-rating(p,itemStats(old))+rating(p,setBonuses(counts))-rating(p,before))*10)/10;
}
function canSocket(i,index,id){return !!(i&&own(GEMS,id)&&Number.isInteger(index)&&index>=0&&index<socketColors(i).length&&i.gems?.[index]!==id)}
function canRune(i,id){return !!(i&&i.rank>=2&&own(ENCHANTS,id)&&ENCHANTS[id].slots.includes(i.slot)&&i.rune!==id)}
function socket(i,index,id){if(!canSocket(i,index,id))throw Error("보석 또는 소켓 조건 오류");i.gems??=socketColors(i).map(()=>null);i.gems[index]=id}
function rune(i,id){if(!canRune(i,id))throw Error("마법부여 조건 오류");i.rune=id}
function valid(i){
 if(i.raidLoot!==undefined){const d=Object.hasOwn(RD.LOOT,i.raidLoot)&&RD.LOOT[i.raidLoot];if(!d||i.unique!==undefined||i.label!==d.name||i.slot!==d.slot||i.rank!==d.rank||i.power!==d.power||i.level!==30||i.type!=="공용")throw Error("공격대 장비 데이터 오류")}
 if(i.gems!==undefined&&(!Array.isArray(i.gems)||i.gems.length!==socketColors(i).length||i.gems.some(id=>id!==null&&!own(GEMS,id))))throw Error("장비 보석 저장 오류");
 if(i.rune!==undefined&&(!own(ENCHANTS,i.rune)||i.rank<2||!ENCHANTS[i.rune].slots.includes(i.slot)))throw Error("마법부여 저장 오류");
 for(const k of ["haste","spirit","penetration"])if(i.stats[k]!==undefined&&(!Number.isSafeInteger(i.stats[k])||i.stats[k]<0||i.stats[k]>500))throw Error("장비 보조 능력치 오류");
 return i;
}
const enhancementValue=i=>(i.gems||[]).reduce((n,id)=>n+(id?GEMS[id]?.price||0:0),0)+(i.rune?ENCHANTS[i.rune]?.price||0:0)+i.enchant*8;
function opportunities(p,id){
 const g=GEMS[id],r=ENCHANTS[id];if(!g&&!r)return [];
 const list=[];
 for(const [slot,i] of Object.entries(p.gear)){
  if(g){for(const [idx,color] of socketColors(i).entries())if(!i.gems?.[idx]){const score=rating(p,g.stats)+(color===g.color?4:0);if(score>0)list.push({slot,index:idx,id,kind:"gem",score})}}
  else if(!i.rune&&canRune(i,id)){const score=rating(p,r.stats);if(score>0)list.push({slot,id,kind:"rune",score})}
 }
 return list.sort((a,b)=>b.score-a.score);
}
const api={LABELS,COLORS,GEMS,ENCHANTS,SETS,WEIGHTS,empty,addStats,socketColors,socketBonus,matched,setId,itemStats,setCounts,setBonuses,totalStats,rating,upgradeDelta,canSocket,canRune,socket,rune,valid,enhancementValue,opportunities};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostEquipment=api;
})(typeof globalThis!=="undefined"?globalThis:this);
