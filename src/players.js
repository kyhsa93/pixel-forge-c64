/* Synthetic player layer. Not networked, and never impersonates real users. */
(function(root){
  "use strict";
  const CLASSES=[
    {id:"guardian",name:"방패기사",role:"tank",symbol:"🛡"},
    {id:"warden",name:"룬수호자",role:"tank",symbol:"◆"},
    {id:"cleric",name:"빛의 치유사",role:"heal",symbol:"✚"},
    {id:"druid",name:"숲의 현자",role:"heal",symbol:"✦"},
    {id:"blade",name:"검투사",role:"damage",symbol:"⚔"},
    {id:"ranger",name:"추적자",role:"damage",symbol:"➶"},
    {id:"mage",name:"서리술사",role:"damage",symbol:"❄"},
    {id:"shadow",name:"그림자술사",role:"damage",symbol:"☾"}
  ];
  const CLASS=Object.fromEntries(CLASSES.map(c=>[c.id,c]));
  const ROLE={tank:"방어",heal:"치유",damage:"공격"};
  const CAP={tank:1,heal:1,damage:3};
  const STYLES=["성장 중시","던전 중시","채집·거래","친목 중시"];
  const RACES=["인간","드워프","엘프","오크","언데드"];
  const I=typeof module!=="undefined"&&module.exports?require("./items"):root.FrostItems;
  const C=typeof module!=="undefined"&&module.exports?require("./classes"):root.FrostClasses;
  const PVP=typeof module!=="undefined"&&module.exports?require("./pvp"):root.FrostPvp;
  const Raid=typeof module!=="undefined"&&module.exports?require("./raids"):root.FrostRaids;
  const B=typeof module!=="undefined"&&module.exports?require("./combat"):root.FrostCombat;
  const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
  const Q=typeof module!=="undefined"&&module.exports?require("./progression"):root.FrostProgress;
  const R=typeof module!=="undefined"&&module.exports?require("./relationships"):root.FrostRelationships;
  const SLOTS=I.SLOTS, START_SLOTS=["weapon","armor","charm"];
  const GUILDS=[
    {id:"g1",name:"서리의 등불",focus:"던전·협동",color:"#b1d9e8"},
    {id:"g2",name:"잿빛 여명",focus:"탐험·성장",color:"#eab891"},
    {id:"g3",name:"오래된 나무",focus:"친목·채집",color:"#a9d4ab"},
    {id:"g4",name:"고요한 밤",focus:"던전·수집",color:"#c1b8e5"},
    {id:"g5",name:"철길 상회",focus:"제작·거래",color:"#e1cb93"},
    {id:"g6",name:"별이 지는 곳",focus:"탐험·친목",color:"#aab9d9"}
  ];
  const GUILD=Object.fromEntries(GUILDS.map(g=>[g.id,g]));
  const DUNGEONS={
    frostgate:"서리무덤 회랑",ironhall:"버려진 깊은맥 광산",whiteharbor:"난파선 동굴",ashpeak:"재바람 성채",
    bloodstone:"붉은 협곡 심장부",windcamp:"바람칼날 굴",greenbough:"뒤틀린 뿌리 숲",larkvale:"종달골 지하성소",
    moonwatch:"달그늘 고성",palehold:"창백한 지하궁",lantern:"꺼지지 않는 묘실",mistcross:"안개 밑 폐수로"
  };
  const FIRST=["서리","별빛","낡은","푸른","겨울","회색","은빛","잿빛","검은","깊은","잔잔한","달빛","눈꽃","솔바람","바위","흰","붉은","여명","느린","고요한","새벽","밤","가을","바다"];
  const LAST=["칼날","단풍","방랑자","새","주먹","불꽃","고양이","곰","나무","검","수호자","구름","망치","여우","나그네","토끼","까마귀","장인"];
  const QUALITY=["낡은","수습","정예","희귀","영웅","전설"];
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),round=x=>Math.round(x*100)/100;
  const hash=s=>{let h=2166136261;for(const c of String(s)){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0||1};
  const rng=s=>{let x=s.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0||1;return s.rng/4294967296};
  const rand=(s,n)=>Math.floor(rng(s)*n);
  const pick=(s,a)=>a[rand(s,a.length)];
  const chance=(s,p)=>rng(s)<p;
  const players=w=>w.social.players;
  const get=(w,id)=>players(w).find(p=>p.id===id);
  const self=w=>get(w,"self")||null;
  const online=w=>players(w).filter(p=>p.online);
  const partyOf=(w,p)=>p.party?w.social.parties.find(g=>g.id===p.party):null;
  const role=p=>CLASS[p.classId].role;
  const xpNeeded=p=>50+p.level*18;
  const power=I.power;
  const history=(w,p,text)=>{p.history.unshift({day:w.day,text});if(p.history.length>18)p.history.pop()};
  function chat(w,p,channel,text,context={}){
    const s=w.social;
    s.chat.unshift({id:++s.chatSeq,day:w.day,player:p?.id??null,name:p?.nick??"세계",channel,text:String(text).slice(0,180),city:context.city??p?.city??null,guild:context.guild??p?.guild??null,party:context.party??p?.party??p?.raid??null,...(context.target?{target:context.target}:{})});
    if(s.chat.length>180)s.chat.pop();
  }
  function item(s,slot,level,extra=0){
    const rank=clamp(Math.floor((level+extra+rand(s,5))/6),0,5);
    const power=clamp(Math.floor(2+level*1.15+rank*5+rand(s,4)+extra),2,95);
    return {slot,rank,power,label:QUALITY[rank]+" "+SLOTS[slot]};
  }
  function profile(w,c,idx,classId,core,isSelf=false,name=null,race=null){
    const s=w.social,style=pick(s,STYLES),level=isSelf?8:4+rand(s,15);
    let nick=name??FIRST[idx%FIRST.length]+LAST[(Math.floor(idx/FIRST.length)*5+idx*7)%LAST.length];
    while(players(w).some(p=>p.nick===nick))nick+=""+(idx+1);
    const p={id:isSelf?"self":"vp"+(idx+1),nick,race:race??pick(s,core.F[c.faction].race),classId,style:isSelf?"직접 플레이":style,
      level,xp:0,mastery:0,gold:isSelf?85:35+rand(s,110),gear:Object.fromEntries(START_SLOTS.map(k=>[k,item(s,k,level-2)])),
      home:c.id,city:c.id,travel:null,online:isSelf||chance(s,.70),lastSeen:w.day,onlineDays:0,
      schedule:{offset:rand(s,7),days:style==="던전 중시"?6:style==="채집·거래"?5:4},
      guild:isSelf?null:(chance(s,.20)?null:GUILDS[(idx+Math.floor(idx/8))%GUILDS.length].id),party:null,
      goal:"성장",activity:"대기 중",bag:[],friends:[],history:[],clears:0,quests:0,gathered:0,sales:0,purchases:0,lastActionDay:0,energy:100};
    if(!p.online)p.activity="오프라인";
    if(isSelf)p.talents={};I.initPlayer(w,p,idx);Q.initPlayer(w,p);history(w,p,core.P[p.city].name+"에서 모험 시작");return p
  }
  function init(w,core){
    w.social={version:3,rng:hash(w.seed+"|adventurers|"+w.day),players:[],parties:[],listings:[],chat:[],partySeq:0,itemSeq:0,chatSeq:0,stats:{clears:0,failed:0,recruited:0,auctionSales:0,auctionGold:0,cityTrades:0,cityGold:0,quests:0,logins:0,logouts:0},guildStats:Object.fromEntries(GUILDS.map(g=>[g.id,{clears:0}]))};
    I.init(w);Q.init(w);Raid.ensure(w);PVP.ensure(w);let i=0;for(const c of core.CITIES)for(const cls of CLASSES)w.social.players.push(profile(w,c,i++,cls.id,core));
    R.init(w);
    const a=players(w).filter(p=>p.online);
    // Open real recruitment records at the start, rather than fabricated chat.
    for(const p of a.filter(p=>role(p)==="tank").slice(0,4))createParty(w,p,core);
    for(const p of a.slice(0,3))chat(w,p,"world",core.P[p.city].name+"에서 오늘 모험 시작합니다!");
    core.event(w,"player","모험가들의 등장","96명의 로컬 가상 플레이어가 북부 대륙에서 각자의 모험을 시작했다.");
    return w.social
  }
  function check(w){
    const s=w.social;
    const finite=(n,max=Infinity)=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=max;
    if(!s||s.version!==3||!Number.isSafeInteger(s.rng)||s.rng<1||s.rng>4294967295||!Array.isArray(s.players)||s.players.length<96||s.players.length>97||!Array.isArray(s.parties)||s.parties.length>24||!Array.isArray(s.listings)||s.listings.length>240||!Array.isArray(s.chat)||s.chat.length>180)throw Error("가상 플레이어 저장 데이터 오류");
    const ids=new Set(),nicks=new Set();
    for(const p of s.players){
      if(!p||typeof p.id!=="string"||ids.has(p.id)||typeof p.nick!=="string"||p.nick.length>32||nicks.has(p.nick)||!CLASS[p.classId]||!RACES.includes(p.race)||!w.cities[p.city]||!w.cities[p.home]||!Number.isInteger(p.level)||p.level<1||p.level>30||!finite(p.gold)||!finite(p.xp)||!finite(p.mastery)||!finite(p.energy,100)||typeof p.online!=="boolean"||!Array.isArray(p.history)||p.history.length>18||!Array.isArray(p.bag)||p.bag.length>40||!Array.isArray(p.friends)||p.friends.length>30||p.guild&&!GUILD[p.guild]||!p.schedule||!finite(p.schedule.offset,6)||!finite(p.schedule.days,7))throw Error("모험가 프로필 데이터 오류");

      if(p.talents!==undefined){if(p.id!=="self")throw Error("가상 모험가 특성 저장 오류");C.validate(p.classId,p.level,p.talents)}
      if(p.travel&&(!w.cities[p.travel.from]||!w.cities[p.travel.to]||p.city!==p.travel.from||!finite(p.travel.remaining,20)||p.travel.remaining<=0||!finite(p.travel.total,20)||p.travel.total<p.travel.remaining||!Array.isArray(p.travel.path)||p.travel.path.length>12||p.travel.path.some(id=>!w.cities[id])))throw Error("모험가 이동 데이터 오류");
      ids.add(p.id);nicks.add(p.nick);
    }
    const partyIds=new Set(),members=new Set();
    for(const p of s.players){
      if(p.pending?.battle){if(p.pending.act!=="solo"||p.pending.battle.startedAt!==p.pending.startedAt||p.pending.battle.endsAt!==p.pending.endsAt)throw Error("사냥 전투 시간 오류");B.valid(p.pending.battle,"hunt",[p.id])}
      if(p.lastBattle){const b=p.lastBattle;if(p.id!=="self"||!b.result||!Array.isArray(b.actors)||!b.actors.some(a=>a.id===p.id)||!["hunt","dungeon","raid"].includes(b.kind)||b.actors.length!==(b.kind==="hunt"?1:b.kind==="raid"?10:5))throw Error("최근 전투 기록 오류");B.valid(b,b.kind,b.actors.map(a=>a.id))}
    }
    for(const g of s.parties){
      if(typeof g.id!=="string"||partyIds.has(g.id)||!w.cities[g.city]||!ids.has(g.leader)||!["recruit","gather","run"].includes(g.phase)||!Array.isArray(g.members)||g.members.length<1||g.members.length>5||!g.members.includes(g.leader)||!finite(g.remaining,20)||!finite(g.deadline))throw Error("파티 데이터 오류");
      partyIds.add(g.id);const rc={tank:0,heal:0,damage:0};for(const id of g.members){const p=get(w,id);if(!p||p.party!==g.id||members.has(id))throw Error("파티 회원 데이터 오류");members.add(id);rc[role(p)]++}
      if(Object.keys(CAP).some(k=>rc[k]>CAP[k])||g.phase!=="recruit"&&g.members.length!==5)throw Error("파티 역할 구성 오류");
      if(g.battle){if(g.phase!=="run"||g.battle.heroic!==(g.difficulty==="heroic")||w.clock&&g.battle.endsAt!==g.endsAt)throw Error("던전 전투 시간 오류");B.valid(g.battle,"dungeon",g.members)}
    }
    for(const p of s.players)if(p.party&&!partyIds.has(p.party)||p.friends.some(id=>!ids.has(id)||id===p.id))throw Error("소셜 연결 데이터 오류");
    I.check(w);Q.check(w);R.check(w);Raid.check(w,raidOps);PVP.check(w,raidOps);
    for(const k of ["partySeq","itemSeq","chatSeq"])if(!Number.isSafeInteger(s[k])||s[k]<0)throw Error("시퀀스 오류");
    for(const k of ["clears","failed","recruited","auctionSales","auctionGold","cityTrades","cityGold","quests","logins","logouts"])if(!finite(s.stats?.[k]))throw Error("모험 통계 오류");
    for(const g of GUILDS)if(!finite(s.guildStats?.[g.id]?.clears))throw Error("길드 통계 오류");
    for(const m of s.chat)if(!m||typeof m.text!=="string"||m.text.length>180||typeof m.name!=="string"||!["world","city","guild","party","system","whisper"].includes(m.channel)||m.channel==="whisper"&&(!ids.has(m.player)||!ids.has(m.target)||m.player===m.target||m.player!=="self"&&m.target!=="self"))throw Error("채팅 로그 오류");
    return s;
  }
  function ensure(w,core){if(!w.social)return init(w,core);if(w.social.version===1)I.migrate(w);if(w.social.version===2)Q.migrate(w);R.ensure(w);Raid.ensure(w);PVP.ensure(w);return check(w)}
  function path(w,from,to,core,avoid=null){
    if(from===to)return [];
    const seen=new Set([from]),q=[[from,[]]];
    while(q.length){
      const [id,steps]=q.shift();
      for(const r of Object.values(w.routes)){
        if(id!==r.a&&id!==r.b)continue;const n=r.a===id?r.b:r.a;
        if(seen.has(n)||avoid&&core.allegiances.hostile(w,avoid,n)||core.relation(w,w.cities[id].owner,w.cities[n].owner)<=-45)continue;
        if(n===to)return [...steps,n];seen.add(n);q.push([n,[...steps,n]])
      }
    }
    return null
  }
  function beginTrip(w,p,steps,core){
    if(!steps?.length)return;
    const to=steps[0],r=w.routes[core.routeId(p.city,to)];
    if(!r)throw Error("지도에 없는 경로");
    core.allegiances.markSafe(w,p);
    const units=w.clock?Math.max(1,clamp(r.days,1,5)-core.allegiances.localPerks(w,p,to).travel):r.days;
    p.travel={from:p.city,to,total:units,remaining:units,path:steps.slice(1),...(w.clock?{endsAt:w.clock.now+units*T.MINUTE}:{})};
    p.activity=core.P[to].name+" 이동 중";history(w,p,core.P[p.city].name+" → "+core.P[to].name+" 이동");
  }
  function travelTick(w,p,core){
    if(!p.travel)return false;
    if(w.clock)p.travel.remaining=Math.max(0,Math.ceil((p.travel.endsAt-w.clock.now)/T.MINUTE));else p.travel.remaining--;p.activity=core.P[p.travel.to].name+" 이동 중";
    if(p.travel.remaining<=0){
      const t=p.travel;p.city=t.to;p.travel=null;Q.visit(w,p,p.city);history(w,p,core.P[p.city].name+" 도착");
      recordArrivalEncounter(w,p,core);core.allegiances.markSafe(w,p);
      if(t.path.length){
        const next=t.path[0];
        if(core.relation(w,w.cities[p.city].owner,w.cities[next].owner)>-45)beginTrip(w,p,t.path,core);
        else{p.activity="분쟁 지역에 발이 묶임";history(w,p,"국경 분쟁으로 경로 중단")}
      }
      else p.activity=p.party?"파티 대기":"도시 체류";
    }return true
  }
  function counts(w,g){const c={tank:0,heal:0,damage:0};for(const id of g.members){const p=get(w,id);if(p)c[role(p)]++}return c}
  function needed(w,g){const c=counts(w,g);return Object.keys(CAP).filter(k=>c[k]<CAP[k]).map(k=>ROLE[k]+" "+(CAP[k]-c[k])).join(" · ")}
  function createParty(w,p,core,difficulty="normal"){
    if(!p||T.busy(p)||!p.online||w.social.parties.length>=24||!Q.MODES[difficulty]||difficulty==="heroic"&&!Q.canHeroic(p,I))return null;
    const g={id:"party"+(++w.social.partySeq),city:p.city,dungeon:DUNGEONS[p.city],difficulty,leader:p.id,members:[p.id],phase:"recruit",created:w.day,deadline:w.day+7,remaining:0,level:p.level,...(w.clock?{createdAt:w.clock.now,deadlineAt:w.clock.now+5*T.MINUTE}:{})};
    w.social.parties.push(g);p.party=g.id;p.activity="파티 모집";p.goal="던전 공략";p.lastActionDay=w.day;
    chat(w,p,"world",g.dungeon+" ["+Q.MODES[g.difficulty]+"] 파티 모집합니다. "+needed(w,g)+" 구해요.",{city:g.city,party:g.id});history(w,p,g.dungeon+" 파티 개설");return g
  }
  function eligible(w,p,g,core){
    if(!p||!p.online||T.busy(p)||g.phase!=="recruit"||p.energy<25||g.difficulty==="heroic"&&!Q.canHeroic(p,I))return false;
    if((Math.abs(p.level-g.level)>13&&p.id!=="self"&&g.leader!=="self")||counts(w,g)[role(p)]>=CAP[role(p)])return false;
    const steps=path(w,p.city,g.city,core);
    return !!steps&&steps.length<=2
  }
  function join(w,p,g,core){
    if(!eligible(w,p,g,core))return false;
    const steps=path(w,p.city,g.city,core);p.party=g.id;p.goal="던전 공략";p.activity="파티 참가";p.lastActionDay=w.day;g.members.push(p.id);w.social.stats.recruited++;
    history(w,p,g.dungeon+" 파티 참가");
    if(steps.length)beginTrip(w,p,steps,core);
    if(g.members.length===5){g.phase="gather";g.deadline=w.day+12;if(w.clock)g.deadlineAt=w.clock.now+12*T.MINUTE;chat(w,get(w,g.leader),"party","파티원 5명 모였습니다! "+core.P[g.city].name+"에서 집결해요.",{party:g.id})}
    else if(p.id==="self")chat(w,get(w,g.leader),"party",p.nick+"님 어서오세요. "+needed(w,g)+" 모집 중이에요.",{party:g.id});
    return true
  }
  function xp(w,p,n){
    p.xp+=n;
    while(p.level<30&&p.xp>=xpNeeded(p)){p.xp-=xpNeeded(p);p.level++;history(w,p,"레벨 "+p.level+" 달성");
      if(p.id==="self"||p.level%5===0){chat(w,p,"system",p.nick+"님이 레벨 "+p.level+"에 도달했습니다.");if(p.guild)chat(w,p,"guild","레벨 "+p.level+" 달성! 더 어려운 곳 도전해 볼까요?")}
    }
    if(p.level===30){p.mastery+=p.xp;p.xp=0}
  }
  function cityTrade(w,p,core,gathering=false){
    const c=w.cities[p.city],s=w.social;
    if(gathering){const k=pick(s,["wood","ore","medicine","food"]),qty=Math.min(5+rand(s,5),Math.floor(c.treasury/Math.max(.1,c.prices[k]*.60)),Math.floor(2000-c.stock[k]));
      if(qty>0){
        const price=round(qty*c.prices[k]*.60);c.stock[k]=round(c.stock[k]+qty);c.produced[k]=round(c.produced[k]+qty);c.treasury=round(c.treasury-price);p.gold=round(p.gold+price);p.gathered+=qty;s.stats.cityTrades++;s.stats.cityGold=round(s.stats.cityGold+price);history(w,p,core.GOODS[k].name+" "+qty+"개 채집·납품 · "+price+"금");p.activity=core.GOODS[k].name+" 채집";return true;
      }p.activity="채집 물품 판매 대기";return false;
    }
    const k=chance(s,.75)?"food":"medicine",perks=core.allegiances.localPerks(w,p),unit=c.prices[k]*(1-perks.shop/100),qty=Math.min(1,c.stock[k],p.gold/unit);if(qty<.2)return false;
    const price=round(qty*unit);p.gold=round(p.gold-price);c.treasury=round(c.treasury+price);c.stock[k]=round(c.stock[k]-qty);c.consumed[k]=round(c.consumed[k]+qty);s.stats.cityTrades++;s.stats.cityGold=round(s.stats.cityGold+price);p.energy=clamp(p.energy+18,0,100);return true
  }
  function combatActor(w,p){
    const bonus=(w.clock?p.buffs.elixirUntilAt>w.clock.now:p.buffs.elixirUntil>=w.day)?8:0;
    return B.fighter(p,I.totalStats(p),role(p),bonus);
  }
  function huntBattle(w,p,job=null){
    const start=job?.startedAt??w.clock?.now??w.day,end=job?.endsAt??start;
    const enemy=["서리늑대","황야의 약탈자","길 잃은 망령"][hash(w.seed+"|"+p.city+"|"+start)%3];
    return B.create({kind:"hunt",actors:[combatActor(w,p)],level:p.level,name:enemy,seed:w.seed+"|hunt|"+p.id+"|"+start,startedAt:start,endsAt:end});
  }
  function dungeonBattle(w,g,core){
    const ps=g.members.map(id=>get(w,id)),startedAt=w.clock?(g.runStartedAt??Math.min(w.clock.now,g.endsAt-1)):w.day,endsAt=w.clock?g.endsAt:startedAt;
    const cooperation=R.teamwork(w,ps)+ps.reduce((n,p)=>n+core.allegiances.localPerks(w,p,g.city).dungeon/100,0)/ps.length;
    return B.create({kind:"dungeon",actors:ps.map(p=>combatActor(w,p)),level:g.level,name:Q.DUNGEONS[g.city].boss,heroic:g.difficulty==="heroic",seed:w.seed+"|"+g.id+"|"+startedAt,startedAt,endsAt,cooperation});
  }
  const raidOps={get,role,path,beginTrip,combatActor,history,chat,xp};
  const raidCanCreate=(w,p,id,mode,core)=>Raid.canCreate(w,p,id,mode,core,raidOps);
  const raidEligible=(w,p,g,core)=>Raid.eligible(w,p,g,core,raidOps);
  const raidCounts=(w,g)=>Raid.counts(w,g,raidOps);
  const pvpCanDuel=(w,p,q,core)=>PVP.canDuel(w,p,q,core);
  const pvpCanQueue=(w,p,mode,core)=>PVP.canQueue(w,p,mode,core);
  function rememberBattle(p,b){if(p.id==="self")p.lastBattle=b}
  function battleFor(w,p){return p?(p.pending?.battle||partyOf(w,p)?.battle||Raid.groupOf(w,p)?.battle||null):null}
  function restoreBattles(w,core){
    if(!w.clock)return;
    const me=self(w);
    if(me?.pending?.act==="solo"&&!me.pending.battle){me.pending.battle=huntBattle(w,me,me.pending);B.advance(me.pending.battle,w.clock.now)}
    for(const g of w.social.parties)if(g.phase==="run"&&!g.battle){g.battle=dungeonBattle(w,g,core);B.advance(g.battle,w.clock.now)}
  }
  function nextBattleBoundary(w){
    if(!w.clock)return Infinity;
    const p=self(w),b=battleFor(w,p);
    return Math.min(b&&!b.result?Math.max(w.clock.now+1,B.nextAt(b)):Infinity,Math.max(w.clock.now+1,Raid.nextAt(w)),Math.max(w.clock.now+1,PVP.nextAt(w)));
  }
  function solo(w,p,core,battle=null){
    const s=w.social,c=w.cities[p.city];p.activity="필드 사냥";p.goal="레벨 성장";p.energy=clamp(p.energy-17,0,100);
    battle=battle||huntBattle(w,p);B.advance(battle);rememberBattle(p,battle);
    if(battle.result!=="win"){p.activity="필드 사냥 실패";history(w,p,"필드 사냥 실패 · 경험치/전리품 없음");return false}
    const reward=8+Math.round(p.level*.65),experience=Math.round((20+rand(s,24))*(1+core.allegiances.localPerks(w,p).hunt/100));
    xp(w,p,experience);p.gold=round(p.gold+reward);p.quests++;s.stats.quests++;Q.event(w,p,"hunt");
    I.adventure(w,p);
    if(c.security<55){c.security=clamp(c.security+.36,0,100);p.activity="지역 위협 토벌"}
    if(p.id==="self"||chance(s,.10))history(w,p,"지역 의뢰 완료 · 경험치 "+experience+" / "+reward+"금");
    return true
  }
  function finish(w,g,success,core){
    const s=w.social,ps=g.members.map(id=>get(w,id)).filter(Boolean);
    if(g.battle?.result&&(!w.clock||w.clock.now>=g.endsAt))for(const p of ps)rememberBattle(p,g.battle);
    if(success){s.stats.clears++;for(const p of ps){
      p.clears++;p.energy=clamp(p.energy-23,0,100);p.gold=round(p.gold+Math.round(14+p.level*.95));xp(w,p,58+rand(s,25));const unique=Q.clear(w,p,g.city,g.difficulty,I);I.adventure(w,p,true);if(unique&&p.id==="self")chat(w,p,"system",unique.label+" 획득! 수집 도감에 등록되었습니다.");p.activity="던전 완료";history(w,p,g.dungeon+" 공략 성공");
      if(p.guild)s.guildStats[p.guild].clears++;
    }
      chat(w,get(w,g.leader),"world",g.dungeon+" 공략 성공! 함께한 "+ps.length+"명 고생하셨습니다.");
      core.event(w,"player",g.dungeon+" 공략 성공",ps.map(p=>p.nick).join(", ")+"이 경험치와 전리품을 획득했다.",g.city,w.cities[g.city].owner);
    }else{s.stats.failed++;for(const p of ps){p.energy=clamp(p.energy-6,0,100);p.activity="파티 해산";history(w,p,g.dungeon+" 파티 해산")}
      chat(w,get(w,g.leader),"world",g.dungeon+" 파티가 해산되었습니다. 다음에 다시 도전해요.")}
    if(g.phase==="run"||success)R.dungeon(w,ps,success,g.dungeon);
    for(const p of ps)p.party=null;
    s.parties=s.parties.filter(x=>x.id!==g.id);
  }
  // Manual evacuation remains an optional player choice, never triggered by an attack or low energy.
  function retreat(w,p,core){
    const A=core.allegiances,d=A.patrol(w,p);
    if(!A.hostile(w,p)||T.busy(p))throw Error("적대 지역에서 다른 활동이 없을 때 직접 퇴각할 수 있습니다.");
    const origin=p.city,to=A.retreatTarget(w,p);
    if(!to)throw Error("안전한 도시가 없습니다. 휴전 교섭을 이용하세요.");
    const ended=A.finishCombat(w,p,"leave");if(ended)recordCombatResult(w,p,core,ended);d.retreats++;p.city=to;A.markSafe(w,p);p.activity="적대 지역에서 직접 퇴각";
    history(w,p,core.P[origin].name+" → "+core.P[to].name+" 직접 퇴각");
    return core.P[to].name+"으로 퇴각했습니다."
  }
  function recordArrivalEncounter(w,p,core){
    const A=core.allegiances,old=A.combat(w,p);if(old){const ended=A.finishCombat(w,p,"leave");recordCombatResult(w,p,core,ended)}
    const b=A.startCombat(w,p);if(!b)return;
    const msg=core.P[b.city].name+" · "+b.attacker+"이 달려들었다! 전투 시작";
    history(w,p,msg);
    if(p.id==="self"){chat(w,p,"system",msg);core.event(w,"player","경비병 전투 시작",p.nick+" · "+msg,b.city,b.faction)}
  }
  function recordCombatResult(w,p,core,b){
    if(!b)return;
    const msg=core.P[b.city].name+" · "+b.attacker+" · "+core.allegiances.COMBAT_RESULTS[b.result]+" ("+b.round+"회 공방)";
    history(w,p,msg);
    if(p.id==="self"){chat(w,p,"system",msg);core.event(w,"player","경비병 전투 "+core.allegiances.COMBAT_RESULTS[b.result],p.nick+" · "+msg,b.city,b.faction)}
  }
  function combatTick(w,core){
    if(!w.clock)return 0;const A=core.allegiances;let changed=0;
    for(const p of players(w)){
      const turn=A.advanceCombat(w,p);if(!turn)continue;
      changed+=turn.rounds+(turn.result?1:0);if(turn.result)recordCombatResult(w,p,core,turn.result)
    }
    const me=self(w);
    if(me?.pending?.act==="solo"){
      const job=me.pending;job.battle??=huntBattle(w,me,job);changed+=B.advance(job.battle,w.clock.now);
    }
    for(const g of w.social.parties)if(g.phase==="run"){
      g.battle??=dungeonBattle(w,g,core);changed+=B.advance(g.battle,w.clock.now);
    }
    return changed+Raid.advance(w,core,raidOps)+PVP.advance(w,raidOps)
  }
  function partyTick(w,core){
    const s=w.social;
    for(const g of [...s.parties]){
      const leader=get(w,g.leader);
      if(!leader){finish(w,g,false,core);continue}
      if(g.phase==="recruit"){
        if(w.clock?w.clock.now>=g.deadlineAt:w.day>g.deadline){finish(w,g,false,core);continue}
        const candidates=players(w).filter(p=>p.id!=="self"&&eligible(w,p,g,core));
        // Favor local players, guildmates, friends, and missing roles.
        candidates.sort((a,b)=>(a.city===g.city?0:3)-(b.city===g.city?0:3)+R.partyPreference(w,b,g)-R.partyPreference(w,a,g)||(leader.friends.includes(b.id)?1:0)-(leader.friends.includes(a.id)?1:0)||a.id.localeCompare(b.id));
        let count=0;for(const p of candidates){if(count>=2||g.phase!=="recruit")break;if(join(w,p,g,core))count++}
        if((w.clock?Math.floor((w.clock.now-g.createdAt)/T.MINUTE)===3:w.day===g.created+3)&&g.phase==="recruit")chat(w,leader,"world",g.dungeon+" "+g.members.length+"/5 · "+needed(w,g)+" 구합니다.");
      }else if(g.phase==="gather"){
        if(w.clock?w.clock.now>=g.deadlineAt:w.day>g.deadline){finish(w,g,false,core);continue}
        const ps=g.members.map(id=>get(w,id));
        for(const p of ps)if(!p.travel&&p.city!==g.city){const route=path(w,p.city,g.city,core);if(route&&route.length)beginTrip(w,p,route,core)}
        if(ps.every(p=>!p.travel&&p.city===g.city)){g.phase="run";g.remaining=w.clock?(g.difficulty==="heroic"?9+rand(s,7):5+rand(s,6)):2+rand(s,2);if(w.clock){g.endsAt=w.clock.now+g.remaining*T.MINUTE;g.deadlineAt=g.endsAt;g.runStartedAt=w.clock.now;g.battle=dungeonBattle(w,g,core);}for(const p of ps)p.activity=g.dungeon+" 공략 중";chat(w,leader,"party","모두 집결 완료! "+g.dungeon+" 입장합니다.",{party:g.id})}
      }else{
        if(w.clock)g.remaining=Math.max(0,Math.ceil((g.endsAt-w.clock.now)/T.MINUTE));else g.remaining--;if(g.remaining<=0){
          g.battle??=dungeonBattle(w,g,core);B.advance(g.battle);finish(w,g,g.battle.result==="win",core)
        }
      }
    }
  }
  function schedule(w,p){
    if(p.id==="self")return;
    const s=w.social,was=p.online,cadence=(w.day+p.schedule.offset)%7<p.schedule.days;
    let want;
    if(w.clock){
      const i=Number(p.id.slice(2))-1,h=T.hour(w.clock.now),kind=(i+Math.floor(i/8))%4,shift=(i%3)-1;
      const start=kind===0?18+shift:kind===1?15+shift:kind===2?22+shift:(Math.floor(i/4)*5+i%3)%24;
      const duration=kind===0?5:kind===1?6:kind===2?6:5;
      const day=T.dayKey(w.clock.now),scheduled=(day+p.schedule.offset)%7<p.schedule.days+1;
      want=p.party||p.raid||p.pvp||p.travel||(scheduled&&((h-start+24)%24<duration));
    }else want=p.party||p.raid||p.pvp||p.travel||((cadence&&chance(s,.91))||(!cadence&&chance(s,.24)));
    p.online=!!want;
    if(p.online&&!was){s.stats.logins++;p.activity="접속 · 모험 준비";p.energy=clamp(p.energy+35,0,100);history(w,p,"세계에 접속");if(w.clock)p.nextActionAt=w.clock.now+rand(s,3)*T.MINUTE}
    else if(!p.online&&was){s.stats.logouts++;p.activity="오프라인";p.lastSeen=w.day;history(w,p,"접속 종료")}
    if(p.online){if(!w.clock||p.lastOnlineDay!==w.day){p.onlineDays++;p.lastOnlineDay=w.day}p.lastSeen=w.day}
  }
  const due=(w,p)=>!w.clock||(p.nextActionAt||0)<=w.clock.now;
  function initializeRealtime(w,core){
    PVP.ensure(w);PVP.rollover(w,raidOps);
    for(const p of players(w)){p.nextActionAt=w.clock.now+rand(w.social,8)*T.MINUTE;p.pending=null;
      if(p.travel){const total=clamp(p.travel.total,1,5),remaining=Math.max(1,Math.ceil(total*p.travel.remaining/p.travel.total));p.travel.total=total;p.travel.remaining=remaining;p.travel.endsAt=w.clock.now+remaining*T.MINUTE}
      if(p.buffs.elixirUntil>=w.day)p.buffs.elixirUntilAt=w.clock.now+30*T.MINUTE;
      schedule(w,p)
    }
    for(const g of w.social.parties){g.createdAt=w.clock.now;g.deadlineAt=w.clock.now+(g.phase==="recruit"?5:12)*T.MINUTE;if(g.phase==="run"){g.remaining=g.difficulty==="heroic"?10:6;g.endsAt=w.clock.now+g.remaining*T.MINUTE;g.deadlineAt=g.endsAt;g.runStartedAt=w.clock.now;delete g.battle}}
  }
  function completePending(w,core){
    const p=self(w);if(!p?.pending||p.pending.endsAt>w.clock.now)return false;
    const job=p.pending;if(job.act==="solo"){job.battle??=huntBattle(w,p,job);B.advance(job.battle,w.clock.now)}p.pending=null;
    try{const msg=actionInternal(w,core,job.act,job.arg,job.battle);history(w,p,msg);chat(w,p,"system",msg);Q.update(w,p,a=>chat(w,p,"system","업적 달성: "+a.name));}
    catch(e){p.activity="활동 중단";history(w,p,e.message);chat(w,p,"system",e.message)}
    return true
  }
  function tick(w,core){
    const s=w.social;if(!s)return;I.expire(w);
    const bots=players(w).filter(p=>p.id!=="self");
    for(const p of players(w)){if(!w.clock)Q.reset(w,p);schedule(w,p);if(p.online){if(p.travel){travelTick(w,p,core)}else{core.allegiances.markSafe(w,p);if(!T.busy(p))p.energy=clamp(p.energy+(w.clock?1:13),0,100)}}else p.energy=clamp(p.energy+(w.clock?2:18),0,100)}
    for(const p of bots)if(p.online&&!p.raid&&!p.pvp&&due(w,p)){Q.bot(w,p,n=>xp(w,p,n));if(!p.party&&!p.travel&&p.level===30&&chance(s,.07))Q.botExchange(w,p,I)}
    // Let registered groups reserve positions before individual decisions.
    PVP.tick(w,core,raidOps);
    Raid.tick(w,core,raidOps);
    partyTick(w,core);
    const acted=new Set();const sorted=[...bots].sort((a,b)=>a.id.localeCompare(b.id));const offset=(w.clock?Math.floor(w.clock.now/T.MINUTE):w.day)%sorted.length;
    for(let i=0;i<sorted.length;i++){
      const p=sorted[(i+offset)%sorted.length];
      if(!p.online||T.busy(p)||(w.clock?!due(w,p):p.lastActionDay===w.day))continue;
      if(w.clock){p.nextActionAt=w.clock.now+(8+rand(s,13))*T.MINUTE;acted.add(p.id)}
      p.lastActionDay=w.day;
      if(p.energy<38){p.activity="여관에서 휴식";p.goal="회복";cityTrade(w,p,core,false);p.energy=clamp(p.energy+25+core.allegiances.localPerks(w,p).rest,0,100);continue}
      if(w.clock&&p.guild&&core.allegiances.weeklyReady(w,p)){const msg=core.allegiances.claimWeek(w,p);history(w,p,msg);}
      if(w.clock&&core.worldEvents.bot(w,core,p,n=>xp(w,p,n)))continue;
      const rally=w.clock&&p.guild?core.allegiances.rally(w,p.guild):null,trait=R.type(p);
      if(w.clock&&chance(s,((rally&&rally.city!==p.city&&rally.endsAt-w.clock.now>25*T.MINUTE)?0.10+p.guildLoyalty/500:0.07)*(trait?.event||1))){
        const incident=core.worldEvents.active(w).filter(e=>e.city!==p.city&&e.endsAt-w.clock.now>25*T.MINUTE).map(e=>({e,steps:path(w,p.city,e.city,core,p)})).filter(x=>x.steps?.length&&x.steps.length<=2).sort((a,b)=>Number(b.e.id===rally?.id)-Number(a.e.id===rally?.id)||R.eventBias(w,p,b.e)-R.eventBias(w,p,a.e)||a.steps.length-b.steps.length)[0];
        if(incident){beginTrip(w,p,incident.steps,core);p.goal=(incident.e.id===rally?.id?"길드 집결 · ":"")+core.worldEvents.DEFS[incident.e.kind].title+" 지원";continue}
      }
      if(chance(s,.10))cityTrade(w,p,core,false);
      let open=s.parties.filter(g=>eligible(w,p,g,core)).sort((a,b)=>R.partyPreference(w,p,b)-R.partyPreference(w,p,a)||Number(b.difficulty==="heroic")-Number(a.difficulty==="heroic"))[0];if(open&&chance(s,Math.min(.95,(p.style==="던전 중시"?.65:.20)*(trait?.party||1)+Math.max(0,R.partyPreference(w,p,open))*.025))){join(w,p,open,core);continue}
      if(s.parties.length<12&&chance(s,(p.style==="던전 중시"?.14:.035)*(trait?.party||1))){createParty(w,p,core,Q.canHeroic(p,I)&&chance(s,.67)?"heroic":"normal");continue}
      if(p.progress.active["region:"+p.city+":1"]?.value<2&&chance(s,.16)){solo(w,p,core);continue}
      if(I.botTurn(w,p)){xp(w,p,9);continue}
      if(p.style==="채집·거래"&&chance(s,.64)){p.goal="재료 채집·거래";cityTrade(w,p,core,true);xp(w,p,9);continue}
      if(chance(s,(p.style==="친목 중시"?.23:.065)*(trait?.talk||1))){
        p.activity="마을에서 교류";p.goal="친구·길드 활동";
        if(!p.guild&&chance(s,.28)){R.guildChange(p,R.chooseGuild(w,p,GUILDS).id);history(w,p,GUILD[p.guild].name+" 길드 가입");chat(w,p,"guild","안녕하세요! 오늘부터 잘 부탁드려요.")}
        else {
          const alternative=R.betterGuild(w,p,GUILDS);
          if(alternative){R.guildChange(p,alternative.id);history(w,p,alternative.name+" 길드로 이동 · 친한 동료 합류");chat(w,p,"guild","친한 동료들과 함께하려고 가입했습니다.");continue}
          const partner=online(w).filter(q=>q.id!==p.id&&q.id!=="self"&&q.city===p.city&&!T.busy(q)&&R.talkReady(w,p,q)).sort((a,b)=>R.score(w,p,b)-R.score(w,p,a)||a.id.localeCompare(b.id))[0];
          if(partner){const familiar=R.score(w,p,partner)>=12;chat(w,p,"city",partner.nick+"님, "+(familiar?"또 만났네요! ":"반갑습니다! ")+R.tone(p,"greet"));chat(w,partner,"city",p.nick+"님 반갑습니다. "+R.tone(partner,"greet"));R.remember(w,p,partner,"talk",core.P[p.city].name)}
          else if(p.guild&&chance(s,.25))chat(w,p,"guild",core.P[p.city].name+" 쪽에 계신 분 있나요?");
          else if(chance(s,.25))chat(w,p,"city","오늘 "+(w.cities[p.city].shortage?"식량이 부족하네요.":"마을이 평화롭네요."));
        }continue
      }
      if(chance(s,.085*(p.temperament==="explorer"?1.65:1))){const r=Object.values(w.routes).filter(r=>(r.a===p.city||r.b===p.city)&&core.relation(w,w.cities[r.a].owner,w.cities[r.b].owner)>-45);if(r.length){const choices=r.map(q=>q.a===p.city?q.b:q.a).filter(c=>!core.allegiances.hostile(w,p,c));if(!choices.length)continue;const fresh=choices.filter(c=>!p.progress.visited[c]||!p.progress.dungeons[c]?.heroic&&Q.canHeroic(p,I));const destination=pick(s,fresh.length?fresh:choices);beginTrip(w,p,[destination],core);p.goal=Q.canHeroic(p,I)?Q.goal(p):"새 지역 탐험";continue}}
      solo(w,p,core)
    }
    for(const p of players(w)){if(p.id!=="self"&&p.online&&(!w.clock||acted.has(p.id)))Q.bot(w,p,n=>xp(w,p,n));Q.update(w,p,a=>{if(p.id==="self")chat(w,p,"system","업적 달성: "+a.name+" · 칭호 "+a.title)})}
    if(w.clock?Math.floor(w.clock.now/T.MINUTE)%15===0:w.day%3===0){const a=online(w).filter(p=>p.id!=="self"&&!p.party&&!p.travel);if(a.length){const p=pick(s,a);chat(w,p,"world",p.level<30?"오늘도 레벨 올리는 중입니다. 현재 "+p.level+"레벨!":"오늘 목표는 "+Q.goal(p)+"! "+core.P[p.city].name+" 근처입니다.")}}
  }
  function createSelf(w,core,nick,race,classId,city){
    if(self(w))throw Error("이미 내 모험가가 있습니다.");
    nick=String(nick).trim().slice(0,24);if(!nick||players(w).some(p=>p.nick===nick))throw Error("사용 가능한 고유 닉네임을 입력하세요.");
    if(!RACES.includes(race)||!CLASS[classId]||!core.P[city])throw Error("캐릭터 설정 오류");
    const p=profile(w,core.P[city],96,classId,core,true,nick,race);players(w).push(p);R.register(w,p);core.allegiances.register(w,p);core.allegiances.markSafe(w,p);chat(w,p,"system",p.nick+"님이 세계에 접속했습니다.");return p
  }
  function actionInternal(w,core,act,arg,battle=null){
    const p=self(w);
    if(!p)throw Error("먼저 내 모험가를 생성하세요.");
    if(act==="friend"){
      const target=get(w,arg);if(!target||target.id===p.id)throw Error("모험가를 선택하세요.");
      if(p.friends.includes(arg)){p.friends=p.friends.filter(id=>id!==arg);return "친구 목록에서 제거했습니다."}
      if(p.friends.length>=30)throw Error("친구는 30명까지 등록할 수 있습니다.");
      p.friends.push(arg);history(w,p,target.nick+" 친구 추가");return target.nick+"님을 친구로 추가했습니다."
    }
    if(act==="greet"){
      const q=get(w,arg);if(!q||q.id===p.id||!q.online)throw Error("접속 중인 가상 모험가를 선택하세요.");
      if(!R.talkReady(w,p,q))throw Error("최근 대화했습니다. 30분 후 다시 인사할 수 있습니다.");
      chat(w,p,"whisper",q.nick+"님, 안녕하세요!",{target:q.id});
      const old=R.get(w,p,q),familiar=R.score(w,p,q)>=12;
      chat(w,q,"whisper",p.nick+"님 반갑습니다! "+(familiar?memoryLine(w,core,p,q,old):"")+" "+R.tone(q,"greet"),{target:p.id});
      R.remember(w,p,q,"talk","귓속말");return q.nick+"님과 대화했습니다."
    }
    if(act==="guild"){
      if(!GUILD[arg])throw Error("길드를 선택하세요.");R.guildChange(p,arg);history(w,p,GUILD[arg].name+" 가입");chat(w,p,"guild","안녕하세요, 잘 부탁드립니다.");
      const member=players(w).find(x=>x.id!=="self"&&x.guild===arg&&x.online);if(member)chat(w,member,"guild","반갑습니다, "+p.nick+"님!");return GUILD[arg].name+"에 가입했습니다."
    }
    if(act==="unguild"){R.guildChange(p,null);return "길드를 탈퇴했습니다."}
    if(act==="questAccept"){Q.accept(w,p,arg);return "퀘스트 수락 완료"}
    if(act==="questAbandon"){Q.abandon(w,p,arg);return "퀘스트 포기 완료"}
    if(act==="questClaim"){Q.claim(w,p,arg,n=>xp(w,p,n));return "퀘스트 보상 수령 완료"}
    if(act==="exchange"){const it=Q.exchange(w,p,arg,I);return it.label+" 교환 완료"}
    if(act==="title"){Q.setTitle(p,arg||"");return "칭호 변경 완료"}
    if(act==="guildWeekly")return core.allegiances.claimWeek(w,p);
    if(act==="guildReward")return core.allegiances.guildBuy(w,p,arg,core);
    if(act==="repReward")return core.allegiances.repBuy(w,p,arg,core);
    if(act==="eventHelp")return core.worldEvents.help(w,core,p,core.worldEvents.find(w,arg),n=>xp(w,p,n));
    if(act==="eventBuy")return core.worldEvents.buy(w,core,p,arg);
    if(["socketGem","applyRune"].includes(act)&&core.allegiances.combat(w,p))throw Error("전투가 끝난 뒤 장비를 수정하세요.");
    const itemResult=I.action(w,p,act,arg);if(itemResult!==null)return itemResult;
    if(act==="leave"){
      const g=partyOf(w,p);if(!g)throw Error("참가한 파티가 없습니다.");
      if(g.leader===p.id||g.phase!=="recruit"){finish(w,g,false,core);return "파티를 해산했습니다."}
      g.members=g.members.filter(id=>id!==p.id);p.party=null;p.activity="파티 탈퇴";return "파티에서 나왔습니다."
    }
    if(p.party||p.travel)throw Error("현재 파티 활동 또는 이동 중입니다.");
    if(act==="join"){const g=w.social.parties.find(x=>x.id===arg);if(!g||!join(w,p,g,core))throw Error("파티에 참가할 수 없습니다. 역할, 레벨, 이동 거리를 확인하세요.");return "파티 참가 완료. 시간이 진행되면 자동 집결합니다."}
    if(act==="party"){if(!createParty(w,p,core,arg||"normal"))throw Error("현재 파티를 모집할 수 없습니다.");return "모집을 시작했습니다. 가상 모험가들이 참여합니다."}
    if(act==="travel"){if(!core.P[arg]||p.city===arg)throw Error("다른 거점을 선택하세요.");let steps=path(w,p.city,arg,core);if(!steps?.length)throw Error("현재 이동 가능한 교역로가 없습니다.");const ended=core.allegiances.finishCombat(w,p,"leave");if(ended)recordCombatResult(w,p,core,ended);beginTrip(w,p,steps,core);return core.P[arg].name+"으로 이동을 시작합니다."}
    if(!w.clock&&p.lastActionDay===w.day)throw Error("오늘의 개인 활동을 마쳤습니다. 시간을 진행하세요.");
    if(act==="solo"){if(p.energy<20)throw Error("기력이 부족합니다. 여관에서 휴식하세요.");const won=solo(w,p,core,battle);p.lastActionDay=w.day;return won?"필드 사냥 완료":"필드 사냥 실패 · 보상 없음"}
    if(act==="gather"){cityTrade(w,p,core,true);xp(w,p,9);p.lastActionDay=w.day;return "채집 활동 완료"}
    if(act==="rest"){cityTrade(w,p,core,false);p.energy=clamp(p.energy+32+core.allegiances.localPerks(w,p).rest,0,100);p.activity="여관에서 휴식";p.lastActionDay=w.day;return "휴식 완료"}
    throw Error("지원하지 않는 행동입니다.")
  }
  function action(w,core,act,arg){
    const p=self(w);if(!p)throw Error("먼저 내 모험가를 생성하세요.");
    if(act==="pvpDuel")return PVP.duel(w,p,get(w,arg),core,raidOps);
    if(act==="pvpQueue")return PVP.joinQueue(w,p,arg,core,raidOps);
    if(act==="pvpLeave")return PVP.leave(w,p,raidOps);
    if(act==="pvpSkill"){PVP.queueSkill(PVP.battleFor(w,p),p.id,arg);return arg?"다음 공방 스킬 예약":"스킬 자동 선택"}
    if(act==="pvpTactic"){PVP.tactic(PVP.battleFor(w,p),p.id,arg);return "전술 변경 완료"}
    if(act==="pvpObjective"){PVP.objective(PVP.battleFor(w,p),p.id,arg);return "다음 공방 거점 이동 예약"}
    if(p.pvp&&!["friend","greet","combatTactic","combatLeave"].includes(act))throw Error("PvP 활동 중입니다. 매칭 신청을 취소하거나 경기를 완료하세요.");
    if(act==="raidCreate"){const [id,mode]=String(arg).split("|");Raid.create(w,p,id,mode||"open",core,raidOps);return "공격대 모집을 시작했습니다."}
    if(act==="raidJoin"){Raid.join(w,p,w.social.raids.groups.find(g=>g.id===arg),core,raidOps);return "공격대 참가 완료"}
    if(act==="raidLeave")return Raid.leave(w,p,core,raidOps);
    if(act==="raidExchange")return Raid.exchange(w,p,arg,raidOps);
    if(p.raid&&!["battleSkill","battleTactic","combatTactic","combatLeave","friend","greet"].includes(act))throw Error("공격대 활동 중입니다. 공격대가 끝난 뒤 이용하세요.");
    if(act==="talentSpend"||act==="talentReset"){
      if(T.busy(p)||core.allegiances.combat(w,p))throw Error("이동·활동·전투가 끝난 뒤 특성을 변경하세요.");
      const build=p.talents||{};C.validate(p.classId,p.level,build);
      if(act==="talentReset"){p.talents={};return "특성을 초기화했습니다."}
      if(!C.canSpend(p.classId,p.level,build,arg))throw Error("특성 포인트, 선행 특성, 최대 순위를 확인하세요.");
      p.talents={...build,[arg]:(build[arg]||0)+1};return "특성 습득 완료";
    }
    if(w.clock){
      if(act==="battleSkill"){B.queue(battleFor(w,p),p.id,arg);return arg?"다음 공방에 스킬 예약":"스킬 자동 선택으로 복귀"}
      if(act==="battleTactic"){B.tactic(battleFor(w,p),p.id,arg);return arg==="attack"?"공격 전술 선택":"방어 전술 선택"}
      if(act==="combatTactic"){core.allegiances.setCombatTactic(w,p,arg);return arg==="attack"?"공격 전술 선택":"방어 전술 선택"}
      if(act==="combatLeave"){const ended=core.allegiances.finishCombat(w,p,"leave");if(!ended)throw Error("진행 중인 경비병 전투가 없습니다.");recordCombatResult(w,p,core,ended);return "전투에서 이탈했습니다."}
      if(act==="retreat"){const msg=retreat(w,p,core);history(w,p,msg);return msg}
      if(act==="amnesty"){const n=core.allegiances.amnesty(w,p,arg),msg=core.F[arg].name+" 휴전 교섭 · 평판 +"+n;history(w,p,msg);return msg}
      if(act==="cancelActivity"){if(!p.pending)throw Error("진행 중인 활동이 없습니다.");p.pending=null;p.activity="대기 중";return "활동을 취소했습니다."}
      if(p.pending)throw Error("진행 중인 활동을 마치거나 취소하세요.");
      if(T.durations[act]){
        if(T.busy(p))throw Error("파티 활동 또는 이동 중입니다.");
        if(act==="eventHelp"&&!core.worldEvents.eligible(w,p,core.worldEvents.find(w,arg),true))throw Error("현지에 위치하고 기력과 남은 시간을 확인하세요.");
        if(act==="solo"&&p.energy<20||["gatherProf","craft"].includes(act)&&p.energy<10)throw Error("기력이 부족합니다.");
        if(act==="gatherProf"&&(!I.PROF[arg]?.[1]||!p.professions[arg]))throw Error("채집 기술이 필요합니다.");
        if(act==="craft"&&!I.canCraft(p,I.REC[arg]))throw Error("숙련도·재료·가방을 확인하세요.");
        const duration=act==="craft"?T.durations.craft+Math.min(90,I.REC[arg].skill)*T.SECOND:T.durations[act];
        p.pending={act,arg:arg??null,startedAt:w.clock.now,endsAt:w.clock.now+duration};if(act==="solo")p.pending.battle=huntBattle(w,p,p.pending);p.activity=T.labels[act]+" 진행 중";return p.activity+" · "+T.format(duration);
      }
    }
    const result=actionInternal(w,core,act,arg);Q.update(w,p,a=>chat(w,p,"system","업적 달성: "+a.name+" · 칭호 "+a.title));return result
  }

  function memoryLine(w,core,p,q,old){
    if(!old)return "";const m=old.milestone;if(!m)return "지난번에 이야기했었죠!";
    return m.reason==="clear"?"지난 "+m.detail+" 공략 기억나요.":m.reason==="eventWin"?m.detail+"에서 함께 지원했었죠.":m.reason==="trade"?"지난번 경매 거래 감사합니다.":"지난번 경매에서 경쟁했었죠.";
  }
  function send(w,core,channel,raw){
    const p=self(w),text=String(raw).trim().slice(0,180);if(!p)throw Error("내 모험가를 먼저 생성하세요.");
    if(!text)throw Error("메시지를 입력하세요.");
    if(!["world","city","guild","party"].includes(channel)||channel==="guild"&&!p.guild||channel==="party"&&!p.party&&!p.raid)throw Error("참가할 수 없는 채널입니다.");
    chat(w,p,channel,text);
    const candidates=online(w).filter(q=>q.id!=="self"&&(channel==="world"||channel==="city"&&q.city===p.city&&!q.travel||channel==="guild"&&q.guild===p.guild||channel==="party"&&(q.party||q.raid)===(p.party||p.raid)));
    if(candidates.length){
      const s=w.social,q=[...candidates].sort((a,b)=>Number(p.friends.includes(b.id))-Number(p.friends.includes(a.id))+R.score(w,p,b)/20-R.score(w,p,a)/20+(R.type(b)?.talk||1)-(R.type(a)?.talk||1)||a.id.localeCompare(b.id))[0];
      const lower=text.toLowerCase();
      let reply;
      if(/안녕|반갑|하이|hello|hi\b/.test(lower))reply=p.nick+"님 반갑습니다! "+core.P[q.city].name+"에 있어요.";
      else if(/파티|던전|공략|같이/.test(lower)){const g=partyOf(w,q);reply=g?g.dungeon+" "+g.members.length+"/5 파티에 속해 있어요.":"저는 "+CLASS[q.classId].name+" "+q.level+"레벨이에요. 파티 모집을 확인해 볼게요."}
      else if(/거래|장비|골드|금화/.test(lower))reply="거래소에 지금 "+w.social.listings.length+"개 품목이 올라와 있어요!";
      else if(/어디|지역|지도|사냥/.test(lower))reply=core.P[q.city].name+"에서 "+q.activity+" 중입니다.";
      else reply=pick(s,["모험 잘 되시길!","저는 지금 "+q.activity+" 중이에요.","오늘은 "+q.goal+"에 집중하고 있어요."]);
      const old=R.get(w,p,q);if(R.score(w,p,q)>=12||R.score(w,p,q)<=-12)reply+=" "+memoryLine(w,core,p,q,old);
      reply+=" "+R.tone(q,/안녕|반갑|하이|hello|hi\b/.test(lower)?"greet":"other");
      chat(w,q,channel,reply,{city:p.city,guild:p.guild,party:p.party||p.raid});R.remember(w,p,q,"talk",channel==="guild"?"길드 채팅":channel==="party"?"파티 채팅":"채팅");
    }
    return true
  }
  function stats(w){const s=w.social,a=players(w),bots=a.filter(p=>p.id!=="self");return {total:bots.length,online:bots.filter(p=>p.online).length,travel:a.filter(p=>p.online&&p.travel).length,parties:s.parties.length,recruit:s.parties.filter(g=>g.phase==="recruit").length,run:s.parties.filter(g=>g.phase==="run").length,listings:s.listings.length,guilds:GUILDS.length,clears:s.stats.clears,auctionSales:s.stats.auctionSales,quests:s.stats.quests}}
  const api={pvp:PVP,pvpCanDuel,pvpCanQueue,raid:Raid,raidCanCreate,raidEligible,raidCounts,combat:B,classes:C,battleFor,restoreBattles,nextBattleBoundary,relationships:R,initializeRealtime,completePending,combatTick,progress:Q,items:I,CLASSES,CLASS,ROLE,CAP,STYLES,RACES,SLOTS,GUILDS,GUILD,DUNGEONS,QUALITY,init,ensure,check,tick,stats,get,self,online,role,power,xpNeeded,partyOf,counts,needed,eligible,createSelf,action,send};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostPlayers=api;
})(typeof globalThis!=="undefined"?globalThis:this);
