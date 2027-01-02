const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,T=E.clock,I=S.items,Q=S.progress;
const make=(at=new Date(2027,0,2,19,0,0).getTime(),seed="realtime")=>{const w=E.createWorld(seed);E.enableRealtime(w,at);return w};
const hero=w=>S.createSelf(w,"현실모험가","인간","guardian","frostgate");
test("local clock, midnight and daily reset are separate; multiple actions in same date",()=>{
 const now=new Date(2027,0,6,23,58,30).getTime(),w=make(now),p=hero(w);
 S.action(w,"questAccept","daily:hunt");S.action(w,"solo");assert.equal(p.quests,0);assert.throws(()=>S.action(w,"solo"));E.advanceTo(w,now+89*T.SECOND);assert.equal(p.quests,0);
 E.advanceTo(w,now+90*T.SECOND);assert.equal(p.quests,1);assert.equal(w.day,2);assert.equal(Q.status(w,p,Q.QUESTS["daily:hunt"]),"ready");S.action(w,"questClaim","daily:hunt");
 S.action(w,"solo");E.advanceTo(w,w.clock.now+90*T.SECOND);assert.equal(p.quests,2);assert.equal(w.day,2);assert.throws(()=>S.action(w,"questClaim","daily:hunt"));E.validate(w)
});
test("Thursday 06:00 local resets daily and weekly; a midnight alone does not",()=>{
 const now=new Date(2027,0,7,5,58,0).getTime(),w=make(now),p=hero(w);
 S.action(w,"questAccept","daily:hunt");S.action(w,"questAccept","weekly:clear");S.action(w,"questAccept","region:frostgate:1");
 E.advanceTo(w,new Date(2027,0,7,5,59,59).getTime());assert.ok(p.progress.active["daily:hunt"]);assert.ok(p.progress.active["weekly:clear"]);
 E.advanceTo(w,new Date(2027,0,7,6,0,0).getTime());assert.equal(w.day,1);assert.ok(!p.progress.active["daily:hunt"]);assert.ok(!p.progress.active["weekly:clear"]);assert.ok(p.progress.active["region:frostgate:1"]);assert.equal(Q.status(w,p,Q.QUESTS["daily:hunt"]),"available");S.action(w,"questAccept","daily:hunt");E.validate(w)
});
test("queued craft/collect only award at completion; cancellation is safe",()=>{
 const w=make(),p=hero(w);S.action(w,"learn","mining");S.action(w,"learn","smith");S.action(w,"gatherProf","mining");assert.equal(Object.values(p.materials).length,0);
 E.advanceTo(w,w.clock.now+30*T.SECOND);assert.ok(Object.values(p.materials).some(n=>n>0));I.add(p,"copper",10);
 const qty=I.qty(p,"copper");S.action(w,"craft","r1");assert.equal(I.qty(p,"copper"),qty);S.action(w,"cancelActivity");assert.equal(I.qty(p,"copper"),qty);
 S.action(w,"craft","r1");const end=p.pending.endsAt;E.advanceTo(w,end-1);assert.equal(p.crafted,0);E.advanceTo(w,end);assert.equal(p.crafted,1);assert.equal(I.qty(p,"copper"),qty-3);E.validate(w)
});
test("reopening saved mid-activity, catches up once, no duplicate rewards, clock rollback safe",()=>{
 const w=make(),p=hero(w);S.action(w,"solo");E.advanceTo(w,w.clock.now+25*T.SECOND);
 const clone=E.restore(E.serialize(w));const target=w.clock.now+100*T.SECOND;const result=E.advanceTo(clone,target);assert.equal(result.completed,1);assert.equal(S.self(clone).quests,1);const gold=S.self(clone).gold;
 E.advanceTo(clone,target);E.advanceTo(clone,target-T.MINUTE);assert.equal(S.self(clone).gold,gold);assert.equal(clone.clock.now,target);E.advanceTo(w,target);assert.equal(E.serialize(w),E.serialize(clone));
});
test("auction durations use exact elapsed hours; offline bid escrow settlement",()=>{
 const w=make(),p=hero(w),seller=w.social.players[0];seller.online=true;I.add(seller,"iron",10);p.gold=1000;assert.ok(I.list(w,seller,"stack","iron",2,100000,10,12));const lot=w.social.listings.at(-1);S.action(w,"bid",lot.id);assert.equal(p.gold,990);
 assert.equal(lot.expiresAt-w.clock.now,12*T.HOUR);const at=lot.expiresAt;
 let n=E.restore(E.serialize(w));E.advanceTo(n,at-1);assert.ok(n.social.listings.some(l=>l.id===lot.id));assert.equal(I.qty(S.self(n),"iron"),0);E.advanceTo(n,at);assert.ok(!n.social.listings.some(l=>l.id===lot.id));assert.equal(I.qty(S.self(n),"iron"),2);assert.equal(S.self(n).gold,990);E.validate(n)
});
test("player travel and dungeon run use minute deadlines rather than calendar days",()=>{
 const now=new Date(2027,0,2,19,0).getTime(),w=make(now,"timed-party"),p=hero(w);const r=Object.values(w.routes).find(r=>r.a===p.city||r.b===p.city),dest=r.a===p.city?r.b:r.a;S.action(w,"travel",dest);assert.ok(p.travel.endsAt-now<=5*T.MINUTE);
 E.advanceTo(w,p.travel.endsAt+T.MINUTE);assert.equal(p.city,dest);assert.equal(p.travel,null);assert.equal(w.day,1);
 // Make nearby roles available for a real timed group.
 for(const a of w.social.players.filter(x=>x.id!=="self")){a.city=dest;a.home=dest;a.online=true;a.travel=null;a.party=null;a.nextActionAt=w.clock.now+10*T.MINUTE}
 w.social.parties=[];S.action(w,"party");let sawRun=false;
 for(let i=0;i<25&&p.party;i++){E.advanceTo(w,w.clock.now+T.MINUTE);const g=S.partyOf(w,p);if(g?.phase==="run"){sawRun=true;assert.ok(g.endsAt-w.clock.now<=10*T.MINUTE&&g.endsAt-w.clock.now>0);}}
 assert.ok(sawRun);assert.equal(p.party,null);assert.equal(w.day,1);E.validate(w)
});
test("sessions follow local time, hourly market sampling and daily world evolution",()=>{
 const at=new Date(2027,0,2,3,0).getTime(),w=make(at,"daily-pattern"),morning=S.stats(w).online;
 E.advanceTo(w,new Date(2027,0,2,20,0).getTime());const evening=S.stats(w).online;
 assert.ok(evening>morning,JSON.stringify({morning,evening}));assert.equal(w.day,1);assert.ok(w.history.some(h=>h.at));assert.ok(w.social.stats.logins>0&&w.social.stats.logouts>0);
 E.advanceTo(w,new Date(2027,0,3,0,0).getTime());assert.equal(w.day,2);E.validate(w);
});
test("long offline gap is bounded while clock reaches actual target and pending rewards survive",()=>{
 const w=make(),p=hero(w);S.action(w,"solo");const target=w.clock.now+10*T.DAY;const r=E.advanceTo(w,target);
 assert.equal(w.clock.now,target);assert.equal(w.day,11);assert.ok(r.skipped>0);assert.ok(r.minutes<=72*60+1);assert.equal(p.quests,1);assert.ok(w.social.stats.auctionSales>0);E.validate(w)
});
test("legacy save preserves items, gold, quests and remaining listing duration",()=>{
 const w=E.createWorld("v04-to-rt"),p=hero(w);S.action(w,"questAccept","daily:hunt");S.action(w,"solo");S.action(w,"questClaim","daily:hunt");const seller=w.social.players[0];seller.online=true;I.add(seller,"herb",10);assert.ok(I.list(w,seller,"stack","herb",2,90,20,7));S.action(w,"bid",w.social.listings.at(-1).id);
 const old=E.restore(E.serialize(w)),now=new Date(2027,0,2,19,0).getTime();E.enableRealtime(old,now);const q=S.self(old);
 assert.deepEqual(q.gear,p.gear);assert.equal(q.gold,p.gold);assert.ok(q.progress.completed["daily:hunt"]);assert.equal(Q.status(old,q,Q.QUESTS["daily:hunt"]),"claimed");assert.equal(old.social.listings[0].expiresAt,now+7*T.DAY);assert.deepEqual(old.social.listings[0].bid,w.social.listings[0].bid);E.validate(old);
});
