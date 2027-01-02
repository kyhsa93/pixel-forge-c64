/* Real-time, persistent ten-person raids. Party/travel and combat use existing engines. */
(function(root){
"use strict";
const RD=typeof module!=="undefined"&&module.exports?require("./raid-data"):root.FrostRaidData;
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const I=typeof module!=="undefined"&&module.exports?require("./items"):root.FrostItems;
const B=typeof module!=="undefined"&&module.exports?require("./combat"):root.FrostCombat;
const R=typeof module!=="undefined"&&module.exports?require("./relationships"):root.FrostRelationships;
const CAP={tank:2,heal:2,damage:6},MAX_GROUPS=3,RECRUIT=12*T.MINUTE,GATHER=20*T.MINUTE,ROUND=10*T.SECOND;
const own=(o,k)=>Object.hasOwn(o,k),week=w=>T.weekKey(w.clock.now),state=w=>w.social.raids;
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const fresh=()=>({tokens:0,kills:0,clears:0,lockouts:{},defeated:{},collection:{}});
function ensure(w){if(state(w)===undefined)w.social.raids={version:1,seq:0,groups:[],records:{},history:[],guilds:{},stats:{bossKills:0,clears:0,failed:0},nextRecruitAt:0};return state(w)}
const record=(w,p)=>state(w)?.records[p.id]||fresh();
const write=(w,p)=>state(w).records[p.id]??=fresh();
const progress=(w,p,id)=>w.clock&&record(w,p).lockouts[id]?.week===week(w)?record(w,p).lockouts[id].count:0;
const groupOf=(w,p)=>p?.raid?state(w)?.groups.find(g=>g.id===p.raid)||null:null;
const counts=(w,g,ops)=>g.members.reduce((a,id)=>{a[ops.role(ops.get(w,id))]++;return a},{tank:0,heal:0,damage:0});
function ready(w,p,r,core,ops){
 if(!w.clock||!p||!r||!p.online||p.level!==30||I.power(p)<r.power||p.energy<25||T.busy(p)||progress(w,p,r.id)>=r.bosses.length||core.allegiances.hostile(w,p,r.city)||core.allegiances.combat(w,p))return null;
 const steps=ops.path(w,p.city,r.city,core,p);return steps&&steps.length<=4?steps:null;
}
function canCreate(w,p,id,mode,core,ops){return !!(w.clock&&own(RD.RAIDS,id)&&["open","guild"].includes(mode)&&!(mode==="guild"&&!p?.guild)&&state(w).groups.length<MAX_GROUPS&&ready(w,p,RD.RAIDS[id],core,ops)!==null)}
function eligible(w,p,g,core,ops){
 if(!w.clock||!p||!g||g.phase!=="recruit"||g.week!==week(w)||w.clock.now>=g.deadlineAt||progress(w,p,g.raid)!==g.index||counts(w,g,ops)[ops.role(p)]>=CAP[ops.role(p)])return false;
 return ready(w,p,RD.RAIDS[g.raid],core,ops)!==null;
}
function reserve(w,p,g,steps,core,ops){
 p.raid=g.id;p.goal="공격대 공략";p.activity="공격대 집결";g.members.push(p.id);if(steps.length)ops.beginTrip(w,p,steps,core);
 ops.history(w,p,RD.RAIDS[g.raid].name+" 공격대 참가");
}
function create(w,p,id,mode,core,ops){
 if(!canCreate(w,p,id,mode,core,ops))throw Error("공격대 입장 조건(현실 시간·레벨·전투력·기력·이동 경로·주간 귀속)을 확인하세요.");
 const s=state(w),r=RD.RAIDS[id],g={id:"raid"+(++s.seq),raid:id,city:r.city,week:week(w),guild:mode==="guild"?p.guild:null,leader:p.id,members:[],phase:"recruit",index:progress(w,p,id),startIndex:progress(w,p,id),createdAt:w.clock.now,deadlineAt:w.clock.now+RECRUIT};
 s.groups.push(g);reserve(w,p,g,ready(w,p,r,core,ops),core,ops);
 ops.chat(w,p,g.guild?"guild":"world",r.name+" 공격대 모집 · 방어 2 / 치유 2 / 공격 6",{party:g.id,city:r.city});return g;
}
function join(w,p,g,core,ops){
 if(!eligible(w,p,g,core,ops))throw Error("공격대 역할·장비·이동 경로·귀속 조건이 맞지 않습니다.");
 reserve(w,p,g,ready(w,p,RD.RAIDS[g.raid],core,ops),core,ops);
 if(g.members.length===10){g.phase="gather";g.deadlineAt=w.clock.now+GATHER;ops.chat(w,ops.get(w,g.leader),"party","10명 모집 완료! 입구로 집결합니다.",{party:g.id})}
}
function startBoss(w,g,ops){
 const r=RD.RAIDS[g.raid],boss=r.bosses[g.index],ps=g.members.map(id=>ops.get(w,id)),start=w.clock.now;
 g.phase="run";g.deadlineAt=start+boss.rounds*ROUND;
 g.battle=B.create({kind:"raid",bossId:boss.id,actors:ps.map(p=>ops.combatActor(w,p)),level:30,name:boss.name,seed:w.seed+"|"+g.id+"|"+boss.id+"|"+g.week,startedAt:start,endsAt:g.deadlineAt,cooperation:R.teamwork(w,ps)});
 for(const p of ps)p.activity=r.name+" · "+boss.name+" 공략";
 ops.chat(w,ops.get(w,g.leader),"party",boss.name+" 전투 시작! "+RD.PATTERNS[boss.pattern].name+" 주의.",{party:g.id});
}
const hasLoot=(p,id)=>[...Object.values(p.gear),...p.bag,...p.mail].some(i=>i.raidLoot===id);
function grant(w,p,id,ops){
 const d=RD.LOOT[id];if(hasLoot(p,id)||!I.canReceive(w,p))return false;
 const it=I.make(w,p,d.slot,30,d.rank,"공격대 전리품",{type:"공용",label:d.name,level:30,power:d.power});it.raidLoot=id;
 if(!I.receive(w,p,it))return false;
 write(w,p).collection[id]=true;ops.history(w,p,d.name+" 획득");return true
}
function guildCredit(w,g,ps,core,final){
 const s=state(w),groups={};for(const p of ps)if(p.guild)(groups[p.guild]??=[]).push(p);
 for(const [id,mates] of Object.entries(groups)){
  if(mates.length<5)continue;
  const gs=s.guilds[id]??={bossKills:0,clears:0};gs.bossKills++;if(final)gs.clears++;
  core.allegiances.raidCredit(w,mates,final?10:6);
 }
}
function reward(w,g,core,ops){
 const r=RD.RAIDS[g.raid],b=r.bosses[g.index],d=RD.LOOT[b.id],ps=g.members.map(id=>ops.get(w,id)),last=g.index===r.bosses.length-1;
 for(const p of ps){
  const z=write(w,p);
  if(progress(w,p,r.id)!==g.index)throw Error("공격대 중복 보상 방지 오류");
  z.lockouts[r.id]={week:g.week,count:g.index+1};z.defeated[b.id]=(z.defeated[b.id]||0)+1;z.kills++;z.tokens++;
  p.gold=Math.round((p.gold+25+(g.index+1)*5)*100)/100;ops.xp(w,p,90);p.energy=Math.max(0,p.energy-5);
  const dropped=!hasLoot(p,b.id)&&hash(w.seed+"|"+g.week+"|"+b.id+"|"+p.id)%100<d.chance&&grant(w,p,b.id,ops);
  if(last){z.clears++;z.tokens++}
  if(p.id==="self"){p.lastBattle=g.battle;ops.chat(w,p,"system",b.name+" 처치 · 공격대 인장 "+(last?2:1)+"개"+(dropped?" · "+d.name:""))}
  ops.history(w,p,b.name+" 처치 · 주간 귀속 "+(g.index+1)+"/3");
 }
 state(w).stats.bossKills++;guildCredit(w,g,ps,core,last);R.dungeon(w,ps,true,b.name);
 ops.chat(w,ops.get(w,g.leader),"party",b.name+" 처치! "+(last?"공략 완료.":"다음 우두머리로 이동합니다."),{party:g.id});
 g.index++;
}
function finish(w,g,reason,core,ops){
 const s=state(w),r=RD.RAIDS[g.raid],ps=g.members.map(id=>ops.get(w,id)),success=reason==="clear";
 if(success)s.stats.clears++;else s.stats.failed++;
 if(!success&&g.battle?.result)for(const p of ps)if(p.id==="self")p.lastBattle=g.battle;
 if(!success&&g.phase==="run"&&reason==="defeat"){R.dungeon(w,ps,false,r.name);for(const p of ps)p.energy=Math.max(0,p.energy-3)}
 for(const p of ps){delete p.raid;p.activity=p.travel?"이동 중":success?"공격대 완료":"공격대 해산";ops.history(w,p,r.name+" · "+(success?"공략 완료":"공략 종료")+" ("+g.index+"/3)")}
 s.history.unshift({id:g.id,raid:g.raid,week:g.week,guild:g.guild,members:[...g.members],from:g.startIndex,count:g.index,reason,endedAt:w.clock.now});s.history=s.history.slice(0,40);s.groups=s.groups.filter(a=>a.id!==g.id);
 ops.chat(w,ops.get(w,g.leader),"world",r.name+(success?" 공략 완료!":" 공격대 종료 · 진행도 "+g.index+"/3 보존"),{city:r.city});
}
function leave(w,p,core,ops){
 const g=groupOf(w,p);if(!g)throw Error("참가 중인 공격대가 없습니다.");
 if(g.phase!=="recruit"||g.leader===p.id)finish(w,g,"leave",core,ops);
 else{g.members=g.members.filter(id=>id!==p.id);delete p.raid;p.activity=p.travel?"이동 중":"대기 중"}
 return "공격대에서 나왔습니다. 완료한 우두머리 귀속은 유지됩니다."
}
function advance(w,core,ops){
 if(!w.clock)return 0;let n=0;
 for(const g of [...state(w).groups]){
  if(g.week!==week(w)){finish(w,g,"reset",core,ops);continue}
  if(g.phase!=="run"){if(w.clock.now>=g.deadlineAt)finish(w,g,"deadline",core,ops);continue}n+=B.advance(g.battle,w.clock.now);if(!g.battle.result)continue;
  if(g.battle.result!=="win"){finish(w,g,"defeat",core,ops);continue}
  reward(w,g,core,ops);
  if(g.index===RD.RAIDS[g.raid].bosses.length)finish(w,g,"clear",core,ops);else startBoss(w,g,ops);
 }return n
}
function nextAt(w){return w.clock?Math.min(Infinity,...state(w).groups.map(g=>g.phase==="run"?B.nextAt(g.battle):g.deadlineAt)):Infinity}
function recruit(w,core,ops){
 const s=state(w);if(w.clock.now<s.nextRecruitAt||s.groups.length>=MAX_GROUPS)return;
 s.nextRecruitAt=w.clock.now+30*T.MINUTE;
 // Prefer a guild-led real group when enough currently available players can fill all roles.
 for(const r of Object.values(RD.RAIDS).reverse()){
  const ps=w.social.players.filter(p=>p.id!=="self"&&ready(w,p,r,core,ops)!==null);
  if(ps.length<10)continue;
  const leaders=ps.filter(p=>ops.role(p)==="tank"&&p.guild).sort((a,b)=>Number(b.style==="던전 중시")-Number(a.style==="던전 중시")||a.id.localeCompare(b.id));
  for(const p of leaders){const pool=ps.filter(q=>progress(w,q,r.id)===progress(w,p,r.id));if(Object.entries(CAP).every(([role,n])=>pool.filter(q=>ops.role(q)===role).length>=n)){create(w,p,r.id,"guild",core,ops);return}}
 }
}
function tick(w,core,ops){
 if(!w.clock)return;
 const s=state(w);
 for(const g of [...s.groups]){
  if(g.week!==week(w)){finish(w,g,"reset",core,ops);continue}
  if(g.phase==="run")continue;
  if(w.clock.now>=g.deadlineAt){finish(w,g,"deadline",core,ops);continue}
  const r=RD.RAIDS[g.raid],leader=ops.get(w,g.leader);
  if(g.phase==="recruit"){
   const candidates=w.social.players.filter(p=>p.id!=="self"&&eligible(w,p,g,core,ops)).sort((a,b)=>(g.guild?Number(b.guild===g.guild)-Number(a.guild===g.guild):0)||R.partyPreference(w,b,g)-R.partyPreference(w,a,g)||Number(b.city===g.city)-Number(a.city===g.city)||a.id.localeCompare(b.id));
   let n=0;for(const p of candidates){if(n>=3||g.phase!=="recruit")break;if(eligible(w,p,g,core,ops)){join(w,p,g,core,ops);n++}}
  }
  if(g.phase==="gather"){
   const ps=g.members.map(id=>ops.get(w,id));
   for(const p of ps)if(!p.travel&&p.city!==r.city){const route=ops.path(w,p.city,r.city,core,p);if(route?.length)ops.beginTrip(w,p,route,core)}
   if(ps.every(p=>!p.travel&&p.city===r.city&&!core.allegiances.hostile(w,p,r.city)&&!core.allegiances.combat(w,p)))startBoss(w,g,ops);
  }
 }
 recruit(w,core,ops);
}
function canExchange(w,p,id){const d=own(RD.LOOT,id)&&RD.LOOT[id],z=p&&record(w,p);return !!(d&&z&&!T.busy(p)&&z.defeated[id]&&!hasLoot(p,id)&&z.tokens>=d.cost&&I.canReceive(w,p))}
function exchange(w,p,id,ops){if(!canExchange(w,p,id))throw Error("처치 이력, 미수집 장비, 인장 및 가방 공간을 확인하세요.");if(!grant(w,p,id,ops))throw Error("장비 수령 공간이 없습니다.");write(w,p).tokens-=RD.LOOT[id].cost;return RD.LOOT[id].name+" 교환 완료"}
function check(w,ops){
 const s=state(w),int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max,obj=x=>x&&typeof x==="object"&&!Array.isArray(x),ids=new Set(w.social.players.map(p=>p.id));
 if(!s||s.version!==1||!int(s.seq)||!int(s.nextRecruitAt,8e15)||!Array.isArray(s.groups)||s.groups.length>MAX_GROUPS||!Array.isArray(s.history)||s.history.length>40||!obj(s.records)||!obj(s.guilds)||!obj(s.stats)||["bossKills","clears","failed"].some(k=>!int(s.stats[k])))throw Error("공격대 저장 데이터 오류");
 for(const [id,z] of Object.entries(s.records)){
  if(!ids.has(id)||!z||!int(z.tokens)||!int(z.kills)||!int(z.clears)||!obj(z.lockouts)||!obj(z.defeated)||!obj(z.collection)||Object.entries(z.lockouts).some(([k,l])=>!own(RD.RAIDS,k)||!l||!Number.isSafeInteger(l.week)||!int(l.count,3)||l.count===0||w.clock&&l.week>week(w))||Object.entries(z.defeated).some(([k,n])=>!own(RD.LOOT,k)||!int(n)||!n)||Object.entries(z.collection).some(([k,v])=>!own(RD.LOOT,k)||v!==true||!z.defeated[k])||Object.values(z.defeated).reduce((a,b)=>a+b,0)!==z.kills||z.clears!==Object.entries(z.defeated).filter(([k])=>k.endsWith(":3")).reduce((a,[,n])=>a+n,0))throw Error("공격대 귀속/수집 데이터 오류");
 }
 const groupIds=new Set(),reserved=new Set();
 for(const g of s.groups){
  const r=RD.RAIDS[g?.raid];
  if(!w.clock||!r||!/^raid\d+$/.test(g.id)||Number(g.id.slice(4))>s.seq||groupIds.has(g.id)||g.city!==r.city||g.week!==week(w)||!["recruit","gather","run"].includes(g.phase)||!int(g.index,2)||!int(g.startIndex,g.index)||!int(g.createdAt,w.clock.now)||!int(g.deadlineAt,8e15)||g.deadlineAt<=w.clock.now||g.guild!==null&&!w.social.guildStats[g.guild]||!Array.isArray(g.members)||g.members.length<1||g.members.length>10||!g.members.includes(g.leader)||g.phase==="recruit"&&g.members.length===10||g.phase!=="recruit"&&g.members.length!==10)throw Error("공격대 그룹 저장 오류");
  groupIds.add(g.id);
  for(const id of g.members){const p=ops.get(w,id);if(!p||p.raid!==g.id||p.party||p.pending||reserved.has(id)||p.level!==30||progress(w,p,g.raid)!==g.index||g.phase==="run"&&(p.travel||p.city!==r.city))throw Error("공격대 참가자 오류");reserved.add(id)}
  if(Object.entries(counts(w,g,ops)).some(([k,n])=>n>CAP[k]))throw Error("공격대 역할 오류");
  if(g.phase==="run"){if(!g.battle||g.battle.bossId!==r.bosses[g.index].id||g.battle.result||g.battle.startedAt>w.clock.now||g.battle.endsAt!==g.deadlineAt||g.battle.endsAt-g.battle.startedAt!==r.bosses[g.index].rounds*ROUND)throw Error("공격대 교전 시간 오류");B.valid(g.battle,"raid",g.members)}else if(g.battle!==undefined)throw Error("공격대 교전 상태 오류");
 }
 for(const p of w.social.players)if(p.raid!==undefined&&(!p.raid||!reserved.has(p.id)))throw Error("공격대 연결 오류");
 for(const h of s.history){if(!h||!/^raid\d+$/.test(h.id)||Number(h.id.slice(4))>s.seq||groupIds.has(h.id)||!own(RD.RAIDS,h.raid)||!Number.isSafeInteger(h.week)||!int(h.count,3)||!int(h.from,h.count)||!["clear","leave","reset","deadline","defeat"].includes(h.reason)||h.reason==="clear"&&h.count!==3||!int(h.endedAt,w.clock?.now??0)||!Array.isArray(h.members)||h.members.length<1||h.members.length>10||new Set(h.members).size!==h.members.length||h.members.some(id=>!ids.has(id))||h.guild!==null&&!w.social.guildStats[h.guild])throw Error("공격대 기록 오류");groupIds.add(h.id)}
 for(const [id,g] of Object.entries(s.guilds))if(!w.social.guildStats[id]||!int(g?.bossKills)||!int(g?.clears,g.bossKills))throw Error("길드 공격대 기록 오류");
 return s
}
const api={...RD,CAP,ensure,record,progress,groupOf,counts,canCreate,eligible,create,join,leave,advance,nextAt,tick,canExchange,hasLoot,exchange,check};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostRaids=api;
})(typeof globalThis!=="undefined"?globalThis:this);
