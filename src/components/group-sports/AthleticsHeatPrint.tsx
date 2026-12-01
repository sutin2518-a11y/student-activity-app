'use client';

type PrintedPerson={
  id:string;
  school:string;
  heat:number|null;
  lane:number|null;
  roster:{id:string;name:string;student_code:string|null}[];
  mark:number|null;
  result_status:string|null;
  result_note:string;
};
type PrintedSession={no:string;label:string;round:string;day:string;start:string;kind:string};

const date=(s:string)=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(s+'T12:00:00+07:00'));

export default function AthleticsHeatPrint({session,people}:{session:PrintedSession;people:PrintedPerson[]}){
  const grouped=new Map<number,PrintedPerson[]>();
  for(const p of [...people].sort((a,b)=>(a.heat??999)-(b.heat??999)||(a.lane??999)-(b.lane??999))){
    const heat=p.heat??0;
    grouped.set(heat,[...(grouped.get(heat)||[]),p]);
  }
  return <div className="ath-heat-print">
    {[...grouped.entries()].flatMap(([heat,rows])=>{
      const chunks=[];
      for(let i=0;i<rows.length;i+=8)chunks.push(rows.slice(i,i+8));
      return chunks.map((chunk,page)=><article className="ath-heat-sheet" key={`${heat}-${page}`}>
        <h2>ใบรายตัวแข่งขันกรีฑา / ใบบันทึกผล</h2>
        <p className="ath-school-center">กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา ครั้งที่ 30 · ประจำปี 2569</p>
        <div className="ath-heat-meta"><div><b>รายการที่</b> {session.no}</div><div><b>ประเภท</b> {session.label}</div>
          <div><b>วันแข่งขัน</b> {date(session.day)}</div><div><b>เวลา</b> {session.start?.slice(0,5)||'—'} น.</div>
          <div><b>รอบ</b> {session.round}</div><div><b>{session.kind==='field'?'กลุ่ม':'ฮีต'}</b> {heat||'ยังไม่จัด'}</div></div>
        <table><thead><tr><th>ช่อง/ลำดับ</th><th>หมายเลข</th><th>ชื่อ–สกุล</th><th>สังกัด</th><th>สถิติ</th><th>อันดับ</th><th>หมายเหตุ</th></tr></thead>
          <tbody>{Array.from({length:8},(_,i)=>{
            const p=chunk[i];return <tr key={i}>
              <td>{p?.lane??i+1}</td><td></td><td className="ath-heat-left">{p?.roster.map(x=>x.name).join(' / ')||''}</td>
              <td className="ath-heat-left">{p?.school||''}</td>
              <td>{p?.result_status==='OK'?`${p.mark??''}`:''}</td><td></td><td className="ath-heat-left">{p?.result_status&&p.result_status!=='OK'?p.result_status:p?.result_note||''}</td>
            </tr>;
          })}</tbody></table>
        <p className="ath-heat-sign">ผู้บันทึกผล .......................................... ผู้ตรวจผล ..........................................</p>
        <p className="ath-school-footnote">ใช้เป็นใบสนามสำหรับบันทึกและตรวจทาน · ช่อง “หมายเลข” เว้นว่างจนมีหมายเลขนักกีฬาที่ผู้จัดยืนยัน{chunks.length>1?` · แผ่น ${page+1}/${chunks.length}`:''}</p>
      </article>);
    })}
  </div>;
}
