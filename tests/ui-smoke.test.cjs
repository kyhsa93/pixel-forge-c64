// Lightweight DOM contract test; no third-party dependencies or browser needed.
// It exercises startup and all view renderers. Visual layout is not tested here.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
class ClassList{constructor(){this.s=new Set()}toggle(k,v){if(v===undefined)v=!this.s.has(k);v?this.s.add(k):this.s.delete(k);return v}add(k){this.s.add(k)}remove(k){this.s.delete(k)}}
const ctx=()=>new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get(t,k){return k in t?t[k]:()=>{}},set(t,k,v){t[k]=v;return true}});
class Element{
 constructor(tag='div'){this.tagName=tag;this.dataset={};this.children=[];this.style={setProperty:(k,v)=>this.style[k]=v};this.classList=new ClassList();this.attributes={};this.value='';this.hidden=false;this.checked=true;this.clientWidth=800;this.clientHeight=520;this.scrollLeft=0;this.scrollTop=0;this.width=640;this.height=245;this.innerHTML='';this.textContent='';this.open=false}
 append(...nodes){this.children.push(...nodes);if(this.tagName==='select'&&!this.value&&this.children.length)this.value=this.children[0].value}
 appendChild(n){this.append(n);return n}insertBefore(n,r){this.children.unshift(n);if(this.tagName==='select')this.value=n.value;return n}
 replaceChildren(){this.children=[]}get options(){return this.children}get firstChild(){return this.children[0]||null}
 setAttribute(k,v){this.attributes[k]=String(v)}addEventListener(k,v){this['on'+k]=v}
 getContext(){return this.context||(this.context=ctx())}getBoundingClientRect(){return {width:800*parseFloat(this.style.width||'100')/100,height:520}}
 click(){this.onclick?.({target:this})}closest(){return this}focus(){}showModal(){this.open=true}close(){this.open=false}
 remove(){}
}
test('standalone HTML starts, advances, persists and renders all 7 views and simulated multiplayer controls',async()=>{
 const ids={};for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const e=new Element(m[1]);e.id=m[2];ids[e.id]=e}
 const nav=['world','economy','factions','people','players','chronicle','incidents'].map(v=>Object.assign(new Element('button'),{dataset:{view:v}}));
 const layers=['political','terrain','economy'].map(v=>Object.assign(new Element('button'),{dataset:{layer:v}}));
 const speeds=[1,10,100].map(v=>Object.assign(new Element('button'),{dataset:{speed:''+v}}));
 const listeners={},storage=new Map();
 const doc={hidden:false,body:new Element('body'),getElementById:id=>ids[id],createElement:tag=>new Element(tag),querySelectorAll:q=>q==='.view'?nav.map(n=>ids['view-'+n.dataset.view]):q==='[data-view]'?nav:q==='[data-marker]'?ids.markers.children:q==='[data-speed]'?speeds:q==='[data-layer]'?layers:[],addEventListener:(n,f)=>(listeners[n]??=[]).push(f)};
 let now=new Date(2027,0,2,19,0,0).getTime(),interval;class FakeDate extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 const context={document:doc,console,Intl,Uint8ClampedArray,Int8Array,Math,Date:FakeDate,JSON,performance:{now:()=>1},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},Option:function(t,v){return Object.assign(new Element('option'),{textContent:t,value:v})},setTimeout:()=>0,clearTimeout:()=>{},setInterval:f=>{interval=f},confirm:()=>true,URL,Blob};
 context.window=context;context.globalThis=context;context.scrollTo=()=>{};context.addEventListener=()=>{};
 vm.createContext(context);for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
 assert.equal(ids.worldDate.textContent,'2027.01.02 19:00:00');assert.equal(ids.metricPop.textContent,'354');assert.equal(ids.markers.children.length,12);assert.match(ids.cityDetail.innerHTML,/서리관문/);assert.match(ids.incidentPreview.innerHTML,/incident-mini/);
 const click=b=>listeners.click.forEach(f=>f({target:b}));
 ids.nextMonth.click();assert.equal(ids.worldDate.textContent,'2027.01.03 19:00:00');assert.match(ids.clockHint.textContent,/테스트 복사본/);assert.equal(JSON.parse(storage.get('frostmarch.local.world.v1')).day,1);click(speeds[0]);assert.equal(ids.worldDate.textContent,'2027.01.02 19:00:00');now+=3600000;interval();assert.equal(ids.worldDate.textContent,'2027.01.02 20:00:00');assert.equal(JSON.parse(storage.get('frostmarch.local.world.v1')).day,1);
 click(nav[1]);assert.match(ids.marketTable.innerHTML,/서리관문/);assert.match(ids.caravanTable.innerHTML,/\d/);
 click(nav[2]);assert.match(ids.factionCards.innerHTML,/은빛 맹약/);assert.match(ids.relationTable.innerHTML,/관계 점수/);
 click(nav[3]);assert.match(ids.npcTable.innerHTML,/data-npc/);assert.match(ids.npcDetail.innerHTML,/행동 이력/);
 click(nav[4]);assert.match(ids.vpTable.innerHTML,/data-vp/);assert.match(ids.socialMetrics.innerHTML,/접속 중/);
 ids.heroName.value='테스트모험가';ids.heroRace.value='인간';ids.heroClass.value='guardian';ids.heroCity.value='frostgate';ids.createHero.click();assert.match(ids.heroBody.innerHTML,/테스트모험가/);
 ids.chatChannel.value='world';ids.chatInput.value='안녕하세요';ids.sendChat.click();assert.match(ids.chatMessages.innerHTML,/안녕하세요/);assert.match(ids.chatMessages.innerHTML,/반갑습니다/);
 const synthetic=(dataset)=>Object.assign(new Element('button'),{dataset});
 click(nav[6]);assert.match(ids.incidentCards.innerHTML,/공동 대응|새 사건/);assert.match(ids.incidentPlayer.innerHTML,/테스트모험가/);click(nav[4]);
 click(synthetic({vp:'vp1'}));assert.match(ids.vpDetail.innerHTML,/성격 · 사회적 관계/);assert.match(ids.vpDetail.innerHTML,/나와의 관계/);
 click(synthetic({socialTab:'relationships'}));assert.match(ids.relationshipPanel.innerHTML,/나의 인맥/);assert.match(ids.relationshipList.innerHTML,/대화|인맥/);
 ids.relationshipFilter.value='bookmark';ids.relationshipFilter.onchange();assert.match(ids.relationshipList.innerHTML,/인맥/);
 ids.relationshipFilter.value='';ids.relationshipFilter.onchange();
 click(synthetic({socialTab:'party'}));assert.match(ids.partyList.innerHTML,/party-card|모집 중인 파티가 없습니다/);
 click(synthetic({socialTab:'guild'}));assert.match(ids.guildList.innerHTML,/서리의 등불/);click(synthetic({socialAct:'guild',arg:'g1'}));assert.match(ids.guildMission.innerHTML,/주간 공동 목표/);assert.match(ids.guildMission.innerHTML,/공헌 인장/);
 click(synthetic({socialTab:'reputation'}));assert.match(ids.reputationPanel.innerHTML,/은빛 맹약/);assert.match(ids.reputationPanel.innerHTML,/세력 평판 및 보상/);assert.match(ids.reputationPanel.innerHTML,/우호 혜택/);assert.match(ids.reputationPanel.innerHTML,/동맹 혜택/);for(const rank of ["적대적","중립","우호","동맹"])assert.ok(ids.reputationPanel.innerHTML.includes(rank));assert.doesNotMatch(ids.reputationPanel.innerHTML,/확고한 동맹|친근|존경/);
 click(synthetic({socialTab:'gear'}));assert.match(ids.gearPanel.innerHTML,/주무기/);assert.match(ids.gearPanel.innerHTML,/장비 가방/);assert.match(ids.gearPanel.innerHTML,/보석 소켓/);assert.match(ids.gearPanel.innerHTML,/세트 효과/);click(synthetic({gearSelect:"head"}));assert.match(ids.gearPanel.innerHTML,/마법부여/);
 click(synthetic({socialTab:'quests'}));assert.match(ids.questPanel.innerHTML,/지역 의뢰/);click(synthetic({socialAct:'questAccept',arg:'daily:gather'}));assert.match(ids.questPanel.innerHTML,/진행 중/);
 click(synthetic({socialTab:'craft'}));assert.match(ids.professionPanel.innerHTML,/채광/);click(synthetic({socialAct:'learn',arg:'mining'}));assert.match(ids.professionPanel.innerHTML,/숙련도/);click(synthetic({socialAct:'gatherProf',arg:'mining'}));assert.match(ids.heroBody.innerHTML,/전문 채집 진행 중/);now+=30000;interval();assert.match(ids.professionPanel.innerHTML,/광석|원석/);
 click(synthetic({socialTab:'dungeons'}));assert.match(ids.dungeonPanel.innerHTML,/얼어붙은 문지기/);assert.match(ids.dungeonPanel.innerHTML,/영웅 모집/);
 click(synthetic({socialTab:"pvp"}));assert.match(ids.pvpPanel.innerHTML,/투기장/);assert.match(ids.pvpPanel.innerHTML,/전장/);assert.match(ids.pvpPanel.innerHTML,/시즌 순위/);
 click(synthetic({socialTab:"raids"}));assert.match(ids.raidPanel.innerHTML,/빙하 심연의 요새/);assert.match(ids.raidPanel.innerHTML,/망각의 왕좌/);assert.match(ids.raidPanel.innerHTML,/주간 초기화/);assert.match(ids.raidPanel.innerHTML,/길드 우선 모집/);
 click(synthetic({socialTab:'collection'}));assert.match(ids.collectionPanel.innerHTML,/겨울왕의 마지막 맹세/);ids.collectionStatus.value='owned';ids.collectionStatus.onchange();assert.match(ids.collectionPanel.innerHTML,/표시할 수집품이 없습니다/);
 click(synthetic({socialTab:'achievements'}));assert.match(ids.achievementPanel.innerHTML,/첫 번째 의뢰/);
 ids.auctionSlot.value='';click(synthetic({socialTab:'auction'}));assert.match(ids.auctionTable.innerHTML,/data-social-act="buy"|해당 품목이 없습니다/);assert.match(ids.auctionSummary.innerHTML,/재료 판매/);
 click(nav[5]);assert.match(ids.chronicle.innerHTML,/제 \d+일/);
 click(nav[0]);ids.markers.children[4].click();assert.match(ids.cityDetail.innerHTML,/적석 채석장/);
 click(layers[2]);assert.match(ids.mapLegend.innerHTML,/위기/);ids.zoomIn.click();assert.notEqual(ids.mapInner.style.width,'100%');
 click(speeds[1]);now+=1000;interval();assert.equal(ids.worldDate.textContent,"2027.01.02 20:00:40");click(speeds[2]);now+=1000;interval();assert.equal(ids.worldDate.textContent,"2027.01.02 20:02:20");click(speeds[0]);assert.equal(ids.worldDate.textContent,"2027.01.02 20:00:32");
 ids.newWorldBtn.click();ids.newSeed.value='smoke-new';ids.confirmNew.click();assert.equal(ids.worldDate.textContent,'2027.01.02 20:00:32');assert.equal(ids.seedText.textContent,'smoke-new');
 click(nav[4]);ids.heroName.value='새모험가';ids.heroRace.value='인간';ids.heroClass.value='guardian';ids.heroCity.value='frostgate';ids.createHero.click();
 click(nav[6]);const ws=JSON.parse(storage.get('frostmarch.local.world.v1'));const incident=ws.worldEvents.active.find(e=>e.city==='frostgate');assert.ok(incident);assert.match(ids.incidentCards.innerHTML,/길드별 기여/);
 click(synthetic({socialAct:'eventHelp',arg:incident.id}));assert.match(ids.incidentPlayer.innerHTML,/월드 이벤트 대응/);
 click(synthetic({socialAct:'cancelActivity'}));assert.doesNotMatch(ids.incidentPlayer.innerHTML,/월드 이벤트 대응/);
 // Import a reproducible save with a hostile destination; the public UI must display and drive the actual encounter.
 const E=context.Frost,fixture=E.restore(storage.get('frostmarch.local.world.v1')),hero=E.social.self(fixture);
 E.allegiances.person(fixture,hero).reputation.vale=-100;for(const d of Object.values(fixture.diplomacy)){d.score=20;d.status="peace"}
 E.social.action(fixture,"travel","greenbough");const arrival=hero.travel.endsAt,data=E.serialize(fixture);
 await ids.importFile.onchange({target:{files:[{size:data.length,text:async()=>data}]}});
 click(nav[0]);now=Math.ceil(arrival/60000)*60000;interval();
 assert.equal(ids.guardCombat.hidden,false);assert.match(ids.guardCombat.innerHTML,/경비병 전투 진행 중/);assert.match(ids.guardCombat.innerHTML,/전투 체력/);assert.match(ids.guardCombat.innerHTML,/전투 이탈/);
 click(synthetic({socialAct:'combatTactic',arg:'defend'}));assert.match(ids.guardCombat.innerHTML,/방어 중 · 자동 공방/);
 now+=6000;interval();assert.match(ids.guardCombat.innerHTML,/받은 피해 8/);assert.match(ids.guardCombat.innerHTML,/92\/100/);
 click(synthetic({socialAct:'combatLeave'}));assert.match(ids.guardCombat.innerHTML,/전투 이탈/);
 const saved=JSON.parse(storage.get('frostmarch.local.world.v1'));assert.equal(saved.allegiances.players.self.patrol.combat,null);assert.equal(saved.allegiances.players.self.patrol.lastCombat.result,'leave');
 click(nav[4]);click(synthetic({socialTab:"talents"}));assert.match(ids.talentPanel.innerHTML,/사용 가능 특성 포인트/);assert.match(ids.talentPanel.innerHTML,/수호 의지/);assert.match(ids.talentPanel.innerHTML,/강철 장벽/);
 click(synthetic({socialAct:"talentSpend",arg:"guardian:0:0"}));assert.match(ids.talentPanel.innerHTML,/1\/3/);
 click(synthetic({socialAct:"solo"}));assert.match(ids.heroBody.innerHTML,/필드 전투/);assert.match(ids.heroBody.innerHTML,/수호 의지/);click(synthetic({socialAct:"battleSkill",arg:"shieldbreak"}));assert.match(ids.heroBody.innerHTML,/다음 공방 예약: 방패 격파/);assert.match(ids.heroBody.innerHTML,/적 체력/);
 click(synthetic({socialAct:"battleTactic",arg:"defend"}));now+=6000;interval();assert.match(ids.heroBody.innerHTML,/공방 1\/15/);assert.match(ids.heroBody.innerHTML,/방패 격파 사용/);assert.match(ids.heroBody.innerHTML,/피해/);
 click(synthetic({socialAct:"cancelActivity"}));assert.doesNotMatch(ids.heroBody.innerHTML,/공방 1\/15/);
 // Reproducible eligible high-level roster for an actual UI match and objective action.
 const pw=E.restore(storage.get("frostmarch.local.world.v1")),pp=E.social.self(pw);pw.social.parties=[];pw.social.raids.groups=[];pw.social.pvp.matches=[];pw.social.pvp.queue=null;
 for(const bot of pw.social.players){delete bot.raid;delete bot.pvp;bot.party=null;bot.travel=null;bot.level=30;bot.online=true;bot.nextActionAt=now+86400000;}
 pw.social.pvp.nextRecruitAt=now+86400000;pw.social.raids.nextRecruitAt=now+86400000;
 const pdata=E.serialize(pw);await ids.importFile.onchange({target:{files:[{size:pdata.length,text:async()=>pdata}]}});
 click(nav[4]);click(synthetic({socialTab:"pvp"}));click(synthetic({socialAct:"pvpQueue",arg:"battleground"}));assert.match(ids.pvpPanel.innerHTML,/매칭 대기 중/);
 now+=60000;interval();assert.match(ids.pvpPanel.innerHTML,/붉은 팀/);assert.match(ids.pvpPanel.innerHTML,/푸른 팀/);assert.match(ids.pvpPanel.innerHTML,/중앙 성물대/);
 click(synthetic({socialAct:"pvpObjective",arg:"center"}));assert.match(ids.pvpPanel.innerHTML,/이동 예약/);now+=10000;interval();assert.match(ids.pvpPanel.innerHTML,/내 전술/);
 click(synthetic({socialAct:"pvpLeave"}));assert.match(ids.pvpPanel.innerHTML,/패배/);assert.equal(JSON.parse(storage.get("frostmarch.local.world.v1")).social.pvp.records.self.battleground.losses,1);

});
