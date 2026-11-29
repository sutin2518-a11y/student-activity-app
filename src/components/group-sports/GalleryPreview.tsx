"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {GALLERY_API,GALLERY_SPORTS,galleryLabel,type GalleryPhoto,type GallerySport} from "@/lib/group-sports/gallery-shared";

// อีสปอร์ตอยู่บนสุด / พิธีเปิดและพิธีมอบรางวัลก่อนภาพบรรยากาศทั่วไปเสมอ
const SPORT_PRIORITY: readonly GallerySport[] = [
  "esports", "football", "futsal", "basketball", "volleyball", "takraw",
  "petanque", "table-tennis", "boxing", "athletics", "opening", "awards", "general",
];
const sortedSports = [...GALLERY_SPORTS].sort((a,b)=>{
  const rank=(code:GallerySport)=>code==="general"?1000:(SPORT_PRIORITY.indexOf(code)<0?500:SPORT_PRIORITY.indexOf(code));
  return rank(a[0])-rank(b[0]);
});
const sportIcon:Partial<Record<GallerySport,string>>={
  esports:"🎮",football:"⚽",futsal:"⚽",basketball:"🏀",volleyball:"🏐",
  takraw:"🏐",petanque:"🎯","table-tennis":"🏓",boxing:"🥊",athletics:"🏃",
  opening:"🎉",awards:"🏆",general:"📸",
};
const SLIDE_INTERVAL=5500;
const REFRESH_INTERVAL=120000;

function SportGalleryCard({sport,label}:{sport:GallerySport;label:string}){
  const card=useRef<HTMLElement>(null);
  const [nearView,setNearView]=useState(false);
  const [photos,setPhotos]=useState<GalleryPhoto[]|null>(null);
  const [active,setActive]=useState(0);
  const [hovered,setHovered]=useState(false);
  const [focused,setFocused]=useState(false);
  const [failedIds,setFailedIds]=useState<Set<string>>(()=>new Set());
  const [error,setError]=useState(false);
  useEffect(()=>{
    const node=card.current;if(!node)return;
    if(typeof IntersectionObserver==="undefined"){setNearView(true);return;}
    const observer=new IntersectionObserver(entries=>setNearView(entries.some(entry=>entry.isIntersecting)),{
      rootMargin:"220px 0px",threshold:0.01,
    });
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!nearView)return;
    const ctrl=new AbortController();
    const load=async()=>{
      if(document.hidden)return;
      try{
        // The public API supports sport-specific search and returns only status=published.
        // This avoids v33.42's problem where one sport fills the 24 most recent pictures.
        const r=await fetch(`${GALLERY_API}?sport=${encodeURIComponent(sport)}&limit=6&home=1`,{
          signal:ctrl.signal,cache:"no-store",
        });
        if(!r.ok)throw new Error("gallery request failed");
        const data=await r.json();
        if(!ctrl.signal.aborted){
          const list:Array<GalleryPhoto>=Array.isArray(data.photos)?data.photos:[];
          setPhotos(list);
          setActive(i=>i>=list.length?0:i);
          setError(false);
        }
      }catch{
        if(!ctrl.signal.aborted)setError(true);
      }
    };
    void load();
    const refresh=setInterval(()=>void load(),REFRESH_INTERVAL);
    return ()=>{ctrl.abort();clearInterval(refresh);};
  },[nearView,sport]);

  const validPhotos=useMemo(()=>photos?.filter(p=>!failedIds.has(p.id))??[],[photos,failedIds]);
  const current=validPhotos.length?validPhotos[active%validPhotos.length]:null;
  const pause=hovered||focused;
  useEffect(()=>{
    if(!nearView||pause||validPhotos.length<2)return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const timer=setInterval(()=>{if(!document.hidden)setActive(i=>(i+1)%validPhotos.length);},SLIDE_INTERVAL);
    return ()=>clearInterval(timer);
  },[nearView,pause,validPhotos.length]);
  const move=(delta:number)=>setActive(i=>(i+delta+validPhotos.length)%validPhotos.length);
  return <article ref={card} className="phg-gallery-sport-card" aria-label={`ภาพกิจกรรม${label}`}
    onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}
    onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false);}}>
    <div className="phg-gallery-card-head">
      <h3><span aria-hidden="true">{sportIcon[sport]||"🏅"}</span> {label}</h3>
      <Link href="/group-sports/gallery" prefetch={false} aria-label={`เปิดคลังภาพ ${label}`}>ดูภาพทั้งหมด →</Link>
    </div>
    <div className="phg-gallery-photo-stage">
      {current? <a className="phg-gallery-photo-link" href={`${GALLERY_API}/${current.id}`} target="_blank" rel="noopener noreferrer"
        aria-label={`เปิดภาพ${label}เต็มขนาด`} title="คลิกเพื่อเปิดภาพเต็มขนาด">
          <img key={current.id} src={`${GALLERY_API}/${current.id}?size=thumb`}
            alt={current.caption||galleryLabel(current.sport)} loading="lazy" decoding="async"
            onError={()=>setFailedIds(prev=>new Set(prev).add(current.id))}/>
        </a>: <div className="phg-gallery-photo-empty">
          <span aria-hidden="true">{sportIcon[sport]||"📷"}</span>
          <small>{error?"โหลดภาพไม่สำเร็จ กรุณาเปิดคลังภาพ":photos===null?"กำลังโหลดภาพกิจกรรม…":"ยังไม่มีภาพเผยแพร่ในหมวดนี้"}</small>
        </div>}
      {validPhotos.length>1?<>
        <button type="button" className="phg-gallery-slide-arrow is-prev" onClick={()=>move(-1)} aria-label={`ภาพก่อนหน้าของ${label}`}>‹</button>
        <button type="button" className="phg-gallery-slide-arrow is-next" onClick={()=>move(1)} aria-label={`ภาพถัดไปของ${label}`}>›</button>
        <span className="phg-gallery-slide-count" aria-label={`ภาพที่ ${active%validPhotos.length+1} จาก ${validPhotos.length}`}>
          {active%validPhotos.length+1}/{validPhotos.length}
        </span>
      </>:null}
    </div>
    <div className="phg-gallery-card-bottom">
      <p>{current?(current.caption||`ภาพกิจกรรม ${label} · ${current.photo_date}`):"ภาพจากคลังการแข่งขันที่เผยแพร่แล้ว"}</p>
      {validPhotos.length>1?<span className="phg-gallery-slide-dots" aria-label={`จำนวนภาพในสไลด์ ${validPhotos.length}`}>
        {validPhotos.map((p,i)=><button type="button" key={p.id} className={i===active%validPhotos.length?"is-active":""}
          aria-label={`แสดงภาพที่ ${i+1} ของ${label}`} aria-current={i===active%validPhotos.length?"true":undefined} onClick={()=>setActive(i)}/>) }
      </span>:null}
    </div>
  </article>;
}

export default function GalleryPreview(){
  // Respect the admin toggle for showing galleries on the homepage.
  const [homeVisible,setHomeVisible]=useState<boolean|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const ctrl=new AbortController();
    const check=async()=>{
      try{
        const r=await fetch(`${GALLERY_API}?limit=6&home=1`,{signal:ctrl.signal,cache:"no-store"});
        if(!r.ok)throw new Error("gallery unavailable");
        const j=await r.json();
        if(!ctrl.signal.aborted){setHomeVisible(j.homeVisible!==false);setError(false);}
      }catch{if(!ctrl.signal.aborted){setError(true);setHomeVisible(null);}}
    };
    void check();
    const timer=setInterval(()=>void check(),REFRESH_INTERVAL);
    return ()=>{clearInterval(timer);ctrl.abort();};
  },[]);
  if(homeVisible===false)return null;
  return <section className="phg-panel phg-gallery-panel" aria-label="สไลด์ภาพกิจกรรมแยกตามประเภทกีฬา">
    <div className="phg-gallery-heading"><h2>📷 ภาพกิจกรรมการแข่งขัน</h2><Link href="/group-sports/gallery" prefetch={false}>ดูทั้งหมด →</Link></div>
    <p className="phg-gallery-subtitle">สไลด์ภาพจริงแยกกีฬา · เปลี่ยนภาพอัตโนมัติทุก 5.5 วินาที</p>
    {error?<p className="phg-gallery-notice" role="status">เชื่อมต่อคลังภาพไม่ได้ · <Link href="/group-sports/gallery" prefetch={false}>เปิดคลังภาพ</Link></p>:null}
    <div className="phg-gallery-stack">
      {homeVisible===true? sortedSports.map(([sport,label])=><SportGalleryCard key={sport} sport={sport} label={label}/>)
        : <div className="phg-gallery-photo-empty"><span aria-hidden="true">📷</span><small>กำลังตรวจสอบคลังภาพ…</small></div>}
    </div>
    <div className="phg-gallery-footnote">ใช้เฉพาะภาพเผยแพร่จากคลังเดิม · โหลดภาพตามหมวดเมื่อเลื่อนถึง · ไม่ต้องอัปโหลดซ้ำ</div>
  </section>;
}
