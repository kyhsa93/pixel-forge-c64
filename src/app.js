(function(){
  "use strict";
  const E=window.Frost,T=E.clock,W=E.worldEvents,A=E.allegiances,$=id=>document.getElementById(id),NF=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1}),num=v=>NF.format(Number.isFinite(v)?v:0);
  const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const STORAGE="frostmarch.local.world.v1";
  const types={world:["❄","세계"],economy:["◈","경제"],trade:["↔","교역"],faction:["⚑","세력"],npc:["●","NPC"],player:["✦","모험가"],incident:["◆","월드 이벤트"]};
  const statusName={war:"전쟁",peace:"평화",alliance:"동맹",tension:"긴장"};
  let w,realWorld=null,playing=true,speed=1,view="world",layer="political",selectedCity="frostgate",selectedNpc=null,npcPage=0,zoom=1,last=Date.now(),lastSavedAt=0,toastTimer,storageOK=true,offline=null;
  try{const saved=localStorage.getItem(STORAGE);w=saved?E.restore(saved):E.createWorld();if(w.clock)offline=E.advanceTo(w,Date.now());else E.enableRealtime(w,Date.now())}catch(err){w=E.createWorld();E.enableRealtime(w,Date.now());storageOK=false}
  let atlas,socialUI;
  function toast(msg){$("toast").textContent=msg;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3800)}
  function saveWorld(notify=false){
    try{localStorage.setItem(STORAGE,E.serialize(realWorld||w));lastSavedAt=Date.now();storageOK=true;$("saveState").textContent=realWorld?"테스트 · 현실 저장 보호":"로컬 저장 완료";if(notify)toast(realWorld?"현실 세계 저장 파일을 유지했습니다. 테스트 변경은 저장하지 않습니다.":"현재 세계를 브라우저에 저장했습니다.")}
    catch(e){storageOK=false;$("saveState").textContent="자동 저장 불가";if(notify)toast("이 브라우저는 로컬 파일의 저장을 제한합니다. 내보내기로 JSON을 저장하세요.")}
  }
  function downloadWorld(){
    if(realWorld){toast("현실 세계로 복귀한 뒤 내보내기를 사용하세요.");return}
    syncReal();const blob=new Blob([JSON.stringify(w,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="frostmarch-day-"+w.day+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);toast("세계 저장 파일을 내보냈습니다.")
  }
  function catchupText(r){if(!r||r.elapsed<60*T.SECOND)return "";return "경과 "+T.format(r.elapsed)+" 반영 · 던전 "+r.clears+"회 · 경매 "+r.sales+"건"+(r.skipped?" · 72시간 초과 구간은 간략 처리":"")}
  function showCatchup(r){if(!r||r.elapsed<T.MINUTE)return;const panel=$("offlineReport");panel.hidden=false;$("offlineSummary").textContent=catchupText(r)+" · 퀘스트 "+r.claims+"개 · 완료된 내 활동 "+r.completed+"개";$("offlineEvents").textContent=r.events?"최근 소식: "+w.events.slice(0,Math.min(3,r.events)).map(e=>e.title).join(" · "):"새로운 세계 사건이 없습니다.";}
  function syncReal(){if(speed!==1||!playing)return null;return E.advanceTo(w,Date.now())}
  function togglePlay(value){playing=value;last=Date.now();if(playing&&speed===1){const r=syncReal();if(r?.elapsed>=T.MINUTE)showCatchup(r);render()}else renderTime();saveWorld()}
  function setMode(n){
    if(![1,10,100].includes(n)||n===speed)return;
    if(n===1){w=realWorld||w;realWorld=null;speed=1;playing=true;last=Date.now();const r=syncReal();saveWorld();render();showCatchup(r);toast("현실 세계로 복귀했습니다. "+catchupText(r));return}
    if(speed===1){syncReal();realWorld=w;saveWorld();w=E.restore(E.serialize(w));}
    speed=n;playing=true;last=Date.now();render();toast("테스트 세계 · 현실 시간으로 돌아오면 테스트 변경은 폐기됩니다.")
  }
  function quickAdvance(ms){if(speed===1)setMode(100);playing=false;last=Date.now();E.advanceTo(w,w.clock.now+ms);render();toast("테스트 세계 "+T.format(ms)+" 진행");}
  function chooseView(v){
    if(!["world","incidents","economy","factions","people","players","chronicle"].includes(v))return;
    view=v;for(const el of document.querySelectorAll(".view")){const active=el.id==="view-"+v;el.hidden=!active;el.classList.toggle("active",active)}
    document.querySelectorAll("[data-view]").forEach(b=>{b.classList.toggle("active",b.dataset.view===v);b.setAttribute("aria-current",b.dataset.view===v?"page":"false")});render();window.scrollTo({top:0,behavior:"instant"})
  }
  function chooseCity(id,navigate=false){if(!E.P[id])return;selectedCity=id;$("citySelect").value=id;if(navigate)chooseView("world");else renderWorld()}
  function chooseNpc(id,nav=false){const n=w.npcs.find(n=>n.id===id);if(!n)return;selectedNpc=id;if(nav){$("npcCity").value="";$("npcJob").value="";$("npcSearch").value="";npcPage=0;chooseView("people")}else renderPeople()}
  function cityButton(id,label=null){return '<button type="button" data-city="'+esc(id)+'" class="link-btn">'+esc(label??E.P[id]?.name??id)+'</button>'}
  function npcButton(n){return '<button type="button" data-npc="'+esc(n.id)+'">'+esc(n.name)+'</button>'}
  function mini(label,val,cl=""){return '<div class="mini-stat"><span>'+esc(label)+'</span><b class="'+cl+'">'+esc(val)+'</b></div>'}
  function meter(label,val,color="#96c6ab",max=100){return '<div class="meter"><span>'+esc(label)+'</span><div class="bar"><i style="width:'+clamp(val/max*100,0,100)+'%;--fill:'+color+'"></i></div><b>'+num(val)+'</b></div>'}
  function eventHtml(e,link=true){
    const type=types[e.type]||types.world;
    return '<article class="event"><div class="event-icon" data-type="'+esc(e.type)+'" title="'+type[1]+'">'+type[0]+'</div><div><div class="event-line"><strong>'+esc(e.title)+'</strong><time>제 '+num(e.day)+'일</time></div><p>'+esc(e.detail)+(link&&e.city&&E.P[e.city]?' '+cityButton(e.city,"거점 보기"):"")+'</p></div></article>'
  }
  function feed(el,events,max=8){el.innerHTML=events.length?events.slice(0,max).map(e=>eventHtml(e)).join(""):'<div class="empty">아직 발생한 사건이 없습니다.</div>'}
  function renderTime(){
    $("worldDate").textContent=T.localDate(w.clock.now)+" "+T.localTime(w.clock.now);
    $("season").textContent=T.phase(w.clock.now)+" · "+E.season(w)+" · "+w.weather;
    $("clockHint").textContent=(realWorld?"테스트 복사본 · 현실 복귀 시 폐기":T.timezone()+" · 현실 세계")+(playing?"":" · 일시정지")+(speed===1&&w.clock.now>Date.now()+1000?" · 기기 시계 역행 감지":"")+" · 세계 "+num(w.day)+"일차";
    $("seedText").textContent=w.seed;$("play").textContent=playing?"Ⅱ 일시정지":"▶ 재생";
    $("play").setAttribute("aria-pressed",String(playing));$("liveDot").classList.toggle("running",playing);
    document.querySelectorAll("[data-speed]").forEach(b=>{b.classList.toggle("selected",+b.dataset.speed===speed);b.setAttribute("aria-pressed",String(+b.dataset.speed===speed))})
  }
  function renderMetrics(){
    const s=E.stats(w),vp=E.social.stats(w);
    $("metricPlayers").textContent=num(vp.online);$("metricPlayerDetail").textContent=num(vp.total)+"명 중 · 파티 "+num(vp.parties)+"개";
    $("metricPop").textContent=num(s.population);$("metricPopDelta").textContent="유입 +"+num(w.stats.births)+" · 사망 −"+num(w.stats.deaths);
    $("metricTravel").textContent=num(s.travel);$("metricCaravan").textContent="교역단 "+num(s.caravans)+"개";
    $("metricWar").textContent=num(s.war);$("metricWar").classList.toggle("negative",s.war>0);
    $("metricFood").textContent=num(s.shortages);$("metricFood").classList.toggle("negative",s.shortages>0);
    $("metricPrice").textContent="평균 식량가 "+num(s.foodPrice)+"금";$("metricTrade").textContent=num(s.trade);$("metricGold").textContent="도시 국고 "+num(s.gold)+"금";
  }
  function buildMarkers(){
    $("markers").replaceChildren();
    for(const p of E.CITIES){const btn=document.createElement("button");btn.className="city-marker";btn.dataset.marker=p.id;btn.style.left=(p.x/10)+"%";btn.style.top=(p.y/6.5)+"%";
      const mark=document.createElement("span");mark.className="marker-icon"+(p.type==="요새"?" capital":"");const label=document.createElement("span");label.className="marker-label";label.textContent=p.name;
      btn.append(mark,label);btn.addEventListener("click",()=>chooseCity(p.id));$("markers").append(btn)
    }
  }
  function legend(){
    const l=layer==="political"?E.FACTIONS.map(f=>[f.color,f.name]):layer==="economy"?[["#6ec291","안정"],["#deac5b","부족"],["#d86853","위기"]]:[["#bed2cf","지형"],["#dce0d3","교역로"]];
    l.push(["#efa477","월드 이벤트"],["#ffdb8b","교역단"],["#efefef","이동 NPC"],["#bfa8f2","가상 모험가"],["#a6dfaf","내 모험가"],["#e68c75","분쟁 교역로"],["#f17e70","내 모험가 적대 지역"]);
    $("mapLegend").innerHTML=l.map(([c,name])=>'<span class="legend-item"><i class="dot" style="--dot:'+c+'"></i>'+esc(name)+'</span>').join("")
  }
  function renderWorld(){
    $("worldMap").dataset.light=T.phase(w.clock.now);if(!atlas)atlas=new window.Atlas($("worldMap"));atlas.draw(w,layer,selectedCity,$("showTravel").checked,$("showPlayers").checked);
    for(const btn of document.querySelectorAll("[data-marker]")){
      const id=btn.dataset.marker,c=w.cities[id],f=E.F[c.owner];btn.style.setProperty("--faction",f.color);btn.firstChild.textContent=f.symbol;
      btn.classList.toggle("selected",id===selectedCity);btn.classList.toggle("hostile-marker",A.hostile(w,E.social.self(w),id));btn.classList.toggle("warning",c.shortage===2);btn.classList.toggle("incident-marker",!!W.atCity(w,id));btn.setAttribute("aria-pressed",String(id===selectedCity));btn.title=E.P[id].name+" · "+f.name+" · 거주 "+E.cityStats(w,id).population+"명"+(W.atCity(w,id)?" · "+W.DEFS[W.atCity(w,id).kind].title:"");
    }
    renderCity();feed($("worldFeed"),w.events,7);
    $("factionPreview").innerHTML=E.FACTIONS.map(f=>{const s=E.factionStats(w,f.id);return '<div class="faction-slot" style="--faction:'+f.color+'"><div class="sigil">'+f.symbol+'</div><div><b>'+f.name+'</b><small>'+num(s.cities)+'개 거점 · '+num(s.army)+' 전력</small></div><span class="count-box">'+num(s.population)+'명</span></div>'}).join("");
    legend();renderIncidentPreview();socialUI?.renderWorld(selectedCity)
  }
  function renderCity(){
    const id=selectedCity,c=w.cities[id],p=E.P[id],f=E.F[c.owner],s=E.cityStats(w,id);
    const near=Object.values(w.routes).filter(r=>r.a===id||r.b===id);
    const war=near.some(r=>E.relation(w,c.owner,w.cities[r.a===id?r.b:r.a].owner)<=-45);
    let notices=[];const me=E.social.self(w);if(A.hostile(w,me,id))notices.push("⚔ 내 모험가에게 적대적인 지역 · 도착 시 경비병 전투 시작 · 세력 전용 상점 제한");else if(me&&A.tier(w,me,c.owner)>=2)notices.push(A.REP_NAMES[A.tier(w,me,c.owner)]+" 지역 · 이동·상점·휴식·사냥·던전·사건 혜택 적용");
    if(c.shortage)notices.push(c.shortage===2?"식량 위기: 주민의 건강과 이주에 영향":"식량 부족: 비축량 4일분 미만");
    if(c.shock)notices.push(c.shock+" 발생 · 제 "+c.shockUntil+"일까지");
    if(war)notices.push("인접 국경이 전쟁 중입니다.");
    const incident=W.atCity(w,id);
    const rows=E.KEYS.map(k=>{
      const delta=c.produced[k]-c.consumed[k],cl=delta>.01?"positive":delta<-.01?"negative":"";
      return '<div class="resource-row"><span class="resource-name">'+E.GOODS[k].icon+' '+E.GOODS[k].name+'</span><span>'+num(c.stock[k])+'</span><span>'+num(c.prices[k])+'</span><span class="'+cl+'">'+(delta>0?"+":"")+num(delta)+'</span></div>'
    }).join("");
    const residents=[...s.residents].sort((a,b)=>(!!b.travel)-(!!a.travel)||a.health-b.health).slice(0,3);
    $("cityDetail").innerHTML='<div class="city-head" style="--faction:'+f.color+'"><div class="city-emblem">'+f.symbol+'</div><div><span class="faction-label">'+f.name+'</span><h2>'+p.name+'</h2><p>'+p.type+' · '+p.terrain+'</p></div></div>'+
      '<div class="city-stats">'+mini("거주 인구",num(s.population)+" / "+p.capacity)+mini("국고",num(c.treasury)+" 금")+mini("식량 비축",num(s.foodDays)+"일",s.foodDays<1.5?"negative":"")+mini("방위 전력",num(c.army))+'</div>'+
      meter("치안",c.security)+meter("사기",c.morale,"#ceba85")+meter("평균 건강",s.avgHealth,"#92b7cc")+
      notices.map(x=>'<div class="city-notice">'+esc(x)+'</div>').join("")+(incident?'<div class="incident-city-note"><strong>'+W.DEFS[incident.kind].icon+' '+esc(W.DEFS[incident.kind].title)+'</strong><p>'+esc(W.DEFS[incident.kind].effect)+'</p><button data-open="incidents" class="text-button">대응 및 진행도 →</button></div>':"")+
      '<div class="resource-table"><div class="inline-head"><h3>도시 시장</h3><button class="text-button" data-open="economy">시장 전체 →</button></div><div class="resource-row header"><span>품목</span><span>재고</span><span>가격(금)</span><span>오늘 순생산</span></div>'+rows+'</div>'+
      '<div class="city-people"><div class="inline-head"><h3>주민 · '+num(s.present)+'명 체류</h3><button class="text-button" data-city-npcs="'+id+'">모두 보기 →</button></div>'+
      (residents.length?residents.map(n=>'<div class="npc-mini">'+npcButton(n)+'<small>'+E.JOB[n.job].name+' · '+esc(n.activity)+'</small></div>').join(""):'<div class="empty">현재 주민이 없습니다.</div>')+'</div><div id="cityPlayers" class="vp-city-block"></div><div class="resource-table"><h3>연결 교역로 · '+near.length+'개</h3>'+near.map(r=>{const other=r.a===id?r.b:r.a,fc=w.cities[other],closed=E.relation(w,c.owner,fc.owner)<=-45,active=w.caravans.filter(t=>E.routeId(t.from,t.to)===E.routeId(id,other)).length;return '<div class="npc-mini">'+cityButton(other)+'<small class="'+(closed?'negative':'')+'">'+(closed?'분쟁 · 교역 제한':r.days+'일 · 교역단 '+active)+'</small></div>'}).join('')+'</div>';
  }
  function drawChart(id,key,color,unit){
    const cv=$(id),g=cv.getContext("2d"),W=cv.width,H=cv.height,data=w.history,values=data.map(x=>x[key]);
    g.clearRect(0,0,W,H);g.fillStyle="#17242c";g.fillRect(0,0,W,H);if(!values.length)return;
    const left=51,right=17,top=16,bottom=30,ww=W-left-right,hh=H-top-bottom,min=Math.max(0,Math.floor(Math.min(...values)*.9)),max=Math.max(min+1,Math.ceil(Math.max(...values)*1.08));
    const x=i=>left+(values.length===1?0:i/(values.length-1))*ww,y=v=>top+(max-v)/(max-min)*hh;
    g.font="12px system-ui,sans-serif";g.textAlign="right";g.textBaseline="middle";g.lineWidth=1;
    for(let j=0;j<=4;j++){let v=min+(max-min)*j/4,yy=y(v);g.strokeStyle="#30434d";g.beginPath();g.moveTo(left,yy);g.lineTo(W-right,yy);g.stroke();g.fillStyle="#9ab1bc";g.fillText(num(v),left-7,yy)}
    g.textAlign="left";g.fillStyle="#9ab1bc";g.fillText(data[0].at?T.localDate(data[0].at).slice(5)+" "+T.localTime(data[0].at).slice(0,5):"제 "+data[0].day+"일",left,H-11);g.textAlign="right";g.fillText(data.at(-1).at?T.localDate(data.at(-1).at).slice(5)+" "+T.localTime(data.at(-1).at).slice(0,5):"제 "+data.at(-1).day+"일",W-right,H-11);g.textAlign="left";g.fillStyle=color;
    g.beginPath();g.moveTo(x(0),y(values[0]));for(let i=1;i<values.length;i++)g.lineTo(x(i),y(values[i]));g.lineTo(x(values.length-1),H-bottom);g.lineTo(x(0),H-bottom);g.closePath();g.globalAlpha=.14;g.fill();g.globalAlpha=1;
    g.strokeStyle=color;g.lineWidth=2.4;g.beginPath();g.moveTo(x(0),y(values[0]));for(let i=1;i<values.length;i++)g.lineTo(x(i),y(values[i]));g.stroke();g.beginPath();g.arc(x(values.length-1),y(values.at(-1)),4,0,Math.PI*2);g.fill();
    cv.setAttribute("aria-label",key==="price"?"식량 평균 가격 "+num(values.at(-1))+"금":"전체 생존 인구 "+num(values.at(-1))+"명");
  }
  function renderEconomy(){
    const k=$("goodSelect").value||"food";
    $("marketTable").innerHTML=[...E.CITIES].sort((a,b)=>w.cities[b.id].prices[k]-w.cities[a.id].prices[k]).map(p=>{
      const c=w.cities[p.id],f=E.F[c.owner],low=k==="food"&&c.shortage===2;
      return '<tr><td><i class="dot" style="--dot:'+f.color+'"></i> '+cityButton(p.id)+'</td><td class="'+(low?"negative":"")+'">'+num(c.stock[k])+'</td><td>'+num(c.prices[k])+'</td><td class="positive">'+num(c.produced[k])+'</td><td>'+num(c.consumed[k])+'</td><td>'+num(c.incoming[k])+'</td><td>'+num(c.treasury)+'</td></tr>'
    }).join("");
    $("caravanCount").textContent=num(w.caravans.length)+"개 이동 · 누적 거래 "+num(w.stats.trades)+"회";
    $("caravanTable").innerHTML=w.caravans.length?w.caravans.map(car=>{const n=w.npcs.find(n=>n.id===car.npc);return '<tr><td>'+ (n?npcButton(n):"—")+'</td><td>'+cityButton(car.from)+'</td><td>'+cityButton(car.to)+'</td><td>'+E.GOODS[car.good].name+'</td><td>'+num(car.qty)+'</td><td>'+num(n?.travel?.remaining||0)+'일</td><td>'+num(car.escrow)+'</td></tr>'}).join(""):'<tr><td class="empty" colspan="7">아직 이동 중인 교역단이 없습니다. 시간을 진행해 보세요.</td></tr>';
    drawChart("priceChart","price","#dabc80","금");drawChart("popChart","pop","#9bc9b3","명");
  }
  function renderFactions(){
    const me=E.social.self(w);$("factionRep").innerHTML=me?'<div class="allegiance-stat-grid faction-rep-grid">'+E.FACTIONS.map(f=>'<div class="mini-stat" style="--faction:'+f.color+'"><span>'+f.symbol+' '+esc(f.name)+'</span><b class="rep-rank-'+A.tier(w,me,f.id)+'">'+esc(A.REP_NAMES[A.tier(w,me,f.id)])+' · '+A.rep(w,me,f.id)+'</b></div>').join("")+'</div>':'<p class="muted">모험가를 생성하고 사건에 참여하면 세력별 평판을 얻습니다.</p>';
    $("factionCards").innerHTML=E.FACTIONS.map(f=>{const s=E.factionStats(w,f.id);return '<article class="panel faction-card" style="--faction:'+f.color+'"><div class="faction-title"><span class="sigil">'+f.symbol+'</span><h2>'+f.name+'</h2></div><p>'+f.description+'</p><div class="city-stats">'+mini("통치 거점",s.cities)+mini("인구",num(s.population))+mini("국고",num(s.treasury))+mini("군사 전력",num(s.army))+'</div><div class="city-list">'+Object.values(w.cities).filter(c=>c.owner===f.id).map(c=>'<button data-city="'+c.id+'">'+E.P[c.id].name+'</button>').join("")+'</div></article>'}).join("");
    $("relationTable").innerHTML=Object.values(w.diplomacy).sort((a,b)=>a.score-b.score).map(d=>'<div class="relation-row"><div class="relation-top"><span><b style="color:'+E.F[d.a].color+'">'+E.F[d.a].name+'</b><span class="vs">↔</span><b style="color:'+E.F[d.b].color+'">'+E.F[d.b].name+'</b></span><span class="pill '+d.status+'">'+statusName[d.status]+'</span></div><div class="relation-track" style="--score:'+clamp((d.score+100)/2,1,99)+'%"></div><div class="relation-score">관계 점수 '+num(d.score)+(d.status==="war"?" · 전쟁 "+d.warDays+"일":"")+'</div></div>').join("");
    feed($("factionFeed"),w.events.filter(e=>e.type==="faction"),30)
  }
  function renderPeople(){
    const q=$("npcSearch").value.toLowerCase().trim(),city=$("npcCity").value,job=$("npcJob").value;
    const people=w.npcs.filter(n=>(!city||n.home===city)&&(!job||n.job===job)&&(!q||(n.name+" "+n.race).toLowerCase().includes(q))).sort((a,b)=>Number(b.alive)-Number(a.alive)||Number(a.id.slice(1))-Number(b.id.slice(1)));
    const pages=Math.max(1,Math.ceil(people.length/14));npcPage=clamp(npcPage,0,pages-1);$("npcCount").textContent=num(people.length)+"명";$("npcPage").textContent=(npcPage+1)+" / "+pages;$("npcPrev").disabled=npcPage===0;$("npcNext").disabled=npcPage>=pages-1;
    $("npcTable").innerHTML=people.length?people.slice(npcPage*14,npcPage*14+14).map(n=>'<tr><td>'+npcButton(n)+'<small>'+esc(n.race)+' · '+num(n.age)+'세</small></td><td>'+E.JOB[n.job].name+'</td><td>'+cityButton(n.home)+'</td><td>'+esc(n.activity)+'</td><td class="'+(n.health<50||!n.alive?"negative":"")+'">'+num(n.health)+'</td></tr>').join(""):'<tr><td colspan="5" class="empty">일치하는 NPC가 없습니다.</td></tr>';
    let n=w.npcs.find(n=>n.id===selectedNpc);if(!n){n=people[0]||w.npcs[0];selectedNpc=n?.id||null}
    if(!n){$("npcDetail").innerHTML='<div class="empty">NPC를 선택하세요.</div>';return}
    const f=E.F[n.faction],travel=n.travel;
    $("npcDetail").innerHTML='<div class="npc-detail-title" style="--faction:'+f.color+'"><div class="portrait-glyph">'+f.symbol+'</div><div><span class="faction-label">'+f.name+'</span><h2>'+esc(n.name)+'</h2><p>'+esc(n.race)+' · '+num(n.age)+'세 · '+E.JOB[n.job].name+' · '+esc(n.alive?n.activity:"사망")+'</p></div></div><div class="city-stats">'+mini("소지금",num(n.cash)+" 금")+mini("숙련도",num(n.skill*100)+"%")+mini("노동 일수",num(n.daysWorked)+"일")+mini("누적 수입",num(n.earned)+" 금")+'</div>'+meter("건강",n.health)+meter("허기",n.hunger,"#e1a183")+meter("기력",n.energy,"#98bed7")+
      '<div class="resource-table"><h3>거주 및 이동</h3><p>거주지 '+cityButton(n.home)+' · 현재 '+(travel?cityButton(travel.from)+" → "+cityButton(travel.to)+" · "+num(travel.remaining)+"일 남음":cityButton(n.location))+'</p>'+(travel?meter("이동",travel.total-travel.remaining,"#d4b47f",travel.total):"")+'</div><h3>행동 이력</h3><ul class="npc-history">'+n.history.map(h=>'<li><time>제 '+num(h.day)+'일</time><span>'+esc(h.text)+'</span></li>').join("")+'</ul>';
  }
  function incidentTimer(at){return '<span data-incident-time="'+at+'">'+T.format(at-w.clock.now)+'</span>'}
  function updateIncidentTimers(){document.querySelectorAll("[data-incident-time]").forEach(el=>el.textContent=T.format(+el.dataset.incidentTime-w.clock.now))}
  function incidentBar(e){return '<div class="incident-track" role="progressbar" aria-label="공동 대응 진행도" aria-valuenow="'+e.progress+'" aria-valuemin="0" aria-valuemax="'+e.target+'"><i style="width:'+Math.round(e.progress/e.target*100)+'%"></i></div>'}
  function renderIncidentPreview(){
    const a=W.active(w);$("incidentCount").textContent=a.length+"개";
    $("incidentPreview").innerHTML=a.length?a.map(e=>{const d=W.DEFS[e.kind];return '<div class="incident-mini"><span class="incident-symbol">'+d.icon+'</span><div><strong>'+esc(d.title)+'</strong><p>'+cityButton(e.city)+' · '+incidentTimer(e.endsAt)+' 남음</p>'+incidentBar(e)+'</div><button class="text-button" data-open="incidents">상세</button></div>'}).join(""):'<div class="empty">현재 진행 중인 사건이 없습니다. 다음 발생 시각까지 '+incidentTimer(w.worldEvents.nextSpawn)+'</div>';
  }
  function renderIncidents(){
    const s=w.worldEvents,a=W.active(w),me=E.social.self(w);
    $("incidentNext").innerHTML="다음 사건 탐색 · "+incidentTimer(s.nextSpawn);
    $("incidentMetrics").innerHTML=[[a.length,"진행 중"],[s.stats.success,"해결"],[s.stats.failed,"목표 미달"],[s.stats.selfWins,"내 성공 기여"]].map(([n,label])=>'<div class="metric"><span>'+label+'</span><strong>'+num(n)+'</strong></div>').join("");
    $("incidentPlayer").innerHTML=!me?'<div><strong>내 모험가 생성 후 참여할 수 있습니다.</strong><p class="muted">사건이 발생한 도시에서 직접 대응하세요.</p></div><button data-open="players" class="primary">모험가 광장</button>':'<div><strong>'+esc(me.nick)+'</strong><p class="muted">'+esc(me.travel?E.P[me.travel.from].name+" → "+E.P[me.travel.to].name:E.P[me.city].name)+' · 기력 '+num(me.energy)+' · '+num(me.gold)+'금</p></div>'+(me.pending?'<div class="incident-pending"><span>'+esc(T.labels[me.pending.act])+' · '+incidentTimer(me.pending.endsAt)+' 남음</span><button data-social-act="cancelActivity">취소</button></div>':me.party?'<span class="muted">파티 활동 중</span>':me.travel?'<span class="muted">이동 중 · '+incidentTimer(me.travel.endsAt)+'</span>':'<button data-open="players">캐릭터 관리</button>');
    $("incidentCards").innerHTML=a.length?a.map(e=>{
      const d=W.DEFS[e.kind],own=e.contributions.self||0,sponsor=E.F[e.sponsor],price=A.festivalPrice(w,me,e.city),guildRows=Object.entries(e.guildContributions||{}).map(([id,ledger])=>({id,points:A.guildTotal(e,id)})).sort((a,b)=>b.points-a.points),eligible=W.eligible(w,me,e,true),busy=me&&T.busy(me),far=me&&me.city!==e.city;
      const action=!me?'<button data-open="players">캐릭터 생성</button>':far?'<button data-social-act="travel" data-arg="'+e.city+'" '+(busy?"disabled":"")+'>현지로 이동</button>':'<button class="primary" data-social-act="eventHelp" data-arg="'+e.id+'" '+(!eligible?"disabled":"")+'>'+esc(d.action)+' · 90초</button>';
      const lossText=e.opponents?.length?'<small class="rep-warning">군사 지원 시 기여당 '+e.opponents.map(f=>esc(E.F[f].name)).join(" · ")+' 평판 -1</small>':"";
      const blocked=me&&!A.festivalAllowed(w,me,e.city);
      const shop=e.kind==="festival"?'<div class="incident-shop"><span>축제 한정 서리 수정 1개 / '+price+'금'+(price<12?' (평판 할인)':'')+' · 잔여 '+e.stock+'개</span><button data-social-act="eventBuy" data-arg="'+e.id+'" '+(!me||far||busy||blocked||me.gold<price||!e.stock?"disabled":"")+'>'+(blocked?'적대적 · 거래 불가':'구입')+'</button></div>':"";
      return '<article class="panel incident-card"><div class="incident-card-top"><span class="incident-symbol">'+d.icon+'</span><div><small>'+cityButton(e.city)+' · '+esc(sponsor.name)+' 후원</small><h2>'+esc(d.title)+'</h2></div><span class="incident-deadline">'+incidentTimer(e.endsAt)+' 남음</span></div><p class="incident-effect">'+esc(d.effect)+'</p><div class="incident-progress-line"><b>공동 대응</b><b>'+e.progress+' / '+e.target+'</b></div>'+incidentBar(e)+'<div class="incident-sources"><span>주민 <b>'+e.npc+'</b></span><span>가상 모험가 <b>'+e.bots+'</b></span><span>내 기여 <b>'+own+'</b></span></div><div class="incident-guild"><div class="weekly-row"><strong>길드별 기여</strong><button class="text-button" data-social-open="guild">길드 보기 →</button></div>'+(guildRows.length?guildRows.map(g=>'<div class="incident-guild-row"><span style="color:'+E.social.GUILD[g.id].color+'">'+esc(E.social.GUILD[g.id].name)+'</span><b>'+g.points+'</b></div>').join(''):'<small class="muted">아직 길드 기여가 없습니다.</small>')+(me?.guild&&A.rally(w,me.guild)?.id===e.id?'<div class="guild-rally-tag">내 길드의 집결 목표</div>':'')+'</div><div class="incident-reward"><strong>성공 시 기여 8 이상</strong><span>최대 10금 · '+esc(d.reward)+' 2개'+(d.loot?' · '+esc(d.loot):"")+'</span><small>대응당 기여 8 · 같은 길드원과 현지 협동 시 +2 · 기력 12 · 최대 3금. 기여당 후원 세력 평판 +2, 성공 시 추가 +12 (기여 8 이상).</small>'+lossText+'</div>'+shop+'<div class="incident-actions">'+action+(me&&!far&&!eligible?'<small class="muted">기력·활동 상태·남은 시간 확인</small>':'')+'</div></article>'
    }).join(""):'<div class="panel padded empty">새 사건이 발생할 때까지 기다리거나 테스트 모드에서 시간을 진행하세요.</div>';
    $("incidentHistory").innerHTML=s.history.length?s.history.map(e=>{const d=W.DEFS[e.kind];return '<article class="incident-history-row"><span class="incident-symbol">'+d.icon+'</span><div><strong>'+esc(d.title)+' · '+cityButton(e.city)+'</strong><p>'+T.localDate(e.endedAt)+' '+T.localTime(e.endedAt).slice(0,5)+' · '+e.progress+'/'+e.target+' · 내 기여 '+e.own+(e.selfReward?' · '+esc(e.selfReward):'')+(e.repEarned?' · 해결 평판 +'+e.repEarned:'')+'</p>'+ (Object.keys(e.repLoss||{}).length?'<p class="rep-warning">'+Object.entries(e.repLoss).map(([f,n])=>esc(E.F[f].name)+' 평판 -'+n).join(' · ')+'</p>':'')+((Object.keys(e.guilds||{}).length)?'<p>'+Object.entries(e.guilds).map(([id,g])=>esc(E.social.GUILD[id].name)+' '+g.points+(g.coordinated?' (공동 성공)':'')).join(' · ')+'</p>':'')+'</div><span class="'+(e.success?'positive':'negative')+'">'+(e.success?"해결":"목표 미달")+'</span></article>'}).join(""):'<div class="empty">종료된 사건이 아직 없습니다.</div>';
  }
  function renderChronicle(){
    const type=$("eventType").value,q=$("eventSearch").value.trim().toLowerCase();feed($("chronicle"),w.events.filter(e=>(!type||e.type===type)&&(!q||(e.title+" "+e.detail).toLowerCase().includes(q))),300)
  }
  function render(){
    renderTime();renderMetrics();socialUI?.renderCombat(w);
    if(view==="world")renderWorld();else if(view==="incidents")renderIncidents();else if(view==="economy")renderEconomy();else if(view==="factions")renderFactions();else if(view==="people")renderPeople();else if(view==="players")socialUI?.render();else renderChronicle()
  }
  function zoomMap(v){
    const inner=$("mapInner"),sc=$("mapScroll"),old=inner.getBoundingClientRect().width,centerX=(sc.scrollLeft+sc.clientWidth/2)/old,centerY=(sc.scrollTop+sc.clientHeight/2)/(old*.65);
    zoom=clamp(v,1,2.4);inner.style.width=zoom*100+"%";const width=inner.getBoundingClientRect().width;
    if(zoom===1){sc.scrollLeft=0;sc.scrollTop=0}else {sc.scrollLeft=centerX*width-sc.clientWidth/2;sc.scrollTop=centerY*width*.65-sc.clientHeight/2}
    $("zoomOut").disabled=zoom===1;$("zoomIn").disabled=zoom>=2.4
  }
  function option(select,value,label){const el=document.createElement("option");el.value=value;el.textContent=label;select.append(el)}
  for(const p of E.CITIES){option($("citySelect"),p.id,p.name);option($("npcCity"),p.id,p.name)}
  $("npcCity").insertBefore(new Option("모든 거주지",""),$("npcCity").firstChild);$("npcCity").value="";
  option($("npcJob"),"","모든 직업");for(const job of E.JOBS)option($("npcJob"),job.id,job.name);
  for(const key of E.KEYS)option($("goodSelect"),key,E.GOODS[key].name);
  $("citySelect").value=selectedCity;buildMarkers();
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.view)chooseView(b.dataset.view);
    else if(b.dataset.open)chooseView(b.dataset.open);
    else if(b.dataset.city)chooseCity(b.dataset.city,true);
    else if(b.dataset.npc)chooseNpc(b.dataset.npc,view!=="people");
    else if(b.dataset.cityNpcs){$("npcCity").value=b.dataset.cityNpcs;$("npcJob").value="";$("npcSearch").value="";selectedNpc=w.npcs.find(n=>n.alive&&n.home===b.dataset.cityNpcs)?.id||null;npcPage=0;chooseView("people")}
    else if(b.dataset.speed)setMode(+b.dataset.speed);
    else if(b.dataset.layer){layer=b.dataset.layer;document.querySelectorAll("[data-layer]").forEach(el=>{el.classList.toggle("selected",el.dataset.layer===layer);el.setAttribute("aria-pressed",String(el.dataset.layer===layer))});renderWorld()}
  });
  $("play").onclick=()=>togglePlay(!playing);$("dismissOffline").onclick=()=>$("offlineReport").hidden=true;
  $("nextDay").onclick=()=>quickAdvance(5*T.MINUTE);
  $("nextWeek").onclick=()=>quickAdvance(T.HOUR);
  $("nextMonth").onclick=()=>quickAdvance(T.DAY);
  $("citySelect").onchange=()=>chooseCity($("citySelect").value);
  $("showTravel").onchange=$("showPlayers").onchange=()=>renderWorld();$("zoomIn").onclick=()=>zoomMap(zoom+.35);$("zoomOut").onclick=()=>zoomMap(zoom-.35);$("zoomReset").onclick=()=>zoomMap(1);
  $("goodSelect").onchange=renderEconomy;
  $("npcSearch").oninput=$("npcCity").onchange=$("npcJob").onchange=()=>{npcPage=0;selectedNpc=null;renderPeople()};
  $("npcPrev").onclick=()=>{npcPage--;renderPeople()};$("npcNext").onclick=()=>{npcPage++;renderPeople()};
  $("eventSearch").oninput=$("eventType").onchange=renderChronicle;
  $("saveBtn").onclick=()=>saveWorld(true);$("exportBtn").onclick=downloadWorld;$("importBtn").onclick=()=>{$("importFile").value="";$("importFile").click()};
  $("importFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>5e6)throw Error("5MB 이하 저장 파일만 지원합니다.");const next=E.restore(await file.text());if(!confirm("현재 세계를 불러온 세계로 교체할까요?"))return;w=next;realWorld=null;speed=1;playing=true;E.enableRealtime(w,Date.now());const r=syncReal();last=Date.now();npcPage=0;selectedNpc=null;saveWorld();render();showCatchup(r);toast("저장 세계를 불러왔습니다. "+catchupText(r))}catch(err){toast("불러오기 실패: "+err.message)}};
  $("newWorldBtn").onclick=()=>{$("newSeed").value="서리변경-"+new Date().toISOString().slice(0,10);$("newDialog").showModal()};
  $("randomSeed").onclick=()=>{$("newSeed").value="북부-"+Math.random().toString(36).slice(2,10)};
  $("confirmNew").onclick=()=>{const seed=$("newSeed").value.trim();if(!seed){$("newSeed").focus();return}w=E.createWorld(seed);E.enableRealtime(w,Date.now());realWorld=null;speed=1;selectedCity="frostgate";selectedNpc=null;npcPage=0;playing=true;last=Date.now();$("citySelect").value=selectedCity;$("newDialog").close();saveWorld();chooseView("world");toast("새 세계를 생성했습니다.")};
  document.addEventListener("visibilitychange",()=>{if(document.hidden){if(speed===1&&playing)syncReal();saveWorld()}else if(speed===1&&playing){const r=syncReal();render();if(r?.elapsed>=T.MINUTE)showCatchup(r);saveWorld()}last=Date.now()});
  window.addEventListener("pagehide",()=>{if(speed===1&&playing)syncReal();saveWorld()});
  setInterval(()=>{
    const now=Date.now(),dt=Math.max(0,Math.min(2000,now-last));last=now;
    if(!playing||document.hidden||$("newDialog").open)return;
    try{
      const r=speed===1?syncReal():E.advanceTo(w,w.clock.now+Math.floor(dt*speed));
      if(r&&(r.minutes||r.completed||r.expired||r.days||r.events||r.combats)){if(speed===1&&r.elapsed>=5*T.MINUTE)showCatchup(r);render();if(r.completed||r.expired||r.combats||Date.now()-lastSavedAt>=T.MINUTE)saveWorld();}
      else {renderTime();socialUI?.updateTimers();updateIncidentTimers()}
    }catch(e){playing=false;renderTime();toast("시뮬레이션 오류: "+e.message);console.error(e)}
  },500);
  socialUI=window.FrostSocialUI.createUI({getWorld:()=>w,changed:()=>{saveWorld();render()},sync:()=>{if(speed===1&&playing)syncReal()},toast,navigate:chooseView,getCity:()=>selectedCity});
  saveWorld();zoomMap(1);render();
  showCatchup(offline);
  if(!storageOK)toast("로컬 저장이 제한되었습니다. 내보내기 파일을 사용하세요.");
})();
