/* Quest journal, dungeon rewards, collection and achievements. All records are local. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const rows=[
["frostgate","서리무덤 회랑","얼어붙은 문지기","빙벽의 문장","묘실의 은고리","겨울왕의 마지막 맹세","neck","ring1","charm","성문 밖 시체의 행렬"],
["ironhall","버려진 깊은맥 광산","맥철 거인","깊은맥의 인장","철광의 수호 허리띠","대지심장의 파편","ring2","waist","charm","무너진 갱도"],
["whiteharbor","난파선 동굴","조수에 잠긴 선장","조난자의 나침반","밀물의 목걸이","폭풍항해자의 별","charm","neck","ring1","사라진 항해자"],
["ashpeak","재바람 성채","불씨의 집정관","재바람 발걸음","검댕의 고리","꺼지지 않는 화로","feet","ring1","charm","재가 된 보급로"],
["bloodstone","붉은 협곡 심장부","핏빛바위 파수꾼","붉은 돌의 손길","협곡의 전투띠","심홍의 심장","hands","waist","neck","협곡의 경계선"],
["windcamp","바람칼날 굴","돌풍의 우두머리","돌풍의 깃장식","바람을 걷는 장화","폭풍의 눈동자","head","feet","charm","폭풍 속 길잡이"],
["greenbough","뒤틀린 뿌리 숲","가시뿌리 군주","새싹의 맹세","뿌리의 수호 고리","천년숲의 씨앗","neck","ring2","charm","뒤틀린 숲길"],
["larkvale","종달골 지하성소","침묵의 성가대장","여명의 성가","성소의 어깨장식","첫 노래의 기억","ring1","shoulders","charm","끊어진 종소리"],
["moonwatch","달그늘 고성","달그늘의 공작","달빛의 장갑","야월의 인장","밤하늘의 파수별","hands","ring2","neck","달 아래의 순찰"],
["palehold","창백한 지하궁","백골의 섭정","창백한 관문열쇠","지하궁의 흉갑","잊힌 왕좌의 보석","charm","armor","ring2","지하궁의 소문"],
["lantern","꺼지지 않는 묘실","등불을 든 망령","망령의 천조각","마지막 등불","영원의 불꽃","legs","charm","neck","되살아난 안식처"],
["mistcross","안개 밑 폐수로","안개의 괴수","이끼 낀 장화","안개 사냥꾼의 가면","새벽안개의 정수","feet","head","charm","안개 너머의 흔적"]
];
const DUNGEONS=Object.fromEntries(rows.map(r=>[r[0],{id:r[0],name:r[1],boss:r[2],loot:[0,1,2].map(i=>r[0]+":"+(i+1)),story:r[9]}]));
const LOOT=Object.fromEntries(rows.flatMap(r=>[0,1,2].map(i=>[r[0]+":"+(i+1),{id:r[0]+":"+(i+1),city:r[0],name:r[3+i],slot:r[6+i],rank:3+i,level:[8,18,30][i],power:[46,77,95][i],rates:i===0?{normal:25,heroic:32}:i===1?{normal:7,heroic:19}:{normal:0,heroic:4}}])));
const MODES={normal:"일반",heroic:"영웅"};
const HERO_POWER=125;
const round=n=>Math.round(n*100)/100;
const log=(w,p,t)=>{p.history.unshift({day:w.day,text:t});p.history=p.history.slice(0,18)};
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const quests=[];
const addQuest=(id,name,kind,event,target,reward,extra={})=>quests.push({id,name,kind,event,target,reward,...extra});
for(const d of Object.values(DUNGEONS)){
 addQuest("region:"+d.id+":1",d.story,"region","hunt",2,{gold:30,xp:100,seals:1},{city:d.id,description:"지역을 위협하는 적을 토벌하고 정찰 보고서를 가져오세요."});
 addQuest("region:"+d.id+":2",d.boss+" 토벌","region","clear",1,{gold:65,xp:210,seals:3},{city:d.id,requires:"region:"+d.id+":1",description:d.name+"의 우두머리를 처치하고 귀환하세요."});
}
addQuest("daily:hunt","오늘의 정찰","daily","hunt",1,{gold:8,xp:30,seals:0},{description:"어느 지역에서든 필드 사냥 1회"});
addQuest("daily:gather","보급품 조달","daily","gather",4,{gold:8,xp:25,seals:0},{description:"채집 전문 기술로 재료 4개 획득"});
addQuest("daily:craft","장인의 납품","daily","craft",1,{gold:10,xp:30,seals:0},{description:"전문 기술로 아이템 1회 제작"});
addQuest("daily:trade","상인의 약속","daily","trade",1,{gold:8,xp:20,seals:0},{description:"경매장에서 실거래 1회 체결"});
addQuest("weekly:clear","북부의 방패","weekly","clear",3,{gold:75,xp:250,seals:5},{description:"던전 난이도와 무관하게 3회 클리어"});
addQuest("weekly:heroic","영웅들의 시험","weekly","heroic",2,{gold:110,xp:350,seals:8},{level:30,description:"영웅 던전 2회 클리어"});
const QUESTS=Object.fromEntries(quests.map(q=>[q.id,q]));
const period=(w,q)=>q.kind==="daily"?(w.clock?w.clock.dailyKey:w.day):q.kind==="weekly"?(w.clock?w.clock.weekKey:Math.floor((w.day-1)/7)):0;
const until=(w,q)=>q.kind==="region"?null:w.clock?T.format(T.nextReset(w.clock.now,q.kind==="weekly")-w.clock.now):(q.kind==="daily"?1:7-(w.day-1)%7)+"일";
function init(w){w.social.progress={rng:(w.social.rng^0xa9f7160b)>>>0||1,stats:{questClaims:0,heroicRuns:0,uniqueDrops:0,legendDrops:0,achievementUnlocks:0,exchanges:0}}}
function initPlayer(w,p){p.progress={active:{},completed:{},claims:0,seals:0,collection:{},dungeons:{},visited:{[p.home]:w.day,[p.city]:w.day},achievements:{},title:null}}
function migrate(w){init(w);for(const p of w.social.players)initPlayer(w,p);for(const g of w.social.parties)g.difficulty="normal";w.social.version=3}
function roll(w){let x=w.social.progress.rng;x^=x<<13;x^=x>>>17;x^=x<<5;w.social.progress.rng=x>>>0||1;return w.social.progress.rng/4294967296*100}
function reset(w,p){for(const [id,a] of Object.entries(p.progress.active)){const q=QUESTS[id];if(q&&q.kind!=="region"&&a.period!==period(w,q))delete p.progress.active[id]}for(const [id,a] of Object.entries(p.progress.completed)){const q=QUESTS[id];if(q&&q.kind!=="region"&&a.period!==period(w,q))delete p.progress.completed[id]}}
const busy=T.busy;
function status(w,p,q){
 if(!p)return "locked";
 const x=p.progress,a=x.active[q.id],c=x.completed[q.id],n=period(w,q);
 if(c?.period===n)return "claimed";
 if(a?.period===n)return a.value>=q.target?"ready":"active";
 if(p.level<(q.level||1)||q.requires&&!x.completed[q.requires])return "locked";
 return "available"
}
function accept(w,p,id){const q=QUESTS[id];if(!q||busy(p)||status(w,p,q)!=="available"||q.city&&q.city!==p.city)throw Error("퀘스트 수락 조건을 확인하세요.");
 if(Object.keys(p.progress.active).length>=12)throw Error("진행 중인 퀘스트는 최대 12개입니다.");
 p.progress.active[id]={value:0,period:period(w,q),day:w.day};log(w,p,q.name+" 수락");return true
}
function abandon(w,p,id){if(!QUESTS[id]||!p.progress.active[id])throw Error("진행 중인 퀘스트가 없습니다.");delete p.progress.active[id]}
function event(w,p,type,value=1,city=p.city){if(!p.progress)return;for(const [id,a] of Object.entries(p.progress.active)){const q=QUESTS[id];if(q&&a.period===period(w,q)&&q.event===type&&(!q.city||q.city===city))a.value=Math.min(q.target,a.value+value)}}
function claim(w,p,id,xp){const q=QUESTS[id];if(!q||busy(p)||status(w,p,q)!=="ready"||q.city&&q.city!==p.city)throw Error("완료 조건 또는 보상 수령 장소를 확인하세요.");
 delete p.progress.active[id];p.progress.completed[id]={period:period(w,q),day:w.day};p.gold=round(p.gold+q.reward.gold);p.progress.seals+=q.reward.seals;p.progress.claims++;w.social.progress.stats.questClaims++;xp(q.reward.xp);log(w,p,q.name+" 완료 · "+q.reward.gold+"금 / 인장 "+q.reward.seals);}
function visit(w,p,city){if(!p.progress.visited[city])p.progress.visited[city]=w.day}
function recordItem(w,p,it){const d=LOOT[it?.unique];if(!d||!p.progress)return false;const c=p.progress.collection[d.id];if(c)c.count++;else{p.progress.collection[d.id]={day:w.day,count:1};log(w,p,"새 수집품: "+d.name)}return !c}
function dungeonRecord(p,id){return p.progress.dungeons[id]||{normal:0,heroic:0,rareDry:0,epicDry:0,legendDry:0}}
const canHeroic=(p,I)=>p.level===30&&I.power(p)>=HERO_POWER;
function grant(w,p,id,I,source){
 const d=LOOT[id];if(!d||!I.canReceive(w,p))return null;
 const it=I.make(w,p,d.slot,d.level,d.rank,source,{type:"공용",label:d.name,level:d.level,power:d.power});it.unique=id;
 if(!I.receive(w,p,it))return null;recordItem(w,p,it);return it
}
function clear(w,p,city,mode,I){
 const d=DUNGEONS[city];if(!d)return null;const hero=mode==="heroic",r=p.progress.dungeons[city]||(p.progress.dungeons[city]=dungeonRecord(p,city));r[hero?"heroic":"normal"]++;
 event(w,p,"clear",1,city);if(hero){event(w,p,"heroic",1,city);p.progress.seals+=2;w.social.progress.stats.heroicRuns++}
 r.rareDry++;r.epicDry++;if(hero)r.legendDry++;
 const x=roll(w);let id=null;
 if(hero&&(r.legendDry>=30||x<4))id=d.loot[2];
 else if(r.epicDry>=12||x<(hero?23:7))id=d.loot[1];
 else if(r.rareDry>=6||x<(hero?55:32))id=d.loot[0];
 if(!id)return null;
 const it=grant(w,p,id,I,d.name+" · "+MODES[mode]);if(!it)return null;
 r.rareDry=0;if(it.rank>=4)r.epicDry=0;if(it.rank===5)r.legendDry=0;
 w.social.progress.stats.uniqueDrops++;if(it.rank===5)w.social.progress.stats.legendDrops++;log(w,p,it.label+" 획득");return it
}
const cost=id=>[0,0,0,10,25,65][LOOT[id]?.rank]||0;
function exchange(w,p,id,I){const d=LOOT[id];if(!d||busy(p)||p.city!==d.city||!I.canReceive(w,p)||p.progress.seals<cost(id))throw Error("해당 거점, 인장 및 수령 공간을 확인하세요.");
 const r=dungeonRecord(p,d.city),runs=r.normal+r.heroic;if(d.rank===3&&runs<3||d.rank===4&&runs<8||d.rank===5&&(r.heroic<15||!canHeroic(p,I)))throw Error("해당 던전 공략 횟수가 부족합니다.");
 if(p.progress.collection[id])throw Error("이미 수집한 아이템입니다.");const it=grant(w,p,id,I,"탐험 인장 교환");if(!it)throw Error("장비를 받을 수 없습니다.");p.progress.seals-=cost(id);w.social.progress.stats.exchanges++;return it
}
const ACH=[
 ["first-quest","첫 번째 의뢰",10,"퀘스트 1개 보상 수령",1,p=>p.progress.claims,"새내기 모험가"],
 ["quest-20","신뢰받는 해결사",20,"퀘스트 20개 보상 수령",20,p=>p.progress.claims,"해결사"],
 ["quest-100","변경의 해결사",50,"퀘스트 100개 보상 수령",100,p=>p.progress.claims,"변경의 해결사"],
 ["regional","북부의 수호자",60,"지역 연계 퀘스트 24개 완료",24,p=>Object.keys(p.progress.completed).filter(k=>k.startsWith("region:")).length,"북부의 수호자"],
 ["level30","성장 여정의 끝",25,"30레벨 달성",30,p=>p.level,"노련한 모험가"],
 ["mastery","끝나지 않은 여정",30,"만렙 숙련 경험치 3,000",3000,p=>p.mastery,"불굴의 모험가"],
 ["first-clear","첫 번째 승리",10,"던전 1회 클리어",1,p=>p.clears,"정복의 시작"],
 ["clear-25","베테랑 공략대",25,"던전 25회 클리어",25,p=>p.clears,"베테랑"],
 ["clear-100","전장의 역사가",50,"던전 100회 클리어",100,p=>p.clears,"전장의 역사가"],
 ["heroic-1","영웅의 자격",20,"영웅 던전 1회 클리어",1,p=>Object.values(p.progress.dungeons).reduce((n,r)=>n+r.heroic,0),"영웅"],
 ["heroic-25","극한의 시험",50,"영웅 던전 25회 클리어",25,p=>Object.values(p.progress.dungeons).reduce((n,r)=>n+r.heroic,0),"극한의 정복자"],
 ["all-dungeons","던전 순례자",45,"모든 던전 1회 이상 공략",12,p=>Object.values(p.progress.dungeons).filter(r=>r.normal+r.heroic>0).length,"던전 순례자"],
 ["all-heroic","겨울을 정복한 자",100,"모든 영웅 던전 공략",12,p=>Object.values(p.progress.dungeons).filter(r=>r.heroic>0).length,"겨울을 정복한 자"],
 ["collect-1","첫 보물",10,"고유 수집품 1종",1,p=>Object.keys(p.progress.collection).length,"수집가"],
 ["collect-12","유물 사냥꾼",30,"고유 수집품 12종",12,p=>Object.keys(p.progress.collection).length,"유물 사냥꾼"],
 ["collect-36","살아 있는 박물관",100,"고유 수집품 36종",36,p=>Object.keys(p.progress.collection).length,"박물관의 주인"],
 ["legend","전설을 품은 자",50,"전설 수집품 1종",1,p=>Object.keys(p.progress.collection).filter(id=>LOOT[id].rank===5).length,"전설을 품은 자"],
 ["craft-20","숙련 장인",20,"아이템 20번 제작",20,p=>p.crafted,"숙련 장인"],
 ["skill-100","거장의 손길",30,"전문 기술 하나 숙련도 100",100,p=>Math.max(0,...Object.values(p.professions)),"거장"],
 ["merchant","시장 전문가",25,"경매 구매·판매 50회",50,p=>p.sales+p.purchases,"시장 전문가"],
 ["explore","북부의 여행자",30,"12개 거점 방문",12,p=>Object.keys(p.progress.visited).length,"북부의 여행자"],
 ["friend","함께하는 여정",15,"친구 5명 등록",5,p=>p.friends.length,"동료의 벗"]
].map(([id,name,points,description,target,value,title])=>({id,name,points,description,target,value,title}));
const ACHIEVEMENTS=Object.fromEntries(ACH.map(a=>[a.id,a]));
function update(w,p,notify=()=>{}){for(const a of ACH)if(!p.progress.achievements[a.id]&&a.value(p)>=a.target){p.progress.achievements[a.id]=w.day;w.social.progress.stats.achievementUnlocks++;log(w,p,"업적 달성: "+a.name);notify(a)}}
function points(p){return Object.keys(p.progress.achievements).reduce((n,id)=>n+(ACHIEVEMENTS[id]?.points||0),0)}
function setTitle(p,id){if(id===""){p.progress.title=null;return}if(!ACHIEVEMENTS[id]||!p.progress.achievements[id])throw Error("달성한 업적의 칭호만 사용할 수 있습니다.");p.progress.title=id}
function bot(w,p,xp){
 if(busy(p))return;reset(w,p);
 for(const id of Object.keys(p.progress.active))if(QUESTS[id].kind==="region"&&QUESTS[id].city!==p.city&&w.day-p.progress.active[id].day>20&&p.progress.active[id].value<QUESTS[id].target)delete p.progress.active[id];
 for(const q of quests)if(status(w,p,q)==="ready"&&(!q.city||q.city===p.city))claim(w,p,q.id,xp);
 for(const q of quests)if(status(w,p,q)==="available"&&(!q.city||q.city===p.city)&&Object.keys(p.progress.active).length<12){
   if(q.event==="gather"&&!Object.keys(p.professions).some(k=>["mining","herbalism","skinning"].includes(k)))continue;
   if(q.event==="craft"&&!Object.keys(p.professions).some(k=>!["mining","herbalism","skinning"].includes(k)))continue;
   accept(w,p,q.id)
 }
}
function botExchange(w,p,I){const d=DUNGEONS[p.city];if(!d||busy(p))return false;const r=dungeonRecord(p,d.id);for(const id of [...d.loot].reverse()){const x=LOOT[id];if(p.progress.collection[id]||p.progress.seals<cost(id))continue;const n=r.normal+r.heroic;if(x.rank===3&&n<3||x.rank===4&&n<8||x.rank===5&&(r.heroic<15||!canHeroic(p,I)))continue;exchange(w,p,id,I);return true}return false}
function goal(p){const id=p.city,r=dungeonRecord(p,id);if(p.level>=30&&r.heroic<15)return "영웅 던전 수집";if(!p.progress.collection[DUNGEONS[id]?.loot[0]])return "고유 전리품 수집";return "업적·던전 정복"}
function check(w){
 const s=w.social.progress,integer=n=>Number.isSafeInteger(n)&&n>=0,day=n=>integer(n)&&n>=1&&n<=w.day,obj=x=>x&&typeof x==="object"&&!Array.isArray(x),keys=(x,allowed)=>obj(x)&&Object.keys(x).every(k=>own(allowed,k));
 if(!s||!integer(s.rng)||s.rng<1||s.rng>4294967295||!obj(s.stats)||["questClaims","heroicRuns","uniqueDrops","legendDrops","achievementUnlocks","exchanges"].some(k=>!integer(s.stats[k])))throw Error("모험 진행 저장 오류");
 for(const p of w.social.players){const z=p.progress;if(!z||!integer(z.claims)||!integer(z.seals)||!keys(z.active,QUESTS)||Object.keys(z.active).length>12||!keys(z.completed,QUESTS)||!keys(z.collection,LOOT)||!keys(z.dungeons,DUNGEONS)||!keys(z.visited,DUNGEONS)||!keys(z.achievements,ACHIEVEMENTS)||z.title!==null&&!own(z.achievements,z.title))throw Error("모험 일지 데이터 오류");
 for(const [id,a] of Object.entries(z.active)){const q=QUESTS[id];if(!a||!integer(a.value)||a.value>q.target||a.period!==period(w,q)||!day(a.day)||own(z.completed,id))throw Error("퀘스트 상태 오류")}
 for(const [id,a] of Object.entries(z.completed))if(!a||a.period!==period(w,QUESTS[id])||!day(a.day))throw Error("퀘스트 완료 기록 오류");
 for(const c of Object.values(z.collection))if(!c||!day(c.day)||!integer(c.count)||!c.count)throw Error("수집 기록 오류");
 for(const r of Object.values(z.dungeons))if(!r||["normal","heroic","rareDry","epicDry","legendDry"].some(k=>!integer(r[k])))throw Error("던전 기록 오류");
 if([...Object.values(z.visited),...Object.values(z.achievements)].some(n=>!day(n)))throw Error("업적·방문 기록 오류");
 }
 for(const g of w.social.parties)if(!own(MODES,g.difficulty)||g.difficulty==="heroic"&&(g.level!==30||g.members.some(id=>w.social.players.find(p=>p.id===id)?.level!==30)))throw Error("던전 난이도 오류");
 const items=[...w.social.players.flatMap(p=>[...Object.values(p.gear),...p.bag,...p.mail]),...w.social.listings.filter(l=>l.kind==="gear").map(l=>l.item)];
 for(const it of items)if(it.unique!==undefined&&(!own(LOOT,it.unique)||LOOT[it.unique].rank!==it.rank||LOOT[it.unique].slot!==it.slot||LOOT[it.unique].name!==it.label))throw Error("고유 장비 식별 오류");
}
const api={period,DUNGEONS,LOOT,MODES,HERO_POWER,QUESTS,quests,ACH,ACHIEVEMENTS,init,initPlayer,migrate,reset,status,until,accept,abandon,event,claim,visit,recordItem,dungeonRecord,canHeroic,clear,exchange,cost,update,points,setTitle,bot,botExchange,goal,check};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostProgress=api;
})(typeof globalThis!=="undefined"?globalThis:this);
