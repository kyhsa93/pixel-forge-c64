/* Local competitive matches, deterministic player-vs-player combat, and seasonal ladders. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const B=typeof module!=="undefined"&&module.exports?require("./combat"):root.FrostCombat;
const C=typeof module!=="undefined"&&module.exports?require("./classes"):root.FrostClasses;
const I=typeof module!=="undefined"&&module.exports?require("./items"):root.FrostItems;
const MODES={duel:{name:"결투",size:1,level:1,rounds:12,interval:6*T.SECOND,k:0},arena:{name:"투기장",size:3,level:20,rounds:15,interval:6*T.SECOND,k:32},battleground:{name:"전장",size:5,level:10,rounds:18,interval:10*T.SECOND,k:24}};
const TEAMS=["red","blue"],POINTS={north:"북쪽 초소",center:"중앙 성물대",south:"남쪽 망루"},points=Object.keys(POINTS),SCORE_GOAL=30,QUEUE_TIME=6*T.MINUTE,MAX=3;
const state=w=>w.social.pvp,season=w=>w.clock?Math.floor(T.weekKey(w.clock.now)/4):null;
function nextSeason(w){if(!w.clock)return 0;const remaining=4-((T.weekKey(w.clock.now)%4+4)%4),d=new Date(T.nextReset(w.clock.now,true));d.setDate(d.getDate()+(remaining-1)*7);return +d}
const own=(o,k)=>Object.hasOwn(o,k),clamp=(x,min,max)=>Math.max(min,Math.min(max,x)),hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0||1};
const tally=()=>({wins:0,losses:0,draws:0});
const rated=()=>({rating:1000,peak:1000,...tally(),lifetime:tally()});
const fresh=()=>({duel:tally(),arena:rated(),battleground:rated()});
const record=(w,p)=>state(w)?.records[p.id]||fresh(),write=(w,p)=>state(w).records[p.id]??=fresh();
const played=z=>z.wins+z.losses+z.draws;
const rank=n=>n>=1800?"전설":n>=1550?"백금":n>=1350?"금":n>=1150?"은":"동";
const bracket=l=>l===30?30:Math.floor(l/10)*10;
const matchOf=(w,p)=>p?.pvp&&p.pvp!=="queue"?state(w)?.matches.find(m=>m.id===p.pvp)||null:null;
const queued=w=>state(w)?.queue||null;
const other=team=>team==="red"?"blue":"red";
function ensure(w){if(state(w)===undefined)w.social.pvp={version:1,season:season(w),seq:0,matches:[],queue:null,records:{},history:[],personal:[],archives:[],nextRecruitAt:w.clock?w.clock.now+30*T.MINUTE:0};return state(w)}
function leaders(w,mode){if(!MODES[mode]?.k)return [];return w.social.players.filter(p=>played(record(w,p)[mode])>0).map(p=>({id:p.id,...record(w,p)[mode]})).sort((a,b)=>b.rating-a.rating||b.wins-a.wins||a.id.localeCompare(b.id))}
function available(w,p,core,{queue=false}={}){
 return !!(w.clock&&p?.online&&(!T.busy(p)||queue&&p.pvp==="queue"&&!p.party&&!p.raid&&!p.pending&&!p.travel)&&!core.allegiances.combat(w,p));
}
function canDuel(w,p,q,core){return !!(p&&q&&p.id!==q.id&&available(w,p,core)&&available(w,q,core)&&p.city===q.city&&Math.abs(p.level-q.level)<=4&&state(w).matches.length<MAX)}
function canQueue(w,p,mode,core){return !!(own(MODES,mode)&&MODES[mode].k&&available(w,p,core)&&p.level>=MODES[mode].level&&!state(w).queue)}
function battleFor(w,p){return matchOf(w,p)?.battle||null}
function createBattle(w,mode,red,blue,ops,id){
 const d=MODES[mode],start=w.clock.now,actors=TEAMS.flatMap((team,i)=>(i?blue:red).map((p,j)=>{const a=ops.combatActor(w,p);return {...a,team,point:mode==="battleground"?points[j%3]:null,intent:null,respawnAt:null}}));
 return {version:1,mode,round:0,limit:d.rounds,startedAt:start,endsAt:start+d.rounds*d.interval,rng:hash(w.seed+"|"+id+"|"+start),actors,status:{version:2,effects:[]},score:{red:0,blue:0},control:Object.fromEntries(points.map(p=>[p,null])),result:null,log:[]}
}
const nextRound=b=>b.result?Infinity:b.startedAt+(b.round+1)*MODES[b.mode].interval;
const nearby=(b,a,t)=>b.mode!=="battleground"||a.point===t.point;
const allies=(b,a)=>b.actors.filter(t=>t.team===a.team&&t.hp&&nearby(b,a,t));
const enemies=(b,a)=>b.actors.filter(t=>t.team!==a.team&&t.hp&&nearby(b,a,t));
const addResource=(a,n)=>{a.resource=Math.min(a.maxResource,a.resource+n)};
function skillReady(b,a,id,projected=true){
 if(!b||b.result||!a?.hp)return "현재 스킬을 사용할 수 없습니다.";
 const sk=B.ability(a,id);if(!sk||sk.level>a.level)return "아직 배우지 않은 스킬";
 if((a.cooldowns[id]||0)>b.round+(projected?1:0))return "재사용 대기";
 if(Math.min(a.maxResource,a.resource+(projected?a.regen:0))<sk.cost)return "자원 부족";
 if(sk.type!=="damage"&&!allies(b,a).some(t=>t.hp<t.maxHp||sk.cleanse&&B.canCleanse(b,t)))return "치유 대상 없음";
 if(sk.type==="damage"&&!enemies(b,a).length)return "현재 거점 공격 대상 없음";
 return ""
}
function queueSkill(b,id,skill){const a=b?.actors.find(a=>a.id===id);if(!b||b.result||!a?.hp)throw Error("진행 중인 PvP 전투가 없습니다.");if(!skill){a.queued=null;return}const why=skillReady(b,a,skill);if(why)throw Error(why);a.queued=skill}
function tactic(b,id,value){const a=b?.actors.find(a=>a.id===id);if(!a?.hp||b.result||!["attack","defend"].includes(value))throw Error("전투 전술을 선택할 수 없습니다.");a.tactic=value}
function objective(b,id,point){const a=b?.actors.find(a=>a.id===id);if(!a||b.result||b.mode!=="battleground"||!own(POINTS,point))throw Error("전장 거점을 선택하세요.");a.intent=point}
function choose(b,a,team){
 const q=a.queued;a.queued=null;if(q&&!skillReady(b,a,q,false))return B.ability(a,q);
 const skills=C.get(a.classId).skills.map(s=>B.ability(a,s.id)).filter(s=>!skillReady(b,a,s.id,false));
 if(a.role==="heal"&&team.some(t=>B.canCleanse(b,t))){const cleanse=skills.find(s=>s.cleanse);if(cleanse)return cleanse}
 if(a.role==="heal"&&team.some(x=>x.hp/x.maxHp<.76)){
  const wave=skills.find(s=>s.type==="wave"&&team.filter(x=>x.hp/x.maxHp<.78).length>=2);
  const low=[...team].sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0];const periodic=b.status&&low.hp/low.maxHp>=.50&&skills.find(s=>s.hot&&!B.statusList(b,low).some(e=>e.type==="hot"&&e.source===a.id));
  const direct=skills.filter(s=>s.type==="heal").sort((x,y)=>y.power-x.power)[0];if(wave||periodic||direct)return wave||periodic||direct
 }
 if(a.tactic==="defend"||a.hp/a.maxHp<.4){const ward=skills.filter(s=>s.type==="damage"&&(s.ward||s.mend)).sort((x,y)=>(y.ward||y.mend)-(x.ward||x.mend))[0];if(ward)return ward}
 const enemy=enemies(b,a).sort((x,y)=>(x.hp/x.maxHp-(x.role==="heal"?.12:0))-(y.hp/y.maxHp-(y.role==="heal"?.12:0))||x.id.localeCompare(y.id))[0];
 const periodic=b.status&&enemy&&b.limit-b.round>=2&&enemy.hp/enemy.maxHp>.45&&skills.find(s=>s.dot&&!B.statusList(b,enemy).some(e=>e.type==="dot"&&e.source===a.id));if(periodic)return periodic;
 return skills.filter(s=>s.type==="damage").sort((x,y)=>y.power-x.power)[0]||null
}
function aiPosition(b){
 // A small deterministic flank if the team is behind; otherwise defend assigned positions.
 for(const team of TEAMS){
  if(b.round%4!==0||b.score[team]>=b.score[other(team)])continue;
  const pressure=p=>b.actors.filter(a=>a.hp&&a.point===p&&a.team===other(team)).length-b.actors.filter(a=>a.hp&&a.point===p&&a.team===team).length;
  const target=[...points].sort((a,c)=>pressure(c)-pressure(a))[0];
  const candidate=b.actors.find(a=>a.id!=="self"&&a.team===team&&a.hp&&a.point!==target&&a.role==="damage"&&b.actors.filter(x=>x.hp&&x.team===team&&x.point===a.point).length>=2);
  if(candidate)candidate.intent=target
 }
}
function verdict(b){
 if(b.mode==="battleground"){if(Math.max(b.score.red,b.score.blue)<SCORE_GOAL&&b.round<b.limit)return null;return b.score.red===b.score.blue?"draw":b.score.red>b.score.blue?"red":"blue"}
 const alive=team=>b.actors.filter(a=>a.team===team&&a.hp).length,red=alive("red"),blue=alive("blue");
 if(!red||!blue)return red===blue?"draw":red?"red":"blue";
 if(b.round<b.limit)return null;
 if(red!==blue)return red>blue?"red":"blue";
 const health=team=>b.actors.filter(a=>a.team===team).reduce((n,a)=>n+a.hp/a.maxHp,0)/MODES[b.mode].size;
 const diff=health("red")-health("blue");return Math.abs(diff)<.03?"draw":diff>0?"red":"blue"
}
function step(b){
 if(b.result)return false;
 const entries=[],casts=[],moves=[],effects=[],removals=[],ward={};b.round++;
 for(const a of b.actors){
  if(b.mode==="battleground"&&a.respawnAt!==null&&a.respawnAt<=b.round){a.hp=a.maxHp;a.resource=Math.min(a.maxResource,C.get(a.classId).start);a.cooldowns={};a.respawnAt=null;B.statusClear(b,a);entries.push({actor:a.id,target:a.id,type:"respawn",amount:a.hp,crit:false})}
  if(a.hp){addResource(a,a.regen);if(a.id!=="self")a.tactic=a.hp/a.maxHp<.30?"defend":"attack"}
 }
 if(b.mode==="battleground"){
  aiPosition(b);
  for(const a of b.actors)if(a.hp&&a.intent){if(a.point!==a.intent){moves.push({id:a.id,from:a.point,to:a.intent});a.point=a.intent}a.intent=null}
 }
 // Seeded initiative is shuffled each round so neither team always attacks first.
 const order=b.actors.map(a=>({a,n:B.random(b)})).sort((a,c)=>a.n-c.n).map(x=>x.a);
 const heal=(a,t,amount,skill=null,effect=null)=>{const damping=Math.max(.38,.70-Math.max(0,b.round-6)*.035),n=Math.min(t.maxHp-t.hp,Math.max(0,Math.round(amount*damping)));if(n){t.hp+=n;a.healing+=n;entries.push({actor:a.id,target:t.id,type:"heal",amount:n,crit:false,...(skill?{skill:skill.id}:{}),...(effect?{effect}: {})})}if(skill?.hot)B.statusApply(b,a,t,skill,"hot",a.heal*skill.hot,effects);B.statusCleanse(b,a,t,skill,removals)};
 const knockout=t=>{t.queued=null;B.statusClear(b,t);if(b.mode==="battleground")t.respawnAt=b.round+2};
 const attack=(a,t,amount,skill=null)=>{const r=B.strike(b,a,t,amount*(a.tactic==="defend"?.72:1)*(t.tactic==="defend"?.62:1)*(1-Math.max(ward[t.id]||0,B.statusWard(b,t))));a.damage+=r.amount;t.taken+=r.amount;if(r.amount){addResource(a,C.get(a.classId).onHit);addResource(t,C.get(t.classId).onHurt)}if(!t.hp)knockout(t);
 entries.push({actor:a.id,target:t.id,type:"damage",amount:r.amount,crit:r.crit,...(skill?{skill:skill.id}:{})});if(skill?.dot&&r.amount)B.statusApply(b,a,t,skill,"dot",r.amount*skill.dot,effects);if(r.amount)B.statusDebuffs(b,a,t,skill,effects)};
 B.statusTick(b,(a,t,power)=>{const n=Math.min(t.hp,power);t.hp-=n;a.damage+=n;t.taken+=n;if(n)entries.push({actor:a.id,target:t.id,type:"damage",amount:n,crit:false,effect:"dot"});if(!t.hp)knockout(t)},(a,t,power)=>heal(a,t,power,null,"hot"));
 for(const a of order){
  if(!a.hp)continue;
  const team=allies(b,a),targets=enemies(b,a),low=[...team].sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0];
  if(!targets.length&&!team.some(t=>t.hp<t.maxHp||B.canCleanse(b,t)))continue;
  const sk=choose(b,a,team);
  if(sk&&(sk.type!=="damage"||targets.length)){
   a.resource-=sk.cost;a.cooldowns[sk.id]=b.round+sk.cd;casts.push({actor:a.id,skill:sk.id,cost:sk.cost,resource:a.resource});if(sk.ward){ward[a.id]=sk.ward*(b.status ? .75 : 1);B.statusApply(b,a,a,sk,"ward",sk.ward*25,effects)}
   if(sk.type==="heal"){heal(a,sk.cleanse?B.cleanseTarget(b,team,low):low,a.heal*sk.power,sk);continue}
   if(sk.type==="wave"){for(const t of team)heal(a,t,a.heal*sk.power,sk);continue}
  }
  if(a.role==="heal"&&!sk&&low.hp/low.maxHp<.7){heal(a,low,a.heal*.85);continue}
  if(!targets.length)continue;
  const target=targets.sort((x,y)=>(x.hp/x.maxHp-(x.role==="heal"?.12:0))-(y.hp/y.maxHp-(y.role==="heal"?.12:0))||x.id.localeCompare(y.id))[0];
  const damageSkill=sk?.type==="damage"?sk:null,execute=damageSkill&&target.hp/target.maxHp<=.35?1+(damageSkill.execute||0):1;
  attack(a,target,a.attack*(damageSkill?.power||1)*execute*(a.role==="heal"?.86:1),damageSkill);
  if(damageSkill?.mend)heal(a,a,a.heal*damageSkill.mend,damageSkill)
 }
 if(b.mode==="battleground"){
  for(const point of points){const red=b.actors.filter(a=>a.hp&&a.team==="red"&&a.point===point).length,blue=b.actors.filter(a=>a.hp&&a.team==="blue"&&a.point===point).length;
   b.control[point]=red===blue?null:red>blue?"red":"blue";if(b.control[point])b.score[b.control[point]]+=2
  }
 }
 b.result=verdict(b);if(b.result)for(const a of b.actors)a.queued=null;
 B.statusFinish(b);
 b.log.push({round:b.round,entries,casts,moves,...(b.status?{effects}:{}),...(B.advancedStatus(b)?{removals}:{}),score:{...b.score},control:{...b.control}});return true
}
function advanceBattle(b,at){let n=0;while(!b.result&&nextRound(b)<=at){step(b);n++}return n}
function start(w,mode,red,blue,ops){
 const s=state(w),id="pvp"+(++s.seq),m={id,mode,season:s.season,battle:createBattle(w,mode,red,blue,ops,id)};
 for(const p of [...red,...blue]){p.pvp=id;p.activity=MODES[mode].name+" 진행 중";p.goal="PvP 경쟁";ops.history(w,p,MODES[mode].name+" 입장")}
 s.matches.push(m);if([...red,...blue].some(p=>p.id==="self")){s.queue=null;ops.chat(w,ops.get(w,"self"),"system",MODES[mode].name+" 매칭 완료!")}
 return m
}
function duel(w,p,q,core,ops){if(!canDuel(w,p,q,core))throw Error("같은 지역의 접속 중인 모험가(레벨 차이 4 이하)를 선택하세요. 활동 중에는 결투할 수 없습니다.");start(w,"duel",[p],[q],ops);return q.nick+"님과 결투 시작"}
function joinQueue(w,p,mode,core,ops){
 if(!canQueue(w,p,mode,core))throw Error("PvP 입장 레벨 및 현재 활동 상태를 확인하세요.");
 const s=state(w);s.queue={id:p.id,mode,queuedAt:w.clock.now,deadlineAt:w.clock.now+QUEUE_TIME};p.pvp="queue";p.activity=MODES[mode].name+" 매칭 대기";return "매칭 대기열에 등록했습니다."
}
function cancelQueue(w,ops){const s=state(w),q=s.queue;if(!q)return;const p=ops.get(w,q.id);if(p?.pvp==="queue"){delete p.pvp;p.activity="대기 중"}s.queue=null}
const strength=(w,p,mode)=>record(w,p)[mode].rating/10+I.power(p)*1.2+p.level*5;
function balance(w,mode,ps,anchor,ops){
 const d=MODES[mode],rest=ps.filter(p=>p.id!==anchor.id);let best=null,bestCost=Infinity;
 function chooseTeam(i,red){
  if(red.length===d.size){const ids=new Set(red.map(p=>p.id)),blue=ps.filter(p=>!ids.has(p.id)),sum=a=>a.reduce((n,p)=>n+strength(w,p,mode),0);
   const roleDiff=["tank","heal","damage"].reduce((n,k)=>n+Math.abs(red.filter(p=>ops.role(p)===k).length-blue.filter(p=>ops.role(p)===k).length)*(k==="heal"?65:25),0);
   const cost=Math.abs(sum(red)-sum(blue))+roleDiff;if(cost<bestCost){bestCost=cost;best=[red,blue]}return
  }
  for(let j=i;j<rest.length;j++)chooseTeam(j+1,[...red,rest[j]])
 }chooseTeam(0,[anchor]);return best
}
function pool(w,p,mode,core){
 return w.social.players.filter(q=>q.id!=="self"&&q.id!==p.id&&q.level>=MODES[mode].level&&bracket(q.level)===bracket(p.level)&&available(w,q,core)).sort((a,b)=>{
  const distance=q=>Math.abs(q.level-p.level)*18+Math.abs(I.power(q)-I.power(p))*.7+Math.abs(record(w,q)[mode].rating-record(w,p)[mode].rating)/14;
  return distance(a)-distance(b)||a.id.localeCompare(b.id)
 })
}
function match(w,p,mode,core,ops){
 const d=MODES[mode],s=state(w);if(s.matches.length>=MAX||!available(w,p,core,{queue:p.id==="self"}))return false;
 const availableBots=pool(w,p,mode,core),candidates=availableBots.slice(0,d.size*2-1);
 if(candidates.length<d.size*2-1)return false;
 // Prefer two healers across both teams when available, but never make a healer mandatory.
 const healer=q=>ops.role(q)==="heal",wanted=Math.min(2,[p,...availableBots].filter(healer).length);
 while([p,...candidates].filter(healer).length<wanted){const add=availableBots.find(q=>healer(q)&&!candidates.includes(q));let idx=-1;for(let i=candidates.length-1;i>=0;i--)if(!healer(candidates[i])){idx=i;break}if(!add||idx<0)break;candidates[idx]=add}
 
 const [red,blue]=balance(w,mode,[p,...candidates],p,ops);start(w,mode,red,blue,ops);return true
}
function resultFor(team,result){return result==="draw"?"draws":team===result?"wins":"losses"}
function finish(w,m,result,reason,ops){
 const s=state(w),b=m.battle,ps=b.actors.map(a=>ops.get(w,a.id)),d=MODES[m.mode],changes={};
 if(reason!=="reset"){
  const avg=team=>b.actors.filter(a=>a.team===team).reduce((n,a)=>n+(record(w,ops.get(w,a.id))[m.mode].rating||1000),0)/d.size;
  const expected=1/(1+10**((avg("blue")-avg("red"))/400)),actual=result==="draw"?.5:result==="red"?1:0,delta=d.k?Math.round(d.k*(actual-expected)):0;
  for(const a of b.actors){const p=ops.get(w,a.id),r=write(w,p)[m.mode],k=resultFor(a.team,result);r[k]++;
   if(d.k){r.lifetime[k]++;const before=r.rating;r.rating=clamp(before+(a.team==="red"?delta:-delta),100,3000);r.peak=Math.max(r.peak,r.rating);changes[p.id]=r.rating-before}else changes[p.id]=0
   ops.history(w,p,d.name+" "+(k==="wins"?"승리":k==="losses"?"패배":"무승부")+(d.k?" · 평점 "+(changes[p.id]>=0?"+":"")+changes[p.id]:""))
  }
 }
 const h={id:m.id,mode:m.mode,season:m.season,endedAt:w.clock.now,result,reason,red:b.actors.filter(a=>a.team==="red").map(a=>a.id),blue:b.actors.filter(a=>a.team==="blue").map(a=>a.id),score:{...b.score},changes};
 s.history.unshift(h);s.history=s.history.slice(0,60);
 if(ps.some(p=>p.id==="self")){s.personal.unshift(h);s.personal=s.personal.slice(0,20);const me=ops.get(w,"self");ops.chat(w,me,"system",d.name+" 종료 · "+(reason==="reset"?"시즌 초기화":resultFor(b.actors.find(a=>a.id==="self").team,result)==="wins"?"승리":resultFor(b.actors.find(a=>a.id==="self").team,result)==="losses"?"패배":"무승부"))}
 for(const p of ps){delete p.pvp;p.activity=d.name+" 종료"}s.matches=s.matches.filter(x=>x.id!==m.id)
}
function rollover(w,ops){
 const s=state(w),key=season(w);if(!w.clock||s.season===key)return;
 if(s.season!==null){
  for(const m of [...s.matches])finish(w,m,"draw","reset",ops);cancelQueue(w,ops);
  const me=ops.get(w,"self"),top={};for(const mode of ["arena","battleground"]){const a=leaders(w,mode);top[mode]=a.slice(0,10).map(z=>({id:z.id,rating:z.rating,wins:z.wins,losses:z.losses,draws:z.draws}));if(me){const i=a.findIndex(z=>z.id==="self");if(i>=10){const z=a[i];top[mode].push({id:z.id,rating:z.rating,wins:z.wins,losses:z.losses,draws:z.draws,place:i+1})}}}
  s.archives.unshift({season:s.season,endedAt:w.clock.now,top});s.archives=s.archives.slice(0,4);
  for(const z of Object.values(s.records))for(const mode of ["arena","battleground"]){const lifetime=z[mode].lifetime;z[mode]={...rated(),lifetime}}
 }
 if(s.season===null)s.nextRecruitAt=w.clock.now+30*T.MINUTE;
 s.season=key
}
function leave(w,p,ops){
 if(p.pvp==="queue"){cancelQueue(w,ops);return "매칭 신청을 취소했습니다."}
 const m=matchOf(w,p);if(!m)throw Error("참가 중인 PvP가 없습니다.");
 finish(w,m,other(m.battle.actors.find(a=>a.id===p.id).team),"forfeit",ops);return "전투에서 이탈했습니다. 경쟁전은 패배로 기록됩니다."
}
function nextAt(w){const s=state(w);return w.clock?Math.min(s.queue?.deadlineAt??Infinity,...s.matches.map(m=>nextRound(m.battle))):Infinity}
function advance(w,ops){
 if(!w.clock)return 0;rollover(w,ops);const s=state(w);let n=0;
 if(s.queue&&w.clock.now>=s.queue.deadlineAt){const p=ops.get(w,s.queue.id);cancelQueue(w,ops);ops.chat(w,p,"system","매칭 시간 만료 · 다른 시간대에 다시 신청하세요.")}
 for(const m of [...s.matches]){n+=advanceBattle(m.battle,w.clock.now);if(m.battle.result)finish(w,m,m.battle.result,"completed",ops)}return n
}
function tick(w,core,ops){
 if(!w.clock)return;rollover(w,ops);const s=state(w),q=s.queue;
 if(q){const p=ops.get(w,q.id);if(!available(w,p,core,{queue:true})){cancelQueue(w,ops)}else if(w.clock.now<q.deadlineAt)match(w,p,q.mode,core,ops)}
 // Autonomous competitive players; only one new NPC game per half-hour, at most two NPC games.
 if(w.clock.now<s.nextRecruitAt||s.matches.length>=2||s.queue)return;s.nextRecruitAt=w.clock.now+30*T.MINUTE;
 const bots=w.social.players.filter(p=>p.id!=="self"&&available(w,p,core));
 const modes=Math.floor(w.clock.now/(30*T.MINUTE))%2?["arena","battleground"]:["battleground","arena"];
 for(const mode of modes)for(const p of bots.filter(p=>p.level>=MODES[mode].level).sort((a,b)=>Number(b.temperament==="rival")-Number(a.temperament==="rival")||b.level-a.level||a.id.localeCompare(b.id)))if(match(w,p,mode,core,ops))return;
 for(const p of bots.filter(p=>p.temperament==="rival")){const q=bots.find(q=>canDuel(w,p,q,core));if(q){duel(w,p,q,core,ops);return}}
}
function checkBattle(b,mode,ids,ops,w){
 const d=MODES[mode],int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max,obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
 if(!b||b.version!==1||b.mode!==mode||!int(b.round,d.rounds-1)||b.limit!==d.rounds||!int(b.rng,4294967295)||!b.rng||!int(b.startedAt,w.clock.now)||b.endsAt!==b.startedAt+d.rounds*d.interval||b.endsAt<=w.clock.now||nextRound(b)<=w.clock.now||b.result!==null||!Array.isArray(b.actors)||b.actors.length!==d.size*2||!Array.isArray(b.log)||b.log.length!==b.round||!obj(b.score)||!obj(b.control)||TEAMS.some(t=>!int(b.score[t],d.rounds*6))||points.some(p=>![null,...TEAMS].includes(b.control[p])))throw Error("PvP 전투 저장 오류");
 const seen=new Set();
 for(const a of b.actors){const p=ops.get(w,a.id);if(!p||!ids.has(a.id)||seen.has(a.id)||a.name!==p.nick||a.classId!==p.classId||a.level!==p.level||a.role!==ops.role(p)||!TEAMS.includes(a.team)||!["attack","defend"].includes(a.tactic)||!int(a.maxHp,100000)||!a.maxHp||!int(a.hp,a.maxHp)||["attack","defense","heal","threat","damage","healing","taken"].some(k=>!int(a[k],1000000))||!Number.isFinite(a.crit)||a.crit<0||a.crit>.42||!int(a.maxResource,200)||!int(a.resource,a.maxResource)||!int(a.regen,100)||!obj(a.cooldowns)||Object.entries(a.cooldowns).some(([k,v])=>!B.ability(a,k)||B.ability(a,k).level>a.level||!int(v,b.round+B.ability(a,k).cd))||a.queued!==null&&(!a.hp||!B.ability(a,a.queued)||B.ability(a,a.queued).level>a.level)||a.gearBonus!==undefined&&(!obj(a.gearBonus)||Object.keys(a.gearBonus).length!==3||["haste","spirit","penetration"].some(k=>!int(a.gearBonus[k],300))))throw Error("PvP 참가자 데이터 오류");
  C.validate(a.classId,a.level,a.talents);seen.add(a.id);
  if(mode==="battleground"){if(!own(POINTS,a.point)||a.intent!==null&&!own(POINTS,a.intent)||a.hp===0&&(!int(a.respawnAt,d.rounds+2)||a.respawnAt<=b.round)||a.hp>0&&a.respawnAt!==null)throw Error("전장 거점/부활 오류")}else if(a.point!==null||a.intent!==null||a.respawnAt!==null)throw Error("PvP 전투 유형 오류")
 }
 if(TEAMS.some(t=>b.actors.filter(a=>a.team===t).length!==d.size))throw Error("PvP 팀 구성 오류");
 if(mode!=="battleground"&&(b.score.red||b.score.blue||points.some(p=>b.control[p]!==null)))throw Error("PvP 점령 데이터 오류");
 for(const [i,l] of b.log.entries()){
  if(!l||l.round!==i+1||!Array.isArray(l.entries)||l.entries.length>(b.status?160:80)||!Array.isArray(l.casts)||l.casts.length>b.actors.length||!Array.isArray(l.moves)||l.moves.length>b.actors.length||!obj(l.score)||!obj(l.control)||TEAMS.some(t=>!int(l.score[t],(i+1)*6))||points.some(p=>![null,...TEAMS].includes(l.control[p])))throw Error("PvP 공방 기록 오류");
  for(const e of l.entries){const a=b.actors.find(a=>a.id===e.actor),t=b.actors.find(a=>a.id===e.target);if(!a||!t||!["damage","heal","respawn"].includes(e.type)||!int(e.amount,100000)||typeof e.crit!=="boolean"||e.type==="damage"&&a.team===t.team||e.type==="heal"&&a.team!==t.team||e.type==="respawn"&&(mode!=="battleground"||a!==t))throw Error("PvP 피해 기록 오류")}
  for(const c of l.casts){const a=b.actors.find(a=>a.id===c.actor),sk=a&&B.ability(a,c.skill);if(!sk||sk.level>a.level||c.cost!==sk.cost||!int(c.resource,a.maxResource))throw Error("PvP 스킬 기록 오류")}
  if(l.moves.some(m=>mode!=="battleground"||!seen.has(m.id)||!own(POINTS,m.from)||!own(POINTS,m.to)||m.from===m.to))throw Error("전장 이동 기록 오류");
 }
 B.validStatus(b);
 if(b.round&&TEAMS.some(t=>b.score[t]!==b.log.at(-1).score[t])||b.round&&points.some(p=>b.control[p]!==b.log.at(-1).control[p]))throw Error("PvP 점수 기록 오류")
}
function check(w,ops){
 const s=state(w),ids=new Set(w.social.players.map(p=>p.id)),int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max,obj=x=>x&&typeof x==="object"&&!Array.isArray(x),validTally=z=>obj(z)&&["wins","losses","draws"].every(k=>int(z[k]));
 if(!s||s.version!==1||s.season!==season(w)||!int(s.seq)||!int(s.nextRecruitAt,8e15)||!Array.isArray(s.matches)||s.matches.length>MAX||!obj(s.records)||!Array.isArray(s.history)||s.history.length>60||!Array.isArray(s.personal)||s.personal.length>20||!Array.isArray(s.archives)||s.archives.length>4)throw Error("PvP 저장 데이터 오류");
 for(const [id,z] of Object.entries(s.records)){if(!ids.has(id)||!z||!validTally(z.duel))throw Error("PvP 전적 오류");for(const mode of ["arena","battleground"]){const a=z[mode];if(!validTally(a)||!validTally(a.lifetime)||!int(a.rating,3000)||a.rating<100||!int(a.peak,3000)||a.peak<a.rating||["wins","losses","draws"].some(k=>a[k]>a.lifetime[k]))throw Error("PvP 평점 오류")}}
 const reserved=new Set(),matches=new Set();
 if(s.queue!==null){const q=s.queue,p=ops.get(w,q?.id);if(!w.clock||q?.id!=="self"||!p||p.pvp!=="queue"||p.party||p.raid||p.pending||p.travel||!own(MODES,q.mode)||!MODES[q.mode].k||p.level<MODES[q.mode].level||!int(q.queuedAt,w.clock.now)||q.deadlineAt!==q.queuedAt+QUEUE_TIME||q.deadlineAt<=w.clock.now)throw Error("PvP 대기열 오류");reserved.add(p.id)}
 for(const m of s.matches){
  if(!w.clock||!m||!/^pvp\d+$/.test(m.id)||Number(m.id.slice(3))>s.seq||matches.has(m.id)||!own(MODES,m.mode)||m.season!==s.season)throw Error("PvP 매치 오류");matches.add(m.id);checkBattle(m.battle,m.mode,ids,ops,w);
  for(const a of m.battle.actors){const p=ops.get(w,a.id);if(p.pvp!==m.id||p.party||p.raid||p.pending||p.travel||reserved.has(a.id)||p.level<MODES[m.mode].level)throw Error("PvP 연결 오류");reserved.add(a.id)}
 }
 for(const p of w.social.players)if(p.pvp!==undefined&&!reserved.has(p.id))throw Error("PvP 연결 오류");
 for(const list of [s.history,s.personal]){const seen=new Set();for(const h of list){if(!h||!/^pvp\d+$/.test(h.id)||Number(h.id.slice(3))>s.seq||matches.has(h.id)||seen.has(h.id)||!own(MODES,h.mode)||!Number.isSafeInteger(h.season)||h.season>s.season||!int(h.endedAt,w.clock?.now??0)||!["red","blue","draw"].includes(h.result)||!["completed","forfeit","reset"].includes(h.reason)||!Array.isArray(h.red)||!Array.isArray(h.blue)||h.red.length!==MODES[h.mode].size||h.blue.length!==MODES[h.mode].size||new Set([...h.red,...h.blue]).size!==h.red.length+h.blue.length||[...h.red,...h.blue].some(id=>!ids.has(id))||!obj(h.score)||TEAMS.some(t=>!int(h.score[t],MODES[h.mode].rounds*6))||!obj(h.changes)||(h.reason==="reset"?Object.keys(h.changes).length!==0:Object.keys(h.changes).length!==h.red.length+h.blue.length)||Object.entries(h.changes).some(([id,n])=>![...h.red,...h.blue].includes(id)||!Number.isInteger(n)||Math.abs(n)>MODES[h.mode].k)||list===s.personal&&![...h.red,...h.blue].includes("self"))throw Error("PvP 경기 기록 오류");seen.add(h.id)}}
 for(const a of s.archives){if(!a||!Number.isSafeInteger(a.season)||a.season>=s.season||!int(a.endedAt,w.clock?.now??0)||!obj(a.top)||["arena","battleground"].some(mode=>!Array.isArray(a.top[mode])||a.top[mode].length>11||a.top[mode].some(z=>!ids.has(z.id)||!validTally(z)||!int(z.rating,3000)||z.rating<100)))throw Error("PvP 시즌 기록 오류")}
 return s
}
const api={MODES,TEAMS,POINTS,SCORE_GOAL,ensure,season,nextSeason,record,rank,leaders,bracket,matchOf,queued,battleFor,canDuel,canQueue,duel,joinQueue,leave,skillReady,queueSkill,tactic,objective,nextRound,step,advanceBattle,nextAt,advance,tick,rollover,check};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostPvp=api;
})(typeof globalThis!=="undefined"?globalThis:this);
