const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,C=S.classes,B=S.combat,I=S.items,T=E.clock;
const now=new Date(2027,0,2,19).getTime();
const stats={attack:160,magic:160,defense:120,stamina:120,crit:15};
function actor(classId,id="self",level=30,talents={}){return B.fighter({id,nick:id,level,classId,talents},stats,S.CLASS[classId].role)}
function fight(actors,kind="hunt"){const b=B.create({kind,actors,level:30,name:"수련용 적",seed:"class-test",startedAt:0,endsAt:90000});b.enemy.hp=b.enemy.maxHp=5000;return b}
function world(classId="guardian"){const w=E.createWorld("class-tests");E.enableRealtime(w,now);return [w,S.createSelf(w,"특성 모험가","인간",classId,"frostgate")]}
test("eight original class kits, 24 unique skills, unlock levels, resource policies and six talent nodes each",()=>{
 const ids=[];
 for(const c of S.CLASSES){const k=C.get(c.id);assert.deepEqual(k.skills.map(s=>s.level),[1,10,20]);assert.equal(C.nodes(c.id).length,6);ids.push(...k.skills.map(s=>s.id));
  for(let lvl=1;lvl<=30;lvl++){const p={id:"vp8",classId:c.id,level:lvl,style:"성장 중시"},build=C.buildFor(p);C.validate(c.id,lvl,build);assert.equal(C.spent(build),C.points(lvl))}
 }
 assert.equal(new Set(ids).size,24);assert.equal(new Set(Object.values(C.KITS).map(k=>k.resource)).size,8);
 assert.equal(C.points(4),0);assert.equal(C.points(5),1);assert.equal(C.points(8),2);assert.equal(C.points(30),9);
});
test("talent budget, rank cap, prerequisites, class ownership, free reset and activity restriction",()=>{
 const [w,p]=world(),[a,b,c]=C.get(p.classId).branches[0].nodes;
 assert.throws(()=>S.action(w,"talentSpend",b.id),/특성/);
 assert.throws(()=>S.action(w,"talentSpend","mage:0:0"),/특성/);
 S.action(w,"talentSpend",a.id);S.action(w,"talentSpend",a.id);assert.equal(C.spent(p.talents),2);
 assert.throws(()=>S.action(w,"talentSpend",b.id),/특성/);
 p.level=11;S.action(w,"talentSpend",b.id);assert.throws(()=>S.action(w,"talentSpend",c.id),/특성/);
 const before=B.fighter({...p,talents:{}},I.totalStats(p),"tank"),after=B.fighter(p,I.totalStats(p),"tank");assert.ok(after.defense>before.defense);assert.ok(after.regen>before.regen);
 S.action(w,"solo");assert.throws(()=>S.action(w,"talentReset"),/활동/);assert.throws(()=>S.action(w,"talentSpend",a.id),/활동/);
 S.action(w,"cancelActivity");const gold=p.gold;S.action(w,"talentReset");assert.deepEqual(p.talents,{});assert.equal(p.gold,gold);
});
test("skill queue is one action, actual resource expenditure, cooldown, level and resource gating",()=>{
 const a=actor("guardian"),b=fight([a]);B.queue(b,a.id,"ironwall");assert.equal(a.queued,"ironwall");B.step(b);
 assert.equal(b.log[0].casts[0].skill,"ironwall");assert.equal(b.log[0].casts[0].cost,30);assert.equal(a.cooldowns.ironwall,5);assert.equal(a.queued,null);
 assert.throws(()=>B.queue(b,a.id,"ironwall"),/대기/);
 assert.throws(()=>B.queue(b,a.id,"sunray"),/스킬/);
 B.queue(b,a.id,"shieldbreak");B.queue(b,a.id,"");assert.equal(a.queued,null);
 const low=actor("mage","self",8),f=fight([low]);assert.throws(()=>B.queue(f,"self","shatter"),/아직/);
 low.resource=0;assert.throws(()=>B.queue(f,"self","frostwave"),/자원/);B.step(f);assert.equal(f.log[0].casts.length,0);assert.ok(f.log[0].entries.some(e=>e.actor==="self"&&e.type==="damage"));
 B.valid(b,"hunt",[a.id]);B.valid(f,"hunt",[low.id]);
});
test("different resource mechanics, healing and ward skills have measurable combat effects",()=>{
 const a=actor("guardian"),b=actor("guardian"),x=fight([a]),y=fight([b]);B.queue(x,"self","ironwall");B.queue(y,"self","shieldbreak");B.step(x);B.step(y);assert.ok(a.taken<b.taken);
 const blade=actor("blade"),mage=actor("mage"),z=fight([blade]),q=fight([mage]);blade.resource=0;mage.resource=0;B.step(z);B.step(q);assert.ok(blade.resource>mage.resource);
 const allies=[actor("guardian","tank"),actor("druid","self"),actor("blade","d1"),actor("ranger","d2"),actor("mage","d3")];
 const d=fight(allies,"dungeon");for(const ally of allies)ally.hp=Math.floor(ally.maxHp*.45);B.queue(d,"self","livingtide");B.step(d);
 assert.equal(d.log[0].casts.find(c=>c.actor==="self").skill,"livingtide");assert.ok(d.log[0].entries.filter(e=>e.actor==="self"&&e.type==="heal").length>=3);assert.ok(allies[1].healing>0);
});
test("skill-specific talent cost and cooldown effects, same build validated on battle snapshot",()=>{
 const [a,b,c]=C.get("mage").branches[1].nodes,build={[a.id]:2,[b.id]:2,[c.id]:2};
 C.validate("mage",30,build);const skill=C.ability("mage",build,"iceveil");assert.equal(skill.cd,2);
 const [x,y]=C.get("mage").branches[0].nodes,offense={[x.id]:2,[y.id]:2};assert.equal(C.ability("mage",offense,"frostwave").cost,18);
 const p=actor("mage","self",30,build),f=fight([p]);B.queue(f,"self","iceveil");B.step(f);assert.equal(p.cooldowns.iceveil,3);B.valid(f,"hunt",["self"]);
});
test("queued skill, cooldown, talent and resource survive reload; malformed saved data rejected",()=>{
 const [w,p]=world();const n=C.get(p.classId).branches[0].nodes[0];S.action(w,"talentSpend",n.id);S.action(w,"solo");S.action(w,"battleSkill","shieldbreak");
 const restored=E.restore(E.serialize(w));assert.equal(S.self(restored).pending.battle.actors[0].queued,"shieldbreak");
 E.advanceTo(w,now+6000);E.advanceTo(restored,now+6000);assert.equal(E.serialize(w),E.serialize(restored));
 const raw=JSON.parse(E.serialize(w));const rp=raw.social.players.find(q=>q.id==="self");rp.pending.battle.actors[0].resource=999;assert.throws(()=>E.restore(raw),/자원/);
 const raw2=JSON.parse(E.serialize(w));raw2.social.players.find(q=>q.id==="self").talents={"mage:0:0":1};assert.throws(()=>E.restore(raw2),/특성/);
 E.advanceTo(w,p.pending.endsAt);assert.ok(p.lastBattle.log.some(l=>l.casts.some(c=>c.skill==="shieldbreak")));
});
test("v0.12 running battle remains on legacy rules and older characters get unspent points",()=>{
 const [w,p]=world();S.action(w,"solo");const b=p.pending.battle,a=b.actors[0];b.version=1;for(const key of ["classId","talents","resource","maxResource","regen","cooldowns","queued"])delete a[key];delete p.talents;
 E.advanceTo(w,now+6000);assert.equal(b.version,1);assert.equal(b.log[0].casts,undefined);
 const copy=E.restore(E.serialize(w));assert.equal(S.self(copy).pending.battle.version,1);assert.throws(()=>S.action(copy,"battleSkill","shieldbreak"),/새 전투/);
 E.advanceTo(w,p.pending.endsAt);E.advanceTo(copy,S.self(copy).pending.endsAt);assert.equal(E.serialize(w),E.serialize(copy));
 assert.equal(C.spent(C.buildFor(p)),0);assert.equal(C.points(p.level),2);
 S.action(w,"solo");assert.equal(p.pending.battle.version,2);
});
