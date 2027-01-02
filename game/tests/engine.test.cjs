const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/engine.js');
const total=(w,fn)=>Object.values(w.cities).reduce((s,c)=>s+fn(c),0);
function invariant(w){
  assert.equal(E.validate(w),w);
  const living=w.npcs.filter(n=>n.alive),ids=new Set(living.map(n=>n.id));
  assert.equal(living.length,ids.size);
  assert.equal(E.stats(w).population,living.length);
  assert.equal(E.FACTIONS.reduce((s,f)=>s+E.factionStats(w,f.id).population,0),living.length);
  assert.equal(E.CITIES.reduce((s,c)=>s+E.cityStats(w,c.id).population,0),living.length);
  assert.ok(living.length<=600);
  for(const c of Object.values(w.cities)){
    for(const k of E.KEYS){
      assert.ok(c.stock[k]>=0&&c.stock[k]<=2000.01);
      const inTransit=w.caravans.filter(x=>x.to===c.id&&x.good===k).reduce((s,x)=>s+x.qty,0);
      assert.ok(Math.abs(c.incoming[k]-inTransit)<.011, c.id+" "+k+" escrow cargo mismatch");
    }
  }
  for(const car of w.caravans){
    const n=w.npcs.find(n=>n.id===car.npc);assert.ok(n?.alive&&n.travel?.kind==="trade");
    assert.equal(n.travel.from,car.from);assert.equal(n.travel.to,car.to);
  }
  for(const n of living){if(n.travel)assert.ok(E.LINKS.some(([a,b])=>E.routeId(a,b)===E.routeId(n.travel.from,n.travel.to)))}
}
test("12 settlements, 4 factions, 354 unique persistent NPCs",()=>{
 const w=E.createWorld();assert.equal(E.CITIES.length,12);assert.equal(E.FACTIONS.length,4);assert.equal(w.npcs.length,354);invariant(w);
});
test("same seed and same advances are fully deterministic",()=>{
 const a=E.createWorld("same"),b=E.createWorld("same");E.tick(a,50);E.tick(b,20);E.tick(b,30);assert.equal(E.serialize(a),E.serialize(b));assert.notEqual(E.serialize(a),E.serialize(E.createWorld("other")));
});
test("production, consumption, local prices and NPC behavior actually change",()=>{
 const w=E.createWorld();const original=JSON.parse(E.serialize(w));E.tick(w,20);
 assert.ok(total(w,c=>Object.values(c.produced).reduce((a,b)=>a+b,0))>0);
 assert.ok(total(w,c=>Object.values(c.consumed).reduce((a,b)=>a+b,0))>0);
 assert.ok(w.npcs.some(n=>n.daysWorked>0&&n.earned>0&&n.spent>0));
 assert.ok(E.CITIES.some(p=>w.cities[p.id].prices.food!==original.cities[p.id].prices.food));invariant(w)
});
test("caravans reserve stock and escrow, travel on roads, and settle trades",()=>{
 const w=E.createWorld();E.tick(w,2);assert.ok(w.caravans.length>0);invariant(w);E.tick(w,28);assert.ok(w.stats.trades>0&&w.stats.volume>0);invariant(w)
});
test("war, weather, diplomacy, city changes and new events occur without intervention",()=>{
 const w=E.createWorld();E.tick(w,365);
 assert.ok(w.stats.raids>0);assert.ok(w.stats.trades>0);assert.ok(w.events.some(e=>e.type==="world"));assert.ok(w.events.some(e=>e.type==="faction"));assert.ok(w.stats.migrations>0);assert.ok(w.stats.births>0);invariant(w)
});
test("save and reload preserve replay and all in-flight caravans",()=>{
 const w=E.createWorld();E.tick(w,27);const copy=E.restore(E.serialize(w));assert.deepEqual(w,copy);E.tick(w,90);E.tick(copy,90);assert.equal(E.serialize(w),E.serialize(copy));invariant(copy)
});
test("invalid imports are rejected",()=>{
 assert.throws(()=>E.restore('{"version":1}'));const w=E.createWorld();w.cities.frostgate.stock.food=-1;assert.throws(()=>E.restore(E.serialize(w)));
});
test("12 simulated years across seeds retain valid, bounded state",()=>{
 for(const seed of ["서리변경-01","winter","lark"]){const w=E.createWorld(seed);for(let i=0;i<4;i++){E.tick(w,365);invariant(w)} assert.ok(w.npcs.filter(n=>n.alive).length>100);assert.ok(w.stats.trades>100);}
});
