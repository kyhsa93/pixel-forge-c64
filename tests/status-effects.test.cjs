const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../src/engine'),S=E.social,B=S.combat,P=S.pvp;
const stats={attack:160,magic:160,defense:120,stamina:120,crit:15};
const actor=(id,classId)=>B.fighter({id,nick:id,level:30,classId,talents:{}},stats,S.CLASS[classId].role);
function battle(actors,kind='hunt'){const b=B.create({kind,actors,level:30,name:'연습 대상',seed:'status-test',startedAt:0,endsAt:90000});b.enemy.hp=b.enemy.maxHp=10000;return b}
test('periodic damage snapshots hit, ticks for two rounds, does not stack with itself, and survives reload',()=>{
 const a=actor('self','shadow'),b=battle([a]);B.queue(b,a.id,'shadebolt');B.step(b);
 const effect=b.status.effects[0],hit=b.log[0].entries.find(e=>e.skill==='shadebolt');assert.equal(effect.type,'dot');assert.equal(effect.power,Math.max(1,Math.round(hit.amount*.15)));assert.equal(effect.until,3);
 const copy=JSON.parse(JSON.stringify(b));B.valid(copy,'hunt',['self']);
 a.resource=copy.actors[0].resource=100;B.queue(b,a.id,'siphon');B.queue(copy,a.id,'siphon');B.step(b);B.step(copy);assert.deepEqual(b,copy);assert.equal(b.log[1].entries.find(e=>e.effect==='dot').amount,effect.power);
 a.resource=100;B.queue(b,a.id,'twilight');B.step(b);assert.equal(b.log[2].entries.find(e=>e.effect==='dot').amount,effect.power);assert.equal(b.status.effects.filter(e=>e.type==='dot').length,0);B.valid(b,'hunt',['self']);
 const refreshed=battle([actor('self','shadow')]);const x=refreshed.actors[0];refreshed.round=1;B.statusApply(refreshed,x,refreshed.enemy,B.ability(x,'shadebolt'),'dot',5,[]);refreshed.round=2;const events=[];B.statusApply(refreshed,x,refreshed.enemy,B.ability(x,'shadebolt'),'dot',8,events);assert.equal(refreshed.status.effects.length,1);assert.equal(refreshed.status.effects[0].until,4);assert.equal(events[0].refresh,true);
});
test('periodic healing and two-round protection are real, with validated source and duration',()=>{
 const healer=actor('self','cleric'),tank=actor('tank','guardian'),b=battle([healer,tank],'dungeon');tank.hp=Math.floor(tank.maxHp*.3);B.queue(b,'tank','ironwall');B.queue(b,'self','dawnhand');B.step(b);
 assert.ok(b.status.effects.some(e=>e.type==='ward'&&e.target==='tank'));assert.ok(b.status.effects.some(e=>e.type==='hot'&&e.target==='tank'));B.valid(b,'dungeon',['self','tank']);
 const bad=JSON.parse(JSON.stringify(b));bad.status.effects[0].until=100;assert.throws(()=>B.valid(bad,'dungeon',['self','tank']),/상태 효과/);
 tank.hp=Math.floor(tank.maxHp*.3);B.step(b);assert.ok(b.log[1].entries.some(e=>e.effect==='hot'&&e.target==='tank'));assert.ok(!b.status.effects.some(e=>e.type==='ward'&&e.skill==='ironwall'));B.valid(b,'dungeon',['self','tank']);
});
test('pre-v0.17.1 active battle finishes with previous rules instead of introducing status effects midway',()=>{
 const a=actor('self','shadow'),b=battle([a]);delete b.status;B.queue(b,'self','shadebolt');B.step(b);assert.equal(b.log[0].effects,undefined);assert.ok(b.log[0].entries.every(e=>!e.effect));B.valid(b,'hunt',['self']);
});
test('actual PvP duel uses shared periodic damage; active status and replay persist without new rewards',()=>{
 const w=E.createWorld('status-pvp'),now=new Date(2027,0,2,19).getTime();E.enableRealtime(w,now);const me=S.createSelf(w,'상태 실험','인간','shadow','frostgate'),q=w.social.players.find(x=>x.id!=='self');w.social.parties=[];w.social.raids.nextRecruitAt=now+E.clock.DAY;w.social.pvp.nextRecruitAt=now+E.clock.DAY;for(const x of w.social.players){x.party=null;x.travel=null;x.nextActionAt=now+E.clock.DAY}q.online=true;q.city=me.city;q.level=me.level;
 const gold=me.gold;S.action(w,'pvpDuel',q.id);const b=P.matchOf(w,me).battle;S.action(w,'pvpSkill','shadebolt');E.advanceTo(w,P.nextRound(b));assert.ok(b.status.effects.some(e=>e.type==='dot'&&e.source==='self'));const saved=E.restore(E.serialize(w));E.advanceTo(w,P.nextRound(b));E.advanceTo(saved,w.clock.now);assert.equal(E.serialize(saved),E.serialize(w));assert.ok(b.log[1].entries.some(e=>e.effect==='dot'&&e.actor==='self'));assert.equal(me.gold,gold);E.validate(w);
});
