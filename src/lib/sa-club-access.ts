// SA-35: pure, fail-closed registry and roster selection. Never authorize by teacher name.
export type ClubRow = Record<string, unknown>;
export type ClubAccessItem = {id:string; club_name:string; sourceTitle:string|null; orderNo:string|null; mappingApproved:boolean; assignment_role:"ADMIN"|"TEACHER"};
const str=(v:unknown)=>String(v??"");
const trim=(v:unknown)=>str(v).trim();
const titleKey=(v:unknown)=>trim(v).replace(/\s+/g," ").toLowerCase();
const grade=(v:unknown)=>trim(v).replace(/^ม\.?\s*/,"");
const validId=(v:unknown)=>/^[1-9]\d*$/.test(str(v));
const schoolEmail=(v:unknown)=>/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(trim(v).toLowerCase());
export function clubActor(directory:ClubRow[],teachers:ClubRow[],email:string){
  if(!schoolEmail(email))return null;
  const matching=directory.filter(d=>trim(d.directory_email).toLowerCase()===email.toLowerCase());
  if(matching.length!==1||!validId(matching[0].teacher_id))return null;
  const id=str(matching[0].teacher_id);
  if(directory.filter(d=>str(d.teacher_id)===id).length!==1)return null;
  const found=teachers.filter(t=>str(t.id)===id);
  return found.length===1?{id,name:trim(found[0].full_name)||"บัญชีครู"}:null;
}
export function clubScopes(year:string,clubs:ClubRow[],advisers:ClubRow[],groups:ClubRow[],actor:{admin:boolean;teacherId:string|null}){
  const current=clubs.filter(c=>str(c.academic_year)===year&&validId(c.order_no));
  const active=current.filter(c=>c.is_active===true&&trim(c.title)&&current.filter(x=>str(x.order_no)===str(c.order_no)).length===1);
  const assignments=advisers.filter(a=>str(a.academic_year)===year&&a.is_active===true&&actor.teacherId!==null&&str(a.candidate_master_teacher_id)===actor.teacherId);
  const grants=new Set(assignments.filter(a=>a.approved===true&&a.review_status==="ADMIN_CONFIRMED").map(a=>str(a.order_no)));
  const allowed=active.filter(c=>actor.admin||(c.transcription_reviewed===true&&grants.has(str(c.order_no))));
  const yearGroups=groups.filter(g=>str(g.academic_year)===year);
  const items:ClubAccessItem[]=[];
  const mapped=new Set<string>();
  for(const g of yearGroups){
    const source= str(g.source_title); // registry source_title uses btrim of legacy club_name
    if(yearGroups.filter(x=>str(x.source_title)===source).length!==1)continue;
    const target=active.find(c=>str(c.order_no)===str(g.suggested_order_no));
    const approved=!!target&&target.transcription_reviewed===true&&g.approved===true&&source.trim()!==""&&
      (g.suggestion_type==="REVIEW_ALIAS"||(g.suggestion_type==="EXACT_TITLE"&&titleKey(source)===titleKey(target.title)));
    if(approved&&target){
      if(!allowed.includes(target))continue;
      const id=str(target.order_no);mapped.add(id);
      items.push({id:`CLUB_REG_${id}_${encodeURIComponent(source)}`,club_name:trim(target.title),sourceTitle:source,orderNo:id,mappingApproved:true,assignment_role:actor.admin?"ADMIN":"TEACHER"});
    }else if(actor.admin){
      // Unapproved and no-club rosters are inspectable only by an admin, not by the proposed adviser.
      items.push({id:`CLUB_PENDING_${encodeURIComponent(source)}`,club_name:source||"ไม่ระบุชุมนุม",sourceTitle:source,orderNo:null,mappingApproved:false,assignment_role:"ADMIN"});
    }
  }
  for(const c of allowed){const id=str(c.order_no);if(!mapped.has(id))items.push({id:`CLUB_EMPTY_${id}`,club_name:trim(c.title),sourceTitle:null,orderNo:id,mappingApproved:false,assignment_role:actor.admin?"ADMIN":"TEACHER"});}
  items.sort((a,b)=>a.club_name.localeCompare(b.club_name,"th")||str(a.sourceTitle).localeCompare(str(b.sourceTitle),"th"));
  return {items,review:actor.admin?0:assignments.filter(a=>!allowed.some(c=>str(c.order_no)===str(a.order_no))||a.approved!==true||a.review_status!=="ADMIN_CONFIRMED").length};
}
export function clubRoster(year:string,sourceTitle:string|null,roster:ClubRow[],master:ClubRow[]){
  if(sourceTitle===null)return {rows:[] as ClubRow[],unmatched:0,duplicateCollapsed:0,matchedRosterCount:0};
  const current=roster.filter(r=>str(r.academic_year)===year);
  const selected=current.filter(r=>trim(r.club_name)===sourceTitle);
  const byStudent=new Map<string,ClubRow[]>(),byMaster=new Map<string,ClubRow[]>();
  for(const r of current){const k=trim(r.student_id);const list=byStudent.get(k)??[];list.push(r);byStudent.set(k,list);}
  for(const r of master){if(r.is_active!==true)continue;const k=trim(r.student_id_card);const list=byMaster.get(k)??[];list.push(r);byMaster.set(k,list);}
  const rows:ClubRow[]=[]; const emitted=new Set<string>();let unmatched=0,duplicateCollapsed=0;
  for(const r of selected){
    const k=trim(r.student_id),matches=byMaster.get(k)??[],siblings=byStudent.get(k)??[];
    // Conflicting group, grade, or classroom: exclude rather than silently reassign the student.
    if(!k||matches.length!==1||!grade(r.grade_level)||!trim(r.classroom)||grade(r.grade_level)!==grade(matches[0].grade_level)||trim(r.classroom)!==trim(matches[0].classroom)||siblings.some(x=>trim(x.club_name)!==sourceTitle||grade(x.grade_level)!==grade(r.grade_level)||trim(x.classroom)!==trim(r.classroom))){unmatched++;continue;}
    if(emitted.has(k)){duplicateCollapsed++;continue;}emitted.add(k);
    const m=matches[0];rows.push({id:r.id,student_id:k,full_name:m.full_name,grade_level:m.grade_level,classroom:m.classroom,no:m.no});
  }
  rows.sort((a,b)=>Number(grade(a.grade_level))-Number(grade(b.grade_level))||Number(a.classroom)-Number(b.classroom)||Number(a.no)-Number(b.no));
  return {rows,unmatched,duplicateCollapsed,matchedRosterCount:selected.length};
}
