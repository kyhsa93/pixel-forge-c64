const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,P=S.pvp,I=S.items,T=E.clock,C=S.classes;
const now=new Date(2027,0,2,19).getTime();
function setup(seed="pvp-test",at=now,cls="guardian"){
 const w=E.createWorld(seed);E.enableRealtime(w,at);const p=S.createSelf(w,"경쟁 모험가","인간",cls,"frostgate");
 w.social.parties=[];w.social.raids.nextRecruitAt=at+7*T.DAY;w.social.pvp.nextRecruitAt=at+7*T.DAY;
 for(const q of w.social.players){q.party=null;q.travel=null;q.city="frostgate";q.level=30;q.online=true;q.energy=100;q.nextActionAt=at+7*T.DAY;for(const k of Object.keys(q.gear))q.gear[k]=I.make(w,q,k,30,3,"시험",{power:45,level:30})}
 return [w,p]
}
const until=(w,fn,max=4*T.MINUTE)=>{const end=w.clock.now+max;while(!fn()&&w.clock.now<end)E.advanceTo(w,Math.min(end,w.clock.now+6*T.SECOND));assert.ok(fn())};
function start(w,p,mode){S.action(w,"pvpQueue",mode);until(w,()=>P.matchOf(w,p),2*T.MINUTE);return P.matchOf(w,p)}
const outcome=z=>z.wins+z.losses+z.draws;
test("v0.15 migration adds empty PvP state without changing players, equipment or raid history",()=>{
 const [w,p]=setup();const old=JSON.parse(E.serialize(w));delete old.social.pvp;const n=E.restore(old);assert.deepEqual(n.social.players,old.social.players);assert.deepEqual(n.social.raids,old.social.raids);assert.equal(n.social.pvp.season,P.season(n));assert.equal(P.record(n,S.self(n)).arena.rating,1000);assert.equal(n.social.pvp.matches.length,0)
});
test("local duel validates distance, level, online and reservations, is not rated or rewarded",()=>{
 const [w,p]=setup(),q=w.social.players[0],gold=p.gold,gear=JSON.stringify(p.gear),bag=JSON.stringify(p.bag),materials=JSON.stringify(p.materials),xp=p.mastery;
 q.level=20;assert.throws(()=>S.action(w,"pvpDuel",q.id));q.level=30;q.city="ironhall";assert.throws(()=>S.action(w,"pvpDuel",q.id));q.city=p.city;q.online=false;assert.throws(()=>S.action(w,"pvpDuel",q.id));q.online=true;
 assert.ok(S.pvpCanDuel(w,p,q));S.action(w,"pvpDuel",q.id);const m=P.matchOf(w,p);assert.equal(m.battle.actors.length,2);assert.equal(q.pvp,p.pvp);
 for(const [act,arg] of [["solo"],["travel","ironhall"],["party","normal"],["raidCreate","glacier|open"],["talentReset"],["enchant","weapon"],["pvpQueue","arena"]])assert.throws(()=>S.action(w,act,arg));
 S.action(w,"pvpSkill","shieldbreak");S.action(w,"pvpTactic","defend");E.advanceTo(w,P.nextRound(m.battle));assert.ok(m.battle.log[0].casts.some(c=>c.actor==="self"&&c.skill==="shieldbreak"));E.validate(w);
 until(w,()=>!p.pvp);assert.equal(outcome(P.record(w,p).duel),1);assert.equal(P.record(w,p).arena.rating,1000);assert.equal(p.gold,gold);assert.equal(JSON.stringify(p.gear),gear);assert.equal(JSON.stringify(p.bag),bag);assert.equal(JSON.stringify(p.materials),materials);assert.equal(p.mastery,xp);assert.equal(p.city,"frostgate");E.validate(w)
});
test("3v3 arena matchmaking real same-bracket bots, role balance and rating only once after replay",()=>{
 const [w,p]=setup("arena");p.level=25;for(const [i,q] of w.social.players.entries())if(q.id!=="self")q.level=i%4===0?30:25;
 const m=start(w,p,"arena");assert.equal(m.battle.actors.length,6);assert.ok(m.battle.actors.every(a=>a.level===25));for(const t of P.TEAMS)assert.equal(m.battle.actors.filter(a=>a.team===t).length,3);
 assert.equal(new Set(m.battle.actors.map(a=>a.id)).size,6);
 const snapshot=E.serialize(w),copy=E.restore(snapshot);assert.equal(E.serialize(copy),snapshot);
 const end=m.battle.endsAt;E.advanceTo(w,end);E.advanceTo(copy,end);assert.equal(E.serialize(w),E.serialize(copy));assert.equal(outcome(P.record(w,p).arena),1);
 const h=w.social.pvp.personal[0];assert.equal(h.mode,"arena");assert.equal(Object.keys(h.changes).length,6);assert.equal(Object.values(h.changes).reduce((x,y)=>x+y,0),0);assert.equal(P.record(w,p).arena.rating,1000+h.changes.self);assert.equal(P.record(w,p).battleground.rating,1000);
 const before=E.serialize(w);E.advanceTo(w,end);assert.equal(E.serialize(w),before);E.validate(w)
});
test("5v5 battleground objectives change actual score, movement and delayed respawn, skill effects stay local",()=>{
 const [w,p]=setup("bg");const m=start(w,p,"battleground"),b=m.battle,a=b.actors.find(a=>a.id==="self");assert.equal(b.actors.length,10);
 const target=Object.keys(P.POINTS).find(k=>k!==a.point);S.action(w,"pvpObjective",target);assert.equal(a.intent,target);
 E.advanceTo(w,P.nextRound(b));assert.equal(a.point,target);assert.ok(b.log[0].moves.some(x=>x.id==="self"&&x.to===target));assert.ok(b.score.red+b.score.blue>0);
 const victim=b.actors.find(x=>x.team==="blue");victim.hp=0;victim.respawnAt=b.round+2;
 E.advanceTo(w,P.nextRound(b));assert.equal(victim.hp,0);E.advanceTo(w,P.nextRound(b));assert.ok(b.log.at(-1).entries.some(e=>e.actor===victim.id&&e.type==="respawn"));
 const log=b.log.flatMap(l=>l.entries);for(const e of log.filter(e=>e.type==="heal"))assert.equal(b.actors.find(a=>a.id===e.actor).team,b.actors.find(a=>a.id===e.target).team);
 E.validate(w);until(w,()=>!p.pvp);assert.equal(outcome(P.record(w,p).battleground),1);assert.equal(P.record(w,p).arena.rating,1000);assert.ok(w.social.pvp.personal[0].score.red+w.social.pvp.personal[0].score.blue>0)
});
test("queue timeout/cancel do not affect rating, match abandonment forfeits",()=>{
 const [w,p]=setup("queue");p.level=19;assert.throws(()=>S.action(w,"pvpQueue","arena"));p.level=30;
 for(const q of w.social.players)if(q.id!=="self")q.level=10;
 S.action(w,"pvpQueue","arena");assert.equal(p.pvp,"queue");assert.throws(()=>S.action(w,"rest"));S.action(w,"pvpLeave");assert.equal(p.pvp,undefined);
 S.action(w,"pvpQueue","arena");E.advanceTo(w,w.social.pvp.queue.deadlineAt);assert.equal(p.pvp,undefined);assert.equal(outcome(P.record(w,p).arena),0);
 for(const q of w.social.players)if(q.id!=="self"){q.level=30;q.online=true;q.party=null;q.travel=null}
 w.social.parties=[];const m=start(w,p,"arena");S.action(w,"pvpLeave");assert.equal(P.record(w,p).arena.losses,1);assert.ok(P.record(w,p).arena.rating<1000);assert.equal(w.social.pvp.personal[0].reason,"forfeit");assert.ok(m.battle.actors.every(a=>!S.get(w,a.id).pvp));E.validate(w)
});
test("four-week local season resets rating, preserves lifetime and archive, clears active queue/matches without rating",()=>{
 const probe=E.createWorld("probe");E.enableRealtime(probe,now);const reset=P.nextSeason(probe),[w,p]=setup("season",reset-30*T.SECOND);
 const a={rating:1230,peak:1300,wins:7,losses:3,draws:1,lifetime:{wins:9,losses:5,draws:1}};
 w.social.pvp.records[p.id]={duel:{wins:1,losses:1,draws:0},arena:a,battleground:{rating:1000,peak:1000,wins:0,losses:0,draws:0,lifetime:{wins:0,losses:0,draws:0}}};
 const q=w.social.players[0];S.action(w,"pvpDuel",q.id);assert.equal(P.matchOf(w,p).season,P.season(w));E.advanceTo(w,reset);assert.equal(p.pvp,undefined);assert.equal(P.record(w,p).arena.rating,1000);assert.equal(P.record(w,p).arena.wins,0);assert.equal(P.record(w,p).arena.lifetime.wins,9);assert.equal(P.record(w,p).duel.wins,1);assert.equal(w.social.pvp.archives[0].top.arena[0].rating,1230);assert.equal(w.social.pvp.personal[0].reason,"reset");E.validate(w)
});
test("NPCs independently match; invalid match actor/team and rating records are rejected",()=>{
 const [w,p]=setup("auto-pvp");w.social.pvp.nextRecruitAt=0;E.advanceTo(w,now+T.MINUTE);assert.ok(w.social.pvp.matches.length>0);const m=w.social.pvp.matches[0];assert.ok(m.battle.actors.every(a=>a.id!=="self"&&S.get(w,a.id).pvp===m.id));E.validate(w);
 const malformed=JSON.parse(E.serialize(w));malformed.social.pvp.matches[0].battle.actors[0].team="bad";assert.throws(()=>E.restore(malformed),/PvP/);
 const bad=JSON.parse(E.serialize(w));bad.social.pvp.records.self={duel:{wins:0,losses:0,draws:0},arena:{rating:-1},battleground:{}};assert.throws(()=>E.restore(bad),/PvP/);
});
