'use client';

type Athlete={id:string;name:string;student_code:string|null;position:number|null};
type Person={id:string;school:string;heat:number|null;lane:number|null;roster:Athlete[];registered_roster?:Athlete[];attendance:string;result_status:string|null;mark:number|null;result_note:string};
type Session={no:string;label:string;round:string;day:string;start:string;report:string;kind:string};
const date=(s:string)=>new Intl.DateTimeFormat('th-TH',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(s+'T12:00:00+07:00'));
const time=(s:string)=>s?.slice(0,5)||'—';
function allAthletes(p:Person){
  const all=new Map((p.registered_roster??[]).map(a=>[a.id,a]));
  // The round snapshot is authoritative for the actual competitor's identity.
  for(const a of p.roster)all.set(a.id,a);
  return [...all.values()].sort((a,b)=>(a.position??99)-(b.position??99));
}
function athleteLabel(a:Athlete,relay:boolean){return a.position==null?'ไม่ระบุสถานะ':a.position>(relay?4:1)?'สำรอง':'ตัวจริง';}
function names(p:Person,checkin:boolean,relay:boolean,draft:boolean){
  if(!checkin&&p.attendance!=='present'&&!(draft&&p.attendance==='pending'))return null;
  return (checkin?allAthletes(p):p.roster).map(a=><div className="ath-cp-name" key={a.id}>{a.name}{checkin&&<small> ({athleteLabel(a,relay)}{p.attendance==='present'&&p.roster.some(x=>x.id===a.id)?' · ลงแข่ง':''})</small>}</div>);
}
function sheet(s:Session,rows:{slot:number|string;p?:Person}[],heat:number|null,point:number,page:number,pages:number,finalized:boolean,draft:boolean){
  const checkin=point===1,relay=s.kind==='relay',field=s.kind==='field';
  const titles=field?['จุดรับรายงานตัว','จุดประกาศ','จุดสนามแข่งขัน','จุดบันทึกผล']:['จุดรับรายงานตัว','จุดประกาศ','จุดปล่อยตัว','จุดเส้นชัย'];
  return <article className="ath-cp-sheet" key={point}>
    <div className="ath-cp-point">{draft&&<span className="ath-cp-draft-label">ฉบับร่าง · ห้ามใช้ส่งสนาม</span>}{point}. {titles[point-1]}</div>
    <h2>การแข่งขันกรีฑา กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา ครั้งที่ 30</h2>
    <p className="ath-cp-center">“ภูลังกาเกมส์” ประจำปี 2569 · {date(s.day)} · สนามกีฬาโรงเรียนเชียงคำวิทยาคม</p>
    <div className="ath-cp-meta"><b>รายการที่ {s.no} · {s.label}</b><span>รอบ {s.round} · {field?'กลุ่ม':'ฮีต'} {heat??'ยังไม่จัด'}{pages>1?` · ส่วน ${page+1}/${pages}`:''}</span><span>รายงานตัว {time(s.report)} น. · แข่งขัน {time(s.start)} น.</span><span>{checkin?'ตรวจรายชื่อทั้งตัวจริงและสำรอง':draft?'ผู้แข่งขันตามแผน · ยังไม่ยืนยันส่งสนาม':'เฉพาะผู้รายงานตัวและได้รับเลือกลงแข่งขัน'}</span></div>
    <table className="ath-cp-table"><colgroup>{[8,9,39,20,8,7,9].map((w,i)=><col key={i} style={{width:`${w}%`}}/>)}</colgroup><thead><tr>{[field?'ลำดับ':'ช่องวิ่ง','หมายเลข','ชื่อ–สกุล','สังกัด','สถิติ','อันดับ','หมายเหตุ'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(({slot,p},i)=>{
      const sent=p?.attendance==='present';
      const planned=draft&&p?.attendance==='pending';
      const note=p?(checkin?(p.attendance==='present'?'มา':p.attendance==='absent'?'ไม่มา':'รอตรวจ'):(sent?(p.result_status&&p.result_status!=='OK'?p.result_status:''):(p.attendance==='absent'?'ไม่มา':planned?'รอยืนยัน':'ไม่ส่ง'))):'';
      return <tr key={i}><td>{slot}</td><td></td><td className="ath-cp-left">{p?names(p,checkin,relay,draft):null}</td><td className="ath-cp-left">{p&&(checkin||sent||planned)?p.school:''}</td><td>{!draft&&!checkin&&sent&&p?.result_status==='OK'?p.mark??'':''}</td><td></td><td>{note}</td></tr>;
    })}</tbody></table>
    <div className="ath-cp-footer"><span>กรรมการ ........................................</span><span>{draft?'ตัวอย่างเท่านั้น · ไม่ใช่เอกสารส่งสนาม':checkin&&!finalized?'บัญชีตรวจรายงานตัว · ยังไม่ใช่รายชื่อส่งสนาม':'ตรวจสอบข้อมูลก่อนใช้งาน'}</span></div>
  </article>;
}
export default function AthleticsCheckpointPrint({session,people,finalized,checkinOnly=false,draft=false}:{session:Session;people:Person[];finalized:boolean;checkinOnly?:boolean;draft?:boolean}){
  const groups=new Map<number|null,Person[]>();
  for(const p of [...people].sort((a,b)=>(a.heat??999)-(b.heat??999)||(a.lane??999)-(b.lane??999)))groups.set(p.heat,[...(groups.get(p.heat)??[]),p]);
  const pages=[];
  for(const [heat,group] of groups){
    const field=session.kind==='field',relay=session.kind==='relay';
    const slots=new Map<number,Person>();const overflow:Person[]=[];
    for(const p of group){if(p.lane!=null&&Number.isInteger(p.lane)&&p.lane>0&&(field||p.lane<=8)&&!slots.has(p.lane))slots.set(p.lane,p);else overflow.push(p);}
    // Preserve empty lanes in their actual positions; never invent or duplicate lane numbers.
    const rows:{slot:number|string;p?:Person}[]=field?[...slots.entries()].sort((a,b)=>a[0]-b[0]).map(([slot,p])=>({slot,p})):Array.from({length:8},(_,i)=>({slot:i+1,p:slots.get(i+1)}));
    for(const p of overflow)rows.push({slot:p.lane==null?'—':`${p.lane}*`,p});
    const chunks=[];for(let i=0;i<rows.length;i+=8)chunks.push(rows.slice(i,i+8));
    for(let i=0;i<chunks.length;i++){
      const chunk=chunks[i];const points=(finalized||draft)&&!checkinOnly?[1,2,3,4]:[1];
      // Relay needs more space for up to six names per school; use one checkpoint per sheet.
      const perPage=relay?1:2;
      for(let j=0;j<points.length;j+=perPage)pages.push(<div className="ath-cp-page" key={`${heat}-${i}-${j}`}>{points.slice(j,j+perPage).map(point=>sheet(session,chunk,heat,point,i,chunks.length,finalized,draft))}</div>);
    }
  }
  return <div className="ath-cp-print">{pages}</div>;
}
