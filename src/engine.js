/* Frostmarch — deterministic, dependency-free simulation. All quantities are game units. */
(function (root) {
  "use strict";
  const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
  const Social=typeof module!=="undefined"&&module.exports?require("./players.js"):root.FrostPlayers;
  const A=typeof module!=="undefined"&&module.exports?require("./allegiances"):root.FrostAllegiances;
  const W=typeof module!=="undefined"&&module.exports?require("./world-events"):root.FrostWorldEvents;
  const GOODS = {
    food: { name: "식량", icon: "🌾", base: 2, color: "#d9bb79" },
    wood: { name: "목재", icon: "🪵", base: 3, color: "#96ae81" },
    ore: { name: "광석", icon: "⛏", base: 5, color: "#a1b4c8" },
    tools: { name: "도구", icon: "⚒", base: 9, color: "#d49c7c" },
    medicine: { name: "약초·약품", icon: "✚", base: 6, color: "#85c1b7" }
  };
  const KEYS = Object.keys(GOODS);
  const FACTIONS = [
    { id: "silver", name: "은빛 맹약", color: "#77b8e5", symbol: "◆", race: ["인간","드워프"], description: "남서부 요새와 장인 도시를 중심으로 결속한 맹약." },
    { id: "ember", name: "잿바람 부족", color: "#e59269", symbol: "▲", race: ["오크","인간"], description: "동쪽 고원에서 광석과 사냥을 기반으로 살아가는 부족 연합." },
    { id: "vale", name: "서리숲 의회", color: "#96c798", symbol: "✦", race: ["엘프","인간"], description: "남부 산림과 강 유역을 지키는 숲의 도시들." },
    { id: "grave", name: "무덤등불 연맹", color: "#c4a5df", symbol: "✧", race: ["언데드","엘프"], description: "북방의 폐허에서 스스로의 자유를 지키는 도시 연합." }
  ];
  // x,y belong to a fixed, original continental geography. Each city specializes
  // in different outputs; no copyrighted map or place names are used.
  const CITIES = [
    {id:"frostgate",name:"서리관문",type:"요새",faction:"silver",x:246,y:358,terrain:"설산 기슭",capacity:52,food:0.84,wood:0.85,ore:1.2,medicine:0.7,tools:1.3,pop:32},
    {id:"ironhall",name:"철맥전당",type:"광산 도시",faction:"silver",x:180,y:242,terrain:"철광 산맥",capacity:45,food:0.55,wood:0.75,ore:2.4,medicine:0.6,tools:1.6,pop:26},
    {id:"whiteharbor",name:"백파 항구",type:"항구",faction:"silver",x:157,y:469,terrain:"서해안",capacity:55,food:1.50,wood:0.7,ore:0.65,medicine:0.9,tools:1.15,pop:34},
    {id:"ashpeak",name:"재바람 봉우리",type:"요새",faction:"ember",x:738,y:246,terrain:"붉은 고원",capacity:49,food:0.85,wood:0.65,ore:1.45,medicine:0.65,tools:1.15,pop:30},
    {id:"bloodstone",name:"적석 채석장",type:"광산 마을",faction:"ember",x:850,y:363,terrain:"현무암 협곡",capacity:44,food:0.55,wood:0.55,ore:2.5,medicine:0.55,tools:1.3,pop:26},
    {id:"windcamp",name:"바람마루",type:"목축 마을",faction:"ember",x:731,y:463,terrain:"바람 고원",capacity:50,food:2.05,wood:0.65,ore:0.8,medicine:0.85,tools:0.9,pop:29},
    {id:"greenbough",name:"푸른가지",type:"숲의 도시",faction:"vale",x:431,y:474,terrain:"침엽수림",capacity:54,food:1.8,wood:1.7,ore:0.45,medicine:1.45,tools:0.85,pop:34},
    {id:"larkvale",name:"종달골",type:"농경 마을",faction:"vale",x:586,y:538,terrain:"남부 계곡",capacity:55,food:2.4,wood:1.15,ore:0.45,medicine:1.1,tools:0.8,pop:32},
    {id:"moonwatch",name:"달그늘 감시소",type:"감시소",faction:"vale",x:524,y:349,terrain:"검은숲 경계",capacity:43,food:0.9,wood:2.1,ore:0.7,medicine:1.65,tools:0.85,pop:27},
    {id:"palehold",name:"창백왕관",type:"요새",faction:"grave",x:463,y:139,terrain:"영구 동토",capacity:48,food:0.5,wood:0.55,ore:1.5,medicine:1.2,tools:1.35,pop:29},
    {id:"lantern",name:"등불묘원",type:"폐허 도시",faction:"grave",x:633,y:115,terrain:"빙하 해안",capacity:45,food:0.8,wood:0.5,ore:1.0,medicine:2.5,tools:1.1,pop:27},
    {id:"mistcross",name:"안개나루",type:"교역 마을",faction:"grave",x:424,y:254,terrain:"동토 습지",capacity:48,food:1.25,wood:0.75,ore:0.9,medicine:1.7,tools:0.8,pop:28}
  ];
  const LINKS = [
    ["ironhall","frostgate"],["frostgate","whiteharbor"],["ironhall","mistcross"],["frostgate","mistcross"],["frostgate","greenbough"],["whiteharbor","greenbough"],
    ["palehold","mistcross"],["palehold","lantern"],["lantern","ashpeak"],["mistcross","moonwatch"],["mistcross","ashpeak"],["moonwatch","greenbough"],["moonwatch","ashpeak"],["moonwatch","windcamp"],["greenbough","larkvale"],["larkvale","windcamp"],["ashpeak","bloodstone"],["ashpeak","windcamp"],["bloodstone","windcamp"]
  ];
  const JOBS = [
    {id:"farmer",name:"농부",good:"food",rate:3.4},{id:"hunter",name:"사냥꾼",good:"food",rate:2.5},
    {id:"lumber",name:"벌목꾼",good:"wood",rate:1.65},{id:"miner",name:"광부",good:"ore",rate:1.55},
    {id:"smith",name:"대장장이",good:"tools",rate:0.92},{id:"herbalist",name:"약초꾼",good:"medicine",rate:1.15},
    {id:"merchant",name:"상인"},{id:"guard",name:"경비병"},{id:"adventurer",name:"모험가"}
  ];
  const JOB = Object.fromEntries(JOBS.map(x=>[x.id,x]));
  const P = Object.fromEntries(CITIES.map(x=>[x.id,x]));
  const F = Object.fromEntries(FACTIONS.map(x=>[x.id,x]));
  const routeId = (a,b)=>[a,b].sort().join(":");
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const round=n=>Math.round(n*100)/100;
  const sum=(a,fn=x=>x)=>a.reduce((t,x)=>t+fn(x),0);
  const goods=(n=0)=>Object.fromEntries(KEYS.map(k=>[k,n]));
  const seedHash=(s)=>{let h=2166136261;for(const c of String(s)){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0||1};
  const rand=(w)=>{let x=w.rng>>>0; x^=x<<13;x^=x>>>17;x^=x<<5;w.rng=x>>>0||1;return w.rng/4294967296};
  const pick=(w,a)=>a[Math.floor(rand(w)*a.length)];
  const chance=(w,p)=>rand(w)<p;
  const range=(w,a,b)=>a+rand(w)*(b-a);
  const names={
    인간:[["하렌","리나","엘리안","베르칸","세린","유렌","마라","레온","이사","테른"],["윈터","브램","로웰","스톤","애쉬","리드"]],
    드워프:[["그룬","브린","도릭","모라","헤르딘","바르가","킬란","트린"],["철손","깊은맥","바위심장","은망치","눈수염"]],
    엘프:[["실레","아렐","라시엔","넬리아","에린","사일","티엘","로리아"],["새벽잎","달빛","바람결","녹빛","별나무"]],
    오크:[["가록","우르사","타룬","모가","라크","보르","나크","카르마"],["잿바람","붉은돌","검은뿔","서리송곳니","고원발"]],
    언데드:[["베일","노르","렌시아","이르","세르반","루안","미르","오델"],["등불","잿빛","고요","창백","밤안개"]]
  };
  function event(w,type,title,detail,city=null,faction=null){
    w.events.unshift({id:++w.eventSeq,day:w.day,type,title,detail,city,faction});
    if(w.events.length>300)w.events.pop();
  }
  function socialCore(){return {P,F,CITIES,GOODS,routeId,relation,event,worldEvents:W,allegiances:A,guildNames:Object.fromEntries(Social.GUILDS.map(g=>[g.id,g.name])),reprice:(w,id)=>priceCity(w,w.cities[id],population(w,id))}}
  function logNpc(w,n,text){n.history.unshift({day:w.day,text});if(n.history.length>12)n.history.pop()}
  function relation(w,a,b){if(a===b)return 100;const d=w.diplomacy[routeId(a,b)];return d?.status==="war"?Math.min(-45,d.score):d?.score??0}
  function relationStatus(score){return score<=-45?"war":score>=60?"alliance":score<=-15?"tension":"peace"}
  function cityOf(w,id){return w.cities[id]}
  function localNPCs(w,id){return w.npcs.filter(n=>n.alive&&n.location===id&&!n.travel)}
  function population(w,id){return w.npcs.filter(n=>n.alive&&n.home===id).length}
  function season(day){if(typeof day==="object"){if(day.clock){const m=new Date(day.clock.now).getMonth()+1;return m>=3&&m<=5?"봄":m>=6&&m<=8?"여름":m>=9&&m<=11?"가을":"겨울"}day=day.day}return ["해빙기","짧은 여름","서릿가을","긴 겨울"][Math.floor(((day-1)%120)/30)]}
  function makeNPC(w,c,job=null,age=null){
    const def=P[c.id],race=pick(w,F[c.owner].race),pool=names[race];
    let jobId=job;
    if(!jobId){
      const weights=JOBS.map(j=>j.good?1.0*def[j.good]+(j.good==="food"?0.9:0):j.id==="merchant"?1.35:j.id==="guard"?1.65:.75);
      let r=rand(w)*sum(weights);jobId=JOBS[weights.findIndex(x=>(r-=x)<=0)]?.id||"farmer";
    }
    const n={id:"n"+(++w.nextNpc),name:pick(w,pool[0])+" "+pick(w,pool[1]),race,age:age??Math.floor(range(w,19,55)),job:jobId,home:c.id,location:c.id,faction:c.owner,alive:true,cash:round(range(w,14,52)),skill:round(range(w,.65,1.2)),ambition:round(rand(w)),health:100,hunger:0,energy:100,travel:null,activity:"정착",daysWorked:0,earned:0,spent:0,history:[]};
    logNpc(w,n,""+def.name+"에서 생활을 시작함");return n
  }
  function createWorld(seed="서리변경-01"){
    const w={version:1,seed:String(seed).slice(0,80),rng:seedHash(seed),day:1,nextNpc:0,nextTrade:0,eventSeq:0,cities:{},diplomacy:{},npcs:[],routes:{},caravans:[],events:[],history:[],stats:{trades:0,volume:0,raids:0,captures:0,migrations:0,deaths:0,births:0,losses:0},weather:"맑음"};
    for(const p of CITIES){
      let c={id:p.id,owner:p.faction,treasury:round(p.pop*62),stock:{food:round(p.pop*8.5*p.food),wood:round(p.pop*5*p.wood),ore:round(p.pop*3*p.ore),tools:round(p.pop*2.7*p.tools),medicine:round(p.pop*2.2*p.medicine)},prices:goods(),produced:goods(),consumed:goods(),incoming:goods(),wealth:0,security:Math.round(range(w,62,87)),morale:Math.round(range(w,65,85)),unrest:0,shock:null,shockUntil:0,army:Math.round(range(w,24,45)),capacity:p.capacity,initialPop:p.pop,tradeIn:0,tradeOut:0,shortage:0,storage:[]};
      w.cities[p.id]=c;for(let i=0;i<p.pop;i++)w.npcs.push(makeNPC(w,c,i===0?"merchant":i===1?"guard":i===2?"farmer":i===3?"herbalist":null));
      priceCity(w,c,p.pop);
    }
    for(let i=0;i<FACTIONS.length;i++)for(let j=i+1;j<FACTIONS.length;j++){
      const a=FACTIONS[i].id,b=FACTIONS[j].id;
      let score= Math.round(range(w,-18,35));if(routeId(a,b)===routeId("silver","grave"))score=-55;if(routeId(a,b)===routeId("ember","vale"))score=-38;
      w.diplomacy[routeId(a,b)]={a,b,score,status:relationStatus(score),warDays:0,trades:0,lastConflict:0};
    }
    for(const [a,b] of LINKS){let distance=Math.hypot(P[a].x-P[b].x,P[a].y-P[b].y);w.routes[routeId(a,b)]={a,b,days:Math.max(2,Math.round(distance/55)),traffic:0,lastLoss:0};}
    event(w,"world","서리변경의 첫날","네 세력의 12개 거점에서 주민들이 생활을 시작했다.");
    event(w,"faction","서부 국경의 전쟁","은빛 맹약과 무덤등불 연맹 사이에서 국경 분쟁이 진행 중이다.");
    for(const p of [P.ironhall,P.larkvale,P.lantern])event(w,"economy",p.name+"의 시장이 문을 열었다",p.type+"의 특산품을 교역로에 내놓기 시작했다.",p.id,p.faction);
    Social.init(w,socialCore());sampleWorld(w);return w
  }
  function priceCity(w,c,pop){
    for(const k of KEYS){
      // Reserve target is driven by population and recent consumption. Supply
      // changes price, but limits avoid numeric collapse during long simulations.
      const target=Math.max(12,pop*({food:7,wood:3,ore:2,tools:1.5,medicine:1.1}[k]));
      const stock=c.stock[k],ratio=clamp(target/(stock+target*.22),.38,3.8);
      const old=c.prices[k]||GOODS[k].base;const next=GOODS[k].base*ratio*(1+(100-c.security)/300)*W.demand(w,c.id,k);
      c.prices[k]=round(clamp(old*.72+next*.28,GOODS[k].base*.4,GOODS[k].base*4.5))
    }
  }
  function take(c,k,n){let a=Math.max(0,Math.min(c.stock[k],n));c.stock[k]=round(Math.max(0,c.stock[k]-a));c.consumed[k]=round(c.consumed[k]+a);return a}
  function add(c,k,n){const q=Math.min(n,Math.max(0,2000-c.stock[k]));c.stock[k]=round(c.stock[k]+q);c.produced[k]=round(c.produced[k]+q);return q}
  function pay(c,n,amount){const a=round(Math.min(c.treasury,Math.max(0,amount)));c.treasury=round(Math.max(0,c.treasury-a));n.cash=round(n.cash+a);n.earned=round(n.earned+a);return a}
  function buy(c,n,k,amount,subsidy=false){
    const price=c.prices[k];let available=Math.min(amount,n.cash/price,c.stock[k]);
    if(subsidy&&available<amount&&c.treasury>c.initialPop*5){available=Math.min(amount,c.stock[k]);}
    const qty=take(c,k,available);const cost=round(Math.min(n.cash,qty*price));n.cash=round(n.cash-cost);n.spent=round(n.spent+cost);c.treasury=round(c.treasury+cost);return qty
  }
  function neighbors(w,id){return Object.values(w.routes).filter(r=>r.a===id||r.b===id).map(r=>[r.a===id?r.b:r.a,r])}
  function beginTravel(w,n,to,kind,route){
    n.travel={from:n.location,to,total:route.days,remaining:route.days,kind};n.activity=kind==="trade"?"교역 이동":kind==="migrate"?"이주 중":kind==="return"?"귀환 중":"탐험 중";
    logNpc(w,n,P[n.location].name+" → "+P[to].name+" ("+n.activity+")");
  }
  function tradeTarget(w,c,n,popCounts){
    let best=null;
    for(const [id,r] of neighbors(w,c.id)){
      const dest=w.cities[id];if(relation(w,c.owner,dest.owner)<=-45)continue;
      for(const k of KEYS){
        const target=Math.max(8,popCounts[c.id]*({food:3.6,wood:1.5,ore:.9,tools:.7,medicine:.55}[k]));
        const want=Math.max(0,(popCounts[id]*({food:7,wood:3,ore:2,tools:1.2,medicine:1}[k]))-dest.stock[k]-dest.incoming[k]);
        const spread=dest.prices[k]-c.prices[k];const q=Math.floor(Math.min(24,Math.max(0,c.stock[k]-target),want,dest.treasury/(dest.prices[k]*1.02)));
        if(q<4||spread<GOODS[k].base*.10)continue;
        let merit=q*spread/r.days*(1+(relation(w,c.owner,dest.owner)+100)/400);
        if(!best||merit>best.merit)best={dest,r,k,q,merit};
      }
    }
    return best
  }
  function dispatch(w,n,c,deal){
    const {dest,r,k,q}=deal,escrow=round(q*dest.prices[k]);
    c.stock[k]=round(c.stock[k]-q);dest.treasury=round(dest.treasury-escrow);dest.incoming[k]=round(dest.incoming[k]+q);
    const car={id:"t"+(++w.nextTrade),npc:n.id,from:c.id,to:dest.id,good:k,qty:q,escrow,created:w.day};
    w.caravans.push(car);beginTravel(w,n,dest.id,"trade",r);r.traffic++;
    if(chance(w,.22))event(w,"trade",P[c.id].name+"의 교역단 출발",GOODS[k].name+" "+q+"개를 "+P[dest.id].name+"에 운송한다.",c.id,c.owner);
  }
  function deliver(w,n,t){
    const i=w.caravans.findIndex(x=>x.npc===n.id);if(i<0)return;
    const car=w.caravans[i],a=w.cities[car.from],b=w.cities[car.to],r=w.routes[routeId(a.id,b.id)];
    let loss=0;const hostility=relation(w,a.owner,b.owner);
    const risk=(100-(a.security+b.security)/2)/400+(hostility<=-45?.25:0)+(w.weather==="눈보라"?.09:0)+W.tradeRisk(w,a.id,b.id);
    if(chance(w,risk))loss=Math.min(car.qty-1,Math.floor(car.qty*range(w,.12,.48)));
    const received=Math.min(car.qty-loss,Math.max(0,2000-b.stock[car.good]));const revenue=round(car.escrow*received/car.qty);
    b.stock[car.good]=round(b.stock[car.good]+received);b.incoming[car.good]=round(Math.max(0,b.incoming[car.good]-car.qty));b.treasury=round(b.treasury+car.escrow-revenue);a.treasury=round(a.treasury+revenue);
    a.tradeOut=round(a.tradeOut+received);b.tradeIn=round(b.tradeIn+received);w.stats.trades++;w.stats.volume=round(w.stats.volume+revenue);
    pay(a,n,revenue*.07);const d=w.diplomacy[routeId(a.owner,b.owner)];if(d){d.trades++;d.score=clamp(d.score+.45,-100,100)}
    if(loss){w.stats.losses+=loss;r.lastLoss=w.day;b.security=clamp(b.security-1,0,100);event(w,"trade","교역단 피해",P[a.id].name+" → "+P[b.id].name+" 운송 중 "+GOODS[car.good].name+" "+loss+"개 손실.",b.id,b.owner)}
    if(chance(w,.35))event(w,"trade",P[b.id].name+"에 교역품 도착",GOODS[car.good].name+" "+received+"개 · "+Math.round(revenue)+"금 거래 완료.",b.id,b.owner)
    logNpc(w,n,GOODS[car.good].name+" "+received+"개 거래 완료");w.caravans.splice(i,1)
  }
  function arrive(w,n){
    const t=n.travel;n.location=t.to;n.travel=null;n.activity="도착";
    if(t.kind==="trade")deliver(w,n,t);
    if(t.kind==="migrate"){n.home=t.to;n.faction=w.cities[t.to].owner;w.stats.migrations++;
      event(w,"npc",n.name+"의 이주",P[t.from].name+"에서 "+P[t.to].name+"으로 정착했다.",t.to,n.faction);logNpc(w,n,"새로운 정착지에서 생활 시작")}
    else logNpc(w,n,P[t.to].name+" 도착");
  }
  function kill(w,n,c){
    n.alive=false;n.activity="사망";w.stats.deaths++;logNpc(w,n,"생애를 마침");
    if(n.travel?.kind==="trade"){
      const i=w.caravans.findIndex(x=>x.npc===n.id);
      if(i>=0){const car=w.caravans.splice(i,1)[0],b=w.cities[car.to];b.incoming[car.good]=round(Math.max(0,b.incoming[car.good]-car.qty));b.treasury=round(b.treasury+car.escrow);w.stats.losses+=car.qty}
    }
    n.travel=null;
    event(w,"npc",n.name+"의 생애 종료",P[c.id].name+" 인근에서 "+(n.hunger>50?"기아와 질병":"건강 악화")+"로 세상을 떠났다.",c.id,c.owner)
  }
  function work(w,n,c,popCounts){
    const j=JOB[n.job],p=P[c.id],warm=[1.1,1.24,.86,.63][Math.floor(((w.day-1)%120)/30)];
    const effectiveness=clamp(n.health/100*(.55+n.energy/210),.12,1.2);
    let made=0;
    if(j.good){
      let expected=j.rate*p[j.good]*n.skill*effectiveness*W.production(w,c.id,j.good);
      if(j.good==="food")expected*=warm*(c.shock==="흉작"?.43:1);
      if(j.good==="wood"||j.good==="ore")expected*=w.weather==="눈보라"?.70:1;
      if(j.good==="medicine")expected*=warm;
      if(j.good==="tools"){let avail=Math.min(c.stock.ore/.9,c.stock.wood/.4,expected);take(c,"ore",avail*.9);take(c,"wood",avail*.4);expected=avail}
      made=add(c,j.good,expected);pay(c,n,made*c.prices[j.good]*.40+.35);n.activity=GOODS[j.good].name+" 생산";n.daysWorked++;
    } else if(j.id==="guard"){
      c.security=clamp(c.security+.27*n.skill,0,100);pay(c,n,1.9);n.activity="경계·순찰";n.daysWorked++;
    } else if(j.id==="merchant"){
      if(n.location!==n.home){const ret=neighbors(w,c.id).find(([id])=>id===n.home);if(ret&&relation(w,c.owner,w.cities[n.home].owner)>-45){beginTravel(w,n,n.home,"return",ret[1]);return}}
      let deal=tradeTarget(w,c,n,popCounts);if(deal&&chance(w,.68)){dispatch(w,n,c,deal);return}
      pay(c,n,1.1);n.activity="시장에서 거래";n.daysWorked++;
    } else {
      if(chance(w,.075)&&n.health>70){
        const opts=neighbors(w,c.id).filter(([id])=>relation(w,c.owner,w.cities[id].owner)>-45);
        if(opts.length){let [id,r]=pick(w,opts);beginTravel(w,n,id,"explore",r);return}
      }
      let k=pick(w,["food","ore","medicine"]);made=add(c,k,range(w,.3,1.4)*n.skill);pay(c,n,made*c.prices[k]*.7);n.activity="주변 탐사";n.daysWorked++;
    }
    n.energy=clamp(n.energy-15+range(w,0,6),10,100);n.skill=round(clamp(n.skill+.0001,0.5,1.6));
  }
  function inhabitant(w,n,popCounts){
    if(!n.alive)return;
    if(w.day%120===0)n.age++;
    if(n.travel){
      n.travel.remaining--;n.energy=clamp(n.energy-4,10,100);n.hunger=clamp(n.hunger+.5,0,100);
      if(n.travel.remaining<=0)arrive(w,n);
      else return;
    }
    const c=w.cities[n.location];
    const meal=buy(c,n,"food",n.race==="언데드"?.55:.84,true);
    const need=n.race==="언데드"?.55:.84;
    n.hunger=round(clamp(n.hunger+(meal<need*.85?10:-14),0,100));
    if((w.day+(Number(n.id.slice(1))%3))%3===0){
      const heat=buy(c,n,"wood",["긴 겨울","겨울"].includes(season(w))?.45:.24,true);if(heat<.1&&["긴 겨울","겨울"].includes(season(w)))n.health=clamp(n.health-.4,0,100)
    }
    if(n.hunger>45)n.health=clamp(n.health-(n.hunger-30)*.07,0,100);
    else n.health=clamp(n.health+.55,0,100);
    if(w.day%7===Number(n.id.slice(1))%7&&n.cash>25){buy(c,n,"tools",.35);buy(c,n,"medicine",.12);let marketFee=round(Math.min(n.cash-8,1.5+n.cash*.025));n.cash=round(n.cash-marketFee);n.spent=round(n.spent+marketFee);c.treasury=round(c.treasury+marketFee)}
    if(n.health<82&&chance(w,.30)){const meds=buy(c,n,"medicine",.23,true);n.health=clamp(n.health+meds*13,0,100)}
    if(n.health<=0||(n.age>80&&chance(w,.0007*(n.age-70)))){kill(w,n,c);return}
    if(n.hunger>35||c.security<25||c.morale<35){
      if(chance(w,.032+n.ambition*.04)){
        const opts=neighbors(w,c.id).filter(([id])=>{let d=w.cities[id];return relation(w,c.owner,d.owner)>-45&&popCounts[id]<d.capacity+8&&d.stock.food/(popCounts[id]+1)>c.stock.food/(popCounts[c.id]+1)+1&&d.security>c.security-10});
        if(opts.length){let [id,r]=opts.sort((a,b)=>w.cities[b[0]].stock.food/(popCounts[b[0]]+1)-w.cities[a[0]].stock.food/(popCounts[a[0]]+1))[0];beginTravel(w,n,id,"migrate",r);return}
      }
    }
    if(n.energy<35){n.energy=clamp(n.energy+35,0,100);n.activity="휴식";return}
    n.energy=clamp(n.energy+9,0,100);
    work(w,n,c,popCounts);
  }
  function cityDaily(w,c,pop,locals){
    const p=P[c.id],target=Math.max(1,pop),foodDays=c.stock.food/(target*.78),old=c.shortage;
    // Markets retain emergency food production from community gardens, even if
    // all individual farmers are travelling or resting.
    add(c,"food",Math.min(target*.20,(target*.035+1)*p.food)*(c.shock==="흉작"?.5:1));
    // Small maintenance charges are paid out to the local population, not generated
    // as unlimited city income. Emergency import and food rationing remain visible.
    take(c,"tools",Math.min(c.stock.tools,locals.length*.018));take(c,"wood",locals.length*.015);
    const guards=locals.filter(n=>n.job==="guard").length;
    c.security=round(clamp(c.security+.20+guards*.035-(w.weather==="눈보라"?.35:.10)-(c.unrest*.006),8,100));
    const hunger=sum(locals,n=>n.hunger)/(locals.length||1);
    c.morale=round(clamp(c.morale+(foodDays>4?.45:foodDays<1?-1.3:-.28)-hunger*.012+(c.security-55)*.006,10,100));
    c.unrest=round(clamp(c.unrest+(c.morale<38?.65:-.45),0,100));
    c.shortage=foodDays<1.5?2:foodDays<4?1:0;
    if(c.shortage!==old){
      if(c.shortage>old)event(w,"economy",p.name+" 식량 "+(c.shortage===2?"위기":"부족"),"비축 식량 "+foodDays.toFixed(1)+"일분. 주민의 사기와 건강에 영향을 준다.",c.id,c.owner);
      else event(w,"economy",p.name+"의 식량 사정 개선","현재 "+foodDays.toFixed(1)+"일분의 식량을 보유했다.",c.id,c.owner)
    }
    // Taxation is a transfer from the wealthier residents, not a random source.
    if(w.day%7===0){for(const n of locals){let tax=round(Math.max(0,n.cash-18)*.085);n.cash=round(n.cash-tax);c.treasury=round(c.treasury+tax)}}
    if(w.day%9===0&&c.security>45&&c.stock.tools>3&&c.stock.food>target*3&&c.treasury>target*10){take(c,"tools",1.5);take(c,"food",2);c.army=clamp(c.army+2+guards*.2,0,75)}
    if(c.shock&&w.day>=c.shockUntil){event(w,"world",p.name+" 재해 복구",""+c.shock+"의 영향이 끝났다.",c.id,c.owner);c.shock=null}
    priceCity(w,c,target);
    c.wealth=round(c.treasury+sum(KEYS,k=>c.stock[k]*c.prices[k]));
    if(w.day%3===0){c.storage.push({day:w.day,food:round(c.stock.food),price:c.prices.food,gold:Math.round(c.treasury),pop});if(c.storage.length>90)c.storage.shift()}
  }
  function diplomacy(w,counts){
    if(w.day%4!==0)return;
    for(const d of Object.values(w.diplomacy)){
      const borders=Object.values(w.routes).filter(r=>routeId(w.cities[r.a].owner,w.cities[r.b].owner)===routeId(d.a,d.b));
      let pressure=sum(borders,r=>{const a=w.cities[r.a],b=w.cities[r.b];return (a.shortage+b.shortage)*.9+(100-Math.min(a.security,b.security))*.01});
      let delta=range(w,-5,4)+(d.trades?Math.min(2,d.trades*.15):0)-pressure*.6;
      if(borders.length&&d.status!=="war"&&w.day%24===0){const a=pick(w,borders),x=w.cities[a.a],y=w.cities[a.b];if((x.shortage||y.shortage||chance(w,.30))&&chance(w,.62)){delta-=range(w,7,19);event(w,"faction","국경에서 분쟁 발생",P[x.id].name+"와 "+P[y.id].name+" 사이의 자원·통행권 분쟁으로 관계가 악화되었다.",x.id,x.owner)}}
      if(d.status==="war"){d.warDays+=4;delta+=d.warDays>22?6:1.0;}else d.warDays=0;
      // Diplomacy naturally returns toward neutrality over time, creating repeated cycles.
      delta-=d.score*.027;d.score=round(clamp(d.score+delta,-100,100));d.trades=0;
      // Hysteresis prevents war from toggling across a single threshold.
      let next=relationStatus(d.score);if(d.status==="war"&&d.score<-22)next="war";
      if(d.status==="alliance"&&d.score>44)next="alliance";
      if(next!==d.status){
        const old=d.status;d.status=next;
        const title=next==="war"?"전쟁 발발":old==="war"?"휴전 체결":next==="alliance"?"동맹 결성":next==="tension"?"국경 긴장":"관계 정상화";
        event(w,"faction",title,F[d.a].name+" ↔ "+F[d.b].name+" · 관계 "+Math.round(d.score))
      }
      if(d.status==="war"&&borders.length&&w.day-d.lastConflict>=8&&chance(w,.46)){
        const r=pick(w,borders),a=w.cities[r.a],b=w.cities[r.b];
        const [att,def]=a.army*range(w,.65,1.35)>b.army*range(w,.65,1.35)?[a,b]:[b,a];
        if(att.army<7){continue}
        d.lastConflict=w.day;const loss=clamp(Math.round(range(w,3,8)+(att.army-def.army)*.08),2,13);att.army=clamp(att.army-loss*.55,0,75);def.army=clamp(def.army-loss,0,75);
        def.security=clamp(def.security-loss*2.4,5,100);att.security=clamp(att.security-3,5,100);def.morale=clamp(def.morale-loss,10,100);
        const loot=take(def,"food",Math.min(def.stock.food*.18,loss*4));att.stock.food=round(Math.min(2000,att.stock.food+loot*.7));w.stats.raids++;
        event(w,"faction",P[def.id].name+" 국경 교전",F[att.owner].name+"의 공격으로 방어력과 식량이 감소했다.",def.id,def.owner);
        if(def.army<9&&def.security<27&&att.army>20){
          let old=def.owner;def.owner=att.owner;def.army=15;def.security=40;def.morale=30;w.stats.captures++;
          event(w,"faction",P[def.id].name+" 점령",F[old].name+" → "+F[att.owner].name+"으로 통치 세력이 변경되었다.",def.id,def.owner)
        }
      }
    }
  }
  function disturbances(w){
    if(!w.clock&&w.day%4===0){
      let s=season(w),prev=w.weather;w.weather=chance(w,s==="긴 겨울"?.45:.13)?"눈보라":chance(w,.23)?"흐림":"맑음";
      if(w.weather!==prev&&w.weather==="눈보라")event(w,"world","북부에 눈보라","목재·광석 생산 효율이 낮아지고 교역단의 운송 위험이 높아졌다.")
    }
    if(w.day%11===0&&chance(w,.8)){
      let c=pick(w,Object.values(w.cities));if(!c.shock){let r=rand(w);
        if(r<.46){c.shock="흉작";c.shockUntil=w.day+Math.round(range(w,8,17));c.stock.food=round(c.stock.food*.64);event(w,"world",P[c.id].name+" 흉작 발생","식량 비축고 피해와 "+(c.shockUntil-w.day)+"일간 식량 생산 감소.",c.id,c.owner)}
        else if(r<.75){c.security=clamp(c.security-10,5,100);c.stock.wood=round(c.stock.wood*.85);event(w,"world",P[c.id].name+" 인근의 산짐승 소동","치안과 목재 비축량이 감소했다.",c.id,c.owner)}
        else {let k=pick(w,KEYS),q=Math.round(range(w,12,35));add(c,k,q);event(w,"economy",P[c.id].name+" 자원 발견",GOODS[k].name+" "+q+"개를 확보했다.",c.id,c.owner)}
      }
    }
  }
  function growth(w,counts){
    if(w.day%10!==0)return;
    for(const c of Object.values(w.cities)){
      if(w.npcs.filter(n=>n.alive).length>=600)break;
      if(counts[c.id]<c.capacity&&c.stock.food>counts[c.id]*4&&c.security>45&&c.morale>50&&chance(w,.60)){
        const n=makeNPC(w,c);n.cash=12;w.npcs.push(n);w.stats.births++;
        event(w,"npc",P[c.id].name+"에 새 주민 정착",n.name+" ("+n.race+" · "+JOB[n.job].name+")이 이주해 일자리를 얻었다.",c.id,c.owner)
      }
    }
    // Keep recently deceased NPC records, but bound long-running save sizes.
    if(w.npcs.length>900){const dead=w.npcs.filter(n=>!n.alive).slice(-150);w.npcs=[...w.npcs.filter(n=>n.alive),...dead]}
  }
  function sampleWorld(w){
    const active=w.npcs.filter(n=>n.alive);
    w.history.push({day:w.day,...(w.clock?{at:w.clock.now}:{}),pop:active.length,food:round(sum(Object.values(w.cities),c=>c.stock.food)),gold:Math.round(sum(Object.values(w.cities),c=>c.treasury)),price:round(sum(Object.values(w.cities),c=>c.prices.food)/CITIES.length),trades:w.stats.trades,war:Object.values(w.diplomacy).filter(d=>d.status==="war").length});
    if(w.history.length>150)w.history.shift();
  }
  function worldStep(w,withSocial=true){
      w.day++;disturbances(w);
      const counts=Object.fromEntries(CITIES.map(p=>[p.id,0]));
      for(const n of w.npcs)if(n.alive)counts[n.home]++;
      for(const c of Object.values(w.cities)){c.produced=goods();c.consumed=goods()}
      // Rotating order prevents a permanent first-mover advantage.
      const length=w.npcs.length,start=w.day%length;
      for(let j=0;j<length;j++)inhabitant(w,w.npcs[(start+j)%length],counts);
      if(withSocial)Social.tick(w,socialCore());
      const residents=Object.fromEntries(CITIES.map(p=>[p.id,[]])),homes=Object.fromEntries(CITIES.map(p=>[p.id,0]));
      for(const n of w.npcs)if(n.alive){homes[n.home]++;if(!n.travel)residents[n.location].push(n)}
      for(const c of Object.values(w.cities))cityDaily(w,c,homes[c.id],residents[c.id]);
      diplomacy(w,homes);growth(w,homes);
      if(w.day%3===0)sampleWorld(w);
  }
  function tick(w,days=1){
    days=clamp(Math.floor(days)||1,1,365);
    if(w.clock){advanceTo(w,w.clock.now+days*T.DAY);return w}
    for(let i=0;i<days;i++)worldStep(w);return w
  }
  function enableRealtime(w,now=Date.now()){
    if(w.clock){A.init(w);W.init(w,socialCore());return w;}
    if(!Number.isSafeInteger(Math.floor(now))||now<0||now>8e15)throw Error("시간 값 오류");
    w.clock=T.clockState(now);
    const Q=Social.progress;
    for(const p of w.social.players){
      for(const records of [p.progress.active,p.progress.completed])for(const [id,a] of Object.entries(records)){const q=Q.QUESTS[id];if(q.kind!=="region")a.period=Q.period(w,q)}
    }
    for(const l of w.social.listings)l.expiresAt=w.clock.now+Math.max(1,l.expires-w.day)*T.DAY;
    Social.initializeRealtime(w,socialCore());A.init(w);W.init(w,socialCore());return w
  }
  function calendar(w,target,simulate=true){
    const c=w.clock,day=T.dayKey(target),daily=T.resetKey(target),weekly=T.weekKey(target);
    c.now=target;A.rollover(w);
    const delta=Math.max(0,day-c.dayKey);c.dayKey=day;
    if(delta){if(simulate)for(let i=0;i<delta;i++)worldStep(w,false);else w.day+=delta;}
    if(c.dailyKey!==daily||c.weekKey!==weekly){c.dailyKey=daily;c.weekKey=weekly;for(const p of w.social.players)Social.progress.reset(w,p)}
    return delta
  }
  function hourly(w){
    const c=w.clock;
    for(const city of Object.values(w.cities)){const n=w.npcs.filter(n=>n.alive&&n.home===city.id).length;priceCity(w,city,n)}
    sampleWorld(w);
    if(Math.floor(c.now/T.HOUR)%3===0){
      const prev=w.weather,winter=["긴 겨울","겨울"].includes(season(w));
      w.weather=chance(w,winter?.35:.08)?"눈보라":chance(w,.28)?"흐림":"맑음";
      if(w.weather!==prev)event(w,"world","날씨 변화",w.weather==="눈보라"?"북부에 눈보라가 시작되었다.":w.weather+" 날씨로 바뀌었다.");
    }
  }
  function snapshotCounts(w){return {day:w.day,clears:w.social.stats.clears,sales:w.social.stats.auctionSales,claims:w.social.progress.stats.questClaims,events:w.eventSeq}}
  function advanceTo(w,target){
    if(!w.clock)enableRealtime(w,target);
    target=Math.floor(target);if(!Number.isSafeInteger(target)||target>8e15||target<0)throw Error("시간 값 오류");
    const c=w.clock,start=c.now,before=snapshotCounts(w),core=socialCore();let minutes=0,completed=0,expired=0,skipped=0,combats=0;
    if(target<=start)return {elapsed:0,minutes:0,completed:0,expired:0,skipped:0,combats:0,days:0,clears:0,sales:0,claims:0,events:0};
    const advanceSegment=end=>{
      while(c.now<end){
        const p=Social.self(w),due=p?.pending?.endsAt||Infinity;
        let nextAuction=Infinity;for(const l of w.social.listings)if(l.expiresAt>c.now)nextAuction=Math.min(nextAuction,l.expiresAt);
        const next=Math.min(end,c.nextPulse,due>c.now?due:Infinity,nextAuction,W.nextBoundary(w),A.nextCombatBoundary(w),Social.nextBattleBoundary(w));
        calendar(w,next);
        const count=w.social.listings.length;Social.items.expire(w);expired+=Math.max(0,count-w.social.listings.length);
        if(Social.completePending(w,core))completed++;
        W.step(w,core);combats+=Social.combatTick(w,core);
        if(next>=c.nextPulse){
          c.nextPulse=T.nextMinute(next);minutes++;
          Social.tick(w,core);
          if(Math.floor(next/T.MINUTE)%60===0)hourly(w);
        }
      }
    };
    if(target-start>T.CATCHUP){
      // Keep pending actions safe, then simulate the most recent part of a long gap.
      advanceSegment(start+T.HOUR);const jump=target-(T.CATCHUP-T.HOUR);
      skipped=jump-c.now;c.skipped+=skipped;calendar(w,jump,false);c.nextPulse=T.nextMinute(jump);
      const count=w.social.listings.length;Social.items.expire(w);expired+=Math.max(0,count-w.social.listings.length);
      if(Social.completePending(w,core))completed++;
      W.step(w,core,true);combats+=Social.combatTick(w,core);
    }
    advanceSegment(target);const after=snapshotCounts(w);
    return {elapsed:target-start,minutes,completed,expired,skipped,combats,days:after.day-before.day,clears:after.clears-before.clears,sales:after.sales-before.sales,claims:after.claims-before.claims,events:after.events-before.events}
  }
  function stats(w){
    const alive=w.npcs.filter(n=>n.alive);
    return {population:alive.length,travel:alive.filter(n=>n.travel).length,cities:CITIES.length,caravans:w.caravans.length,war:Object.values(w.diplomacy).filter(d=>d.status==="war").length,shortages:Object.values(w.cities).filter(c=>c.shortage===2).length,foodPrice:round(sum(Object.values(w.cities),c=>c.prices.food)/CITIES.length),trade:w.stats.trades,gold:Math.round(sum(Object.values(w.cities),c=>c.treasury)),season:season(w)}
  }
  function cityStats(w,id){
    const c=w.cities[id],res=w.npcs.filter(n=>n.alive&&n.home===id),local=localNPCs(w,id),jobCounts=Object.fromEntries(JOBS.map(j=>[j.id,res.filter(n=>n.job===j.id).length]));
    return {population:res.length,present:local.length,away:res.filter(n=>n.travel||n.location!==id).length,foodDays:c.stock.food/Math.max(1,.78*res.length),jobCounts,avgHealth:sum(res,n=>n.health)/(res.length||1),residents:res}
  }
  function factionStats(w,id){
    const cities=Object.values(w.cities).filter(c=>c.owner===id);const ids=new Set(cities.map(c=>c.id));
    return {cities:cities.length,population:w.npcs.filter(n=>n.alive&&ids.has(n.home)).length,treasury:Math.round(sum(cities,c=>c.treasury)),army:Math.round(sum(cities,c=>c.army)),food:Math.round(sum(cities,c=>c.stock.food)),morale:sum(cities,c=>c.morale)/(cities.length||1)}
  }
  function validate(w){
    if(!w||w.version!==1||typeof w.seed!=="string"||!Number.isSafeInteger(w.day)||w.day<1||!Number.isSafeInteger(w.rng)||w.rng<1||w.rng>4294967295)throw Error("지원되지 않는 세계 저장 형식입니다.");
    const finite=(v,n=Infinity)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=n;
    if(!Array.isArray(w.npcs)||w.npcs.length>1000||!Array.isArray(w.caravans)||w.caravans.length>600||!Array.isArray(w.events)||w.events.length>300||!Array.isArray(w.history)||w.history.length>150)throw Error("저장 데이터 범위 오류");
    for(const p of CITIES){const c=w.cities?.[p.id];if(!c||c.id!==p.id||!F[c.owner]||!finite(c.treasury)||!finite(c.security,100)||!finite(c.morale,100)||!finite(c.army,75)||!Array.isArray(c.storage)||c.storage.length>90)throw Error("도시 데이터 오류");
      for(const k of KEYS)if(!finite(c.stock?.[k],2000.01)||!finite(c.prices?.[k])||c.prices[k]<=0||!finite(c.incoming?.[k])||!finite(c.produced?.[k])||!finite(c.consumed?.[k]))throw Error("시장 데이터 오류");
    }
    const ids=new Set();for(const n of w.npcs){if(typeof n.id!=="string"||ids.has(n.id)||!P[n.home]||!P[n.location]||!JOB[n.job]||!F[n.faction]||!names[n.race]||typeof n.name!=="string"||!finite(n.health,100)||!finite(n.cash)||!finite(n.energy,100)||!finite(n.hunger,100)||!Array.isArray(n.history)||n.history.length>12||typeof n.alive!=="boolean")throw Error("NPC 데이터 오류");ids.add(n.id);if(n.travel&&(!P[n.travel.from]||!P[n.travel.to]||!finite(n.travel.remaining)||!finite(n.travel.total)||n.travel.total<1))throw Error("이동 데이터 오류")}
    for(const r of Object.values(w.routes||{}))if(!P[r.a]||!P[r.b]||!finite(r.days)||r.days<1)throw Error("경로 오류");
    if(Object.keys(w.routes||{}).length!==LINKS.length||Object.keys(w.diplomacy||{}).length!==6)throw Error("세계 경로 또는 외교 데이터 오류");
    for(const d of Object.values(w.diplomacy))if(!F[d.a]||!F[d.b]||!Number.isFinite(d.score)||Math.abs(d.score)>100||!["war","peace","alliance","tension"].includes(d.status))throw Error("외교 데이터 오류");
    for(const car of w.caravans)if(!ids.has(car.npc)||!P[car.from]||!P[car.to]||!KEYS.includes(car.good)||!finite(car.qty)||!finite(car.escrow))throw Error("교역 데이터 오류");
    for(const k of ["nextNpc","nextTrade","eventSeq"])if(!Number.isSafeInteger(w[k])||w[k]<0)throw Error("세계 데이터 오류");
    for(const k of ["trades","volume","raids","captures","migrations","deaths","births","losses"])if(!finite(w.stats?.[k]))throw Error("통계 데이터 오류");
    if(w.clock){
      const c=w.clock,epoch=n=>Number.isSafeInteger(n)&&n>=0&&n<=8e15;
      if(c.version!==1||!epoch(c.now)||!epoch(c.nextPulse)||c.nextPulse<=c.now||c.nextPulse-c.now>T.MINUTE||!Number.isSafeInteger(c.dayKey)||!Number.isSafeInteger(c.dailyKey)||!Number.isSafeInteger(c.weekKey)||!epoch(c.skipped))throw Error("현실 시간 저장 오류");
      for(const p of w.social.players){if(p.travel&&(!epoch(p.travel.endsAt)||p.travel.endsAt>c.now+20*T.MINUTE)||p.pending&&(!T.durations[p.pending.act]||!epoch(p.pending.startedAt)||!epoch(p.pending.endsAt)||p.pending.startedAt>c.now||p.pending.endsAt<=c.now||p.pending.endsAt-p.pending.startedAt>3*T.MINUTE||p.id!=="self"))throw Error("활동 시간 데이터 오류")}
      for(const g of w.social.parties)if(!epoch(g.createdAt)||!epoch(g.deadlineAt)||g.phase==="run"&&!epoch(g.endsAt))throw Error("파티 시간 데이터 오류");
      for(const l of w.social.listings)if(!epoch(l.expiresAt)||l.expiresAt<=c.now)throw Error("경매 시간 데이터 오류");
    }
    Social.ensure(w,socialCore());A.ensure(w);W.ensure(w,socialCore());Social.restoreBattles(w,socialCore());
    return w
  }
  function serialize(w){return JSON.stringify(w)}
  function restore(json){return validate(typeof json==="string"?JSON.parse(json):JSON.parse(JSON.stringify(json)))}
  const social={...Social,pvpCanDuel:(w,p,q)=>Social.pvpCanDuel(w,p,q,socialCore()),pvpCanQueue:(w,p,mode)=>Social.pvpCanQueue(w,p,mode,socialCore()),raidCanCreate:(w,p,id,mode)=>Social.raidCanCreate(w,p,id,mode,socialCore()),raidEligible:(w,p,g)=>Social.raidEligible(w,p,g,socialCore()),createSelf:(w,...args)=>Social.createSelf(w,socialCore(),...args),action:(w,...args)=>Social.action(w,socialCore(),...args),send:(w,...args)=>Social.send(w,socialCore(),...args),eligible:(w,p,g)=>Social.eligible(w,p,g,socialCore())};
  const API={allegiances:A,worldEvents:{...W,spawn:(w,kind,city)=>W.spawn(w,socialCore(),kind,city)},clock:T,enableRealtime,advanceTo,social,GOODS,KEYS,FACTIONS,CITIES,LINKS,JOBS,JOB,P,F,routeId,relation,relationStatus,season,createWorld,tick,stats,cityStats,factionStats,serialize,restore,validate};
  if(typeof module!=="undefined"&&module.exports)module.exports=API;else root.Frost=API
})(typeof globalThis!=="undefined"?globalThis:this);
