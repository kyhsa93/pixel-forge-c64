/* Persistent local world incidents: finite deadlines, shared contributions and real economy effects. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const I=typeof module!=="undefined"&&module.exports?require("./items"):root.FrostItems;
const A=typeof module!=="undefined"&&module.exports?require("./allegiances"):root.FrostAllegiances;
const R=typeof module!=="undefined"&&module.exports?require("./relationships"):root.FrostRelationships;
const DEFS={
 invasion:{title:"몬스터 침공",icon:"⚔",hours:4,target:100,action:"방어 지원",effect:"치안·식량 감소, 교역단 운송 위험 증가",reward:"가죽",material:"hide",job:["guard","hunter","adventurer"],demand:"food"},
 collapse:{title:"광산 붕괴",icon:"⛏",hours:5,target:90,action:"갱도 복구",effect:"광석 재고 손실, 채광 생산 55% 감소, 광석 가격 상승",reward:"서리철 광석",material:"frostiron",job:["miner","smith","lumber"],demand:"ore"},
 plague:{title:"역병 확산",icon:"✚",hours:4,target:90,action:"환자 구호",effect:"주민 건강·약품 재고 감소, 약품 가격 상승",reward:"설원 약초",material:"frostherb",job:["herbalist","farmer"],demand:"medicine"},
 conflict:{title:"국경 전쟁 위기",icon:"⚑",hours:5,target:110,action:"방어 물자 지원",effect:"국경 도시의 군사력·치안 감소, 도구 수요 증가",reward:"정련 금속",material:"plate",job:["guard","smith","merchant"],demand:"tools"},
 ruins:{title:"고대 유적 발견",icon:"◇",hours:3,target:85,action:"유적 조사",effect:"탐험대의 도구 수요 증가, 조사 성공 시 고대 전리품",reward:"서리 수정",material:"crystal",job:["adventurer","miner","merchant"],demand:"tools",loot:"고대 수호자의 부적"},
 festival:{title:"대륙 축제",icon:"✦",hours:4,target:85,action:"축제 준비",effect:"식량 소비 증가, 한정 상품 판매, 성공 시 도시 사기 상승",reward:"원석",material:"gem",job:["merchant","farmer","smith"],demand:"food"},
 boss:{title:"빙하 거수 출현",icon:"❄",hours:5,target:135,action:"공동 토벌",effect:"치안·사기 저하, 교역단 위험 증가, 토벌 성공 시 거수 전리품",reward:"마력 가루",material:"essence",job:["guard","adventurer","hunter"],demand:"medicine",loot:"빙하 거수의 심장"}
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),round=v=>Math.round(v*100)/100,stamp=w=>w.clock.now;
const active=w=>w.worldEvents?.active||[];
const atCity=(w,id)=>active(w).find(e=>e.city===id);
const find=(w,id)=>active(w).find(e=>e.id===id);
function rng(w){let x=w.worldEvents.rng;x^=x<<13;x^=x>>>17;x^=x<<5;w.worldEvents.rng=x>>>0||1;return w.worldEvents.rng/4294967296}
const pick=(w,a)=>a[Math.floor(rng(w)*a.length)];
function take(c,k,n){const q=round(Math.min(c.stock[k],n));c.stock[k]=round(c.stock[k]-q);c.consumed[k]=round(c.consumed[k]+q);return q}
function add(c,k,n){const q=round(Math.min(2000-c.stock[k],n));c.stock[k]=round(c.stock[k]+q);c.produced[k]=round(c.produced[k]+q)}
function shift(c,k,n){c[k]=round(clamp(c[k]+n,0,k==="army"?75:100))}
function frontier(w,core,id){const c=w.cities[id];return Object.values(w.routes).some(r=>(r.a===id||r.b===id)&&core.relation(w,c.owner,w.cities[r.a===id?r.b:r.a].owner)<=-45)}
function candidates(w,core,preferred){
 const cities=core.CITIES.filter(p=>!atCity(w,p.id)&&(!w.worldEvents.cooldown[p.id]||w.worldEvents.cooldown[p.id]<=stamp(w)));
 const result=[];
 for(const p of cities){if(preferred&&p.id!==preferred)continue;const c=w.cities[p.id],weights={invasion:1+Math.max(0,65-c.security)/18,collapse:p.ore>=1.4?2.4:0,plague:1+Math.max(0,60-c.morale)/20,conflict:frontier(w,core,p.id)?3:0,ruins:p.ore>=1.2?1.8:.8,festival:c.security>=45&&c.stock.food>=20?2:0,boss:p.terrain.includes("설")||p.terrain.includes("동토")||p.terrain.includes("빙하")?1.6:.45};
 for(const [kind,weight] of Object.entries(weights))if(weight>0&&!active(w).some(e=>e.kind===kind))result.push({kind,city:p.id,weight});
 }
 return result
}
function initialImpact(w,e){const c=w.cities[e.city];switch(e.kind){
 case "invasion":take(c,"food",c.stock.food*.15);shift(c,"security",-10);break;
 case "collapse":take(c,"ore",c.stock.ore*.35);break;
 case "plague":take(c,"medicine",c.stock.medicine*.18);shift(c,"morale",-5);break;
 case "conflict":shift(c,"army",-6);shift(c,"security",-6);break;
 case "boss":shift(c,"security",-8);shift(c,"morale",-5);break;
 case "festival":take(c,"food",Math.min(10,c.stock.food*.08));break;
 case "ruins":take(c,"tools",Math.min(4,c.stock.tools*.08));break;
}}
const opponents=(w,core,kind,sponsor)=>kind==="conflict"?Object.keys(core.F).filter(f=>f!==sponsor&&core.relation(w,sponsor,f)<=-45):[];
function spawn(w,core,kind,city){
 const s=w.worldEvents,d=DEFS[kind];if(!d||!w.cities[city]||active(w).length>=3||atCity(w,city)||active(w).some(e=>e.kind===kind)||s.cooldown[city]>stamp(w))return null;
 const e={id:"we"+(++s.seq),kind,city,startedAt:stamp(w),endsAt:stamp(w)+d.hours*T.HOUR,nextWork:stamp(w)+15*T.MINUTE,progress:0,target:d.target,npc:0,bots:0,contributions:{},sponsor:w.cities[city].owner,opponents:opponents(w,core,kind,w.cities[city].owner),repLoss:{},credited:{},guildContributions:{},stock:kind==="festival"?12:0};
 const c=w.cities[city],oldPrice=c.prices[d.demand];
 s.active.push(e);s.stats.started++;initialImpact(w,e);core.reprice(w,city);
 // Immediate scarcity/demand shock, then the existing smoothed market model takes over.
 c.prices[d.demand]=round(Math.min(core.GOODS[d.demand].base*4.5,Math.max(c.prices[d.demand],oldPrice*(kind==="collapse"?1.24:1.12))));
 core.event(w,"incident",core.P[city].name+" · "+d.title,d.effect+" · "+d.hours+"시간 동안 공동 대응.",city,w.cities[city].owner);return e
}
function select(w,core,preferred){
 let a=candidates(w,core,preferred);if(!a.length&&preferred)a=candidates(w,core);
 if(!a.length)return null;let roll=rng(w)*a.reduce((n,x)=>n+x.weight,0);let x=a.find(x=>(roll-=x.weight)<=0)||a.at(-1);return spawn(w,core,x.kind,x.city)
}
function init(w,core){if(!w.clock||w.worldEvents)return;w.worldEvents={version:3,rng:(w.rng^0xa341316c)>>>0||1,seq:0,active:[],history:[],cooldown:{},nextSpawn:stamp(w)+2*T.HOUR,stats:{started:0,success:0,failed:0,help:0,selfWins:0,purchases:0}};select(w,core,w.social.players.find(p=>p.id==="self")?.city||"frostgate")}
function demand(w,city,k){const e=atCity(w,city);return e&&DEFS[e.kind].demand===k?(e.kind==="collapse"?1.35:1.22):1}
function production(w,city,k){const e=atCity(w,city);return e?.kind==="collapse"&&k==="ore"?.45:1}
function tradeRisk(w,from,to){return [from,to].some(id=>["invasion","boss","conflict"].includes(atCity(w,id)?.kind))?.12:0}
function eligible(w,p,e,starting=false){return !!(w.clock&&p&&e&&p.city===e.city&&p.online&&!p.travel&&!p.party&&!p.raid&&!p.pvp&&p.energy>=12&&(!starting||!p.pending&&stamp(w)+T.durations.eventHelp<=e.endsAt)&&stamp(w)<=e.endsAt)}
function pay(w,p,c,amount){const n=round(Math.min(c.treasury,amount));c.treasury=round(c.treasury-n);p.gold=round(p.gold+n);return n}
function addProgress(e,n){const value=Math.min(e.target-e.progress,n);e.progress+=value;return value}
function finish(w,core,e,success){
 const s=w.worldEvents,c=w.cities[e.city],d=DEFS[e.kind];if(!find(w,e.id))return;
 s.active=s.active.filter(x=>x.id!==e.id);s.cooldown[e.city]=stamp(w)+8*T.HOUR;s.stats[success?"success":"failed"]++;
 if(success){
  if(e.kind==="collapse")add(c,"ore",30);else if(e.kind==="plague"){add(c,"medicine",12);for(const n of w.npcs)if(n.alive&&n.location===e.city&&!n.travel)shift(n,"health",7)}
  else if(e.kind==="invasion"||e.kind==="boss"){shift(c,"security",12);shift(c,"morale",5)}
  else if(e.kind==="conflict"){shift(c,"army",6);shift(c,"security",8)}
  else if(e.kind==="festival")shift(c,"morale",12);
  else if(e.kind==="ruins")add(c,"ore",12);
 }else{if(e.kind==="collapse")take(c,"ore",8);if(e.kind==="invasion"||e.kind==="boss"){shift(c,"security",-6);take(c,"food",8)}if(e.kind==="conflict")shift(c,"army",-5);if(e.kind==="plague")shift(c,"morale",-4)}
 let selfReward="",own=e.contributions.self||0;
 if(success)for(const p of w.social.players){if((e.contributions[p.id]||0)<8)continue;I.add(p,d.material,2);const gold=pay(w,p,c,10);let reward=gold+"금 · "+d.reward+" 2개";if(d.loot&&I.canReceive(w,p)){const it=I.make(w,p,"charm",p.level,3,"월드 이벤트",{label:d.loot,type:"공용",level:Math.max(1,p.level-2)});if(I.receive(w,p,it))reward+=" · "+it.label}p.history.unshift({day:w.day,text:d.title+" 성공 보상: "+reward});p.history=p.history.slice(0,18);if(p.id==="self"){selfReward=reward;s.stats.selfWins++}}
 R.incident(w,e,success,d.title);
 const allegiance=core.allegiances.resolve(w,e,success),winningGuilds=Object.entries(allegiance.guilds).filter(([,g])=>g.coordinated).map(([id])=>core.guildNames[id]);
 const record={sponsor:e.sponsor,opponents:e.opponents,repLoss:e.repLoss,guilds:allegiance.guilds,repEarned:allegiance.repEarned,id:e.id,kind:e.kind,city:e.city,success,startedAt:e.startedAt,endedAt:stamp(w),progress:e.progress,target:e.target,npc:e.npc,bots:e.bots,own,selfReward};s.history.unshift(record);s.history=s.history.slice(0,60);
 core.reprice(w,e.city);core.event(w,"incident",core.P[e.city].name+" · "+d.title+(success?" 해결":" 종료"),(success?"공동 목표 달성.":"시간 만료 · 목표 미달.")+" 주민 "+e.npc+" · 가상 모험가 "+e.bots+" · 내 기여 "+own+(selfReward?" · 보상 "+selfReward:"")+(winningGuilds.length?" · 길드 "+winningGuilds.join(", ")+" 공동 대응":"") ,e.city,c.owner)
}
function help(w,core,p,e,xp){
 if(!eligible(w,p,e))throw Error("진행 중인 사건이 아니거나 현지 참여 조건을 충족하지 않습니다.");
 const teamwork=core.allegiances.teamwork(w,p,e);
 const n=addProgress(e,(p.id==="self"?8:3+Math.floor(rng(w)*3))+teamwork);if(!n)throw Error("이미 해결된 사건입니다.");
 e.contributions[p.id]=(e.contributions[p.id]||0)+n;const credit=core.allegiances.record(w,p,e,n);if(p.id!=="self")e.bots+=n;else w.worldEvents.stats.help++;
 p.energy=clamp(p.energy-12,0,100);p.activity=DEFS[e.kind].action+" 완료";p.goal="지역 사건 해결";const gold=pay(w,p,w.cities[e.city],3+A.localPerks(w,p,e.city).eventGold);xp(p.id==="self"?12:7);
 if(e.progress>=e.target)finish(w,core,e,true);
 return DEFS[e.kind].action+" · 기여 "+n+" · "+gold+"금 · 평판 +"+credit.rep+Object.entries(credit.losses).map(([f,lost])=>" · "+core.F[f].name+" 평판 -"+lost).join("")+(credit.guild?" · 길드 +"+credit.guild+" / 인장 +"+credit.seals:"")
}
function bot(w,core,p,xp){const e=atCity(w,p.city);const rally=p.guild?core.allegiances.rally(w,p.guild):null;if(!eligible(w,p,e)||rng(w)>Math.min(.85,(e.id===rally?.id ? .43 : p.style==="친목 중시"?.38:.25)*R.eventBias(w,p,e)))return false;const msg=help(w,core,p,e,xp);p.history.unshift({day:w.day,text:msg});p.history=p.history.slice(0,18);return true}
function buy(w,core,p,id){const e=find(w,id),c=e&&w.cities[e.city],price=c?core.allegiances.festivalPrice(w,p,e.city):12;if(!e||e.kind!=="festival"||!core.allegiances.festivalAllowed(w,p,e.city)||e.stock<=0||p.city!==e.city||p.travel||p.party||p.raid||p.pvp||p.pending||p.gold<price||stamp(w)>=e.endsAt)throw Error("현지 축제, 세력 평판(적대적 거래 불가), 남은 수량, 소지금과 활동 상태를 확인하세요.");p.gold=round(p.gold-price);c.treasury=round(c.treasury+price);I.add(p,"crystal",1);e.stock--;w.worldEvents.stats.purchases++;return "축제 한정 서리 수정 1개 구입 · "+price+"금"}
function work(w,core,e){
 const c=w.cities[e.city],d=DEFS[e.kind],locals=w.npcs.filter(n=>n.alive&&!n.travel&&n.location===e.city);
 const workers=locals.filter(n=>d.job.includes(n.job)&&n.health>=30);
 let n=workers.length?Math.min(4,1+Math.floor(workers.length/4)):0;
 if(e.kind==="plague"){take(c,"medicine",Math.min(2,locals.length*.07));for(const a of locals)shift(a,"health",-Math.min(2,a.health-1>0?a.health-1:0))}
 if(e.kind==="invasion"||e.kind==="boss")shift(c,"security",-1);
 if(e.kind==="conflict")shift(c,"army",-.5);
 if(e.kind==="festival")take(c,"food",2);
 if(e.kind==="collapse")take(c,"ore",Math.min(1,c.stock.ore*.02));
 if(e.kind==="collapse"||e.kind==="ruins"||e.kind==="conflict"){if(c.stock.tools>=1)take(c,"tools",1);else n=Math.floor(n/2)}
 e.npc+=addProgress(e,n);if(workers.length&&n){const a=pick(w,workers);a.history.unshift({day:w.day,text:d.action+" · 주민 공동 대응"});a.history=a.history.slice(0,12)}
 core.reprice(w,e.city)
}
function step(w,core,skip=false){if(!w.clock)return;init(w,core);const s=w.worldEvents,now=stamp(w);
 for(const e of [...active(w)]){if(now>=e.endsAt){finish(w,core,e,false);continue}if(!skip&&now>=e.nextWork){e.nextWork=now+15*T.MINUTE;work(w,core,e);if(e.progress>=e.target)finish(w,core,e,true)}}
 if(skip){s.nextSpawn=now+T.MINUTE;return}if(now>=s.nextSpawn){select(w,core);s.nextSpawn=now+(90+Math.floor(rng(w)*91))*T.MINUTE}
}
function nextBoundary(w){if(!w.worldEvents)return Infinity;return Math.min(w.worldEvents.nextSpawn,...active(w).flatMap(e=>[e.endsAt,e.nextWork]))}
function ensure(w,core){if(!w.clock){if(w.worldEvents)throw Error("월드 이벤트 시간 데이터 오류");return}if(!w.worldEvents){init(w,core);return}const s=w.worldEvents,now=stamp(w);
 if(s.version===1){s.version=2;for(const e of s.active){e.sponsor=w.cities[e.city]?.owner;e.credited={};e.guildContributions={}}for(const e of s.history){e.sponsor=null;e.guilds={};e.repEarned=0}}
 if(s.version===2){s.version=3;for(const e of s.active){e.opponents=opponents(w,core,e.kind,e.sponsor);e.repLoss={}}for(const e of s.history){e.opponents=[];e.repLoss={}}}
 const int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max,epoch=n=>int(n,8e15),obj=x=>x&&typeof x==="object"&&!Array.isArray(x),validId=x=>typeof x==="string"&&/^we[1-9]\d*$/.test(x)&&Number(x.slice(2))<=s.seq;
 if(s.version!==3||!int(s.rng,4294967295)||!s.rng||!int(s.seq)||!epoch(s.nextSpawn)||s.nextSpawn<=now||s.nextSpawn-now>4*T.HOUR||!Array.isArray(s.active)||s.active.length>3||!Array.isArray(s.history)||s.history.length>60||!obj(s.cooldown)||!obj(s.stats))throw Error("월드 이벤트 저장 오류");
 for(const [id,v] of Object.entries(s.cooldown))if(!core.P[id]||!epoch(v)||v>now+8*T.HOUR)throw Error("사건 재발 대기 시간 오류");
 for(const k of ["started","success","failed","help","selfWins","purchases"])if(!int(s.stats[k]))throw Error("사건 통계 오류");
 const validLoss=(e,own)=>Array.isArray(e.opponents)&&e.opponents.length<=3&&new Set(e.opponents).size===e.opponents.length&&e.opponents.every(f=>e.kind==="conflict"&&core.F[f]&&f!==e.sponsor)&&obj(e.repLoss)&&Object.entries(e.repLoss).every(([f,n])=>e.opponents.includes(f)&&int(n,own)&&n>0);
 const ids=new Set(),cities=new Set(),kinds=new Set(),players=new Set(w.social.players.map(p=>p.id));
 for(const e of s.active){const d=DEFS[e.kind];if(!validId(e.id)||ids.has(e.id)||cities.has(e.city)||kinds.has(e.kind)||!d||!core.P[e.city]||!epoch(e.startedAt)||e.startedAt>now||e.endsAt!==e.startedAt+d.hours*T.HOUR||e.endsAt<=now||!epoch(e.nextWork)||e.nextWork<=now||e.nextWork-now>15*T.MINUTE||e.target!==d.target||!int(e.progress,d.target-1)||!int(e.npc,e.progress)||!int(e.bots,e.progress)||!int(e.stock,e.kind==="festival"?12:0)||!obj(e.contributions))throw Error("진행 중 사건 데이터 오류");
 let total=0,bots=0;for(const [id,n] of Object.entries(e.contributions)){if(!players.has(id)||!int(n,e.target)||!n)throw Error("사건 기여 데이터 오류");total+=n;if(id!=="self")bots+=n}if(bots!==e.bots||total+e.npc!==e.progress)throw Error("사건 진행 수치 오류");
 if(!core.F[e.sponsor]||!validLoss(e,e.contributions.self||0)||!obj(e.credited)||!obj(e.guildContributions))throw Error("사건 세력·길드 기여 오류");
 const credited={};for(const [id,n] of Object.entries(e.credited)){if(!players.has(id)||!int(n,e.contributions[id]||0)||!n)throw Error("사건 평판 기여 오류");credited[id]=0}
 for(const [g,ledger] of Object.entries(e.guildContributions)){if(!core.guildNames[g]||!obj(ledger))throw Error("사건 길드 데이터 오류");for(const [id,n] of Object.entries(ledger)){if(!Object.hasOwn(credited,id)||!int(n,e.credited[id])||!n)throw Error("사건 길드 기여 오류");credited[id]+=n;if(credited[id]>e.credited[id])throw Error("사건 길드 중복 기여 오류")}}
 ids.add(e.id);cities.add(e.city);kinds.add(e.kind)}
 for(const e of s.history){const d=DEFS[e.kind];if(!validId(e.id)||ids.has(e.id)||!d||!core.P[e.city]||typeof e.success!=="boolean"||!epoch(e.startedAt)||!epoch(e.endedAt)||e.endedAt<e.startedAt||e.endedAt>now||e.target!==d.target||!int(e.progress,e.target)||!int(e.npc,e.progress)||!int(e.bots,e.progress)||!int(e.own,e.progress)||e.progress!==e.npc+e.bots+e.own||e.success!==(e.progress===e.target)||typeof e.selfReward!=="string"||e.selfReward.length>160)throw Error("사건 이력 오류");
 if(e.sponsor!==null&&!core.F[e.sponsor]||!validLoss(e,e.own)||!obj(e.guilds)||!int(e.repEarned,12)||e.repEarned&&!e.success)throw Error("완료 사건 평판 데이터 오류");
 let guildPoints=0;for(const [id,g] of Object.entries(e.guilds)){if(!core.guildNames[id]||!obj(g)||!int(g.points,e.progress)||!int(g.members,97)||!g.members||g.members>g.points||typeof g.coordinated!=="boolean"||g.coordinated!==!!(e.success&&g.points>=16&&g.members>=2))throw Error("완료 사건 길드 데이터 오류");guildPoints+=g.points}
 if(guildPoints>e.bots+e.own)throw Error("완료 사건 길드 수치 오류");ids.add(e.id)}
}
const api={DEFS,active,atCity,find,spawn,init,ensure,step,nextBoundary,eligible,help,bot,buy,demand,production,tradeRisk};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostWorldEvents=api;
})(typeof globalThis!=="undefined"?globalThis:this);
