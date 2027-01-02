import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as H from "../public/heroic/core.mjs";
import {zipStore,crc32} from "../public/heroic/zip.mjs";
const data=JSON.parse(fs.readFileSync(new URL("../public/heroic/data.json",import.meta.url),"utf8"));
const p=H.openPack(data);
const heights=[128,120,94,88,138,132,144,136,122,116];
test("all ten approved masters are exact RGBA and 160 samples match the reviewed hashes",()=>{
  for(const [n,id] of H.MODELS.entries()){
    const m=p.models[id];assert.equal(m.height,heights[n]);assert.equal(H.hash(m.base),m.baseHash);
    for(let bits=0;bits<16;bits++){
      const px=H.sample(m,bits),slots=H.SLOTS.filter((_,j)=>bits&(1<<j));
      assert.equal(H.hash(px),m.sampleHashes[bits],id+" combo "+bits);
      assert.ok(H.validate(m,px,slots).ok,id+" combo "+bits);
      const state=H.emptyProject().models[id];for(const [j,k] of H.SLOTS.entries())state.selections[k]=bits&(1<<j)?"sample":"original";
      assert.deepEqual(H.render(m,state).data,px);
    }
  }
});
test("skin transform retains alpha, protects clothing/bone region and master",()=>{
  for(const id of H.MODELS){
    const m=p.models[id],before=H.hash(m.base),px=H.tone(m,m.base,[.73,.85,1.12]),r=H.validate(m,px,["skin"]);
    assert.ok(r.ok);assert.equal(r.alphaChanged,0);assert.equal(H.hash(m.base),before);assert.ok(r.changed>0);
    for(let i=0;i<H.N;i++)if(!m.masks.skin[i])assert.deepEqual(px.slice(i*4,i*4+4),m.base.slice(i*4,i*4+4));
  }
});
test("invalid PNG/patch cannot edit outside mask, neck shape or nonbinary alpha",()=>{
  const m=p.models["human-male"],bad=m.base.slice(),outside=m.masks.hair.findIndex((x,i)=>!x&&m.base[i*4+3]);
  bad[outside*4]^=1;
  assert.throws(()=>H.makeVariant(m,"hair","original","bad","bad",bad),/허용 영역/);
  const face=m.masks.face.findIndex((x,i)=>x&&m.base[i*4+3]);const erase=m.base.slice();erase.fill(0,face*4,face*4+4);
  assert.throws(()=>H.makeVariant(m,"face","original","bad","bad",erase));
  const invalid=m.base.slice();invalid[face*4+3]=128;assert.ok(!H.validate(m,invalid,["face"]).ok);
  assert.throws(()=>H.unpack(H.pack([[1,1,2,3,255],[1,3,2,1,255]])));
});
test("custom option save, combination, serialization and immutable reference roundtrip",()=>{
  const m=p.models["human-male"],project=H.emptyProject(),s=project.models[m.id];
  const b=H.slotBasis(m,"skin","original"),t=H.tone(m,b,[.9,.8,.77]);const v=H.makeVariant(m,"skin","original","v-test","피부 테스트",t);s.variants.push(v);s.selections.skin=v.id;
  s.selections.hair="sample";const rendered=H.render(m,s);assert.ok(rendered.report.ok);assert.ok(rendered.report.changed>0);
  const serialized=H.serializeProject(project,p),restored=H.importProject(JSON.parse(JSON.stringify(serialized)),p);assert.deepEqual(H.render(m,restored.models[m.id]).data,rendered.data);
  const corrupted=structuredClone(serialized);corrupted.baseHashes[m.id]="bad";assert.throws(()=>H.importProject(corrupted,p));
  const invalid=structuredClone(serialized);invalid.models[m.id].variants[0].patch=H.pack([[0,1,2,3,255]]);assert.throws(()=>H.importProject(invalid,p));
});
test("transparent deletion is replacement and not alpha blending",()=>{
  const base=new Uint8ClampedArray(H.N*4);base.set([12,34,56,255],4);const out=H.apply(base,H.unpack(H.pack([[1,0,0,0,0]])));assert.equal(out[7],0);assert.equal(base[7],255);
});
test("ZIP uses standard signatures and CRC",async()=>{
  const text=new TextEncoder().encode("123456789");assert.equal(crc32(text),0xcbf43926);
  const zip=new Uint8Array(await zipStore({"hello.txt":"hello","test.json":"{}"}).arrayBuffer());const v=new DataView(zip.buffer);
  assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint32(zip.length-22,true),0x06054b50);assert.equal(v.getUint16(zip.length-12,true),2);
});
