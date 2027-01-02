/* Local guild progression and faction reputation; event-time attribution prevents guild-switch exploits. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const I=typeof module!=="undefined"&&module.exports?require("./items"):root.FrostItems;
const FACTIONS=["silver","ember","vale","grave"],GUILDS=["g1","g2","g3","g4","g5","g6"];
const GUILD_LEVELS=[0,120,360,750,1400],REP_MIN=-1000,REP_MAX=1000,REP_LEVELS=[REP_MIN,-39,40,550];
const REP_NAMES=["적대적","중립","우호","동맹"];
const WEEK={points:100,successes:1,personal:16,reward:6};
const GUILD_REWARDS=[
 {id:"oath",name:"서약의 인장",level:2,personal:16,cost:8,slot:"ring1",rank:3},
 {id:"vanguard",name:"선봉 휘장",level:4,personal:48,cost:22,slot:"charm",rank:4}
];
const REP_REWARDS=[
 {id:"badge",name:"수호자의 증표",tier:2,points:40,cost:20,slot:"ring1",rank:2},
 {id:"signet",name:"명예의 인장",tier:2,points:120,cost:45,slot:"neck",rank:3},
 {id:"charm",name:"동맹의 유산",tier:3,points:550,cost:90,slot:"charm",rank:4}
];
const FOCUS={g1:["invasion","boss","conflict"],g2:["ruins","boss","collapse"],g3:["festival","plague","ruins"],g4:["boss","ruins","invasion"],g5:["collapse","festival","conflict"],g6:["ruins","plague","festival"]};
const sum=a=>Object.values(a||{}).reduce((n,x)=>n+x,0);
const round=n=>Math.round(n*100)/100;
const mapOf=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const freshGuild=()=>({points:0,events:0,wins:0,weeklyPoints:0,weeklyWins:0});
const freshMember=()=>({points:0,seals:0,weeklyPoints:0,rewards:[]});
const freshPatrol=()=>({lastSafe:null,nextAttackAt:0,attacks:0,retreats:0,lastAttack:null,amnesty:mapOf(FACTIONS,()=>0)});
const freshPerson=()=>({patrol:freshPatrol(),reputation:mapOf(FACTIONS,()=>0),guilds:mapOf(GUILDS,freshMember),rewards:mapOf(FACTIONS,()=>[]),claimedWeek:null});
const state=w=>w.allegiances;
const person=(w,p)=>state(w)?.players[p?.id]||null;
const member=(w,p,g=p?.guild)=>person(w,p)?.guilds[g]||null;
const guild=(w,g)=>state(w)?.guilds[g]||null;
const rep=(w,p,f)=>person(w,p)?.reputation[f]||0;
const tier=(w,p,f)=>Math.max(0,REP_LEVELS.findLastIndex(x=>rep(w,p,f)>=x));
const level=(w,g)=>Math.max(1,GUILD_LEVELS.findLastIndex(x=>(guild(w,g)?.points||0)>=x)+1);
const guildTotal=(e,g)=>sum(e.guildContributions?.[g]);
function init(w){if(!w.clock||state(w))return;w.allegiances={version:3,week:T.weekKey(w.clock.now),guilds:mapOf(GUILDS,freshGuild),players:Object.fromEntries(w.social.players.map(p=>[p.id,freshPerson()]))}}
function register(w,p){if(w.clock){init(w);if(!state(w).players[p.id])state(w).players[p.id]=freshPerson()}}
function rollover(w){if(!w.clock||!state(w))return;const key=T.weekKey(w.clock.now),s=state(w);if(key<=s.week)return;s.week=key;for(const g of Object.values(s.guilds)){g.weeklyPoints=0;g.weeklyWins=0}for(const p of Object.values(s.players))for(const g of Object.values(p.guilds))g.weeklyPoints=0}
function gainRep(w,p,f,amount){const r=person(w,p);if(!r||!FACTIONS.includes(f))return 0;const old=r.reputation[f],next=Math.max(REP_MIN,Math.min(REP_MAX,old+amount));r.reputation[f]=next;return next-old}
function teamwork(w,p,e){if(!p?.guild||!e?.guildContributions?.[p.guild])return 0;const ids=Object.keys(e.guildContributions[p.guild]);return w.social.players.some(q=>q.id!==p.id&&ids.includes(q.id)&&q.guild===p.guild&&q.online&&!q.travel&&!q.party&&q.city===e.city)?(p.id==="self"?2:1):0}
function record(w,p,e,n){
 if(!state(w)||!n)return {rep:0,losses:{},guild:0,seals:0};
 rollover(w);register(w,p);
 e.credited[p.id]=(e.credited[p.id]||0)+n;
 const reputation=gainRep(w,p,e.sponsor,n*2),losses={};
 // Military aid only: relations are fixed at incident creation, so ceasefires or captures
 // do not silently change the consequences shown on the event card.
 for(const f of e.kind==="conflict"?e.opponents||[]:[]){const lost=-gainRep(w,p,f,-n);if(lost>0){losses[f]=lost;if(p.id==="self"){e.repLoss??={};e.repLoss[f]=(e.repLoss[f]||0)+lost}}}
 const g=guild(w,p.guild),m=member(w,p);
 if(!g||!m)return {rep:reputation,losses,guild:0,seals:0};
 e.guildContributions[p.guild]??={};
 const ledger=e.guildContributions[p.guild];ledger[p.id]=(ledger[p.id]||0)+n;
 g.points+=n;g.weeklyPoints+=n;m.points+=n;m.weeklyPoints+=n;
 const seals=Math.ceil(n/4);m.seals+=seals;
 return {rep:reputation,losses,guild:n,seals}
}
function resolve(w,e,success){
 const results={guilds:{},repEarned:0};
 if(!state(w))return results;
 rollover(w);
 if(success)for(const p of w.social.players){if((e.credited[p.id]||0)>=8){const n=gainRep(w,p,e.sponsor,12);if(p.id==="self")results.repEarned=n}}
 for(const [id,ledger] of Object.entries(e.guildContributions)){
  const g=guild(w,id),total=sum(ledger),members=Object.keys(ledger).length;if(!g||total<=0)continue;
  g.events++;const coordinated=!!success&&total>=16&&members>=2;if(coordinated){g.wins++;g.weeklyWins++;g.points+=20;
   for(const p of w.social.players){if((ledger[p.id]||0)<8)continue;const m=member(w,p,id);if(m)m.seals+=2}
  }
  results.guilds[id]={points:total,members,coordinated};
 }
 return results
}
function rally(w,g){
 if(!GUILDS.includes(g))return null;const active=w.worldEvents?.active||[];
 const members=w.social.players.filter(p=>p.guild===g&&p.online);
 const score=e=>guildTotal(e,g)*.6+members.filter(p=>p.city===e.city&&!p.travel||p.travel?.to===e.city).length*5+(FOCUS[g]?.includes(e.kind)?7:0);
 return [...active].sort((a,b)=>score(b)-score(a)||a.endsAt-b.endsAt||a.id.localeCompare(b.id))[0]||null
}
function weeklyReady(w,p){const g=guild(w,p?.guild),m=member(w,p),r=person(w,p);return !!(g&&m&&r&&g.weeklyPoints>=WEEK.points&&g.weeklyWins>=WEEK.successes&&m.weeklyPoints>=WEEK.personal&&r.claimedWeek!==state(w).week)}
function claimWeek(w,p){
 if(!p||T.busy(p)||!weeklyReady(w,p))throw Error("길드 주간 목표와 내 기여 조건을 확인하세요. 주당 한 번만 수령할 수 있습니다.");
 const r=person(w,p),m=member(w,p);r.claimedWeek=state(w).week;m.seals+=WEEK.reward;return "길드 주간 보상 · 공헌 인장 "+WEEK.reward+"개"
}
function guildCanBuy(w,p,id){
 const offer=GUILD_REWARDS.find(x=>x.id===id),m=member(w,p);
 return !!(p&&offer&&m&&!T.busy(p)&&level(w,p.guild)>=offer.level&&m.points>=offer.personal&&m.seals>=offer.cost&&!m.rewards.includes(id)&&I.canReceive(w,p))
}
function guildBuy(w,p,id,core){
 if(!guildCanBuy(w,p,id))throw Error("길드 등급, 내 공헌, 인장 및 가방 공간을 확인하세요.");
 const offer=GUILD_REWARDS.find(x=>x.id===id),m=member(w,p),name=core.guildNames[p.guild]+" "+offer.name;
 const item=I.make(w,p,offer.slot,p.level,offer.rank,"길드 공헌",{label:name,type:"공용",level:p.level});
 if(!I.receive(w,p,item))throw Error("장비 보관 공간 부족");m.seals-=offer.cost;m.rewards.push(id);return name+" 획득"
}
function repCanBuy(w,p,f,id){
 const offer=REP_REWARDS.find(x=>x.id===id),r=person(w,p);
 return !!(p&&r&&FACTIONS.includes(f)&&offer&&!T.busy(p)&&w.cities[p.city].owner===f&&rep(w,p,f)>=offer.points&&p.gold>=offer.cost&&!r.rewards[f].includes(id)&&I.canReceive(w,p))
}
function repBuy(w,p,arg,core){
 const [f,id]=String(arg).split(":");if(!repCanBuy(w,p,f,id))throw Error("해당 세력의 도시, 평판, 금화 및 가방 공간을 확인하세요.");
 const offer=REP_REWARDS.find(x=>x.id===id),r=person(w,p),c=w.cities[p.city],name=core.F[f].name+" "+offer.name;
 const item=I.make(w,p,offer.slot,p.level,offer.rank,"세력 평판",{label:name,type:"공용",level:p.level});
 if(!I.receive(w,p,item))throw Error("장비 보관 공간 부족");p.gold=round(p.gold-offer.cost);c.treasury=round(c.treasury+offer.cost);r.rewards[f].push(id);return name+" 획득"
}
// Travel support applies to the destination; all other benefits apply to the current owner.
const PERKS=Object.freeze([
 Object.freeze({travel:0,shop:0,rest:0,hunt:0,dungeon:0,eventGold:0,festival:0}),
 Object.freeze({travel:0,shop:0,rest:0,hunt:0,dungeon:0,eventGold:0,festival:0}),
 Object.freeze({travel:1,shop:10,rest:8,hunt:10,dungeon:3,eventGold:1,festival:2}),
 Object.freeze({travel:2,shop:20,rest:16,hunt:20,dungeon:7,eventGold:2,festival:4})
]);
const perks=(w,p,f)=>PERKS[tier(w,p,f)];
const localPerks=(w,p,city=p?.city)=>perks(w,p,w.cities[city]?.owner);
const hostile=(w,p,city=p?.city)=>!!(w.clock&&p&&w.cities[city]&&tier(w,p,w.cities[city].owner)===0);
const patrol=(w,p)=>person(w,p)?.patrol;
const discount=(w,p,f)=>perks(w,p,f).festival;
function markSafe(w,p){const d=patrol(w,p);if(d&&!p.travel&&!hostile(w,p))d.lastSafe=p.city}
function guardAttack(w,p,force=false){
 const d=patrol(w,p);if(!d||!hostile(w,p)||p.travel||!p.online||(!force&&d.nextAttackAt>w.clock.now))return null;
 const c=w.cities[p.city],guard=w.npcs.find(n=>n.alive&&!n.travel&&n.location===p.city&&n.faction===c.owner&&n.job==="guard");
 const damage=Math.min(p.energy,Math.max(8,Math.min(25,16+Math.floor(c.army/8)-Math.floor(I.totalStats(p).defense/50))));
 p.energy=round(p.energy-damage);d.attacks++;d.nextAttackAt=w.clock.now+T.MINUTE;
 const attack={city:p.city,at:w.clock.now,damage,attacker:guard?guard.name+" 경비병":"지역 경비대"};
 d.lastAttack=attack;
 if(guard){guard.history.unshift({day:w.day,text:p.nick+"의 적대 지역 침입을 저지함"});guard.history=guard.history.slice(0,12)}
 return attack
}
// Emergency evacuation is an abstraction, not ordinary travel: it cannot visit intermediate
// cities or deliver travel rewards. Prefer the last safe city, then the nearest nonhostile city.
function retreatTarget(w,p){
 const d=patrol(w,p);if(d?.lastSafe&&d.lastSafe!==p.city&&!hostile(w,p,d.lastSafe))return d.lastSafe;
 const seen=new Set([p.city]),q=[p.city];while(q.length){const city=q.shift();for(const r of Object.values(w.routes)){
  const n=r.a===city?r.b:r.b===city?r.a:null;if(!n||seen.has(n))continue;seen.add(n);if(!hostile(w,p,n))return n;q.push(n)
 }}return null
}
function amnestyReady(w,p,f){return !!(w.clock&&p&&!T.busy(p)&&FACTIONS.includes(f)&&tier(w,p,f)===0&&patrol(w,p)?.amnesty[f]<=w.clock.now)}
function amnesty(w,p,f){
 if(!amnestyReady(w,p,f))throw Error("적대 세력만 휴전 교섭 가능 · 세력별 현실 1시간 대기 · 이동 및 활동 중에는 불가");
 const n=gainRep(w,p,f,Math.min(100,-39-rep(w,p,f)));patrol(w,p).amnesty[f]=w.clock.now+T.HOUR;
 if(!hostile(w,p)){markSafe(w,p);if(!p.travel)p.activity="휴전 교섭 완료"}
 return n
}
const festivalAllowed=(w,p,city)=>!!p&&tier(w,p,w.cities[city].owner)>0;
const festivalPrice=(w,p,city)=>12-discount(w,p,w.cities[city].owner);
function ensure(w){
 if(!w.clock){if(state(w))throw Error("세력 평판 시간 데이터 오류");return}if(!state(w)){init(w);return}
 const s=state(w),int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max,keys=(o,ids)=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ids.length&&ids.every(k=>Object.hasOwn(o,k)),list=(a,defs)=>Array.isArray(a)&&a.length<=defs.length&&new Set(a).size===a.length&&a.every(id=>defs.some(d=>d.id===id));
 if(![1,2,3].includes(s.version)||!Number.isSafeInteger(s.week)||s.week!==T.weekKey(w.clock.now)||!keys(s.guilds,GUILDS)||!keys(s.players,w.social.players.map(p=>p.id)))throw Error("길드·평판 저장 오류");
 for(const g of Object.values(s.guilds)){for(const k of ["points","events","wins","weeklyPoints","weeklyWins"])if(!int(g[k]))throw Error("길드 성장 데이터 오류");if(g.wins>g.events||g.weeklyWins>g.wins||g.weeklyPoints>g.points)throw Error("길드 주간 기록 오류")}
 for(const p of Object.values(s.players)){
  if(!keys(p.reputation,FACTIONS)||!keys(p.guilds,GUILDS)||!keys(p.rewards,FACTIONS)||p.claimedWeek!==null&&(!Number.isSafeInteger(p.claimedWeek)||p.claimedWeek>s.week))throw Error("개인 평판 데이터 오류");
  for(const f of FACTIONS)if(!Number.isSafeInteger(p.reputation[f])||p.reputation[f]<(s.version===1?0:REP_MIN)||p.reputation[f]>REP_MAX||!list(p.rewards[f],REP_REWARDS))throw Error("세력 평판 보상 데이터 오류");
  if(s.version<3)p.patrol=freshPatrol();
  const d=p.patrol,at=w.clock.now,attack=d?.lastAttack;
  if(!d||d.lastSafe!==null&&!w.cities[d.lastSafe]||!int(d.nextAttackAt,at+5*T.MINUTE)||!int(d.attacks)||!int(d.retreats)||!keys(d.amnesty,FACTIONS)||Object.values(d.amnesty).some(n=>!int(n,at+T.HOUR))||attack!==null&&(!attack||!w.cities[attack.city]||!int(attack.at,at)||!Number.isFinite(attack.damage)||attack.damage<0||attack.damage>25||typeof attack.attacker!=="string"||attack.attacker.length>100))throw Error("지역 경비 기록 오류");
  for(const g of Object.values(p.guilds))if(!int(g.points)||!int(g.seals)||!int(g.weeklyPoints,g.points)||!list(g.rewards,GUILD_REWARDS))throw Error("개인 길드 공헌 데이터 오류");
 }
 s.version=3;
}
const api={FACTIONS,GUILDS,GUILD_LEVELS,REP_LEVELS,REP_NAMES,REP_MIN,REP_MAX,WEEK,GUILD_REWARDS,REP_REWARDS,init,ensure,register,rollover,person,member,guild,rep,tier,level,guildTotal,teamwork,record,resolve,rally,weeklyReady,claimWeek,guildCanBuy,guildBuy,repCanBuy,repBuy,discount,festivalAllowed,festivalPrice,PERKS,perks,localPerks,hostile,patrol,markSafe,guardAttack,retreatTarget,amnestyReady,amnesty};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostAllegiances=api;
})(typeof globalThis!=="undefined"?globalThis:this);
