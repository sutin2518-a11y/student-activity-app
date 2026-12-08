'use client';

type PrintedRosterAthlete={id:string;name:string;student_code:string|null;position:number|null};
type PrintedPerson={
  id:string;
  school:string;
  heat:number|null;
  lane:number|null;
  roster:PrintedRosterAthlete[];
  registered_roster?:PrintedRosterAthlete[];
};
type PrintedSession={no:string;label:string;round:string;day:string;start:string;report:string;kind:string};

type SheetMode='checkin'|'announce'|'start'|'finish';

type SectionDef={index:number;title:string;mode:SheetMode};

const sections:SectionDef[]=[
  {index:1,title:'จุดรับรายงานตัว',mode:'checkin'},
  {index:2,title:'จุดประกาศ',mode:'announce'},
  {index:3,title:'จุดปล่อยตัว',mode:'start'},
  {index:4,title:'จุดเส้นชัย',mode:'finish'},
];

const date=(v:string)=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(v+'T12:00:00+07:00'));

function athleteRole(a:PrintedRosterAthlete, relay=false){
  return relay ? ((a.position??0)>4?'ตัวสำรอง':'ตัวจริง') : (a.position===2?'ตัวสำรอง':'ตัวจริง');
}

function displayActiveRoster(person:PrintedPerson){
  return person.roster.map(a=>a.name).join(' / ');
}

function rosterForCheckIn(person:PrintedPerson, relay:boolean){
  const all=(person.registered_roster&&person.registered_roster.length>0?person.registered_roster:person.roster);
  const currentIds=new Set(person.roster.map(a=>a.id));
  const current=all.filter(a=>currentIds.has(a.id));
  const extra=all.filter(a=>!currentIds.has(a.id));
  return {current,extra,all,relay};
}

function titleRound(session:PrintedSession, heat:number){
  if(session.kind==='field') return `กลุ่ม ${heat||'ยังไม่จัด'}`;
  return `ฮีต ${heat||'ยังไม่จัด'}`;
}

function slotLabel(session:PrintedSession){
  return session.kind==='field' ? 'ลำดับที่' : 'ช่องวิ่งที่';
}

function renderCheckinName(person:PrintedPerson, relay:boolean){
  const data=rosterForCheckIn(person,relay);
  return <div className="ath-checkpoint-name-cell">
    {data.current.length>0 && <div className="ath-checkpoint-main"><b>{data.current.map(a=>a.name).join(' / ')}</b>{relay?'':' '}{!relay && data.current[0]?.position===2?'(ตัวสำรองลงแทน)':''}</div>}
    {data.extra.length>0 && <div className="ath-checkpoint-sub">ตัวสำรอง: {data.extra.map(a=>a.name).join(' / ')}</div>}
    {relay && data.all.length>0 && <div className="ath-checkpoint-sub">ผู้ส่งแข่งขัน: {data.current.map(a=>a.name).join(' / ')}{data.extra.length>0?` · สำรอง ${data.extra.map(a=>a.name).join(' / ')}`:''}</div>}
  </div>;
}

function renderCompetitionName(person:PrintedPerson){
  return <div className="ath-checkpoint-name-cell">
    <div className="ath-checkpoint-main"><b>{displayActiveRoster(person)}</b></div>
  </div>;
}

function renderSheet(session:PrintedSession, rows:PrintedPerson[], heat:number, section:SectionDef){
  const relay=session.kind==='relay';
  return <article className="ath-checkpoint-sheet" key={`${heat}-${section.index}`}>
    <div className="ath-checkpoint-sheet-title">{section.index}. {section.title}</div>
    <p className="ath-checkpoint-head-center">การแข่งขันกรีฑา กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา ประจำปีการศึกษา 2569</p>
    <p className="ath-checkpoint-head-center">วัน{date(session.day)} ณ สนามกีฬาโรงเรียนเชียงคำวิทยาคม</p>
    <div className="ath-checkpoint-meta">
      <div><b>กรีฑา</b></div>
      <div><b>ประเภท</b> {session.label}</div>
      <div><b>รายการที่</b> {session.no}</div>
      <div><b>เวลา</b> {session.start?.slice(0,5)||'—'} น.</div>
      <div><b>รอบ</b> {session.round}</div>
      <div><b>{session.kind==='field'?'กลุ่ม':'ฮีต'}</b> {heat||'ยังไม่จัด'}</div>
    </div>
    <table className="ath-checkpoint-table">
      <thead>
        <tr>
          <th>{slotLabel(session)}</th>
          <th>หมายเลขประจำตัว</th>
          <th>ชื่อ-สกุล</th>
          <th>สังกัด</th>
          <th>สถิติ</th>
          <th>อันดับที่</th>
          <th>หมายเหตุ</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({length:8},(_,i)=>{
          const person=rows[i];
          return <tr key={i}>
            <td>{person ? (person.lane??'') : i+1}</td>
            <td></td>
            <td className="ath-checkpoint-left">{person ? (section.mode==='checkin'?renderCheckinName(person,relay):renderCompetitionName(person)) : ''}</td>
            <td className="ath-checkpoint-left">{person?.school||''}</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>;
        })}
      </tbody>
    </table>
  </article>;
}

export default function AthleticsCheckpointPrint({session,people}:{session:PrintedSession;people:PrintedPerson[]}){
  const grouped=new Map<number,PrintedPerson[]>();
  for(const p of [...people].sort((a,b)=>(a.heat??999)-(b.heat??999)||(a.lane??999)-(b.lane??999)||a.school.localeCompare(b.school,'th'))){
    const heat=p.heat??0;
    grouped.set(heat,[...(grouped.get(heat)||[]),p]);
  }

  return <div className="ath-checkpoint-print">{[...grouped.entries()].flatMap(([heat,groupRows])=>{
    const chunks:PrintedPerson[][]=[];
    for(let i=0;i<groupRows.length;i+=8)chunks.push(groupRows.slice(i,i+8));
    return chunks.flatMap((chunk,pageIndex)=>[
      <div className="ath-checkpoint-page" key={`${heat}-${pageIndex}-1`}>
        {renderSheet(session,chunk,heat,sections[0])}
        {renderSheet(session,chunk,heat,sections[1])}
      </div>,
      <div className="ath-checkpoint-page" key={`${heat}-${pageIndex}-2`}>
        {renderSheet(session,chunk,heat,sections[2])}
        {renderSheet(session,chunk,heat,sections[3])}
      </div>,
    ]);
  })}</div>;
}
