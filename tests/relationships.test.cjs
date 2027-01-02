const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../src/engine'),S=E.social,R=S.relationships,T=E.clock,I=S.items;
const hero=w=>S.createSelf(w,"관계테스트","인간","guardian","frostgate");
const world=()=>E.createWorld("relations-v08");
const real=()=>E.enableRealtime(world(),new Date(2027,0,2,19).getTime());

test('personalities seeded, stable and different; existing characters and bookmarks migrate without invented memories',()=>{
 const w=world(),p=hero(w),a=w.social.players[0];S.action(w,"friend",a.id);
 assert.equal(new Set(w.social.players.filter(p=>p.id!=="self").map(p=>p.temperament)).size,6);
 const old=JSON.parse(E.serialize(w));delete old.social.relationships;for(const p of old.social.players){delete p.temperament;delete p.guildLoyalty}
 const result=E.restore(old);assert.deepEqual(S.self(result).friends,[a.id]);assert.equal(S.get(result,a.id).temperament,a.temperament);
 assert.deepEqual(result.social.relationships.edges,{});assert.equal(result.social.rng,w.social.rng);assert.deepEqual(result.cities,w.cities);assert.deepEqual(result.social.players,w.social.players);
});
test('whisper is targeted, personality-specific and rate-limited; saved cooldown and graph resume',()=>{
 const w=real(),p=hero(w),a=w.social.players[0];a.online=true;
 S.action(w,"greet",a.id);const n=R.score(w,p,a);assert.ok(n>=2);assert.equal(w.social.chat[0].channel,"whisper");assert.equal(w.social.chat[0].target,"self");assert.equal(w.social.chat[1].target,a.id);
 assert.match(w.social.chat[0].text,/반갑습니다/);assert.ok(w.social.chat[0].text.includes(R.tone(a,"greet")));
 assert.throws(()=>S.action(w,"greet",a.id),/30분/);assert.equal(R.score(w,p,a),n);
 const restored=E.restore(E.serialize(w));assert.equal(R.score(restored,"self",a.id),n);assert.equal(R.talkReady(restored,"self",a.id),false);
 assert.equal(R.talkReady({...w,clock:{...w.clock,now:w.clock.now+30*T.MINUTE}},p,a),true);
});
test('shared completed dungeons create actual friendship and improve party selection/coordination; bookmarks remain independent',()=>{
 const w=world(),p=hero(w),a=w.social.players[0],b=w.social.players[1];
 R.guildChange(a,"g1");R.guildChange(p,"g1");const old=a.guildLoyalty;
 for(let i=0;i<3;i++)R.dungeon(w,[p,a],true,"공략 완료");
 assert.equal(R.score(w,p,a),36);assert.equal(R.tier(36),"친구");assert.equal(R.get(w,p,a).counts.clear,3);
 assert.ok(a.friends.includes(p.id));assert.ok(!p.friends.includes(a.id));assert.ok(a.guildLoyalty>old);
 assert.ok(R.partyPreference(w,p,{members:[a.id],difficulty:"normal"})>R.partyPreference(w,p,{members:[b.id],difficulty:"normal"}));
 assert.ok(R.teamwork(w,[p,a])>0);S.action(w,"friend",a.id);S.action(w,"friend",a.id);assert.equal(R.score(w,p,a),36);
 assert.equal(R.get(w,p,a).memories.length,3);
});
test('actual player and bot party completion records shared memories without pre-recruitment farming',()=>{
 const w=world(),p=hero(w);S.action(w,"party");S.action(w,"leave");assert.equal(R.contacts(w,p).length,0);S.action(w,"party");
 for(let i=0;i<65&&!p.clears;i++){E.tick(w);if(!p.party&&!p.travel&&!p.clears)S.action(w,"party")}
 assert.ok(p.clears>0);assert.ok(R.contacts(w,p).some(c=>c.counts.clear>0));
 assert.ok(w.social.players.some(q=>q.id!=="self"&&R.contacts(w,q).some(c=>c.counts.clear>0)));
});
test('event shared memory only counts actual contributors and once per resolved event',()=>{
 const w=real(),p=hero(w),a=w.social.players[0],b=w.social.players[1];w.worldEvents.active=[];w.worldEvents.cooldown={};
 const e=E.worldEvents.spawn(w,"festival","frostgate");assert.ok(e);
 const core={allegiances:E.allegiances,worldEvents:E.worldEvents,P:E.P,F:E.F,guildNames:Object.fromEntries(S.GUILDS.map(x=>[x.id,x.name])),event:()=>{},reprice:()=>{}};
 const W=require('../src/world-events');
 a.online=true;a.city=e.city;a.party=null;a.travel=null;a.energy=100;
 W.help(w,core,a,e,()=>{});if(e.contributions[a.id]<4)W.help(w,core,a,e,()=>{});
 p.online=true;p.city=e.city;p.energy=100;W.help(w,core,p,e,()=>{});
 assert.equal(R.get(w,p,a),null);
 e.npc=e.target-e.progress-1;e.progress=e.target-1;W.help(w,core,p,e,()=>{});
 assert.equal(R.get(w,p,a).counts.eventWin,1);assert.equal(R.get(w,p,b),null);assert.equal(R.score(w,p,a),6);
 assert.throws(()=>W.help(w,core,p,null,()=>{}));assert.equal(R.get(w,p,a).counts.eventWin,1);
});
test('completed auction and real outbid affect buyers/sellers/competitors without changing escrow',()=>{
 const w=world(),p=hero(w),seller=w.social.players[0],bidder=w.social.players[1];seller.online=bidder.online=true;p.gold=bidder.gold=1000;
 I.add(seller,"copper",4);assert.ok(I.list(w,seller,"stack","copper",2,50,10,3));const lot=w.social.listings.at(-1);
 assert.ok(I.bid(w,bidder,lot.id));assert.ok(I.bid(w,p,lot.id));assert.equal(bidder.gold,1000);
 assert.ok(R.score(w,p,bidder)<0);assert.equal(R.get(w,p,bidder).counts.rival,1);
 assert.ok(I.buy(w,p,lot.id));assert.equal(R.score(w,p,seller),2);assert.equal(R.get(w,p,seller).counts.trade,1);assert.equal(p.gold,950);
});
test('affinity saturation, rivalry and bounded memories; invalid saved graph rejected',()=>{
 const w=world(),p=hero(w),a=w.social.players[0];a.temperament="rival";
 for(let i=0;i<50;i++){R.remember(w,p,a,"rival","물품");w.day++}
 assert.equal(R.score(w,p,a),-100);assert.equal(R.tier(-100),"라이벌");assert.equal(R.get(w,p,a).memories.length,3);assert.ok(R.teamwork(w,[p,a])<0);
 const old=JSON.parse(E.serialize(w));old.social.relationships.edges[Object.keys(old.social.relationships.edges)[0]].score=101;assert.throws(()=>E.restore(old),/관계/);
});
test('guild preference reflects actual friendships and loyalty gates switching',()=>{
 const w=world(),a=w.social.players[0];R.guildChange(a,"g1");a.guildLoyalty=20;
 const mates=w.social.players.filter(p=>p.id!==a.id&&p.guild==="g6");assert.ok(mates.length);
 for(let i=0;i<7;i++)R.remember(w,a,mates[0],"clear","공동 공략");
 assert.equal(R.betterGuild(w,a,S.GUILDS)?.id,"g6");a.guildLoyalty=80;assert.equal(R.betterGuild(w,a,S.GUILDS),null);
});

test('meaningful memory survives ordinary chat and remains available for callbacks',()=>{
 const w=world(),p=hero(w),a=w.social.players[0];R.remember(w,p,a,"clear","서리무덤 회랑");
 for(let i=0;i<7;i++){w.day++;R.remember(w,p,a,"talk","채팅")}
 const e=R.get(w,p,a);assert.ok(e.memories.every(m=>m.reason==="talk"));assert.equal(e.milestone.detail,"서리무덤 회랑");
 a.online=true;w.day++;S.action(w,"greet",a.id);assert.match(w.social.chat[0].text,/서리무덤 회랑/);
 assert.equal(R.get(E.restore(E.serialize(w)),p,a).milestone.detail,"서리무덤 회랑");
});
test('master crafting remains useful after high-level social play without changing low-level recipes',()=>{
 const w=world(),p=hero(w);p.level=30;p.professions={smith:90};I.add(p,"frostiron",4);I.add(p,"plate",2);
 const recipe=I.recipes.find(r=>r.name==="서리철 투구");assert.ok(recipe);S.action(w,"craft",recipe.id);
 const it=p.bag.find(i=>i.label===recipe.name);assert.ok(it&&it.rank===5&&it.level===28&&it.maker===p.nick);
});

test('NPC-only network stays bounded while human connections and strongest friendships survive',()=>{
 const w=world(),p=hero(w),bots=w.social.players.filter(q=>q.id!=="self");R.remember(w,p,bots[0],"talk","인사");
 for(let n=0;n<7;n++)R.remember(w,bots[0],bots[1],"clear","함께 공략");
 for(let i=0;i<bots.length;i++)for(let j=i+1;j<bots.length;j++)R.remember(w,bots[i],bots[j],"talk","인사");
 assert.equal(Object.keys(w.social.relationships.edges).length,1401);assert.ok(R.get(w,p,bots[0]));assert.ok(R.score(w,bots[0],bots[1])>=70);R.check(w);
});
