(function(root){
  "use strict";
  const E=root.Frost,S=E.social,I=S.items,Q=S.progress,T=E.clock,A=E.allegiances,R=S.relationships,C=S.classes,EQ=I.equipment,$=id=>document.getElementById(id),NF=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1});
  const num=n=>NF.format(Number.isFinite(n)?n:0),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const channels={world:"월드",city:"지역",guild:"길드",party:"파티",whisper:"귓속말",system:"시스템"};
  const phases={recruit:"모집 중",gather:"집결 중",run:"공략 중"};
  const roleShort={tank:"방어",heal:"치유",damage:"공격"};
  const mini=(a,b)=>'<div class="mini-stat"><span>'+esc(a)+'</span><b>'+esc(b)+'</b></div>';
  const roleOf=p=>S.ROLE[S.role(p)];
  const onlineMark=p=>'<i class="presence '+(p.online?"on":"")+'"></i>';
  const playerBtn=(p,extra="")=>'<button data-vp="'+esc(p.id)+'" class="link-btn '+extra+'">'+esc(p.nick)+'</button>';
  const cityBtn=id=>'<button data-city="'+esc(id)+'" class="link-btn">'+esc(E.P[id]?.name||id)+'</button>';
  const guildName=p=>S.GUILD[p.guild]?.name||"—";
  const activity=p=>p.online?p.activity:"오프라인";
  const gearRow=(item,extra="")=>'<div class="gear-row"><span class="gear-quality-'+item.rank+'">'+esc(item.label)+(item.enchant?" +"+item.enchant:"")+'</span><strong>전투력 '+num(item.power)+'</strong>'+extra+'</div>';
  const option=(el,val,label)=>{let o=document.createElement("option");o.value=val;o.textContent=label;el.append(o)};
  const meter=(title,value,max=100,color="#9bc9b3")=>'<div class="meter"><span>'+title+'</span><div class="bar"><i style="width:'+Math.max(0,Math.min(100,value/max*100))+'%;--fill:'+color+'"></i></div><b>'+num(value)+'</b></div>';
  function createUI({getWorld,changed,sync,toast,navigate,getCity}){
    let current="roster",selected=null,page=0,auctionPage=0,gearSlot="weapon",lastWorld=getWorld();
    const W=()=>getWorld();
    const timer=(w,end)=>'<span data-countdown="'+end+'">'+T.format(end-w.clock.now)+'</span>';
    const duration=(w,r)=>w.clock?timer(w,r.endsAt||r.deadlineAt):num(r.remaining)+"일";
    function updateTimers(){const w=W();if(!w.clock)return;for(const e of document.querySelectorAll("[data-countdown]"))e.textContent=T.format(Number(e.dataset.countdown)-w.clock.now);const d=A.patrol(w,S.self(w));if(!d?.combat&&d?.lastCombat&&w.clock.now-d.lastCombat.endedAt>30*T.SECOND)$("guardCombat").hidden=true}
    function switchTab(tab){if(!["roster","relationships","party","guild","reputation","gear","talents","craft","auction","quests","dungeons","collection","achievements"].includes(tab))return;current=tab;document.querySelectorAll("[data-social-tab]").forEach(b=>{b.classList.toggle("selected",b.dataset.socialTab===tab);b.setAttribute("aria-pressed",String(b.dataset.socialTab===tab))});for(const x of ["roster","relationships","party","guild","reputation","gear","talents","craft","auction","quests","dungeons","collection","achievements"])$("social-"+x).hidden=x!==tab;}
    function choosePlayer(id,go=false){if(!S.get(W(),id))return;selected=id;if(go){switchTab("roster");navigate("players")}else renderProfile(W())}
    function selectCity(id){$("vpCity").value=id;page=0;selected=null;switchTab("roster");navigate("players")}
    function chatHTML(w,m){const p=m.player?S.get(w,m.player):null;return '<article class="chat-line"><div class="chat-meta"><span class="chat-channel">['+esc(channels[m.channel]||m.channel)+']</span>'+(p?playerBtn(p,"chat-author"): '<b class="chat-author">'+esc(m.name)+'</b>')+(p?'<span class="chat-tag '+(p.id==="self"?"me":"ai")+'">'+(p.id==="self"?"나":"가상")+'</span>':"")+'<time>제 '+num(m.day)+'일</time></div><p>'+esc(m.text)+'</p></article>'}
    function renderWorld(id){
      const w=W(),s=S.stats(w),ps=w.social.players.filter(p=>p.online&&!p.travel&&p.city===id);
      const met=$("metricPlayers");if(met){met.textContent=num(s.online);$("metricPlayerDetail").textContent=num(s.total)+"명 중 · 파티 "+num(s.parties)+"개"}
      if($("cityPlayers"))$("cityPlayers").innerHTML='<div class="inline-head"><h3><i class="presence on"></i> 접속 모험가 '+ps.length+'명</h3><button class="text-button" data-vp-city="'+id+'">모두 보기 →</button></div><div class="vp-city-list">'+(ps.length?ps.slice(0,7).map(p=>'<button data-vp="'+esc(p.id)+'">'+esc(p.nick)+' · '+num(p.level)+'</button>').join(""):'<span class="muted">현재 체류 중인 모험가가 없습니다.</span>')+'</div>';
      $("worldChat").innerHTML=w.social.chat.length?w.social.chat.filter(m=>m.channel!=="whisper").slice(0,5).map(m=>chatHTML(w,m)).join(""):'<div class="social-empty">아직 대화가 없습니다.</div>';
      const groups=[...w.social.parties].sort((a,b)=>(a.phase==="recruit"?0:1)-(b.phase==="recruit"?0:1)||b.created-a.created);
      $("worldParties").innerHTML=groups.length?groups.slice(0,5).map(g=>'<div class="world-party-row"><div><strong>'+esc(g.dungeon)+' · '+g.members.length+'/5</strong><small>'+esc(phases[g.phase])+' · '+esc(g.phase==="recruit"?S.needed(w,g):E.P[g.city].name)+'</small></div><button data-social-open="party">보기</button></div>').join(""):'<div class="social-empty">지금은 활동 중인 파티가 없습니다.</div>';
    }
    function renderMetrics(w){const x=S.stats(w);$("socialMetrics").innerHTML=mini("접속 중",num(x.online)+" / "+x.total)+mini("파티 모집·활동",num(x.parties)+"개")+mini("누적 던전 공략",num(x.clears)+"회")+mini("경매 등록",num(x.listings)+"개")+mini("누적 거래",num(x.auctionSales)+"회")}
    function renderRoster(w){
      const me=S.self(w),q=$("vpSearch").value.toLowerCase().trim(),r=$("vpRole").value,on=$("vpOnline").value,city=$("vpCity").value;
      const arr=w.social.players.filter(p=>(!q||(p.nick+" "+p.race+" "+S.CLASS[p.classId].name).toLowerCase().includes(q))&&(!r||S.role(p)===r)&&(!city||p.city===city||p.travel?.to===city)&&(!on||on==="online"&&p.online||on==="offline"&&!p.online||on==="friends"&&me?.friends.includes(p.id))).sort((a,b)=>Number(b.id==="self")-Number(a.id==="self")||Number(b.online)-Number(a.online)||b.level-a.level||a.nick.localeCompare(b.nick));
      const pages=Math.max(1,Math.ceil(arr.length/12));page=Math.max(0,Math.min(pages-1,page));
      $("vpCount").textContent=num(arr.length)+"명";$("vpPage").textContent=(page+1)+" / "+pages;$("vpPrev").disabled=page<=0;$("vpNext").disabled=page>=pages-1;
      $("vpTable").innerHTML=arr.length?arr.slice(page*12,page*12+12).map(p=>'<tr class="'+(p.id===selected?"vp-selected":"")+'"><td>'+onlineMark(p)+playerBtn(p)+'<small>'+esc(p.race)+(R.type(p)?" · "+esc(R.type(p).name):"")+' · <span class="'+(p.online?"tag-online":"tag-offline")+'">'+(p.id==="self"?"내 캐릭터":p.online?"접속 중":"오프라인")+'</span></small></td><td>'+esc(S.CLASS[p.classId].name)+'<small>'+esc(roleOf(p))+' · Lv. '+num(p.level)+'</small></td><td>'+cityBtn(p.travel?.to??p.city)+'</td><td>'+esc(activity(p))+'</td><td>'+esc(guildName(p))+'</td></tr>').join(""):'<tr><td colspan="5" class="empty">조건에 해당하는 모험가가 없습니다.</td></tr>';
      if(!S.get(w,selected))selected=(arr[0]||w.social.players[0])?.id;
    }
    function renderProfile(w){
      const p=S.get(w,selected)||w.social.players[0];if(!p){$("vpDetail").innerHTML='<div class="social-empty">모험가를 선택하세요.</div>';return}
      const me=S.self(w),friend=me?.friends.includes(p.id),g=S.partyOf(w,p);
      const recap='<div class="hero-header"><div class="hero-emblem">'+S.CLASS[p.classId].symbol+'</div><div><h3>'+onlineMark(p)+esc(p.nick)+'</h3><p>'+esc(p.race)+' · '+esc(S.CLASS[p.classId].name)+' · Lv. '+num(p.level)+'</p></div></div>';
      $("vpDetail").innerHTML=recap+'<div class="player-meta">'+(p.id==="self"?"내 캐릭터":"가상 플레이어")+' · '+esc(p.style)+' · '+esc(guildName(p))+'</div><div class="city-stats">'+mini("전투력",num(S.power(p)))+mini("금화",num(p.gold))+mini("던전 완료",num(p.clears))+mini("개인 의뢰",num(p.quests))+'</div>'+meter("경험치",p.level===30?100:p.xp,p.level===30?100:S.xpNeeded(p),"#dcbd81")+meter("기력",p.energy,100,"#94b9d6")+
      '<p class="player-meta">현재 '+cityBtn(p.city)+(p.travel?' → '+cityBtn(p.travel.to)+' · '+duration(w,p.travel)+' 남음':"")+' · '+esc(activity(p))+'</p><p class="player-meta">목표: '+esc(p.goal)+' · 최근 접속 제 '+num(p.lastSeen)+'일</p>'+
      patrolNotice(w,p)+' '+(g?'<div class="party-state">'+esc(g.dungeon)+' · '+phases[g.phase]+' · '+g.members.length+'/5</div>':"")+profileRelations(w,p,me)+'<h3>직업 특성</h3><p class="player-meta">'+C.get(p.classId).branches.map(b=>esc(b.name)+' '+b.nodes.reduce((n,x)=>n+(C.buildFor(p)[x.id]||0),0)+'점').join(' · ')+'</p>'+(A.person(w,p)?'<h3>세력별 평판</h3><div class="profile-rep">'+E.FACTIONS.map(f=>'<div class="relation-peer"><span>'+esc(f.name)+'</span>'+reputationBadge(A.tier(w,p,f.id))+' <small>'+A.rep(w,p,f.id)+'</small></div>').join("")+'</div>':"")+
      '<h3>모험 진행</h3><div class="city-stats">'+mini("업적 점수",Q.points(p))+mini("수집품",Object.keys(p.progress.collection).length+"/36")+mini("퀘스트 완료",p.progress.claims)+mini("칭호",Q.ACHIEVEMENTS[p.progress.title]?.title||"없음")+'</div><h3>전문 기술</h3><p class="player-meta">'+(Object.entries(p.professions).map(([k,v])=>esc(I.PROF[k][0])+' '+v).join(' · ')||'미습득')+'</p><h3>장착 장비</h3><div class="gear">'+Object.values(p.gear).map(i=>gearRow(i)).join("")+'</div>'+
      (me&&p.id!=="self"?'<button class="friend-button '+(friend?"":"primary")+'" data-social-act="friend" data-arg="'+esc(p.id)+'">'+(friend?"친구 삭제":"친구 추가 +")+'</button>':"")+
      '<h3>행동 기록</h3><ul class="npc-history player-history">'+p.history.slice(0,8).map(h=>'<li><time>제 '+num(h.day)+'일</time><span>'+esc(h.text)+'</span></li>').join("")+'</ul>';
    }
    const relationLabel=n=>'<span class="relation-tag '+(n>=12?"positive":n<=-12?"negative":"neutral")+'">'+esc(R.tier(n))+' · '+(n>0?"+":"")+n+'</span>';
    function memoryRows(memories,milestone=null){if(milestone&&!memories.some(m=>m.day===milestone.day&&m.at===milestone.at&&m.reason===milestone.reason&&m.detail===milestone.detail))memories=[...memories,milestone];return memories.length?'<ul class="relation-memories">'+memories.map(m=>'<li><span>'+esc(R.REASONS[m.reason])+(m.detail?" · "+esc(m.detail):"")+'</span><small>제 '+m.day+'일 · '+(m.delta>0?"+":"")+m.delta+'</small></li>').join("")+'</ul>':'<p class="muted">아직 함께한 활동 기록이 없습니다.</p>'}
    function profileRelations(w,p,me){
      const t=R.type(p),e=me&&p.id!==me.id?R.get(w,me,p):null,cs=R.contacts(w,p).filter(c=>c.score>=12||c.score<=-12).slice(0,5);
      return '<section class="relation-profile"><h3>성격 · 사회적 관계</h3>'+(t?'<strong>'+esc(t.name)+'</strong><p class="player-meta">'+esc(t.desc)+'</p>':'<p class="muted">직접 플레이하는 캐릭터</p>')+
      (p.guild?meter("길드 충성도",p.guildLoyalty,100,"#dcbd81"):"")+
      (me&&p.id!==me.id?'<div class="relation-header"><strong>나와의 관계</strong>'+relationLabel(e?.score||0)+'</div>'+memoryRows(e?.memories||[],e?.milestone)+actButton("greet",p.id,!p.online?"오프라인":!R.talkReady(w,me,p)?"최근 대화함 · 30분 대기":"귓속말로 인사",!p.online||!R.talkReady(w,me,p)||!!me.pending):"")+
      '<div class="relation-header"><strong>주요 인맥</strong></div>'+ (cs.length?cs.map(c=>'<div class="relation-peer">'+playerBtn(S.get(w,c.id))+relationLabel(c.score)+'</div>').join(""):'<p class="muted">아직 형성된 주요 관계가 없습니다.</p>')+'</section>';
    }
    function renderRelationships(w){
      const me=S.self(w),filter=$("relationshipFilter").value,edges=Object.values(w.social.relationships.edges);
      const links=me?R.contacts(w,me):[],byId=new Map(links.map(c=>[c.id,c]));
      if(me)for(const id of me.friends)if(!byId.has(id))byId.set(id,{id,score:0,counts:{},memories:[]});
      const arr=[...byId.values()].filter(c=>!filter||filter==="friend"&&c.score>=35||filter==="rival"&&c.score<=-12||filter==="bookmark"&&me?.friends.includes(c.id));
      $("relationshipPanel").innerHTML='<div class="panel-heading"><div><h2>나의 인맥</h2><p>함께한 활동에 따라 친밀도와 경쟁 관계가 발전합니다.</p></div></div>'+(me?'<div class="allegiance-stat-grid">'+mini("교류한 모험가",links.length)+mini("친구 · 절친",links.filter(c=>c.score>=35).length)+mini("경쟁 관계",links.filter(c=>c.score<=-12).length)+'</div>':noHero);
      $("relationshipList").innerHTML=me?(arr.length?arr.map(c=>{const p=S.get(w,c.id);return '<article class="relation-card"><div class="relation-header"><div>'+onlineMark(p)+playerBtn(p)+'<small>'+esc(R.type(p)?.name||"모험가")+' · '+esc(guildName(p))+'</small></div>'+relationLabel(c.score)+'</div><div class="relation-counts"><span>던전 성공 '+(c.counts.clear||0)+'</span><span>사건 공동 대응 '+((c.counts.eventWin||0)+(c.counts.eventFail||0))+'</span><span>거래 '+(c.counts.trade||0)+'</span><span>대화 '+(c.counts.talk||0)+'</span></div>'+memoryRows(c.memories,c.milestone)+actButton("greet",p.id,!p.online?"오프라인":!R.talkReady(w,me,p)?"최근 대화함":"귓속말로 인사",!p.online||!R.talkReady(w,me,p)||!!me.pending)+'</article>'}).join(""):'<p class="muted">이 조건에 해당하는 인맥이 없습니다. 모험가 목록에서 인사하거나 함께 활동해 보세요.</p>'):"";
      const recent=edges.flatMap(e=>e.memories.map(m=>({e,m}))).sort((a,b)=>(b.m.at??b.m.day)-(a.m.at??a.m.day)).slice(0,8);
      $("worldRelationships").innerHTML=recent.length?recent.map(({e,m})=>'<div class="relation-feed"><div>'+playerBtn(S.get(w,e.a))+' <span class="muted">·</span> '+playerBtn(S.get(w,e.b))+'</div><small>'+esc(R.REASONS[m.reason])+(m.detail?" · "+esc(m.detail):"")+' · '+(m.delta>0?"+":"")+m.delta+' · 제 '+m.day+'일</small></div>').join(""):'<p class="muted">모험가들이 함께 활동하면 이곳에 교류 기록이 나타납니다.</p>';
    }
    function roleSlots(w,g){const c=S.counts(w,g);return ["tank","heal","damage","damage","damage"].map((r,i)=>{let pos=r==="damage"?i-2:0;return '<div class="role-slot '+r+(pos<c[r]?" filled":"")+'">'+roleShort[r]+(pos<c[r]?" ✓":" –")+'</div>'}).join("")}
    function renderTalents(w){
      const p=S.self(w),el=$("talentPanel");
      if(!p){el.innerHTML='<div class="social-empty">내 모험가를 생성하면 스킬과 특성을 사용할 수 있습니다.</div>';return}
      const k=C.get(p.classId),build=C.buildFor(p),points=C.points(p.level),used=C.spent(build),busy=T.busy(p)||!!A.combat(w,p),m=C.mods(p.classId,build);
      el.innerHTML='<div class="panel-heading"><div><h2>'+esc(S.CLASS[p.classId].name)+' · 스킬과 특성</h2><p>Lv. '+p.level+' · '+esc(S.ROLE[S.role(p)])+'</p></div>'+actButton("talentReset","","특성 초기화",busy||!used)+'</div>'+
        '<div class="talent-overview"><div><span>사용 가능 특성 포인트</span><strong>'+num(points-used)+' / '+num(points)+'</strong></div><div><span>전투 자원</span><strong>'+esc(k.resource)+' '+num(k.max+m.max)+'</strong></div><div><span>공방당 회복</span><strong>+'+num(k.regen+m.regen)+'</strong></div></div>'+
        '<p class="muted">Lv. 5부터 3레벨마다 1점 · 이전 특성 2랭크부터 다음 단계 습득. '+(busy?'현재 활동이 끝나면 특성을 변경할 수 있습니다.':'초기화는 무료이며 다음 전투부터 반영됩니다.')+'</p><div class="talent-branches">'+k.branches.map(branch=>'<section class="talent-branch"><header><h3>'+esc(branch.name)+'</h3><small>'+branch.nodes.reduce((a,n)=>a+(build[n.id]||0),0)+'점 투자</small></header>'+branch.nodes.map((n,i)=>{
          const rank=build[n.id]||0,allowed=C.canSpend(p.classId,p.level,build,n.id),locked=n.prereq&&!(build[n.prereq]>=2);
          return '<article class="talent-node '+(rank?"learned ":"")+(locked?"locked":"")+'"><div class="talent-node-head"><strong>'+esc(n.name)+'</strong><span>'+rank+'/'+n.max+'</span></div><p>'+esc(C.effectText(n,p.classId))+' / 랭크</p><div class="talent-node-bottom"><small>'+(locked?'선행 2랭크 필요':rank===n.max?'최대 랭크':i===0?'첫 번째 특성':'선행 조건 충족')+'</small>'+actButton("talentSpend",n.id,"+1",busy||!allowed)+'</div></article>';
        }).join("")+'</section>').join("")+'</div>'+
        '<h3>직업 스킬</h3><p class="muted">스킬은 자동으로 사용합니다. 전투 중에는 다음 공방의 스킬을 직접 예약할 수 있습니다.</p><div class="skill-catalog">'+k.skills.map(base=>{
          const a=C.ability(p.classId,build,base.id),locked=a.level>p.level;
          return '<article class="skill-card '+(locked?"locked":"")+'"><div class="skill-head"><strong>'+esc(a.name)+'</strong><span class="pill">'+(locked?'Lv. '+a.level+' 해금':'습득 완료')+'</span></div><p>'+esc(C.skillText(a))+'</p><small>'+esc(k.resource)+' '+a.cost+' 소모 · 재사용 '+a.cd+'공방</small></article>';
        }).join("")+'</div><p class="muted">전투 시작 자원 '+k.start+' · 기본 공격 명중 +'+k.onHit+' · 피해를 받으면 +'+k.onHurt+'. 전투 자원과 활동 기력은 별도입니다.</p>';
    }
    function battleSkillControls(b,p){
      if(b.version!==2||!p?.hp||b.result)return "";
      const k=C.get(p.classId);
      return '<div class="battle-skill-controls"><small>'+(p.queued?'다음 공방 예약: '+esc(k.skills.find(s=>s.id===p.queued)?.name):'자동 스킬 선택')+'</small><div class="battle-skill-grid">'+k.skills.filter(s=>s.level<=p.level).map(s=>{
        const a=S.combat.ability(p,s.id),reason=S.combat.skillReady(b,p,s.id);
        return '<div class="battle-skill">'+actButton("battleSkill",s.id,a.name,!!reason||p.queued===s.id)+'<small>'+esc(reason||k.resource+" "+a.cost+" · "+a.cd+"공방")+'</small></div>';
      }).join("")+'</div>'+(p.queued?actButton("battleSkill","","자동으로 복귀"):"")+'</div>';
    }
    function battleCard(w,b,me=null,active=false){
      if(!b)return "";
      const verdict={win:"승리",loss:"패배",timeout:"시간 초과"};
      const name=id=>id==="enemy"?b.enemy.name:b.actors.find(a=>a.id===id)?.name||id;
      const player=me&&b.actors.find(a=>a.id===me.id),last=b.log.at(-1);
      const status=b.result?verdict[b.result]+(active?" · 정산 대기":""):"공방 "+b.round+"/"+b.limit;
      return '<section class="shared-battle"><div class="battle-heading"><div><strong>'+esc(b.kind==="hunt"?"필드 전투":"던전 전투")+'</strong><small>'+esc(b.enemy.name)+' · Lv. '+b.level+'</small></div><span class="pill">'+esc(status)+'</span></div>'+
        meter("적 체력",b.enemy.hp,b.enemy.maxHp,"#f1937c")+
        b.actors.map(a=>'<div class="battle-member"><div><small>'+esc(roleShort[a.role])+' · '+esc(a.name)+(a.hp===0?" · 전투 불능":"")+'</small>'+meter("체력",a.hp,a.maxHp,"#9bc9b3")+'</div>'+ (b.version===2?meter(esc(C.get(a.classId).resource),a.resource,a.maxResource,"#82aede"):"")+'<small>피해 '+num(a.damage)+' · 치유 '+num(a.healing)+'</small></div>').join("")+
        (active&&!b.result&&w.clock?'<small>다음 공방 '+timer(w,S.combat.nextAt(b))+'</small>':"")+
        (last?'<div class="battle-round-log">'+(last.casts||[]).map(c=>{const a=b.actors.find(a=>a.id===c.actor);return '<small class="battle-cast">'+esc(name(c.actor))+' · '+esc(C.get(a.classId).skills.find(s=>s.id===c.skill).name)+' 사용 · 자원 -'+c.cost+'</small>'}).join("")+last.entries.map(e=>'<small>'+esc(name(e.actor))+' → '+esc(name(e.target))+' · '+(e.type==="heal"?"치유 ":"피해 ")+num(e.amount)+(e.crit?" · 치명타":"")+'</small>').join("")+'</div>':'<small>전투 개시 · 첫 공방 대기 중</small>')+
        (active&&player?.hp&&!b.result?'<div class="guard-combat-actions">'+actButton("battleTactic","attack","공격 전술",player.tactic==="attack")+actButton("battleTactic","defend","방어 전술",player.tactic==="defend")+'</div>':"")+(active?battleSkillControls(b,player):"")+
        '</section>';
    }
    function renderParties(w){
      const me=S.self(w),groups=[...w.social.parties].sort((a,b)=>Number(b.members.includes("self"))-Number(a.members.includes("self"))||Number(b.phase==="recruit")-Number(a.phase==="recruit")||b.created-a.created);
      $("partyList").innerHTML=groups.length?groups.map(g=>{
        const can=!!me&&S.eligible(w,me,g),mine=g.members.includes("self"),leader=S.get(w,g.leader);
        return '<article class="party-card"><div class="party-head"><h3>'+esc(g.dungeon)+' <small class="difficulty-tag '+g.difficulty+'">'+esc(Q.MODES[g.difficulty])+'</small></h3><span class="pill party-stage '+g.phase+'">'+phases[g.phase]+'</span></div><div class="party-sub">'+esc(E.P[g.city].name)+' · Lv. '+num(g.level)+' 기준 · '+g.members.length+'/5'+(g.phase==="run"?" · "+duration(w,g)+" 남음":"")+'</div><div class="party-members">'+roleSlots(w,g)+'</div><div class="member-names">'+g.members.map(id=>{const p=S.get(w,id);return p?playerBtn(p):""}).join("")+'</div><div class="muted">'+(g.phase==="recruit"?esc(S.needed(w,g)):"파티장 "+esc(leader?.nick))+'</div>'+
        (g.battle?battleCard(w,g.battle,null,true):"")+(mine?'<button data-social-act="leave">파티 떠나기</button>':g.phase==="recruit"?'<button data-social-act="join" data-arg="'+esc(g.id)+'" class="'+(can?"primary":"")+'" '+(!can?"disabled":"")+'>'+(!me?"캐릭터 생성 후 참여":can?"파티 신청":"참가 조건 불일치")+'</button>':'<button disabled>진행 중</button>')+'</article>'
      }).join(""):'<div class="social-empty">모집 중인 파티가 없습니다. 시간을 진행하거나 직접 모집하세요.</div>';
    }
    function progressionBar(value,goal){return '<div class="allegiance-track" role="progressbar" aria-valuenow="'+Math.min(value,goal)+'" aria-valuemax="'+goal+'" aria-valuemin="0"><i style="width:'+Math.min(100,value/goal*100)+'%"></i></div>'}
    function guildRewards(w,me){const m=A.member(w,me);if(!m)return "";return '<div class="allegiance-rewards"><h3>공헌 보상 · 인장 '+num(m.seals)+'개</h3><div class="allegiance-offers">'+A.GUILD_REWARDS.map(o=>'<article class="allegiance-offer"><div><strong class="gear-quality-'+o.rank+'">'+esc(S.GUILD[me.guild].name)+' '+esc(o.name)+'</strong><small>'+I.QUALITY[o.rank]+' · '+I.SLOTS[o.slot]+' · 길드 Lv. '+o.level+' · 개인 공헌 '+o.personal+'</small></div>'+actButton("guildReward",o.id,m.rewards.includes(o.id)?"수령 완료":"인장 "+o.cost+"개 교환",!A.guildCanBuy(w,me,o.id))+'</article>').join("")+'</div></div>'}
    function renderGuild(w){
      const me=S.self(w),m=A.member(w,me),g=me&&S.GUILD[me.guild],stats=g&&A.guild(w,g.id),target=g&&A.rally(w,g.id),weekly=A.WEEK;
      $("guildMission").innerHTML=g&&stats&&m?'<section class="guild-mission" style="--guild:'+g.color+'"><div class="guild-mission-head"><div><small>내 길드</small><h2>'+esc(g.name)+'</h2></div><span class="guild-level">Lv. '+A.level(w,g.id)+'</span></div><div class="allegiance-stat-grid">'+mini("개인 공헌",num(m.points))+mini("공헌 인장",num(m.seals))+mini("공동 성공",num(stats.wins))+'</div><div class="guild-rally"><strong>현재 길드 집결 목표</strong>'+(target?'<p>'+esc(E.worldEvents.DEFS[target.kind].title)+' · '+cityBtn(target.city)+' · 길드 기여 '+A.guildTotal(target,g.id)+'</p><button data-open="incidents" class="text-button">이벤트 참여 →</button>':'<p class="muted">새 월드 이벤트를 기다리는 중</p>')+'</div><div class="guild-week"><div class="panel-heading"><h3>주간 공동 목표</h3><small>'+timer(w,T.nextReset(w.clock.now,true))+' 후 초기화</small></div><div class="weekly-row"><span>길드 기여</span><b>'+num(stats.weeklyPoints)+' / '+weekly.points+'</b></div>'+progressionBar(stats.weeklyPoints,weekly.points)+'<div class="weekly-row"><span>공동 사건 성공</span><b>'+num(stats.weeklyWins)+' / '+weekly.successes+'</b></div>'+progressionBar(stats.weeklyWins,weekly.successes)+'<div class="weekly-row"><span>내 기여</span><b>'+num(m.weeklyPoints)+' / '+weekly.personal+'</b></div>'+progressionBar(m.weeklyPoints,weekly.personal)+'<div class="guild-claim"><small>길드를 바꾸어도 캐릭터당 주 1회</small>'+actButton("guildWeekly","",A.person(w,me).claimedWeek===w.allegiances.week?"이번 주 수령 완료":"공헌 인장 "+weekly.reward+"개 수령",!A.weeklyReady(w,me)||T.busy(me))+'</div></div>'+guildRewards(w,me)+'</section>':'<div class="market-box"><strong>길드에 가입해 공동 목표에 참여하세요.</strong><p class="muted">공동 사건 기여가 길드 성장과 개인 공헌 인장으로 이어집니다.</p></div>';
      $("guildList").innerHTML=[...S.GUILDS].sort((a,b)=>(A.guild(w,b.id)?.points||0)-(A.guild(w,a.id)?.points||0)).map(g=>{const members=w.social.players.filter(p=>p.guild===g.id),on=members.filter(p=>p.online),s=A.guild(w,g.id),lv=A.level(w,g.id),next=A.GUILD_LEVELS[lv],target=A.rally(w,g.id);return '<article class="guild-card" style="--guild:'+g.color+'"><div class="guild-mission-head"><h3>✦ '+esc(g.name)+'</h3><span class="guild-level">Lv. '+lv+'</span></div><p>'+esc(g.focus)+'</p><div class="weekly-row"><span>길드 공헌</span><b>'+num(s?.points||0)+(next?" / "+next:" · 최고 등급")+'</b></div>'+progressionBar(s?.points||0,next||A.GUILD_LEVELS.at(-1))+'<div class="allegiance-stat-grid">'+mini("접속",on.length+" / "+members.length)+mini("공동 사건 성공",s?.wins||0)+mini("던전",w.social.guildStats[g.id].clears)+'</div>'+(target?'<p class="guild-target">집결: '+esc(E.worldEvents.DEFS[target.kind].title)+' · '+cityBtn(target.city)+'</p>':'<p class="muted">집결 목표 없음</p>')+'<div class="member-names">'+on.slice(0,4).map(p=>playerBtn(p)).join("")+'</div>'+
      (me?.guild===g.id?'<button data-social-act="unguild">가입 중 · 탈퇴</button>':'<button class="'+(me?"primary":"")+'" data-social-act="guild" data-arg="'+g.id+'" '+(!me?"disabled":"")+'>길드 가입</button>')+'</article>'}).join("")
    }
    function reputationBadge(t){return '<span class="rep-rank rep-rank-'+t+'">'+esc(A.REP_NAMES[t])+'</span>'}
    function repScale(value,t){
      const position=(value-A.REP_MIN)/(A.REP_MAX-A.REP_MIN)*100;
      return '<div class="rep-scale rep-rank-'+t+'" role="meter" aria-label="세력 평판" aria-valuemin="'+A.REP_MIN+'" aria-valuemax="'+A.REP_MAX+'" aria-valuenow="'+value+'"><i style="left:'+Math.min(50,position)+'%;width:'+Math.abs(position-50)+'%"></i><b class="rep-center"></b><b class="rep-marker" style="left:'+position+'%"></b></div><div class="rep-scale-labels"><span>-1000</span><span>0</span><span>+1000</span></div>'
    }
    function perkList(t){
      const k=A.PERKS[t];return '<ul class="territory-perks"><li>교역로 이동 '+k.travel+'분 단축 (최소 1분)</li><li>식량·약품 '+k.shop+'% 할인</li><li>여관 기력 회복 +'+k.rest+'</li><li>필드 사냥 경험치 +'+k.hunt+'%</li><li>던전 공격·치유 효율 (파티 평균) +'+k.dungeon+'%</li><li>월드 이벤트 지원 +'+k.eventGold+'금</li><li>축제 상품 '+k.festival+'금 할인</li></ul>'
    }
    function renderCombat(w){
      const p=S.self(w),d=A.patrol(w,p),active=d?.combat,b=active||d?.lastCombat,el=$("guardCombat");
      el.hidden=!b||!active&&w.clock.now-b.endedAt>30*T.SECOND;
      if(el.hidden){el.innerHTML="";return}
      const label=active?"경비병 전투 진행 중":"전투 "+A.COMBAT_RESULTS[b.result],last=b.log.at(-1);
      el.innerHTML='<div class="guard-combat-head"><div><h2>⚔ '+esc(label)+'</h2><p>'+esc(E.P[b.city].name)+' · '+esc(b.attacker)+'</p></div><strong>'+ (active?'다음 공방 '+timer(w,b.nextRoundAt):esc(A.COMBAT_RESULTS[b.result]))+'</strong></div>'+
        '<div class="guard-fighters"><div><strong>'+esc(p.nick)+'</strong>'+meter("전투 체력",b.playerHp,A.COMBAT.playerHp,"#9bc9b3")+'<small>'+b.playerHp+'/'+A.COMBAT.playerHp+'</small></div><div><strong>'+esc(b.attacker)+'</strong>'+meter("전투 체력",b.guardHp,A.COMBAT.guardHp,"#f1937c")+'<small>'+b.guardHp+'/'+A.COMBAT.guardHp+'</small></div></div>'+
        '<p class="guard-combat-log">'+(last?last.round+'회 공방 · '+(last.tactic==="attack"?"공격":"방어")+' · 적에게 '+last.hit+' 피해 / 받은 피해 '+last.taken:'경비병이 달려들어 전투가 시작되었습니다.')+'</p>'+
        (active?'<div class="guard-combat-actions">'+actButton("combatTactic","attack",b.tactic==="attack"?"공격 중 · 자동 공방":"공격 전술",b.tactic==="attack")+actButton("combatTactic","defend",b.tactic==="defend"?"방어 중 · 자동 공방":"방어 전술",b.tactic==="defend")+actButton("combatLeave","","전투 이탈")+'</div>':'')+
        '<small class="muted">전투 체력은 일반 기력과 별개입니다. '+(active?'6초마다 공방이 진행됩니다.':'기존 활동과 이동 경로는 유지됩니다.')+'</small>'
    }
    function patrolNotice(w,p,controls=false){
      const d=A.patrol(w,p);if(!d)return "";
      const danger=!p.travel&&A.hostile(w,p),f=w.cities[p.city].owner,hit=d.lastAttack,b=d.combat||d.lastCombat;
      if(!danger&&!hit&&!b)return "";
      return '<div class="territory-notice '+(danger?'hostile':'')+'">'+
        (danger?'<strong>⚔ 적대 지역 · '+esc(E.F[f].name)+'</strong><p>진입 시 경비병이 달려들어 전투가 시작됩니다. 체류 중 반복 교전이나 자동 퇴각은 없습니다.</p>': '<strong>최근 지역 경비 기록</strong>')+
        (b?'<p>'+esc(E.P[b.city].name)+' · '+esc(b.attacker)+' · '+(d.combat?'교전 중':esc(A.COMBAT_RESULTS[b.result]))+' · 전투 체력 '+b.playerHp+'/'+A.COMBAT.playerHp+'</p>':hit?'<p>이전 공격 기록 · '+esc(E.P[hit.city].name)+' · '+esc(hit.attacker)+' · 기력 -'+num(hit.damage)+' · '+esc(T.localTime(hit.at))+'</p>':"")+
        '<p>누적 경비 조우 '+d.attacks+'회 / 직접 퇴각 '+d.retreats+'회</p>'+
        (danger&&controls?'<div class="territory-actions">'+actButton("retreat","","직접 퇴각",T.busy(p)||!A.retreatTarget(w,p))+actButton("amnesty",f,A.amnestyReady(w,p,f)?"휴전 교섭 (+최대 100)":"휴전 대기",!A.amnestyReady(w,p,f))+'</div>':"")+'</div>'
    }
    function renderReputation(w){
      const me=S.self(w);if(!me){$("reputationPanel").innerHTML=noHero;return}
      const r=A.person(w,me);
      $("reputationPanel").innerHTML='<div class="panel-heading"><div><h2>세력 평판 및 보상</h2><p>공동 사건 기여당 +2 · 성공 시 기여 8 이상 추가 +12</p></div></div><div class="rep-legend">'+A.REP_NAMES.map((name,t)=>'<div>'+reputationBadge(t)+'<small>'+A.REP_LEVELS[t]+' ~ '+(t===3?A.REP_MAX:A.REP_LEVELS[t+1]-1)+'</small></div>').join("")+'</div><div class="territory-benefits"><div><h3>우호 혜택</h3>'+perkList(2)+'</div><div><h3>동맹 혜택</h3>'+perkList(3)+'</div></div><p class="muted">현재 지배 세력 기준 · 이동 혜택은 도착지 기준 · 던전은 파티 평균 보너스 · 지원금은 도시 국고 범위</p><div class="rep-grid">'+E.FACTIONS.map(f=>{
        const t=A.tier(w,me,f.id),value=A.rep(w,me,f.id),next=A.REP_LEVELS[t+1],local=w.cities[me.city].owner===f.id&&!me.travel,discount=A.discount(w,me,f.id),offers=A.REP_REWARDS.map(o=>'<article class="allegiance-offer"><div><strong class="gear-quality-'+o.rank+'">'+esc(f.name)+' '+esc(o.name)+'</strong><small>'+esc(A.REP_NAMES[o.tier])+' · '+o.points+'점 이상 · '+I.QUALITY[o.rank]+' · '+I.SLOTS[o.slot]+'</small></div>'+actButton("repReward",f.id+":"+o.id,r.rewards[f.id].includes(o.id)?"구매 완료":o.cost+"금",!A.repCanBuy(w,me,f.id,o.id))+'</article>').join("");
        return '<article class="rep-card" style="--faction:'+f.color+'"><div class="rep-title"><span>'+f.symbol+'</span><div><h3>'+esc(f.name)+'</h3><small>'+(t===0?"적대적 상태 · 경비병 공격":local?"현지 상점 이용 가능":"해당 세력 거점에서 구매")+'</small></div>'+reputationBadge(t)+'</div><div class="weekly-row"><span>현재 평판</span><b>'+(value>0?"+":"")+value+'</b></div>'+repScale(value,t)+'<p class="rep-perk">'+(next!==undefined?'다음 등급 '+esc(A.REP_NAMES[t+1])+'까지 '+(next-value)+'점':'최고 등급 동맹')+' · '+(t===0?"축제 상품 거래 불가":discount?"축제 상품 "+discount+"금 할인":"축제 상품 일반 가격")+ '</p>'+(t===0?'<div class="territory-notice hostile"><p>지역 진입 시 경비병과 전투 · 세력 전용 상점 제한</p>'+actButton("amnesty",f.id,A.amnestyReady(w,me,f.id)?"휴전 교섭 (+최대 100)":r.patrol.amnesty[f.id]>w.clock.now?"휴전 교섭 대기":"활동 종료 후 교섭",!A.amnestyReady(w,me,f.id))+(r.patrol.amnesty[f.id]>w.clock.now?'<small>남은 시간 '+timer(w,r.patrol.amnesty[f.id])+'</small>':"")+'</div>':t>=2?perkList(t):"")+'<div class="allegiance-offers">'+offers+'</div></article>'
      }).join("")+'</div><p class="muted">국경 전쟁 위기 대응 시 후원 세력은 기여당 +2, 사건 발생 당시 전쟁 상대 세력은 기여당 -1. 적대적이어도 현지 사건·개인 활동·던전은 진행할 수 있습니다. 어느 도시에서나 세력별 1시간마다 무료 휴전 교섭으로 최대 100점씩 중립(-39)까지 회복할 수 있습니다. 기존 구매 장비는 유지됩니다.</p>'
    }
    const actButton=(act,arg,label,disabled=false)=>'<button data-social-act="'+act+'" data-arg="'+esc(arg)+'" '+(disabled?"disabled":"")+'>'+esc(label)+'</button>';
    const itemMeta=i=>esc(I.SLOTS[i.slot])+" · "+esc(i.type)+" · Lv. "+i.level+" 필요 · 아이템 Lv. "+i.ilvl;
    const statText=stats=>Object.entries(stats).filter(([k,v])=>v>0).map(([k,v])=>esc(EQ.LABELS[k])+" +"+num(v)).join(" · ")||"—";
    const itemStats=i=>statText(EQ.itemStats(i));
    const socketStrip=i=>EQ.socketColors(i).map((c,j)=>'<span class="gear-socket"><i class="socket-dot '+c+'"></i>'+esc(EQ.GEMS[i.gems?.[j]]?.name||EQ.COLORS[c]+" 빈 소켓")+'</span>').join("");
    const itemTitle=i=>'<strong class="gear-quality-'+i.rank+'">'+esc(i.label)+(i.enchant?" +"+i.enchant:"")+'</strong><small>'+itemMeta(i)+'</small><small>'+itemStats(i)+'</small><small>'+esc(i.source)+(i.unique?" · 고유 수집품":"")+(i.maker?" · 제작: "+esc(i.maker):"")+'</small>'+(EQ.setId(i)?'<small class="set-name">'+esc(EQ.SETS[EQ.setId(i)]?.name)+'</small>':"")+(i.rune?'<small>마법부여: '+esc(EQ.ENCHANTS[i.rune].name)+'</small>':"")+(EQ.socketColors(i).length?'<div class="gear-sockets">'+socketStrip(i)+'</div>':"");
    const noHero='<div class="social-empty">오른쪽의 내 모험가 생성에서 캐릭터를 먼저 만들어 주세요.</div>';
    function renderGear(w){
      const p=S.self(w);if(!p){$("gearPanel").innerHTML=noHero;return}
      const stats=I.totalStats(p),busy=T.busy(p),locked=busy||!!A.combat(w,p),counts=EQ.setCounts(p),chosen=p.gear[gearSlot]||p.gear.weapon;
      const colors=EQ.socketColors(chosen),runes=Object.entries(EQ.ENCHANTS).filter(([id,r])=>r.slots.includes(chosen.slot));
      const sockets=colors.map((color,j)=>'<div class="gear-mod"><strong><i class="socket-dot '+color+'"></i> '+esc(EQ.COLORS[color])+' 소켓 '+(j+1)+'</strong><small>현재: '+esc(EQ.GEMS[chosen.gems?.[j]]?.name||"비어 있음")+'</small><div class="gear-choice-grid">'+Object.entries(EQ.GEMS).map(([id,g])=>'<div><small>'+statText(g.stats)+(g.color===color?' · 색상 일치':'')+'</small>'+actButton("socketGem",chosen.slot+"|"+j+"|"+id,g.name+" ×"+I.qty(p,id),locked||!I.qty(p,id)||!EQ.canSocket(chosen,j,id))+'</div>').join("")+'</div></div>').join("");
      const modifier='<section class="gear-upgrade"><div class="panel-heading"><div><h3>장비 맞춤 설정</h3><p>'+esc(I.SLOTS[chosen.slot])+' · '+esc(chosen.label)+'</p></div></div><h4>보석 소켓</h4>'+(colors.length?'<p class="muted">모든 소켓 색상 일치 보너스: '+statText(EQ.socketBonus(chosen))+(EQ.matched(chosen)?" · 활성":" · 미활성")+'</p>'+sockets:'<p class="muted">희귀 등급 이상의 장비에 소켓이 열립니다.</p>')+'<h4>마법부여</h4><p class="muted">현재: '+esc(EQ.ENCHANTS[chosen.rune]?.name||"없음")+(chosen.rank<2?" · 정예 등급 이상 필요":"")+'</p><div class="gear-choice-grid">'+runes.map(([id,r])=>'<div><small>'+statText(r.stats)+'</small>'+actButton("applyRune",chosen.slot+"|"+id,r.name+" ×"+I.qty(p,id),locked||!I.qty(p,id)||!EQ.canRune(chosen,id))+'</div>').join("")+'</div><p class="muted">강화(+5)와 별개입니다. 보석·마법부여는 사용 시 소비되며 교체 시 기존 효과는 사라집니다.</p><div class="equip-actions"><button data-social-tab="craft">전문 기술</button><button data-social-tab="auction">경매장</button></div></section>';
      const sets='<h3>세트 효과</h3><div class="gear-set-grid">'+Object.entries(EQ.SETS).filter(([id])=>counts[id]).map(([id,set])=>'<article class="equip-card"><strong>'+esc(set.name)+' · '+counts[id]+'/3</strong><small class="'+(counts[id]>=2?'set-name':'muted')+'">2세트: '+statText(set.two)+(counts[id]>=2?' · 활성':'')+'</small><small class="'+(counts[id]>=3?'set-name':'muted')+'">3세트: '+statText(set.three)+(counts[id]>=3?' · 활성':'')+'</small></article>').join("")+(!Object.keys(counts).length?'<p class="muted">던전 고유 전리품 2개 또는 3개를 함께 장착하면 세트 효과가 활성화됩니다.</p>':"")+'</div>';
      $("gearPanel").innerHTML='<div class="panel-heading"><div><h2>내 장비</h2><p>'+esc(I.TYPES[p.classId])+' 방어구 · 직업 유효 점수 '+num(EQ.rating(p,stats))+'</p></div><strong>전투력 '+num(S.power(p))+'</strong></div><div class="auction-summary">'+Object.entries(stats).map(([k,v])=>mini(EQ.LABELS[k],num(v))).join("")+'</div><p class="muted">가속: 스킬 재사용 대기시간 단축 · 정신력: 주문 직업 자원 회복 · 관통: 대상 방어도 저하</p><div class="equip-grid">'+Object.entries(p.gear).map(([k,i])=>'<article class="equip-card '+(k===gearSlot?'gear-selected':'')+'"><div class="equip-slot">'+esc(I.SLOTS[k])+'<span>+'+(i.enchant||0)+'</span></div>'+itemTitle(i)+'<div class="equip-actions">'+actButton("enchant",k,"강화",busy||!I.qty(p,"scroll")||i.enchant>=5)+'<button data-gear-select="'+esc(k)+'">맞춤 설정</button></div></article>').join("")+'</div>'+modifier+sets+'<div class="panel-heading"><h3>장비 가방 '+p.bag.length+'/40</h3><button data-social-tab="auction">경매장</button></div><div class="equip-grid">'+(p.bag.length?p.bag.map(i=>{const delta=EQ.upgradeDelta(p,i);return '<article class="equip-card">'+itemTitle(i)+'<small class="'+(delta>0?'set-name':'muted')+'">직업 유효 점수 차이 '+(delta>=0?"+":"")+num(delta)+'</small><div class="equip-actions">'+actButton("equip",i.uid,"장착",busy||!I.compatible(p,i))+'<button data-list-gear="'+esc(i.uid)+'">판매</button>'+actButton("salvage",i.uid,"분해")+'</div></article>'}).join(""):'<p class="muted">사냥·던전·제작·경매장에서 장비를 획득하세요.</p>')+'</div>'+(p.mail.length?'<div class="market-box">수령 대기 장비 '+p.mail.length+'개 '+actButton("claim","","가방으로 받기",p.bag.length>=40)+'</div>':"");
    }
    function renderProfessions(w){
      const p=S.self(w),e=w.social.economy;if(!p){$("professionPanel").innerHTML=noHero;return}const busy=T.busy(p),used=T.used(w,p)||p.energy<10||busy;
      $("professionPanel").innerHTML='<div class="panel-heading"><div><h2>전문 기술</h2><p>채집 약 30초 · 제작 30초~2분 · 최대 2개 습득</p></div><strong>'+Object.keys(p.professions).length+'/2</strong></div><div class="auction-summary">'+mini("내 제작",p.crafted)+mini("세계 제작",e.stats.crafted)+mini("세계 채집",e.stats.gathered)+'</div><div class="profession-grid">'+Object.entries(I.PROF).map(([k,v])=>'<article class="equip-card"><strong>'+esc(v[0])+'</strong><small>'+(v[1]?"채집":"제작")+'</small>'+(p.professions[k]?meter("숙련도",p.professions[k],100)+ '<div class="equip-actions">'+(v[1]?actButton("gatherProf",k,"채집",used):"")+actButton("forget",k,"기술 포기",false)+'</div>':actButton("learn",k,"습득 · 10금",busy||p.gold<10||Object.keys(p.professions).length>=2))+'</article>').join("")+'</div><h3>제작법</h3><div class="recipe-list">'+(I.recipes.filter(r=>p.professions[r.prof]).map(r=>'<article class="recipe-row"><div><strong>'+esc(r.name)+'</strong><small>'+esc(I.PROF[r.prof][0])+' 숙련 '+r.skill+' · '+(r.out.slot?esc(r.out.type)+" "+esc(I.SLOTS[r.out.slot]):r.out.qty+"개 제작")+'</small><div class="recipe-inputs">'+Object.entries(r.inputs).map(([k,n])=>'<span class="'+(I.qty(p,k)>=n?"have":"lack")+'">'+esc(I.M[k][0])+' '+I.qty(p,k)+'/'+n+'</span>').join("")+'</div></div>'+actButton("craft",r.id,"제작",used||!I.canCraft(p,r))+'</article>').join("")||'<p class="muted">제작 전문 기술을 습득하면 제작법이 표시됩니다.</p>')+'</div><h3>재료·소모품 보관함</h3><div class="materials-grid">'+(Object.entries(I.M).filter(([k])=>I.qty(p,k)>0).map(([k,v])=>'<article class="equip-card"><strong>'+esc(v[0])+' <span class="muted">×'+I.qty(p,k)+'</span></strong><small>최근 시세 '+num(I.estimate(w,k))+'금 / 개</small><div class="equip-actions">'+(["potion","elixir"].includes(k)?actButton("use",k,"사용"):(k==="scroll"||EQ.GEMS[k]||EQ.ENCHANTS[k])?'<button data-social-tab="gear">장비 맞춤 설정</button>':"")+'<button data-list-stack="'+esc(k)+'">판매</button></div></article>').join("")||'<p class="muted">보유 재료가 없습니다. 채집하거나 경매장에서 구매하세요.</p>')+'</div>';
    }
    function listingHint(w,reset=false){
      const p=S.self(w),[kind,key]=$("listingItem").value.split(":");if(!p)return;
      const it=p.bag.find(i=>i.uid===key),n=kind==="gear"?1:Math.max(1,Number($("listingQty").value)||1),unit=kind==="gear"&&it?I.gearPrice(it):I.M[key]?I.estimate(w,key):0;
      $("listingQty").disabled=kind==="gear";if(kind==="gear")$("listingQty").value="1";$("listingQty").max=String(kind==="gear"?1:Math.min(100,I.qty(p,key)));
      if(reset&&unit){$("listingPrice").value=String(Math.max(1,Math.round(unit*n)));$("listingMin").value=String(Math.max(1,Math.floor(unit*n*.75)))}
      $("listingHint").textContent=key?"참고 시세 "+num(unit)+"금 / 개 · 판매 완료 시 5% 수수료 차감 · 미판매 상품 반환":"판매할 장비 또는 재료를 선택하세요.";
      $("listingSubmit").disabled=!key||!!p.travel||!!p.pending;
    }
    function renderAuction(w){
      const me=S.self(w),slot=$("auctionSlot").value,order=$("auctionOrder").value,q=$("auctionSearch").value.trim().toLowerCase(),e=w.social.economy,arr=w.social.listings.filter(l=>(!slot||slot===l.kind||slot==="mine"&&l.seller==="self"||slot==="bids"&&l.bid?.player==="self"||l.kind==="gear"&&l.item.slot===slot)&&(!q||I.name(l).toLowerCase().includes(q))).sort((a,b)=>order==="price"?a.price/a.qty-b.price/b.qty:order==="expire"?(a.expiresAt||a.expires)-(b.expiresAt||b.expires):order==="power"?(b.item?.power||0)-(a.item?.power||0):Number(b.id.slice(3))-Number(a.id.slice(3)));
      $("auctionSummary").innerHTML=mini("총 거래",w.social.stats.auctionSales+"건")+mini("장비 판매",e.stats.gearSales+"건")+mini("재료 판매",e.stats.materialSales+"건")+mini("입찰 예치금",num(w.social.listings.filter(l=>l.bid?.player==="self").reduce((n,l)=>n+l.bid.amount,0))+"금");
      $("auctionListing").hidden=!me;if(me){const select=$("listingItem"),prev=select.value;select.replaceChildren();select.value="";option(select,"","판매할 품목 선택");for(const i of me.bag)option(select,"gear:"+i.uid,i.label+" (전투력 "+i.power+")");for(const [k,v] of Object.entries(me.materials))if(v>0)option(select,"stack:"+k,I.M[k][0]+" ×"+v);select.value=prev;listingHint(w,false)}
      const pages=Math.max(1,Math.ceil(arr.length/12));auctionPage=Math.max(0,Math.min(pages-1,auctionPage));$("auctionCount").textContent=num(arr.length)+"개";$("auctionPage").textContent=(auctionPage+1)+" / "+pages;$("auctionPrev").disabled=auctionPage<=0;$("auctionNext").disabled=auctionPage>=pages-1;
      $("auctionTable").innerHTML=arr.length?arr.slice(auctionPage*12,auctionPage*12+12).map(l=>{const seller=S.get(w,l.seller),credit=l.bid?.player==="self"?l.bid.amount:0,can=me&&l.seller!=="self"&&!me.travel&&!me.pending,nb=I.nextBid(l),mine=l.seller==="self";return '<tr><td>'+(l.kind==="gear"?itemTitle(l.item):'<strong>'+esc(I.name(l))+' ×'+l.qty+'</strong><small>단가 '+num(l.price/l.qty)+'금 · 시세 '+num(I.estimate(w,l.material))+'금</small>')+'</td><td>'+(seller?playerBtn(seller):"—")+'</td><td><strong>'+num(l.price)+'금</strong><small>'+(l.bid?"현재 "+num(l.bid.amount)+"금"+(credit?" · 내 입찰":""):"시작 "+num(l.minBid)+"금")+'</small></td><td>'+(w.clock?timer(w,l.expiresAt):num(l.expires-w.day)+'일')+'</td><td><div class="auction-actions">'+(mine?actButton("cancel",l.id,"취소",!!l.bid||!!me?.pending):actButton("buy",l.id,"즉시 구매",!can||me.gold+credit<l.price)+actButton("bid",l.id,"입찰 "+num(nb)+"금",!can||!!credit||nb>=l.price||me.gold<nb))+'</div></td></tr>'}).join(""):'<tr><td colspan="5" class="empty">해당 품목이 없습니다. 시간을 진행하면 모험가들이 판매합니다.</td></tr>';
      $("auctionHistory").innerHTML=e.history.slice(0,8).map(h=>'<div class="sale-row"><span>'+esc(h.name)+' ×'+h.qty+'<small>'+esc(S.get(w,h.seller)?.nick)+' → '+esc(S.get(w,h.buyer)?.nick)+'</small></span><strong>'+num(h.price)+'금</strong><time>제 '+h.day+'일</time></div>').join("")||'<p class="muted">아직 체결된 거래가 없습니다.</p>';
    }
    const questStates={available:"수락 가능",active:"진행 중",ready:"보상 수령 가능",claimed:"완료",locked:"잠김"};
    function renderQuests(w){
      const p=S.self(w);if(!p){$("questPanel").innerHTML=noHero;return}
      const z=p.progress,busy=T.busy(p),regional=Q.quests.filter(q=>q.kind==="region"&&(q.city===p.city||z.active[q.id])),daily=Q.quests.filter(q=>q.kind==="daily"),weekly=Q.quests.filter(q=>q.kind==="weekly");
      const card=q=>{const state=Q.status(w,p,q),value=z.active[q.id]?.value||(state==="claimed"?q.target:0),far=!!(q.city&&p.city!==q.city);return '<article class="progress-card '+(state==="ready"?"quest-ready":"")+'"><div class="progress-card-top"><strong>'+esc(q.name)+'</strong><span class="quest-state '+state+'">'+questStates[state]+'</span></div><p>'+esc(q.description)+'</p>'+(q.city?'<small>'+esc(E.P[q.city].name)+' · '+(q.requires?"연계 2단계":"연계 1단계")+'</small>':q.kind==="weekly"?'<small>이번 주 남은 기간 '+Q.until(w,q)+'</small>':'<small>현지 시간 오전 6시 갱신</small>')+
       '<div class="quest-reward"><span>◈ '+q.reward.gold+'금</span><span>XP '+q.reward.xp+'</span>'+(q.reward.seals?'<span>인장 '+q.reward.seals+'</span>':"")+'</div>'+
       (["active","ready","claimed"].includes(state)?meter("진행",value,q.target,"#d1b879"):"")+'<div class="equip-actions">'+(state==="locked"?'<small>'+(q.requires?"이전 퀘스트 완료 필요":"Lv. "+q.level+" 필요")+'</small>':state==="available"?actButton("questAccept",q.id,"수락",busy||far):state==="ready"?actButton("questClaim",q.id,"보상 수령",busy||far):state==="active"?actButton("questAbandon",q.id,"포기",!!p.pending):'<small>보상 수령 완료</small>')+(far&&!busy?actButton("travel",q.city,"거점 이동"):"")+'</div></article>'};
      const active=Object.entries(z.active).length,regions=Object.keys(z.completed).filter(k=>k.startsWith("region:")).length;
      $("questPanel").innerHTML='<div class="panel-heading"><div><h2>퀘스트 일지</h2><p>'+esc(E.P[p.city].name)+' · 지역 연계 퀘스트는 해당 거점에서 수락 및 보상 수령</p></div><strong>'+active+'/12 진행</strong></div><div class="auction-summary">'+mini("전체 완료",z.claims)+mini("지역 연계",regions+"/24")+mini("탐험 인장",z.seals)+'</div><div class="quest-section"><h3>지역 의뢰</h3><div class="progress-grid">'+regional.map(card).join("")+'</div></div><div class="quest-section"><h3>일일 의뢰 <small>매일 현지 오전 6시</small></h3><div class="progress-grid">'+daily.map(card).join("")+'</div></div><div class="quest-section"><h3>주간 의뢰 <small>목요일 오전 6시 초기화 · '+Q.until(w,weekly[0])+' 남음</small></h3><div class="progress-grid">'+weekly.map(card).join("")+'</div></div><p class="muted">의뢰를 수락한 후 실제 활동을 진행해야 목표에 반영됩니다. 현실 시간으로 활동이 진행됩니다. 초기화 전 보상을 받으세요.</p>';
    }
    const lootRate=(d,mode)=>d.rates[mode]===0?"미획득":d.rates[mode]+"%";
    function renderDungeons(w){
      const p=S.self(w),busy=p?T.busy(p):false,hero=!!p&&Q.canHeroic(p,I);
      $("dungeonPanel").innerHTML='<div class="panel-heading"><div><h2>던전 도감</h2><p>12개 지역 · 각 일반/영웅 난이도 · 5인 파티</p></div><button data-social-tab="party">파티 찾기</button></div><div class="market-box"><strong>영웅 난이도</strong><p class="muted">Lv. 30 및 전투력 '+Q.HERO_POWER+' 이상 필요. 영웅 공략은 더 어려운 대신 전설 전리품 획득 기회와 탐험 인장 2개를 제공합니다.</p></div><div class="dungeon-grid">'+Object.values(Q.DUNGEONS).map(d=>{
        const r=p?Q.dungeonRecord(p,d.id):{normal:0,heroic:0},here=p?.city===d.id,owned=d.loot.filter(id=>p?.progress.collection[id]).length;
        return '<article class="dungeon-card '+(here?"current-dungeon":"")+'"><div class="progress-card-top"><span class="muted">'+esc(E.P[d.id].name)+'</span><span class="quest-state '+(owned===3?"claimed":"available")+'">'+owned+'/3 수집</span></div><h3>'+esc(d.name)+'</h3><p class="dungeon-boss">우두머리 · '+esc(d.boss)+'</p><div class="dungeon-clears"><span>일반 <b>'+r.normal+'회</b></span><span>영웅 <b>'+r.heroic+'회</b></span></div><div class="dungeon-loot">'+d.loot.map(id=>{const i=Q.LOOT[id];return '<div><strong class="gear-quality-'+i.rank+'">'+(p?.progress.collection[id]?"✓ ":"")+esc(i.name)+'</strong><small>일반 '+lootRate(i,"normal")+' · 영웅 '+lootRate(i,"heroic")+'</small></div>'}).join("")+'</div><small class="set-name">'+esc(EQ.SETS[d.id].name)+' · 2세트: '+statText(EQ.SETS[d.id].two)+' · 3세트: '+statText(EQ.SETS[d.id].three)+'</small><small>보장까지: 희귀 이상 '+Math.max(1,6-(r.rareDry||0))+'회 · 영웅급 이상 '+Math.max(1,12-(r.epicDry||0))+'회 · 전설(영웅) '+Math.max(1,30-(r.legendDry||0))+'회</small><div class="equip-actions">'+(here?actButton("party","normal","일반 모집",busy)+actButton("party","heroic","영웅 모집",busy||!hero):actButton("travel",d.id,"거점 이동",!p||busy))+'</div></article>'
      }).join("")+'</div><p class="muted">표시 확률은 플레이어별 기본 드롭 확률입니다. 보장 규칙은 등급 이상의 전리품 기준이며 장비 수령 공간이 필요합니다.</p>';
    }
    function renderCollection(w){
      const p=S.self(w),filter=$("collectionStatus").value,city=$("collectionCity").value;if(!p){$("collectionPanel").innerHTML=noHero;return}
      const z=p.progress,owned=Object.keys(z.collection).length,busy=T.busy(p);
      const arr=Object.values(Q.LOOT).filter(i=>(!city||i.city===city)&&(!filter||filter==="owned"&&z.collection[i.id]||filter==="missing"&&!z.collection[i.id]));
      $("collectionPanel").innerHTML='<div class="panel-heading"><div><h2>고유 전리품 수집</h2><p>던전 보상·경매 구매·인장 교환으로 등록 · 판매·분해 이후에도 기록 유지</p></div><strong>'+owned+'/36</strong></div>'+meter("전체 수집",owned,36,"#cbb584")+'<div class="auction-summary">'+mini("희귀",Object.keys(z.collection).filter(id=>Q.LOOT[id].rank===3).length+"/12")+mini("영웅",Object.keys(z.collection).filter(id=>Q.LOOT[id].rank===4).length+"/12")+mini("전설",Object.keys(z.collection).filter(id=>Q.LOOT[id].rank===5).length+"/12")+mini("탐험 인장",z.seals)+'</div><div class="progress-grid">'+(arr.length?arr.map(i=>{const c=z.collection[i.id],r=Q.dungeonRecord(p,i.city),need=i.rank===3?3:i.rank===4?8:15,runs=i.rank===5?r.heroic:r.normal+r.heroic,can=!c&&!busy&&p.city===i.city&&z.seals>=Q.cost(i.id)&&runs>=need&&(i.rank!==5||Q.canHeroic(p,I));return '<article class="progress-card relic-card '+(c?"collected":"")+'"><div class="progress-card-top"><span class="gear-quality-'+i.rank+'">'+I.QUALITY[i.rank]+'</span><span class="quest-state '+(c?"claimed":"locked")+'">'+(c?"수집 완료":"미수집")+'</span></div><strong class="gear-quality-'+i.rank+'">'+esc(i.name)+'</strong><small>'+esc(I.SLOTS[i.slot])+' · Lv. '+i.level+' · 장비 점수 '+i.power+'</small><small>'+esc(Q.DUNGEONS[i.city].name)+'</small><small>기본 드롭: 일반 '+lootRate(i,"normal")+' · 영웅 '+lootRate(i,"heroic")+'</small>'+(c?'<p>최초 획득 제 '+c.day+'일 · 누적 '+c.count+'회</p>':'<p>교환: '+Q.cost(i.id)+' 인장 · '+(i.rank===5?"영웅 ":"")+'공략 '+runs+'/'+need+'회</p>')+'<div class="equip-actions">'+(!c?actButton("exchange",i.id,"인장 교환",!can):"")+(p.city!==i.city?actButton("travel",i.city,"거점 이동",busy):'<button data-social-tab="dungeons">던전 정보</button>')+'</div></article>'}).join(""):'<p class="muted">표시할 수집품이 없습니다.</p>')+'</div>';
    }
    function renderAchievements(w){
      const p=S.self(w),filter=$("achievementStatus").value;if(!p){$("achievementPanel").innerHTML=noHero;return}const z=p.progress,arr=Q.ACH.filter(a=>!filter||filter==="earned"&&z.achievements[a.id]||filter==="missing"&&!z.achievements[a.id]);
      $("achievementPanel").innerHTML='<div class="panel-heading"><div><h2>업적</h2><p>달성하면 영구 기록 및 칭호가 자동 해금됩니다.</p></div><strong>'+Q.points(p)+'점</strong></div><div class="market-box"><strong>현재 칭호 · '+esc(Q.ACHIEVEMENTS[z.title]?.title||"미선택")+'</strong><div class="equip-actions">'+actButton("title","","칭호 해제",!z.title)+'</div></div>'+meter("업적 달성",Object.keys(z.achievements).length,Q.ACH.length,"#cbb584")+'<div class="progress-grid">'+(arr.map(a=>{const day=z.achievements[a.id],v=Math.min(a.target,a.value(p));return '<article class="progress-card '+(day?"achievement-earned":"")+'"><div class="progress-card-top"><strong>'+esc(a.name)+'</strong><span class="quest-state '+(day?"claimed":"locked")+'">'+a.points+'점</span></div><p>'+esc(a.description)+'</p>'+meter("진행",day?a.target:v,a.target,"#cbb584")+'<small>칭호: '+esc(a.title)+(day?" · 제 "+day+"일 달성":"")+'</small><div class="equip-actions">'+actButton("title",a.id,z.title===a.id?"사용 중":"칭호 사용",!day||z.title===a.id)+'</div></article>'}).join("")||'<p class="muted">표시할 업적이 없습니다.</p>')+'</div>';
    }
    function renderChat(w){
      const me=S.self(w),filter=$("chatFilter").value,arr=w.social.chat.filter(m=>(!filter||m.channel===filter)&&
        (m.channel!=="party"||!me||!filter||m.party===me.party||m.player==="self")&&
        (m.channel!=="guild"||!me||!filter||m.guild===me.guild||m.player==="self")&&
        (m.channel!=="city"||!filter||m.city===(me?.city??getCity())));
      $("chatMessages").innerHTML=arr.length?arr.slice(0,50).map(m=>chatHTML(w,m)).join(""):'<div class="social-empty">이 채널의 메시지가 아직 없습니다.</div>';
      $("chatInput").disabled=!me;$("sendChat").disabled=!me;$("chatHint").textContent=me?"성격, 친밀도와 과거 활동에 따라 가상의 답변이 달라집니다. 최신 메시지가 위에 표시됩니다.":"내 모험가를 생성하면 이곳에서 가상 플레이어와 대화할 수 있습니다.";
    }
    function renderHero(w){
      const p=S.self(w);$("heroCreate").hidden=!!p;$("heroBody").hidden=!p;$("heroTravel").hidden=!p;
      if(!p)return;
      const party=S.partyOf(w,p),busy=T.busy(p),used=T.used(w,p);
      let actions=[
        ["solo","필드 사냥 · 90초",busy||used||p.energy<20],["gather","채집·판매 · 45초",busy||used],["rest","여관 휴식 · 60초",busy||used],["party","파티 만들기",busy]
      ];
      $("heroBody").innerHTML='<div class="hero-header"><div class="hero-emblem">'+S.CLASS[p.classId].symbol+'</div><div><h3>'+esc(p.nick)+' <span class="level-tag">Lv. '+num(p.level)+'</span></h3><p>'+esc(p.race)+' · '+esc(S.CLASS[p.classId].name)+' · '+esc(guildName(p))+(p.progress.title?" · "+esc(Q.ACHIEVEMENTS[p.progress.title].title):"")+'</p></div></div><div class="city-stats">'+mini("금화",num(p.gold))+mini("전투력",num(S.power(p)))+mini("던전 완료",num(p.clears))+mini("친구",num(p.friends.length))+'</div>'+
      meter("경험치",p.level===30?100:p.xp,p.level===30?100:S.xpNeeded(p),"#dcbd81")+meter("기력",p.energy,100,"#94b9d6")+
      '<div class="player-meta">'+cityBtn(p.city)+(p.travel?' → '+cityBtn(p.travel.to)+' ('+duration(w,p.travel)+' 남음)':"")+' · '+esc(p.activity)+'</div>'+
      (party?'<div class="party-state">'+esc(party.dungeon)+' · '+phases[party.phase]+' '+party.members.length+'/5 · '+duration(w,party)+' 남음 <button class="text-button" data-social-act="leave">떠나기</button></div>':"")+
      patrolNotice(w,p,true)+battleCard(w,S.battleFor(w,p)||p.lastBattle,p,!!S.battleFor(w,p))+'<div class="hero-actions">'+actions.map(([a,b,d])=>'<button data-social-act="'+a+'" '+(d?"disabled":"")+'>'+b+'</button>').join("")+'</div>'+
      (p.pending?'<div class="activity-timer"><div><strong>'+esc(T.labels[p.pending.act])+' 진행 중</strong><span>'+timer(w,p.pending.endsAt)+' 남음</span></div>'+actButton("cancelActivity","","취소")+'</div>':"")+
      '<div class="hero-actions"><button data-social-tab="relationships">인맥</button><button data-social-tab="guild">길드 공헌</button><button data-social-tab="reputation">세력 평판</button><button data-social-tab="talents">스킬 · 특성</button><button data-social-tab="gear">장비 · 가방 '+p.bag.length+'/40</button><button data-social-tab="craft">전문 기술 '+Object.keys(p.professions).length+'/2</button><button data-social-tab="auction">경매장</button><button data-social-tab="quests">퀘스트 '+Object.keys(p.progress.active).length+'</button><button data-social-tab="collection">수집 '+Object.keys(p.progress.collection).length+'/36</button><button data-social-tab="achievements">업적 '+Q.points(p)+'점</button></div>';
      $("goHero").disabled=busy;$("heroDestination").disabled=busy;
      for(const o of $("heroDestination").options){const f=w.cities[o.value]?.owner;if(!f)continue;const k=A.localPerks(w,p,o.value);o.textContent=E.P[o.value].name+(A.hostile(w,p,o.value)?" · ⚔ 적대":k.travel?" · 이동 -"+k.travel+"분":"");}
    }
    function render(){
      const w=W();if(lastWorld!==w){lastWorld=w;selected=null;page=0;auctionPage=0}
      renderMetrics(w);switchTab(current);
      if(current==="roster")renderRoster(w);else if(current==="relationships")renderRelationships(w);else if(current==="party")renderParties(w);else if(current==="guild")renderGuild(w);else if(current==="reputation")renderReputation(w);else if(current==="gear")renderGear(w);else if(current==="talents")renderTalents(w);else if(current==="craft")renderProfessions(w);else if(current==="quests")renderQuests(w);else if(current==="dungeons")renderDungeons(w);else if(current==="collection")renderCollection(w);else if(current==="achievements")renderAchievements(w);else renderAuction(w);
      renderProfile(w);renderHero(w);renderChat(w)
    }
    function runAction(act,arg){if(["socketGem","applyRune"].includes(act)){const [slot,index]=arg.split("|"),item=S.self(W())?.gear[slot];if((act==="socketGem"?item?.gems?.[Number(index)]:item?.rune)&&!confirm("기존 효과가 사라집니다. 교체할까요?"))return;}if(act==="talentReset"&&!confirm("특성 포인트를 모두 반환하고 초기화할까요?"))return;if(act==="travel"&&A.hostile(W(),S.self(W()),arg)&&!confirm("적대 세력의 지역입니다. 도착 시 경비병과 전투가 시작됩니다. 계속 이동할까요?"))return;if(act==="questAbandon"&&!confirm("퀘스트를 포기하면 진행도가 초기화됩니다. 계속할까요?"))return;if(act==="salvage"&&!confirm("이 장비를 마력 가루로 분해할까요?"))return;if(act==="forget"&&!confirm("전문 기술을 포기하면 숙련도가 초기화됩니다. 계속할까요?"))return;try{sync?.();const msg=S.action(W(),act,arg);toast(msg);changed()}catch(e){toast(e.message)}}
    function send(){try{S.send(W(),$("chatChannel").value,$("chatInput").value);$("chatInput").value="";toast("로컬 채팅 전송 완료");changed()}catch(e){toast(e.message)}}
    option($("vpCity"),"","모든 지역");for(const p of E.CITIES){option($("vpCity"),p.id,p.name);option($("heroCity"),p.id,p.name);option($("heroDestination"),p.id,p.name)}
    for(const r of S.RACES)option($("heroRace"),r,r);
    for(const c of S.CLASSES)option($("heroClass"),c.id,c.name+" · "+S.ROLE[c.role]);
    $("heroCity").value=getCity();$("heroClass").value="blade";
    $("createHero").onclick=()=>{try{sync?.();const nick=$("heroName").value.trim()||"나그네";const p=S.createSelf(W(),nick,$("heroRace").value,$("heroClass").value,$("heroCity").value);selected=p.id;toast("내 모험가 "+p.nick+" 생성 완료");changed()}catch(e){toast(e.message)}};
    $("goHero").onclick=()=>runAction("travel",$("heroDestination").value);
    $("sendChat").onclick=send;$("chatInput").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();send()}};
    for(const id of ["vpSearch","vpRole","vpOnline","vpCity"]){$(id).oninput=()=>{page=0;renderRoster(W());renderProfile(W())};$(id).onchange=$(id).oninput}
    $("vpPrev").onclick=()=>{page--;renderRoster(W())};$("vpNext").onclick=()=>{page++;renderRoster(W())};
    for(const d of Object.values(Q.DUNGEONS))option($("collectionCity"),d.id,d.name);$("collectionStatus").onchange=$("collectionCity").onchange=()=>renderCollection(W());$("achievementStatus").onchange=()=>renderAchievements(W());$("relationshipFilter").onchange=()=>renderRelationships(W());
    for(const [k,v] of Object.entries(I.SLOTS))option($("auctionSlot"),k,v);
    $("auctionSearch").oninput=()=>{auctionPage=0;renderAuction(W())};
    $("listingItem").onchange=()=>listingHint(W(),true);$("listingQty").onchange=()=>listingHint(W(),true);
    $("listingSubmit").onclick=()=>{const [kind,key]=$("listingItem").value.split(":");runAction("list",{kind,key,qty:Number($("listingQty").value),price:Number($("listingPrice").value),minBid:Number($("listingMin").value),duration:Number($("listingDuration").value)||24})};
    $("auctionSlot").onchange=$("auctionOrder").onchange=()=>{auctionPage=0;renderAuction(W())};$("auctionPrev").onclick=()=>{auctionPage--;renderAuction(W())};$("auctionNext").onclick=()=>{auctionPage++;renderAuction(W())};$("chatFilter").onchange=()=>renderChat(W());
    document.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.vp){choosePlayer(b.dataset.vp,true);return}
      if(b.dataset.vpCity){selectCity(b.dataset.vpCity);return}
      if(b.dataset.socialTab){switchTab(b.dataset.socialTab);render();return}
      if(b.dataset.socialOpen){switchTab(b.dataset.socialOpen);navigate("players");return}
      if(b.dataset.listGear||b.dataset.listStack){switchTab("auction");render();$("listingItem").value=b.dataset.listGear?"gear:"+b.dataset.listGear:"stack:"+b.dataset.listStack;listingHint(W(),true);return}
      if(b.dataset.gearSelect&&I.SLOTS[b.dataset.gearSelect]){gearSlot=b.dataset.gearSelect;renderGear(W());return}
      if(b.dataset.socialAct){runAction(b.dataset.socialAct,b.dataset.arg);return}
    });
    return {render,renderWorld,renderCombat,choosePlayer,updateTimers}
  }
  root.FrostSocialUI={createUI};
})(window);
