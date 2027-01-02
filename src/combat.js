/* Shared, deterministic, serializable round-based combat. Encounters own HP;
 * world activity stamina, rewards and movement belong to their callers. */
(function(root){
"use strict";
const C=typeof module!=="undefined"&&module.exports?require("./classes"):root.FrostClasses;
const RD=typeof module!=="undefined"&&module.exports?require("./raid-data"):root.FrostRaidData;
const group=b=>b.kind==="dungeon"||b.kind==="raid";
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const ROLES=["tank","heal","damage"], TACTICS=["attack","defend"];
const SPELL=new Set(["cleric","druid","mage","shadow"]);
// Status rules are encounter-versioned: saves from v0.16 finish with the old rules.
const STATUS_NAMES={dot:"지속 피해",hot:"지속 치유",ward:"보호",weaken:"약화",exposed:"취약"};
const HARMFUL=new Set(["dot","weaken","exposed"]);
const advancedStatus=b=>b.status?.version===2;
const unitId=(b,a)=>a===b.enemy?"enemy":a.id;
const statusTarget=(b,id)=>id==="enemy"?b.enemy:b.actors.find(a=>a.id===id);
const statusKey=e=>JSON.stringify([e.type,e.source,e.target,e.skill]);
const statusList=(b,a)=>b.status?.effects.filter(e=>e.target===unitId(b,a)&&e.until>=b.round&&a.hp>0)||[];
function statusApply(b,source,target,skill,type,power,events){
 if(!b.status||!target.hp||!power||!Object.hasOwn(STATUS_NAMES,type)||(["weaken","exposed"].includes(type)&&!advancedStatus(b)))return;
 const duration=type==="ward"?1:2;
 const e={type,source:unitId(b,source),target:unitId(b,target),skill:skill.id,power:Math.max(1,Math.round(power)),applied:b.round,until:b.round+duration};
 const key=statusKey(e),index=b.status.effects.findIndex(x=>statusKey(x)===key);
 if(index===-1)b.status.effects.push(e);else b.status.effects[index]=e;
 events.push({...e,refresh:index!==-1});
}
function statusTick(b,damageTick,healTick){
 if(!b.status)return;
 for(const e of [...b.status.effects]){
  if(e.applied>=b.round||e.until<b.round||e.type==="ward")continue;
  const source=statusTarget(b,e.source),target=statusTarget(b,e.target);
  if(!source||!target?.hp)continue;
  if(e.type==="dot")damageTick(source,target,e.power,e);
  else if(e.type==="hot")healTick(source,target,e.power,e);
 }
}
function statusDebuffs(b,source,target,skill,events){
 if(!advancedStatus(b)||!skill)return;
 for(const type of ["weaken","exposed"])if(skill[type])statusApply(b,source,target,skill,type,skill[type],events);
}
function canCleanse(b,a){return advancedStatus(b)&&statusList(b,a).some(e=>HARMFUL.has(e.type))}
function statusCleanse(b,source,target,skill,removals){
 if(!skill?.cleanse||!canCleanse(b,target))return;
 const e=statusList(b,target).filter(e=>HARMFUL.has(e.type)).sort((x,y)=>x.applied-y.applied||statusKey(x).localeCompare(statusKey(y)))[0];
 b.status.effects=b.status.effects.filter(x=>x!==e);
 removals.push({by:unitId(b,source),via:skill.id,type:e.type,source:e.source,target:e.target,skill:e.skill,applied:e.applied});
}
function cleanseTarget(b,allies,fallback){return allies.filter(a=>canCleanse(b,a)).sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp||x.id.localeCompare(y.id))[0]||fallback}
function statusMultiplier(b,source,target){
 if(!advancedStatus(b))return 1;
 const power=(a,type)=>Math.max(0,...statusList(b,a).filter(e=>e.type===type&&e.applied<b.round).map(e=>e.power))/100;
 return (1-power(source,"weaken"))*(1+power(target,"exposed"));
}
function statusFinish(b){if(b.status)b.status.effects=b.status.effects.filter(e=>e.until>b.round&&statusTarget(b,e.target)?.hp)}
function statusClear(b,a){if(b.status)b.status.effects=b.status.effects.filter(e=>e.target!==unitId(b,a))}
// A ward carries one-quarter of its original strength into the following round. Different wards never stack.
function statusWard(b,a){return Math.max(0,...statusList(b,a).filter(e=>e.type==="ward"&&e.applied<b.round).map(e=>e.power/100))}
function validStatus(b){
 if(b.status===undefined){if(b.log.some(l=>l.effects!==undefined||l.entries.some(e=>e.effect!==undefined)))throw Error("전투 상태 효과 저장 오류");return}
 const n=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
 if(!b.status||![1,2].includes(b.status.version)||!Array.isArray(b.status.effects)||b.status.effects.length>512)throw Error("전투 상태 효과 저장 오류");
 function validEffect(e,round){
  const source=e&&statusTarget(b,e.source),target=e&&statusTarget(b,e.target),sk=source&&C.ability(source.classId,source.talents||{},e.skill);
  if(!e||!source||!target||source===b.enemy||!sk||sk.level>source.level||!Object.hasOwn(STATUS_NAMES,e.type)||(["weaken","exposed"].includes(e.type)&&(!advancedStatus(b)||e.power!==sk[e.type]))||!n(e.power,e.type==="ward"?50:100000)||!e.power||!n(e.applied,round)||!e.applied||e.until!==e.applied+(e.type==="ward"?1:2)||e.type==="dot"&&!sk.dot||e.type==="hot"&&!sk.hot||e.type==="ward"&&(!sk.ward||e.source!==e.target||e.power!==Math.round(sk.ward*25)))return false;
  return HARMFUL.has(e.type)?(b.enemy?target===b.enemy:source.team!==target.team):(b.enemy?target!==b.enemy:source.team===target.team);
 }
 const keys=new Set();for(const e of b.status.effects){if(!validEffect(e,b.round)||e.until<=b.round||!statusTarget(b,e.target).hp||keys.has(statusKey(e)))throw Error("전투 상태 효과 저장 오류");keys.add(statusKey(e))}
 for(const l of b.log){if(!Array.isArray(l.effects)||l.effects.length>b.actors.length*12||l.effects.some(e=>!validEffect(e,l.round)||e.applied!==l.round||typeof e.refresh!=="boolean"||!l.casts.some(c=>c.actor===e.source&&c.skill===e.skill)))throw Error("전투 상태 효과 기록 오류");
  if(advancedStatus(b)){
   if(!Array.isArray(l.removals)||l.removals.length>b.actors.length*b.actors.length)throw Error("효과 해제 기록 오류");
   const seen=new Set();
   for(const e of l.removals){
    const by=e&&statusTarget(b,e.by),target=e&&statusTarget(b,e.target),s=by&&C.ability(by.classId,by.talents||{},e.via),key=e&&JSON.stringify([e.type,e.source,e.target,e.skill,e.applied]);
    const origin=e&&b.log[e.applied-1]?.effects?.find(x=>x.type===e.type&&x.source===e.source&&x.target===e.target&&x.skill===e.skill&&x.until>=l.round);
    if(!by||!target||!s?.cleanse||!HARMFUL.has(e.type)||!origin||e.applied>l.round||seen.has(key)||!l.casts.some(c=>c.actor===e.by&&c.skill===e.via)||(b.enemy?target===b.enemy||by===b.enemy:target.team!==by.team))throw Error("효과 해제 기록 오류");
    seen.add(key);
   }
  }else if(l.removals!==undefined)throw Error("효과 해제 기록 오류");
  for(const e of l.entries)if(e.effect!==undefined&&(!["dot","hot"].includes(e.effect)||e.type!==(e.effect==="dot"?"damage":"heal")||e.crit||!b.log.slice(Math.max(0,l.round-3),l.round-1).some(old=>old.effects.some(x=>x.source===e.actor&&x.target===e.target&&x.type===e.effect&&x.until>=l.round))))throw Error("지속 효과 기록 오류");
 }
}
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0||1};
function random(b){let x=b.rng;x^=x<<13;x^=x>>>17;x^=x<<5;b.rng=x>>>0||1;return b.rng/4294967296}
function damage(hp,amount){const dealt=Math.min(hp,Math.max(0,Math.round(amount)));return {hp:hp-dealt,dealt}}
function restore(hp,max,amount){return Math.min(max-hp,Math.max(0,Math.round(amount)))}
function strike(b,source,target,amount,{fixed=false}={}){
 const crit=!fixed&&random(b)<source.crit,variance=fixed?1:.88+random(b)*.24;
 const defense=fixed?0:target.defense*(1-Math.min(.5,(source.gearBonus?.penetration||0)/300));
 const mitigation=fixed?1:1-Math.min(.60,defense/(defense+200));
 const result=damage(target.hp,amount*variance*(crit?1.5:1)*mitigation*(fixed?1:statusMultiplier(b,source,target)));
 target.hp=result.hp;return {amount:result.dealt,crit}
}
// The existing nonlethal guard policy deliberately keeps its exact damage and HP.
// It uses the same damage primitive, not the equipment mitigation or party rules.
function guardRound(playerHp,enemyHp,base,defend,guardHit,guardBlocked){
 const player={hp:playerHp},enemy={hp:enemyHp};
 const taken=strike(null,enemy,player,defend?guardBlocked:guardHit,{fixed:true}).amount;
 const hit=strike(null,player,enemy,player.hp===0?0:defend?Math.ceil(base*.65):base,{fixed:true}).amount;
 return {playerHp:player.hp,enemyHp:enemy.hp,taken,hit};
}
const spiritRegen=(classId,bonus)=>SPELL.has(classId)?Math.min(10,Math.floor((bonus?.spirit||0)/20)):0;
function fighter(p,stats,role,buff=0){
 const lvl=p.level,magic=SPELL.has(p.classId),kit=C.get(p.classId),talents={...C.buildFor(p)},m=C.mods(p.classId,talents);
 const gearBonus=Object.fromEntries(["haste","spirit","penetration"].map(k=>[k,clamp(Math.round(stats[k]||0),0,300)]));
 const maxHp=Math.round((88+lvl*5+stats.stamina*.72)*(1+m.hp)),maxResource=kit.max+m.max;
 return {id:p.id,name:p.nick,role,level:lvl,classId:p.classId,talents,hp:maxHp,maxHp,
  attack:Math.round((9+lvl*1.6+(magic?stats.magic:stats.attack)*.17+buff)*(1+m.attack)),
  defense:Math.round((stats.defense+(role==="tank"?lvl*3:0))*(1+m.defense)),crit:clamp(clamp(.05+stats.crit/400,.05,.35)+m.crit,.05,.42),
  heal:Math.round((10+lvl*2+stats.magic*.17)*(1+m.heal)),tactic:"attack",threat:0,damage:0,healing:0,taken:0,
  resource:Math.min(maxResource,kit.start),maxResource,regen:kit.regen+m.regen+spiritRegen(p.classId,gearBonus),...(Object.values(gearBonus).some(Boolean)?{gearBonus}:{}),cooldowns:{},queued:null};
}
function create({kind,actors,level,name,heroic=false,seed,startedAt=0,endsAt=0,cooperation=0,bossId=null}){
 const boss=kind==="raid"?RD.BOSSES[bossId]:null;if(kind==="raid"&&!boss)throw Error("공격대 우두머리 오류");
 const dungeon=kind==="dungeon",limit=boss?boss.rounds:dungeon?(heroic?16:12):15;
 const hp=boss?boss.hp:Math.round(dungeon?(heroic?920+level*140:600+level*100):55+level*12);
 return {version:actors.every(a=>C.get(a.classId))?2:1,kind,heroic,level,startedAt,endsAt,limit,...(boss?{bossId}:{}),round:0,rng:hash(seed),
  cooperation:clamp(cooperation,-.08,.17),...(actors.every(a=>C.get(a.classId))?{status:{version:2,effects:[]}}:{}),actors,enemy:{name:boss?boss.name:name,hp,maxHp:hp,attack:boss?boss.attack:Math.round(dungeon?(34+level*4.7)*(heroic?1.4:1):9+level*1.15),defense:boss?boss.defense:Math.round(dungeon?(level*1.8)*(heroic?1.35:1):level*1.2),crit:(dungeon||boss)?.09:.04},result:null,log:[]};
}
const nextAt=b=>b.result?Infinity:b.startedAt+Math.ceil((b.endsAt-b.startedAt)*(b.round+1)/b.limit);
function stepLegacy(b){
 if(b.result)return false;
 const entries=[],enemy=b.enemy,live=()=>b.actors.filter(a=>a.hp>0);
 const attack=(a,t,amount)=>{const r=strike(b,a,t,amount);if(t===enemy){a.damage+=r.amount;a.threat+=r.amount*(a.role==="tank"?3:1);entries.push({actor:a.id,target:"enemy",type:"damage",amount:r.amount,crit:r.crit})}else{t.taken+=r.amount;entries.push({actor:"enemy",target:t.id,type:"damage",amount:r.amount,crit:r.crit})}};
 const heal=(a,t,amount)=>{const n=restore(t.hp,t.maxHp,amount);if(n>0){t.hp+=n;a.healing+=n;a.threat+=Math.ceil(n*.4);entries.push({actor:a.id,target:t.id,type:"heal",amount:n,crit:false})}};
 b.round++;
 // Tank generates additional threat; healing prioritizes the most injured living ally.
 for(const a of live().sort((x,y)=>ROLES.indexOf(x.role)-ROLES.indexOf(y.role))){
  if(!enemy.hp)break;
  const target=live().sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0];
  if(a.role==="heal"&&target.hp<target.maxHp*.80){
   heal(a,target,a.heal*(1+b.cooperation));if(group(b))continue;
  }
  const roleFactor=group(b)?(a.role==="tank"?.82:a.role==="heal"?.50:1.18):1;
  attack(a,enemy,a.attack*roleFactor*(a.tactic==="defend"?.67:1)*(1+b.cooperation));
 }
 if(enemy.hp&&live().length){
  const target=live().sort((a,c)=>c.threat-a.threat||Number(c.role==="tank")-Number(a.role==="tank")||a.id.localeCompare(c.id))[0];
  const incoming=(a,mul=1)=>attack(enemy,a,enemy.attack*mul*(a.role==="tank"?.76:1)*(a.tactic==="defend"?.58:1));
  incoming(target);
  if(b.kind==="dungeon"&&b.round%3===0)for(const a of live().filter(a=>a!==target))incoming(a,b.heroic?.48:.30);
 }
 b.log.push({round:b.round,entries});
 if(!enemy.hp)b.result="win";
 else if(live().length===0)b.result="loss";
 else if(b.round===b.limit)b.result="timeout";
 return true;
}
const addResource=(a,n)=>{a.resource=Math.min(a.maxResource,a.resource+n)};
function availability(b,a,s,projected){
 if(b?.version!==2||b.result||!a?.hp)return "현재 사용할 수 없는 전투";
 if(!s||a.level<s.level)return "아직 배우지 않은 스킬";
 const round=b.round+(projected?1:0);
 if((a.cooldowns[s.id]||0)>round)return "대기 "+(a.cooldowns[s.id]-round)+"공방";
 if(Math.min(a.maxResource,a.resource+(projected?a.regen:0))<s.cost)return "자원 부족";
 const live=b.actors.filter(x=>x.hp>0);
 if(s.type!=="damage"&&!live.some(x=>x.hp<x.maxHp||s.cleanse&&canCleanse(b,x)))return "치유 대상 없음";
 return "";
}
function ability(a,id){const s=C.ability(a.classId,a.talents||{},id);return s?{...s,cd:Math.max(1,s.cd-Math.min(2,Math.floor((a.gearBonus?.haste||0)/45)))}:null}
function skillReady(b,a,id,projected=true){return availability(b,a,a&&ability(a,id),projected)}
function queue(b,id,skillId){
 const a=b?.actors.find(a=>a.id===id);
 if(!a||b.version!==2||b.result||!a.hp)throw Error("새 전투에서 스킬을 사용할 수 있습니다.");
 if(!skillId){a.queued=null;return}
 const reason=skillReady(b,a,skillId);if(reason)throw Error(reason);
 a.queued=skillId;
}
function chooseSkill(b,a,target,live){
 const queued=a.queued;a.queued=null;
 if(queued&&!skillReady(b,a,queued,false))return ability(a,queued);
 const available=C.get(a.classId).skills.filter(s=>s.level<=a.level).map(s=>ability(a,s.id)).filter(s=>!availability(b,a,s,false));
 const lowest=target.hp/target.maxHp;
 if(a.role==="heal"&&live.some(t=>canCleanse(b,t))){const cleanse=available.find(s=>s.cleanse);if(cleanse)return cleanse}
 if(a.role==="heal"&&lowest<.80){
  const wave=available.find(s=>s.type==="wave"&&live.filter(t=>t.hp<t.maxHp*.80).length>=2);
  if(wave)return wave;
  const periodic=b.status&&lowest>=.50&&available.find(s=>s.hot&&!statusList(b,target).some(e=>e.type==="hot"&&e.source===a.id));if(periodic)return periodic;
  const direct=available.filter(s=>s.type==="heal").sort((x,y)=>y.power-x.power)[0];
  if(direct)return direct;
  const singleWave=available.find(s=>s.type==="wave"&&lowest<.50);if(singleWave)return singleWave;
  if(group(b))return null;
 }
 if(a.tactic==="defend"||a.role==="tank"&&a.hp<a.maxHp*.62){
  const ward=available.filter(s=>s.type==="damage"&&(s.ward||s.mend)).sort((x,y)=>(y.ward||y.mend)-(x.ward||x.mend))[0];if(ward)return ward;
 }
 if(a.hp<a.maxHp*.62){const drain=available.find(s=>s.mend);if(drain)return drain}
 const periodic=b.status&&b.limit-b.round>=2&&b.enemy.hp/b.enemy.maxHp>.45&&available.find(s=>s.dot&&!statusList(b,b.enemy).some(e=>e.type==="dot"&&e.source===a.id));if(periodic)return periodic;
 return available.filter(s=>s.type==="damage").sort((x,y)=>y.power-x.power)[0]||null;
}
function stepSkills(b){
 if(b.result)return false;
 const entries=[],casts=[],effects=[],removals=[],ward={},enemy=b.enemy,live=()=>b.actors.filter(a=>a.hp>0),boss=b.kind==="raid"?RD.BOSSES[b.bossId]:null;
 const attack=(a,t,amount,skill=null)=>{
  const r=strike(b,a,t,amount);
  if(t===enemy){
   a.damage+=r.amount;a.threat+=Math.round(r.amount*(a.role==="tank"?3:1)*(skill?.threat||1));
   if(r.amount)addResource(a,C.get(a.classId).onHit);
   entries.push({actor:a.id,target:"enemy",type:"damage",amount:r.amount,crit:r.crit,...(skill?{skill:skill.id}:{})});
   if(skill?.dot&&r.amount)statusApply(b,a,t,skill,"dot",r.amount*skill.dot,effects);
   if(r.amount)statusDebuffs(b,a,t,skill,effects);
  }else{
   t.taken+=r.amount;if(r.amount)addResource(t,C.get(t.classId).onHurt);if(!t.hp)t.queued=null;
   entries.push({actor:"enemy",target:t.id,type:"damage",amount:r.amount,crit:r.crit});
  }
 };
 const heal=(a,t,amount,skill=null)=>{const n=restore(t.hp,t.maxHp,amount);if(n){t.hp+=n;a.healing+=n;a.threat+=Math.ceil(n*.4);entries.push({actor:a.id,target:t.id,type:"heal",amount:n,crit:false,...(skill?{skill:skill.id}:{})})}if(skill?.hot)statusApply(b,a,t,skill,"hot",a.heal*skill.hot,effects);statusCleanse(b,a,t,skill,removals)};
 b.round++;
 statusTick(b,(a,t,power)=>{const r=damage(t.hp,power);t.hp=r.hp;a.damage+=r.dealt;a.threat+=r.dealt*(a.role==="tank"?3:1);if(r.dealt)entries.push({actor:a.id,target:"enemy",type:"damage",amount:r.dealt,crit:false,effect:"dot"})},(a,t,power)=>{const n=restore(t.hp,t.maxHp,power);if(n){t.hp+=n;a.healing+=n;a.threat+=Math.ceil(n*.4);entries.push({actor:a.id,target:t.id,type:"heal",amount:n,crit:false,effect:"hot"})}});
 if(boss)for(const a of live())if(a.id!=="self")a.tactic=RD.patternAt(boss,b.round)&&(boss.pattern==="cleave"?a.role==="tank":boss.pattern==="nova"?a.role!=="heal":a.role==="tank")?"defend":"attack";
 for(const a of live())addResource(a,a.regen);
 for(const a of live().sort((x,y)=>ROLES.indexOf(x.role)-ROLES.indexOf(y.role))){
  if(!enemy.hp)break;
  const allies=live(),target=[...allies].sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0];
  const skill=chooseSkill(b,a,target,allies);
  if(skill){
   a.resource-=skill.cost;a.cooldowns[skill.id]=b.round+skill.cd;casts.push({actor:a.id,skill:skill.id,cost:skill.cost,resource:a.resource});
   if(skill.ward){ward[a.id]=skill.ward*(b.status ? .75 : 1);statusApply(b,a,a,skill,"ward",skill.ward*25,effects)}
   if(skill.type==="heal"){heal(a,skill.cleanse?cleanseTarget(b,allies,target):target,a.heal*skill.power*(1+b.cooperation),skill);if(group(b))continue}
   if(skill.type==="wave"){for(const ally of allies)heal(a,ally,a.heal*skill.power*(1+b.cooperation),skill);if(group(b))continue}
  }else if(a.role==="heal"&&target.hp<target.maxHp*.80){
   heal(a,target,a.heal*.92*(1+b.cooperation));if(group(b))continue;
  }
  const roleFactor=group(b)?(a.role==="tank"?.82:a.role==="heal"?.50:1.18):1;
  const damaging=skill?.type==="damage"?skill:null,mult=damaging?damaging.power*(enemy.hp/enemy.maxHp<=.35?1+(damaging.execute||0):1):1;
  attack(a,enemy,a.attack*roleFactor*(a.tactic==="defend"?.67:1)*(1+b.cooperation)*mult,damaging);
  if(damaging?.mend)heal(a,a,a.heal*damaging.mend,damaging);
 }
 if(enemy.hp&&live().length){
  const target=live().sort((a,c)=>c.threat-a.threat||Number(c.role==="tank")-Number(a.role==="tank")||a.id.localeCompare(c.id))[0];
  const incoming=(a,mul=1)=>attack(enemy,a,enemy.attack*mul*(a.role==="tank"?.76:1)*(a.tactic==="defend"?.58:1)*(1-Math.max(ward[a.id]||0,statusWard(b,a))));
  if(boss){
   const rage=boss.pattern==="rage"&&b.round>=7?1+(b.round-6)*.12:1;
   if(boss.pattern==="cleave"&&b.round%3===0){
    const tanks=live().filter(a=>a.role==="tank").sort((a,c)=>c.threat-a.threat);
    const targets=[...tanks,...live().filter(a=>a.role!=="tank").sort((a,c)=>c.threat-a.threat)].slice(0,2);
    for(const a of targets)incoming(a,1.65);
   }else{incoming(target,rage);if(b.round%3===0&&(boss.pattern==="nova"||boss.pattern==="rage"))for(const a of live().filter(a=>a!==target))incoming(a,boss.pattern==="nova"?.68:.38*rage)}
  }else{incoming(target);if(b.kind==="dungeon"&&b.round%3===0)for(const a of live().filter(a=>a!==target))incoming(a,b.heroic?.48:.30)}
 }
 statusFinish(b);
 b.log.push({round:b.round,entries,casts,...(b.status?{effects}:{}),...(advancedStatus(b)?{removals}:{}),...(boss&&entries.some(e=>e.actor==="enemy")&&RD.patternAt(boss,b.round)?{mechanic:boss.pattern}:{})});
 if(!enemy.hp)b.result="win";
 else if(live().length===0)b.result="loss";
 else if(b.round===b.limit)b.result="timeout";
 if(b.result)for(const a of b.actors)a.queued=null;
 return true;
}
function step(b){if(b.version===2)return stepSkills(b);delete b.status;return stepLegacy(b)}
function advance(b,at=Infinity){let count=0;while(!b.result&&nextAt(b)<=at){step(b);count++}return count}
function tactic(b,id,value){const a=b?.actors.find(a=>a.id===id);if(!a||!a.hp||b.result||!TACTICS.includes(value))throw Error("진행 중인 전투와 전술을 확인하세요.");a.tactic=value}
function valid(b,kind,ids){
 const n=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
 const boss=kind==="raid"?RD.BOSSES[b?.bossId]:null;
 if(kind==="raid"&&(!boss||b.version!==2||b.level!==30||b.heroic||ids.length!==10||b.enemy?.maxHp!==boss.hp||b.enemy?.name!==boss.name||b.enemy?.attack!==boss.attack||b.enemy?.defense!==boss.defense))throw Error("공격대 전투 저장 오류");
 if(!b||![1,2].includes(b.version)||b.kind!==kind||typeof b.heroic!=="boolean"||!n(b.level,30)||b.level<1||!n(b.startedAt,8e15)||!n(b.endsAt,8e15)||b.endsAt<b.startedAt||b.limit!==(boss?boss.rounds:kind==="hunt"?15:b.heroic?16:12)||!n(b.round,b.limit)||!n(b.rng,4294967295)||!b.rng||!Number.isFinite(b.cooperation)||b.cooperation<-.08||b.cooperation>.17||![null,"win","loss","timeout"].includes(b.result)||!Array.isArray(b.actors)||b.actors.length!==ids.length||!Array.isArray(b.log)||b.log.length!==b.round)throw Error("공통 전투 저장 오류");
 const names=new Set(ids),unit=a=>a&&typeof a.name==="string"&&a.name.length<=100&&n(a.maxHp,100000)&&a.maxHp>0&&n(a.hp,a.maxHp)&&n(a.attack,100000)&&n(a.defense,100000)&&Number.isFinite(a.crit)&&a.crit>=0&&a.crit<=(b.version===2?.42:.35);
 if(!unit(b.enemy)||b.actors.some(a=>!unit(a)||!names.delete(a.id)||!ROLES.includes(a.role)||!n(a.level,30)||!a.level||!TACTICS.includes(a.tactic)||!n(a.heal,100000)||["threat","damage","healing","taken"].some(k=>!n(a[k],1000000))))throw Error("공통 전투 참여자 오류");
 if(boss&&["tank","heal","damage"].some((role,i)=>b.actors.filter(a=>a.role===role).length!==[2,2,6][i]))throw Error("공격대 전투 역할 오류");
 if(b.version===2)for(const a of b.actors){
  C.validate(a.classId,a.level,a.talents);const k=C.get(a.classId),m=C.mods(a.classId,a.talents);
  if(a.gearBonus!==undefined&&(!a.gearBonus||Object.keys(a.gearBonus).length!==3||["haste","spirit","penetration"].some(k=>!n(a.gearBonus[k],300))))throw Error("전투 장비 능력치 오류");
  if(a.maxResource!==k.max+m.max||a.regen!==k.regen+m.regen+spiritRegen(a.classId,a.gearBonus)||!n(a.resource,a.maxResource)||!a.cooldowns||typeof a.cooldowns!=="object"||Array.isArray(a.cooldowns)||Object.keys(a.cooldowns).some(id=>{const s=ability(a,id);return !s||s.level>a.level||!n(a.cooldowns[id],b.round+s.cd)})||a.queued!==null&&(!ability(a,a.queued)||ability(a,a.queued).level>a.level||b.result))throw Error("직업 전투 자원·스킬 저장 오류");
 }
 const dead=b.actors.every(a=>!a.hp);
 if(b.result==="win"?b.enemy.hp!==0:b.result==="loss"?!dead||!b.enemy.hp:b.result==="timeout"?b.round!==b.limit||dead||!b.enemy.hp:dead||!b.enemy.hp||b.round>=b.limit)throw Error("공통 전투 결과 오류");
 for(const [i,l] of b.log.entries())if(!l||l.round!==i+1||!Array.isArray(l.entries)||boss&&l.mechanic!==(l.entries.some(e=>e?.actor==="enemy")&&RD.patternAt(boss,i+1)?boss.pattern:undefined)||l.entries.length>(b.status?160:boss?80:b.version===2?24:12)||l.entries.some(e=>!e||!["enemy",...ids].includes(e.actor)||!["enemy",...ids].includes(e.target)||!["damage","heal"].includes(e.type)||!n(e.amount,100000)||typeof e.crit!=="boolean"))throw Error("공통 전투 기록 오류");
 if(b.version===2)for(const l of b.log){
  if(!Array.isArray(l.casts)||l.casts.length>b.actors.length||new Set(l.casts.map(c=>c?.actor)).size!==l.casts.length)throw Error("스킬 사용 기록 오류");
  for(const c of l.casts){const a=b.actors.find(a=>a.id===c?.actor),s=a&&ability(a,c.skill);if(!s||s.level>a.level||c.cost!==s.cost||!n(c.resource,a.maxResource))throw Error("스킬 사용 기록 오류")}
  for(const e of l.entries)if(e.skill&&!l.casts.some(c=>c.actor===e.actor&&c.skill===e.skill))throw Error("스킬 피해 기록 오류");
 }
 validStatus(b);return b;
}
const api={STATUS_NAMES,advancedStatus,statusApply,statusDebuffs,statusCleanse,canCleanse,cleanseTarget,statusMultiplier,statusTick,statusFinish,statusClear,statusWard,statusList,validStatus,strike,random,fighter,create,advance,step,nextAt,tactic,queue,skillReady,ability,valid,guardRound};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostCombat=api;
})(typeof globalThis!=="undefined"?globalThis:this);
