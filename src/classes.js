/* Original class kits, automatic/manual skills, and point-budgeted talent trees.
 * Cooldowns are measured in encounter rounds, independent of wall-clock activity. */
(function(root){
"use strict";
const skill=(id,name,level,cost,cd,type,power,extra={})=>({id,name,level,cost,cd,type,power,...extra});
const node=(name,kind,value,skillId=null)=>({name,kind,value,skillId,max:3});
const branch=(name,...nodes)=>({name,nodes});
const kit=(resource,start,regen,onHit,onHurt,skills,branches)=>({resource,start,regen,onHit,onHurt,max:100,skills,branches});
const KITS={
 guardian:kit("수호 의지",52,7,4,7,[
  skill("shieldbreak","방패 격파",1,22,2,"damage",1.23,{threat:1.4}),
  skill("ironwall","강철 장벽",10,30,4,"damage",.90,{ward:.42}),
  skill("holdfast","전열의 맹세",20,34,4,"damage",1.30,{ward:.25,threat:1.7})
 ],[branch("철벽",node("강인한 방패","defense",.08),node("불굴의 의지","regen",2),node("장벽 숙련","cd",1,"ironwall")),branch("선봉",node("맹렬한 선봉","attack",.04),node("격파 절약","cost",2,"shieldbreak"),node("굳건한 맹세","power",.10,"holdfast"))]),
 warden:kit("룬 기운",80,12,0,0,[
  skill("runemark","룬 낙인",1,24,2,"damage",1.16,{ward:.16}),
  skill("frostseal","결빙 결계",10,29,4,"damage",.85,{ward:.45}),
  skill("earthbind","지맥 결속",20,35,4,"damage",1.34,{mend:.30})
 ],[branch("결계",node("견고한 룬","hp",.05),node("룬 순환","regen",2),node("결계 단련","cd",1,"frostseal")),branch("지맥",node("지맥의 힘","attack",.04),node("낙인 정제","cost",2,"runemark"),node("깊은 결속","power",.10,"earthbind"))]),
 cleric:kit("신성 마력",82,10,0,0,[
  skill("dawnhand","새벽의 손길",1,20,2,"heal",1.20,{hot:.15}),
  skill("sunray","여명의 빛살",10,22,3,"damage",1.40),
  skill("beacon","구원의 등불",20,36,4,"heal",1.75,{cleanse:true})
 ],[branch("치유",node("온화한 손길","heal",.06),node("기도의 흐름","regen",2),node("구원의 은총","power",.12,"beacon")),branch("광휘",node("밝은 빛","attack",.05),node("빛살 집중","cost",3,"sunray"),node("빠른 여명","cd",1,"sunray"))]),
 druid:kit("생명 정수",75,14,0,0,[
  skill("greenbreath","푸른 숨결",1,23,2,"heal",1.12,{hot:.15}),
  skill("vinewhip","덩굴 채찍",10,25,3,"damage",1.28,{ward:.16}),
  skill("livingtide","생명의 파문",20,37,4,"wave",.52,{cleanse:true})
 ],[branch("생장",node("풍요의 잎","heal",.06),node("정수의 샘","max",8),node("생명의 메아리","power",.10,"livingtide")),branch("야생",node("야생의 발톱","attack",.05),node("덩굴 성장","cost",3,"vinewhip"),node("초록 회복력","hp",.05))]),
 blade:kit("전투 열기",30,5,11,5,[
  skill("whirlcut","회전 베기",1,24,2,"damage",1.28,{dot:.15}),
  skill("surge","맹렬한 연격",10,29,3,"damage",1.48),
  skill("riftstrike","균열의 일격",20,37,4,"damage",1.62,{execute:.22})
 ],[branch("맹공",node("예리한 검날","attack",.045),node("전투의 불씨","regen",2),node("균열 확장","power",.10,"riftstrike")),branch("결투",node("급소 간파","crit",.022),node("연격 효율","cost",3,"surge"),node("검사의 인내","hp",.05))]),
 ranger:kit("집중력",72,15,2,0,[
  skill("ambusharrow","매복 사격",1,24,2,"damage",1.25,{dot:.15}),
  skill("snare","덫 화살",10,27,3,"damage",1.04,{ward:.36,weaken:15}),
  skill("pinpoint","쐐기 화살",20,35,4,"damage",1.55,{execute:.15})
 ],[branch("명사수",node("고른 호흡","crit",.022),node("집중 유지","regen",2),node("쐐기 연마","power",.10,"pinpoint")),branch("추적",node("날렵한 움직임","defense",.06),node("덫 화살 보급","cost",3,"snare"),node("신속한 덫","cd",1,"snare"))]),
 mage:kit("서리 마력",85,10,0,0,[
  skill("frostwave","서리 파동",1,24,2,"damage",1.28),
  skill("iceveil","빙정 장막",10,29,4,"damage",.84,{ward:.48}),
  skill("shatter","빙결 파쇄",20,39,4,"damage",1.70,{exposed:12})
 ],[branch("파쇄",node("예리한 서리","attack",.05),node("마력 경제","cost",3,"frostwave"),node("빙결 증폭","power",.10,"shatter")),branch("장막",node("얼음 외피","hp",.05),node("서리 순환","regen",2),node("장막 재구성","cd",1,"iceveil"))]),
 shadow:kit("황혼 정수",43,8,7,1,[
  skill("shadebolt","어둠 파편",1,21,2,"damage",1.25,{dot:.15}),
  skill("siphon","그림자 흡수",10,28,3,"damage",1.10,{mend:.42}),
  skill("twilight","황혼 폭발",20,36,4,"damage",1.62,{execute:.18})
 ],[branch("황혼",node("응축된 어둠","attack",.05),node("정수 회수","regen",2),node("황혼 응폭","power",.10,"twilight")),branch("흡수",node("그림자 외피","hp",.05),node("흡수 집중","cost",3,"siphon"),node("흡수 강화","power",.12,"siphon"))])
};
for(const [classId,k] of Object.entries(KITS))for(let b=0;b<k.branches.length;b++)for(let i=0;i<k.branches[b].nodes.length;i++){
 const n=k.branches[b].nodes[i];n.id=classId+":"+b+":"+i;n.prereq=i?k.branches[b].nodes[i-1].id:null;if(n.kind==="cd")n.max=Math.min(n.max,k.skills.find(s=>s.id===n.skillId).cd-1);
}
const get=classId=>Object.hasOwn(KITS,classId)?KITS[classId]:null;
const NODE_INDEX=Object.fromEntries(Object.entries(KITS).map(([id,k])=>[id,k.branches.flatMap(b=>b.nodes)]));
const nodes=classId=>get(classId)?NODE_INDEX[classId]:[];
const points=level=>Math.max(0,1+Math.floor((level-5)/3));
const spent=build=>Object.values(build||{}).reduce((a,b)=>a+b,0);
function validate(classId,level,build){
 if(!get(classId)||!build||typeof build!=="object"||Array.isArray(build)||Object.keys(build).length>6)throw Error("특성 저장 오류");
 const available=nodes(classId);for(const [id,rank] of Object.entries(build)){
  const n=available.find(x=>x.id===id);if(!n||!Number.isInteger(rank)||rank<1||rank>n.max||n.prereq&&!(build[n.prereq]>=2))throw Error("특성 순위 또는 선행 조건 오류");
 }
 if(spent(build)>points(level))throw Error("특성 포인트 초과");return build;
}
function canSpend(classId,level,build,id){
 const n=nodes(classId).find(x=>x.id===id);
 return !!n&&spent(build)<points(level)&&(build[id]||0)<n.max&&(!n.prereq||build[n.prereq]>=2);
}
const BOT_BUILDS=new Map();
function autoBuild(p){
 const k=get(p.classId),result={};if(!k)return result;
 // Stable choice: cooperation-focused adventurers prefer the first branch,
 // others alternate based on identity. The sequence only grows with level.
 const first=p.style==="던전 중시"||p.style==="친목 중시"?0:(Number(String(p.id).replace(/\D/g,""))||0)%2;
 const key=p.classId+":"+first+":"+p.level;if(BOT_BUILDS.has(key))return BOT_BUILDS.get(key);
 const ordered=[k.branches[first],k.branches[1-first]].flatMap(b=>b.nodes);
 for(let i=0;i<points(p.level);i++){const n=ordered.find(n=>canSpend(p.classId,p.level,result,n.id));if(!n)break;result[n.id]=(result[n.id]||0)+1}
 BOT_BUILDS.set(key,Object.freeze(result));return result;
}
function buildFor(p){return p.id==="self"?p.talents||{}:p.style?autoBuild(p):{}}
function mods(classId,build){
 const out={attack:0,heal:0,hp:0,defense:0,crit:0,regen:0,max:0,skills:{}};
 for(const n of nodes(classId)){
  const value=(build[n.id]||0)*n.value;if(!value)continue;
  if(n.skillId){out.skills[n.skillId]??={};out.skills[n.skillId][n.kind]=value}
  else out[n.kind]+=value;
 }
 return out;
}
function ability(classId,build,id){
 const base=get(classId)?.skills.find(s=>s.id===id);if(!base)return null;
 const m={};for(const n of nodes(classId))if(n.skillId===id&&build[n.id])m[n.kind]=build[n.id]*n.value;
 return {...base,cost:Math.max(1,base.cost-(m.cost||0)),cd:Math.max(1,base.cd-(m.cd||0)),power:Math.round((base.power+(m.power||0))*100)/100};
}
const descriptions={attack:"공격력",heal:"치유력",hp:"최대 체력",defense:"방어력",crit:"치명타 확률",regen:"공방당 자원 회복",max:"최대 자원",power:"스킬 계수",cost:"자원 소모 감소",cd:"재사용 대기 감소"};
function effectText(n,classId){
 const a=n.skillId&&get(classId).skills.find(s=>s.id===n.skillId);
 return (a?a.name+" · ":"")+descriptions[n.kind]+" +"+(["attack","heal","hp","defense","crit","power"].includes(n.kind)?Math.round(n.value*1000)/10+(["crit","power"].includes(n.kind)?"%p":"%"):n.value+(n.kind==="cd"?" 공방":""));
}
function skillText(a){
 const parts=[a.type==="damage"?"공격력 "+Math.round(a.power*100)+"% 피해":a.type==="heal"?"치유력 "+Math.round(a.power*100)+"% 치유":"아군 전체 치유력 "+Math.round(a.power*100)+"% 치유"];
 if(a.ward)parts.push("이번 공방 받는 피해 "+Math.round(a.ward*75)+"% 감소 · 다음 공방 "+Math.round(a.ward*25)+"% 감소");
 if(a.dot)parts.push("다음 2공방 동안 명중 피해의 "+Math.round(a.dot*100)+"%씩 지속 피해");
 if(a.hot)parts.push("다음 2공방 동안 치유력 "+Math.round(a.hot*100)+"%씩 지속 치유");
 if(a.weaken)parts.push("다음 2공방 직접 공격 피해 "+a.weaken+"% 감소");
 if(a.exposed)parts.push("다음 2공방 직접 받는 피해 "+a.exposed+"% 증가");
 if(a.cleanse)parts.push("대상당 해로운 지속 효과 1개 해제");
 if(a.mend)parts.push("치유력 "+Math.round(a.mend*100)+"% 자기 회복");
 if(a.threat)parts.push("위협 "+Math.round((a.threat-1)*100)+"% 추가");
 if(a.execute)parts.push("적 체력 35% 이하 추가 피해 "+Math.round(a.execute*100)+"%");
 return parts.join(" · ");
}
const api={KITS,get,nodes,points,spent,validate,canSpend,autoBuild,buildFor,mods,ability,effectText,skillText};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostClasses=api;
})(typeof globalThis!=="undefined"?globalThis:this);
