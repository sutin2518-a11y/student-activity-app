/** ZIP (store method): .docx files are already compressed. No extra npm packages. */
type ZipInput = {name: string; bytes: Uint8Array};
const encoder = new TextEncoder();
const crcTable = new Uint32Array(256);
for (let i=0;i<256;i++) {
 let c=i;
 for(let j=0;j<8;j++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
 crcTable[i]=c>>>0;
}
function crc32(bytes:Uint8Array) {
 let c=0xffffffff;
 for (const byte of bytes) c=crcTable[(c^byte)&0xff]^(c>>>8);
 return (c^0xffffffff)>>>0;
}
function u16(b:Uint8Array,p:number,n:number) { b[p]=n&255; b[p+1]=(n>>>8)&255; }
function u32(b:Uint8Array,p:number,n:number) { u16(b,p,n);u16(b,p+2,n>>>16); }
export function safeDocName(name:string) {
 const cleaned=name.replace(/[\\/\x00-\x1f:*?"<>|]+/g,'_').replace(/^\.+/,'').trim().slice(0,135);
 return cleaned || 'school';
}
export function makeWordZip(entries:ZipInput[]):Uint8Array {
 if(entries.length>100) throw new Error('Too many files');
 const pieces:Uint8Array[]=[];const directory:Uint8Array[]=[];
 let offset=0;
 for(const {name,bytes} of entries) {
  const fn=encoder.encode(name);const crc=crc32(bytes);
  if(fn.length>65535||bytes.byteLength>0xffffffff) throw new Error('ZIP file too large');
  const local=new Uint8Array(30+fn.length);
  u32(local,0,0x04034b50);u16(local,4,20);u16(local,6,0x0800);u16(local,8,0);
  u32(local,14,crc);u32(local,18,bytes.length);u32(local,22,bytes.length);u16(local,26,fn.length);
  local.set(fn,30);
  const central=new Uint8Array(46+fn.length);
  u32(central,0,0x02014b50);u16(central,4,20);u16(central,6,20);
  u16(central,8,0x0800);u16(central,10,0);
  u32(central,16,crc);u32(central,20,bytes.length);u32(central,24,bytes.length);
  u16(central,28,fn.length);u32(central,42,offset);central.set(fn,46);
  pieces.push(local,bytes);directory.push(central);
  offset+=local.length+bytes.length;
 }
 const centralStart=offset;
 for(const b of directory){pieces.push(b);offset+=b.length;}
 const end=new Uint8Array(22);
 u32(end,0,0x06054b50);u16(end,8,entries.length);u16(end,10,entries.length);
 u32(end,12,offset-centralStart);u32(end,16,centralStart);
 pieces.push(end);offset+=end.length;
 const all=new Uint8Array(offset);let cursor=0;
 for(const b of pieces){all.set(b,cursor);cursor+=b.length;}
 return all;
}
