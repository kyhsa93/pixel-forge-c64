const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../src/engine'),S=E.social;
function partyInvariant(w){
 S.check(w);const seen=new Set();
 for(const g of w.social.parties){
   const c=S.counts(w,g);assert.ok(c.tank<=1&&c.heal<=1&&c.damage<=3);
   if(g.phase!=="recruit")assert.equal(g.members.length,5);
   for(const id of g.members){assert.ok(!seen.has(id));seen.add(id);const p=S.get(w,id);assert.equal(p.party,g.id);assert.equal(p.online,true)}
 }
 for(const p of w.social.players)if(p.travel)assert.ok(E.LINKS.some(([a,b])=>E.routeId(a,b)===E.routeId(p.travel.from,p.travel.to)));
}
test('96 separate simulated accounts with distinct class, identity, gear and presence',()=>{
 const w=E.createWorld();assert.equal(S.stats(w).total,96);assert.equal(w.npcs.length,354);
 assert.ok(S.stats(w).online>30&&S.stats(w).online<96);assert.equal(new Set(w.social.players.map(p=>p.nick)).size,96);
 assert.equal(new Set(w.social.players.map(p=>p.classId)).size,8);assert.equal(S.GUILDS.length,6);partyInvariant(w);
});
test('sessions reconnect, form parties and travel, clear dungeons, level up and sell real equipment',()=>{
 const w=E.createWorld();const previous=new Map(w.social.players.map(p=>[p.id,p.level]));E.tick(w,30);partyInvariant(w);
 assert.ok(w.social.stats.logins>0&&w.social.stats.logouts>0);
 assert.ok(w.social.stats.clears>0&&w.social.stats.recruited>0&&w.social.stats.auctionSales>0);
 assert.ok(w.social.stats.cityTrades>0&&w.social.players.some(p=>p.level>previous.get(p.id)));
 assert.ok(w.social.players.some(p=>p.friends.length>0));assert.ok(w.events.some(e=>e.type==="player"));
});
test('older standalone world saves migrate without losing the existing world',()=>{
 const old=E.createWorld("old");E.tick(old,22);delete old.social;
 const base=JSON.parse(JSON.stringify(old));const w=E.restore(JSON.stringify(old));
 assert.equal(w.day,base.day);assert.deepEqual(w.npcs,base.npcs);assert.deepEqual(w.cities,base.cities);assert.deepEqual(w.diplomacy,base.diplomacy);assert.equal(w.rng,base.rng);
 assert.equal(w.social.players.length,96);
 assert.deepEqual(E.restore(JSON.stringify(old)).social,w.social);partyInvariant(w);
});
test('local avatar can chat, add a friend, join guild, and actually participate in a party',()=>{
 const w=E.createWorld("adventurer-test");const p=S.createSelf(w,"검은숲여행자","인간","guardian","frostgate");
 const bot=w.social.players.find(p=>p.online&&p.id!=="self");assert.equal(p.level,8);assert.equal(S.stats(w).total,96);
 S.action(w,"friend",bot.id);assert.ok(p.friends.includes(bot.id));
 S.action(w,"guild","g1");assert.equal(p.guild,"g1");
 S.send(w,"world","안녕하세요");assert.match(w.social.chat[0].text,/반갑습니다/);assert.equal(w.social.chat[1].player,"self");
 S.action(w,"solo");assert.ok(p.quests===1&&p.xp>0);assert.throws(()=>S.action(w,"solo"));
 S.action(w,"party");const g=S.partyOf(w,p);assert.equal(g.members[0],p.id);
 for(let i=0;i<55&&!p.clears;i++){E.tick(w);if(!p.party&&!p.travel)S.action(w,"party")}
 assert.ok(p.clears>0,"local character should clear a real party");partyInvariant(w);
});
test('market purchases transfer exact price to seller and preserve item ownership',()=>{
 const w=E.createWorld();E.tick(w,20);
 const p=S.createSelf(w,"장비수집가","드워프","ranger","frostgate");
 p.gold=10000;const lot=w.social.listings.find(l=>l.kind==="gear"),seller=S.get(w,lot.seller),sellerBefore=seller.gold,buyerBefore=p.gold;
 S.action(w,"buy",lot.id);assert.equal(p.gold,Math.round((buyerBefore-lot.price)*100)/100);assert.equal(seller.gold,Math.round((sellerBefore+lot.price-S.items.fee(lot.price))*100)/100);
 assert.ok(!w.social.listings.some(x=>x.id===lot.id));assert.equal(p.purchases,1);
 assert.ok(Object.values(p.gear).includes(lot.item)||p.bag.includes(lot.item));partyInvariant(w);
});
test('saved synthetic social world resumes deterministically, including player and group data',()=>{
 const w=E.createWorld("restore-social");S.createSelf(w,"복원모험가","엘프","mage","moonwatch");E.tick(w,30);S.action(w,"party");
 const clone=E.restore(E.serialize(w));assert.deepEqual(w,clone);E.tick(w,50);E.tick(clone,50);assert.equal(E.serialize(w),E.serialize(clone));partyInvariant(w);
});
test('long-running social world has bounded records, valid roles, and no negative balances',()=>{
 const w=E.createWorld("long-social");for(let i=0;i<3;i++){E.tick(w,365);partyInvariant(w)}
 assert.ok(w.social.stats.clears>300);assert.ok(w.social.stats.auctionSales>200);assert.ok(w.social.chat.length<=180);
 assert.ok(w.social.players.every(p=>p.gold>=0&&p.history.length<=18&&p.bag.length<=40));
});
test('incorrect party/gear or duplicate identities in imported save are rejected',()=>{
 let w=E.createWorld();w.social.players[0].gear.weapon.power=-1;assert.throws(()=>E.restore(E.serialize(w)));
 w=E.createWorld();w.social.players[1].id=w.social.players[0].id;assert.throws(()=>E.restore(E.serialize(w)))
});
