/** Deterministic ZIP32 STORE writer: UTF-8 names, CRC-32, fixed DOS epoch, no clock metadata. */
const encoder=new TextEncoder();
const table=Array.from({length:256},(_,value)=>{for(let i=0;i<8;i++)value=value&1?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
export function crc32(bytes:Uint8Array):number {let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]!^(crc>>>8);return(crc^0xffffffff)>>>0;}
export function zipFiles(files:Record<string,string>):Uint8Array {
 const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;
 const entries=Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0);
 if(entries.length>65535)throw new Error('ZIP32 entry limit exceeded');
 for(const [path,content]of entries){
  if(!path||/[\\:\x00-\x1f]/.test(path)||path.split('/').some(segment=>!segment||segment==='.'||segment==='..'))throw new Error('Unsafe ZIP path');
  const name=encoder.encode(path),data=encoder.encode(content);if(name.length>65535||data.length>0xffffffff||offset>0xffffffff)throw new Error('ZIP32 size limit exceeded');const crc=crc32(data),header=new Uint8Array(30+name.length),v=new DataView(header.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);header.set(name,30);
  const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);central.push(dir);chunks.push(header,data);offset+=header.length+data.length;
 }
 const centralLength=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralLength,true);e.setUint32(16,offset,true);
 if(offset+centralLength+22>0xffffffff)throw new Error('ZIP32 size limit exceeded');
 const result=new Uint8Array(offset+centralLength+22);let position=0;for(const part of [...chunks,...central,end]){result.set(part,position);position+=part.length;}return result;
}
export async function sha256(value:string):Promise<string>{const bytes=new TextEncoder().encode(value);const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
