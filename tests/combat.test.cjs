const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,B=S.combat,I=S.items,T=E.clock;
const at=new Date(2027,0,2,19).getTime();
function world(seed="common-combat"){const w=E.createWorld(seed);E.enableRealtime(w,at);const p=S.createSelf(w,"전투 모험가","인간","guardian","frostgate");return [w,p]}
const fighter=(id,role,stats={})=>B.fighter({id,nick:id,level:18,classId:role==="heal"?"cleric":"guardian"},{attack:220,magic:220,defense:140,stamina:125,crit:30,...stats},role);
const make=(actors,kind="dungeon")=>B.create({kind,actors,level:18,name:"시험 적",seed:"test-round",startedAt:0,endsAt:90000});

test("shared strike, tank threat, healer and role damage genuinely affect battle",()=>{
 const b=make([fighter("tank","tank"),fighter("heal","heal"),fighter("d1","damage"),fighter("d2","damage"),fighter("d3","damage")]);
 B.step(b);assert.equal(b.log[0].entries.at(-1).target,"tank");
 B.advance(b);assert.ok(b.actors[1].healing>0);assert.ok(b.actors[2].damage>b.actors[0].damage);assert.ok(b.actors[0].taken>0);
 B.valid(b,"dungeon",b.actors.map(a=>a.id));assert.ok(b.result);
});
test("actual equipment stats, attack/defense tactic and legacy guard policy",()=>{
 const weak=make([fighter("self","damage",{attack:20,defense:0,stamina:0})],"hunt"),
 strong=make([fighter("self","damage",{attack:550,defense:600,stamina:450})],"hunt");
 // A tougher enemy should expose the actual difference between poor and strong gear.
 weak.enemy.hp=weak.enemy.maxHp=480;strong.enemy.hp=strong.enemy.maxHp=480;
 B.advance(weak);B.advance(strong);assert.notEqual(weak.result,"win");assert.equal(strong.result,"win");
 const a=make([fighter("self","damage")],"hunt"),d=JSON.parse(JSON.stringify(a));B.tactic(d,"self","defend");B.step(a);B.step(d);
 assert.ok(d.actors[0].taken<a.actors[0].taken);assert.ok(d.actors[0].damage<a.actors[0].damage);
 assert.deepEqual(B.guardRound(100,75,15,false,18,8),{playerHp:82,enemyHp:60,taken:18,hit:15});
 assert.deepEqual(B.guardRound(100,75,15,true,18,8),{playerHp:92,enemyHp:65,taken:8,hit:10});
});
test("hunt displays live rounds, preserves replay and only pays once at original deadline",()=>{
 const [w,p]=world(),gold=p.gold;S.action(w,"solo");const end=p.pending.endsAt;
 E.advanceTo(w,at+12*T.SECOND);assert.equal(p.pending.battle.round,2);assert.ok(p.pending.battle.enemy.hp<p.pending.battle.enemy.maxHp);assert.equal(p.gold,gold);
 S.action(w,"battleTactic","defend");assert.equal(p.pending.battle.actors[0].tactic,"defend");
 S.action(w,"battleTactic","attack");
 const saved=E.restore(E.serialize(w));E.advanceTo(w,end);E.advanceTo(saved,end);
 assert.equal(E.serialize(w),E.serialize(saved));assert.equal(p.lastBattle.result,"win");assert.ok(p.gold>gold);const after=p.gold;E.advanceTo(w,end);assert.equal(p.gold,after);
});
test("weakened hunt fails without XP, quests or item rewards; cancel cannot settle",()=>{
 const [w,p]=world("weak-hunt");p.level=30;p.classId="mage";
 for(const i of Object.values(p.gear))for(const k of Object.keys(i.stats))i.stats[k]=0;
 const snapshot={gold:p.gold,mastery:p.mastery,quests:p.quests,items:p.bag.length};S.action(w,"solo");S.action(w,"battleTactic","defend");E.advanceTo(w,p.pending.endsAt);
 assert.notEqual(p.lastBattle.result,"win");assert.deepEqual({gold:p.gold,mastery:p.mastery,quests:p.quests,items:p.bag.length},snapshot);
 p.energy=100;S.action(w,"solo");E.advanceTo(w,w.clock.now+6*T.SECOND);S.action(w,"cancelActivity");E.advanceTo(w,w.clock.now+90*T.SECOND);assert.equal(p.quests,snapshot.quests);assert.equal(p.gold,snapshot.gold);
});
test("legacy active hunt restores deterministically and retains original deadline",()=>{
 const [w,p]=world("legacy-combat");S.action(w,"solo");E.advanceTo(w,at+12*T.SECOND);const raw=JSON.parse(E.serialize(w));delete raw.social.players.find(q=>q.id==="self").pending.battle;
 const a=E.restore(raw),b=E.restore(raw),ap=S.self(a);assert.equal(ap.pending.endsAt,p.pending.endsAt);assert.equal(ap.pending.battle.round,2);E.advanceTo(a,p.pending.endsAt);E.advanceTo(b,p.pending.endsAt);assert.equal(E.serialize(a),E.serialize(b));
 const corrupt=JSON.parse(E.serialize(w));corrupt.social.players.find(q=>q.id==="self").pending.battle.enemy.hp=-1;assert.throws(()=>E.restore(corrupt),/전투/);
});
test("timed dungeon snapshot uses five real members and pays from the combat result only",()=>{
 const [w,p]=world("group-battle");
 for(const q of w.social.players){q.city=p.city;q.travel=null;q.party=null;q.online=true;q.nextActionAt=at+T.DAY;q.energy=100;q.level=18;for(const slot of Object.keys(q.gear))q.gear[slot]=I.make(w,q,slot,18,3,"테스트 장비",{power:40})}
 w.social.parties=[];S.action(w,"party");const g=S.partyOf(w,p);
 for(let i=0;i<7&&g.phase!=="run";i++)E.advanceTo(w,w.clock.now+T.MINUTE);
 assert.equal(g.phase,"run");assert.equal(g.battle.actors.length,5);assert.equal(g.battle.enemy.name,S.progress.DUNGEONS[g.city].boss);const old=p.clears;
 E.advanceTo(w,w.clock.now+Math.ceil((g.endsAt-w.clock.now)/3));assert.ok(g.battle.round>0);assert.equal(p.clears,old);
 const restored=E.restore(E.serialize(w));E.advanceTo(w,g.endsAt);E.advanceTo(restored,g.endsAt);assert.equal(E.serialize(w),E.serialize(restored));assert.equal(p.party,null);assert.equal(p.clears,old+Number(p.lastBattle.result==="win"));assert.equal(p.lastBattle.result,"win");
});
