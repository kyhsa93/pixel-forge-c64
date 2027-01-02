// ZIP "store" with CRC32. No backend or dependency; UTF-8 filenames supported.
const encoder=new TextEncoder(),table=new Uint32Array(256);
for(let i=0;i<256;i++){let c=i;for(let n=0;n<8;n++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0}
export function crc32(b){let c=0xffffffff;for(let v of b)c=(c>>>8)^table[(c^v)&255];return (c^0xffffffff)>>>0}
function header(n){let a=new Uint8Array(n);return [a,new DataView(a.buffer)]}
const w16=(v,o,x)=>v.setUint16(o,x,true),w32=(v,o,x)=>v.setUint32(o,x,true);
export function zipStore(entries){
 const local=[],central=[];let offset=0,centralSize=0,count=0;
 for(const [name,body] of Object.entries(entries)){
  const b=typeof body==="string"?encoder.encode(body):new Uint8Array(body),n=encoder.encode(name),crc=crc32(b);
  const [l,lv]=header(30);w32(lv,0,0x04034b50);w16(lv,4,20);w16(lv,6,0x800);w16(lv,12,33);w32(lv,14,crc);w32(lv,18,b.length);w32(lv,22,b.length);w16(lv,26,n.length);
  const [c,cv]=header(46);w32(cv,0,0x02014b50);w16(cv,4,20);w16(cv,6,20);w16(cv,8,0x800);w16(cv,14,33);w32(cv,16,crc);w32(cv,20,b.length);w32(cv,24,b.length);w16(cv,28,n.length);w32(cv,42,offset);
  local.push(l,n,b);central.push(c,n);offset+=l.length+n.length+b.length;centralSize+=c.length+n.length;count++;
 }
 const [end,ev]=header(22);w32(ev,0,0x06054b50);w16(ev,8,count);w16(ev,10,count);w32(ev,12,centralSize);w32(ev,16,offset);
 return new Blob([...local,...central,end],{type:"application/zip"});
}
