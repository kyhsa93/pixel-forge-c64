const test=require("node:test"),assert=require("node:assert/strict");
const B=require("../src/combat");
const stats={attack:160,magic:160,defense:120,stamina:120,crit:15};
const actor=(id,classId,role="damage")=>B.fighter({id,nick:id,level:30,classId,talents:{}},stats,role);
function hunt(a){const b=B.create({kind:"hunt",actors:[a],level:30,name:"수련 대상",seed:"debuffs",startedAt:0,endsAt:90000});b.enemy.hp=b.enemy.maxHp=10000;return b}
test("new PvE effects apply on following rounds and expire deterministically",()=>{
 const a=actor("self","ranger"),b=hunt(a);B.queue(b,a.id,"snare");B.step(b);
 assert.equal(b.status.version,2);assert.ok(b.status.effects.some(e=>e.type==="weaken"));assert.equal(B.statusMultiplier(b,b.enemy,a),1);
 const copy=JSON.parse(JSON.stringify(b));B.valid(copy,"hunt",["self"]);
 b.round++;assert.equal(B.statusMultiplier(b,b.enemy,a),.85);b.round--;
 for(const skill of ["pinpoint","ambusharrow"]){a.resource=copy.actors[0].resource=100;B.queue(b,"self",skill);B.queue(copy,"self",skill);B.step(b);B.step(copy);assert.deepEqual(b,copy)}
 assert.ok(!b.status.effects.some(e=>e.type==="weaken"));B.valid(b,"hunt",["self"]);
 const mage=actor("self","mage"),x=hunt(mage);B.queue(x,"self","shatter");B.step(x);x.round++;assert.equal(B.statusMultiplier(x,mage,x.enemy),1.12);
});
test("v1 encounter does not gain new debuffs",()=>{
 const a=actor("self","ranger"),b=hunt(a);b.status.version=1;B.queue(b,"self","snare");B.step(b);
 assert.ok(!b.status.effects.some(e=>e.type==="weaken"));assert.equal(b.log[0].removals,undefined);B.valid(b,"hunt",["self"]);
});
test("shared dispel removes one harmful effect and leaves protective buffs",()=>{
 const a=actor("attacker","ranger"),t=actor("target","guardian","tank"),h=actor("healer","cleric","heal");a.team="red";t.team=h.team="blue";
 const b={round:1,actors:[a,t,h],status:{version:2,effects:[]},log:[]};
 const effects=[],removals=[];
 B.statusApply(b,a,t,B.ability(a,"snare"),"weaken",15,effects);
 B.statusApply(b,a,t,B.ability(a,"ambusharrow"),"dot",5,effects);
 B.statusApply(b,t,t,B.ability(t,"ironwall"),"ward",11,effects);
 assert.ok(B.canCleanse(b,t));B.statusCleanse(b,h,t,B.ability(h,"beacon"),removals);
 assert.equal(removals.length,1);assert.equal(b.status.effects.filter(e=>e.type==="ward").length,1);assert.equal(b.status.effects.filter(e=>e.type==="dot"||e.type==="weaken").length,1);
 B.statusCleanse(b,h,t,B.ability(h,"beacon"),removals);assert.equal(B.canCleanse(b,t),false);assert.equal(b.status.effects.length,1);
});
