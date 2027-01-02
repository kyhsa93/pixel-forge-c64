const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../src/engine"),S=E.social,I=S.items;
const hero=(w,cls="guardian")=>S.createSelf(w,"모험가","인간",cls,"frostgate");
const bot=(w,i=0)=>w.social.players[i];
const total=w=>Math.round((w.social.players.reduce((n,p)=>n+p.gold,0)+Object.values(w.cities).reduce((n,c)=>n+c.treasury,0)+w.social.listings.reduce((n,l)=>n+(l.bid?.amount||0),0))*100)/100;
test("all 13 slots, unique equipment instance IDs and profession variants",()=>{
 const w=E.createWorld();const p=hero(w);assert.equal(Object.keys(p.gear).length,13);assert.equal(Object.keys(I.PROF).length,10);assert.equal(I.recipes.length,38);S.check(w);assert.ok(new Set(w.social.players.flatMap(x=>Object.values(x.gear).map(i=>i.uid))).size===97*13);
});
test("learn two professions, gather real stock, consume recipe ingredients, equip and salvage",()=>{
 const w=E.createWorld(),p=hero(w);S.action(w,"learn","mining");S.action(w,"learn","smith");assert.throws(()=>S.action(w,"learn","jewel"));S.action(w,"gatherProf","mining");assert.ok(Object.values(p.materials).some(n=>n>0));assert.throws(()=>S.action(w,"craft","r1"));
 E.tick(w);I.add(p,"copper",8);const prev=I.qty(p,"copper");S.action(w,"craft","r1");assert.equal(I.qty(p,"copper"),prev-3);assert.equal(p.crafted,1);const it=p.bag.find(i=>i.maker===p.nick);assert.ok(it);const old=p.gear.weapon;S.action(w,"equip",it.uid);assert.equal(p.gear.weapon.uid,it.uid);assert.ok(p.bag.includes(old));S.action(w,"salvage",old.uid);assert.equal(I.qty(p,"essence"),1+old.rank);S.check(w);
});
test("gear compatibility, level restriction, consumables and enchant upgrades",()=>{
 const w=E.createWorld(),p=hero(w,"mage");const it=I.make(w,p,"armor",8,2,"test",{type:"판금"}),high=I.make(w,p,"head",30,3,"test");p.bag.push(it,high);assert.throws(()=>S.action(w,"equip",it.uid));assert.throws(()=>S.action(w,"equip",high.uid));
 I.add(p,"potion",1);p.energy=55;S.action(w,"use","potion");assert.equal(p.energy,85);assert.equal(I.qty(p,"potion"),0);I.add(p,"elixir",1);const before=I.combat(p,w);S.action(w,"use","elixir");assert.ok(I.combat(p,w)>before);I.add(p,"scroll",1);S.action(w,"enchant","head");assert.equal(p.gear.head.enchant,1);assert.equal(I.qty(p,"scroll"),0);S.check(w);
});
test("stack buyout removes escrow, conserves money incl city fee, and transfers stock",()=>{
 const w=E.createWorld(),p=hero(w),seller=bot(w);seller.online=true;I.add(seller,"iron",10);const stock=I.qty(seller,"iron"),balance=total(w);assert.ok(I.list(w,seller,"stack","iron",5,30,20,7));const lot=w.social.listings.at(-1);assert.equal(I.qty(seller,"iron"),stock-5);S.action(w,"buy",lot.id);assert.equal(I.qty(p,"iron"),5);assert.equal(total(w),balance);assert.equal(w.social.economy.stats.materialSales,1);assert.equal(w.social.economy.stats.fees,1.5);S.check(w);
});
test("bid escrow, outbid refunds, buyout credit, expiration and cancellation",()=>{
 const w=E.createWorld(),p=hero(w),seller=bot(w),other=bot(w,1);other.online=seller.online=true;I.add(seller,"gem",20);p.gold=1000;other.gold=1000;const totalBefore=total(w);
 assert.ok(I.list(w,seller,"stack","gem",3,50,20,3));let l=w.social.listings.at(-1);S.action(w,"bid",l.id);assert.equal(p.gold,980);assert.ok(I.bid(w,other,l.id));assert.equal(p.gold,1000);assert.equal(other.gold,979);assert.ok(!I.cancel(w,seller,l.id));S.action(w,"buy",l.id);assert.equal(other.gold,1000);assert.equal(p.gold,950);assert.equal(total(w),totalBefore);
 assert.ok(I.list(w,seller,"stack","gem",2,30,10,3));l=w.social.listings.at(-1);S.action(w,"bid",l.id);const before=I.qty(p,"gem");w.day=l.expires;I.expire(w);assert.equal(I.qty(p,"gem"),before+2);assert.equal(p.gold,940);assert.equal(total(w),totalBefore);
 const stock=I.qty(seller,"gem");assert.ok(I.list(w,seller,"stack","gem",2,30,10,3));l=w.social.listings.at(-1);assert.ok(I.cancel(w,seller,l.id));assert.equal(I.qty(seller,"gem"),stock);assert.equal(total(w),totalBefore);S.check(w);
});
test("buyout applies own bid credit once, preserves unique gear on receipt",()=>{
 const w=E.createWorld(),p=hero(w),seller=bot(w);seller.online=true;const it=I.make(w,seller,"head",8,1,"test");seller.bag.push(it);assert.ok(I.list(w,seller,"gear",it.uid,1,40,20,7));const l=w.social.listings.at(-1);S.action(w,"bid",l.id);S.action(w,"buy",l.id);assert.equal(p.gold,45);assert.ok(p.bag.includes(it));S.check(w);
});
test("v0.2 social save migration preserves existing player, old gear, gold, groups and lots",()=>{
 const w=E.createWorld("legacy"),p=hero(w);E.tick(w,20);const legacy=JSON.parse(JSON.stringify(w));legacy.social.version=1;delete legacy.social.economy;delete legacy.social.progress;for(const g of legacy.social.parties)delete g.difficulty;
 const strip=i=>({slot:i.slot,rank:i.rank,power:i.power,label:i.label});for(const q of legacy.social.players){q.gear=Object.fromEntries(["weapon","armor","charm"].map(k=>[k,strip(q.gear[k])]));q.bag=q.bag.filter(i=>["weapon","armor","charm"].includes(i.slot)).slice(0,8).map(strip);for(const k of ["professions","materials","mail","buffs","crafted"])delete q[k]}
 legacy.social.listings=legacy.social.listings.filter(l=>l.kind==="gear"&&["weapon","armor","charm"].includes(l.item.slot)).map(l=>({id:l.id,seller:l.seller,item:strip(l.item),price:l.price,expires:l.expires}));
 const migrated=E.restore(JSON.stringify(legacy)),q=S.self(migrated);assert.equal(q.nick,p.nick);assert.equal(q.gold,p.gold);assert.equal(q.gear.weapon.power,p.gear.weapon.power);assert.deepEqual(migrated.cities,legacy.cities);assert.deepEqual(migrated.social.parties,legacy.social.parties.map(g=>({...g,difficulty:"normal"})));assert.equal(migrated.social.listings.length,legacy.social.listings.length);assert.equal(Object.keys(q.gear).length,13);S.check(migrated);
});
test("bots genuinely gather, craft, bid and buy materials through a year",()=>{
 const w=E.createWorld("crafting-market");E.tick(w,365);const e=w.social.economy;assert.ok(e.stats.crafted>200&&e.stats.gathered>500&&e.stats.gearSales>30&&e.stats.materialSales>15&&e.stats.bids>0);assert.ok(w.social.players.some(p=>Object.values(p.professions).some(x=>x>50)));assert.ok(w.social.players.some(p=>Object.values(p.gear).some(i=>i.maker)));S.check(w);
});
