export const GALLERY_SPORTS = [ ['football','ฟุตบอล'],['futsal','ฟุตซอล'],['basketball','บาสเกตบอล'],['volleyball','วอลเลย์บอล'],['takraw','เซปักตะกร้อ'],['petanque','เปตอง'],['table-tennis','เทเบิลเทนนิส'],['boxing','มวยสากลสมัครเล่น'],['athletics','กรีฑา'],['esports','E-Sport (RoV)'],['opening','พิธีเปิด'],['awards','พิธีมอบรางวัล'],['general','ภาพบรรยากาศทั่วไป'] ] as const;
export type GallerySport = typeof GALLERY_SPORTS[number][0];
export type GalleryPhoto = { id:string; sport:GallerySport; photo_date:string; caption:string; status?:string; published_at?:string|null; created_at?:string };
export function isGallerySport(v:unknown):v is GallerySport {return GALLERY_SPORTS.some(([k])=>k===v);}
export function galleryLabel(v:string){return GALLERY_SPORTS.find(([k])=>k===v)?.[1]||v;}
// เรียกใช้ใน useEffect หรือ event handler เท่านั้น ไม่เรียกขณะ render
// เพราะ Next.js จะ prerender Client Component และ new Date() เป็นค่าไม่คงที่
export function bangkokDay(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=(name:string)=>parts.find(p=>p.type===name)?.value||'';return `${part('year')}-${part('month')}-${part('day')}`;}
export function validGalleryDay(v:unknown):v is string {if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
export const GALLERY_API='/api/group-sports/gallery';
