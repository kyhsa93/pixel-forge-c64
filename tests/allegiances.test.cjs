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
test("hostile faction remains available for recovery, but blocks faction-specific festival purchases until neutral",()=>{
 const w=world(),p=hero(w),r=A.person(w,p),c=w.cities.frostgate;const e=W.spawn(w,"festival","frostgate");p.gold=100;r.reputation.silver=-45;
 assert.equal(A.festivalAllowed(w,p,e.city),false);assert.throws(()=>S.action(w,"eventBuy",e.id),/적대적/);assert.equal(e.stock,12);assert.equal(p.gold,100);
 act(w,e);assert.equal(A.rep(w,p,"silver"),-29);assert.equal(A.tier(w,p,"silver"),1);assert.equal(A.festivalAllowed(w,p,e.city),true);const g=p.gold,treasury=c.treasury;S.action(w,"eventBuy",e.id);assert.equal(p.gold,g-12);assert.equal(c.treasury,treasury+12);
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
