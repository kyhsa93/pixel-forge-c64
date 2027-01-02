const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,I=S.items,T=E.clock,W=E.worldEvents;
const now=new Date(2027,0,2,19,0).getTime();
function world(seed="incidents"){
 const w=E.createWorld(seed);E.enableRealtime(w,now);
 // Explicitly isolate a type in tests. Production chooses weighted events.
 w.worldEvents.active=[];w.worldEvents.cooldown={};w.worldEvents.nextSpawn=now+3*T.HOUR;
 return w
}
const hero=(w,city)=>S.createSelf(w,"사건 모험가","인간","guardian",city);
function quiet(w){for(const p of w.social.players.filter(p=>p.id!=="self"))p.nextActionAt=w.clock.now+24*T.HOUR;}
test("seven event kinds, initial dynamic incident and legacy real-clock migration",()=>{
 const w=E.createWorld("v05");E.enableRealtime(w,now);assert.equal(Object.keys(W.DEFS).length,7);assert.equal(W.active(w).length,1);
 const p=hero(w,"frostgate");p.gold=124;const before=JSON.stringify(p.gear);delete w.worldEvents;
 const migrated=E.restore(E.serialize(w));assert.equal(W.active(migrated).length,1);assert.equal(S.self(migrated).gold,124);assert.equal(JSON.stringify(S.self(migrated).gear),before);
 assert.equal(E.serialize(E.restore(E.serialize(migrated))),E.serialize(migrated))
});
test("economic shocks affect real stocks, price, production and trade risk",()=>{
 const w=world(),c=w.cities.ironhall;const old=c.stock.ore,base=c.prices.ore;const e=W.spawn(w,"collapse","ironhall");assert.ok(e);assert.ok(c.stock.ore<old*.7);assert.ok(c.prices.ore>base);assert.equal(W.production(w,c.id,"ore"),.45);assert.equal(W.demand(w,c.id,"ore"),1.35);
 const invasion=W.spawn(w,"invasion","frostgate");assert.ok(invasion);assert.ok(W.tradeRisk(w,"frostgate","whiteharbor")>0);assert.equal(W.spawn(w,"boss","frostgate"),null);assert.ok(W.spawn(w,"plague","lantern"));assert.equal(W.spawn(w,"festival","greenbough"),null);E.validate(w)
});
test("timed quest, travel and energy gates, cancel, exactly one success reward",()=>{
 const w=world(),p=hero(w,"frostgate");const e=W.spawn(w,"ruins","frostgate");quiet(w);const gold=p.gold;
 S.action(w,"eventHelp",e.id);assert.equal(e.progress,0);assert.throws(()=>S.action(w,"eventHelp",e.id));S.action(w,"cancelActivity");assert.equal(e.progress,0);assert.equal(p.gold,gold);
 // Bring the shared goal to one contribution from success, using documented NPC progress.
 e.npc=e.target-8;e.progress=e.npc;S.action(w,"eventHelp",e.id);const endpoint=p.pending.endsAt;
 const n=E.restore(E.serialize(w));E.advanceTo(n,endpoint-1);assert.equal(W.find(n,e.id).progress,e.target-8);E.advanceTo(n,endpoint);assert.equal(W.find(n,e.id),undefined);const record=n.worldEvents.history[0];assert.equal(record.success,true);assert.equal(record.own,8);const q=S.self(n);assert.equal(I.qty(q,"crystal"),2);assert.match(record.selfReward,/고대 수호자의 부적/);assert.ok(q.bag.some(x=>x.label==="고대 수호자의 부적"));const saved=E.serialize(n);E.advanceTo(n,endpoint);assert.equal(E.serialize(n),saved);assert.throws(()=>S.action(n,"eventHelp",e.id));E.validate(n)
});
test("plague affects present residents and their NPC workers actually contribute",()=>{
 const w=world("plague"),e=W.spawn(w,"plague","lantern"),c=w.cities.lantern,old=c.stock.medicine,n=w.npcs.find(p=>p.location==="lantern");quiet(w);
 E.advanceTo(w,now+16*T.MINUTE);assert.ok(n.health<100);assert.ok(e.npc>0);assert.ok(c.stock.medicine<old);E.validate(w)
});
test("autonomous adventurers contribute during clock ticks",()=>{
 const w=world("bot-incident"),e=W.spawn(w,"invasion","frostgate");
 for(const p of w.social.players){p.city="frostgate";p.home="frostgate";p.travel=null;p.party=null;p.energy=100;p.nextActionAt=now;}
 w.social.parties=[];E.advanceTo(w,now+30*T.MINUTE);
 const result=W.find(w,e.id)||w.worldEvents.history.find(x=>x.id===e.id);assert.ok(result.bots>0);assert.equal(result.progress,result.npc+result.bots);E.validate(w)
});
test("festival limited stock and payout move real gold to city",()=>{
 const w=world(),p=hero(w,"larkvale"),e=W.spawn(w,"festival","larkvale"),c=w.cities.larkvale;p.gold=200;let t=c.treasury;
 for(let i=0;i<12;i++)S.action(w,"eventBuy",e.id);assert.equal(p.gold,56);assert.equal(I.qty(p,"crystal"),12);assert.equal(c.treasury,t+144);assert.equal(e.stock,0);assert.throws(()=>S.action(w,"eventBuy",e.id));E.validate(w)
});
test("deadline failure, cooldown and offline replay bounded",()=>{
 const w=world("failure"),p=hero(w,"ironhall"),e=W.spawn(w,"boss","frostgate");quiet(w);assert.throws(()=>S.action(w,"eventHelp",e.id));
 // Isolate the deadline from bot login schedules (login resets nextActionAt).
 for(const bot of w.social.players.filter(x=>x.id!=="self")){bot.schedule={days:4,offset:(5-T.dayKey(now)%7+7)%7};bot.party=null;bot.travel=null;}
 w.social.parties=[];
 // Force no workers or bots at this city during the event.
 for(const n of w.npcs.filter(n=>n.location==="frostgate"))n.location="whiteharbor";
 const end=e.endsAt;E.advanceTo(w,end);const h=w.worldEvents.history.find(x=>x.id===e.id);assert.equal(h.success,false);assert.equal(W.spawn(w,"invasion","frostgate"),null);const restored=E.restore(E.serialize(w));E.advanceTo(restored,end+8*T.DAY);assert.ok(restored.worldEvents.history.length<=60);assert.ok(W.active(restored).length<=3);E.validate(restored)
});
test("invalid incident state is rejected and accelerated copy is isolated",()=>{
 const w=world(),p=hero(w,"frostgate"),e=W.spawn(w,"invasion","frostgate");const saved=E.serialize(w),copy=E.restore(saved);S.action(copy,"eventHelp",e.id);E.advanceTo(copy,now+90*T.SECOND);assert.equal(W.find(w,e.id).progress,0);assert.equal(E.serialize(w),saved);
 const bad=JSON.parse(saved);bad.worldEvents.active[0].progress=999;assert.throws(()=>E.restore(bad),/사건/);
});
