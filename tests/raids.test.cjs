const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,RA=S.raid,B=S.combat,I=S.items,T=E.clock,A=E.allegiances,EQ=I.equipment;
const now=new Date(2027,0,2,19).getTime();
function world(seed="raid-test",at=now){
 const w=E.createWorld(seed);E.enableRealtime(w,at);const p=S.createSelf(w,"공격대 모험가","인간","guardian","frostgate");
 w.social.parties=[];w.social.raids.nextRecruitAt=at+T.DAY;
 for(const q of w.social.players){q.party=null;q.travel=null;q.city="frostgate";q.level=30;q.online=true;q.energy=100;q.nextActionAt=at+T.DAY;for(const k of Object.keys(q.gear))q.gear[k]=I.make(w,q,k,30,4,"시험",{power:65,level:30});}
 return [w,p]
}
function start(w,p,mode="open"){
 S.action(w,"raidCreate","glacier|"+mode);
 const end=w.clock.now+8*T.MINUTE;
 while(RA.groupOf(w,p)?.phase!=="run"&&w.clock.now<end)E.advanceTo(w,w.clock.now+T.MINUTE);
 const g=RA.groupOf(w,p);assert.equal(g?.phase,"run");return g
}
function until(w,condition,max=15*T.MINUTE){const end=w.clock.now+max;while(!condition()&&w.clock.now<end){E.advanceTo(w,w.clock.now+10*T.SECOND)}assert.ok(condition(),"expected raid condition")}
test("raid catalog and separate 2/2/6 roles; old v0.14 saves migrate without changing profiles or inventories",()=>{
 const w=E.createWorld("legacy-raid");E.enableRealtime(w,now);const p=S.createSelf(w,"초보","인간","guardian","frostgate");
 assert.equal(Object.keys(RA.RAIDS).length,2);assert.equal(Object.keys(RA.BOSSES).length,6);assert.equal(Object.keys(RA.LOOT).length,6);assert.deepEqual(RA.CAP,{tank:2,heal:2,damage:6});
 assert.throws(()=>S.action(w,"raidCreate","glacier|open"));const legacy=JSON.parse(E.serialize(w));delete legacy.social.raids;const r=E.restore(legacy);
 assert.deepEqual(r.social.players,legacy.social.players);assert.equal(r.social.raids.groups.length,0);assert.equal(RA.record(r,S.self(r)).tokens,0);
});
test("real recruitment reserves ten guild-prioritized distinct players and blocks concurrent activity",()=>{
 const [w,p]=world("guild-raid");for(const q of w.social.players)q.guild="g1";
 const g=start(w,p,"guild");assert.deepEqual(S.raidCounts(w,g),RA.CAP);assert.equal(g.members.length,10);
 assert.equal(g.guild,"g1");assert.ok(g.members.every(id=>S.get(w,id).guild==="g1"&&S.get(w,id).raid===g.id&&!S.get(w,id).party));
 assert.equal(S.battleFor(w,p),g.battle);assert.throws(()=>S.action(w,"party","normal"));assert.throws(()=>S.action(w,"travel","ironhall"));assert.throws(()=>S.action(w,"talentReset"));assert.throws(()=>S.action(w,"unguild"));
 S.send(w,"party","공격대 준비");assert.ok(w.social.chat.some(m=>m.party===g.id&&m.player==="self"));E.validate(w);
});
test("each boss pays exactly once, continues automatically, guild credit and lockout survive save/restore",()=>{
 const [w,p]=world("raid-win");for(const q of w.social.players)q.guild="g1";
 const g=start(w,p,"guild"),gold=p.gold,points=A.guild(w,"g1").points;
 const restored=E.restore(E.serialize(w));assert.equal(E.serialize(restored),E.serialize(w));
 const stop=w.clock.now+8*T.MINUTE;E.advanceTo(w,stop);E.advanceTo(restored,stop);assert.equal(E.serialize(w),E.serialize(restored));
 const z=RA.record(w,p);assert.equal(z.kills,3);assert.equal(z.clears,1);assert.equal(z.tokens,4);assert.equal(RA.progress(w,p,"glacier"),3);assert.equal(p.gold,gold+105);assert.equal(RA.groupOf(w,p),null);assert.equal(w.social.raids.stats.bossKills,3);assert.equal(w.social.raids.guilds.g1.clears,1);assert.ok(A.guild(w,"g1").points>points);
 assert.throws(()=>S.action(w,"raidCreate","glacier|open"));
 const before=E.serialize(w);E.advanceTo(w,stop);assert.equal(E.serialize(w),before);assert.equal(p.lastBattle.kind,"raid");E.validate(w);
});
test("partial progress survives defeat, retry starts at next boss, only matching lockout may join",()=>{
 const [w,p]=world("raid-partial"),g=start(w,p);
 until(w,()=>RA.progress(w,p,"glacier")===1);
 const gold=p.gold,tokens=RA.record(w,p).tokens;
 for(const a of g.battle.actors){a.attack=0;a.heal=0;a.defense=999}
 until(w,()=>!RA.groupOf(w,p));assert.equal(RA.progress(w,p,"glacier"),1);assert.equal(RA.record(w,p).tokens,tokens);assert.equal(p.gold,gold);assert.equal(w.social.raids.history[0].reason,"defeat");
 p.energy=100;S.action(w,"raidCreate","glacier|open");const retry=RA.groupOf(w,p);assert.equal(retry.index,1);
 const same=S.get(w,g.members[1]),other=w.social.players.find(q=>!g.members.includes(q.id)&&S.role(q)===S.role(same));for(const q of [same,other]){q.online=true;q.energy=100;q.party=null;q.travel=null;q.city="frostgate"}
 assert.equal(S.raidEligible(w,same,retry),true);assert.equal(S.raidEligible(w,other,retry),false);
 S.action(w,"raidLeave");E.validate(w);
});
test("weekly reset releases reserved roster and opens completed boss lockouts",()=>{
 const at=new Date(2027,0,7,5,45).getTime(),[w,p]=world("raid-reset",at);
 const z={tokens:4,kills:3,clears:1,lockouts:{glacier:{week:T.weekKey(at),count:3}},defeated:{"glacier:1":1,"glacier:2":1,"glacier:3":1},collection:{}};
 w.social.raids.records[p.id]=z;assert.equal(RA.progress(w,p,"glacier"),3);assert.throws(()=>S.action(w,"raidCreate","glacier|open"));
 const reset=T.nextReset(at,true);E.advanceTo(w,reset);assert.equal(RA.progress(w,p,"glacier"),0);assert.equal(z.tokens,4);assert.equal(z.kills,3);assert.ok(S.raidCanCreate(w,p,"glacier","open"));E.validate(w);
 // A new active recruiting group may cross the reset only until the exact boundary.
 const [x,q]=world("reset-active",reset-30*T.SECOND);S.action(x,"raidCreate","glacier|open");E.advanceTo(x,reset);
 assert.equal(q.raid,undefined);assert.equal(x.social.raids.history[0].reason,"reset");assert.equal(RA.record(x,q).tokens,0);E.validate(x)
});
test("raid mechanics have actual damage patterns and respect class skills plus player tactic",()=>{
 const [w,p]=world("mechanics"),g=start(w,p),ps=g.members.map(id=>S.get(w,id));
 function battle(id){return B.create({kind:"raid",bossId:id,actors:ps.map(q=>B.fighter(q,I.totalStats(q),S.role(q))),level:30,seed:"patterns",startedAt:0,endsAt:120000})}
 for(const [id,pattern] of [["glacier:1","cleave"],["glacier:2","nova"],["glacier:3","rage"]]){
  const b=battle(id);for(const a of b.actors){a.attack=1;a.defense=999;a.hp=a.maxHp=3000}for(let n=0;n<7;n++)B.step(b);
  const round=b.log[2];assert.equal(round.mechanic,pattern);const hits=round.entries.filter(e=>e.actor==="enemy");assert.equal(hits.length,pattern==="cleave"?2:10);
  if(pattern==="rage")assert.equal(b.log[6].mechanic,"rage");B.valid(b,"raid",g.members)
 }
 const a=battle("glacier:1"),b=battle("glacier:1");B.tactic(b,"self","defend");B.step(a);B.step(b);assert.ok(b.actors[0].taken<a.actors[0].taken||b.actors[0].damage<a.actors[0].damage)
});
test("bound raid gear exchanges, gear sets, no duplicate physical item, cannot list in auction",()=>{
 const [w,p]=world("raid-gear");w.social.raids.records[p.id]={tokens:30,kills:3,clears:1,lockouts:{glacier:{week:T.weekKey(now),count:3}},defeated:{"glacier:1":1,"glacier:2":1,"glacier:3":1},collection:{}};
 const ids=RA.RAIDS.glacier.bosses.map(b=>b.id);
 for(const id of ids){assert.ok(RA.canExchange(w,p,id));S.action(w,"raidExchange",id);assert.ok(!RA.canExchange(w,p,id));const item=p.bag.find(i=>i.raidLoot===id);assert.ok(item);assert.ok(!I.list(w,p,"gear",item.uid,1,90,60,24));S.action(w,"equip",item.uid)}
 assert.equal(RA.record(w,p).tokens,12);assert.equal(EQ.setCounts(p)["raid:glacier"],3);assert.equal(EQ.setBonuses(EQ.setCounts(p)).defense,24);assert.equal(EQ.setBonuses(EQ.setCounts(p)).haste,18);assert.equal(Object.keys(RA.record(w,p).collection).length,3);
 E.validate(w);const r=E.restore(E.serialize(w));assert.equal(EQ.setCounts(S.self(r))["raid:glacier"],3);
 const bad=JSON.parse(E.serialize(w));bad.social.players.find(q=>q.id==="self").gear.neck.raidLoot="bad";assert.throws(()=>E.restore(bad),/공격대 장비/);
});
test("autonomous guild-led recruiting uses real bots and raid snapshots reject malformed membership",()=>{
 const [w,p]=world("auto-raid");for(const q of w.social.players)q.guild="g1";w.social.raids.nextRecruitAt=0;E.advanceTo(w,now+T.MINUTE);
 assert.ok(w.social.raids.groups.some(g=>g.leader!=="self"&&g.guild==="g1"));const g=w.social.raids.groups[0];assert.equal(S.get(w,g.leader).raid,g.id);
 const damaged=JSON.parse(E.serialize(w));damaged.social.raids.groups[0].members.push(g.leader);assert.throws(()=>E.restore(damaged),/공격대/);
 E.validate(w);
});
