import * as H from "./core.mjs";
import {zipStore} from "./zip.mjs";
const $=id=>document.getElementById(id);
const ko={human:"인간",dwarf:"드워프",elf:"엘프",orc:"오크",undead:"언데드"};
const slotName={hair:"헤어스타일 · 두피",skin:"피부색",face:"얼굴 디테일",signature:"종족 전용 특징"};
const LS="pixel-forge-heroic-128.1",F=H.W;
let pack,project,draft,tool="brush",undo=[],stroke=null,timer,busy=false;
const model=()=>pack.models[project.selectedModel],state=()=>project.models[project.selectedModel];
const optionTitle=(m,k)=>k==="signature"?m.names[3]:slotName[k];
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
function toast(text){const e=$("toast");e.textContent=text;e.hidden=false;clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,5000)}
function persist(){try{localStorage.setItem(LS,JSON.stringify(H.serializeProject(project,pack)))}catch(e){toast("로컬 저장 실패. 프로젝트 JSON으로 백업하세요.")}}
function rgbaCanvas(data){let c=document.createElement("canvas");c.width=F;c.height=F;let g=c.getContext("2d"),id=g.createImageData(F,F);id.data.set(data);g.putImageData(id,0,0);return c}
function draw(target,data,crop,z=1){
 const [x,y,w,h]=crop;target.width=w*z;target.height=h*z;let g=target.getContext("2d");
 g.imageSmoothingEnabled=false;g.drawImage(rgbaCanvas(data),x,y,w,h,0,0,w*z,h*z);
}
const bodyCrop=[55,16,82,152];
function checkBox(target,report){
 target.replaceChildren();
 for(const [a,b,ok] of [["변경 픽셀",report.changed+"px",true],["보호 영역 변경",report.outside+"px",report.outside===0],["목·신체 알파 변경",report.neckChanged+"px",report.neckChanged===0],["연결 성분",report.parts+"개",report.parts===1],["지면 피벗",report.ground+"px",report.ground===168]]){
  let row=element("div",undefined,"check"),label=element("span",a),value=element("strong",b,ok?"pass":"error");row.append(label,value);target.append(row);
 }
 let status=element("p",report.ok?"자동 규격 검사 통과":"검사 실패 · 저장/출력 불가",report.ok?"pass meta":"error error-msg");status.style.margin="10px 0";target.append(status);
 report.errors.forEach(s=>target.append(element("p",s,"error-msg")));
}
function buildCast(){
 $("cast").replaceChildren();
 for(const id of H.MODELS){
   const m=pack.models[id],btn=element("button"),cv=document.createElement("canvas");btn.dataset.model=id;
   btn.type="button";btn.title=ko[m.race]+" "+(m.bodyType==="male"?"남성형":"여성형");
   draw(cv,m.base,bodyCrop);btn.append(cv,element("strong",ko[m.race]+" "+(m.bodyType==="male"?"남":"여")),element("small",m.height+"px"));
   btn.onclick=()=>{if(draft&&!confirm("저장하지 않은 외형 옵션 편집을 닫을까요?"))return;closeDraft();project.selectedModel=id;persist();refresh()};$("cast").append(btn)
 }
}
function refreshOptions(){
 const m=model(),s=state();$("modelInfo").textContent=ko[m.race]+" · "+(m.bodyType==="male"?"남성형":"여성형")+" · "+m.height+"px · 기준 원화 잠금";
 $("cast").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.model===m.id)));
 $("options").replaceChildren();$("newSlot").replaceChildren();
 H.SLOTS.forEach((k,j)=>{
   const label=element("label",undefined,"field");label.append(element("span",slotName[k]));
   const sel=element("select");sel.dataset.slot=k;
   const opts=[["original","기본 원본"],["sample",m.names[j]],...s.variants.filter(v=>v.slot===k).map(v=>[v.id,v.name])];
   for(const [value,name] of opts){const o=element("option",name);o.value=value;sel.append(o)}
   sel.value=s.selections[k];sel.onchange=()=>{let old=s.selections[k];s.selections[k]=sel.value;const r=H.render(m,s);if(!r.report.ok){s.selections[k]=old;toast(r.report.errors.join(" / "));refreshOptions();return}persist();refreshPreview()};
   label.append(sel);$("options").append(label);
   const o=element("option",slotName[k]+" — "+m.names[j]);o.value=k;$("newSlot").append(o)
 });
 const list=$("variantList");list.replaceChildren();
 for(const v of s.variants){
  const row=element("div",undefined,"item");row.append(element("span",slotName[v.slot]+" · "+v.name));
  const edit=element("button","수정"),del=element("button","삭제");
  edit.onclick=()=>{if(draft&&!confirm("현재 편집을 닫을까요?"))return;openDraft(v.slot,v.basis,v)};
  del.onclick=()=>{if(!confirm(v.name+" 옵션을 삭제할까요?"))return;if(draft?.id===v.id)closeDraft();s.variants=s.variants.filter(x=>x.id!==v.id);if(s.selections[v.slot]===v.id)s.selections[v.slot]="original";persist();refresh()};
  row.append(edit,del);list.append(row);
 }
}
function refreshPreview(){
 const m=model(),r=H.render(m,state()),z=Number($("zoom").value),hz=innerWidth<720?4:6;
 for(const [prefix,data] of [["original",m.base],["current",r.data]]){
  draw($(prefix),data,bodyCrop,z);draw($(prefix+"Head"),data,m.crop,hz);draw($(prefix+"Native"),data,bodyCrop,1)
 }
 checkBox($("checks"),r.report);$("exportPng").disabled=!r.report.ok;
}
function refresh(){refreshOptions();refreshPreview()}
function selectAll(value){const s=state(),old={...s.selections};for(const k of H.SLOTS)s.selections[k]=value;
 const r=H.render(model(),s);if(!r.report.ok){s.selections=old;toast(r.report.errors.join(" / "));return}persist();refresh()
}
function editCrop(m,k){
  const mask=m.masks[k];let x=F,y=F,right=-1,bottom=-1;for(let i=0;i<H.N;i++)if(mask[i]){x=Math.min(x,i%F);right=Math.max(right,i%F);y=Math.min(y,i/F|0);bottom=Math.max(bottom,i/F|0)}
  if(k==="skin")return bodyCrop;
  let [cx,cy,cw,ch]=m.crop;
  x=Math.max(0,Math.min(x-3,cx));y=Math.max(0,Math.min(y-3,cy));right=Math.min(F-1,Math.max(right+3,cx+cw-1));bottom=Math.min(F-1,Math.max(bottom+3,cy+ch-1));return [x,y,right-x+1,bottom-y+1]
}
function openDraft(slot,basis,v){
  const m=model(),base=H.slotBasis(m,slot,basis),data=v?H.apply(base,H.unpack(v.patch)):base.slice();
  draft={modelId:m.id,slot,basis,base,data,id:v?.id||null,crop:editCrop(m,slot)};undo=[];tool="brush";stroke=null;
  $("draftName").value=v?.name||"";
  $("draftTitle").textContent=slotName[slot]+" 파츠 제작";$("draftInfo").textContent=ko[m.race]+" · "+(m.bodyType==="male"?"남성형":"여성형")+" · "+(basis==="sample"?"샘플 기준":"원본 기준")+" · 수정 마스크 고정";
  $("tone").hidden=slot!=="skin";$("author").hidden=false;$("editZoom").value=slot==="skin"?"3":"8";
  $("swatches").replaceChildren();for(const color of H.palette(data)){const b=element("button");b.title=color;b.style.background=color;b.onclick=()=>{$("color").value=color;tool="brush";refreshTool()};$("swatches").append(b)}
  $("toneSliders").replaceChildren();for(const c of ["R","G","B"]){const row=element("label",undefined,"tone-row"),input=element("input"),v=element("span","100%");input.type="range";input.min="35";input.max="175";input.value="100";input.dataset.channel=c;input.oninput=()=>v.textContent=input.value+"%";row.append(element("span",c),input,v);$("toneSliders").append(row)}
  refreshTool();drawDraft();$("author").scrollIntoView({behavior:"smooth",block:"start"});
}
function closeDraft(){draft=null;stroke=null;undo=[];$("author").hidden=true}
function refreshTool(){
 $("tools").querySelectorAll("button").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.tool===tool));b.disabled=b.dataset.tool==="erase"&&draft?.slot!=="hair"});
}
function drawDraft(){
 if(!draft)return;const m=model(),[x,y,w,h]=draft.crop,z=Number($("editZoom").value),cv=$("editCanvas");
 draw(cv,draft.data,draft.crop,z);let g=cv.getContext("2d");
 if($("showMask").checked){g.fillStyle="rgba(162,212,129,.28)";for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(m.masks[draft.slot][(y+yy)*F+x+xx])g.fillRect(xx*z,yy*z,z,z)}
 if($("showGrid").checked&&z>=5){g.strokeStyle="rgba(225,235,225,.24)";g.lineWidth=1;g.beginPath();for(let xx=1;xx<w;xx++){g.moveTo(xx*z+.5,0);g.lineTo(xx*z+.5,h*z)}for(let yy=1;yy<h;yy++){g.moveTo(0,yy*z+.5);g.lineTo(w*z,yy*z+.5)}g.stroke()}
 const report=H.validate(m,draft.data,[draft.slot]);checkBox($("draftChecks"),report);
 $("saveVariant").disabled=!report.ok;$("undo").disabled=undo.length===0;
}
function saveUndo(){if(!draft)return;undo.push(draft.data.slice());if(undo.length>24)undo.shift()}
function point(e){const r=$("editCanvas").getBoundingClientRect(),[x,y,w,h]=draft.crop,xx=Math.floor((e.clientX-r.left)/r.width*w),yy=Math.floor((e.clientY-r.top)/r.height*h);return xx>=0&&xx<w&&yy>=0&&yy<h?[x+xx,y+yy]:null}
function paintPoint(x,y){
 const m=model(),i=y*F+x,o=i*4,a=draft.data[o+3];$("pixelInfo").textContent="x "+x+" · y "+y+(m.masks[draft.slot][i]?" · 수정 가능":" · 보호 영역");
 if(tool==="sample"){if(a)$("color").value="#"+[...draft.data.slice(o,o+3)].map(v=>v.toString(16).padStart(2,"0")).join("");return}
 const rgb=tool==="restore"?[...draft.base.slice(o,o+4)]:tool==="erase"?[0,0,0,0]:[...Array.from($("color").value.slice(1).match(/../g),v=>parseInt(v,16)),255];
 if(H.canEdit(m,draft.slot,i,a,rgb[3])&&H.canEdit(m,draft.slot,i,draft.base[o+3],rgb[3]))draft.data.set(rgb,o);
}
function paintLine(a,b){let [x,y]=a,[tx,ty]=b,dx=Math.abs(tx-x),sx=x<tx?1:-1,dy=-Math.abs(ty-y),sy=y<ty?1:-1,e=dx+dy;for(;;){paintPoint(x,y);if(x===tx&&y===ty)break;let f=2*e;if(f>=dy){e+=dy;x+=sx}if(f<=dx){e+=dx;y+=sy}}}
function chooseFile(input){input.value="";input.click()}
async function readPng(file){
 if(!file||file.type!=="image/png"&& !file.name.toLowerCase().endsWith(".png"))throw Error("PNG 파일만 가져올 수 있습니다.");
 if(file.size>5_000_000)throw Error("PNG 파일이 너무 큽니다.");
 // PNG IHDR bounds preflight prevents very large allocations.
 const bytes=new Uint8Array(await file.slice(0,24).arrayBuffer());if(bytes.length<24||bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71)throw Error("PNG 파일 형식 오류");
 const dv=new DataView(bytes.buffer);if(dv.getUint32(16)!==F||dv.getUint32(20)!==F)throw Error("192×192 PNG만 가져올 수 있습니다.");
 const bitmap=await createImageBitmap(file,{premultiplyAlpha:"none",colorSpaceConversion:"none"});
 try{if(bitmap.width!==F||bitmap.height!==F)throw Error("192×192 PNG만 가져올 수 있습니다.");const c=document.createElement("canvas");c.width=F;c.height=F;const g=c.getContext("2d");g.drawImage(bitmap,0,0);return g.getImageData(0,0,F,F).data}finally{bitmap.close()}
}
function download(name,blob){const a=element("a");a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
const asJSON=x=>JSON.stringify(x,null,2);
const pngBlob=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("PNG 인코딩 실패")),"image/png"));
async function writeZIP(){
 if(busy||!pack)return;busy=true;$("exportPack").disabled=true;
 try{
  const files={},frames=[],reports={};const atlas=document.createElement("canvas");atlas.width=5*F;atlas.height=2*F;const g=atlas.getContext("2d");
  // Use a snapshot so mouse selections during asynchronous PNG encoding cannot
  // create mismatched atlas/metadata.
  const snapshot=H.importProject(H.serializeProject(project,pack),pack);
  for(let n=0;n<H.MODELS.length;n++){
    const id=H.MODELS[n],m=pack.models[id],s=snapshot.models[id],r=H.render(m,s);if(!r.report.ok)throw Error(id+": "+r.report.errors.join(" / "));
    const x=(n>>1)*F,y=(n%2)*F,sprite=rgbaCanvas(r.data);g.drawImage(sprite,x,y);
    files["sprites/"+id+"-se.png"]=await (await pngBlob(sprite)).arrayBuffer();
    files["masters/"+id+"-se.png"]=await (await pngBlob(rgbaCanvas(m.base))).arrayBuffer();
    const maskFiles={};
    for(const k of H.SLOTS){
      const d=new Uint8ClampedArray(H.N*4);for(let i=0;i<H.N;i++)if(m.masks[k][i])d.set([255,255,255,255],i*4);
      const name="masks/"+id+"/"+k+".png";files[name]=await (await pngBlob(rgbaCanvas(d))).arrayBuffer();maskFiles[k]=name;
    }
    frames.push({id,race:m.race,bodyType:m.bodyType,rect:[x,y,F,F],pivot:H.GROUND,baseHeight:m.height,visibleBounds:H.bounds(r.data),direction:"se",baseHash:m.baseHash,outputHash:H.hash(r.data),selections:s.selections,maskFiles,file:"sprites/"+id+"-se.png"});
    reports[id]=r.report;
  }
  files["atlas.png"]=await (await pngBlob(atlas)).arrayBuffer();
  files["atlas.json"]=asJSON({standard:H.STANDARD,frame:[F,F],pivot:H.GROUND,referenceHeight:128,direction:"se",status:"draft",frames});
  files["standard.json"]=asJSON({standard:H.STANDARD,frame:[F,F],pivot:H.GROUND,view:"SE 3/4",referenceHeight:128,color:"RGBA truecolor",alpha:"binary",slots:H.SLOTS,geometry:"master locked; scalp silhouette only; no animation or equipment compatibility"});
  files["project.json"]=asJSON(H.serializeProject(snapshot,pack));files["review.json"]=asJSON({status:"draft",scope:"static SE only",reports});
  download("heroic-128-assets.zip",zipStore(files));toast("10종 원화·선택 외형·마스크·아틀라스 ZIP 출력 완료");
 }catch(e){toast("출력 실패: "+e.message)}finally{busy=false;$("exportPack").disabled=false}
}
function bind(){
 $("resetOptions").onclick=()=>selectAll("original");$("allSamples").onclick=()=>selectAll("sample");$("zoom").onchange=refreshPreview;
 $("newOption").onclick=()=>{if(draft&&!confirm("현재 편집을 닫을까요?"))return;openDraft($("newSlot").value,$("newBasis").value)};
 $("cancelDraft").onclick=()=>{if(confirm("저장하지 않은 편집을 닫을까요?"))closeDraft()};
 $("tools").querySelectorAll("button").forEach(b=>b.onclick=()=>{tool=b.dataset.tool;refreshTool()});
 for(const k of ["editZoom","showMask","showGrid"])$(k).onchange=drawDraft;
 const cv=$("editCanvas");
 cv.onpointerdown=e=>{if(!draft||e.button!==0&&e.pointerType==="mouse")return;const xy=point(e);if(!xy)return;if(tool!=="sample")saveUndo();stroke=xy;cv.setPointerCapture(e.pointerId);paintPoint(...xy);drawDraft()};
 cv.onpointermove=e=>{if(!draft)return;const xy=point(e);if(!xy)return;const [x,y]=xy;$("pixelInfo").textContent="x "+x+" · y "+y+(model().masks[draft.slot][y*F+x]?" · 수정 가능":" · 보호 영역");if(!stroke||tool==="sample")return;paintLine(stroke,xy);stroke=xy;drawDraft()};
 cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=()=>{stroke=null};
 $("undo").onclick=()=>{if(draft&&undo.length){draft.data=undo.pop();drawDraft()}};
 $("resetDraft").onclick=()=>{if(draft){saveUndo();draft.data=draft.base.slice();drawDraft()}};
 $("applyTone").onclick=()=>{if(draft?.slot==="skin"){saveUndo();draft.data=H.tone(model(),draft.base,[...$("toneSliders").querySelectorAll("input")].map(i=>+i.value/100));drawDraft()}};
 $("importPng").onclick=()=>chooseFile($("pngFile"));
 $("pngFile").onchange=async e=>{const d=draft;if(!d)return;try{const data=await readPng(e.target.files[0]);if(draft!==d)return;H.makeVariant(model(),d.slot,d.basis,"imported","PNG 검사",data);saveUndo();d.data=data;drawDraft();toast("PNG 검수 통과")}catch(e){toast("가져오기 거부: "+e.message)}};
 $("saveVariant").onclick=()=>{
  if(!draft)return;const s=state(),m=model(),vId=draft.id||("v-"+globalThis.crypto.randomUUID().replace(/-/g,""));
  try{if(!draft.id&&s.variants.length>=100)throw Error("모델당 사용자 옵션은 100개까지 저장할 수 있습니다.");
   const v=H.makeVariant(m,draft.slot,draft.basis,vId,$("draftName").value,draft.data);const candidate={selections:{...s.selections,[v.slot]:v.id},variants:[...s.variants.filter(q=>q.id!==v.id),v]};
   const report=H.render(m,candidate).report;if(!report.ok)throw Error("현재 조합 검사 실패: "+report.errors.join(" / "));
   project.models[m.id]=candidate;persist();closeDraft();refresh();toast("외형 옵션 저장 완료")
  }catch(e){toast(e.message)}
 };
 $("exportPng").onclick=async()=>{try{const r=H.render(model(),state());if(!r.report.ok)throw Error(r.report.errors.join(" / "));download(model().id+"-se.png",await pngBlob(rgbaCanvas(r.data)))}catch(e){toast(e.message)}};
 $("saveProject").onclick=()=>download("heroic-128-project.json",new Blob([asJSON(H.serializeProject(project,pack))],{type:"application/json"}));
 $("importProject").onclick=()=>chooseFile($("projectFile"));
 $("projectFile").onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>8_000_000)throw Error("프로젝트 크기 제한 초과");const next=H.importProject(JSON.parse(await file.text()),pack);if(!confirm("현재 Heroic 프로젝트를 가져온 프로젝트로 바꿀까요?"))return;closeDraft();project=next;persist();refresh();toast("프로젝트 가져오기 완료")}catch(e){toast("가져오기 실패: "+e.message)}};
 $("exportPack").onclick=writeZIP;
 addEventListener("resize",()=>{if(pack)refreshPreview()});
 addEventListener("message",e=>{if(e.source===parent&&e.origin===location.origin&&e.data?.type==="heroic-export")void writeZIP()});
}
async function init(){
 try{const resp=await fetch("./data.json");if(!resp.ok)throw Error("기준 원화 데이터 다운로드 실패");pack=H.openPack(await resp.json());project=H.emptyProject();
  try{const saved=localStorage.getItem(LS);if(saved)project=H.importProject(JSON.parse(saved),pack)}catch(e){toast("이전 Heroic 프로젝트를 읽지 못했습니다. 새 작업으로 시작합니다.")}
  $("zoom").value=innerWidth<720?"2":"3";buildCast();bind();refresh();$("workspace").hidden=false;$("loading").hidden=true;
 }catch(e){$("loading").textContent="Heroic 128 로딩 실패: "+e.message}
}
void init();
