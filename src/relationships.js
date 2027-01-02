/* Local, bounded and deterministic social memories. The graph records real shared actions. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const TYPES={
 sociable:{name:"사교가",desc:"대화와 친구를 사귀는 것을 좋아합니다.",talk:1.7,party:1.15,event:1.15,trade:1,loyalty:55,focus:[3,6]},
 strategist:{name:"신중한 전략가",desc:"익숙한 파티원과 안정적인 공략을 선호합니다.",talk:.75,party:1.35,event:1,trade:.85,loyalty:60,focus:[1,4]},
 explorer:{name:"호기심 많은 탐험가",desc:"새 지역과 유적, 희귀한 발견에 관심이 많습니다.",talk:1,party:.85,event:1.3,trade:.9,loyalty:40,focus:[2,6]},
 merchant:{name:"실리적인 상인",desc:"제작과 경매, 거래 상대와의 신뢰를 중요하게 여깁니다.",talk:1,party:.75,event:.95,trade:1.4,loyalty:45,focus:[5,3]},
 rival:{name:"승부욕 강한 도전자",desc:"도전적인 공략과 경쟁을 좋아하며 실패에 민감합니다.",talk:.8,party:1.4,event:1.25,trade:1,loyalty:42,focus:[4,1]},
 loyal:{name:"의리파",desc:"길드와 익숙한 동료의 공동 목표를 먼저 챙깁니다.",talk:1.25,party:1.15,event:1.25,trade:.9,loyalty:75,focus:[1,3,6]}
};
const KEYS=Object.keys(TYPES),REASONS={talk:"대화",clear:"던전 공략 성공",fail:"던전 공략 실패",eventWin:"월드 이벤트 성공",eventFail:"월드 이벤트 공동 대응",trade:"경매 거래 체결",rival:"경매 경쟁"};
const MAX=100,N=99999,BOT_EDGE_LIMIT=1400,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),own=(o,k)=>Object.hasOwn(o,k);
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const key=(a,b)=>[a,b].sort().join("|"),id=p=>typeof p==="string"?p:p.id;
const get=(w,a,b)=>w.social.relationships?.edges[key(id(a),id(b))]||null;
const score=(w,a,b)=>get(w,a,b)?.score||0;
const type=p=>TYPES[p.temperament]||null;
function temperament(w,p){if(p.id==="self")return null;const preferred={"친목 중시":["sociable","loyal"],"던전 중시":["strategist","rival"],"채집·거래":["merchant","loyal"],"성장 중시":["explorer","rival"]}[p.style]||KEYS;const n=hash(w.seed+"|temperament|"+p.id);return n%4===0?KEYS[(n>>>8)%KEYS.length]:preferred[(n>>>8)%preferred.length]}
function register(w,p){p.temperament=temperament(w,p);p.guildLoyalty=p.guild?(type(p)?.loyalty||50):0}
function init(w){w.social.relationships={version:1,edges:{}};for(const p of w.social.players)register(w,p)}
function tier(n){return n>=70?"절친":n>=35?"친구":n>=12?"좋은 지인":n<=-35?"라이벌":n<=-12?"경쟁 관계":"낯선 사이"}
function contacts(w,p){const out=[];for(const e of Object.values(w.social.relationships.edges)){const other=e.a===p.id?e.b:e.b===p.id?e.a:null;if(other)out.push({id:other,...e})}return out.sort((a,b)=>Math.abs(b.score)-Math.abs(a.score)||b.day-a.day||a.id.localeCompare(b.id))}
const isCompetitor=p=>p.temperament==="rival";
function cooldown(w,last,minutes){if(!last)return true;return w.clock&&last.at!==null?w.clock.now-last.at>=minutes*T.MINUTE:w.day>last.day||!!w.clock&&last.at===null}
function talkReady(w,a,b){return cooldown(w,get(w,a,b)?.lastTalk,30)}
function trimBotGraph(w,edges){
 const entries=Object.entries(edges);if(entries.length<BOT_EDGE_LIMIT)return;
 let count=0,oldest=null;for(const [k,e] of entries){if(e.a==="self"||e.b==="self")continue;count++;
   if(!oldest||Math.abs(e.score)<Math.abs(oldest[1].score)||Math.abs(e.score)===Math.abs(oldest[1].score)&&(e.day<oldest[1].day||e.day===oldest[1].day&&k<oldest[0]))oldest=[k,e];
 }
 if(count<BOT_EDGE_LIMIT||!oldest)return;
 const [k,e]=oldest;delete edges[k];
 if(e.score>=35)for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){const p=w.social.players.find(p=>p.id===a);if(p)p.friends=p.friends.filter(id=>id!==b)}
}
function remember(w,a,b,reason,detail=""){
 if(!a||!b||a.id===b.id||!own(REASONS,reason)||!w.social.relationships)return false;
 const k=key(a.id,b.id),edges=w.social.relationships.edges,old=edges[k],stamp={day:w.day,at:w.clock?.now??null};
 if(reason==="talk"&&!talkReady(w,a,b)||reason==="rival"&&!cooldown(w,old?.lastRival,30))return false;
 if(!old&&a.id!=="self"&&b.id!=="self")trimBotGraph(w,edges);
 const pair=[a.id,b.id].sort(),e=old||{a:pair[0],b:pair[1],score:0,day:w.day,counts:{talk:0,clear:0,fail:0,eventWin:0,eventFail:0,trade:0,rival:0},lastTalk:null,lastRival:null,milestone:null,memories:[]};
 let delta={talk:2,clear:12,fail:isCompetitor(a)||isCompetitor(b)?-3:1,eventWin:6,eventFail:2,trade:2,rival:isCompetitor(a)||isCompetitor(b)?-6:-3}[reason];
 if(reason==="talk"&&(a.temperament==="sociable"||b.temperament==="sociable"))delta++;
 const before=e.score;e.score=clamp(e.score+delta,-MAX,MAX);e.day=w.day;e.counts[reason]=Math.min(N,e.counts[reason]+1);
 if(reason==="talk")e.lastTalk=stamp;if(reason==="rival")e.lastRival=stamp;
 const memory={...stamp,reason,detail:String(detail).slice(0,80),delta:e.score-before};e.memories.unshift(memory);e.memories=e.memories.slice(0,3);if(["clear","eventWin","trade","rival"].includes(reason))e.milestone={...memory};edges[k]=e;
 // Player bookmarks are independent; only bots auto-add genuine friends.
 if(e.score>=35)for(const [p,q] of [[a,b],[b,a]])if(p.id!=="self"&&p.friends.length<30&&!p.friends.includes(q.id))p.friends.push(q.id);
 if(e.score<12)for(const [p,q] of [[a,b],[b,a]])if(p.id!=="self")p.friends=p.friends.filter(x=>x!==q.id);
 return true
}
function guildChange(p,guild){if(p.guild===guild)return;p.guild=guild;p.guildLoyalty=guild?(type(p)?.loyalty||50):0}
function guildBond(p,n=2){if(p.guild)p.guildLoyalty=clamp(p.guildLoyalty+n,0,100)}
function dungeon(w,ps,success,name){for(let i=0;i<ps.length;i++){const a=ps[i];if(a.guild&&ps.some(b=>b!==a&&b.guild===a.guild))guildBond(a,success?2:isCompetitor(a)?-3:-1);for(let j=i+1;j<ps.length;j++)remember(w,a,ps[j],success?"clear":"fail",name)}}
function incident(w,e,success,name){const ps=w.social.players.filter(p=>(e.contributions[p.id]||0)>=4);for(let i=0;i<ps.length;i++){const a=ps[i];if(a.guild&&e.guildContributions[a.guild]?.[a.id]&&ps.some(b=>b!==a&&e.guildContributions[a.guild]?.[b.id]))guildBond(a,success?2:-1);for(let j=i+1;j<ps.length;j++)remember(w,a,ps[j],success?"eventWin":"eventFail",name)}}
function partyPreference(w,p,g){const mates=g.members.map(x=>w.social.players.find(y=>y.id===x)).filter(Boolean);if(!mates.length)return 0;const values=mates.map(x=>score(w,p,x));return Math.max(...values,0)/12+Math.min(...values,0)/20+(mates.some(x=>p.guild&&p.guild===x.guild)?p.guildLoyalty/45:0)+(mates.some(x=>p.friends.includes(x.id))?1:0)+(p.temperament==="rival"&&g.difficulty==="heroic"?2:0)}
function teamwork(w,ps){let total=0,n=0;for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){total+=score(w,ps[i],ps[j]);n++}return n?clamp(total/n/500,-.08,.10):0}
function eventBias(w,p,e){const t=type(p);if(!t)return 1;const allies=w.social.players.filter(x=>x.id!==p.id&&x.online&&!x.travel&&x.city===e.city&&(e.contributions[x.id]||0)>0);let bias=t.event;if(p.temperament==="explorer"&&e.kind==="ruins"||p.temperament==="rival"&&e.kind==="boss"||p.temperament==="merchant"&&["festival","collapse"].includes(e.kind))bias+=.25;if(allies.some(x=>score(w,p,x)>=35))bias+=.25;if(allies.some(x=>p.guild&&p.guild===x.guild))bias+=p.guildLoyalty/250;return bias}
function betterGuild(w,p,guilds){if(!p.guild||p.guildLoyalty>=35)return null;const other=chooseGuild(w,p,guilds);if(other.id===p.guild||!w.social.players.some(q=>q.guild===other.id&&score(w,p,q)>=35))return null;const current=guilds.find(g=>g.id===p.guild);return guildFit(w,p,other,type(p))>=guildFit(w,p,current,type(p))+3?other:null}
function chooseGuild(w,p,guilds){const t=type(p);return [...guilds].sort((a,b)=>guildFit(w,p,b,t)-guildFit(w,p,a,t)||a.id.localeCompare(b.id))[0]}
function guildFit(w,p,g,t){const ps=w.social.players.filter(q=>q.id!==p.id&&q.guild===g.id);return (t?.focus.includes(Number(g.id.slice(1)))?3:0)+Math.max(0,...ps.map(q=>score(w,p,q)/12))+ps.filter(q=>q.online&&q.city===p.city).length*.25}
function tone(p,intent){const k=p.temperament;return intent==="greet"?({sociable:"다음에 같이 놀아요!",strategist:"준비되면 같이 공략해 봐요.",explorer:"새로운 곳을 찾아보는 중이에요.",merchant:"좋은 물건이 있으면 알려 주세요.",rival:"다음에는 기록에 도전해 봅시다.",loyal:"동료가 필요하면 이야기해 주세요."}[k]||""):({sociable:"다 같이 하면 더 재미있죠.",strategist:"무리하지 말고 준비부터 합시다.",explorer:"새로운 발견이라면 관심 있어요.",merchant:"시세도 확인해 보세요.",rival:"더 높은 목표에 도전하고 싶어요.",loyal:"함께 약속한 일은 끝까지 챙길게요."}[k]||"")}
function check(w){
 const s=w.social.relationships,ps=w.social.players,ids=new Set(ps.map(p=>p.id)),obj=v=>v&&typeof v==="object"&&!Array.isArray(v),int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
 if(!s||s.version!==1||!obj(s.edges)||Object.keys(s.edges).length>BOT_EDGE_LIMIT+ps.length-1||Object.values(s.edges).filter(e=>e?.a!=="self"&&e?.b!=="self").length>BOT_EDGE_LIMIT)throw Error("사회적 관계 데이터 오류");
 for(const p of ps)if((p.id==="self"?p.temperament!==null:!own(TYPES,p.temperament))||!int(p.guildLoyalty,0,100)||!p.guild&&p.guildLoyalty!==0)throw Error("성격·길드 충성도 데이터 오류");
 const validStamp=m=>obj(m)&&int(m.day,1,w.day)&&(m.at===null||!!w.clock&&int(m.at,0,w.clock.now));
 for(const [k,e] of Object.entries(s.edges)){
  if(!obj(e)||!ids.has(e.a)||!ids.has(e.b)||e.a>=e.b||k!==key(e.a,e.b)||!int(e.score,-MAX,MAX)||!int(e.day,1,w.day)||!obj(e.counts)||Object.keys(e.counts).length!==Object.keys(REASONS).length||Object.keys(REASONS).some(r=>!int(e.counts[r],0,N))||e.lastTalk!==null&&!validStamp(e.lastTalk)||e.lastRival!==null&&!validStamp(e.lastRival)||!Array.isArray(e.memories)||!e.memories.length||e.memories.length>3)throw Error("사회적 관계 이력 오류");
  if(e.milestone!==null&&(!validStamp(e.milestone)||!["clear","eventWin","trade","rival"].includes(e.milestone.reason)||typeof e.milestone.detail!=="string"||e.milestone.detail.length>80||!int(e.milestone.delta,-MAX,MAX)))throw Error("사회적 주요 기억 오류");
  for(const m of e.memories)if(!validStamp(m)||!own(REASONS,m.reason)||typeof m.detail!=="string"||m.detail.length>80||!int(m.delta,-MAX,MAX))throw Error("사회적 기억 오류");
 }
}
function ensure(w){if(!w.social.relationships)init(w);check(w)}
const api={TYPES,REASONS,type,init,register,ensure,check,get,score,tier,contacts,talkReady,remember,guildChange,guildBond,dungeon,incident,partyPreference,teamwork,eventBias,chooseGuild,betterGuild,tone};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostRelationships=api;
})(typeof globalThis!=="undefined"?globalThis:this);
