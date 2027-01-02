// Heroic 128: exact-byte RGBA source + bounded appearance patches.
// The old C64 indexed palette and rig deliberately remain a separate standard.
export const STANDARD = "HEROIC-128.1";
export const W = 192, H = 192, N = W * H, GROUND = [96, 168];
export const SLOTS = ["hair", "skin", "face", "signature"];
export const RACES = ["human", "dwarf", "elf", "orc", "undead"];
export const MODELS = RACES.flatMap(r => ["male", "female"].map(g => r + "-" + g));
const same = (a,b,i) => a[i*4]===b[i*4] && a[i*4+1]===b[i*4+1] && a[i*4+2]===b[i*4+2] && a[i*4+3]===b[i*4+3];
const fail = (condition,message) => { if(!condition) throw Error(message); };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export function hash(data) {
  let h=2166136261;
  for(const v of data) h=Math.imul(h^v,16777619);
  return (h>>>0).toString(16).padStart(8,"0");
}
export function unpack(encoded) {
  fail(typeof encoded==="string" && encoded.length <= N*8,"패치 크기가 잘못되었습니다.");
  const b=bytes(encoded);
  fail(b.length%6===0,"잘못된 패치입니다.");
  const result=[]; let prev=-1;
  for(let p=0;p<b.length;p+=6){
    const i=b[p]|b[p+1]<<8;
    fail(i<N&&i>prev,"패치 좌표가 중복되거나 범위를 벗어났습니다.");
    const rgb=[b[p+2],b[p+3],b[p+4],b[p+5]];
    fail(rgb[3]===0||rgb[3]===255,"알파는 0 또는 255여야 합니다.");
    fail(rgb[3]!==0||rgb.slice(0,3).every(v=>v===0),"투명 픽셀 RGB는 0이어야 합니다.");
    result.push([i,...rgb]);prev=i;
  }
  return result;
}
export function pack(entries) {
  const sorted=entries.slice().sort((a,b)=>a[0]-b[0]),b=[];
  let prev=-1;
  for(const row of sorted){
    const [i,r,g,bl,a]=row;
    fail(row.length===5&&Number.isInteger(i)&&i>prev&&i<N&&[r,g,bl,a].every(v=>Number.isInteger(v)&&v>=0&&v<=255),"잘못된 픽셀 데이터입니다.");
    fail(a===0||a===255,"알파는 0 또는 255여야 합니다.");
    fail(a!==0||!(r||g||bl),"투명 픽셀 RGB는 0이어야 합니다.");
    b.push(i&255,i>>8,r,g,bl,a);prev=i;
  }
  let s=""; for(let i=0;i<b.length;i+=8192) s+=String.fromCharCode(...b.slice(i,i+8192));
  return btoa(s);
}
export function apply(data, entries) {
  const out=new Uint8ClampedArray(data);
  for(const [i,r,g,b,a] of entries) out.set([r,g,b,a],i*4);
  return out;
}
export function difference(a,b) {
  fail(a.length===N*4&&b.length===N*4,"192×192 RGBA가 필요합니다.");
  const out=[];
  for(let i=0;i<N;i++) if(!same(a,b,i)) out.push([i,...b.slice(i*4,i*4+4)]);
  return out;
}
export function decodeMask(runs) {
  fail(Array.isArray(runs)&&runs.length%2===0,"마스크 형식 오류");
  const m=new Uint8Array(N); let end=0;
  for(let i=0;i<runs.length;i+=2){
    const [start,len]=runs.slice(i,i+2);
    fail(Number.isInteger(start)&&Number.isInteger(len)&&start>=end&&len>0&&start+len<=N,"마스크 좌표 오류");
    m.fill(1,start,start+len); end=start+len;
  }
  return m;
}
export function bounds(data) {
  let x=W,y=H,r=-1,b=-1;
  for(let i=0;i<N;i++)if(data[i*4+3]){let xx=i%W,yy=i/W|0;x=Math.min(x,xx);y=Math.min(y,yy);r=Math.max(r,xx);b=Math.max(b,yy)}
  return {x,y,right:r,bottom:b,width:r-x+1,height:b-y+1};
}
export function components(data) {
  const visited=new Uint8Array(N);let count=0;
  for(let i=0;i<N;i++){
    if(visited[i]||!data[i*4+3])continue;
    count++;const q=[i];visited[i]=1;
    for(let k=0;k<q.length;k++){let p=q[k],x=p%W,y=p/W|0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        let xx=x+dx,yy=y+dy,j=yy*W+xx;
        if(xx>=0&&xx<W&&yy>=0&&yy<H&&!visited[j]&&data[j*4+3]){q.push(j);visited[j]=1}
      }
    }
  }
  return count;
}
export function openPack(raw) {
  fail(raw.schema===STANDARD&&JSON.stringify(raw.frame)===JSON.stringify([W,H])&&JSON.stringify(raw.pivot)===JSON.stringify(GROUND)&&raw.direction==="se","다른 아트 규격입니다.");
  const models={};
  for(const id of MODELS){
    const m=raw.models?.[id];fail(m&&Array.isArray(m.deltas)&&m.deltas.length===16&&m.sampleHashes.length===16,"원화 데이터가 누락되었습니다: "+id);
    const base=apply(new Uint8ClampedArray(N*4),unpack(m.base)),skin=apply(base,unpack(m.skin));
    fail(hash(base)===m.baseHash&&bounds(base).height===m.height&&bounds(base).bottom===167&&components(base)===1,"원본 원화 해시/규격 불일치: "+id);
    const masks=Object.fromEntries(Object.entries(m.masks).map(([k,r])=>[k,decodeMask(r)]));
    const deltas=m.deltas.map(unpack);
    models[id]={...m,id,base,skin,masks,deltas};
  }
  return {standard:STANDARD,models};
}
export function sample(model,bits) {
  fail(Number.isInteger(bits)&&bits>=0&&bits<16,"지원하지 않는 샘플 조합");
  return apply(bits&2?model.skin:model.base,model.deltas[bits]);
}
export function maskFor(model,slots) {
  return slots.reduce((out,k)=>{fail(SLOTS.includes(k),"알 수 없는 슬롯");for(let i=0;i<N;i++)out[i]|=model.masks[k][i];return out},new Uint8Array(N));
}
// A candidate must preserve the immutable reference except approved masks. Every
// opacity change is confined to scalp hair above the neck lock; texture colors
// may change on long hair/beards that overlap the torso.
export function validate(model,data,slots) {
  const errors=[], mask=maskFor(model,slots);
  if(data.length!==N*4)return {ok:false,errors:["192×192 RGBA가 필요합니다."],changed:0,alphaChanged:0,outside:0,parts:0,ground:-1,neckChanged:0};
  let changed=0,alphaChanged=0,outside=0,neckChanged=0,badAlpha=0;
  for(let i=0;i<N;i++){
    const o=i*4,alpha=data[o+3];
    if((alpha!==0&&alpha!==255)||(alpha===0&&(data[o]||data[o+1]||data[o+2])))badAlpha++;
    if(same(model.base,data,i))continue;
    changed++;if(!mask[i])outside++;
    if(model.base[o+3]!==alpha){alphaChanged++;if(!slots.includes("hair")||!model.masks.hair[i]||Math.floor(i/W)>=model.neckLockRow)neckChanged++}
  }
  const b=bounds(data),parts=components(data);
  if(outside)errors.push("보호 영역 변경 "+outside+"px");
  if(neckChanged)errors.push("목/신체 또는 비헤어 알파 변경 "+neckChanged+"px");
  if(badAlpha)errors.push("이진 알파 위반 "+badAlpha+"px");
  if(b.bottom!==GROUND[1]-1)errors.push("지면 피벗 위치 불일치");
  if(parts!==1)errors.push("스프라이트 연결 성분 "+parts+"개");
  return {ok:!errors.length,errors,changed,alphaChanged,outside,parts,ground:b.bottom+1,neckChanged};
}
export function canEdit(model,slot,i,oldAlpha,newAlpha) {
  if(!SLOTS.includes(slot)||!Number.isInteger(i)||i<0||i>=N||!model.masks[slot][i])return false;
  return oldAlpha===newAlpha||(slot==="hair"&&Math.floor(i/W)<model.neckLockRow);
}
export function slotBasis(model,slot,basis) {
  fail(SLOTS.includes(slot)&&["original","sample"].includes(basis),"잘못된 옵션 기준");
  return sample(model,basis==="sample"?1<<SLOTS.indexOf(slot):0);
}
// User-created options contain an *absolute pixel override* relative to a chosen
// standalone slot basis. A zero-alpha patch deletes that pixel, not alpha blends.
export function makeVariant(model,slot,basis,id,name,candidate) {
  fail(typeof id==="string"&&/^[a-z0-9_-]{1,64}$/.test(id)&&typeof name==="string"&&name.trim().length>0&&name.length<=60,"옵션 이름 또는 ID 오류");
  const base=slotBasis(model,slot,basis),changes=difference(base,candidate);
  for(const [i,r,g,b,a] of changes)fail(canEdit(model,slot,i,base[i*4+3],a),"수정 허용 영역을 벗어났습니다: "+i%W+","+Math.floor(i/W));
  const report=validate(model,candidate,[slot]);fail(report.ok,report.errors.join(" / "));
  return {id,name:name.trim(),slot,basis,patch:pack(changes)};
}
export function emptyProject() {
  return {schema:STANDARD,selectedModel:"human-male",models:Object.fromEntries(MODELS.map(id=>[id,{selections:Object.fromEntries(SLOTS.map(k=>[k,"original"])),variants:[]}]))};
}
export function render(model,state) {
  const entries=new Map(state.variants.map(v=>[v.id,v]));let bits=0;
  const custom=[];
  for(let j=0;j<SLOTS.length;j++){
    const k=SLOTS[j],choice=state.selections[k];
    if(choice==="sample")bits|=1<<j;
    else if(choice!=="original"){const v=entries.get(choice);fail(v&&v.slot===k,"옵션 ID 또는 슬롯 불일치");if(v.basis==="sample")bits|=1<<j;custom.push(v)}
  }
  let data=sample(model,bits);
  // Custom overrides are authored on a single slot, then composed in the stable
  // skin → hair → face → species order; combined state must be validated again.
  custom.sort((a,b)=>["skin","hair","face","signature"].indexOf(a.slot)-["skin","hair","face","signature"].indexOf(b.slot));
  for(const v of custom)data=apply(data,unpack(v.patch));
  return {data,bits,report:validate(model,data,SLOTS.filter(k=>state.selections[k]!=="original"))};
}
export function importProject(raw,packData) {
  fail(raw?.schema===STANDARD&&MODELS.includes(raw.selectedModel)&&raw.models&&typeof raw.models==="object","Heroic 128 프로젝트가 아닙니다.");
  const project=emptyProject();project.selectedModel=raw.selectedModel;
  for(const id of MODELS){
    const m=packData.models[id],r=raw.models[id];fail(r&&r.selections&&Array.isArray(r.variants)&&r.variants.length<=100,"모델 옵션 데이터 오류: "+id);
    fail(raw.baseHashes?.[id]===m.baseHash,"기준 원화가 다른 프로젝트입니다: "+id);
    const seen=new Set(),variants=[];
    for(const v of r.variants){fail(v&&typeof v.id==="string"&&!seen.has(v.id)&&!["original","sample"].includes(v.id),"옵션 ID 중복");
      const basis=slotBasis(m,v.slot,v.basis),patch=unpack(v.patch);
      for(const [i,r,g,b,a] of patch)fail(canEdit(m,v.slot,i,basis[i*4+3],a),"프로젝트가 보호 영역을 변경합니다.");
      const valid=makeVariant(m,v.slot,v.basis,v.id,v.name,apply(basis,patch));seen.add(v.id);variants.push(valid)}
    const selections={};
    for(const k of SLOTS){const s=r.selections[k];fail(["original","sample"].includes(s)||variants.some(v=>v.slot===k&&v.id===s),"잘못된 선택 상태");selections[k]=s}
    project.models[id]={selections,variants};
    const report=render(m,project.models[id]).report;fail(report.ok,report.errors.join(" / "));
  }
  return project;
}
export function serializeProject(project,packData) {
  return {...project,baseHashes:Object.fromEntries(MODELS.map(id=>[id,packData.models[id].baseHash]))};
}
// Local skin-tone generation retains the original pixel geometry and material mask.
export function tone(model,base,multipliers) {
  fail(multipliers.length===3&&multipliers.every(v=>Number.isFinite(v)&&v>=.35&&v<=1.75),"피부 색상 범위를 벗어났습니다.");
  const out=new Uint8ClampedArray(base);
  for(let i=0;i<N;i++)if(model.masks.skin[i]&&out[i*4+3])for(let k=0;k<3;k++)out[i*4+k]=Math.max(0,Math.min(255,Math.round(base[i*4+k]*multipliers[k])));
  return out;
}
export function palette(data) {
  const counts=new Map();for(let i=0;i<N;i++)if(data[i*4+3]){
    const s="#"+Array.from(data.slice(i*4,i*4+3),v=>v.toString(16).padStart(2,"0")).join("");
    counts.set(s,(counts.get(s)||0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,24).map(([s])=>s);
}
