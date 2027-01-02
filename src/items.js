/* Persistent personal inventories, professions and a local double-entry auction market. */
(function(root){
"use strict";
const T=typeof module!=="undefined"&&module.exports?require("./clock"):root.FrostClock;
const Q=typeof module!=="undefined"&&module.exports?require("./progression"):root.FrostProgress;
const EQ=typeof module!=="undefined"&&module.exports?require("./equipment"):root.FrostEquipment;
const Rel=typeof module!=="undefined"&&module.exports?require("./relationships"):root.FrostRelationships;
const SLOTS={weapon:"주무기",offhand:"보조무기",head:"머리",shoulders:"어깨",armor:"가슴",hands:"손",waist:"허리",legs:"다리",feet:"발",neck:"목",ring1:"반지 1",ring2:"반지 2",charm:"장신구"};
const QUALITY=["일반","고급","정예","희귀","영웅","전설"], TYPES={guardian:"판금",warden:"판금",cleric:"천",druid:"가죽",blade:"가죽",ranger:"사슬",mage:"천",shadow:"천"};
const M={copper:["구리 광석",3],iron:["철 광석",5],frostiron:["서리철 광석",11],herb:["은잎 약초",3],frostherb:["설원 약초",7],hide:["가죽",4],thickhide:["두꺼운 가죽",8],cloth:["아마포",3],frostcloth:["서리 직물",8],gem:["원석",7],essence:["마력 가루",6],crystal:["서리 수정",13],potion:["회복 물약",12],elixir:["전투 비약",22],scroll:["강화 주문서",26],plate:["정련 금속",10]};
for(const [id,d] of Object.entries({...EQ.GEMS,...EQ.ENCHANTS}))M[id]=[d.name,d.price];
const PROF={mining:["채광",1],herbalism:["약초 채집",1],skinning:["무두질",1],smith:["대장기술",0],leather:["가죽세공",0],tailor:["재봉",0],alchemy:["연금술",0],jewel:["보석세공",0],enchant:["마법부여",0],engineering:["기계공학",0]};
const recipes=[];
function R(prof,skill,name,inputs,out){recipes.push({id:"r"+(recipes.length+1),prof,skill,name,inputs,out})}
R("smith",1,"구리 장검",{copper:3},{slot:"weapon",type:"근접"});
R("smith",1,"판금 흉갑",{copper:4},{slot:"armor",type:"판금"});
R("smith",20,"정련 금속",{iron:2,copper:1},{material:"plate",qty:2});
R("smith",35,"철벽 방패",{plate:3,iron:2},{slot:"offhand",type:"방어"});
R("smith",60,"서리철 투구",{frostiron:4,plate:2},{slot:"head",type:"판금"});
R("leather",1,"가죽 장갑",{hide:3},{slot:"hands",type:"가죽"});
R("leather",20,"사슬 신발",{hide:2,iron:2},{slot:"feet",type:"사슬"});
R("leather",40,"추적자의 어깨갑옷",{thickhide:3,hide:2},{slot:"shoulders",type:"가죽"});
R("leather",60,"서리 사슬 다리보호구",{thickhide:4,frostiron:2},{slot:"legs",type:"사슬"});
R("tailor",1,"아마포 로브",{cloth:4},{slot:"armor",type:"천"});
R("tailor",20,"마력 모자",{cloth:3,essence:1},{slot:"head",type:"천"});
R("tailor",55,"설원 허리띠",{frostcloth:3,essence:2},{slot:"waist",type:"천"});
R("alchemy",1,"회복 물약",{herb:2},{material:"potion",qty:2});
R("alchemy",35,"전투 비약",{frostherb:2,herb:2},{material:"elixir",qty:2});
R("jewel",1,"구리 반지",{copper:2,gem:1},{slot:"ring1",type:"공용"});
R("jewel",25,"은빛 쌍반지",{iron:2,gem:2},{slot:"ring2",type:"공용"});
R("jewel",55,"서리 수정 목걸이",{crystal:2,gem:2},{slot:"neck",type:"공용"});
R("enchant",1,"기초 강화 주문서",{essence:2,cloth:1},{material:"scroll",qty:1});
R("enchant",40,"정령 부적",{essence:4,crystal:1},{slot:"charm",type:"공용"});
R("engineering",1,"구리 조준경",{copper:3,gem:1},{slot:"charm",type:"공용"});
R("engineering",25,"기계식 장궁",{plate:2,hide:2},{slot:"weapon",type:"원거리"});
R("engineering",55,"마력 집속기",{crystal:2,plate:2},{slot:"offhand",type:"마법"});
for(const [id,d] of Object.entries(EQ.GEMS))R("jewel",d.skill,d.name,d.inputs,{material:id,qty:1});
for(const [id,d] of Object.entries(EQ.ENCHANTS))R("enchant",d.skill,d.name,d.inputs,{material:id,qty:1});
const REC=Object.fromEntries(recipes.map(r=>[r.id,r])), combos=[["mining","smith"],["herbalism","alchemy"],["skinning","leather"],["tailor","enchant"],["mining","jewel"],["mining","engineering"],["skinning","herbalism"]];
const armor=new Set(["head","shoulders","armor","hands","waist","legs","feet"]);
const spell=p=>["cleric","druid","mage","shadow"].includes(p.classId);
const round=n=>Math.round(n*100)/100;
const fee=n=>round(n*.05);
const get=(w,id)=>w.social.players.find(p=>p.id===id);
const log=(w,p,t)=>{p.history.unshift({day:w.day,text:t});p.history=p.history.slice(0,18)};
function rand(w,n){let x=w.social.economy.rng;x^=x<<13;x^=x>>>17;x^=x<<5;w.social.economy.rng=x>>>0||1;return Math.floor((x>>>0)/4294967296*n)}
function init(w){w.social.economy={rng:(w.social.rng^0x9e3779b9)>>>0||1,seq:0,history:[],stats:{crafted:0,gathered:0,materialSales:0,gearSales:0,fees:0,bids:0}}}
function typeFor(p,slot){return armor.has(slot)?TYPES[p.classId]:slot==="weapon"?(spell(p)?"마법":p.classId==="ranger"?"원거리":"근접"):slot==="offhand"?(spell(p)?"마법":["guardian","warden"].includes(p.classId)?"방어":"공용"):"공용"}
function statsFor(power,type,slot){return {attack:["근접","원거리","판금","사슬","가죽","공용"].includes(type)?Math.ceil(power*.55):0,magic:["마법","천","가죽","공용"].includes(type)?Math.ceil(power*.55):0,stamina:Math.ceil(power*.36),defense:armor.has(slot)||type==="방어"?Math.ceil(power*.65):Math.ceil(power*.12),crit:Math.floor(power*.12)}}
function make(w,p,slot,level,rank,source="전리품",custom={}){
 const type=custom.type||typeFor(p,slot),power=custom.power??Math.max(2,Math.min(95,Math.floor(level*1.15+rank*5+2+rand(w,4))));
 const uid="i"+(++w.social.economy.seq),stats=statsFor(power,type,slot);
 if(rank>=3){const extra=["haste","spirit","penetration"];const k=extra[Number(uid.slice(1))%3];stats[k]=Math.ceil(power*.16);if(rank>=5)stats[extra[(Number(uid.slice(1))+1)%3]]=Math.ceil(power*.08)}
 return {uid,slot,type,rank,power,label:custom.label||QUALITY[rank]+" "+SLOTS[slot],level:Math.max(1,Math.min(30,custom.level??level-2)),ilvl:level+rank*3,stats,source,maker:custom.maker||null,enchant:0};
}
function enrich(w,p,i){return make(w,p,i.slot,p.level,i.rank,"기존 장비",{power:i.power,label:i.label,type:typeFor(p,i.slot),level:1})}
function initPlayer(w,p,index,legacy=false){
 p.professions={};p.materials={};p.mail=[];p.buffs={elixirUntil:0};p.crafted=0;
 for(const k of Object.keys(SLOTS))p.gear[k]=p.gear[k]?enrich(w,p,p.gear[k]):make(w,p,k,Math.max(1,p.level-2),Math.min(3,Math.floor(p.level/7)),"기본 장비");
 p.bag=p.bag.map(i=>enrich(w,p,i));
 if(p.id!=="self"){for(const k of combos[index%combos.length])p.professions[k]=1+rand(w,16);for(const k of [ "copper","herb","hide","cloth","gem","essence","iron"])p.materials[k]=1+rand(w,5)}
}
function migrate(w){init(w);w.social.players.forEach((p,i)=>initPlayer(w,p,i,true));for(const l of w.social.listings){l.kind="gear";l.item=enrich(w,get(w,l.seller),l.item);l.qty=1;l.minBid=Math.max(1,Math.floor(l.price*.75));l.bid=null;l.created=w.day;l.city=get(w,l.seller).city}w.social.version=2}
const qty=(p,k)=>p.materials[k]||0;
function add(p,k,n){const v=qty(p,k)+n;if(v<0||!M[k]||!Number.isSafeInteger(v))throw Error("재료 수량 오류");p.materials[k]=v;if(!v)delete p.materials[k]}
const compatible=(p,i)=>p.level>=i.level&&(i.type==="공용"||i.type===TYPES[p.classId]||(!armor.has(i.slot)&&(i.type===typeFor(p,i.slot)||i.type==="방어"&&["guardian","warden"].includes(p.classId))));
const power=p=>Math.round(Object.values(p.gear).reduce((a,i)=>a+(i?i.power+i.enchant*2:0),0)/13*3);
const totalStats=EQ.totalStats;
function combat(p,w){const s=totalStats(p);return power(p)+Math.round((spell(p)?s.magic:s.attack)/40)+((w.clock?p.buffs.elixirUntilAt>w.clock.now:p.buffs.elixirUntil>=w.day)?8:0)}
const capacity=p=>p.bag.length<40||p.mail.length<160;
const reserved=(w,p)=>w.social.listings.filter(l=>l.kind==="gear"&&(l.seller===p.id||l.bid?.player===p.id)).length;
const canReceive=(w,p)=>p.id!=="self"||p.bag.length+p.mail.length+reserved(w,p)<200;
function receive(w,p,i,auto=true){if(auto&&p.id!=="self"&&compatible(p,i)&&EQ.upgradeDelta(p,i)>0){const old=p.gear[i.slot];p.gear[i.slot]=i;if(old)receive(w,p,old,false);return true}if(p.bag.length<40)p.bag.push(i);else if(p.id==="self"&&p.mail.length<160)p.mail.push(i);else if(p.id!=="self"){if(i.unique||i.raidLoot){const junk=p.bag.findIndex(x=>!x.unique&&!x.raidLoot);const idx=junk>=0?junk:p.bag.findIndex((x,n)=>p.bag.some((y,m)=>n!==m&&x.unique===y.unique));const old=p.bag.splice(idx>=0?idx:0,1)[0];add(p,"essence",1+old.rank);p.bag.push(i)}else add(p,"essence",1)}else return false;return true}
function adventure(w,p,dungeon=false){add(p,rand(w,3)===0?"essence":p.level>=18?"frostcloth":"cloth",1+rand(w,dungeon?5:3));if(dungeon)add(p,rand(w,2)?"gem":"crystal",1+rand(w,2));if(dungeon||rand(w,4)===0){let slot=Object.keys(SLOTS)[rand(w,13)],rank=Math.min(5,Math.floor((p.level+(dungeon?6:0)+rand(w,5))/7));if(canReceive(w,p))receive(w,p,make(w,p,slot,p.level,rank,dungeon?"던전":"필드"));}}
function learn(w,p,k){if(!PROF[k]||p.professions[k]||Object.keys(p.professions).length>=2||p.gold<10)throw Error("전문 기술은 2개까지, 습득 비용은 10금입니다.");p.gold=round(p.gold-10);w.cities[p.city].treasury=round(w.cities[p.city].treasury+10);p.professions[k]=1;log(w,p,PROF[k][0]+" 습득")}
function gather(w,p,k){if(!PROF[k]?.[1]||!p.professions[k])return false;const skill=p.professions[k],north=["frostgate","ironhall","whiteharbor"].includes(p.city),high=skill>=25&&(north||rand(w,3)===0);
 const materials=k==="mining"?(skill>=55&&high?["frostiron","iron","gem"]:skill>=20?["iron","copper","gem"]:["copper","copper","gem"]):k==="herbalism"?[high?"frostherb":"herb","herb"]: [high?"thickhide":"hide","hide"];
 const m=materials[rand(w,materials.length)],n=2+rand(w,4);add(p,m,n);p.professions[k]=Math.min(100,skill+1+rand(w,3));p.gathered+=n;Q.event(w,p,"gather",n);w.social.economy.stats.gathered+=n;p.activity=M[m][0]+" 채집";p.goal="전문 기술 성장";p.energy=Math.max(0,p.energy-9);log(w,p,M[m][0]+" "+n+"개 채집");return true}
const canCraft=(p,r)=>!!r&&p.professions[r.prof]>=r.skill&&Object.entries(r.inputs).every(([k,n])=>qty(p,k)>=n)&&(!r.out.slot||capacity(p)||p.id!=="self");
function craft(w,p,r){if(!canCraft(p,r)||r.out.slot&&!canReceive(w,p))return false;for(const [k,n] of Object.entries(r.inputs))add(p,k,-n);const o=r.out;let rank=Math.min(5,1+Math.floor(r.skill/20)),level=Math.max(3,Math.min(30,3+Math.floor(r.skill*.43)));
 if(o.slot){if(r.skill>=55&&p.professions[r.prof]>=90){rank=5;level=30}receive(w,p,make(w,p,o.slot,level,rank,"제작",{type:o.type,label:r.name,maker:p.nick}));}else add(p,o.material,o.qty);
 p.professions[r.prof]=Math.min(100,p.professions[r.prof]+(p.professions[r.prof]-r.skill<30?3:1));p.crafted++;Q.event(w,p,"craft");w.social.economy.stats.crafted++;p.activity=r.name+" 제작";p.goal="전문 기술 성장";p.energy=Math.max(0,p.energy-6);log(w,p,r.name+" 제작 완료");return true}
const name=l=>l.kind==="gear"?l.item.label:M[l.material][0];
const nextBid=l=>l.bid?round(l.bid.amount+Math.max(1,Math.ceil(l.bid.amount*.05))):l.minBid;
const estimate=(w,k)=>{const h=w.social.economy.history.filter(x=>x.material===k).slice(0,18);return h.length?round(h.reduce((a,x)=>a+x.price/x.qty,0)/h.length):M[k][1]};
const gearPrice=i=>Math.max(4,Math.round(i.power*(1.1+i.rank*.25)*(i.unique?1.45:1)+EQ.enhancementValue(i)*.8));
function list(w,p,kind,key,n,price,minBid,duration=12){
 if(w.social.listings.length>=240||w.social.listings.filter(l=>l.seller===p.id).length>=8||p.travel||!p.online)return false;
 price=Number(price);minBid=Number(minBid);n=Number(n);duration=Number(duration);if(w.clock&&[3,7].includes(duration))duration=24;
 if(!Number.isInteger(price)||price<1||price>100000||!Number.isInteger(minBid)||minBid<1||minBid>price||!(w.clock?[12,24,48]:[3,7,12]).includes(duration))return false;
 let it,idx;if(kind==="gear"){idx=p.bag.findIndex(i=>i.uid===key);if(idx<0||p.bag[idx].raidLoot)return false;it=p.bag[idx];n=1}else if(kind==="stack"){if(!M[key]||!Number.isInteger(n)||n<1||n>100||qty(p,key)<n)return false}else return false;
 if(kind==="gear")p.bag.splice(idx,1);else add(p,key,-n);
 const l={id:"lot"+(++w.social.itemSeq),seller:p.id,kind,qty:n,price,minBid,bid:null,created:w.day,expires:w.day+(w.clock?Math.ceil(duration/24)+1:duration),...(w.clock?{expiresAt:w.clock.now+duration*T.HOUR}:{}),city:p.city,...(kind==="gear"?{item:it}:{material:key})};w.social.listings.push(l);log(w,p,name(l)+" "+n+"개 경매 등록 · "+price+"금");return true
}
function deliver(w,p,l){if(l.kind==="gear")return receive(w,p,l.item);add(p,l.material,l.qty);return true}
function settle(w,l,buyer,amount,escrow=false){
 const seller=get(w,l.seller);if(!seller||!buyer)return false;
 if(!escrow){const credit=l.bid?.player===buyer.id?l.bid.amount:0;if(buyer.gold+credit<amount)return false;if(l.kind==="gear"&&buyer.id==="self"&&l.bid?.player!==buyer.id&&!canReceive(w,buyer))return false;if(l.bid){let prev=get(w,l.bid.player);prev.gold=round(prev.gold+l.bid.amount)}buyer.gold=round(buyer.gold-amount)}
 if(!deliver(w,buyer,l))throw Error("수령함 공간 부족");
 const tax=fee(amount);seller.gold=round(seller.gold+amount-tax);w.cities[l.city].treasury=round(w.cities[l.city].treasury+tax);seller.sales++;buyer.purchases++;Q.event(w,seller,"trade");Q.event(w,buyer,"trade");if(l.kind==="gear")Q.recordItem(w,buyer,l.item);w.social.stats.auctionSales++;w.social.stats.auctionGold=round(w.social.stats.auctionGold+amount);
 const e=w.social.economy;e.stats.fees=round(e.stats.fees+tax);e.stats[l.kind==="gear"?"gearSales":"materialSales"]++;e.history.unshift({day:w.day,kind:l.kind,name:name(l),buyer:buyer.id,seller:seller.id,qty:l.qty,price:amount,material:l.material||null});e.history=e.history.slice(0,240);
 Rel.remember(w,buyer,seller,"trade",name(l));w.social.listings=w.social.listings.filter(x=>x.id!==l.id);log(w,buyer,name(l)+" 구매 · "+amount+"금");log(w,seller,name(l)+" 판매 · "+round(amount-tax)+"금 정산");return true
}
function buy(w,p,id){const l=w.social.listings.find(x=>x.id===id);return !!(l&&l.seller!==p.id&&p.online&&!p.travel&&!T.expiry(w,l)&&settle(w,l,p,l.price))}
function bid(w,p,id){const l=w.social.listings.find(x=>x.id===id);if(!l||l.seller===p.id||l.bid?.player===p.id||!p.online||p.travel||T.expiry(w,l)||w.social.listings.filter(x=>x.bid?.player===p.id).length>=8)return false;const n=nextBid(l);if(n>=l.price||p.gold<n||l.kind==="gear"&&p.id==="self"&&!canReceive(w,p))return false;if(l.bid){const prev=get(w,l.bid.player);prev.gold=round(prev.gold+l.bid.amount);log(w,prev,name(l)+" 상위 입찰 · 예치금 반환");Rel.remember(w,p,prev,"rival",name(l))}p.gold=round(p.gold-n);l.bid={player:p.id,amount:n};w.social.economy.stats.bids++;log(w,p,name(l)+" 입찰 · "+n+"금");return true}
function cancel(w,p,id){const l=w.social.listings.find(x=>x.id===id);if(!l||l.seller!==p.id||l.bid||!deliver(w,p,l))return false;w.social.listings=w.social.listings.filter(x=>x.id!==id);return true}
function expire(w){for(const l of [...w.social.listings])if(T.expiry(w,l)){const p=get(w,l.seller);if(l.bid)settle(w,l,get(w,l.bid.player),l.bid.amount,true);else cancel(w,p,l.id)}}
function enhanceBot(w,p){
 const choices=Object.keys(p.materials).filter(id=>qty(p,id)>0&&(Object.hasOwn(EQ.GEMS,id)||Object.hasOwn(EQ.ENCHANTS,id))).flatMap(id=>EQ.opportunities(p,id).slice(0,1));
 if(!choices.length)return false;const x=choices.sort((a,b)=>b.score-a.score)[0];
 if(x.kind==="gem")EQ.socket(p.gear[x.slot],x.index,x.id);else EQ.rune(p.gear[x.slot],x.id);
 add(p,x.id,-1);log(w,p,M[x.id][0]+" 장비 적용");return true;
}
function botTurn(w,p){enhanceBot(w,p);const merchant=p.style==="채집·거래"||p.temperament==="merchant";if(p.energy<65&&qty(p,"potion")){add(p,"potion",-1);p.energy=Math.min(100,p.energy+30)}if((w.clock?!(p.buffs.elixirUntilAt>w.clock.now):p.buffs.elixirUntil<w.day)&&qty(p,"elixir")){add(p,"elixir",-1);p.buffs.elixirUntil=w.day+3;if(w.clock)p.buffs.elixirUntilAt=w.clock.now+30*T.MINUTE}if(qty(p,"scroll")&&rand(w,4)===0){const it=Object.values(p.gear).filter(i=>i.enchant<5).sort((a,b)=>b.power-a.power)[0];if(it){add(p,"scroll",-1);it.enchant++}}if(rand(w,100)>(merchant?88:44))return false;
 const offers=w.social.listings.filter(l=>l.seller!==p.id&&l.price<p.gold*.55);if(rand(w,9)===0){const consumable=offers.find(l=>l.kind==="stack"&&(["potion","elixir","scroll"].includes(l.material)||EQ.opportunities(p,l.material).length>0)&&qty(p,l.material)<2);if(consumable&&buy(w,p,consumable.id)){p.activity="소모품 경매 구매";return true}}const collectible=offers.find(l=>l.kind==="gear"&&l.item.unique&&!p.progress.collection[l.item.unique]);if(collectible&&rand(w,10)===0&&buy(w,p,collectible.id)){p.activity="고유 수집품 경매 구매";return true}const better=offers.filter(l=>l.kind==="gear"&&compatible(p,l.item)&&EQ.upgradeDelta(p,l.item)>0);if(better.length&&rand(w,4)===0){better.sort((a,b)=>a.price-b.price||Rel.score(w,p,b.seller)-Rel.score(w,p,a.seller)||a.id.localeCompare(b.id));if(rand(w,4)===0&&bid(w,p,better[0].id)){p.activity="장비 경매 입찰";return true}if(buy(w,p,better[0].id)){p.activity="경매장 장비 구입";return true}}
 if(p.bag.length&&rand(w,3)===0){const it=p.bag.find(i=>!i.raidLoot)||p.bag[0],price=gearPrice(it);if(list(w,p,"gear",it.uid,1,price,Math.max(1,Math.floor(price*.72)),7)){p.activity="장비 경매 등록";return true}if(p.bag.length>25){p.bag.splice(p.bag.indexOf(it),1);add(p,"essence",1)}}
 const rs=recipes.filter(r=>p.professions[r.prof]>=r.skill).sort((a,b)=>b.skill-a.skill);
 if(rs.length&&rand(w,3)!==0){const ready=rs.filter(r=>canCraft(p,r));if(ready.length&&rand(w,4)!==0)return craft(w,p,ready[rand(w,Math.min(3,ready.length))]);const r=rs.find(r=>!canCraft(p,r));if(r){const need=Object.keys(r.inputs).filter(k=>qty(p,k)<r.inputs[k]);const supply=offers.filter(l=>l.kind==="stack"&&need.includes(l.material)&&l.price/l.qty<=estimate(w,l.material)*1.8).sort((a,b)=>a.price/a.qty-b.price/b.qty||Rel.score(w,p,b.seller)-Rel.score(w,p,a.seller)||a.id.localeCompare(b.id));if(supply.length){if(rand(w,5)===0&&bid(w,p,supply[0].id)){p.activity="재료 경매 입찰";return true}if(buy(w,p,supply[0].id)){p.activity="제작 재료 구매";return true}}}}
 const needed=new Set(rs.flatMap(r=>Object.keys(r.inputs))), excess=Object.keys(p.materials).filter(k=>qty(p,k)>=(needed.has(k)?10:4));if(excess.length&&rand(w,3)!==0){const k=excess.sort((a,b)=>qty(p,b)-qty(p,a))[0],n=Math.min(8,qty(p,k)-(needed.has(k)?5:1)),price=Math.max(2,Math.round(n*estimate(w,k)*(.85+rand(w,5)*.07)));if(list(w,p,"stack",k,n,price,Math.max(1,Math.floor(price*.75)),7)){p.activity=M[k][0]+" 경매 등록";return true}}
 const g=Object.keys(p.professions).filter(k=>PROF[k][1]);if(g.length)return gather(w,p,g[rand(w,g.length)]);return false
}
function action(w,p,a,arg){
 const ok=(v,msg)=>{if(!v)throw Error(msg);return "완료했습니다."};
 const ready=()=>{if(p.party||p.travel||T.used(w,p)||p.energy<10)throw Error("활동 중이거나 기력이 부족합니다.")};
 if(a==="socketGem"||a==="applyRune"){
  if(T.busy(p))throw Error("이동·전투·활동이 끝난 뒤 장비를 변경하세요.");
  const args=typeof arg==="string"?arg.split("|"):[],slot=args[0],it=Object.hasOwn(SLOTS,slot)?p.gear[slot]:null;
  if(a==="socketGem"){const index=Number(args[1]),id=args[2];if(args.length!==3||!/^\d+$/.test(args[1])||!EQ.canSocket(it,index,id)||!qty(p,id))throw Error("보석, 소켓 또는 보유 수량을 확인하세요.");EQ.socket(it,index,id);add(p,id,-1);return "보석 장착 완료"}
  const id=args[1];if(args.length!==2||!EQ.canRune(it,id)||!qty(p,id))throw Error("마법부여, 장비 조건 또는 보유 수량을 확인하세요.");EQ.rune(it,id);add(p,id,-1);return "마법부여 완료";
 }
 if(a==="equip"){const i=p.bag.findIndex(x=>x.uid===arg);if(i<0||!compatible(p,p.bag[i])||p.party||p.travel)throw Error("장착 조건 또는 현재 활동을 확인하세요.");const it=p.bag.splice(i,1)[0],old=p.gear[it.slot];p.gear[it.slot]=it;if(old)p.bag.push(old);return "장비 장착 완료"}
 if(a==="salvage"){const i=p.bag.findIndex(x=>x.uid===arg);if(i<0)throw Error("분해할 장비를 선택하세요.");const it=p.bag.splice(i,1)[0];add(p,"essence",1+it.rank);return "마력 가루 "+(1+it.rank)+"개 획득"}
 if(a==="learn"){if(p.travel||p.party)throw Error("거점에서 습득하세요.");learn(w,p,arg);return "전문 기술 습득 완료"}
 if(a==="forget"){if(!p.professions[arg])throw Error("습득하지 않은 기술입니다.");delete p.professions[arg];return "전문 기술 초기화 완료"}
 if(a==="gatherProf"){ready();ok(gather(w,p,arg),"채집 기술이 필요합니다.");p.lastActionDay=w.day;return "채집 완료"}
 if(a==="craft"){ready();ok(craft(w,p,REC[arg]),"숙련도·재료·가방을 확인하세요.");p.lastActionDay=w.day;return "제작 완료"}
 if(a==="use"){if(!["potion","elixir"].includes(arg)||!qty(p,arg))throw Error("소모품이 없습니다.");if(arg==="potion"&&p.energy===100||arg==="elixir"&&(w.clock?p.buffs.elixirUntilAt>w.clock.now:p.buffs.elixirUntil>=w.day))throw Error("이미 효과를 받고 있습니다.");add(p,arg,-1);if(arg==="potion")p.energy=Math.min(100,p.energy+30);else p.buffs.elixirUntil=w.day+3;if(w.clock)p.buffs.elixirUntilAt=w.clock.now+30*T.MINUTE;return "소모품 사용 완료"}
 if(a==="enchant"){const it=p.gear[arg];if(!it||it.enchant>=5||!qty(p,"scroll")||p.party||p.travel)throw Error("주문서, 장비 강화 단계 또는 활동을 확인하세요.");add(p,"scroll",-1);it.enchant++;return "장비 강화 완료"}
 if(a==="claim"){if(p.bag.length>=40||!p.mail.length)throw Error("가방 공간 또는 수령할 장비를 확인하세요.");p.bag.push(p.mail.shift());return "수령 완료"}
 if(a==="list"){let x=arg;return ok(list(w,p,x.kind,x.key,x.qty,x.price,x.minBid,x.duration),"등록 조건, 수량, 가격을 확인하세요.")}
 if(a==="sell"){const i=p.bag[Number(arg)];if(!i)throw Error("장비를 선택하세요.");const n=gearPrice(i);return ok(list(w,p,"gear",i.uid,1,n,Math.floor(n*.75),7),"등록 한도 또는 이동 상태를 확인하세요.")}
 if(a==="buy")return ok(buy(w,p,arg),"잔액·등록 상태·수령 공간을 확인하세요.");
 if(a==="bid")return ok(bid(w,p,arg),"입찰 가능 금액 또는 상태를 확인하세요.");
 if(a==="cancel")return ok(cancel(w,p,arg),"입찰이 진행된 상품은 취소할 수 없습니다.");
 return null;
}
function check(w){const s=w.social,e=s.economy,ids=new Set(),finite=n=>Number.isFinite(n)&&n>=0;if(!e||!Number.isSafeInteger(e.seq)||!Number.isInteger(e.rng)||e.rng<1||e.rng>4294967295||!Array.isArray(e.history)||e.history.length>240||Object.values(e.stats||{}).some(n=>!finite(n)))throw Error("경제 저장 오류");
 const item=i=>{if(!i||!SLOTS[i.slot]||!/^i\d+$/.test(i.uid)||ids.has(i.uid)||Number(i.uid.slice(1))>e.seq||!Number.isInteger(i.rank)||i.rank<0||i.rank>5||!finite(i.power)||i.power<2||i.power>95||!Number.isInteger(i.level)||i.level<1||i.level>30||typeof i.label!=="string"||i.label.length>100||!Number.isInteger(i.enchant)||i.enchant<0||i.enchant>5||typeof i.type!=="string"||!i.stats||["attack","magic","stamina","defense","crit"].some(k=>!finite(i.stats[k])))throw Error("장비 데이터 오류");EQ.valid(i);ids.add(i.uid)};
 for(const p of s.players){if(!p.gear||!p.materials||!p.professions||Object.keys(p.professions).length>2||Object.entries(p.professions).some(([k,v])=>!PROF[k]||!Number.isInteger(v)||v<1||v>100)||Object.entries(p.materials).some(([k,v])=>!M[k]||!Number.isSafeInteger(v)||v<0)||!Array.isArray(p.mail)||p.mail.length>160||!p.buffs||!finite(p.buffs.elixirUntil)||!finite(p.crafted)||p.id==="self"&&p.bag.length+p.mail.length+reserved(w,p)>200)throw Error("전문 기술 또는 재료 데이터 오류");for(const k of Object.keys(SLOTS)){const i=p.gear[k];if(i?.slot!==k)throw Error("장비 슬롯 오류");item(i)}for(const i of [...p.bag,...p.mail])item(i)}
 const lots=new Set();for(const l of s.listings){if(!l||typeof l.id!=="string"||lots.has(l.id)||!get(w,l.seller)||!w.cities[l.city]||!Number.isInteger(l.price)||l.price<1||!Number.isInteger(l.minBid)||l.minBid<1||l.minBid>l.price||!Number.isInteger(l.qty)||l.qty<1||l.qty>100||!Number.isInteger(l.expires)||T.expiry(w,l)||l.bid&&(!get(w,l.bid.player)||l.bid.player===l.seller||!finite(l.bid.amount)||l.bid.amount<l.minBid||l.bid.amount>=l.price))throw Error("경매 데이터 오류");lots.add(l.id);if(l.kind==="gear"&&l.qty===1&&!l.item.raidLoot)item(l.item);else if(l.kind!=="stack"||!M[l.material])throw Error("경매 품목 오류")}
}
const api={equipment:EQ,SLOTS,QUALITY,TYPES,M,PROF,recipes,REC,init,initPlayer,migrate,make,qty,add,compatible,canReceive,receive,power,totalStats,combat,adventure,canCraft,craft,gather,learn,fee,estimate,gearPrice,name,nextBid,list,buy,bid,cancel,expire,botTurn,action,check};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FrostItems=api;
})(typeof globalThis!=="undefined"?globalThis:this);
