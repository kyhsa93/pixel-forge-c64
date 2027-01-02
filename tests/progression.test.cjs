const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,Q=S.progress,I=S.items;
const hero=w=>S.createSelf(w,"빙벽여행자","인간","guardian","frostgate");
const R="region:frostgate:1",R2="region:frostgate:2",D="daily:hunt";
test("30 quests, 12 unique dungeon tables, 36 distinct items and 22 achievements",()=>{
 assert.equal(Q.quests.length,30);assert.equal(Object.keys(Q.DUNGEONS).length,12);assert.equal(Object.keys(Q.LOOT).length,36);assert.equal(Q.ACH.length,22);
 assert.equal(new Set(Object.values(Q.LOOT).map(i=>i.name)).size,36);
 for(const d of Object.values(Q.DUNGEONS)){assert.equal(d.loot.length,3);assert.ok(d.loot.every(id=>Q.LOOT[id].city===d.id));}
});
test("real field hunt updates accepted quests; one-time reward and chain unlock",()=>{
 const w=E.createWorld("quest-hunt"),p=hero(w);
 assert.throws(()=>S.action(w,"questAccept",R2));assert.throws(()=>S.action(w,"questClaim",D));S.action(w,"questAccept",R);S.action(w,"questAccept",D);
 S.action(w,"solo");assert.equal(p.progress.active[R].value,1);assert.equal(Q.status(w,p,Q.QUESTS[D]),"ready");
 const gold=p.gold;S.action(w,"questClaim",D);assert.equal(p.gold,gold+8);assert.throws(()=>S.action(w,"questClaim",D));assert.ok(p.progress.achievements["first-quest"]);S.action(w,"title","first-quest");assert.equal(p.progress.title,"first-quest");
 E.tick(w);assert.equal(Q.status(w,p,Q.QUESTS[D]),"available");assert.equal(p.progress.active[R].value,1);S.action(w,"solo");S.action(w,"questClaim",R);S.action(w,"questAccept",R2);assert.equal(p.progress.active[R2].value,0);assert.throws(()=>S.action(w,"questClaim",R2));S.check(w);
 // Real party success increments the active quest in this city, not all regional quests.
 S.action(w,"party");for(let i=0;i<40&&!p.clears;i++){E.tick(w);if(!p.clears&&!p.party&&!p.travel)S.action(w,"party")}
 assert.ok(p.clears>0);assert.equal(Q.status(w,p,Q.QUESTS[R2]),"ready");S.action(w,"questClaim",R2);assert.ok(p.progress.completed[R2]);S.check(w)
});
test("daily expires and regional objective only counts at its required region; weekly expiry",()=>{
 const w=E.createWorld(),p=hero(w);
 S.action(w,"questAccept",D);S.action(w,"questAccept",R);S.action(w,"questAccept","weekly:clear");Q.event(w,p,"hunt",1,"moonwatch");assert.equal(p.progress.active[R].value,0);assert.equal(p.progress.active[D].value,1);
 E.tick(w);assert.ok(!p.progress.active[D]);assert.throws(()=>S.action(w,"questClaim",D));assert.ok(p.progress.active["weekly:clear"]);E.tick(w,6);assert.ok(!p.progress.active["weekly:clear"]);assert.ok(p.progress.active[R]);S.check(w);
});
test("profession actions and auction settlement count, not fake quest button clicks",()=>{
 const w=E.createWorld(),p=hero(w);S.action(w,"learn","mining");S.action(w,"learn","smith");S.action(w,"questAccept","daily:gather");S.action(w,"gatherProf","mining");assert.ok(p.progress.active["daily:gather"].value>=2);
 E.tick(w);S.action(w,"questAccept","daily:craft");I.add(p,"copper",5);S.action(w,"craft","r1");assert.equal(Q.status(w,p,Q.QUESTS["daily:craft"]),"ready");S.action(w,"questClaim","daily:craft");
 S.action(w,"questAccept","daily:trade");const seller=w.social.players[0];seller.online=true;I.add(seller,"iron",5);assert.ok(I.list(w,seller,"stack","iron",2,10,6,7));assert.equal(p.progress.active["daily:trade"].value,0);S.action(w,"buy",w.social.listings.at(-1).id);assert.equal(Q.status(w,p,Q.QUESTS["daily:trade"]),"ready");S.action(w,"questClaim","daily:trade");S.check(w)
});
test("pity guarantees actual dungeon-specific drop; collection survives sale and salvage",()=>{
 const w=E.createWorld("pity"),p=hero(w);
 p.progress.dungeons.frostgate={normal:5,heroic:0,rareDry:5,epicDry:0,legendDry:0};
 const item=Q.clear(w,p,"frostgate","normal",I);assert.ok(item);assert.ok(Q.DUNGEONS.frostgate.loot.includes(item.unique));assert.notEqual(item.rank,5);assert.ok(p.bag.includes(item));assert.ok(p.progress.collection[item.unique]);
 S.action(w,"salvage",item.uid);assert.ok(p.progress.collection[item.unique]);assert.ok(p.progress.achievements["collect-1"]);
 const r=p.progress.dungeons.frostgate;r.legendDry=29;p.level=30;for(const i of Object.values(p.gear))i.power=60;const leg=Q.clear(w,p,"frostgate","heroic",I);assert.equal(leg.unique,"frostgate:3");assert.equal(leg.rank,5);assert.equal(r.legendDry,0);
 // Buying named item registers it for the buyer without deleting seller's collection.
 assert.ok(I.list(w,p,"gear",leg.uid,1,90,60,7));const buyer=w.social.players[0];buyer.online=true;buyer.gold=1000;assert.ok(I.buy(w,buyer,w.social.listings.at(-1).id));assert.ok(buyer.progress.collection[leg.unique]);assert.ok(p.progress.collection[leg.unique]);S.check(w);
});
test("targeted exchanges require region, seals, clear counts and are limited to missing items",()=>{
 const w=E.createWorld(),p=hero(w);p.progress.seals=100;
 assert.throws(()=>S.action(w,"exchange","frostgate:1"));p.progress.dungeons.frostgate={normal:3,heroic:0,rareDry:0,epicDry:0,legendDry:0};
 S.action(w,"exchange","frostgate:1");assert.equal(p.progress.seals,90);assert.ok(p.progress.collection["frostgate:1"]);assert.throws(()=>S.action(w,"exchange","frostgate:1"));assert.throws(()=>S.action(w,"exchange","ironhall:1"));assert.throws(()=>S.action(w,"exchange","frostgate:3"));S.check(w)
});
test("heroic recruitment is gated by level and power; a real 5-person group can clear",()=>{
 const w=E.createWorld("heroic-real"),p=hero(w);
 assert.throws(()=>S.action(w,"party","heroic"));p.level=30;assert.throws(()=>S.action(w,"party","heroic"));
 for(const q of w.social.players){q.level=30;for(const slot of Object.keys(q.gear))q.gear[slot]=I.make(w,q,slot,30,4,"테스트 장비",{power:65})}S.action(w,"party","heroic");assert.equal(S.partyOf(w,p).difficulty,"heroic");
 for(let i=0;i<70&&!p.progress.dungeons.frostgate?.heroic;i++){E.tick(w);if(!p.party&&!p.travel)S.action(w,"party","heroic")}
 assert.ok(p.progress.dungeons.frostgate?.heroic>0);assert.ok(p.progress.seals>=2);assert.ok(p.progress.achievements["heroic-1"]);S.check(w)
});
test("v0.3 migration preserves inventory, professions, regional economy, party IDs, listing escrow",()=>{
 const w=E.createWorld("migration-v03");hero(w);E.tick(w,30);const old=JSON.parse(E.serialize(w));old.social.version=2;delete old.social.progress;for(const p of old.social.players)delete p.progress;for(const g of old.social.parties)delete g.difficulty;
 const n=E.restore(JSON.stringify(old));assert.equal(n.social.version,3);assert.deepEqual(n.cities,old.cities);assert.deepEqual(n.social.economy,old.social.economy);assert.deepEqual(n.social.listings,old.social.listings);assert.deepEqual(n.social.players.map(({progress,...p})=>p),old.social.players);assert.deepEqual(n.social.parties,old.social.parties.map(g=>({...g,difficulty:"normal"})));S.check(n);
});
test("long-lived world genuinely completes heroic dungeons, legendary drops, quests, and achievements",()=>{
 const w=E.createWorld("progression-sample");for(let i=0;i<3;i++)E.tick(w,365);const a=w.social.progress.stats;assert.ok(a.heroicRuns>100&&a.legendDrops>0&&a.uniqueDrops>200&&a.questClaims>1000&&a.achievementUnlocks>200&&a.exchanges>0);assert.ok(w.social.players.some(p=>p.progress.achievements.legend));S.check(w);
 const clone=E.restore(E.serialize(w));E.tick(w,10);E.tick(clone,10);assert.equal(E.serialize(w),E.serialize(clone));
});
test("invalid progression save is rejected",()=>{
 const w=E.createWorld(),p=hero(w);p.progress.collection.fake={day:1,count:1};assert.throws(()=>E.restore(E.serialize(w)));delete p.progress.collection.fake;p.progress.seals=-5;assert.throws(()=>E.restore(E.serialize(w)));
});
