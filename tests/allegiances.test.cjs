const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),T=E.clock,W=E.worldEvents,A=E.allegiances,S=E.social,I=S.items;
const now=new Date(2027,0,2,19).getTime();
function world(at=now,seed="guild-rep"){
 const w=E.createWorld(seed);E.enableRealtime(w,at);
 w.worldEvents.active=[];w.worldEvents.cooldown={};w.worldEvents.nextSpawn=at+3*T.HOUR;
 for(const p of w.social.players){p.nextActionAt=at+T.DAY;p.party=null;p.travel=null}
 w.social.parties=[];return w
}
const hero=(w,city="frostgate")=>S.createSelf(w,"길드모험가","인간","guardian",city);
function act(w,e){S.action(w,"eventHelp",e.id);E.advanceTo(w,w.clock.now+90*T.SECOND)}
function botAssist(w,e,p,n=8){ // direct fixture: a previously completed contribution, keeping all ledgers in sync
 e.progress+=n;e.bots+=n;e.contributions[p.id]=(e.contributions[p.id]||0)+n;A.record(w,p,e,n)
}
test("world event actually credits faction, guild and personal contribution only on completion",()=>{
 const w=world(),p=hero(w),e=W.spawn(w,"invasion","frostgate");S.action(w,"guild","g1");
 S.action(w,"eventHelp",e.id);assert.equal(A.rep(w,p,"silver"),0);S.action(w,"cancelActivity");assert.equal(A.guild(w,"g1").points,0);
 act(w,e);assert.equal(A.rep(w,p,"silver"),16);assert.equal(A.rep(w,p,"ember"),0);assert.equal(A.guild(w,"g1").points,8);assert.equal(A.member(w,p).seals,2);assert.equal(A.member(w,p).weeklyPoints,8);assert.equal(e.guildContributions.g1.self,8);E.validate(w)
});
test("guild switch preserves attribution and teamwork adds contribution only with local guild ally",()=>{
 const w=world(),p=hero(w),e=W.spawn(w,"ruins","frostgate");S.action(w,"guild","g1");act(w,e);S.action(w,"guild","g2");
 const b=w.social.players[0];b.guild="g2";b.city=e.city;b.online=true;botAssist(w,e,b);assert.equal(A.teamwork(w,p,e),2);act(w,e);
 assert.equal(e.guildContributions.g1.self,8);assert.equal(e.guildContributions.g2.self,10);assert.equal(A.member(w,p,"g1").points,8);assert.equal(A.member(w,p,"g2").points,10);assert.equal(A.rep(w,p,"silver"),36);E.validate(w)
});
test("coordinated event success grants guild bonus and personal faction bonus once, sponsor stable after capture",()=>{
 const w=world(),p=hero(w),e=W.spawn(w,"boss","frostgate");S.action(w,"guild","g1");const b=w.social.players[0];b.guild="g1";b.city=e.city;b.online=true;botAssist(w,e,b);
 // 10-point local teamwork response meets final target after the city changes hands.
 e.npc=e.target-e.bots-10;e.progress=e.npc+e.bots;w.cities[e.city].owner="ember";act(w,e);
 assert.equal(A.rep(w,p,"silver"),32);assert.equal(A.rep(w,p,"ember"),0);assert.equal(A.guild(w,"g1").wins,1);assert.equal(A.guild(w,"g1").points,38);assert.equal(A.member(w,p).seals,5);assert.equal(w.worldEvents.history[0].guilds.g1.coordinated,true);assert.equal(w.worldEvents.history[0].repEarned,12);
 const saved=E.serialize(w);const copy=E.restore(saved);E.advanceTo(copy,copy.clock.now);assert.equal(E.serialize(copy),saved);E.validate(copy)
});
test("weekly guild reward requires personal and team progress and cannot be claimed twice by switching guilds",()=>{
 const w=world(),p=hero(w);S.action(w,"guild","g1");assert.throws(()=>S.action(w,"guildWeekly"));
 for(const id of ["g1","g2"]){const g=A.guild(w,id),m=A.member(w,p,id);g.points=120;g.weeklyPoints=100;g.events=1;g.wins=1;g.weeklyWins=1;m.points=16;m.weeklyPoints=16}
 assert.ok(A.weeklyReady(w,p));S.action(w,"guildWeekly");assert.equal(A.member(w,p).seals,6);S.action(w,"guild","g2");assert.equal(A.weeklyReady(w,p),false);assert.throws(()=>S.action(w,"guildWeekly"));E.validate(w)
});
test("weekly reset is Thursday 06:00 and does not reset lifetime reputation or guild progress",()=>{
 const date=new Date(2027,0,7,5,59,0).getTime(),w=world(date),p=hero(w);S.action(w,"guild","g1");const a=A.guild(w,"g1"),m=A.member(w,p),r=A.person(w,p);a.points=120;a.weeklyPoints=100;a.events=1;a.wins=1;a.weeklyWins=1;m.points=16;m.weeklyPoints=16;r.reputation.silver=60;S.action(w,"guildWeekly");
 E.advanceTo(w,date+60*T.SECOND-1);assert.equal(a.weeklyPoints,100);E.advanceTo(w,date+60*T.SECOND);assert.equal(a.weeklyPoints,0);assert.equal(a.weeklyWins,0);assert.equal(m.weeklyPoints,0);assert.equal(a.points,120);assert.equal(m.points,16);assert.equal(A.rep(w,p,"silver"),60);assert.equal(m.seals,6);E.validate(w)
});
test("guild equipment reward enforces level, personal contribution, seals, capacity and one-time purchase",()=>{
 const w=world(),p=hero(w);S.action(w,"guild","g1");assert.throws(()=>S.action(w,"guildReward","oath"));
 const g=A.guild(w,"g1"),m=A.member(w,p);g.points=120;m.points=16;m.seals=10;assert.equal(A.level(w,"g1"),2);assert.ok(A.guildCanBuy(w,p,"oath"));S.action(w,"guildReward","oath");
 assert.equal(m.seals,2);assert.ok(p.bag.some(i=>i.label==="서리의 등불 서약의 인장"));assert.throws(()=>S.action(w,"guildReward","oath"));S.action(w,"guild","g2");assert.throws(()=>S.action(w,"guildReward","oath"));E.validate(w)
});
test("reputation vendor requires local faction, tier and gold; festival discount transfers real gold",()=>{
 const w=world(),p=hero(w),r=A.person(w,p),c=w.cities.frostgate,e=W.spawn(w,"festival","frostgate");p.gold=150;r.reputation.silver=120;assert.equal(A.tier(w,p,"silver"),2);assert.equal(A.festivalPrice(w,p,e.city),10);
 const start=c.treasury;S.action(w,"eventBuy",e.id);assert.equal(p.gold,140);assert.equal(c.treasury,start+10);
 assert.throws(()=>S.action(w,"repReward","ember:badge"));S.action(w,"repReward","silver:signet");assert.equal(p.gold,95);assert.equal(c.treasury,start+55);assert.ok(p.bag.some(i=>i.label==="은빛 맹약 명예의 인장"));assert.throws(()=>S.action(w,"repReward","silver:signet"));E.validate(w)
});
test("old v0.6 active incident migration preserves progress without retroactive reputation or guild data",()=>{
 const w=world(),p=hero(w),e=W.spawn(w,"invasion","frostgate");S.action(w,"guild","g1");act(w,e);const old=JSON.parse(E.serialize(w));delete old.allegiances;old.worldEvents.version=1;for(const a of old.worldEvents.active){delete a.sponsor;delete a.credited;delete a.guildContributions}
 const migrated=E.restore(old),q=S.self(migrated),a=W.find(migrated,e.id);assert.equal(a.progress,8);assert.equal(A.rep(migrated,q,"silver"),0);assert.deepEqual(a.credited,{});act(migrated,a);assert.equal(A.rep(migrated,q,"silver"),16);assert.equal(A.guild(migrated,"g1").points,8);assert.equal(a.progress,16);E.validate(migrated)
});
test("invalid double attribution rejected, independent accelerated copy and bounded offline growth",()=>{
 const w=world(),p=hero(w),e=W.spawn(w,"invasion","frostgate");S.action(w,"guild","g1");act(w,e);const save=E.serialize(w),bad=JSON.parse(save);bad.worldEvents.active[0].guildContributions.g2={self:8};assert.throws(()=>E.restore(bad),/중복/);const clone=E.restore(save);E.advanceTo(clone,clone.clock.now+8*T.DAY);assert.equal(E.serialize(w),save);E.validate(clone)
});
test("four signed reputation tiers, exact boundary values and existing reward requirements",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);assert.deepEqual(A.REP_NAMES,["적대적","중립","우호","동맹"]);assert.equal(A.tier(w,p,"silver"),1);
 for(const [points,t] of [[-1000,0],[-40,0],[-39,1],[0,1],[39,1],[40,2],[119,2],[120,2],[549,2],[550,3],[1000,3]]){r.reputation.silver=points;assert.equal(A.tier(w,p,"silver"),t);E.validate(w)}
 p.gold=1000;r.reputation.silver=40;assert.ok(A.repCanBuy(w,p,"silver","badge"));assert.equal(A.repCanBuy(w,p,"silver","signet"),false);r.reputation.silver=120;assert.ok(A.repCanBuy(w,p,"silver","signet"));assert.equal(A.repCanBuy(w,p,"silver","charm"),false);r.reputation.silver=550;assert.ok(A.repCanBuy(w,p,"silver","charm"));
 assert.equal(A.discount(w,p,"silver"),4);r.reputation.silver=-40;assert.equal(A.repCanBuy(w,p,"silver","badge"),false);assert.equal(A.discount(w,p,"silver"),0)
});
test("military event support penalizes only the snapshotted opposing factions after actual completion",()=>{
 const w=world(),p=hero(w),d=w.diplomacy[E.routeId("silver","grave")];d.score=-55;d.status="war";
 for(const f of ["ember","vale"]){const q=w.diplomacy[E.routeId("silver",f)];q.score=20;q.status="peace"}
 const e=W.spawn(w,"conflict","frostgate");assert.deepEqual(e.opponents,["grave"]);const r=A.person(w,p);r.reputation.grave=-35;
 S.action(w,"eventHelp",e.id);assert.equal(A.rep(w,p,"grave"),-35);S.action(w,"cancelActivity");assert.equal(A.rep(w,p,"grave"),-35);
 d.score=30;d.status="peace";act(w,e);
 assert.equal(A.rep(w,p,"silver"),16);assert.equal(A.rep(w,p,"grave"),-43);assert.equal(A.tier(w,p,"grave"),0);assert.equal(A.rep(w,p,"ember"),0);assert.equal(A.rep(w,p,"vale"),0);assert.equal(e.repLoss.grave,8);
 const restored=E.restore(E.serialize(w));assert.equal(A.rep(restored,S.self(restored),"grave"),-43);assert.deepEqual(W.find(restored,e.id).repLoss,{grave:8});
 e.npc=e.target-e.progress-1;e.progress=e.target-1;act(w,e);assert.equal(w.worldEvents.history[0].repLoss.grave,9);assert.equal(A.rep(w,p,"grave"),-44);assert.equal(A.rep(w,p,"silver"),30);E.validate(w)
});
test("hostile faction blocks special purchases but still allows event participation and amnesty",()=>{
 const w=world(),p=hero(w),r=A.person(w,p),c=w.cities.frostgate;const e=W.spawn(w,"festival","frostgate");p.gold=100;r.reputation.silver=-45;
 assert.equal(A.festivalAllowed(w,p,e.city),false);assert.throws(()=>S.action(w,"eventBuy",e.id),/적대적/);assert.equal(e.stock,12);assert.equal(p.gold,100);
 act(w,e);assert.equal(A.rep(w,p,"silver"),-29);assert.throws(()=>S.action(w,"amnesty","silver"));assert.equal(A.tier(w,p,"silver"),1);assert.equal(A.festivalAllowed(w,p,e.city),true);const g=p.gold,treasury=c.treasury;S.action(w,"eventBuy",e.id);assert.equal(p.gold,g-12);assert.equal(c.treasury,treasury+12);
});
test("positive and negative caps use actual deltas; nonmilitary assistance never harms rivals",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);r.reputation.silver=999;r.reputation.grave=-998;const d=w.diplomacy[E.routeId("silver","grave")];d.status="war";d.score=-55;
 const e=W.spawn(w,"conflict","frostgate");act(w,e);assert.equal(A.rep(w,p,"silver"),1000);assert.equal(A.rep(w,p,"grave"),-1000);assert.equal(e.repLoss.grave,2);
 r.reputation.grave=-20;const a=W.spawn(w,"plague","mistcross");p.city="mistcross";act(w,a);assert.equal(A.rep(w,p,"grave"),-4);assert.equal(A.rep(w,p,"silver"),1000);assert.deepEqual(a.repLoss,{});
});
test("v0.8 positive scores, old purchases and active incident progress migrate without retroactive penalty",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);r.reputation.silver=120;p.gold=1000;S.action(w,"repReward","silver:badge");const d=w.diplomacy[E.routeId("silver","grave")];d.status="war";d.score=-55;const e=W.spawn(w,"conflict","frostgate");act(w,e);
 const old=JSON.parse(E.serialize(w));old.allegiances.version=1;old.allegiances.players.self.reputation.grave=0;old.worldEvents.version=2;for(const x of old.worldEvents.active){delete x.opponents;delete x.repLoss}
 const copy=E.restore(old),q=S.self(copy),active=W.find(copy,e.id);assert.equal(A.rep(copy,q,"silver"),136);assert.equal(A.rep(copy,q,"grave"),0);assert.equal(A.tier(copy,q,"silver"),2);assert.deepEqual(A.person(copy,q).rewards.silver,["badge"]);assert.equal(active.progress,8);assert.deepEqual(active.repLoss,{});assert.equal(A.repCanBuy(copy,q,"silver","badge"),false);
 act(copy,active);assert.equal(A.rep(copy,q,"grave"),-8);assert.equal(active.repLoss.grave,8);E.validate(copy);
 const bad=JSON.parse(E.serialize(copy));bad.allegiances.players.self.reputation.grave=-1001;assert.throws(()=>E.restore(bad),/평판/);
 const badHistory=JSON.parse(E.serialize(copy));badHistory.worldEvents.active[0].repLoss.ember=1;assert.throws(()=>E.restore(badHistory),/기여/);
});


test("hostile arrival starts one fight per entered city, logs actual guard and preserves travel route",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);r.reputation.vale=-60;
 for(const d of Object.values(w.diplomacy)){d.score=20;d.status="peace"}
 S.action(w,"travel","larkvale");assert.equal(p.travel.to,"greenbough");const end=p.travel.endsAt;
 E.advanceTo(w,end);const patrol=A.patrol(w,p);assert.equal(p.city,"greenbough");assert.equal(p.travel.to,"larkvale");assert.equal(patrol.attacks,1);assert.equal(patrol.combat.playerHp,100);assert.equal(patrol.combat.guardHp,75);assert.equal(p.energy,100);
 const guard=w.npcs.find(n=>n.alive&&!n.travel&&n.location===p.city&&n.faction===w.cities[p.city].owner&&n.job==="guard");
 assert.ok(guard);assert.match(patrol.combat.attacker,new RegExp(guard.name));assert.ok(guard.history.some(h=>h.text.includes(p.nick)));
 E.advanceTo(w,p.travel.endsAt);assert.equal(p.city,"larkvale");assert.equal(p.travel,null);assert.equal(patrol.attacks,2);assert.equal(p.energy,100);assert.equal(patrol.combat.city,"larkvale");assert.equal(patrol.lastCombat.city,"greenbough");
 E.advanceTo(w,w.clock.now+4*T.MINUTE);assert.equal(patrol.attacks,2);assert.equal(p.energy,100);assert.equal(patrol.combat,null);assert.ok(patrol.lastCombat.result);assert.equal(patrol.retreats,0);assert.equal(p.city,"larkvale");
 S.action(w,"solo");E.advanceTo(w,w.clock.now+90*T.SECOND);assert.equal(p.quests,1);assert.equal(patrol.attacks,2);
 S.action(w,"retreat");assert.equal(p.city,"frostgate");assert.equal(patrol.retreats,1);E.validate(w);
 const copy=E.restore(E.serialize(w));assert.deepEqual(A.patrol(copy,S.self(copy)),patrol)
});
test("guard first strike uses combat HP and not stamina; armor and city army do not change damage",()=>{
 for(const [army,defense,energy] of [[0,0,100],[75,100,100],[75,100,5]]){
  const w=world(),p=hero(w);A.person(w,p).reputation.vale=-100;w.cities.greenbough.army=army;p.gear.armor.stats.defense=defense;
  for(const d of Object.values(w.diplomacy)){d.score=20;d.status="peace"}
  p.energy=energy;S.action(w,"travel","greenbough");E.advanceTo(w,p.travel.endsAt);
  const b=A.combat(w,p);assert.ok(b);assert.equal(b.playerHp,100);assert.equal(p.energy,energy);assert.equal(p.city,"greenbough");assert.equal(A.patrol(w,p).retreats,0);
  E.advanceTo(w,b.nextRoundAt);assert.equal(b.round,1);assert.equal(b.playerHp,82);assert.equal(b.log[0].taken,18);assert.ok(b.guardHp<75);assert.equal(p.energy,energy);
  E.advanceTo(w,w.clock.now+2*T.MINUTE);assert.equal(p.energy,Math.min(100,energy+2));assert.equal(p.city,"greenbough");assert.equal(A.patrol(w,p).attacks,1);assert.equal(A.combat(w,p),null);
 }
});
test("territory change does not interrupt an ongoing personal action or event contribution",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);r.reputation.ember=-100;
 p.energy=25;const gold=p.gold,quests=p.quests;S.action(w,"solo");w.cities[p.city].owner="ember";
 E.advanceTo(w,now+T.MINUTE);assert.ok(p.pending);assert.equal(p.gold,gold);assert.equal(A.patrol(w,p).attacks,0);
 E.advanceTo(w,now+90*T.SECOND);assert.equal(p.pending,null);assert.ok(p.gold>gold);assert.equal(p.quests,quests+1);assert.equal(p.city,"frostgate");assert.equal(A.patrol(w,p).retreats,0);
 p.energy=50;const e=W.spawn(w,"plague",p.city);act(w,e);assert.ok(e.contributions.self>0);assert.equal(A.patrol(w,p).attacks,0);E.validate(w)
});
test("a dungeon party continues recruitment and runs after reputation becomes hostile",()=>{
 const w=world(),p=hero(w);for(const b of w.social.players){b.city=p.city;b.online=true;b.energy=100;b.nextActionAt=now+T.DAY}
 S.action(w,"party");const g=S.partyOf(w,p);assert.ok(g);A.person(w,p).reputation.silver=-100;
 for(let i=0;i<6&&g.phase!=="run";i++){E.advanceTo(w,w.clock.now+T.MINUTE);assert.equal(p.party,g.id)}
 assert.equal(g.phase,"run");const failed=w.social.stats.failed;E.advanceTo(w,g.endsAt-T.MINUTE);assert.equal(p.party,g.id);assert.equal(w.social.stats.failed,failed);assert.equal(A.patrol(w,p).attacks,0);
 E.advanceTo(w,g.endsAt);assert.equal(p.party,null);E.validate(w)
});
test("all-hostile stay never triggers attacks or evacuation; free hourly amnesty remains capped at neutral",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);for(const f of A.FACTIONS)r.reputation[f]=-150;
 p.energy=10;E.advanceTo(w,now+T.MINUTE);assert.equal(p.city,"frostgate");assert.equal(p.energy,11);assert.equal(r.patrol.retreats,0);assert.equal(r.patrol.attacks,0);
 assert.throws(()=>S.action(w,"retreat"),/안전한 도시/);S.action(w,"amnesty","silver");assert.equal(A.rep(w,p,"silver"),-50);assert.throws(()=>S.action(w,"amnesty","silver"),/1시간/);
 E.advanceTo(w,now+64*T.MINUTE);S.action(w,"amnesty","silver");assert.equal(A.rep(w,p,"silver"),-39);assert.equal(A.hostile(w,p),false);assert.throws(()=>S.action(w,"amnesty","silver"));E.validate(w)
});
test("virtual adventurers auto-fight one local guard encounter without forced retreat",()=>{
 const w=world(),b=w.social.players.find(p=>p.city==="frostgate"&&p.online);assert.ok(b);A.person(w,b).reputation.vale=-100;b.energy=10;
 b.travel={from:b.city,to:"greenbough",total:4,remaining:1,path:[],endsAt:now+T.MINUTE};
 E.advanceTo(w,now+T.MINUTE);assert.equal(A.patrol(w,b).attacks,1);assert.ok(A.combat(w,b));assert.equal(b.energy,10);assert.equal(A.patrol(w,b).retreats,0);assert.equal(b.city,"greenbough");
 E.advanceTo(w,now+2*T.MINUTE);assert.equal(A.patrol(w,b).attacks,1);assert.equal(b.city,"greenbough");assert.equal(A.patrol(w,b).retreats,0);assert.ok(A.patrol(w,b).lastCombat.result);E.validate(w)
});
test("friendly and allied benefits reduce travel time, paid rest prices, and increase recovery and field XP",()=>{
 const start=world(),p=hero(start);for(const d of Object.values(start.diplomacy)){d.score=20;d.status="peace"}
 const copies=[0,40,550].map(n=>{const w=E.restore(E.serialize(start)),q=S.self(w);A.person(w,q).reputation.silver=n;return [w,q]});
 const travel=copies.map(([w,q])=>{S.action(w,"travel","whiteharbor");return q.travel.total});assert.deepEqual(travel,[3,2,1]);
 const rest=[0,40,550].map(n=>{const w=E.restore(E.serialize(start)),q=S.self(w);A.person(w,q).reputation.silver=n;q.energy=20;const g=q.gold,c=w.cities[q.city],t=c.treasury;S.action(w,"rest");E.advanceTo(w,now+T.MINUTE);assert.ok(Math.abs((g-q.gold)-(c.treasury-t))<.011);return [g-q.gold,q.energy]});
 assert.ok(rest[0][0]>rest[1][0]&&rest[1][0]>rest[2][0]);assert.deepEqual(rest.map(x=>x[1]),[71,79,87]);
 const hunt=[0,40,550].map(n=>{const w=E.restore(E.serialize(start)),q=S.self(w);A.person(w,q).reputation.silver=n;S.action(w,"solo");E.advanceTo(w,now+90*T.SECOND);return q.xp});assert.equal(hunt[1],Math.round(hunt[0]*1.1));assert.equal(hunt[2],Math.round(hunt[0]*1.2));
});
test("local event support increases actual reward by reputation without creating extra gold",()=>{
 const start=world();hero(start);
 const result=[0,40,550].map(n=>{const w=E.restore(E.serialize(start)),p=S.self(w),c=w.cities[p.city],e=W.spawn(w,"plague",p.city);A.person(w,p).reputation.silver=n;const gold=p.gold,t=c.treasury;act(w,e);assert.equal(p.gold-gold,Math.round((t-c.treasury)*100)/100);return p.gold-gold});
 assert.deepEqual(result,[3,4,5]);
 assert.deepEqual([1,2,3].map(t=>A.PERKS[t].dungeon),[0,3,7])
});
test("v0.9 signed reputation migration preserves records and initializes patrol safely",()=>{
 const w=world(),p=hero(w);A.person(w,p).reputation.grave=-50;A.person(w,p).reputation.silver=550;const old=JSON.parse(E.serialize(w));old.allegiances.version=2;for(const r of Object.values(old.allegiances.players))delete r.patrol;
 const copy=E.restore(old),q=S.self(copy);assert.equal(copy.allegiances.version,4);assert.equal(A.rep(copy,q,"grave"),-50);assert.equal(A.rep(copy,q,"silver"),550);assert.equal(A.patrol(copy,q).attacks,0);E.validate(copy);
 const bad=JSON.parse(E.serialize(copy));bad.allegiances.players.self.patrol.nextAttackAt=now+T.DAY;assert.throws(()=>E.restore(bad),/경비/)
});

test("v0.10 saved patrol cooldown and attack history do not trigger any automatic stay damage after upgrade",()=>{
 const w=world(),p=hero(w),r=A.person(w,p);r.reputation.silver=-100;p.energy=12;r.patrol.nextAttackAt=now+T.MINUTE;r.patrol.attacks=3;r.patrol.retreats=2;r.patrol.lastAttack={city:p.city,at:now,damage:22,attacker:"지역 경비대"};
 const prior=JSON.parse(E.serialize(w));prior.allegiances.version=3;for(const a of Object.values(prior.allegiances.players)){delete a.patrol.combat;delete a.patrol.lastCombat}const copy=E.restore(prior),q=S.self(copy);assert.equal(copy.allegiances.version,4);E.advanceTo(copy,now+8*T.MINUTE);assert.equal(q.city,"frostgate");assert.equal(q.energy,20);assert.equal(A.patrol(copy,q).attacks,3);assert.equal(A.patrol(copy,q).retreats,2);assert.equal(A.patrol(copy,q).lastAttack.damage,22);E.validate(copy)
});

test("arrival attack leaves an assembling dungeon party intact",()=>{
 const w=world(),p=hero(w),city="greenbough";A.person(w,p).reputation.vale=-100;
 for(const d of Object.values(w.diplomacy)){d.score=20;d.status="peace"}
 const leader=w.social.players.find(b=>b.city===city&&S.role(b)==="heal"&&b.online);assert.ok(leader);
 const g={id:"party"+(++w.social.partySeq),city,dungeon:S.DUNGEONS[city],difficulty:"normal",leader:leader.id,members:[leader.id],phase:"recruit",created:w.day,deadline:w.day+7,remaining:0,level:leader.level,createdAt:now,deadlineAt:now+5*T.MINUTE};w.social.parties.push(g);leader.party=g.id;
 S.action(w,"join",g.id);assert.equal(p.party,g.id);assert.equal(p.travel.to,city);
 E.advanceTo(w,p.travel.endsAt);assert.equal(p.city,city);assert.equal(A.patrol(w,p).attacks,1);assert.equal(A.patrol(w,p).retreats,0);assert.equal(p.party,g.id);assert.ok(g.members.includes(p.id));assert.ok(A.combat(w,p));E.advanceTo(w,w.clock.now+30*T.SECOND);assert.equal(p.party,g.id);assert.ok(g.members.includes(p.id));E.validate(w)
});


function enterHostile(w,p){A.person(w,p).reputation.vale=-100;for(const d of Object.values(w.diplomacy)){d.score=20;d.status="peace"}S.action(w,"travel","greenbough");E.advanceTo(w,p.travel.endsAt);return A.combat(w,p)}
test("attack, defense, and leave are actual timed combat actions, not stamina effects",()=>{
 const w=world(),p=hero(w),gold=p.gold,experience=p.xp,b=enterHostile(w,p);assert.ok(b);
 S.action(w,"combatTactic","defend");E.advanceTo(w,b.nextRoundAt-1);assert.equal(b.round,0);E.advanceTo(w,b.nextRoundAt);assert.equal(b.log[0].taken,8);assert.equal(b.log[0].hit,Math.ceil(b.strike*.65));
 S.action(w,"combatTactic","attack");E.advanceTo(w,b.nextRoundAt);assert.equal(b.log[1].taken,18);assert.equal(b.log[1].hit,Math.min(75-b.log[0].hit,b.strike));
 S.action(w,"combatLeave");assert.equal(A.combat(w,p),null);assert.equal(A.patrol(w,p).lastCombat.result,"leave");assert.equal(p.city,"greenbough");assert.equal(p.energy,100);assert.equal(p.gold,gold);assert.equal(p.xp,experience);assert.throws(()=>S.action(w,"combatLeave"));E.validate(w)
});
test("combat can finish in victory or defeat but cannot force retreat, lose energy, or give farmable rewards",()=>{
 for(const [strong,result] of [[true,"win"],[false,"loss"]]){
  const w=world(),p=hero(w);for(const i of Object.values(p.gear)){i.stats.attack=strong?500:0;i.stats.magic=strong?500:0}
  const before={gold:p.gold,xp:p.xp,bag:p.bag.length},b=enterHostile(w,p);
  E.advanceTo(w,w.clock.now+48*T.SECOND);const end=A.patrol(w,p).lastCombat;assert.equal(A.combat(w,p),null);assert.equal(end.result,result);assert.equal(p.city,"greenbough");assert.equal(A.patrol(w,p).retreats,0);assert.equal(p.energy,100);assert.deepEqual({gold:p.gold,xp:p.xp,bag:p.bag.length},before);
  if(strong)assert.equal(end.guardHp,0);else assert.equal(end.playerHp,0)
 }
});
test("ongoing combat restores exactly, runs to completion offline, and validates battle history",()=>{
 const w=world(),p=hero(w),b=enterHostile(w,p);S.action(w,"combatTactic","defend");E.advanceTo(w,b.nextRoundAt);
 const saved=E.serialize(w),copy=E.restore(saved),q=S.self(copy);assert.deepEqual(A.combat(copy,q),A.combat(w,p));const target=w.clock.now+2*T.MINUTE;
 E.advanceTo(w,target);E.advanceTo(copy,target);assert.equal(E.serialize(copy),E.serialize(w));assert.ok(A.patrol(copy,q).lastCombat.result);
 const bad=JSON.parse(saved);bad.allegiances.players.self.patrol.combat.playerHp=99;assert.throws(()=>E.restore(bad),/전투 저장/);
});
test("a queued personal action completes while the guard fight runs, with no forced movement",()=>{
 const w=world(),p=hero(w),b=enterHostile(w,p);S.action(w,"solo");const end=p.pending.endsAt;E.advanceTo(w,w.clock.now+24*T.SECOND);assert.ok(p.pending);assert.equal(p.pending.endsAt,end);
 E.advanceTo(w,end);assert.equal(p.pending,null);assert.equal(p.quests,1);assert.equal(p.city,b.city);assert.ok(A.patrol(w,p).lastCombat.result);E.validate(w)
});
