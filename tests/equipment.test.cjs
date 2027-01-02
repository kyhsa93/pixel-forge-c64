const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,I=S.items,EQ=I.equipment,Q=S.progress,B=S.combat,C=S.classes;
function setup(cls="guardian"){const w=E.createWorld("gear-v14"),p=S.createSelf(w,"장비 시험","인간",cls,"frostgate");p.level=30;return [w,p]}
function equip(w,p,slot,rank){const it=I.make(w,p,slot,30,rank,"시험");p.bag.push(it);S.action(w,"equip",it.uid);return it}
test("legacy gear sockets are derived without mutation; rare/heroic/legendary have one/two/three",()=>{
 const [w,p]=setup();for(let rank=0;rank<=5;rank++){const i=I.make(w,p,"weapon",30,rank,"시험");delete i.stats.haste;delete i.stats.spirit;delete i.stats.penetration;const before=JSON.stringify(i);assert.equal(EQ.socketColors(i).length,Math.max(0,rank-2));assert.deepEqual(EQ.socketColors(i),EQ.socketColors({...i}));EQ.itemStats(i);EQ.valid(i);assert.equal(JSON.stringify(i),before)}
});
test("socket mismatch, matching bonus, replacement and stock conservation",()=>{
 const [w,p]=setup(),i=equip(w,p,"weapon",5),colors=EQ.socketColors(i);
 const correct=colors.map(c=>Object.keys(EQ.GEMS).find(id=>EQ.GEMS[id].color===c));
 const wrong=Object.keys(EQ.GEMS).find(id=>EQ.GEMS[id].color!==colors[0]);
 I.add(p,wrong,1);for(const id of correct)I.add(p,id,1);
 S.action(w,"socketGem","weapon|0|"+wrong);assert.equal(I.qty(p,wrong),correct.includes(wrong)?1:0);
 assert.throws(()=>S.action(w,"socketGem","weapon|0|"+wrong));
 assert.throws(()=>S.action(w,"socketGem","weapon|3|"+correct[0]));
 assert.ok(!EQ.matched(i));S.action(w,"socketGem","weapon|0|"+correct[0]);
 S.action(w,"socketGem","weapon|1|"+correct[1]);const before=EQ.itemStats(i).stamina;
 S.action(w,"socketGem","weapon|2|"+correct[2]);assert.ok(EQ.matched(i));
 assert.equal(EQ.itemStats(i).stamina,before+(EQ.GEMS[correct[2]].stats.stamina||0)+10);
 for(const id of new Set(correct.concat(wrong)))assert.equal(I.qty(p,id),0);
 S.check(w);const restored=E.restore(JSON.stringify(w));assert.deepEqual(S.self(restored).gear.weapon,i);
});
test("runes require a compatible slot/rank, consume one, replace, retain +5 enhancements",()=>{
 const [w,p]=setup(),i=equip(w,p,"weapon",3);I.add(p,"rune_edge",1);I.add(p,"rune_arcane",1);I.add(p,"rune_life",1);I.add(p,"scroll",1);
 assert.throws(()=>S.action(w,"applyRune","weapon|rune_life"));assert.equal(I.qty(p,"rune_life"),1);
 assert.throws(()=>S.action(w,"applyRune","head|rune_life"));
 S.action(w,"enchant","weapon");S.action(w,"applyRune","weapon|rune_edge");assert.equal(EQ.itemStats(i).attack,i.stats.attack+20);
 S.action(w,"applyRune","weapon|rune_arcane");assert.equal(i.enchant,1);assert.equal(EQ.itemStats(i).attack,i.stats.attack);assert.equal(EQ.itemStats(i).magic,i.stats.magic+20);assert.equal(I.qty(p,"rune_edge")+I.qty(p,"rune_arcane"),0);S.check(w);
});
test("all 36 legacy dungeon uniques form 12 three-piece sets, equipped counts only",()=>{
 const [w,p]=setup();assert.equal(Object.keys(EQ.SETS).filter(id=>!id.startsWith("raid:")).length,12);for(const [id,d] of Object.entries(Q.DUNGEONS))assert.equal(d.loot.filter(k=>EQ.setId({unique:k})===id).length,3);
 const ids=Q.DUNGEONS.frostgate.loot,items=ids.map(id=>{const d=Q.LOOT[id],i=I.make(w,p,d.slot,d.level,d.rank,"전리품",{label:d.name,power:d.power,level:d.level});i.unique=id;p.bag.push(i);return i});
 const old=p.gear.charm;assert.deepEqual(EQ.setCounts(p),{});S.action(w,"equip",items[0].uid);assert.equal(EQ.setBonuses(EQ.setCounts(p)).defense,0);
 S.action(w,"equip",items[1].uid);assert.equal(EQ.setBonuses(EQ.setCounts(p)).defense,18);
 S.action(w,"equip",items[2].uid);assert.equal(EQ.setBonuses(EQ.setCounts(p)).defense,42);
 S.action(w,"equip",old.uid);assert.equal(EQ.setBonuses(EQ.setCounts(p)).defense,18);S.check(w);
});
test("effective class scores distinguish physical, magic, and healing gear",()=>{
 const [,mage]=setup("mage"),[,blade]=setup("blade"),[,cleric]=setup("cleric");
 assert.ok(EQ.rating(mage,{magic:20})>EQ.rating(mage,{attack:20}));assert.ok(EQ.rating(blade,{attack:20})>EQ.rating(blade,{magic:20}));assert.ok(EQ.rating(cleric,{spirit:20})>EQ.rating(blade,{spirit:20}));
});
test("haste, spirit and penetration alter combat and validate persisted snapshots",()=>{
 const p={id:"self",nick:"시험",level:30,classId:"mage",talents:{}},stats={attack:90,magic:160,defense:150,stamina:150,crit:0};
 const a=B.fighter(p,stats,"damage"),b=B.fighter(p,{...stats,haste:90,spirit:60,penetration:150},"damage");
 assert.equal(b.regen,a.regen+3);assert.equal(B.ability(b,"iceveil").cd,Math.max(1,C.ability("mage",{},"iceveil").cd-2));
 const make=actor=>B.create({kind:"hunt",actors:[actor],level:30,name:"시험 대상",seed:"same",startedAt:0,endsAt:90000});
 const x=make(a),y=make(b);B.queue(x,"self","frostwave");B.queue(y,"self","frostwave");B.step(x);B.step(y);assert.ok(b.damage>a.damage);
 B.valid(x,"hunt",["self"]);const copy=JSON.parse(JSON.stringify(y));B.valid(copy,"hunt",["self"]);B.step(y);B.step(copy);assert.deepEqual(copy,y);
 copy.actors[0].gearBonus.haste=-1;assert.throws(()=>B.valid(copy,"hunt",["self"]));
});
test("new products are craftable, consumed by bots, and socketed equipment retains upgrades when traded",()=>{
 const [w,p]=setup(),bot=w.social.players.find(a=>a.classId==="guardian");bot.online=true;
 p.professions.jewel=40;I.add(p,"gem",2);const recipe=I.recipes.find(r=>r.out.material==="ruby_cut");S.action(w,"craft",recipe.id);assert.equal(I.qty(p,"ruby_cut"),1);assert.equal(I.qty(p,"gem"),0);
 const i=I.make(w,bot,"weapon",30,5,"시험");EQ.socket(i,0,"ruby_cut");EQ.rune(i,"rune_edge");bot.bag.push(i);p.gold=1000;assert.ok(I.list(w,bot,"gear",i.uid,1,40,20,7));S.action(w,"buy",w.social.listings.at(-1).id);assert.equal(p.bag.find(x=>x.uid===i.uid).rune,"rune_edge");assert.equal(p.bag.find(x=>x.uid===i.uid).gems[0],"ruby_cut");
 const item=I.make(w,bot,"head",bot.level,3,"시험",{level:1});bot.bag.push(bot.gear.head);bot.gear.head=item;I.add(bot,"sapphire_cut",1);
 I.botTurn(w,bot);assert.equal(I.qty(bot,"sapphire_cut"),0);assert.ok(Object.values(bot.gear).some(i=>i.gems?.includes("sapphire_cut")));S.check(w);
});
