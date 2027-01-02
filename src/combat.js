/* Shared, deterministic, serializable round-based combat. Encounters own HP;
 * world activity stamina, rewards and movement belong to their callers. */
(function(root){
"use strict";
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const ROLES=["tank","heal","damage"], TACTICS=["attack","defend"];
const SPELL=new Set(["cleric","druid","mage","shadow"]);
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0||1};
function random(b){let x=b.rng;x^=x<<13;x^=x>>>17;x^=x<<5;b.rng=x>>>0||1;return b.rng/4294967296}
function damage(hp,amount){const dealt=Math.min(hp,Math.max(0,Math.round(amount)));return {hp:hp-dealt,dealt}}
function restore(hp,max,amount){return Math.min(max-hp,Math.max(0,Math.round(amount)))}
function strike(b,source,target,amount,{fixed=false}={}){
 const crit=!fixed&&random(b)<source.crit,variance=fixed?1:.88+random(b)*.24;
 const mitigation=fixed?1:1-Math.min(.60,target.defense/(target.defense+200));
 const result=damage(target.hp,amount*variance*(crit?1.5:1)*mitigation);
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
function fighter(p,stats,role,buff=0){
 const lvl=p.level,magic=SPELL.has(p.classId);
 const maxHp=Math.round(88+lvl*5+stats.stamina*.72);
 return {id:p.id,name:p.nick,role,level:lvl,hp:maxHp,maxHp,
  attack:Math.round(9+lvl*1.6+(magic?stats.magic:stats.attack)*.17+buff),
  defense:Math.round(stats.defense+(role==="tank"?lvl*3:0)),crit:clamp(.05+stats.crit/400,.05,.35),
  heal:Math.round(10+lvl*2+stats.magic*.17),tactic:"attack",threat:0,damage:0,healing:0,taken:0};
}
function create({kind,actors,level,name,heroic=false,seed,startedAt=0,endsAt=0,cooperation=0}){
 const dungeon=kind==="dungeon",limit=dungeon?(heroic?16:12):15;
 const hp=Math.round(dungeon?(heroic?920+level*140:600+level*100):55+level*12);
 return {version:1,kind,heroic,level,startedAt,endsAt,limit,round:0,rng:hash(seed),
  cooperation:clamp(cooperation,-.08,.17),actors,enemy:{name,hp,maxHp:hp,attack:Math.round(dungeon?(34+level*4.7)*(heroic?1.4:1):9+level*1.15),defense:Math.round(dungeon?(level*1.8)*(heroic?1.35:1):level*1.2),crit:dungeon?.09:.04},result:null,log:[]};
}
const nextAt=b=>b.result?Infinity:b.startedAt+Math.ceil((b.endsAt-b.startedAt)*(b.round+1)/b.limit);
function step(b){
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
   heal(a,target,a.heal*(1+b.cooperation));if(b.kind==="dungeon")continue;
  }
  const roleFactor=b.kind==="dungeon"?(a.role==="tank"?.82:a.role==="heal"?.50:1.18):1;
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
function advance(b,at=Infinity){let count=0;while(!b.result&&nextAt(b)<=at){step(b);count++}return count}
function tactic(b,id,value){const a=b?.actors.find(a=>a.id===id);if(!a||!a.hp||b.result||!TACTICS.includes(value))throw Error("진행 중인 전투와 전술을 확인하세요.");a.tactic=value}
function valid(b,kind,ids){
 const n=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
 if(!b||b.version!==1||b.kind!==kind||typeof b.heroic!=="boolean"||!n(b.level,30)||b.level<1||!n(b.startedAt,8e15)||!n(b.endsAt,8e15)||b.endsAt<b.startedAt||b.limit!==(kind==="hunt"?15:b.heroic?16:12)||!n(b.round,b.limit)||!n(b.rng,4294967295)||!b.rng||!Number.isFinite(b.cooperation)||b.cooperation<-.08||b.cooperation>.17||![null,"win","loss","timeout"].includes(b.result)||!Array.isArray(b.actors)||b.actors.length!==ids.length||!Array.isArray(b.log)||b.log.length!==b.round)throw Error("공통 전투 저장 오류");
 const names=new Set(ids),unit=a=>a&&typeof a.name==="string"&&a.name.length<=100&&n(a.maxHp,100000)&&a.maxHp>0&&n(a.hp,a.maxHp)&&n(a.attack,100000)&&n(a.defense,100000)&&Number.isFinite(a.crit)&&a.crit>=0&&a.crit<=.35;
 if(!unit(b.enemy)||b.actors.some(a=>!unit(a)||!names.delete(a.id)||!ROLES.includes(a.role)||!n(a.level,30)||!a.level||!TACTICS.includes(a.tactic)||!n(a.heal,100000)||["threat","damage","healing","taken"].some(k=>!n(a[k],1000000))))throw Error("공통 전투 참여자 오류");
 const dead=b.actors.every(a=>!a.hp);
 if(b.result==="win"?b.enemy.hp!==0:b.result==="loss"?!dead||!b.enemy.hp:b.result==="timeout"?b.round!==b.limit||dead||!b.enemy.hp:dead||!b.enemy.hp||b.round>=b.limit)throw Error("공통 전투 결과 오류");
 for(const [i,l] of b.log.entries())if(!l||l.round!==i+1||!Array.isArray(l.entries)||l.entries.length>12||l.entries.some(e=>!e||!["enemy",...ids].includes(e.actor)||!["enemy",...ids].includes(e.target)||!["damage","heal"].includes(e.type)||!n(e.amount,100000)||typeof e.crit!=="boolean"))throw Error("공통 전투 기록 오류");
 return b;
}
const api={fighter,create,advance,step,nextAt,tactic,valid,guardRound};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostCombat=api;
})(typeof globalThis!=="undefined"?globalThis:this);
